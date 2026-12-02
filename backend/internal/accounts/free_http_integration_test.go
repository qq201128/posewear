//go:build integration

package accounts

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

func TestFreeGenerationRealHTTPAuthAndSettlement(t *testing.T) {
	s := freeMySQLService(t)
	s.Redis = redis.NewClient(&redis.Options{Addr: os.Getenv("POSEWEAR_TEST_REDIS_ADDR")})
	if err := s.Redis.Ping(t.Context()).Err(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = s.Redis.Close() })
	member := Member{ID: uuid.NewString(), Username: "free-" + uuid.NewString()[:12], Enabled: true}
	if err := s.DB.Create(&member).Error; err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		s.DB.Where("user_id = ?", member.ID).Delete(&FreeGenerationRequest{})
		s.DB.Where("user_id = ?", member.ID).Delete(&FreeGenerationUsage{})
		s.DB.Delete(&member)
	})
	sealed, err := Encrypt(s.Config.EncryptionKey, freeKeyContext, "provider-fixture")
	if err != nil {
		t.Fatal(err)
	}
	settings := FreeGenerationSettings{ID: 1, Enabled: true, BaseURL: "https://relay.example/v1", Model: "server-only-model", Protocol: "json", ImageField: "image[]", DailyLimit: 2, EncryptedKey: sealed}
	var previous FreeGenerationSettings
	found := s.DB.First(&previous, "id = ?", 1).Error == nil
	if err = s.DB.Save(&settings).Error; err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if found {
			s.DB.Save(&previous)
		} else {
			s.DB.Delete(&settings)
		}
	})
	fixture := freePNG(t)
	calls := 0
	failUpstream := false
	s.Config.FreeGenerationHTTPClient = &http.Client{Transport: freeTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.Header.Get("Authorization") != "Bearer provider-fixture" {
			t.Error("wrong provider auth")
		}
		if failUpstream {
			return freeReply(500, `{"error":{"message":"failed provider-fixture"}}`), nil
		}
		return freeReply(200, fmt.Sprintf(`{"data":[{"b64_json":"%s"}]}`, base64.StdEncoding.EncodeToString(fixture))), nil
	})}
	engine := gin.New()
	s.Register(engine)
	engine.GET("/session", func(c *gin.Context) {
		if err := s.issue(c, member); err != nil {
			t.Error(err)
		}
	})
	w := httptest.NewRecorder()
	engine.ServeHTTP(w, httptest.NewRequest("GET", "/session", nil))
	cookie := w.Result().Cookies()[0]
	t.Cleanup(func() { s.Redis.Del(t.Context(), sessionKey(cookie.Value), "pw:limit:free-generation:192.0.2.197") })
	request := func(id string, auth bool, origin, extra string, status int) *httptest.ResponseRecorder {
		t.Helper()
		var body bytes.Buffer
		writer := multipart.NewWriter(&body)
		for _, field := range [][2]string{{"requestId", id}, {"prompt", "A blue scarf"}, {"ratio", "1:1"}} {
			if err := writer.WriteField(field[0], field[1]); err != nil {
				t.Fatal(err)
			}
		}
		if extra != "" {
			if err := writer.WriteField("model", extra); err != nil {
				t.Fatal(err)
			}
		}
		if err := writer.Close(); err != nil {
			t.Fatal(err)
		}
		r := httptest.NewRequest("POST", "/api/app/me/free-generation", &body)
		r.Header.Set("Content-Type", writer.FormDataContentType())
		r.Header.Set("Origin", origin)
		r.RemoteAddr = "192.0.2.197:32000"
		if auth {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		engine.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("HTTP %d: %s", w.Code, w.Body.String())
		}
		if w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("response cached")
		}
		return w
	}
	request(uuid.NewString(), false, s.Config.Site, "", 401)
	request(uuid.NewString(), true, "https://evil.test", "", 403)
	request(uuid.NewString(), true, s.Config.Site, "client-model", 400)
	if calls != 0 {
		t.Fatal("untrusted request called provider")
	}
	id := uuid.NewString()
	w = request(id, true, s.Config.Site, "", 200)
	if !bytes.Equal(w.Body.Bytes(), fixture) {
		t.Fatal("wrong returned image")
	}
	request(id, true, s.Config.Site, "", 409)
	failUpstream = true
	w = request(uuid.NewString(), true, s.Config.Site, "", 502)
	if strings.Contains(w.Body.String(), "provider-fixture") {
		t.Fatal("provider key leaked")
	}
	usage, _, err := s.freeUsage(t.Context(), member.ID)
	if err != nil || usage.Used != 1 || usage.Reserved != 0 {
		t.Fatal(usage, err)
	}
	failUpstream = false
	request(uuid.NewString(), true, s.Config.Site, "", 200)
	request(uuid.NewString(), true, s.Config.Site, "", 429)
	if calls != 3 {
		t.Fatal("provider called after quota/duplicate", calls)
	}
	if err = s.DB.Model(&member).Update("enabled", false).Error; err != nil {
		t.Fatal(err)
	}
	request(uuid.NewString(), true, s.Config.Site, "", 401)
}
