package accounts

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"
)

const linuxDOAuthorizeURL = "https://connect.linux.do/oauth2/authorize"
const linuxDOTokenURL = "https://connect.linux.do/oauth2/token"
const linuxDOUserURL = "https://connect.linux.do/api/user"
const oauthResponseLimit = 1 << 20

type linuxDOUser struct {
	ID       int64  `json:"id"`
	Username string `json:"username"`
	Name     string `json:"name"`
	Active   bool   `json:"active"`
	Silenced bool   `json:"silenced"`
}

func (s *Service) oauthJSON(req *http.Request, output any) error {
	client := http.Client{Timeout: 10 * time.Second}
	if s.Config.OAuthHTTPClient != nil {
		client = *s.Config.OAuthHTTPClient
		client.Timeout = 10 * time.Second
	}
	client.CheckRedirect = func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("Linux DO upstream HTTP %d", res.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, oauthResponseLimit+1))
	if err != nil {
		return err
	}
	if len(body) > oauthResponseLimit {
		return errors.New("Linux DO response exceeds limit")
	}
	return json.Unmarshal(body, output)
}

func (s *Service) exchangeLinuxDO(ctx context.Context, settings LinuxDOSettings, code string) (linuxDOUser, error) {
	var user linuxDOUser
	secret, err := Decrypt(s.Config.EncryptionKey, linuxDOSecretContext, settings.EncryptedSecret)
	if err != nil {
		return user, err
	}
	form := url.Values{"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {s.linuxDOCallbackURL()}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, linuxDOTokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		return user, err
	}
	req.SetBasicAuth(settings.ClientID, secret)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")
	var token struct {
		AccessToken string `json:"access_token"`
		TokenType   string `json:"token_type"`
	}
	if err = s.oauthJSON(req, &token); err != nil {
		return user, fmt.Errorf("token exchange: %w", err)
	}
	if token.AccessToken == "" || (token.TokenType != "" && !strings.EqualFold(token.TokenType, "bearer")) {
		return user, errors.New("Linux DO returned an invalid access token")
	}
	return s.fetchLinuxDOUser(ctx, token.AccessToken)
}

func (s *Service) fetchLinuxDOUser(ctx context.Context, token string) (linuxDOUser, error) {
	var user linuxDOUser
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, linuxDOUserURL, nil)
	if err != nil {
		return user, err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", "application/json")
	if err = s.oauthJSON(req, &user); err != nil {
		return user, fmt.Errorf("user info: %w", err)
	}
	if user.ID <= 0 || strings.TrimSpace(user.Username) == "" || utf8.RuneCountInString(user.Username) > 100 || !user.Active || user.Silenced {
		return user, errors.New("Linux DO account is invalid, inactive or silenced")
	}
	if user.Name == "" {
		user.Name = user.Username
	}
	user.Name = string([]rune(user.Name)[:min(utf8.RuneCountInString(user.Name), 80)])
	return user, nil
}
