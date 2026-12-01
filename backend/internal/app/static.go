package app

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/publishing"
	"github.com/gin-gonic/gin"
)

func (r *Runtime) static(c *gin.Context) {
	path := c.Request.URL.Path
	for _, part := range strings.Split(strings.ReplaceAll(path, "\\", "/"), "/") {
		if strings.HasPrefix(part, ".") {
			c.Status(404)
			return
		}
	}
	if strings.HasPrefix(path, "/api/") {
		c.JSON(404, gin.H{"code": 404, "data": nil, "msg": "接口不存在"})
		return
	}
	if c.Request.Method != "GET" && c.Request.Method != "HEAD" {
		c.Status(405)
		return
	}
	c.Header("X-Content-Type-Options", "nosniff")
	var root, rel string
	switch {
	case strings.HasPrefix(path, "/admin/"):
		root = filepath.Join(r.Root, "admin/dist")
		rel = strings.TrimPrefix(path, "/admin/")
		if rel == "" || filepath.Ext(rel) == "" {
			rel = "index.html"
		}
		c.Header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; font-src 'self' data:; frame-ancestors 'none'")
	case strings.HasPrefix(path, "/assets/"):
		root = filepath.Join(r.Data, "shared")
		rel = strings.TrimPrefix(path, "/")
	default:
		version, e := publishing.Current(r.Data)
		if e != nil {
			c.Header("Cache-Control", "no-store")
			c.String(503, "衣姿尚未发布，请在管理后台发布首个版本。")
			return
		}
		root = filepath.Join(r.Data, "releases", version)
		rel = strings.TrimPrefix(path, "/")
		if rel == "" || strings.HasSuffix(path, "/") {
			rel += "index.html"
		}
		if isMedia(path) {
			if !r.mediaAllowed(c) {
				return
			}
			root = filepath.Join(r.Data, "media")
		}
		if filepath.Ext(rel) == ".html" {
			b, e := os.ReadFile(filepath.Join(root, "nginx-headers.conf"))
			if e != nil {
				c.Status(503)
				return
			}
			line := strings.Split(string(b), "\n")[0]
			s := strings.TrimSuffix(strings.TrimPrefix(line, "add_header Content-Security-Policy "), " always;")
			var policy string
			if e = json.Unmarshal([]byte(s), &policy); e != nil {
				c.Status(503)
				return
			}
			c.Header("Content-Security-Policy", policy)
		}
	}
	if root == "" || rel == "" {
		c.Status(404)
		return
	}
	file, e := assets.Inside(root, rel)
	if e != nil {
		c.Status(404)
		return
	}
	info, e := os.Stat(file)
	if os.IsNotExist(e) && isMedia(path) {
		r.remoteMedia(c)
		return
	}
	if e != nil || info.IsDir() {
		c.Status(404)
		return
	}
	if strings.HasPrefix(path, "/assets/") || isMedia(path) {
		c.Header("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		c.Header("Cache-Control", "no-cache")
	}
	if strings.EqualFold(filepath.Ext(path), ".json") && r.publicCatalog(c, file) {
		return
	}
	if isMedia(path) && c.Writer.Header().Get("Vary") == "Cookie" {
		c.Header("Cache-Control", "no-store")
	}
	http.ServeFile(c.Writer, c.Request, file)
}
func isMedia(path string) bool {
	path = strings.ToLower(path)
	for _, prefix := range []string{"/p/", "/c/", "/a/", "/r/", "/e/", "/h/", "/y/", "/s/", "/l/", "/t/", "/f/", "/o/", "/d/"} {
		if strings.HasPrefix(path, prefix) && filepath.Ext(path) != "" {
			return true
		}
	}
	return false
}
