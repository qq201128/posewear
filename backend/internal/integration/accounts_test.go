//go:build integration

package integration

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/accounts"
	systemReq "github.com/flipped-aurora/gin-vue-admin/server/model/system/request"
	"github.com/gin-gonic/gin"
	mysqlDriver "github.com/go-sql-driver/mysql"
	"github.com/redis/go-redis/v9"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func databases(t *testing.T) (*gorm.DB, *redis.Client) {
	t.Helper()
	dsn := os.Getenv("POSEWEAR_TEST_MYSQL_DSN")
	parsed, e := mysqlDriver.ParseDSN(dsn)
	if e != nil || !strings.HasPrefix(parsed.DBName, "posewear_test") {
		t.Fatal("integration requires POSEWEAR_TEST_MYSQL_DSN with a posewear_test* database")
	}
	db, e := gorm.Open(mysql.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if e != nil {
		t.Fatal(e)
	}
	sql, e := db.DB()
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { sql.Close() })
	r := redis.NewClient(&redis.Options{Addr: os.Getenv("POSEWEAR_TEST_REDIS_ADDR"), Password: os.Getenv("POSEWEAR_TEST_REDIS_PASSWORD")})
	if e = r.Ping(context.Background()).Err(); e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { r.Close() })
	return db, r
}
func TestRealMySQLRedisAccounts(t *testing.T) {
	db, r := databases(t)
	for _, m := range []any{&accounts.Personal{}, &accounts.APIConfig{}, &accounts.Member{}} {
		if e := db.Migrator().DropTable(m); e != nil {
			t.Fatal(e)
		}
	}
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	_ = engine.SetTrustedProxies(nil)
	web := httptest.NewUnstartedServer(engine)
	site := "http://" + web.Listener.Addr().String()
	s, e := accounts.New(db, r, accounts.Config{Site: site, EncryptionKey: bytes.Repeat([]byte{8}, 32)})
	if e != nil {
		t.Fatal(e)
	}
	if e = s.Migrate(context.Background()); e != nil {
		t.Fatal(e)
	}
	s.Register(engine)
	engine.GET("/restricted", func(c *gin.Context) {
		allowed, err := s.CanAccessAdult(c)
		if err != nil {
			c.JSON(503, gin.H{"msg": err.Error()})
			return
		}
		if !allowed {
			c.JSON(403, gin.H{"msg": "restricted"})
			return
		}
		c.JSON(200, gin.H{"code": 0, "data": gin.H{"allowed": true}})
	})
	admin := engine.Group("/test-admin", func(c *gin.Context) {
		c.Set("claims", &systemReq.CustomClaims{BaseClaims: systemReq.BaseClaims{ID: 7}})
	})
	s.RegisterAdmin(admin)
	web.Start()
	defer web.Close()
	if e = r.Del(context.Background(), "pw:limit:auth:127.0.0.1").Err(); e != nil {
		t.Fatal(e)
	}
	client := func() *http.Client { jar, _ := cookiejar.New(nil); return &http.Client{Jar: jar} }
	a, b := client(), client()
	request := func(client *http.Client, method, path string, input any, want int) map[string]any {
		t.Helper()
		var body io.Reader
		if input != nil {
			data, e := json.Marshal(input)
			if e != nil {
				t.Fatal(e)
			}
			body = bytes.NewReader(data)
		}
		req, e := http.NewRequest(method, web.URL+path, body)
		if e != nil {
			t.Fatal(e)
		}
		req.Header.Set("Origin", site)
		req.Header.Set("Content-Type", "application/json")
		res, e := client.Do(req)
		if e != nil {
			t.Fatal(e)
		}
		defer res.Body.Close()
		raw, e := io.ReadAll(res.Body)
		if e != nil {
			t.Fatal(e)
		}
		if res.StatusCode != want {
			t.Fatalf("%s %s: HTTP %d, %s", method, path, res.StatusCode, raw)
		}
		var v map[string]any
		if e = json.Unmarshal(raw, &v); e != nil {
			t.Fatal(e)
		}
		data, _ := v["data"].(map[string]any)
		return data
	}
	one := request(a, "POST", "/api/app/auth/register", map[string]string{"username": "TesterOne", "password": "strong-test-password"}, 200)
	id := one["user"].(map[string]any)["id"].(string)
	var loginMember accounts.Member
	if err := db.First(&loginMember, "id = ?", id).Error; err != nil || loginMember.RegistrationIP != "127.0.0.1" || loginMember.LastLoginIP != "127.0.0.1" || loginMember.LoginCount != 1 {
		t.Fatal("registration login metadata missing", err, loginMember.LoginCount)
	}
	request(b, "POST", "/api/app/auth/register", map[string]string{"username": "TesterTwo", "password": "strong-test-password"}, 200)
	state := accounts.DefaultState()
	state.Favorites = []string{"p:known"}
	request(a, "PUT", "/api/app/me/state", map[string]any{"revision": 0, "state": state}, 200)
	request(a, "PUT", "/api/app/me/state", map[string]any{"revision": 0, "state": state}, 409)
	other := request(b, "GET", "/api/app/me/state", nil, 200)
	if len(other["state"].(map[string]any)["favorites"].([]any)) != 0 {
		t.Fatal("cross-account state leakage")
	}
	request(client(), "POST", "/api/app/me/adult-access", map[string]any{"confirmAdult": true}, 401)
	request(a, "GET", "/restricted", nil, 403)
	request(a, "PUT", "/api/app/me/adult-preference", map[string]any{"enabled": true}, 403)
	request(a, "POST", "/api/app/me/adult-access", map[string]any{"confirmAdult": true}, 200)
	request(a, "GET", "/restricted", nil, 403)
	request(client(), "PUT", "/test-admin/members/"+id, map[string]any{"adultAccess": "approved"}, 200)
	request(a, "GET", "/restricted", nil, 403)
	request(a, "PUT", "/api/app/me/adult-preference", map[string]any{"enabled": true}, 200)
	request(a, "GET", "/restricted", nil, 200)
	request(b, "GET", "/restricted", nil, 403)
	request(client(), "PUT", "/test-admin/members/"+id, map[string]any{"adultAccess": "none", "reviewNote": "integration revocation"}, 200)
	request(a, "GET", "/restricted", nil, 403)
	request(a, "PUT", "/api/app/me/adult-preference", map[string]any{"enabled": true}, 403)
	config := accounts.DefaultProvider()
	secret := "provider-secret"
	config.Key = &secret
	meta := request(a, "PUT", "/api/app/me/api-config", map[string]any{"revision": 0, "config": config}, 200)
	if _, ok := meta["config"].(map[string]any)["key"]; ok {
		t.Fatal("metadata leaked key")
	}
	var row accounts.APIConfig
	if e = db.First(&row, "user_id = ?", id).Error; e != nil {
		t.Fatal(e)
	}
	if strings.Contains(row.EncryptedKey, secret) || row.EncryptedKey == "" {
		t.Fatal("key not encrypted")
	}
	if request(a, "POST", "/api/app/me/api-key", map[string]any{}, 200)["key"] != secret {
		t.Fatal("key roundtrip")
	}
	if request(b, "POST", "/api/app/me/api-key", map[string]any{}, 200)["key"] != "" {
		t.Fatal("cross-user key leakage")
	}
	second := client()
	request(second, "POST", "/api/app/auth/login", map[string]string{"username": "testerone", "password": "strong-test-password"}, 200)
	request(a, "POST", "/api/app/auth/password", map[string]string{"currentPassword": "strong-test-password", "newPassword": "changed-test-password"}, 200)
	if request(second, "GET", "/api/app/me", nil, 200)["user"] != nil {
		t.Fatal("old session survived password change")
	}
	request(a, "POST", "/api/app/auth/login", map[string]string{"username": "testerone", "password": "changed-test-password"}, 200)
	request(client(), "PUT", "/test-admin/members/"+id, map[string]bool{"enabled": false}, 200)
	if request(a, "GET", "/api/app/me", nil, 200)["user"] != nil {
		t.Fatal("frozen session survived")
	}
	request(a, "POST", "/api/app/auth/login", map[string]string{"username": "testerone", "password": "changed-test-password"}, 401)
	req, _ := http.NewRequest("POST", web.URL+"/api/app/auth/login", strings.NewReader("{}"))
	req.Header.Set("Origin", "https://evil.example")
	res, e := a.Do(req)
	if e != nil {
		t.Fatal(e)
	}
	res.Body.Close()
	if res.StatusCode != 403 {
		t.Fatal("cross-origin write accepted")
	}
}
