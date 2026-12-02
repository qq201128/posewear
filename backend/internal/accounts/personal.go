package accounts

import (
	"encoding/json"
	"errors"
	"net/url"
	"regexp"
	"strconv"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var materialKey = regexp.MustCompile(`^[a-z]+:[a-zA-Z0-9_.-]{1,175}$`)

func validState(s State) bool {
	if s.Favorites == nil || s.References == nil || len(s.Favorites) > 20000 || len(s.References) > 1000 {
		return false
	}
	for _, k := range s.Favorites {
		if !materialKey.MatchString(k) {
			return false
		}
	}
	for _, r := range s.References {
		if !materialKey.MatchString(r.K) || r.AI < 0 || r.AI > 1000 {
			return false
		}
	}
	p := s.Preferences
	if !in(p.Theme, "system", "light", "dark") || !in(p.UILocale, "zh", "en", "ja", "vi") || !in(p.Lang, "zh", "en") || !in(p.TL, "zh", "en") {
		return false
	}
	return (!p.Adult || p.AgeConfirmedAt != nil) && (p.AgeConfirmedAt == nil || *p.AgeConfirmedAt >= 0)
}
func in(s string, values ...string) bool {
	for _, v := range values {
		if v == s {
			return true
		}
	}
	return false
}
func (s *Service) readState(c *gin.Context) {
	if e := s.ensureRows(c); e != nil {
		fail(c, 503, "个人状态不可用")
		return
	}
	var row Personal
	if e := s.DB.WithContext(c.Request.Context()).First(&row, "user_id = ?", current(c).ID).Error; e != nil {
		fail(c, 503, "个人状态不可用")
		return
	}
	var state State
	if e := json.Unmarshal([]byte(row.State), &state); e != nil {
		fail(c, 500, "个人状态数据无效")
		return
	}
	if !adultApproved(current(c)) {
		state.Preferences.Adult = false
	}
	ok(c, gin.H{"revision": row.Revision, "state": state})
}
func (s *Service) writeState(c *gin.Context) {
	var input struct {
		Revision uint64 `json:"revision"`
		State    State  `json:"state"`
	}
	if e := decode(c, &input); e != nil || !validState(input.State) {
		fail(c, 400, "个人状态数据无效")
		return
	}
	if e := s.ensureRows(c); e != nil {
		fail(c, 503, "个人状态不可用")
		return
	}
	e := s.DB.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		var m Member
		if e := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&m, "id = ?", current(c).ID).Error; e != nil {
			return e
		}
		if input.State.Preferences.Adult && !adultApproved(m) {
			return errAdultDenied
		}
		r := tx.Model(&Personal{}).Where("user_id = ? AND revision = ?", m.ID, input.Revision).Updates(map[string]any{"state": marshal(input.State), "revision": gorm.Expr("revision + 1")})
		if r.Error != nil {
			return r.Error
		}
		if r.RowsAffected != 1 {
			return errStateConflict
		}
		return nil
	})
	if errors.Is(e, errAdultDenied) {
		fail(c, 403, "18+需要管理员批准")
		return
	}
	if errors.Is(e, errStateConflict) {
		fail(c, 409, "云端数据已更新，请选择要保留的版本")
		return
	}
	if e != nil {
		fail(c, 503, "个人状态保存失败")
		return
	}
	ok(c, gin.H{"revision": input.Revision + 1, "state": input.State})
}
func validProvider(p Provider) bool {
	if !in(p.Prov, "openai", "gemini", "seedream", "custom") || !in(p.Field, "image", "image[]") || !in(p.Proto, "edits", "json", "xai", "gemini") || len(p.Model) > 200 || len(p.Base) > 2048 || (p.Key != nil && len(*p.Key) > 8192) {
		return false
	}
	if p.Base != "" {
		u, e := url.Parse(p.Base)
		if e != nil || !in(u.Scheme, "https", "http") || u.Host == "" || u.User != nil {
			return false
		}
	}
	return true
}
func (s *Service) configRow(c *gin.Context) (APIConfig, error) {
	var row APIConfig
	if e := s.ensureRows(c); e != nil {
		return row, e
	}
	e := s.DB.WithContext(c.Request.Context()).First(&row, "user_id = ?", current(c).ID).Error
	return row, e
}
func configData(row APIConfig) (gin.H, error) {
	var p map[string]any
	if e := json.Unmarshal([]byte(row.Metadata), &p); e != nil {
		return nil, e
	}
	delete(p, "key")
	p["hasKey"] = row.EncryptedKey != ""
	return gin.H{"revision": row.Revision, "config": p}, nil
}
func (s *Service) readConfig(c *gin.Context) {
	row, e := s.configRow(c)
	if e != nil {
		fail(c, 503, "API 配置不可用")
		return
	}
	d, e := configData(row)
	if e != nil {
		fail(c, 500, "API 配置数据无效")
		return
	}
	ok(c, d)
}
func (s *Service) writeConfig(c *gin.Context) {
	var input struct {
		Revision uint64   `json:"revision"`
		Config   Provider `json:"config"`
	}
	if e := decode(c, &input); e != nil || !validProvider(input.Config) {
		fail(c, 400, "API 配置无效")
		return
	}
	row, e := s.configRow(c)
	if e != nil {
		fail(c, 503, "API 配置不可用")
		return
	}
	sealed := row.EncryptedKey
	if input.Config.Key != nil {
		sealed, e = Encrypt(s.Config.EncryptionKey, current(c).ID, *input.Config.Key)
		if e != nil {
			fail(c, 500, "API 密钥加密失败")
			return
		}
	}
	input.Config.Key = nil
	r := s.DB.WithContext(c.Request.Context()).Model(&APIConfig{}).Where("user_id = ? AND revision = ?", current(c).ID, input.Revision).Updates(map[string]any{"metadata": marshal(input.Config), "encrypted_key": sealed, "revision": gorm.Expr("revision + 1")})
	if r.Error != nil {
		fail(c, 503, "API 配置保存失败")
		return
	}
	if r.RowsAffected != 1 {
		fail(c, 409, "云端 API 配置已更新，请重新加载后再保存")
		return
	}
	row.Metadata = marshal(input.Config)
	row.EncryptedKey = sealed
	row.Revision = input.Revision + 1
	d, e := configData(row)
	if e != nil {
		fail(c, 500, "API 配置数据无效")
		return
	}
	ok(c, d)
}
func (s *Service) clearConfig(c *gin.Context) {
	row, e := s.configRow(c)
	if e != nil {
		fail(c, 503, "API 配置不可用")
		return
	}
	r := s.DB.WithContext(c.Request.Context()).Model(&APIConfig{}).Where("user_id = ? AND revision = ?", current(c).ID, row.Revision).Updates(map[string]any{"metadata": marshal(DefaultProvider()), "encrypted_key": "", "revision": gorm.Expr("revision + 1")})
	if r.Error != nil || r.RowsAffected != 1 {
		fail(c, 409, "API 配置已变化")
		return
	}
	s.readConfig(c)
}
func (s *Service) revealKey(c *gin.Context) {
	var input struct{}
	if e := decode(c, &input); e != nil {
		fail(c, 400, "请求无效")
		return
	}
	row, e := s.configRow(c)
	if e != nil {
		fail(c, 503, "API 配置不可用")
		return
	}
	key, e := Decrypt(s.Config.EncryptionKey, current(c).ID, row.EncryptedKey)
	if e != nil {
		fail(c, 500, "API 密钥解密失败，请重新保存密钥")
		return
	}
	ok(c, gin.H{"key": key})
}
func (s *Service) RegisterAdmin(g *gin.RouterGroup) {
	g.GET("/free-generation/settings", s.origin, s.readFreeSettings)
	g.PUT("/free-generation/settings", s.origin, s.writeFreeSettings)
	settings := g.Group("/login-providers", s.origin)
	settings.GET("/linuxdo", s.readLinuxDOSettings)
	settings.PUT("/linuxdo", s.writeLinuxDOSettings)
	g.GET("/members", func(c *gin.Context) {
		page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
		size, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
		if page < 1 || size < 1 || size > 100 {
			fail(c, 400, "分页参数无效")
			return
		}
		db := s.DB.WithContext(c.Request.Context()).Model(&Member{})
		if q := c.Query("q"); q != "" {
			db = db.Where("username LIKE ?", "%"+q+"%")
		}
		if status := c.Query("adultStatus"); status != "" {
			if !in(status, "none", "pending", "approved", "rejected") {
				fail(c, 400, "审批状态无效")
				return
			}
			db = db.Where("adult_status = ?", status)
		}
		var total int64
		if e := db.Count(&total).Error; e != nil {
			fail(c, 503, "用户列表不可用")
			return
		}
		var list []Member
		if e := db.Order("created_at DESC").Offset((page - 1) * size).Limit(size).Find(&list).Error; e != nil {
			fail(c, 503, "用户列表不可用")
			return
		}
		ok(c, gin.H{"list": list, "total": total, "page": page, "pageSize": size})
	})
	g.PUT("/members/:id", s.reviewMember)
	g.POST("/members/:id/password", func(c *gin.Context) {
		var input struct {
			Password string `json:"password"`
		}
		if e := decode(c, &input); e != nil || utf8.RuneCountInString(input.Password) < 8 || utf8.RuneCountInString(input.Password) > 128 {
			fail(c, 400, "密码格式无效")
			return
		}
		hash, e := HashPassword(input.Password)
		if e != nil {
			fail(c, 500, "密码处理失败")
			return
		}
		r := s.DB.WithContext(c.Request.Context()).Model(&Member{}).Where("id = ?", c.Param("id")).Updates(map[string]any{"password_hash": hash, "session_version": gorm.Expr("session_version + 1")})
		if r.Error != nil {
			fail(c, 503, "密码更新失败")
			return
		}
		if r.RowsAffected == 0 {
			fail(c, 404, "用户不存在")
			return
		}
		ok(c, gin.H{})
	})
}
