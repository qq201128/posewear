package usermaterials

import (
	"encoding/json"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func (s *Service) RegisterMember(g *gin.RouterGroup) {
	g = g.Group("/me/materials", privateHeaders)
	g.GET("", func(c *gin.Context) { s.list(c, false) })
	g.POST("", s.upload)
	g.POST("/resolve", s.resolve)
	g.PUT("/:id", s.edit)
	g.DELETE("/:id", s.remove)
	g.GET("/:id/media/:tier", func(c *gin.Context) { s.media(c, false) })
}
func (s *Service) list(c *gin.Context, admin bool) {
	page, size, err := pagination(c)
	if err != nil {
		fail(c, 400, err)
		return
	}
	db := s.DB.WithContext(c.Request.Context()).Model(&Material{})
	if !admin {
		db = db.Where("owner_id = ? AND removed_at IS NULL", owner(c))
	} else if id := c.Query("ownerId"); id != "" {
		db = db.Where("owner_id = ?", id)
	}
	if kind := c.Query("type"); kind != "" {
		if !validType(kind) {
			message(c, 400, "素材类型无效")
			return
		}
		db = db.Where("type = ?", kind)
	}
	if admin {
		switch c.Query("state") {
		case "":
		case "active":
			db = db.Where("removed_at IS NULL AND disabled = ?", false)
		case "removed":
			db = db.Where("removed_at IS NOT NULL")
		case "disabled":
			db = db.Where("disabled = ?", true)
		default:
			message(c, 400, "素材状态无效")
			return
		}
	}
	if q := c.Query("q"); q != "" {
		if len(q) > 240 {
			message(c, 400, "搜索内容过长")
			return
		}
		db = db.Where("id LIKE ? OR payload LIKE ?", "%"+q+"%", "%"+q+"%")
	}
	var total int64
	if err = db.Count(&total).Error; err != nil {
		fail(c, 503, err)
		return
	}
	var rows []Material
	if err = db.Order("created_at DESC,id").Offset((page - 1) * size).Limit(size).Find(&rows).Error; err != nil {
		fail(c, 503, err)
		return
	}
	items := make([]gin.H, 0, len(rows))
	for _, row := range rows {
		item, err := s.item(row, admin)
		if err != nil {
			fail(c, 500, err)
			return
		}
		items = append(items, item)
	}
	if admin && len(rows) > 0 {
		ids := make([]string, 0, len(rows))
		for _, row := range rows {
			ids = append(ids, row.OwnerID)
		}
		var members []struct{ ID, Username string }
		if err = s.DB.WithContext(c.Request.Context()).Table("pw_members").Select("id,username").Where("id IN ?", ids).Find(&members).Error; err != nil {
			fail(c, 503, err)
			return
		}
		names := map[string]string{}
		for _, m := range members {
			names[m.ID] = m.Username
		}
		for i, row := range rows {
			items[i]["username"] = names[row.OwnerID]
		}
	}
	respond(c, gin.H{"list": items, "total": total, "page": page, "pageSize": size})
}
func (s *Service) resolve(c *gin.Context) {
	var input struct {
		Keys []string `json:"keys"`
	}
	if err := decode(c, &input); err != nil || len(input.Keys) > 100 {
		message(c, 400, "素材查询无效")
		return
	}
	items := []gin.H{}
	requested := map[string]bool{}
	for _, key := range input.Keys {
		_, private := privateID(key)
		if !private {
			message(c, 400, "素材编号无效")
			return
		}
		requested[key] = true
	}
	rows, err := s.resolveRows(c.Request.Context(), owner(c), input.Keys)
	if err != nil {
		fail(c, 503, err)
		return
	}
	for _, row := range rows {
		if !requested[prefix(row.Type)+"user_"+row.ID] {
			continue
		}
		item, err := s.item(row, false)
		if err != nil {
			fail(c, 500, err)
			return
		}
		items = append(items, item)
	}
	respond(c, gin.H{"list": items})
}

var textFields = map[string]int{"ti": 180, "cat": 80, "catEn": 80, "kw": 2000, "zh": 4000, "en": 4000, "ja": 4000, "no": 80, "sec": 80, "len": 80, "st": 80, "line": 80, "lineEn": 80, "lineJa": 80}

func editPayload(previous string, input map[string]any) (string, error) {
	var payload map[string]any
	if err := json.Unmarshal([]byte(previous), &payload); err != nil {
		return "", err
	}
	if len(input) == 0 {
		return "", errors.New("素材资料不能为空")
	}
	for field, value := range input {
		limit, allowed := textFields[field]
		text, ok := value.(string)
		if !allowed || !ok || utf8.RuneCountInString(text) > limit {
			return "", errors.New("素材资料字段无效或过长")
		}
		payload[field] = strings.TrimSpace(text)
	}
	if payload["ti"] == "" {
		return "", errors.New("素材名称不能为空")
	}
	encoded, err := json.Marshal(payload)
	return string(encoded), err
}
func (s *Service) edit(c *gin.Context) {
	var input struct {
		Revision uint64         `json:"revision"`
		Payload  map[string]any `json:"payload"`
	}
	if err := decode(c, &input); err != nil {
		fail(c, 400, err)
		return
	}
	row, err := s.owned(c, false)
	if err != nil {
		rowFailure(c, err)
		return
	}
	payload, err := editPayload(row.Payload, input.Payload)
	if err != nil {
		fail(c, 400, err)
		return
	}
	result := s.DB.WithContext(c.Request.Context()).Model(&Material{}).Where("id = ? AND owner_id = ? AND revision = ? AND removed_at IS NULL", row.ID, owner(c), input.Revision).Updates(map[string]any{"payload": payload, "revision": gorm.Expr("revision + 1")})
	if !updated(c, result) {
		return
	}
	row, err = s.owned(c, false)
	if err != nil {
		rowFailure(c, err)
		return
	}
	item, err := s.item(row, false)
	if err != nil {
		fail(c, 500, err)
		return
	}
	respond(c, item)
}
func (s *Service) remove(c *gin.Context) {
	var input struct {
		Revision uint64 `json:"revision"`
	}
	if err := decode(c, &input); err != nil {
		fail(c, 400, err)
		return
	}
	row, err := s.owned(c, false)
	if err != nil {
		rowFailure(c, err)
		return
	}
	result := s.DB.WithContext(c.Request.Context()).Model(&Material{}).Where("id = ? AND owner_id = ? AND revision = ? AND removed_at IS NULL", row.ID, owner(c), input.Revision).Updates(map[string]any{"removed_at": time.Now().UTC(), "revision": gorm.Expr("revision + 1")})
	if updated(c, result) {
		respond(c, gin.H{})
	}
}
func rowFailure(c *gin.Context, err error) {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		message(c, 404, "素材不存在或不可用")
	} else {
		fail(c, 503, err)
	}
}
func updated(c *gin.Context, result *gorm.DB) bool {
	if result.Error != nil {
		fail(c, 503, result.Error)
		return false
	}
	if result.RowsAffected != 1 {
		message(c, 409, "素材已更新，请刷新后重试")
		return false
	}
	return true
}
