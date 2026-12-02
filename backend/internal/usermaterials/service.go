package usermaterials

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/accounts"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Material struct {
	ID        string `gorm:"type:char(36);primaryKey"`
	OwnerID   string `gorm:"type:char(36);index:owner_materials,priority:1"`
	Type      string `gorm:"size:16;index:owner_materials,priority:2"`
	Payload   string `gorm:"type:text"`
	Files     string `gorm:"type:text"`
	Disabled  bool
	RemovedAt *time.Time
	Revision  uint64
	CreatedAt time.Time `gorm:"index:owner_materials,priority:3"`
	UpdatedAt time.Time
}

func (Material) TableName() string { return "pw_user_materials" }

type Audit struct {
	ID         uint64 `gorm:"primaryKey"`
	Actor      uint
	MaterialID string `gorm:"type:char(36);index"`
	Disabled   bool
	CreatedAt  time.Time
}

func (Audit) TableName() string { return "pw_user_material_audits" }

type Service struct {
	DB          *gorm.DB
	Root, Site  string
	AllowUpload func(context.Context, string) error
	Prepare     func(context.Context, string, []byte) (map[string]string, int, int, error)
	conversion  chan struct{}
}

var errConflict = errors.New("material revision conflict")
var ErrUploadLimited = errors.New("每分钟最多上传 10 张图片")

func New(db *gorm.DB, dataRoot, site string) *Service {
	return &Service{DB: db, Root: filepath.Join(dataRoot, "private-media"), Site: strings.TrimRight(site, "/"), Prepare: prepareImages, conversion: make(chan struct{}, 1)}
}
func (s *Service) Migrate(ctx context.Context) error {
	return s.DB.WithContext(ctx).AutoMigrate(&Material{}, &Audit{})
}
func owner(c *gin.Context) string      { return c.MustGet("member").(accounts.Member).ID }
func respond(c *gin.Context, data any) { c.JSON(200, gin.H{"code": 0, "data": data, "msg": "success"}) }
func fail(c *gin.Context, status int, err error) {
	c.AbortWithStatusJSON(status, gin.H{"code": status, "data": nil, "msg": err.Error()})
}
func message(c *gin.Context, status int, msg string) { fail(c, status, errors.New(msg)) }
func privateHeaders(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	c.Header("X-Content-Type-Options", "nosniff")
	c.Next()
}
func validType(t string) bool { return t == "portrait" || t == "costume" || t == "pose" }
func prefix(t string) string {
	if t == "pose" {
		return "p:"
	}
	if t == "portrait" {
		return "r:"
	}
	return "c:"
}
func privateID(key string) (string, bool) {
	if !strings.HasPrefix(key, "c:user_") && !strings.HasPrefix(key, "r:user_") && !strings.HasPrefix(key, "p:user_") {
		return "", false
	}
	return strings.TrimPrefix(key[2:], "user_"), true
}
func (s *Service) ValidateKeys(ctx context.Context, member string, keys []string) error {
	private := make(map[string]bool)
	for _, key := range keys {
		if _, yes := privateID(key); yes {
			private[key] = true
		}
	}
	batch := make([]string, 0, 100)
	for key := range private {
		batch = append(batch, key)
		if len(batch) == 100 {
			if err := s.validateBatch(ctx, member, batch); err != nil {
				return err
			}
			batch = batch[:0]
		}
	}
	return s.validateBatch(ctx, member, batch)
}
func (s *Service) validateBatch(ctx context.Context, member string, keys []string) error {
	if len(keys) == 0 {
		return nil
	}
	rows, err := s.resolveRows(ctx, member, keys)
	if err != nil {
		return err
	}
	valid := make(map[string]bool, len(rows))
	for _, row := range rows {
		valid[prefix(row.Type)+"user_"+row.ID] = true
	}
	for _, key := range keys {
		if !valid[key] {
			return gorm.ErrRecordNotFound
		}
	}
	return nil
}
func (s *Service) resolveRows(ctx context.Context, member string, keys []string) ([]Material, error) {
	ids := make([]string, 0, len(keys))
	for _, key := range keys {
		if id, yes := privateID(key); yes {
			ids = append(ids, id)
		}
	}
	rows := []Material{}
	if len(ids) == 0 {
		return rows, nil
	}
	err := s.DB.WithContext(ctx).Where("id IN ? AND owner_id = ? AND removed_at IS NULL AND disabled = ?", ids, member, false).Find(&rows).Error
	return rows, err
}
func (s *Service) item(row Material, admin bool) (gin.H, error) {
	var payload map[string]any
	if err := json.Unmarshal([]byte(row.Payload), &payload); err != nil {
		return nil, err
	}
	base := "/api/app/me/materials/" + row.ID + "/media/"
	if admin {
		base = "/api/admin/user-materials/" + row.ID + "/media/"
	}
	for _, tier := range []string{"t", "m", "i", "o"} {
		payload[tier] = base + tier
	}
	if row.Type == "pose" {
		payload["angles"] = []gin.H{{"zh": "上传视角", "en": "Uploaded view", "ja": "アップロード画像", "t": base + "t", "m": base + "m", "i": base + "i", "o": base + "o"}}
	}
	item := gin.H{"id": row.ID, "type": row.Type, "payload": payload, "revision": row.Revision, "disabled": row.Disabled, "removedAt": row.RemovedAt, "createdAt": row.CreatedAt, "updatedAt": row.UpdatedAt}
	if admin {
		item["ownerId"] = row.OwnerID
	}
	return item, nil
}
func pagination(c *gin.Context) (int, int, error) {
	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil {
		return 0, 0, err
	}
	size, err := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	if err != nil || page < 1 || size < 1 || size > 100 {
		return 0, 0, errors.New("分页参数无效")
	}
	return page, size, nil
}
func decode(c *gin.Context, v any) error {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 64<<10)
	decoder := json.NewDecoder(c.Request.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(v); err != nil {
		return err
	}
	var extra any
	if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
		return errors.New("请求包含多余数据")
	}
	return nil
}
func (s *Service) owned(c *gin.Context, usable bool) (Material, error) {
	var row Material
	if _, err := uuid.Parse(c.Param("id")); err != nil {
		return row, gorm.ErrRecordNotFound
	}
	query := s.DB.WithContext(c.Request.Context()).Where("id = ? AND owner_id = ? AND removed_at IS NULL", c.Param("id"), owner(c))
	if usable {
		query = query.Where("disabled = ?", false)
	}
	err := query.First(&row).Error
	return row, err
}
