package accounts

import (
	"encoding/json"
	"errors"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func loginContext(remote, forwarded string) *gin.Context {
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequest("POST", "/login", nil)
	c.Request.RemoteAddr = remote
	c.Request.Header.Set("X-Forwarded-For", forwarded)
	c.Request.Header.Set("User-Agent", "test-browser")
	return c
}
func TestMemberLoginMetadataAndHistory(t *testing.T) {
	s := linuxDOTestService(t)
	m := Member{ID: "login-member", Username: "member", Enabled: true, RegistrationIP: "192.0.2.1"}
	if err := s.DB.Create(&m).Error; err != nil {
		t.Fatal(err)
	}
	for _, kind := range []string{"password", "linuxdo"} {
		c := loginContext("[2001:db8::1]:1234", "")
		if err := s.recordLogin(c, m, kind); err != nil {
			t.Fatal(err)
		}
	}
	if err := s.DB.First(&m, "id = ?", m.ID).Error; err != nil {
		t.Fatal(err)
	}
	if m.LoginCount != 2 || m.LastLoginIP != "2001:db8::1" || m.LastLoginAt == nil || m.RegistrationIP != "192.0.2.1" {
		t.Fatal("wrong login metadata", m)
	}
	var rows []MemberLogin
	if err := s.DB.Order("id").Find(&rows).Error; err != nil || len(rows) != 2 || rows[0].Method != "password" || rows[1].Method != "linuxdo" {
		t.Fatal("history incomplete", err, rows)
	}
	public, _ := json.Marshal(safeMember(m))
	for _, field := range []string{"lastLoginIP", "registrationIP", "loginCount", "test-browser"} {
		if strings.Contains(string(public), field) {
			t.Fatal("admin metadata leaked to public profile")
		}
	}
	expired := m
	if err := s.DB.Model(&m).Update("session_version", 1).Error; err != nil {
		t.Fatal(err)
	}
	if err := s.recordLogin(loginContext("192.0.2.8:1234", ""), expired, "password"); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatal("revoked session issued", err)
	}
	var count int64
	if err := s.DB.Model(&MemberLogin{}).Count(&count).Error; err != nil || count != 2 {
		t.Fatal("failed login recorded", count, err)
	}
	if err := s.DB.Migrator().DropTable(&MemberLogin{}); err != nil {
		t.Fatal(err)
	}
	if err := s.DB.First(&m, "id = ?", m.ID).Error; err != nil {
		t.Fatal(err)
	}
	if err := s.recordLogin(loginContext("192.0.2.9:1234", ""), m, "password"); err == nil {
		t.Fatal("missing login table failure swallowed")
	}
	if err := s.DB.First(&m, "id = ?", m.ID).Error; err != nil || m.LoginCount != 2 || m.LastLoginIP != "2001:db8::1" {
		t.Fatal("failed history write changed successful login metadata", err)
	}
}
func TestMemberLoginIPHonorsTrustedProxyBoundary(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for _, scenario := range []struct {
		trusted                 []string
		remote, forwarded, want string
	}{
		{[]string{"127.0.0.1"}, "198.51.100.8:1234", "203.0.113.99", "198.51.100.8"},
		{[]string{"127.0.0.1"}, "127.0.0.1:1234", "2001:db8::9", "2001:db8::9"},
	} {
		router := gin.New()
		if err := router.SetTrustedProxies(scenario.trusted); err != nil {
			t.Fatal(err)
		}
		router.GET("/", func(c *gin.Context) {
			ip, err := loginIP(c)
			if err != nil || ip != scenario.want {
				t.Error("wrong trusted client IP", ip, err)
			}
		})
		req := httptest.NewRequest("GET", "/", nil)
		req.RemoteAddr = scenario.remote
		req.Header.Set("X-Forwarded-For", scenario.forwarded)
		router.ServeHTTP(httptest.NewRecorder(), req)
	}
}
func TestAdminMemberSearchFiltersAndHistoryPagination(t *testing.T) {
	s := linuxDOTestService(t)
	remoteID := int64(123456)
	created := time.Date(2026, 12, 1, 16, 30, 0, 0, time.UTC)
	for _, member := range []Member{
		{ID: "alice-id", Username: "ld_internal", Name: "Alice", Enabled: true, LinuxDOID: &remoteID, LinuxDOUsername: "alice_remote", RegistrationIP: "192.0.2.3", CreatedAt: created, AdultStatus: "approved"},
		{ID: "bob-id", Username: "bob", Name: "Bob", Enabled: false, PasswordHash: "secret-hash", RegistrationIP: "192.0.2.4", CreatedAt: created.Add(-48 * time.Hour)},
	} {
		if err := s.DB.Create(&member).Error; err != nil {
			t.Fatal(err)
		}
	}
	for i := range 23 {
		if err := s.DB.Create(&MemberLogin{MemberID: "alice-id", IP: "2001:db8::7", Method: "linuxdo", CreatedAt: created.Add(time.Duration(i) * time.Minute)}).Error; err != nil {
			t.Fatal(err)
		}
	}
	router := gin.New()
	s.RegisterAdmin(router.Group("/admin"))
	get := func(path string, want int) map[string]any {
		t.Helper()
		reply := httptest.NewRecorder()
		router.ServeHTTP(reply, httptest.NewRequest("GET", path, nil))
		if reply.Code != want {
			t.Fatalf("%s: %d %s", path, reply.Code, reply.Body)
		}
		if strings.Contains(reply.Body.String(), "secret-hash") {
			t.Fatal("password hash leaked")
		}
		var result map[string]any
		if err := json.Unmarshal(reply.Body.Bytes(), &result); err != nil {
			t.Fatal(err)
		}
		data, _ := result["data"].(map[string]any)
		return data
	}
	for _, query := range []string{"q=Alice", "q=alice_remote", "q=123456", "q=alice-id", "ip=2001:db8::7", "createdFrom=2026-12-02&createdTo=2026-12-02", "loginType=linuxdo&status=enabled&adultStatus=approved"} {
		data := get("/admin/members?"+query, 200)
		if data["total"] != float64(1) {
			t.Fatal("wrong filtered count", query, data)
		}
		row := data["list"].([]any)[0].(map[string]any)
		if row["id"] != "alice-id" || row["linuxdoId"] != "123456" || row["linuxdoBound"] != true {
			t.Fatal("missing admin identity", row)
		}
	}
	if data := get("/admin/members?status=frozen&loginType=password", 200); data["total"] != float64(1) {
		t.Fatal(data)
	}
	if data := get("/admin/members?ip=2001:db8::7&status=frozen", 200); data["total"] != float64(0) {
		t.Fatal("IP query escaped other filters", data)
	}
	for _, query := range []string{"page=abc", "pageSize=101", "ip=unknown", "createdFrom=bad", "createdFrom=2026-12-03&createdTo=2026-12-01", "sort=evil", "loginType=unknown"} {
		get("/admin/members?"+query, 400)
	}
	data := get("/admin/members/alice-id/logins?page=2&pageSize=20", 200)
	if data["total"] != float64(23) || len(data["list"].([]any)) != 3 {
		t.Fatal("wrong history page", data)
	}
	get("/admin/members/missing/logins", 404)
}
