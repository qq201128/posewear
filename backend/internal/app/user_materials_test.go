package app

import (
	"path/filepath"
	"testing"

	gormadapter "github.com/casbin/gorm-adapter/v3"
	"github.com/flipped-aurora/gin-vue-admin/server/model/system"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func TestUserMaterialsAdminUpgradeIsIdempotent(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "private-admin.db")), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	connection, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { connection.Close() })
	if err = db.AutoMigrate(&system.SysAuthority{}, &system.SysBaseMenu{}, &system.SysApi{}, &gormadapter.CasbinRule{}); err != nil {
		t.Fatal(err)
	}
	runtime := &Runtime{DB: db}
	if err = runtime.migrateUserMaterialsAdmin(t.Context()); err != nil {
		t.Fatal(err)
	}
	role, other := system.SysAuthority{AuthorityId: 888, AuthorityName: "admin"}, system.SysAuthority{AuthorityId: 999, AuthorityName: "other"}
	menu := system.SysBaseMenu{Name: "existing", Path: "existing"}
	for _, value := range []any{&role, &other, &menu} {
		if err = db.Create(value).Error; err != nil {
			t.Fatal(err)
		}
	}
	if err = db.Model(&role).Association("SysBaseMenus").Append(&menu); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err = runtime.migrateUserMaterialsAdmin(t.Context()); err != nil {
			t.Fatal(err)
		}
		if err = runtime.migrateMemberLoginsAdmin(t.Context()); err != nil {
			t.Fatal(err)
		}
	}
	var menus []system.SysBaseMenu
	if err = db.Model(&role).Association("SysBaseMenus").Find(&menus); err != nil || len(menus) != 2 {
		t.Fatal("existing menus lost or duplicated", err, menus)
	}
	var count int64
	if err = db.Model(&system.SysApi{}).Where("path LIKE ?", "/user-materials%").Count(&count).Error; err != nil || count != 3 {
		t.Fatal("API migration", count, err)
	}
	if err = db.Model(&gormadapter.CasbinRule{}).Where("v0 = ? AND v1 LIKE ?", "888", "/user-materials%").Count(&count).Error; err != nil || count != 3 {
		t.Fatal("permission migration", count, err)
	}
	if err = db.Model(&other).Association("SysBaseMenus").Find(&menus); err != nil || len(menus) != 0 {
		t.Fatal("unrelated role granted access", err)
	}
	if err = db.Model(&system.SysApi{}).Where("path = ?", "/members/:id/logins").Count(&count).Error; err != nil || count != 1 {
		t.Fatal("duplicate member logins API", count, err)
	}
	if err = db.Model(&gormadapter.CasbinRule{}).Where("v0 = ? AND v1 = ?", "888", "/members/:id/logins").Count(&count).Error; err != nil || count != 1 {
		t.Fatal("duplicate member login permission", count, err)
	}
}
