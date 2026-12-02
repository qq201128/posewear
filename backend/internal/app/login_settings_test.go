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

func TestLoginSettingsUpgradeIsIdempotent(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "admin.db")), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	sql, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = sql.Close() })
	if err = db.AutoMigrate(&system.SysAuthority{}, &system.SysBaseMenu{}, &system.SysApi{}, &gormadapter.CasbinRule{}); err != nil {
		t.Fatal(err)
	}
	runtime := &Runtime{DB: db}
	if err = runtime.migrateLoginSettingsAdmin(t.Context()); err != nil {
		t.Fatal("fresh installation", err)
	}
	role := system.SysAuthority{AuthorityId: 888, AuthorityName: "Existing administrator"}
	other := system.SysAuthority{AuthorityId: 999, AuthorityName: "Unprivileged"}
	menu := system.SysBaseMenu{Name: "existingMenu", Path: "existing"}
	for _, value := range []any{&role, &other, &menu} {
		if err = db.Create(value).Error; err != nil {
			t.Fatal(err)
		}
	}
	if err = db.Model(&role).Association("SysBaseMenus").Append(&menu); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err = runtime.migrateLoginSettingsAdmin(t.Context()); err != nil {
			t.Fatal(err)
		}
	}
	var menus []system.SysBaseMenu
	if err = db.Model(&role).Association("SysBaseMenus").Find(&menus); err != nil || len(menus) != 2 {
		t.Fatalf("existing menus lost or duplicated: %d, %v", len(menus), err)
	}
	var count int64
	if err = db.Model(&system.SysApi{}).Where("path = ?", "/login-providers/linuxdo").Count(&count).Error; err != nil || count != 2 {
		t.Fatal("API migration duplicated", count, err)
	}
	if err = db.Model(&gormadapter.CasbinRule{}).Where("v1 = ?", "/login-providers/linuxdo").Count(&count).Error; err != nil || count != 2 {
		t.Fatal("policy migration duplicated", count, err)
	}
	if err = db.Model(&other).Association("SysBaseMenus").Find(&menus); err != nil || len(menus) != 0 {
		t.Fatal("granted another role access", err)
	}
}
