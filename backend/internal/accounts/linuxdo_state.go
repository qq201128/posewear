package accounts

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const linuxDOStateTTL = 10 * time.Minute
const linuxDOCookie = "pw_linuxdo_flow"

var errLinuxDOState = errors.New("Linux DO authorization expired or browser/session changed")
var errLinuxDOBinding = errors.New("Linux DO identity is already bound")
var errLinuxDODisabled = errors.New("Linux DO login disabled or settings changed")

type linuxDOState struct {
	Bind           bool
	MemberID       string
	SessionHash    string
	SessionVersion uint64
	Revision       uint64
	ClientIP       string
}

func oauthDigest(value string) string {
	hash := sha256.Sum256([]byte(value))
	return hex.EncodeToString(hash[:])
}

func oauthRandom() (string, error) {
	data, err := randomBytes(32)
	return base64.RawURLEncoding.EncodeToString(data), err
}

func (s *Service) oauthCookie(c *gin.Context, value string, age int) {
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(linuxDOCookie, value, age, "/api/app", "", strings.HasPrefix(s.Config.Site, "https:"), true)
}

func (s *Service) saveLinuxDOState(c *gin.Context, flow linuxDOState) (string, error) {
	state, err := oauthRandom()
	if err != nil {
		return "", err
	}
	browser, err := oauthRandom()
	if err != nil {
		return "", err
	}
	value := oauthDigest(browser) + "\n" + marshal(flow)
	if err = s.Redis.Set(c.Request.Context(), "pw:oauth:linuxdo:"+oauthDigest(state), value, linuxDOStateTTL).Err(); err != nil {
		return "", err
	}
	s.oauthCookie(c, browser, int(linuxDOStateTTL.Seconds()))
	return state, nil
}

func (s *Service) takeLinuxDOState(c *gin.Context) (linuxDOState, error) {
	var flow linuxDOState
	state, browser := c.Query("state"), ""
	browser, err := c.Cookie(linuxDOCookie)
	if err != nil || len(state) != 43 || len(browser) != 43 || len(c.QueryArray("state")) != 1 {
		return flow, errLinuxDOState
	}
	// Only the browser that started this flow can atomically consume its state.
	script := `local v=redis.call('GET',KEYS[1]);if not v or string.sub(v,1,64)~=ARGV[1] then return '' end;redis.call('DEL',KEYS[1]);return string.sub(v,66)`
	value, err := s.Redis.Eval(c.Request.Context(), script, []string{"pw:oauth:linuxdo:" + oauthDigest(state)}, oauthDigest(browser)).Text()
	if err != nil {
		return flow, err
	}
	if value == "" {
		return flow, errLinuxDOState
	}
	s.oauthCookie(c, "", -1)
	if err = json.Unmarshal([]byte(value), &flow); err != nil {
		return flow, err
	}
	token, _ := c.Cookie("pw_session")
	if subtle.ConstantTimeCompare([]byte(flow.SessionHash), []byte(sessionKey(token))) != 1 {
		return flow, errLinuxDOState
	}
	return flow, s.checkLinuxDOSession(c, flow)
}

func (s *Service) checkLinuxDOSession(c *gin.Context, flow linuxDOState) error {
	m, err := s.member(c)
	if !flow.Bind {
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		return nil
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	if err != nil || !flow.Bind || flow.MemberID != m.ID || flow.SessionVersion != m.SessionVersion {
		return errLinuxDOState
	}
	return nil
}
