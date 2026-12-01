package accounts

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	systemReq "github.com/flipped-aurora/gin-vue-admin/server/model/system/request"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func adultTestService(t *testing.T) (*Service, *gin.Engine) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	db, e := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "accounts.db")), &gorm.Config{})
	if e != nil {
		t.Fatal(e)
	}
	sql, e := db.DB()
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { _ = sql.Close() })
	s := &Service{DB: db}
	if e = s.Migrate(t.Context()); e != nil {
		t.Fatal(e)
	}
	if e = db.Create(&Member{ID: "member", Username: "member", Enabled: true}).Error; e != nil {
		t.Fatal(e)
	}
	engine := gin.New()
	engine.Use(func(c *gin.Context) {
		var m Member
		if e := db.First(&m, "id = ?", "member").Error; e != nil {
			t.Error(e)
			c.AbortWithStatus(500)
			return
		}
		c.Set("member", m)
	})
	engine.POST("/request", s.requestAdultAccess)
	engine.PUT("/preference", s.adultPreference)
	engine.PUT("/state", s.writeState)
	engine.GET("/state", s.readState)
	engine.PUT("/review/:id", func(c *gin.Context) {
		c.Set("claims", &systemReq.CustomClaims{BaseClaims: systemReq.BaseClaims{ID: 42}})
		s.reviewMember(c)
	})
	engine.PUT("/untrusted/:id", s.reviewMember)
	return s, engine
}
func adultRequest(t *testing.T, e *gin.Engine, method, path, body string, status int) map[string]any {
	t.Helper()
	w := httptest.NewRecorder()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("content-type", "application/json")
	e.ServeHTTP(w, req)
	if w.Code != status {
		t.Fatalf("%s %s: status %d body %s", method, path, w.Code, w.Body.String())
	}
	var reply map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &reply); err != nil {
		t.Fatal(err)
	}
	return reply
}
func TestAdultApprovalAndRevocation(t *testing.T) {
	s, e := adultTestService(t)
	adultRequest(t, e, "PUT", "/preference", `{"enabled":true}`, 403)
	adultRequest(t, e, "PUT", "/review/member", `{"adultAccess":"approved"}`, 409)
	adultRequest(t, e, "POST", "/request", `{"confirmAdult":false}`, 400)
	adultRequest(t, e, "POST", "/request", `{"confirmAdult":true,"adultAccess":"approved"}`, 400)
	adultRequest(t, e, "POST", "/request", `{"confirmAdult":true}`, 200)
	adultRequest(t, e, "PUT", "/preference", `{"enabled":true}`, 403)
	adultRequest(t, e, "PUT", "/untrusted/member", `{"adultAccess":"approved"}`, 403)
	adultRequest(t, e, "PUT", "/review/member", `{"adultAccess":"approved","reviewNote":"confirmed"}`, 200)
	var m Member
	s.DB.First(&m, "id = ?", "member")
	if !adultApproved(m) || m.AdultReviewedBy != 42 || m.AdultReviewNote != "confirmed" {
		t.Fatalf("approval audit missing: %+v", m)
	}
	var row Personal
	s.DB.First(&row, "user_id = ?", m.ID)
	var state State
	json.Unmarshal([]byte(row.State), &state)
	if adultAllowed(m, state) {
		t.Fatal("approval must not automatically enable access")
	}
	adultRequest(t, e, "PUT", "/preference", `{"enabled":true}`, 200)
	s.DB.First(&row, "user_id = ?", m.ID)
	json.Unmarshal([]byte(row.State), &state)
	if !adultAllowed(m, state) {
		t.Fatal("approved and enabled member denied")
	}
	revision := row.Revision
	adultRequest(t, e, "PUT", "/review/member", `{"adultAccess":"none","reviewNote":"revoked"}`, 200)
	s.DB.First(&m, "id = ?", m.ID)
	s.DB.First(&row, "user_id = ?", m.ID)
	json.Unmarshal([]byte(row.State), &state)
	if adultAllowed(m, state) || state.Preferences.Adult || row.Revision <= revision {
		t.Fatal("revocation did not disable access and invalidate state revision")
	}
	state.Preferences.Adult = true
	body := marshal(map[string]any{"revision": row.Revision, "state": state})
	adultRequest(t, e, "PUT", "/state", body, 403)
	adultRequest(t, e, "PUT", "/preference", `{"enabled":true}`, 403)
	adultRequest(t, e, "POST", "/request", `{"confirmAdult":true}`, 200)
	adultRequest(t, e, "PUT", "/review/member", `{"adultAccess":"rejected"}`, 200)
	adultRequest(t, e, "PUT", "/preference", `{"enabled":true}`, 403)
}
func TestLegacyAdultPreferenceNeverGrantsApproval(t *testing.T) {
	s, e := adultTestService(t)
	state := DefaultState()
	stamp := int64(1)
	state.Preferences.Adult = true
	state.Preferences.AgeConfirmedAt = &stamp
	if err := s.DB.Create(&Personal{UserID: "member", State: marshal(state)}).Error; err != nil {
		t.Fatal(err)
	}
	reply := adultRequest(t, e, "GET", "/state", "", 200)
	pref := reply["data"].(map[string]any)["state"].(map[string]any)["preferences"].(map[string]any)
	if pref["adult"] != false {
		t.Fatal("legacy adult flag exposed as enabled")
	}
	ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
	ctx.Request = httptest.NewRequest(http.MethodGet, "/", nil)
	if allowed, err := s.CanAccessAdult(ctx); err != nil || allowed {
		t.Fatal("guest access", allowed, err)
	}
}
