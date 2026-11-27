package publishing

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"time"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/catalog"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/pipeline"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type Config struct{ Root, Repository, Site, AssetHost string }

func randomID() string { return uuid.NewString() }

type Worker struct {
	DB     *gorm.DB
	Config Config
	Build  func(context.Context, pipeline.Options) (pipeline.Manifest, error)
}

var versionPattern = regexp.MustCompile(`^[a-f0-9]{20}(-[a-f0-9-]{8,36})?$`)

func Current(root string) (string, error) {
	b, e := os.ReadFile(filepath.Join(root, "current.json"))
	if e != nil {
		return "", e
	}
	var v struct {
		Version string `json:"version"`
	}
	if e = json.Unmarshal(b, &v); e != nil {
		return "", e
	}
	if !versionPattern.MatchString(v.Version) {
		return "", errors.New("invalid current release pointer")
	}
	return v.Version, nil
}
func Activate(root, version string) error {
	if !versionPattern.MatchString(version) {
		return errors.New("invalid release version")
	}
	path := filepath.Join(root, "releases", version)
	if e := pipeline.Check(path); e != nil {
		return e
	}
	return assets.WriteJSON(filepath.Join(root, "current.json"), map[string]string{"version": version})
}
func (w *Worker) Run(ctx context.Context) error {
	ticker := time.NewTicker(3 * time.Second)
	defer ticker.Stop()
	for {
		if e := w.Once(ctx); e != nil {
			return e
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
		}
	}
}
func (w *Worker) Once(ctx context.Context) error {
	if w.Build == nil {
		w.Build = pipeline.Build
	}
	return w.DB.WithContext(ctx).Connection(func(connection *gorm.DB) error {
		db := connection.Session(&gorm.Session{NewDB: true})
		var locked int
		if e := connection.Session(&gorm.Session{NewDB: true}).Raw("SELECT GET_LOCK(CONCAT('posewear-publisher:', LEFT(SHA2(DATABASE(), 256), 32)), 0)").Scan(&locked).Error; e != nil {
			return e
		}
		if locked != 1 {
			return nil
		}
		defer connection.Session(&gorm.Session{NewDB: true}).Exec("SELECT RELEASE_LOCK(CONCAT('posewear-publisher:', LEFT(SHA2(DATABASE(), 256), 32)))")
		if e := db.Model(&catalog.Job{}).Where("status = ? AND updated_at < ?", "running", time.Now().Add(-2*time.Minute)).Updates(map[string]any{"status": "failed", "error": "Publisher stopped before completion; retry this frozen snapshot."}).Error; e != nil {
			return e
		}
		var job catalog.Job
		e := db.Transaction(func(tx *gorm.DB) error {
			if e := tx.Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"}).Where("status = ?", "pending").Order("created_at").First(&job).Error; e != nil {
				return e
			}
			return tx.Model(&job).Updates(map[string]any{"status": "running", "error": ""}).Error
		})
		if errors.Is(e, gorm.ErrRecordNotFound) {
			return nil
		}
		if e != nil {
			return e
		}
		runCtx, cancel := context.WithTimeout(ctx, 15*time.Minute)
		defer cancel()
		done := make(chan struct{})
		heartbeatError := make(chan error, 1)
		go func() {
			ticker := time.NewTicker(15 * time.Second)
			defer ticker.Stop()
			for {
				select {
				case <-done:
					return
				case <-runCtx.Done():
					return
				case <-ticker.C:
					if e := w.DB.WithContext(runCtx).Model(&catalog.Job{}).Where("id = ? AND status = ?", job.ID, "running").Update("updated_at", time.Now()).Error; e != nil {
						heartbeatError <- e
						cancel()
						return
					}
				}
			}
		}()
		version, runErr := w.publish(runCtx, job)
		close(done)
		select {
		case heartbeatErr := <-heartbeatError:
			if runErr == nil {
				runErr = heartbeatErr
			}
		default:
		}
		state, msg := "succeeded", ""
		if runErr != nil {
			state = "failed"
			msg = runErr.Error()
			if len(msg) > 4000 {
				msg = msg[:4000]
			}
		}
		if e := db.Model(&job).Updates(map[string]any{"status": state, "error": msg, "version": version}).Error; e != nil {
			return e
		}
		return nil
	})
}
func (w *Worker) publish(ctx context.Context, job catalog.Job) (string, error) {
	if e := ctx.Err(); e != nil {
		return "", e
	}
	if job.Version != "" {
		return job.Version, Activate(w.Config.Root, job.Version)
	}
	dir := filepath.Join(w.Config.Root, "staging", job.ID)
	if _, e := os.Stat(dir); e == nil {
		return "", fmt.Errorf("staging already exists for %s", job.ID)
	} else if !os.IsNotExist(e) {
		return "", e
	}
	snapshot := filepath.Join(dir, "snapshot")
	if e := os.MkdirAll(snapshot, 0755); e != nil {
		return "", e
	}
	var payload map[string]any
	if e := json.Unmarshal([]byte(job.Snapshot), &payload); e != nil {
		return "", e
	}
	for _, c := range assets.Collections {
		v, ok := payload[c.File]
		if !ok {
			return "", fmt.Errorf("snapshot missing %s", c.File)
		}
		if e := assets.WriteJSON(filepath.Join(snapshot, c.File+".json"), v); e != nil {
			return "", e
		}
	}
	out := filepath.Join(dir, "site")
	m, e := w.Build(ctx, pipeline.Options{Root: w.Config.Repository, Output: out, Site: w.Config.Site, AssetHost: w.Config.AssetHost, SnapshotDir: snapshot, ReleaseID: job.ID})
	if e != nil {
		return "", e
	}
	if e = ctx.Err(); e != nil {
		return "", e
	}
	if e = pipeline.Check(out); e != nil {
		return "", e
	}
	if e = copyShared(filepath.Join(out, "assets"), filepath.Join(w.Config.Root, "shared", "assets")); e != nil {
		return "", e
	}
	if e = os.MkdirAll(filepath.Join(w.Config.Root, "releases"), 0755); e != nil {
		return "", e
	}
	release := filepath.Join(w.Config.Root, "releases", m.Version)
	if e = os.Rename(out, release); e != nil {
		return "", e
	}
	if e = ctx.Err(); e != nil {
		return "", e
	}
	return m.Version, Activate(w.Config.Root, m.Version)
}
func copyShared(src, dst string) error {
	return filepath.WalkDir(src, func(path string, d fs.DirEntry, e error) error {
		if e != nil {
			return e
		}
		if d.IsDir() {
			return nil
		}
		rel, e := filepath.Rel(src, path)
		if e != nil {
			return e
		}
		return assets.Copy(path, filepath.Join(dst, rel))
	})
}
func (w *Worker) Rollback(ctx context.Context, version string) (catalog.Job, error) {
	job := catalog.Job{}
	if !versionPattern.MatchString(version) {
		return job, errors.New("invalid rollback version")
	}
	if e := pipeline.Check(filepath.Join(w.Config.Root, "releases", version)); e != nil {
		return job, e
	}
	var old catalog.Job
	if e := w.DB.WithContext(ctx).First(&old, "version = ? AND status = ?", version, "succeeded").Error; e != nil {
		return job, e
	}
	job = catalog.Job{ID: randomID(), Status: "pending", Version: version, Snapshot: old.Snapshot}
	return job, w.DB.WithContext(ctx).Create(&job).Error
}
