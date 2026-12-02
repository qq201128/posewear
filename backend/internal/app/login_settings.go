package app

import (
	"context"
	"errors"

	gormadapter "github.com/casbin/gorm-adapter/v3"
	"github.com/flipped-aurora/gin-vue-admin/server/model/system"
	"gorm.io/gorm"
)

// Existing installations cannot rerun Bootstrap, which intentionally refuses to overwrite administrators.
func (r *Runtime) migrateLoginSettingsAdmin(ctx context.Context) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var role system.SysAuthority
		if err := tx.First(&role, "authority_id = ?", 888).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil
			}
			return err
		}
		menu := system.SysBaseMenu{Path: "loginSettings", Name: "loginSettings", Component: "view/posewear/login-settings.vue",
			Sort: 3, Meta: system.Meta{Title: "登录设置", Icon: "Key"}}
		if err := tx.Where("name = ?", menu.Name).FirstOrCreate(&menu).Error; err != nil {
			return err
		}
		if err := tx.Model(&role).Association("SysBaseMenus").Append(&menu); err != nil {
			return err
		}
		for _, method := range []string{"GET", "PUT"} {
			path := "/login-providers/linuxdo"
			api := system.SysApi{Path: path, Method: method, Description: "Linux DO 登录设置", ApiGroup: "衣姿"}
			if err := tx.Where("path = ? AND method = ?", path, method).FirstOrCreate(&api).Error; err != nil {
				return err
			}
			rule := gormadapter.CasbinRule{Ptype: "p", V0: "888", V1: path, V2: method}
			if err := tx.Where(&rule).FirstOrCreate(&rule).Error; err != nil {
				return err
			}
		}
		return nil
	})
}
