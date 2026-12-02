package accounts

import (
	"context"
	"errors"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const freeKeyContext = "posewear:free-generation:key"

type FreeGenerationSettings struct {
	ID           uint `gorm:"primaryKey"`
	Enabled      bool
	BaseURL      string `gorm:"size:2048"`
	Model        string `gorm:"size:200"`
	Protocol     string `gorm:"size:16"`
	ImageField   string `gorm:"size:16"`
	DailyLimit   int
	EncryptedKey string `json:"-" gorm:"type:text"`
	Revision     uint64
}

func (FreeGenerationSettings) TableName() string { return "pw_free_generation_settings" }

func (s *Service) freeSettings(ctx context.Context) (FreeGenerationSettings, error) {
	var row FreeGenerationSettings
	err := s.DB.WithContext(ctx).First(&row, "id = ?", 1).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return FreeGenerationSettings{ID: 1, Protocol: "edits", ImageField: "image[]"}, nil
	}
	return row, err
}

func freeSettingsData(row FreeGenerationSettings) gin.H {
	return gin.H{"enabled": row.Enabled, "baseUrl": row.BaseURL, "model": row.Model, "protocol": row.Protocol,
		"imageField": row.ImageField, "dailyLimit": row.DailyLimit, "hasKey": row.EncryptedKey != "", "revision": row.Revision}
}

func (s *Service) readFreeSettings(c *gin.Context) {
	row, err := s.freeSettings(c.Request.Context())
	if err != nil {
		fail(c, 503, "免费生图配置读取失败")
		return
	}
	ok(c, freeSettingsData(row))
}

var errFreeSettingsConflict = errors.New("免费生图配置已更新，请重新加载")
var errFreeSettingsInvalid = errors.New("启用前请填写有效地址、密钥、模型及每日次数")

type freeSettingsInput struct {
	Enabled    bool    `json:"enabled"`
	BaseURL    string  `json:"baseUrl"`
	Key        *string `json:"key"`
	ClearKey   bool    `json:"clearKey"`
	Model      string  `json:"model"`
	Protocol   string  `json:"protocol"`
	ImageField string  `json:"imageField"`
	DailyLimit int     `json:"dailyLimit"`
	Revision   uint64  `json:"revision"`
}

func (s *Service) writeFreeSettings(c *gin.Context) {
	var input freeSettingsInput
	if err := decode(c, &input); err != nil {
		fail(c, 400, "免费生图配置无效")
		return
	}
	input.BaseURL, input.Model = strings.TrimSpace(input.BaseURL), strings.TrimSpace(input.Model)
	if len(input.BaseURL) > 2048 || len(input.Model) > 200 || input.DailyLimit < 0 || input.DailyLimit > 10000 ||
		!in(input.Protocol, "edits", "json") || !in(input.ImageField, "image", "image[]") ||
		(input.Key != nil && (len(*input.Key) > 8192 || strings.ContainsAny(*input.Key, "\r\n"))) {
		fail(c, 400, "免费生图配置无效")
		return
	}
	if input.BaseURL != "" {
		if _, err := freeAPIURL(input.BaseURL, "/images/generations"); err != nil {
			fail(c, 400, err.Error())
			return
		}
	}
	var row FreeGenerationSettings
	err := s.DB.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&FreeGenerationSettings{ID: 1}).Error; err != nil {
			return err
		}
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&row, "id = ?", 1).Error; err != nil {
			return err
		}
		if row.Revision != input.Revision {
			return errFreeSettingsConflict
		}
		if input.ClearKey {
			row.EncryptedKey = ""
		}
		if input.Key != nil && strings.TrimSpace(*input.Key) != "" {
			sealed, err := Encrypt(s.Config.EncryptionKey, freeKeyContext, strings.TrimSpace(*input.Key))
			if err != nil {
				return err
			}
			row.EncryptedKey = sealed
		}
		row.Enabled, row.BaseURL, row.Model = input.Enabled, input.BaseURL, input.Model
		row.Protocol, row.ImageField, row.DailyLimit = input.Protocol, input.ImageField, input.DailyLimit
		if row.Enabled && (row.BaseURL == "" || row.Model == "" || row.EncryptedKey == "" || row.DailyLimit == 0) {
			return errFreeSettingsInvalid
		}
		row.Revision++
		return tx.Save(&row).Error
	})
	if errors.Is(err, errFreeSettingsConflict) {
		fail(c, 409, err.Error())
		return
	}
	if errors.Is(err, errFreeSettingsInvalid) {
		fail(c, 400, err.Error())
		return
	}
	if err != nil {
		fail(c, 503, "免费生图配置保存失败")
		return
	}
	ok(c, freeSettingsData(row))
}
