package app

import (
	"net/http"
	"net/http/httptest"
	"os"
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

// Media missing from the local volume falls back to the asset origin via
// NoRoute. Gin pre-sets 404 for NoRoute handlers, so a successful origin
// image must still be reported as 200 (regression: depth images such as
// /d/img/full_sexy_P034_front.png were served with a 404 status and a
// valid image body, which browsers and fetch() treat as failures).
func TestRemoteMediaReturns200ForOriginImage(t *testing.T) {
	gin.SetMode(gin.TestMode)
	image := []byte("\x89PNG\r\n\x1a\nremote-image")
	origin := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.URL.Path == "/d/img/missing.png" {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write(image)
	}))
	defer origin.Close()
	t.Setenv("POSEWEAR_ASSET_HOST", origin.URL)
	t.Setenv("POSEWEAR_MEDIA_ORIGIN_PROXY", "1")

	data := t.TempDir()
	version := "12345678901234567890"
	for path, value := range map[string]any{
		"current.json": map[string]string{"version": version},
		"releases/" + version + "/.private/media.json": map[string]bool{
			"/d/img/full_single_P034_front.png": false,
			"/d/img/missing.png":                false,
		},
	} {
		if e := assets.WriteJSON(filepath.Join(data, path), value); e != nil {
			t.Fatal(e)
		}
	}
	// The media volume exists in production but holds no /d/ files; the
	// requested image must be fetched from the asset origin instead.
	if e := os.MkdirAll(filepath.Join(data, "media", "d", "img"), 0755); e != nil {
		t.Fatal(e)
	}
	r := &Runtime{Data: data, Site: "https://yixuu.example", Accounts: &accounts.Service{}}
	engine := gin.New()
	engine.NoRoute(r.static)

	w := httptest.NewRecorder()
	engine.ServeHTTP(w, httptest.NewRequest("GET", "/d/img/full_single_P034_front.png", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("remote media returned %d, want 200: %s", w.Code, w.Body.String())
	}
	if w.Body.String() != string(image) {
		t.Fatalf("remote media body = %q, want origin image", w.Body.String())
	}
	if got := w.Header().Get("X-PoseWear-Media-Source"); got != "origin" {
		t.Fatalf("X-PoseWear-Media-Source = %q, want origin", got)
	}
	if got := w.Header().Get("Content-Type"); got != "image/png" {
		t.Fatalf("Content-Type = %q, want image/png", got)
	}

	w = httptest.NewRecorder()
	engine.ServeHTTP(w, httptest.NewRequest("GET", "/d/img/missing.png", nil))
	if w.Code != http.StatusBadGateway {
		t.Fatalf("missing origin media returned %d, want 502", w.Code)
	}
}
