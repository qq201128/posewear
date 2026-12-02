package accounts

import (
	"errors"
	"log"
	"net/http"
	"net/url"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func (s *Service) startLinuxDO(c *gin.Context, bind bool) {
	var input struct{}
	if err := decode(c, &input); err != nil {
		fail(c, 400, "授权请求无效")
		return
	}
	if !s.limit(c, "oauth", 10) {
		return
	}
	settings, err := s.linuxDOSettings(c.Request.Context())
	if err != nil {
		fail(c, 503, "授权登录配置读取失败")
		return
	}
	if !settings.Enabled {
		fail(c, 403, "Linux DO 登录未启用")
		return
	}
	flow, err := s.newLinuxDOFlow(c, bind, settings.Revision)
	if err != nil {
		if bind && errors.Is(err, errLinuxDOBinding) {
			fail(c, 409, "当前账号已绑定 Linux DO，无需再次授权绑定")
		} else if errors.Is(err, gorm.ErrRecordNotFound) || errors.Is(err, errLinuxDOBinding) {
			fail(c, 409, "账号状态已变化或已绑定，请刷新后重试")
		} else {
			fail(c, 503, "账号服务不可用")
		}
		return
	}
	state, err := s.saveLinuxDOState(c, flow)
	if err != nil {
		fail(c, 503, "授权会话创建失败")
		return
	}
	query := url.Values{"client_id": {settings.ClientID}, "response_type": {"code"},
		"redirect_uri": {s.linuxDOCallbackURL()}, "state": {state}}
	ok(c, gin.H{"authorizeUrl": linuxDOAuthorizeURL + "?" + query.Encode()})
}

func (s *Service) newLinuxDOFlow(c *gin.Context, bind bool, revision uint64) (linuxDOState, error) {
	token, _ := c.Cookie("pw_session")
	flow := linuxDOState{Bind: bind, SessionHash: sessionKey(token), Revision: revision}
	m, err := s.member(c)
	if !bind && errors.Is(err, gorm.ErrRecordNotFound) {
		return flow, nil
	}
	if err != nil {
		return flow, err
	}
	if !bind || m.LinuxDOID != nil {
		return flow, errLinuxDOBinding
	}
	flow.MemberID, flow.SessionVersion = m.ID, m.SessionVersion
	return flow, nil
}

func (s *Service) linuxDOCallback(c *gin.Context) {
	c.Header("Referrer-Policy", "no-referrer")
	result, err := s.finishLinuxDO(c)
	if err != nil {
		log.Printf("Linux DO authorization failed (%s): %v", result, err)
	}
	// Only local, predefined result codes reach the browser; provider errors are never reflected.
	c.Redirect(http.StatusSeeOther, "/?linuxdo="+result+"#account")
}

func (s *Service) finishLinuxDO(c *gin.Context) (string, error) {
	flow, err := s.takeLinuxDOState(c)
	if err != nil {
		return linuxDOFailure(err)
	}
	if c.Query("error") != "" {
		if c.Query("error") == "access_denied" {
			return "cancelled", nil
		}
		return "unavailable", errors.New("Linux DO rejected authorization")
	}
	code := c.Query("code")
	if code == "" || len(code) > 4096 || len(c.QueryArray("code")) != 1 {
		return "invalid", errLinuxDOState
	}
	settings, err := s.linuxDOSettings(c.Request.Context())
	if err != nil {
		return "unavailable", err
	}
	if !settings.Enabled || settings.Revision != flow.Revision {
		return "changed", errLinuxDODisabled
	}
	identity, err := s.exchangeLinuxDO(c.Request.Context(), settings, code)
	if err != nil {
		return "unavailable", err
	}
	if err = s.checkLinuxDOSession(c, flow); err != nil {
		return linuxDOFailure(err)
	}
	flow.ClientIP, err = loginIP(c)
	if err != nil {
		return "unavailable", err
	}
	m, err := s.resolveLinuxDOMember(c.Request.Context(), flow, identity)
	if err != nil {
		return linuxDOFailure(err)
	}
	if flow.Bind {
		return "bound", nil
	}
	if err = s.issueLogin(c, m, "linuxdo"); err != nil {
		return "unavailable", err
	}
	return "signed_in", nil
}

func linuxDOFailure(err error) (string, error) {
	switch {
	case errors.Is(err, errLinuxDOState), errors.Is(err, gorm.ErrRecordNotFound):
		return "invalid", err
	case errors.Is(err, errLinuxDOBinding):
		return "conflict", err
	case errors.Is(err, errLinuxDODisabled):
		return "changed", err
	default:
		return "unavailable", err
	}
}
