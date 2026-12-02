package accounts

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type Config struct {
	Site                     string
	EncryptionKey            []byte
	SessionTTL               time.Duration
	OAuthHTTPClient          *http.Client
	FreeGenerationHTTPClient *http.Client
	FreeGenerationNow        func() time.Time
	ValidateMaterialKeys     func(context.Context, string, []string) error
}
type Service struct {
	DB     *gorm.DB
	Redis  *redis.Client
	Config Config
	kdf    chan struct{}
}

func New(db *gorm.DB, r *redis.Client, cfg Config) (*Service, error) {
	u, e := url.Parse(cfg.Site)
	if e != nil || u.Host == "" || (u.Scheme != "https" && u.Scheme != "http") {
		return nil, errors.New("invalid account site origin")
	}
	if _, e = aead(cfg.EncryptionKey); e != nil {
		return nil, e
	}
	if cfg.SessionTTL == 0 {
		cfg.SessionTTL = 7 * 24 * time.Hour
	}
	if cfg.FreeGenerationHTTPClient == nil {
		cfg.FreeGenerationHTTPClient = newFreeImageClient()
	}
	return &Service{db, r, cfg, make(chan struct{}, 4)}, nil
}
func (s *Service) Migrate(ctx context.Context) error {
	return s.DB.WithContext(ctx).AutoMigrate(&Member{}, &MemberLogin{}, &Personal{}, &APIConfig{}, &LinuxDOSettings{}, &FreeGenerationSettings{}, &FreeGenerationUsage{}, &FreeGenerationRequest{})
}
func fail(c *gin.Context, status int, msg string) {
	c.AbortWithStatusJSON(status, gin.H{"code": status, "data": nil, "msg": msg})
}
func ok(c *gin.Context, data any) { c.JSON(200, gin.H{"code": 0, "data": data, "msg": "success"}) }
func decode(c *gin.Context, v any) error {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20)
	d := json.NewDecoder(c.Request.Body)
	d.DisallowUnknownFields()
	if e := d.Decode(v); e != nil {
		return e
	}
	var more any
	if e := d.Decode(&more); e != io.EOF {
		return errors.New("unexpected trailing JSON")
	}
	return nil
}
func (s *Service) origin(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	if c.Request.Method != "GET" && c.Request.Method != "HEAD" && c.GetHeader("Origin") != strings.TrimRight(s.Config.Site, "/") {
		fail(c, 403, "只接受本站请求")
		return
	}
	c.Next()
}
func (s *Service) limit(c *gin.Context, kind string, n int) bool {
	key := "pw:limit:" + kind + ":" + c.ClientIP()
	v, e := s.Redis.Eval(c.Request.Context(), `local n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('EXPIRE',KEYS[1],60) end;return n`, []string{key}).Int()
	if e != nil {
		fail(c, 503, "会话服务不可用")
		return false
	}
	if v > n {
		fail(c, 429, "请求过于频繁")
		return false
	}
	return true
}
func sessionKey(token string) string {
	h := sha256.Sum256([]byte(token))
	return "pw:session:" + hex.EncodeToString(h[:])
}

type session struct {
	ID      string
	Version uint64
}

func (s *Service) issue(c *gin.Context, m Member) error {
	return s.issueLogin(c, m, "password")
}
func (s *Service) issueLogin(c *gin.Context, m Member, method string) error {
	b, e := randomBytes(32)
	if e != nil {
		return e
	}
	token := base64.RawURLEncoding.EncodeToString(b)
	if e = s.Redis.Set(c.Request.Context(), sessionKey(token), marshal(session{m.ID, m.SessionVersion}), s.Config.SessionTTL).Err(); e != nil {
		return e
	}
	if e = s.recordLogin(c, m, method); e != nil {
		log.Printf("Member login record failed: %v", e)
		cleanup := s.Redis.Del(context.WithoutCancel(c.Request.Context()), sessionKey(token)).Err()
		return errors.Join(e, cleanup)
	}
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie("pw_session", token, int(s.Config.SessionTTL.Seconds()), "/", "", strings.HasPrefix(s.Config.Site, "https:"), true)
	return nil
}
func (s *Service) member(c *gin.Context) (Member, error) {
	var m Member
	token, e := c.Cookie("pw_session")
	if errors.Is(e, http.ErrNoCookie) {
		return m, gorm.ErrRecordNotFound
	}
	if e != nil {
		return m, e
	}
	b, e := s.Redis.Get(c.Request.Context(), sessionKey(token)).Bytes()
	if errors.Is(e, redis.Nil) {
		return m, gorm.ErrRecordNotFound
	}
	if e != nil {
		return m, e
	}
	var ss session
	if e = json.Unmarshal(b, &ss); e != nil {
		return m, e
	}
	e = s.DB.WithContext(c.Request.Context()).First(&m, "id = ? AND enabled = ?", ss.ID, true).Error
	if e != nil {
		return m, e
	}
	if m.SessionVersion != ss.Version {
		return m, gorm.ErrRecordNotFound
	}
	return m, nil
}
func (s *Service) required(c *gin.Context) {
	m, e := s.member(c)
	if errors.Is(e, gorm.ErrRecordNotFound) {
		fail(c, 401, "请重新登录")
		return
	}
	if e != nil {
		fail(c, 503, "账号服务不可用")
		return
	}
	c.Set("member", m)
	c.Next()
}
func current(c *gin.Context) Member { return c.MustGet("member").(Member) }
func (s *Service) Register(engine *gin.Engine) *gin.RouterGroup {
	g := engine.Group("/api/app", s.origin)
	g.POST("/auth/register", func(c *gin.Context) { s.authenticate(c, true) })
	g.POST("/auth/login", func(c *gin.Context) { s.authenticate(c, false) })
	g.GET("/auth/providers", s.loginProviders)
	g.POST("/auth/linuxdo/start", func(c *gin.Context) { s.startLinuxDO(c, false) })
	g.GET("/auth/linuxdo/callback", s.linuxDOCallback)
	g.GET("/me", func(c *gin.Context) {
		m, e := s.member(c)
		if errors.Is(e, gorm.ErrRecordNotFound) {
			ok(c, gin.H{"user": nil})
			return
		}
		if e != nil {
			fail(c, 503, "账号服务不可用")
			return
		}
		ok(c, gin.H{"user": safeMember(m)})
	})
	private := g.Group("", s.required)
	private.POST("/auth/logout", s.logout)
	private.POST("/me/auth/linuxdo/start", func(c *gin.Context) { s.startLinuxDO(c, true) })
	private.POST("/auth/password", s.password)
	private.GET("/me/state", s.readState)
	private.PUT("/me/state", s.writeState)
	private.POST("/me/adult-access", s.requestAdultAccess)
	private.PUT("/me/adult-preference", s.adultPreference)
	private.GET("/me/adult-access", s.readAdultAccess)
	private.GET("/me/api-config", s.readConfig)
	private.PUT("/me/api-config", s.writeConfig)
	private.DELETE("/me/api-config", s.clearConfig)
	private.POST("/me/api-key", s.revealKey)
	private.GET("/me/free-generation", s.readFreeGeneration)
	private.POST("/me/free-generation", s.generateFree)
	return private
}

var username = regexp.MustCompile(`^[a-zA-Z0-9_.]{3,30}$`)

func (s *Service) authenticate(c *gin.Context, register bool) {
	if !s.limit(c, "auth", 10) {
		return
	}
	var input struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if e := decode(c, &input); e != nil {
		fail(c, 400, "账号请求无效")
		return
	}
	input.Username = strings.TrimSpace(input.Username)
	if !username.MatchString(input.Username) || utf8.RuneCountInString(input.Password) < 8 || utf8.RuneCountInString(input.Password) > 128 {
		fail(c, 400, "用户名或密码格式无效")
		return
	}
	select {
	case s.kdf <- struct{}{}:
		defer func() { <-s.kdf }()
	default:
		fail(c, 429, "登录繁忙，请稍后重试")
		return
	}
	var m Member
	db := s.DB.WithContext(c.Request.Context())
	if register {
		hash, e := HashPassword(input.Password)
		if e != nil {
			fail(c, 500, "密码处理失败")
			return
		}
		ip, err := loginIP(c)
		if err != nil {
			fail(c, 400, "登录来源地址无效")
			return
		}
		m = Member{ID: uuid.NewString(), Username: strings.ToLower(input.Username), Name: input.Username, PasswordHash: hash, Enabled: true, RegistrationIP: ip}
		if e = db.Create(&m).Error; e != nil {
			var count int64
			if db.Model(&Member{}).Where("username = ?", m.Username).Count(&count).Error == nil && count > 0 {
				fail(c, 409, "该用户名已被使用")
			} else {
				fail(c, 500, "注册失败")
			}
			return
		}
	} else {
		e := db.First(&m, "username = ?", strings.ToLower(input.Username)).Error
		if e != nil && !errors.Is(e, gorm.ErrRecordNotFound) {
			fail(c, 503, "账号服务不可用")
			return
		}
		if e != nil || !CheckPassword(input.Password, m.PasswordHash) || !m.Enabled {
			fail(c, 401, "用户名或密码错误")
			return
		}
	}
	if e := s.issue(c, m); e != nil {
		fail(c, 503, "会话创建失败")
		return
	}
	ok(c, gin.H{"user": safeMember(m)})
}
func (s *Service) logout(c *gin.Context) {
	token, e := c.Cookie("pw_session")
	if e == nil {
		if e = s.Redis.Del(c.Request.Context(), sessionKey(token)).Err(); e != nil {
			fail(c, 503, "退出失败")
			return
		}
	}
	c.SetCookie("pw_session", "", -1, "/", "", strings.HasPrefix(s.Config.Site, "https:"), true)
	ok(c, gin.H{})
}
func (s *Service) password(c *gin.Context) {
	var input struct {
		CurrentPassword string `json:"currentPassword"`
		NewPassword     string `json:"newPassword"`
	}
	if e := decode(c, &input); e != nil || utf8.RuneCountInString(input.NewPassword) < 8 || utf8.RuneCountInString(input.NewPassword) > 128 {
		fail(c, 400, "密码格式无效")
		return
	}
	m := current(c)
	if !CheckPassword(input.CurrentPassword, m.PasswordHash) {
		fail(c, 400, "原密码不正确")
		return
	}
	hash, e := HashPassword(input.NewPassword)
	if e != nil {
		fail(c, 500, "密码处理失败")
		return
	}
	r := s.DB.WithContext(c.Request.Context()).Model(&Member{}).Where("id = ? AND session_version = ?", m.ID, m.SessionVersion).Updates(map[string]any{"password_hash": hash, "session_version": gorm.Expr("session_version + 1")})
	if r.Error != nil || r.RowsAffected != 1 {
		fail(c, 409, "账号已变化，请重新登录")
		return
	}
	c.SetCookie("pw_session", "", -1, "/", "", strings.HasPrefix(s.Config.Site, "https:"), true)
	ok(c, gin.H{})
}
func (s *Service) ensureRows(c *gin.Context) error {
	id := current(c).ID
	db := s.DB.WithContext(c.Request.Context())
	if e := db.Clauses(clause.OnConflict{DoNothing: true}).Create(&Personal{UserID: id, State: marshal(DefaultState())}).Error; e != nil {
		return e
	}
	return db.Clauses(clause.OnConflict{DoNothing: true}).Create(&APIConfig{UserID: id, Metadata: marshal(DefaultProvider())}).Error
}
