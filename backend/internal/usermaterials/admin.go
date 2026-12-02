package usermaterials

import (
	"github.com/flipped-aurora/gin-vue-admin/server/utils"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func (s *Service) RegisterAdmin(g *gin.RouterGroup) {
	g = g.Group("/user-materials", privateHeaders)
	g.Use(func(c *gin.Context) {
		if c.Request.Method != "GET" && c.GetHeader("Origin") != s.Site {
			message(c, 403, "只接受本站请求")
			return
		}
		c.Next()
	})
	g.GET("", func(c *gin.Context) { s.list(c, true) })
	g.GET("/:id/media/:tier", func(c *gin.Context) { s.media(c, true) })
	g.PUT("/:id/status", s.status)
}
func (s *Service) status(c *gin.Context) {
	var input struct {
		Revision uint64 `json:"revision"`
		Disabled *bool  `json:"disabled"`
	}
	if err := decode(c, &input); err != nil || input.Disabled == nil {
		message(c, 400, "素材状态无效")
		return
	}
	actor := utils.GetUserID(c)
	if actor == 0 {
		message(c, 403, "需要管理员身份")
		return
	}
	err := s.DB.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		result := tx.Model(&Material{}).Where("id = ? AND revision = ?", c.Param("id"), input.Revision).Updates(map[string]any{"disabled": *input.Disabled, "revision": gorm.Expr("revision + 1")})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return errConflict
		}
		return tx.Create(&Audit{Actor: actor, MaterialID: c.Param("id"), Disabled: *input.Disabled}).Error
	})
	if err == errConflict {
		message(c, 409, "素材已更新，请刷新后重试")
		return
	}
	if err != nil {
		fail(c, 503, err)
		return
	}
	respond(c, gin.H{"revision": input.Revision + 1, "disabled": *input.Disabled})
}
