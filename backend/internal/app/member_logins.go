package app

import (
	"context"
	"errors"

	gormadapter "github.com/casbin/gorm-adapter/v3"
	"github.com/flipped-aurora/gin-vue-admin/server/model/system"
	"gorm.io/gorm"
)

func (r *Runtime) migrateMemberLoginsAdmin(ctx context.Context) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var role system.SysAuthority
		if err := tx.First(&role, "authority_id = ?", 888).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil
			}
			return err
		}
		path := "/members/:id/logins"
		api := system.SysApi{Path: path, Method: "GET", Description: "用户登录记录", ApiGroup: "衣姿"}
		if err := tx.Where("path = ? AND method = ?", path, "GET").FirstOrCreate(&api).Error; err != nil {
			return err
		}
		rule := gormadapter.CasbinRule{Ptype: "p", V0: "888", V1: path, V2: "GET"}
		return tx.Where(&rule).FirstOrCreate(&rule).Error
	})
}
