package proxy

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
)

type Config struct {
	Site  string
	Redis *redis.Client
}
type Handler struct {
	Config Config
	Client *http.Client
}

var official = regexp.MustCompile(`^(api\.x\.ai|api\.openai\.com|generativelanguage\.googleapis\.com|ark\.[a-z0-9-]+\.(volces|bytepluses)\.com)$`)
var officialPath = regexp.MustCompile(`^/(api/v3|v[0-9]+(beta|alpha)?)/(images/(edits|generations)|models(/[^/]+(:generateContent)?)?)$`)
var customPath = regexp.MustCompile(`/(images/(edits|generations)|models(/[^/]+(:generateContent)?)?)$`)
var imageHost = regexp.MustCompile(`(^oaidalleapiprodscus\.blob\.core\.windows\.net$|(^|\.)(volces\.com|bytepluses\.com|googleusercontent\.com)$)`)
var deniedPrefixes = []netip.Prefix{
	netip.MustParsePrefix("100.64.0.0/10"), netip.MustParsePrefix("192.0.0.0/24"), netip.MustParsePrefix("192.0.2.0/24"),
	netip.MustParsePrefix("198.18.0.0/15"), netip.MustParsePrefix("198.51.100.0/24"), netip.MustParsePrefix("203.0.113.0/24"),
	netip.MustParsePrefix("2001:db8::/32"), netip.MustParsePrefix("2001::/32"), netip.MustParsePrefix("2002::/16"),
}

func PublicIP(ip netip.Addr) bool {
	ip = ip.Unmap()
	if !ip.IsGlobalUnicast() || ip.IsPrivate() || ip.IsLoopback() || ip.IsLinkLocalUnicast() {
		return false
	}
	for _, p := range deniedPrefixes {
		if p.Contains(ip) {
			return false
		}
	}
	return true
}
func SafeDial(ctx context.Context, network, address string) (net.Conn, error) {
	host, port, e := net.SplitHostPort(address)
	if e != nil {
		return nil, e
	}
	ips, e := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
	if e != nil {
		return nil, e
	}
	if len(ips) == 0 {
		return nil, errors.New("no DNS addresses")
	}
	for _, ip := range ips {
		if !PublicIP(ip) {
			return nil, errors.New("destination resolves to a non-public address")
		}
	}
	dialer := net.Dialer{Timeout: 15 * time.Second}
	var last error
	for _, ip := range ips {
		conn, e := dialer.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
		if e == nil {
			return conn, nil
		}
		last = e
	}
	return nil, last
}
func New(cfg Config) (*Handler, error) {
	u, e := url.Parse(cfg.Site)
	if e != nil || u.Host == "" {
		return nil, errors.New("proxy requires valid site origin")
	}
	if cfg.Redis == nil {
		return nil, errors.New("proxy requires Redis")
	}
	transport := &http.Transport{Proxy: nil, DialContext: SafeDial, TLSHandshakeTimeout: 15 * time.Second, ResponseHeaderTimeout: 300 * time.Second, MaxIdleConns: 50, MaxIdleConnsPerHost: 8, IdleConnTimeout: 90 * time.Second, ForceAttemptHTTP2: true}
	return &Handler{cfg, &http.Client{Transport: transport, Timeout: 600 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}, nil
}
func proxyError(c *gin.Context, status int, msg string) {
	c.Header("Cache-Control", "no-store")
	c.AbortWithStatusJSON(status, gin.H{"error": gin.H{"message": msg}})
}
func ValidateTarget(raw string, image, custom bool) (*url.URL, error) {
	u, e := url.Parse(raw)
	if e != nil || u.Hostname() == "" || u.User != nil || u.Fragment != "" {
		return nil, errors.New("无效的目标地址")
	}
	host := strings.ToLower(u.Hostname())
	if image {
		if u.Scheme != "https" || u.Port() != "" || !imageHost.MatchString(host) {
			return nil, errors.New("结果图片地址不在允许范围内")
		}
		return u, nil
	}
	if official.MatchString(host) {
		if u.Scheme != "https" || (u.Port() != "" && u.Port() != "443") {
			return nil, errors.New("官方接口必须使用标准 HTTPS")
		}
		if !officialPath.MatchString(strings.TrimRight(u.Path, "/")) {
			return nil, errors.New("官方接口路径无效")
		}
	} else {
		if !custom {
			return nil, errors.New("自定义中转需要显式启用")
		}
		if (u.Scheme != "https" && u.Scheme != "http") || !customPath.MatchString(strings.TrimRight(u.Path, "/")) {
			return nil, errors.New("自定义中转地址或路径无效")
		}
	}
	if ip, e := netip.ParseAddr(host); e == nil && !PublicIP(ip) {
		return nil, errors.New("不能访问内网地址")
	}
	return u, nil
}
func (h *Handler) Serve(c *gin.Context) {
	if c.Request.Method == "OPTIONS" {
		c.Status(204)
		return
	}
	if c.Request.Method != "GET" && c.Request.Method != "POST" {
		proxyError(c, 405, "只支持 GET / POST")
		return
	}
	origin := c.GetHeader("Origin")
	if origin == "" {
		if u, e := url.Parse(c.GetHeader("Referer")); e == nil && u.Host != "" {
			origin = u.Scheme + "://" + u.Host
		}
	}
	if origin != strings.TrimRight(h.Config.Site, "/") {
		proxyError(c, 403, "只接受本站页面发起的请求")
		return
	}
	image := c.GetHeader("x-proxy-kind") == "image"
	if image && c.Request.Method != "GET" {
		proxyError(c, 405, "图片下载只支持 GET")
		return
	}
	u, e := ValidateTarget(c.GetHeader("x-target-url"), image, c.GetHeader("x-proxy-custom") == "1")
	if e != nil {
		proxyError(c, 403, e.Error())
		return
	}
	kind, max := "api", 20
	if image {
		kind, max = "image", 40
	}
	n, e := h.Config.Redis.Eval(c.Request.Context(), `local n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('EXPIRE',KEYS[1],60) end;return n`, []string{"pw:proxy-limit:" + kind + ":" + c.ClientIP()}).Int()
	if e != nil {
		proxyError(c, 503, "代理限流服务不可用")
		return
	}
	if n > max {
		proxyError(c, 429, "请求过于频繁，请稍后再试")
		return
	}
	var body io.Reader
	if c.Request.Method == "POST" {
		body = http.MaxBytesReader(c.Writer, c.Request.Body, 64<<20)
	}
	req, e := http.NewRequestWithContext(c.Request.Context(), c.Request.Method, u.String(), body)
	if e != nil {
		proxyError(c, 400, "请求无效")
		return
	}
	for _, name := range []string{"Accept", "Content-Type", "Authorization", "X-Goog-Api-Key"} {
		if v := c.GetHeader(name); v != "" {
			req.Header.Set(name, v)
		}
	}
	reply, e := h.Client.Do(req)
	if e != nil {
		if c.Request.Context().Err() == nil {
			proxyError(c, 502, "代理无法连接目标服务")
		}
		return
	}
	defer reply.Body.Close()
	if image && (reply.StatusCode < 200 || reply.StatusCode >= 300 || !strings.HasPrefix(reply.Header.Get("Content-Type"), "image/")) {
		proxyError(c, 502, "结果图片下载失败")
		return
	}
	c.Header("Content-Type", reply.Header.Get("Content-Type"))
	c.Header("Cache-Control", "no-store")
	c.Header("X-Content-Type-Options", "nosniff")
	c.Status(reply.StatusCode)
	if _, e = io.Copy(c.Writer, reply.Body); e != nil && c.Request.Context().Err() == nil {
		_ = c.Error(fmt.Errorf("upstream stream interrupted"))
	}
}
