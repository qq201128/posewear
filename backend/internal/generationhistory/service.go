package generationhistory

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"
	"time"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/accounts"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const recordLimit = 200

type Record struct {
	OwnerID     string  `gorm:"type:char(36);primaryKey;index:history_retention,priority:1"`
	ID          string  `gorm:"type:char(36);primaryKey"`
	T           float64 `gorm:"index:history_retention,priority:3"`
	Revision    uint64
	OperationID string `gorm:"type:char(36)"`
	Deleted     bool   `gorm:"index:history_retention,priority:2"`
	Metadata    string `gorm:"type:mediumtext"`
	Files       string `gorm:"type:text"`
	CreatedAt   time.Time
	UpdatedAt   time.Time
}

func (Record) TableName() string { return "pw_generation_history" }

type Service struct {
	DB         *gorm.DB
	Root       string
	processing chan struct{}
}

func New(db *gorm.DB, data string) *Service {
	return &Service{DB: db, Root: filepath.Join(data, "history-media"), processing: make(chan struct{}, 1)}
}
func (s *Service) Migrate(ctx context.Context) error {
	return s.DB.WithContext(ctx).AutoMigrate(&Record{})
}
func member(c *gin.Context) accounts.Member { return c.MustGet("member").(accounts.Member) }
func reply(c *gin.Context, data any)        { c.JSON(200, gin.H{"code": 0, "data": data, "msg": "success"}) }
func failure(c *gin.Context, status int, err error) {
	c.AbortWithStatusJSON(status, gin.H{"code": status, "msg": err.Error()})
}

var errConflict = errors.New("生成记录已在其他设备更新，请重新同步")

func (s *Service) item(row Record) (gin.H, error) {
	var metadata any
	media := []gin.H{}
	if !row.Deleted {
		if err := json.Unmarshal([]byte(row.Metadata), &metadata); err != nil {
			return nil, err
		}
		var files map[string]string
		if err := json.Unmarshal([]byte(row.Files), &files); err != nil {
			return nil, err
		}
		for name := range files {
			media = append(media, gin.H{"name": name, "url": "/api/app/me/history/" + row.ID + "/media/" + name + "?revision=" + revisionString(row.Revision)})
		}
	}
	return gin.H{"id": row.ID, "t": row.T, "revision": row.Revision, "operationId": row.OperationID, "deleted": row.Deleted, "metadata": metadata, "media": media}, nil
}

// Lock the member as well as the record: first uploads and retention must serialize
// across instances, and a revoked session must never commit a late upload.
func (s *Service) mutate(ctx context.Context, who accounts.Member, next Record, expected uint64) (Record, []Record, error) {
	var saved Record
	var retired []Record
	err := s.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var m accounts.Member
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&m, "id = ? AND enabled = ? AND session_version = ?", who.ID, true, who.SessionVersion).Error; err != nil {
			return err
		}
		var previous Record
		err := tx.First(&previous, "owner_id = ? AND id = ?", who.ID, next.ID).Error
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		exists := err == nil
		if exists && previous.OperationID == next.OperationID {
			saved = previous
			return nil
		}
		if (!exists && expected != 0) || (exists && previous.Revision != expected) {
			return errConflict
		}
		if exists && previous.T != next.T {
			return errors.New("生成记录时间不能修改")
		}
		next.OwnerID = who.ID
		next.Revision = expected + 1
		if exists {
			next.CreatedAt = previous.CreatedAt
			retired = append(retired, previous)
			if next.Deleted {
				next.Files = previous.Files
			}
		}
		if err := tx.Save(&next).Error; err != nil {
			return err
		}
		if !next.Deleted {
			overflow, err := historyOverflow(tx, who.ID)
			if err != nil {
				return err
			}
			for _, old := range overflow {
				if err := tx.Model(&Record{}).Where("owner_id = ? AND id = ?", who.ID, old.ID).Updates(map[string]any{"deleted": true, "metadata": "", "revision": gorm.Expr("revision + 1"), "operation_id": ""}).Error; err != nil {
					return err
				}
				retired = append(retired, old)
			}
		}
		return tx.First(&saved, "owner_id = ? AND id = ?", who.ID, next.ID).Error
	})
	return saved, retired, err
}

func historyOverflow(tx *gorm.DB, owner string) ([]Record, error) {
	var boundary Record
	// MySQL requires LIMIT with OFFSET. Use the last retained record as a
	// boundary so all older records, including timestamp ties, can be retired.
	result := tx.Select("id", "t").Where("owner_id = ? AND deleted = ?", owner, false).
		Order("t DESC,id DESC").Limit(1).Offset(recordLimit - 1).Find(&boundary)
	if result.Error != nil || result.RowsAffected == 0 {
		return nil, result.Error
	}
	var overflow []Record
	err := tx.Where("owner_id = ? AND deleted = ?", owner, false).
		Where("t < ? OR (t = ? AND id < ?)", boundary.T, boundary.T, boundary.ID).
		Order("t DESC,id DESC").Find(&overflow).Error
	return overflow, err
}
