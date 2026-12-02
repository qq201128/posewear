package accounts

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func linuxDOTestService(t *testing.T) *Service {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "linuxdo.db")), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	sql, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = sql.Close() })
	s, err := New(db, nil, Config{Site: "http://posewear.test", EncryptionKey: bytes.Repeat([]byte{9}, 32)})
	if err != nil {
		t.Fatal(err)
	}
	if err = s.Migrate(t.Context()); err != nil {
		t.Fatal(err)
	}
	return s
}

func TestLinuxDOSettingsEncryptionRevisionAndOrigin(t *testing.T) {
	s := linuxDOTestService(t)
	engine := gin.New()
	s.RegisterAdmin(engine.Group("/admin"))
	request := func(method, body, origin string, status int) string {
		t.Helper()
		w := httptest.NewRecorder()
		r := httptest.NewRequest(method, "/admin/login-providers/linuxdo", strings.NewReader(body))
		r.Header.Set("Origin", origin)
		engine.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("HTTP %d: %s", w.Code, w.Body.String())
		}
		if w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("settings may be cached")
		}
		return w.Body.String()
	}
	request("PUT", `{}`, "https://evil.test", 403)
	request("PUT", `{"enabled":true,"clientId":"client","revision":0}`, s.Config.Site, 400)
	body := request("PUT", `{"enabled":true,"clientId":"client","clientSecret":"test-provider-secret","revision":0}`, s.Config.Site, 200)
	if strings.Contains(body, "test-provider-secret") {
		t.Fatal("write leaked secret")
	}
	row, err := s.linuxDOSettings(t.Context())
	if err != nil || row.Revision != 1 || strings.Contains(row.EncryptedSecret, "test-provider-secret") {
		t.Fatalf("invalid saved settings: %v", err)
	}
	secret, err := Decrypt(s.Config.EncryptionKey, linuxDOSecretContext, row.EncryptedSecret)
	if err != nil || secret != "test-provider-secret" {
		t.Fatal("secret roundtrip failed", err)
	}
	if _, err = Decrypt(s.Config.EncryptionKey, "other-account", row.EncryptedSecret); err == nil {
		t.Fatal("missing context binding")
	}
	request("PUT", `{"enabled":false,"clientId":"client","revision":0}`, s.Config.Site, 409)
	request("PUT", `{"enabled":false,"clientId":"client","clientSecret":"","revision":1}`, s.Config.Site, 200)
	saved, _ := s.linuxDOSettings(t.Context())
	if saved.Enabled || saved.EncryptedSecret != row.EncryptedSecret {
		t.Fatal("blank secret did not preserve credentials")
	}
	body = request("GET", "", "", 200)
	if strings.Contains(body, row.EncryptedSecret) || strings.Contains(body, "test-provider-secret") {
		t.Fatal("read leaked credentials")
	}
}

func TestLinuxDOMembersDoNotMergeByUsername(t *testing.T) {
	s := linuxDOTestService(t)
	if err := s.DB.Create(&LinuxDOSettings{ID: 1, Enabled: true, Revision: 1}).Error; err != nil {
		t.Fatal(err)
	}
	local := Member{ID: "local", Username: "same_name", Name: "Local", PasswordHash: "existing-hash", Enabled: true}
	if err := s.DB.Create(&local).Error; err != nil {
		t.Fatal(err)
	}
	flow := linuxDOState{Revision: 1}
	identity := linuxDOUser{ID: 123, Username: "same_name", Name: "Remote"}
	first, err := s.resolveLinuxDOMember(t.Context(), flow, identity)
	if err != nil || first.ID == local.ID || first.PasswordHash != "" || first.AdultStatus != "none" {
		t.Fatalf("bad OAuth registration: %v", err)
	}
	second, err := s.resolveLinuxDOMember(t.Context(), flow, identity)
	if err != nil || second.ID != first.ID {
		t.Fatal("repeat login created another account", err)
	}
	if CheckPassword("anything", first.PasswordHash) || safeMember(first)["hasPassword"] != false {
		t.Fatal("passwordless identity permits password login")
	}
	bind := linuxDOState{Bind: true, MemberID: local.ID, Revision: 1}
	if _, err = s.resolveLinuxDOMember(t.Context(), bind, identity); !errors.Is(err, errLinuxDOBinding) {
		t.Fatal("accepted occupied identity", err)
	}
	identity.ID = 456
	linked, err := s.resolveLinuxDOMember(t.Context(), bind, identity)
	if err != nil || linked.ID != local.ID || linked.PasswordHash != local.PasswordHash {
		t.Fatal("binding changed account", err)
	}
	loggedIn, err := s.resolveLinuxDOMember(t.Context(), flow, identity)
	if err != nil || loggedIn.ID != local.ID {
		t.Fatal("bound login did not reuse member", err)
	}
	if err = s.DB.Model(&linked).Update("enabled", false).Error; err != nil {
		t.Fatal(err)
	}
	if _, err = s.resolveLinuxDOMember(t.Context(), flow, identity); !errors.Is(err, errLinuxDOState) {
		t.Fatal("frozen member allowed", err)
	}
	flow.Revision = 0
	if _, err = s.resolveLinuxDOMember(t.Context(), flow, identity); !errors.Is(err, errLinuxDODisabled) {
		t.Fatal("old settings allowed", err)
	}
}

type oauthTestTransport func(*http.Request) (*http.Response, error)

func (f oauthTestTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestLinuxDOProviderValidatesResponses(t *testing.T) {
	s := linuxDOTestService(t)
	sealed, err := Encrypt(s.Config.EncryptionKey, linuxDOSecretContext, "test-provider-secret")
	if err != nil {
		t.Fatal(err)
	}
	settings := LinuxDOSettings{ClientID: "client", EncryptedSecret: sealed}
	for _, scenario := range []string{"success", "token-error", "empty-token", "invalid-json", "oversized", "redirect", "silenced", "inactive", "invalid-id"} {
		t.Run(scenario, func(t *testing.T) {
			s.Config.OAuthHTTPClient = &http.Client{Transport: oauthTestTransport(func(r *http.Request) (*http.Response, error) {
				w := httptest.NewRecorder()
				if r.URL.String() == linuxDOTokenURL {
					id, secret, ok := r.BasicAuth()
					if !ok || id != "client" || secret != "test-provider-secret" {
						t.Fatal("invalid client authentication")
					}
					if err := r.ParseForm(); err != nil {
						t.Fatal(err)
					}
					if r.Form.Get("code") != "one-time-code" || r.Form.Get("redirect_uri") != s.linuxDOCallbackURL() {
						t.Fatal("invalid token exchange")
					}
					if scenario == "token-error" {
						w.WriteHeader(401)
					}
					if scenario == "empty-token" {
						_, _ = w.WriteString(`{}`)
					} else {
						_, _ = w.WriteString(`{"access_token":"test-access-token","token_type":"Bearer"}`)
					}
				} else {
					if r.URL.String() != linuxDOUserURL || r.Header.Get("Authorization") != "Bearer test-access-token" {
						t.Fatal("unexpected user request")
					}
					switch scenario {
					case "invalid-json":
						_, _ = w.WriteString(`{`)
					case "oversized":
						_, _ = w.WriteString(strings.Repeat(" ", oauthResponseLimit+1))
					case "redirect":
						w.Header().Set("Location", "https://evil.test")
						w.WriteHeader(302)
					default:
						user := linuxDOUser{ID: 789, Username: "remote", Active: scenario != "inactive", Silenced: scenario == "silenced"}
						if scenario == "invalid-id" {
							user.ID = 0
						}
						_ = json.NewEncoder(w).Encode(user)
					}
				}
				return w.Result(), nil
			})}
			user, err := s.exchangeLinuxDO(context.Background(), settings, "one-time-code")
			if scenario == "success" {
				if err != nil || user.ID != 789 || user.Name != "remote" {
					t.Fatalf("exchange: %v", err)
				}
			} else if err == nil {
				t.Fatal("accepted invalid provider response")
			}
		})
	}
}

func TestLinuxDOProviderHonorsCancellation(t *testing.T) {
	s := linuxDOTestService(t)
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	s.Config.OAuthHTTPClient = &http.Client{Transport: oauthTestTransport(func(r *http.Request) (*http.Response, error) {
		return nil, r.Context().Err()
	})}
	_, err := s.fetchLinuxDOUser(ctx, "test-access-token")
	if !errors.Is(err, context.Canceled) {
		t.Fatal("request ignored cancellation", err)
	}
}
