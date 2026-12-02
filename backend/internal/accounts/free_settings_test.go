package accounts

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestFreeSettingsEncryptionValidationAndRevision(t *testing.T) {
	s := linuxDOTestService(t)
	engine := gin.New()
	s.RegisterAdmin(engine.Group("/admin"))
	request := func(method, body, origin string, status int) string {
		t.Helper()
		w := httptest.NewRecorder()
		r := httptest.NewRequest(method, "/admin/free-generation/settings", strings.NewReader(body))
		r.Header.Set("Origin", origin)
		engine.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("HTTP %d: %s", w.Code, w.Body.String())
		}
		if w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("cacheable")
		}
		return w.Body.String()
	}
	request("PUT", `{}`, "https://evil.test", 403)
	base := map[string]any{"enabled": true, "baseUrl": "https://relay.example/v1", "model": "gpt-image-1", "protocol": "json", "imageField": "image[]", "dailyLimit": 3, "revision": 0}
	encode := func() string {
		b, err := json.Marshal(base)
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	request("PUT", encode(), s.Config.Site, 400)
	base["key"] = "free-settings-fixture-secret"
	body := request("PUT", encode(), s.Config.Site, 200)
	if strings.Contains(body, base["key"].(string)) {
		t.Fatal("write leaked key")
	}
	row, err := s.freeSettings(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if row.EncryptedKey == "" || strings.Contains(row.EncryptedKey, base["key"].(string)) {
		t.Fatal("plaintext key")
	}
	key, err := Decrypt(s.Config.EncryptionKey, freeKeyContext, row.EncryptedKey)
	if err != nil || key != base["key"] {
		t.Fatal("key mismatch", err)
	}
	if _, err := Decrypt(s.Config.EncryptionKey, "another-context", row.EncryptedKey); err == nil {
		t.Fatal("missing AAD")
	}
	request("PUT", encode(), s.Config.Site, 409)
	base["revision"], base["key"] = 1, ""
	request("PUT", encode(), s.Config.Site, 200)
	row2, err := s.freeSettings(t.Context())
	if err != nil || row2.EncryptedKey != row.EncryptedKey {
		t.Fatal("blank key overwrote", err)
	}
	body = request("GET", "", "", 200)
	if strings.Contains(body, row.EncryptedKey) || strings.Contains(body, key) {
		t.Fatal("read leaked key")
	}
	base["revision"] = 2
	for _, invalid := range []string{"http://127.0.0.1:8000", "https://user:pass@relay.example/v1", "https://relay.example/v1?key=secret", "https://relay.example/v1#path"} {
		base["baseUrl"] = invalid
		request("PUT", encode(), s.Config.Site, 400)
	}
}

func TestFreeGenerationReadAndInputBoundary(t *testing.T) {
	s := linuxDOTestService(t)
	engine := gin.New()
	engine.GET("/quota", func(c *gin.Context) { c.Set("member", Member{ID: "alice"}); s.readFreeGeneration(c) })
	w := httptest.NewRecorder()
	engine.ServeHTTP(w, httptest.NewRequest("GET", "/quota", nil))
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"enabled":false`) || strings.Contains(w.Body.String(), "encrypted") {
		t.Fatal(w.Code, w.Body.String())
	}
	engine.POST("/input", func(c *gin.Context) {
		if _, _, err := readFreeInput(c); err != nil {
			c.Status(400)
		} else {
			c.Status(200)
		}
	})
	w = httptest.NewRecorder()
	engine.ServeHTTP(w, httptest.NewRequest("POST", "/input", strings.NewReader(`{"model":"unauthorized"}`)))
	if w.Code != 400 {
		t.Fatal("accepted JSON or client model", w.Code)
	}
}
