package accounts

import (
	"errors"
	"net/netip"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type MemberLogin struct {
	ID        uint64    `json:"id" gorm:"primaryKey"`
	MemberID  string    `json:"-" gorm:"type:char(36);index:member_login_time,priority:1"`
	IP        string    `json:"ip" gorm:"size:45;index"`
	Method    string    `json:"method" gorm:"size:16"`
	UserAgent string    `json:"userAgent" gorm:"size:512"`
	CreatedAt time.Time `json:"createdAt" gorm:"index:member_login_time,priority:2"`
}

func (MemberLogin) TableName() string { return "pw_member_logins" }

func loginIP(c *gin.Context) (string, error) {
	ip, err := netip.ParseAddr(c.ClientIP())
	if err != nil {
		return "", errors.New("invalid login client IP")
	}
	return ip.Unmap().String(), nil
}
func (s *Service) recordLogin(c *gin.Context, member Member, method string) error {
	if !in(method, "password", "linuxdo") {
		return errors.New("invalid login method")
	}
	ip, err := loginIP(c)
	if err != nil {
		return err
	}
	agent := []rune(strings.ToValidUTF8(c.GetHeader("User-Agent"), ""))
	if len(agent) > 512 {
		agent = agent[:512]
	}
	return s.DB.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		var current Member
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&current, "id = ? AND enabled = ? AND session_version = ?", member.ID, true, member.SessionVersion).Error; err != nil {
			return err
		}
		now := time.Now().UTC()
		if err := tx.Create(&MemberLogin{MemberID: member.ID, IP: ip, Method: method, UserAgent: string(agent), CreatedAt: now}).Error; err != nil {
			return err
		}
		return tx.Model(&current).Updates(map[string]any{"last_login_ip": ip, "last_login_at": now, "login_count": gorm.Expr("login_count + 1")}).Error
	})
}
