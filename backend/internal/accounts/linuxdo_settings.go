package accounts

import (
	"context"
	"errors"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const linuxDOSecretContext = "posewear:oauth:linuxdo:client-secret"

type LinuxDOSettings struct {
	ID              uint `gorm:"primaryKey"`
	Enabled         bool
	ClientID        string `gorm:"size:256"`
	EncryptedSecret string `json:"-" gorm:"type:text"`
	Revision        uint64
}

func (LinuxDOSettings) TableName() string { return "pw_linuxdo_settings" }

func (s *Service) linuxDOSettings(ctx context.Context) (LinuxDOSettings, error) {
	var row LinuxDOSettings
	err := s.DB.WithContext(ctx).First(&row, "id = ?", 1).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return LinuxDOSettings{ID: 1}, nil
	}
	return row, err
}

func (s *Service) linuxDOCallbackURL() string {
	return strings.TrimRight(s.Config.Site, "/") + "/api/app/auth/linuxdo/callback"
}

func (s *Service) linuxDOSettingsData(row LinuxDOSettings) gin.H {
	return gin.H{"enabled": row.Enabled, "clientId": row.ClientID, "hasClientSecret": row.EncryptedSecret != "",
		"revision": row.Revision, "callbackUrl": s.linuxDOCallbackURL()}
}

func (s *Service) loginProviders(c *gin.Context) {
	row, err := s.linuxDOSettings(c.Request.Context())
	if err != nil {
		fail(c, 503, "授权登录配置读取失败")
		return
	}
	ok(c, gin.H{"linuxdo": gin.H{"enabled": row.Enabled}})
}

func (s *Service) readLinuxDOSettings(c *gin.Context) {
	row, err := s.linuxDOSettings(c.Request.Context())
	if err != nil {
		fail(c, 503, "授权登录配置读取失败")
		return
	}
	ok(c, s.linuxDOSettingsData(row))
}

var errLinuxDOSettingsConflict = errors.New("Linux DO settings changed")
var errLinuxDOSettingsInvalid = errors.New("Linux DO client credentials required")

func (s *Service) writeLinuxDOSettings(c *gin.Context) {
	var input struct {
		Enabled      bool    `json:"enabled"`
		ClientID     string  `json:"clientId"`
		ClientSecret *string `json:"clientSecret"`
		Revision     uint64  `json:"revision"`
	}
	if err := decode(c, &input); err != nil || len(input.ClientID) > 256 || (input.ClientSecret != nil && len(*input.ClientSecret) > 4096) {
		fail(c, 400, "授权登录配置无效")
		return
	}
	var saved LinuxDOSettings
	err := s.DB.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&LinuxDOSettings{ID: 1}).Error; err != nil {
			return err
		}
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&saved, "id = ?", 1).Error; err != nil {
			return err
		}
		if saved.Revision != input.Revision {
			return errLinuxDOSettingsConflict
		}
		if input.ClientSecret != nil && *input.ClientSecret != "" {
			sealed, err := Encrypt(s.Config.EncryptionKey, linuxDOSecretContext, *input.ClientSecret)
			if err != nil {
				return err
			}
			saved.EncryptedSecret = sealed
		}
		saved.ClientID, saved.Enabled = strings.TrimSpace(input.ClientID), input.Enabled
		if saved.Enabled && (saved.ClientID == "" || saved.EncryptedSecret == "") {
			return errLinuxDOSettingsInvalid
		}
		saved.Revision++
		return tx.Save(&saved).Error
	})
	if errors.Is(err, errLinuxDOSettingsConflict) {
		fail(c, 409, "授权登录配置已更新，请重新加载")
		return
	}
	if errors.Is(err, errLinuxDOSettingsInvalid) {
		fail(c, 400, "启用前请填写 Client ID 和 Client Secret")
		return
	}
	if err != nil {
		fail(c, 503, "授权登录配置保存失败")
		return
	}
	ok(c, s.linuxDOSettingsData(saved))
}
