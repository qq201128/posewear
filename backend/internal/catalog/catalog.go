package catalog

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/pipeline"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Material struct {
	ID        uint64    `json:"id" gorm:"primaryKey"`
	Library   string    `json:"library" gorm:"size:24;uniqueIndex:catalog_identity"`
	CatalogID string    `json:"catalogId" gorm:"size:180;uniqueIndex:catalog_identity"`
	Position  int       `json:"position" gorm:"index"`
	Payload   string    `json:"-" gorm:"type:longtext"`
	Visible   bool      `json:"visible"`
	Revision  uint64    `json:"revision"`
	UpdatedAt time.Time `json:"updatedAt"`
}

func (Material) TableName() string { return "pw_materials" }

type Metadata struct {
	Library string `gorm:"size:24;primaryKey"`
	Payload string `gorm:"type:longtext"`
}

func (Metadata) TableName() string { return "pw_catalog_metadata" }

type Job struct {
	ID        string    `json:"id" gorm:"type:char(36);primaryKey"`
	Status    string    `json:"status" gorm:"size:20;index"`
	Snapshot  string    `json:"-" gorm:"type:longtext"`
	Version   string    `json:"version" gorm:"size:64"`
	Error     string    `json:"error" gorm:"type:text"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

func (Job) TableName() string { return "pw_publish_jobs" }

type Audit struct {
	ID        uint64 `gorm:"primaryKey"`
	Actor     string `gorm:"size:80"`
	Action    string `gorm:"size:80"`
	Subject   string `gorm:"size:180"`
	CreatedAt time.Time
}

func (Audit) TableName() string { return "pw_audit" }

type Service struct {
	DB              *gorm.DB
	EnqueueRollback func(context.Context, string) (Job, error)
}

func (s *Service) Migrate(ctx context.Context) error {
	return s.DB.WithContext(ctx).AutoMigrate(&Material{}, &Metadata{}, &Job{}, &Audit{})
}
func collection(id string) (assets.Collection, bool) {
	for _, c := range assets.Collections {
		if c.ID == id {
			return c, true
		}
	}
	return assets.Collection{}, false
}
func encode(v any) string { b, _ := json.Marshal(v); return string(b) }
func (s *Service) Import(ctx context.Context, dir string) error {
	catalogs, e := pipeline.LoadSnapshot(dir, false)
	if e != nil {
		return e
	}
	var baseline struct {
		Counts map[string]struct {
			Count        int
			File, SHA256 string
		}
	}
	if b, e := os.ReadFile(filepath.Join(dir, "baseline.json")); e == nil {
		if e = json.Unmarshal(b, &baseline); e != nil {
			return e
		}
		for _, entry := range baseline.Counts {
			b, e := os.ReadFile(filepath.Join(dir, entry.File))
			if e != nil {
				return e
			}
			if assets.Digest(b) != entry.SHA256 {
				return fmt.Errorf("frozen baseline checksum mismatch: %s", entry.File)
			}
		}
	} else if !os.IsNotExist(e) {
		return e
	}
	return s.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var count int64
		if e := tx.Model(&Material{}).Count(&count).Error; e != nil {
			return e
		}
		if count != 0 {
			return errors.New("catalog is not empty; import will not overwrite edits")
		}
		for _, c := range assets.Collections {
			payload := catalogs[c.File]
			rows, e := assets.Rows(payload)
			if e != nil {
				return e
			}
			meta := assets.Item{}
			if m, ok := payload.(map[string]any); ok {
				for k, v := range m {
					if k != "items" {
						meta[k] = v
					}
				}
			}
			if e = tx.Create(&Metadata{Library: c.ID, Payload: encode(meta)}).Error; e != nil {
				return e
			}
			for j, r := range rows {
				id := assets.S(r, "id")
				if id == "" {
					return errors.New("catalog ID is required")
				}
				if e = tx.Create(&Material{Library: c.ID, CatalogID: id, Position: j, Payload: encode(r), Visible: true, Revision: 1}).Error; e != nil {
					return e
				}
			}
		}
		return tx.Create(&Audit{Actor: "cli", Action: "catalog.import", Subject: dir}).Error
	})
}
func freeze(tx *gorm.DB) (string, error) {
	out := map[string]any{}
	for _, c := range assets.Collections {
		var rows []Material
		if e := tx.Where("library = ? AND visible = ?", c.ID, true).Order("position,id").Find(&rows).Error; e != nil {
			return "", e
		}
		items := make([]any, 0, len(rows))
		for _, r := range rows {
			var v any
			if e := json.Unmarshal([]byte(r.Payload), &v); e != nil {
				return "", e
			}
			items = append(items, v)
		}
		var meta Metadata
		if e := tx.First(&meta, "library = ?", c.ID).Error; e != nil {
			return "", e
		}
		v := assets.Item{}
		if e := json.Unmarshal([]byte(meta.Payload), &v); e != nil {
			return "", e
		}
		if len(v) == 0 {
			out[c.File] = items
		} else {
			v["items"] = items
			out[c.File] = v
		}
	}
	return encode(out), nil
}
func (s *Service) Enqueue(ctx context.Context) (Job, error) {
	var job Job
	e := s.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		snapshot, e := freeze(tx)
		if e != nil {
			return e
		}
		job = Job{ID: uuid.NewString(), Status: "pending", Snapshot: snapshot}
		return tx.Create(&job).Error
	})
	return job, e
}
func response(c *gin.Context, data any) {
	c.JSON(200, gin.H{"code": 0, "data": data, "msg": "success"})
}
func failure(c *gin.Context, n int, e error) {
	c.AbortWithStatusJSON(n, gin.H{"code": n, "data": nil, "msg": e.Error()})
}
func pagination(c *gin.Context) (int, int, error) {
	page, e := strconv.Atoi(c.DefaultQuery("page", "1"))
	if e != nil {
		return 0, 0, e
	}
	size, e := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	if e != nil || page < 1 || size < 1 || size > 100 {
		return 0, 0, errors.New("invalid pagination")
	}
	return page, size, nil
}
func (s *Service) RegisterAdmin(g *gin.RouterGroup) {
	g.GET("/catalogs", func(c *gin.Context) { response(c, assets.Collections) })
	g.GET("/materials", s.list)
	g.POST("/materials", s.create)
	g.PUT("/materials/:id", s.update)
	g.GET("/publish/jobs", func(c *gin.Context) {
		var jobs []Job
		if e := s.DB.WithContext(c.Request.Context()).Order("created_at DESC").Limit(100).Find(&jobs).Error; e != nil {
			failure(c, 503, e)
			return
		}
		response(c, gin.H{"list": jobs})
	})
	g.POST("/publish/jobs", func(c *gin.Context) {
		job, e := s.Enqueue(c.Request.Context())
		if e != nil {
			failure(c, 500, e)
			return
		}
		response(c, job)
	})
	g.POST("/publish/jobs/:id/retry", func(c *gin.Context) {
		var old Job
		if e := s.DB.WithContext(c.Request.Context()).First(&old, "id = ? AND status = ?", c.Param("id"), "failed").Error; e != nil {
			failure(c, 409, errors.New("only failed jobs may be retried"))
			return
		}
		job := Job{ID: uuid.NewString(), Status: "pending", Snapshot: old.Snapshot}
		if e := s.DB.WithContext(c.Request.Context()).Create(&job).Error; e != nil {
			failure(c, 500, e)
			return
		}
		response(c, job)
	})
	g.POST("/publish/rollback/:version", func(c *gin.Context) {
		if s.EnqueueRollback == nil {
			failure(c, 503, errors.New("rollback is unavailable"))
			return
		}
		job, e := s.EnqueueRollback(c.Request.Context(), c.Param("version"))
		if e != nil {
			failure(c, 400, e)
			return
		}
		response(c, job)
	})
}
func (s *Service) list(c *gin.Context) {
	page, size, e := pagination(c)
	if e != nil {
		failure(c, 400, e)
		return
	}
	db := s.DB.WithContext(c.Request.Context()).Model(&Material{})
	if lib := c.Query("library"); lib != "" {
		if _, ok := collection(lib); !ok {
			failure(c, 400, errors.New("unknown library"))
			return
		}
		db = db.Where("library = ?", lib)
	}
	if q := c.Query("q"); q != "" {
		db = db.Where("catalog_id LIKE ? OR payload LIKE ?", "%"+q+"%", "%"+q+"%")
	}
	var count int64
	if e = db.Count(&count).Error; e != nil {
		failure(c, 503, e)
		return
	}
	var rows []Material
	if e = db.Order("library,position,id").Offset((page - 1) * size).Limit(size).Find(&rows).Error; e != nil {
		failure(c, 503, e)
		return
	}
	items := []gin.H{}
	for _, r := range rows {
		var payload any
		if e = json.Unmarshal([]byte(r.Payload), &payload); e != nil {
			failure(c, 500, e)
			return
		}
		items = append(items, gin.H{"id": r.ID, "library": r.Library, "catalogId": r.CatalogID, "position": r.Position, "visible": r.Visible, "revision": r.Revision, "payload": payload})
	}
	response(c, gin.H{"list": items, "total": count, "page": page, "pageSize": size})
}

type edit struct {
	Library  string      `json:"library"`
	Position int         `json:"position"`
	Visible  bool        `json:"visible"`
	Revision uint64      `json:"revision"`
	Payload  assets.Item `json:"payload"`
}

func validateEdit(input edit) error {
	if _, ok := collection(input.Library); !ok {
		return errors.New("unknown library")
	}
	id := assets.S(input.Payload, "id")
	if id == "" || len(id) > 180 || input.Position < 0 {
		return errors.New("invalid catalog ID or position")
	}
	for _, r := range id {
		if !(r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '_' || r == '-' || r == '.') {
			return errors.New("invalid catalog ID")
		}
	}
	if a, ok := input.Payload["angles"]; ok {
		aa := assets.Items(a)
		if len(aa) == 0 {
			return errors.New("angles must be nonempty objects")
		}
	}
	return nil
}
func (s *Service) create(c *gin.Context) {
	var input edit
	if e := c.ShouldBindJSON(&input); e != nil {
		failure(c, 400, e)
		return
	}
	if e := validateEdit(input); e != nil {
		failure(c, 400, e)
		return
	}
	r := Material{Library: input.Library, CatalogID: assets.S(input.Payload, "id"), Position: input.Position, Visible: input.Visible, Payload: encode(input.Payload), Revision: 1}
	if e := s.DB.WithContext(c.Request.Context()).Create(&r).Error; e != nil {
		failure(c, 409, errors.New("create failed; the catalog ID may already exist"))
		return
	}
	response(c, r)
}
func (s *Service) update(c *gin.Context) {
	var input edit
	if e := c.ShouldBindJSON(&input); e != nil {
		failure(c, 400, e)
		return
	}
	if e := validateEdit(input); e != nil {
		failure(c, 400, e)
		return
	}
	var previous Material
	if e := s.DB.WithContext(c.Request.Context()).First(&previous, "id = ?", c.Param("id")).Error; e != nil {
		failure(c, 404, e)
		return
	}
	if previous.Library != input.Library || previous.CatalogID != assets.S(input.Payload, "id") {
		failure(c, 400, errors.New("existing library and catalog ID cannot be changed"))
		return
	}
	oldV, e := assets.Decode([]byte(previous.Payload))
	if e != nil {
		failure(c, 500, e)
		return
	}
	old := assets.Items(oldV.(map[string]any)["angles"])
	next := assets.Items(input.Payload["angles"])
	if len(next) < len(old) {
		failure(c, 400, errors.New("existing views cannot be removed or reordered"))
		return
	}
	for j, a := range old {
		for _, k := range []string{"zh", "en", "ja"} {
			if assets.S(a, k) != assets.S(next[j], k) {
				failure(c, 400, errors.New("existing view ordering is immutable"))
				return
			}
		}
	}
	r := s.DB.WithContext(c.Request.Context()).Model(&Material{}).Where("id = ? AND revision = ?", previous.ID, input.Revision).Updates(map[string]any{"payload": encode(input.Payload), "visible": input.Visible, "position": input.Position, "revision": gorm.Expr("revision + 1")})
	if r.Error != nil {
		failure(c, 500, r.Error)
		return
	}
	if r.RowsAffected != 1 {
		failure(c, 409, errors.New("material changed; reload before saving"))
		return
	}
	response(c, gin.H{"revision": input.Revision + 1})
}
