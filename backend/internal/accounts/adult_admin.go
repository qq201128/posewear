package accounts

import (
	"encoding/json"
	"errors"
	"time"
	"unicode/utf8"

	"github.com/flipped-aurora/gin-vue-admin/server/utils"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func (s *Service) reviewMember(c *gin.Context) {
	var input struct {
		Enabled     *bool  `json:"enabled"`
		AdultAccess string `json:"adultAccess"`
		ReviewNote  string `json:"reviewNote"`
	}
	if e := decode(c, &input); e != nil || (input.Enabled == nil && input.AdultAccess == "") || utf8.RuneCountInString(input.ReviewNote) > 500 || (input.AdultAccess != "" && !in(input.AdultAccess, "approved", "rejected", "none")) {
		fail(c, 400, "审核状态无效")
		return
	}
	var reviewer uint
	if input.AdultAccess != "" {
		if _, exists := c.Get("claims"); !exists {
			fail(c, 403, "需要管理员身份审核")
			return
		}
		reviewer = utils.GetUserID(c)
		if reviewer == 0 {
			fail(c, 403, "需要管理员身份审核")
			return
		}
	}
	e := s.DB.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		var m Member
		if e := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&m, "id = ?", c.Param("id")).Error; e != nil {
			return e
		}
		if input.Enabled != nil {
			m.Enabled = *input.Enabled
			m.SessionVersion++
		}
		if input.AdultAccess != "" {
			if input.AdultAccess == "approved" && (m.AdultStatus != "pending" || m.AdultConfirmedAt == nil || !m.Enabled) {
				return errAdultDenied
			}
			now := time.Now().UTC()
			m.AdultStatus = input.AdultAccess
			m.AdultReviewedAt = &now
			m.AdultReviewedBy = reviewer
			m.AdultReviewNote = input.ReviewNote
			if input.AdultAccess != "approved" {
				var row Personal
				e := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&row, "user_id = ?", m.ID).Error
				if e != nil && !errors.Is(e, gorm.ErrRecordNotFound) {
					return e
				}
				if e == nil {
					var state State
					if e = json.Unmarshal([]byte(row.State), &state); e != nil {
						return e
					}
					state.Preferences.Adult = false
					row.State = marshal(state)
					row.Revision++
					if e = tx.Save(&row).Error; e != nil {
						return e
					}
				}
			}
		}
		return tx.Save(&m).Error
	})
	if errors.Is(e, gorm.ErrRecordNotFound) {
		fail(c, 404, "用户不存在")
		return
	}
	if errors.Is(e, errAdultDenied) {
		fail(c, 409, "只能批准已成年确认且待审核的正常账号")
		return
	}
	if e != nil {
		fail(c, 503, "用户审核保存失败")
		return
	}
	ok(c, gin.H{})
}
