package app

import (
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/accounts"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"github.com/gin-gonic/gin"
)

func TestGuestCannotReadRestrictedCatalogMediaOrPrivateFiles(t *testing.T) {
	gin.SetMode(gin.TestMode)
	data := t.TempDir()
	version := "12345678901234567890"
	release := filepath.Join(data, "releases", version)
	for path, value := range map[string]any{
		"current.json": map[string]string{"version": version},
		"releases/" + version + "/.private/media.json": map[string]bool{"/p/i/adult.webp": true, "/p/i/safe.webp": false},
		"shared/assets/poses.old.json":                 []any{map[string]any{"id": "safe"}, map[string]any{"id": "adult", "a": 1, "i": "secret-path"}},
		"shared/assets/depths.old.json":                []any{map[string]any{"id": "safe"}, map[string]any{"id": "adult", "line": "全身·性感", "angles": []any{map[string]any{"i": "secret-path"}}}},
	} {
		if e := assets.WriteJSON(filepath.Join(data, path), value); e != nil {
			t.Fatal(e)
		}
	}
	if e := assets.Write(filepath.Join(data, "media/p/i/adult.webp"), []byte("adult")); e != nil {
		t.Fatal(e)
	}
	if e := assets.Write(filepath.Join(data, "media/p/i/safe.webp"), []byte("safe")); e != nil {
		t.Fatal(e)
	}
	if e := assets.Write(filepath.Join(release, ".private/poses.json"), []byte("secret")); e != nil {
		t.Fatal(e)
	}
	r := &Runtime{Data: data, Accounts: &accounts.Service{}}
	engine := gin.New()
	engine.GET("/api/app/catalog/:name", r.adultCatalog)
	engine.NoRoute(r.static)
	for _, check := range []struct {
		path   string
		status int
	}{{"/api/app/catalog/poses", 403}, {"/api/app/catalog/depths", 403}, {"/.private/poses.json", 404}, {"/p/i/adult.webp", 403}, {"/P/i/adult.webp", 404}, {"/p/i/unknown.webp", 404}, {"/p/i/safe.webp", 200}, {"/assets/poses.old.json", 200}, {"/assets/depths.old.json", 200}} {
		w := httptest.NewRecorder()
		engine.ServeHTTP(w, httptest.NewRequest("GET", check.path, nil))
		if w.Code != check.status {
			t.Fatalf("%s returned %d: %s", check.path, w.Code, w.Body.String())
		}
		if strings.Contains(w.Body.String(), "secret-path") || strings.Contains(w.Body.String(), `"id":"adult"`) {
			t.Fatal("old fingerprint leaked restricted record")
		}
		if check.status == 403 && w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("authorization denial can be cached")
		}
	}
}
