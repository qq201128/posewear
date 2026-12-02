package app

import (
	"context"
	"errors"
	"os"
	"strings"
	"unicode/utf8"

	gormadapter "github.com/casbin/gorm-adapter/v3"
	"github.com/flipped-aurora/gin-vue-admin/server/model/system"
	"github.com/flipped-aurora/gin-vue-admin/server/utils"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

func (r *Runtime) Bootstrap(ctx context.Context) error {
	name := value("POSEWEAR_ADMIN_USERNAME", "admin")
	password := os.Getenv("POSEWEAR_ADMIN_PASSWORD")
	if len(name) < 3 || len(name) > 30 || utf8.RuneCountInString(password) < 12 || len(password) > 72 {
		return errors.New("set administrator username and a 12+ character password (maximum 72 UTF-8 bytes) in the environment")
	}
	engine, e := r.Router()
	if e != nil {
		return e
	}
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var count int64
		if e := tx.Model(&system.SysUser{}).Count(&count).Error; e != nil {
			return e
		}
		if count != 0 {
			return errors.New("administrator already initialized; refusing to overwrite accounts")
		}
		role := system.SysAuthority{AuthorityId: 888, AuthorityName: "衣姿管理员", ParentId: utils.Pointer[uint](0), DefaultRouter: "materials"}
		if e := tx.Create(&role).Error; e != nil {
			return e
		}
		user := system.SysUser{UUID: uuid.New(), Username: name, Password: utils.BcryptHash(password), NickName: "衣姿管理员", AuthorityId: 888, Enable: 1}
		if e := tx.Create(&user).Error; e != nil {
			return e
		}
		if e := tx.Model(&user).Association("Authorities").Append(&role); e != nil {
			return e
		}
		menus := []system.SysBaseMenu{}
		for j, x := range []struct{ Name, Title, Component, Icon string }{
			{"materials", "素材管理", "view/posewear/materials.vue", "Picture"},
			{"userMaterials", "用户素材", "view/posewear/user-materials.vue", "Picture"},
			{"members", "网站用户", "view/posewear/members.vue", "User"},
			{"publishing", "发布与回滚", "view/posewear/publishing.vue", "Upload"},
			{"loginSettings", "登录设置", "view/posewear/login-settings.vue", "Key"},
			{"freeGeneration", "免费生图", "view/posewear/free-generation.vue", "Picture"},
			{"adminUsers", "管理员", "view/superAdmin/user/user.vue", "UserFilled"},
			{"authority", "角色权限", "view/superAdmin/authority/authority.vue", "Lock"},
			{"menu", "菜单管理", "view/superAdmin/menu/menu.vue", "Menu"},
			{"api", "接口权限", "view/superAdmin/api/api.vue", "Connection"},
		} {
			menus = append(menus, system.SysBaseMenu{Path: x.Name, Name: x.Name, Component: x.Component, Sort: j, Meta: system.Meta{Title: x.Title, Icon: x.Icon}})
		}
		if e := tx.Create(&menus).Error; e != nil {
			return e
		}
		if e := tx.Model(&role).Association("SysBaseMenus").Replace(menus); e != nil {
			return e
		}
		if e := tx.AutoMigrate(&gormadapter.CasbinRule{}); e != nil {
			return e
		}
		for _, route := range engine.Routes() {
			if !strings.HasPrefix(route.Path, "/api/admin/") {
				continue
			}
			path := strings.TrimPrefix(route.Path, "/api/admin")
			for _, prefix := range []string{"/system/", "/autoCode/", "/init/"} {
				if strings.HasPrefix(path, prefix) {
					path = ""
				}
			}
			if path == "" {
				continue
			}
			if e := tx.Create(&gormadapter.CasbinRule{Ptype: "p", V0: "888", V1: path, V2: route.Method}).Error; e != nil {
				return e
			}
			if e := tx.Create(&system.SysApi{Path: path, Method: route.Method, Description: path, ApiGroup: "衣姿"}).Error; e != nil {
				return e
			}
		}
		return nil
	})
}
