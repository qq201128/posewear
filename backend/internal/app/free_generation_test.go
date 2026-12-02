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

func TestFreeGenerationAdminUpgradeIsIdempotent(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "free-admin.db")), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	connection, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = connection.Close() })
	if err = db.AutoMigrate(&system.SysAuthority{}, &system.SysBaseMenu{}, &system.SysApi{}, &gormadapter.CasbinRule{}); err != nil {
		t.Fatal(err)
	}
	runtime := &Runtime{DB: db}
	if err = runtime.migrateFreeGenerationAdmin(t.Context()); err != nil {
		t.Fatal(err)
	}
	role := system.SysAuthority{AuthorityId: 888, AuthorityName: "admin"}
	other := system.SysAuthority{AuthorityId: 999, AuthorityName: "other"}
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
		if err = runtime.migrateFreeGenerationAdmin(t.Context()); err != nil {
			t.Fatal(err)
		}
	}
	var menus []system.SysBaseMenu
	if err = db.Model(&role).Association("SysBaseMenus").Find(&menus); err != nil || len(menus) != 2 {
		t.Fatal("lost/duplicated menu", menus, err)
	}
	var count int64
	for _, model := range []any{&system.SysApi{}, &gormadapter.CasbinRule{}} {
		column := "path"
		if _, ok := model.(*gormadapter.CasbinRule); ok {
			column = "v1"
		}
		if err = db.Model(model).Where(column+" = ?", "/free-generation/settings").Count(&count).Error; err != nil || count != 2 {
			t.Fatal("duplicate permission", count, err)
		}
	}
	if err = db.Model(&other).Association("SysBaseMenus").Find(&menus); err != nil || len(menus) != 0 {
		t.Fatal("other role granted access", err)
	}
}
