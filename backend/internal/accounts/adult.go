package accounts

import (
	"encoding/json"
	"errors"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var errAdultDenied = errors.New("adult access requires administrator approval")
var errStateConflict = errors.New("personal state changed")

func adultStatus(m Member) string {
	if m.AdultStatus == "" {
		return "none"
	}
	return m.AdultStatus
}
func adultApproved(m Member) bool {
	return m.Enabled && m.AdultStatus == "approved" && m.AdultConfirmedAt != nil && m.AdultReviewedAt != nil
}
func adultAllowed(m Member, state State) bool {
	return adultApproved(m) && state.Preferences.Adult && state.Preferences.AgeConfirmedAt != nil
}

// CanAccessAdult always checks the current session, approval and server preference.
func (s *Service) CanAccessAdult(c *gin.Context) (bool, error) {
	m, e := s.member(c)
	if errors.Is(e, gorm.ErrRecordNotFound) {
		return false, nil
	}
	if e != nil {
		return false, e
	}
	if !adultApproved(m) {
		return false, nil
	}
	var row Personal
	e = s.DB.WithContext(c.Request.Context()).First(&row, "user_id = ?", m.ID).Error
	if errors.Is(e, gorm.ErrRecordNotFound) {
		return false, nil
	}
	if e != nil {
		return false, e
	}
	var state State
	if e = json.Unmarshal([]byte(row.State), &state); e != nil {
		return false, e
	}
	return adultAllowed(m, state), nil
}

func (s *Service) requestAdultAccess(c *gin.Context) {
	var input struct {
		ConfirmAdult bool `json:"confirmAdult"`
	}
	if e := decode(c, &input); e != nil || !input.ConfirmAdult {
		fail(c, 400, "必须确认已年满18周岁")
		return
	}
	var m Member
	e := s.DB.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		if e := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&m, "id = ?", current(c).ID).Error; e != nil {
			return e
		}
		if adultStatus(m) == "approved" || adultStatus(m) == "pending" {
			return nil
		}
		now := time.Now().UTC()
		m.AdultStatus = "pending"
		m.AdultRequestedAt = &now
		m.AdultConfirmedAt = &now
		m.AdultReviewedAt = nil
		m.AdultReviewedBy = 0
		m.AdultReviewNote = ""
		return tx.Save(&m).Error
	})
	if e != nil {
		fail(c, 503, "申请提交失败")
		return
	}
	ok(c, gin.H{"user": safeMember(m)})
}

func (s *Service) readAdultAccess(c *gin.Context) {
	allowed, e := s.CanAccessAdult(c)
	if e != nil {
		fail(c, 503, "18+权限校验失败")
		return
	}
	ok(c, gin.H{"user": safeMember(current(c)), "enabled": allowed})
}

func (s *Service) adultPreference(c *gin.Context) {
	var input struct {
		Enabled *bool `json:"enabled"`
	}
	if e := decode(c, &input); e != nil || input.Enabled == nil {
		fail(c, 400, "开关状态无效")
		return
	}
	if e := s.ensureRows(c); e != nil {
		fail(c, 503, "个人状态不可用")
		return
	}
	var m Member
	var row Personal
	var state State
	e := s.DB.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		if e := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&m, "id = ?", current(c).ID).Error; e != nil {
			return e
		}
		if *input.Enabled && !adultApproved(m) {
			return errAdultDenied
		}
		if e := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&row, "user_id = ?", m.ID).Error; e != nil {
			return e
		}
		if e := json.Unmarshal([]byte(row.State), &state); e != nil {
			return e
		}
		state.Preferences.Adult = *input.Enabled
		if *input.Enabled {
			stamp := m.AdultConfirmedAt.UnixMilli()
			state.Preferences.AgeConfirmedAt = &stamp
		}
		row.State = marshal(state)
		row.Revision++
		return tx.Save(&row).Error
	})
	if errors.Is(e, errAdultDenied) {
		fail(c, 403, "请先申请并等待管理员批准18+权限")
		return
	}
	if e != nil {
		fail(c, 503, "18+设置保存失败")
		return
	}
	ok(c, gin.H{"user": safeMember(m), "revision": row.Revision, "state": state})
}
