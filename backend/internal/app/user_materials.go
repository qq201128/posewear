package app

import (
	"context"
	"errors"

	gormadapter "github.com/casbin/gorm-adapter/v3"
	"github.com/flipped-aurora/gin-vue-admin/server/model/system"
	"gorm.io/gorm"
)

func (r *Runtime) migrateUserMaterialsAdmin(ctx context.Context) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var role system.SysAuthority
		if err := tx.First(&role, "authority_id = ?", 888).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil
			}
			return err
		}
		menu := system.SysBaseMenu{Path: "userMaterials", Name: "userMaterials", Component: "view/posewear/user-materials.vue", Sort: 1, Meta: system.Meta{Title: "用户素材", Icon: "Picture"}}
		if err := tx.Where("name = ?", menu.Name).FirstOrCreate(&menu).Error; err != nil {
			return err
		}
		if err := tx.Model(&role).Association("SysBaseMenus").Append(&menu); err != nil {
			return err
		}
		for _, route := range []struct{ path, method string }{{"/user-materials", "GET"}, {"/user-materials/:id/media/:tier", "GET"}, {"/user-materials/:id/status", "PUT"}} {
			api := system.SysApi{Path: route.path, Method: route.method, Description: "用户私有素材", ApiGroup: "衣姿"}
			if err := tx.Where("path = ? AND method = ?", api.Path, api.Method).FirstOrCreate(&api).Error; err != nil {
				return err
			}
			rule := gormadapter.CasbinRule{Ptype: "p", V0: "888", V1: api.Path, V2: api.Method}
			if err := tx.Where(&rule).FirstOrCreate(&rule).Error; err != nil {
				return err
			}
		}
		return nil
	})
}
