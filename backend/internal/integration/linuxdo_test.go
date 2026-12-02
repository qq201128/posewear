//go:build integration

package integration

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/accounts"
	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"
)

type linuxDOTransport func(*http.Request) (*http.Response, error)

func (f linuxDOTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

type linuxDOHarness struct {
	t     *testing.T
	web   *httptest.Server
	db    *gorm.DB
	redis *redis.Client
}

func newLinuxDOHarness(t *testing.T) *linuxDOHarness {
	t.Helper()
	db, r := databases(t)
	for _, model := range []any{&accounts.LinuxDOSettings{}, &accounts.Personal{}, &accounts.APIConfig{}, &accounts.Member{}} {
		if err := db.Migrator().DropTable(model); err != nil {
			t.Fatal(err)
		}
	}
	engine := gin.New()
	web := httptest.NewUnstartedServer(engine)
	h := &linuxDOHarness{t: t, web: web, db: db, redis: r}
	s, err := accounts.New(db, r, accounts.Config{Site: "http://" + web.Listener.Addr().String(), EncryptionKey: bytes.Repeat([]byte{6}, 32),
		OAuthHTTPClient: &http.Client{Transport: linuxDOTransport(linuxDOProviderFixture)}})
	if err != nil {
		t.Fatal(err)
	}
	if err = s.Migrate(t.Context()); err != nil {
		t.Fatal(err)
	}
	s.Register(engine)
	s.RegisterAdmin(engine.Group("/test-admin"))
	web.Start()
	t.Cleanup(web.Close)
	h.resetLimits()
	h.request(h.client(), "PUT", "/test-admin/login-providers/linuxdo", map[string]any{"enabled": true, "clientId": "integration-client", "clientSecret": "test-integration-secret", "revision": 0}, 200)
	return h
}

func linuxDOProviderFixture(req *http.Request) (*http.Response, error) {
	w := httptest.NewRecorder()
	if req.URL.String() == "https://connect.linux.do/oauth2/token" {
		id, secret, ok := req.BasicAuth()
		if !ok || id != "integration-client" || secret != "test-integration-secret" {
			return nil, fmt.Errorf("bad provider authentication")
		}
		if err := req.ParseForm(); err != nil {
			return nil, err
		}
		if req.Form.Get("redirect_uri") == "" {
			return nil, fmt.Errorf("missing callback")
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"access_token": req.Form.Get("code"), "token_type": "Bearer"})
	} else if req.URL.String() == "https://connect.linux.do/api/user" {
		code := strings.TrimPrefix(req.Header.Get("Authorization"), "Bearer ")
		id := map[string]int{"alpha": 101, "beta": 102, "parallel": 103}[code]
		if id == 0 {
			w.WriteHeader(401)
		} else {
			_ = json.NewEncoder(w).Encode(map[string]any{"id": id, "username": "linuxdo_" + code, "name": "Remote " + code, "active": true, "silenced": false})
		}
	} else {
		return nil, fmt.Errorf("unexpected OAuth endpoint")
	}
	return w.Result(), nil
}

func (h *linuxDOHarness) client() *http.Client {
	jar, err := cookiejar.New(nil)
	if err != nil {
		h.t.Fatal(err)
	}
	return &http.Client{Jar: jar, CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }}
}

func (h *linuxDOHarness) request(client *http.Client, method, path string, body any, status int) map[string]any {
	h.t.Helper()
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			h.t.Fatal(err)
		}
		reader = bytes.NewReader(encoded)
	}
	req, err := http.NewRequest(method, h.web.URL+path, reader)
	if err != nil {
		h.t.Fatal(err)
	}
	req.Header.Set("Origin", h.web.URL)
	req.Header.Set("Content-Type", "application/json")
	res, err := client.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	defer res.Body.Close()
	var reply struct {
		Data map[string]any `json:"data"`
	}
	raw, err := io.ReadAll(res.Body)
	if err != nil || res.StatusCode != status {
		h.t.Fatalf("%s %s: HTTP %d, %s, %v", method, path, res.StatusCode, raw, err)
	}
	if err = json.Unmarshal(raw, &reply); err != nil {
		h.t.Fatal(err)
	}
	return reply.Data
}

func (h *linuxDOHarness) start(client *http.Client, bind bool) string {
	path := "/api/app/auth/linuxdo/start"
	if bind {
		path = "/api/app/me/auth/linuxdo/start"
	}
	data := h.request(client, "POST", path, map[string]any{}, 200)
	target, err := url.Parse(data["authorizeUrl"].(string))
	if err != nil || target.Host != "connect.linux.do" {
		h.t.Fatal("bad authorization URL", err)
	}
	if target.Query().Get("redirect_uri") != h.web.URL+"/api/app/auth/linuxdo/callback" {
		h.t.Fatal("bad callback origin")
	}
	return target.Query().Get("state")
}

func (h *linuxDOHarness) callback(client *http.Client, state, code, want string) {
	h.t.Helper()
	res, err := client.Get(h.web.URL + "/api/app/auth/linuxdo/callback?state=" + url.QueryEscape(state) + "&" + code)
	if err != nil {
		h.t.Fatal(err)
	}
	defer res.Body.Close()
	if res.StatusCode != 303 || res.Header.Get("Location") != "/?linuxdo="+want+"#account" {
		h.t.Fatalf("callback: %d %s", res.StatusCode, res.Header.Get("Location"))
	}
	if res.Header.Get("Cache-Control") != "no-store" || res.Header.Get("Referrer-Policy") != "no-referrer" {
		h.t.Fatal("unsafe callback headers")
	}
}

func (h *linuxDOHarness) resetLimits() {
	if err := h.redis.Del(h.t.Context(), "pw:limit:oauth:127.0.0.1", "pw:limit:auth:127.0.0.1").Err(); err != nil {
		h.t.Fatal(err)
	}
}

func TestLinuxDOAuthorizationWithRealMySQLRedis(t *testing.T) {
	h := newLinuxDOHarness(t)
	a := h.client()
	state := h.start(a, false)
	h.callback(h.client(), state, "code=alpha", "invalid") // Another browser must not consume this state.
	h.callback(a, state, "code=alpha", "signed_in")
	first := h.request(a, "GET", "/api/app/me", nil, 200)["user"].(map[string]any)
	if first["hasPassword"] != false || first["adultAccess"].(map[string]any)["status"] != "none" {
		t.Fatal("new identity received unintended credentials or access")
	}
	h.callback(a, state, "code=alpha", "invalid") // Replay.
	b := h.client()
	h.callback(b, h.start(b, false), "code=alpha", "signed_in")
	if h.request(b, "GET", "/api/app/me", nil, 200)["user"].(map[string]any)["id"] != first["id"] {
		t.Fatal("duplicate OAuth member")
	}

	local := h.client()
	credentials := map[string]string{"username": "existing_local", "password": "integration-local-password"}
	localMember := h.request(local, "POST", "/api/app/auth/register", credentials, 200)["user"].(map[string]any)
	h.callback(local, h.start(local, true), "code=alpha", "conflict")
	h.callback(local, h.start(local, true), "code=beta", "bound")
	linked := h.request(local, "GET", "/api/app/me", nil, 200)["user"].(map[string]any)
	if linked["id"] != localMember["id"] || linked["hasPassword"] != true || linked["linuxdo"].(map[string]any)["bound"] != true {
		t.Fatal("binding changed local ownership")
	}
	h.request(local, "POST", "/api/app/auth/logout", map[string]any{}, 200)
	h.callback(local, h.start(local, false), "code=beta", "signed_in")
	if h.request(local, "GET", "/api/app/me", nil, 200)["user"].(map[string]any)["id"] != linked["id"] {
		t.Fatal("bound login lost original data owner")
	}

	h.resetLimits()
	cancelled := h.client()
	h.callback(cancelled, h.start(cancelled, false), "error=access_denied", "cancelled")
	expired := h.client()
	state = h.start(expired, false)
	digest := sha256.Sum256([]byte(state))
	if err := h.redis.Del(t.Context(), fmt.Sprintf("pw:oauth:linuxdo:%x", digest)).Err(); err != nil {
		t.Fatal(err)
	}
	h.callback(expired, state, "code=alpha", "invalid")
	changed := h.client()
	state = h.start(changed, false)
	h.request(changed, "POST", "/api/app/auth/login", credentials, 200)
	h.callback(changed, state, "code=alpha", "invalid")
	updated := h.client()
	state = h.start(updated, false)
	h.request(h.client(), "PUT", "/test-admin/login-providers/linuxdo", map[string]any{"enabled": true, "clientId": "integration-client", "revision": 1}, 200)
	h.callback(updated, state, "code=alpha", "changed")

	h.resetLimits()
	clients := []*http.Client{h.client(), h.client()}
	states := []string{h.start(clients[0], false), h.start(clients[1], false)}
	var wg sync.WaitGroup
	for i := range clients {
		wg.Go(func() { h.callback(clients[i], states[i], "code=parallel", "signed_in") })
	}
	wg.Wait()
	left := h.request(clients[0], "GET", "/api/app/me", nil, 200)["user"].(map[string]any)
	right := h.request(clients[1], "GET", "/api/app/me", nil, 200)["user"].(map[string]any)
	if left["id"] != right["id"] {
		t.Fatal("concurrent callbacks created duplicate members")
	}
	var count int64
	if err := h.db.Model(&accounts.Member{}).Where("linuxdo_id = ?", 103).Count(&count).Error; err != nil || count != 1 {
		t.Fatal("identity uniqueness", count, err)
	}
}
