//go:build integration

package integration

import (
	"context"
	"errors"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/catalog"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/pipeline"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/publishing"
	"os"
	"path/filepath"
	"sync"
	"testing"
)

func TestRealMySQLPublishRetryRollback(t *testing.T) {
	db, _ := databases(t)
	ctx := context.Background()
	for _, m := range []any{&catalog.Job{}, &catalog.Material{}, &catalog.Metadata{}, &catalog.Audit{}} {
		if e := db.Migrator().DropTable(m); e != nil {
			t.Fatal(e)
		}
	}
	service := &catalog.Service{DB: db}
	if e := service.Migrate(ctx); e != nil {
		t.Fatal(e)
	}
	repo, e := filepath.Abs("../../..")
	if e != nil {
		t.Fatal(e)
	}
	snapshot := filepath.Join(t.TempDir(), "snapshot")
	if e = os.MkdirAll(snapshot, 0755); e != nil {
		t.Fatal(e)
	}
	for _, c := range assets.Collections {
		item := assets.Item{"id": "test_" + c.ID, "ti": "测试素材", "zh": "测试", "en": "reference", "cat": "春季", "t": "https://pwimg.0vo.pro/example.webp", "i": "p/i/example.webp", "o": "o/p/example.png"}
		var value any = []any{item}
		if c.ID == "depth" {
			value = assets.Item{"pack": assets.Item{"credit": "test"}, "items": []any{item}}
		}
		if e = assets.WriteJSON(filepath.Join(snapshot, c.File+".json"), value); e != nil {
			t.Fatal(e)
		}
	}
	if e = service.Import(ctx, snapshot); e != nil {
		t.Fatal(e)
	}
	if e = service.Import(ctx, snapshot); e == nil {
		t.Fatal("import overwrote existing catalog")
	}
	root := t.TempDir()
	worker := &publishing.Worker{DB: db, Config: publishing.Config{Root: root, Repository: repo, Site: "https://selfhost.example", AssetHost: "https://pwimg.0vo.pro"}}
	job, e := service.Enqueue(ctx)
	if e != nil {
		t.Fatal(e)
	}
	worker.Build = pipeline.Build
	var wg sync.WaitGroup
	failures := make(chan error, 2)
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() { defer wg.Done(); failures <- worker.Once(ctx) }()
	}
	wg.Wait()
	close(failures)
	for e := range failures {
		if e != nil {
			t.Fatal(e)
		}
	}
	if e = db.First(&job, "id = ?", job.ID).Error; e != nil {
		t.Fatal(e)
	}
	if job.Status != "succeeded" {
		t.Fatal(job.Status, job.Error)
	}
	version, e := publishing.Current(root)
	if e != nil || version != job.Version {
		t.Fatal("release activation", e, job)
	}
	if e = pipeline.Check(filepath.Join(root, "releases", version)); e != nil {
		t.Fatal(e)
	}
	failed, e := service.Enqueue(ctx)
	if e != nil {
		t.Fatal(e)
	}
	worker.Build = func(context.Context, pipeline.Options) (pipeline.Manifest, error) {
		return pipeline.Manifest{}, errors.New("intentional test build failure")
	}
	if e = worker.Once(ctx); e != nil {
		t.Fatal(e)
	}
	if e = db.First(&failed, "id = ?", failed.ID).Error; e != nil {
		t.Fatal(e)
	}
	if failed.Status != "failed" {
		t.Fatal("failure not exposed")
	}
	if current, e := publishing.Current(root); e != nil || current != version {
		t.Fatal("failed build replaced live version")
	}
	worker.Build = pipeline.Build
	next, e := service.Enqueue(ctx)
	if e != nil {
		t.Fatal(e)
	}
	if e = worker.Once(ctx); e != nil {
		t.Fatal(e)
	}
	if e = db.First(&next, "id = ?", next.ID).Error; e != nil || next.Status != "succeeded" {
		t.Fatal("next publication", e, next)
	}
	if next.Version == version {
		t.Fatal("release identifiers must distinguish build attempts")
	}
	if _, e = worker.Rollback(ctx, version); e != nil {
		t.Fatal(e)
	}
	if e = worker.Once(ctx); e != nil {
		t.Fatal(e)
	}
	if current, e := publishing.Current(root); e != nil || current != version {
		t.Fatal("rollback failed", e)
	}
}
