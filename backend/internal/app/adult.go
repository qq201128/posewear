package app

import (
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/pipeline"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/publishing"
	"github.com/gin-gonic/gin"
)

func (r *Runtime) adultRequired(c *gin.Context) bool {
	c.Header("Cache-Control", "no-store")
	c.Header("Vary", "Cookie")
	allowed, e := r.Accounts.CanAccessAdult(c)
	if e != nil {
		c.AbortWithStatusJSON(503, gin.H{"code": 503, "msg": "18+权限服务不可用"})
		return false
	}
	if !allowed {
		c.AbortWithStatusJSON(403, gin.H{"code": 403, "msg": "18+需登录、管理员批准并开启"})
		return false
	}
	return true
}
func (r *Runtime) releaseRoot() (string, error) {
	version, e := publishing.Current(r.Data)
	if e != nil {
		return "", e
	}
	return filepath.Join(r.Data, "releases", version), nil
}
func (r *Runtime) adultCatalog(c *gin.Context) {
	if !r.adultRequired(c) {
		return
	}
	name := c.Param("name")
	valid := false
	for _, collection := range assets.Collections {
		if name == collection.File {
			valid = true
		}
	}
	if !valid {
		c.Status(404)
		return
	}
	root, e := r.releaseRoot()
	if e != nil {
		c.Status(503)
		return
	}
	value, e := assets.Read(filepath.Join(root, ".private", name+".json"))
	if e != nil {
		c.Status(503)
		return
	}
	c.JSON(200, pipeline.ProtectCatalog(value, r.Site, valueHost()))
}
func valueHost() string { return value("POSEWEAR_ASSET_HOST", "https://pwimg.0vo.pro") }

var mediaClient = &http.Client{Timeout: 30 * time.Second, CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }}
var mediaIndexes sync.Map

func (r *Runtime) remoteMedia(c *gin.Context) {
	if value("POSEWEAR_MEDIA_ORIGIN_PROXY", "1") != "1" || strings.TrimRight(valueHost(), "/") == strings.TrimRight(r.Site, "/") {
		c.Status(404)
		return
	}
	request, e := http.NewRequestWithContext(c.Request.Context(), c.Request.Method, strings.TrimRight(valueHost(), "/")+c.Request.URL.EscapedPath(), nil)
	if e != nil {
		c.Status(503)
		return
	}
	reply, e := mediaClient.Do(request)
	if e != nil {
		c.Status(502)
		return
	}
	defer reply.Body.Close()
	if reply.StatusCode != 200 || reply.ContentLength > 64<<20 {
		c.Status(502)
		return
	}
	contentType, _, e := mime.ParseMediaType(reply.Header.Get("Content-Type"))
	if e != nil || (contentType != "image/png" && contentType != "image/jpeg" && contentType != "image/webp" && contentType != "image/gif" && contentType != "image/avif") {
		c.Status(502)
		return
	}
	c.Header("Content-Type", contentType)
	c.Header("X-PoseWear-Media-Source", "origin")
	c.Header("Cache-Control", "no-store")
	// This handler runs as Gin NoRoute, which pre-sets status 404 before the
	// handler runs; writing the body without an explicit status would keep
	// 404 despite a successful origin response. Local files avoid this only
	// because http.ServeFile writes 200 itself.
	c.Status(http.StatusOK)
	if _, e = io.Copy(c.Writer, http.MaxBytesReader(c.Writer, reply.Body, 64<<20)); e != nil {
		_ = c.Error(e)
	}
}

// Unknown and retired media paths fail closed. Shared safe/adult paths require approval.
func (r *Runtime) mediaAllowed(c *gin.Context) bool {
	root, e := r.releaseRoot()
	if e != nil {
		c.Status(503)
		return false
	}
	paths, e := mediaIndex(root)
	if e != nil {
		c.Status(503)
		return false
	}
	adult, known := paths[c.Request.URL.Path]
	if !known {
		c.Status(404)
		return false
	}
	if adult {
		return r.adultRequired(c)
	}
	return true
}

func mediaIndex(root string) (map[string]bool, error) {
	if saved, ok := mediaIndexes.Load(root); ok {
		return saved.(map[string]bool), nil
	}
	b, e := os.ReadFile(filepath.Join(root, ".private", "media.json"))
	if e != nil {
		return nil, e
	}
	var paths map[string]bool
	if e = json.Unmarshal(b, &paths); e != nil {
		return nil, e
	}
	mediaIndexes.Store(root, paths)
	return paths, nil
}

// Old shared catalog fingerprints may contain restricted data; never serve them raw.
func (r *Runtime) publicCatalog(c *gin.Context, file string) bool {
	name := strings.ToLower(filepath.Base(file))
	for _, collection := range assets.Collections {
		if !strings.HasPrefix(name, collection.File+".") || !strings.HasSuffix(name, ".json") {
			continue
		}
		value, e := assets.Read(file)
		if e != nil {
			c.Status(503)
			return true
		}
		safe, e := pipeline.CatalogSubset(value, false)
		if e != nil {
			c.Status(503)
			return true
		}
		c.Header("Cache-Control", "no-store")
		c.JSON(http.StatusOK, safe)
		return true
	}
	return false
}
