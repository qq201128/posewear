package app

import (
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func (r *Runtime) registerUploads(g *gin.RouterGroup) error {
	g.POST("/media", func(c *gin.Context) {
		lib := c.Query("library")
		prefix := ""
		for _, x := range assets.Collections {
			if x.ID == lib {
				prefix = x.Prefix
			}
		}
		if prefix == "" {
			c.JSON(400, gin.H{"code": 400, "msg": "素材库无效"})
			return
		}
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 32<<20)
		file, e := c.FormFile("image")
		if e != nil {
			uploadFailure(c, e)
			return
		}
		if file.Size <= 0 || file.Size > 25<<20 {
			uploadFailure(c, errors.New("图片不能超过 25 MiB"))
			return
		}
		src, e := file.Open()
		if e != nil {
			uploadFailure(c, e)
			return
		}
		defer src.Close()
		b, e := io.ReadAll(io.LimitReader(src, 25<<20+1))
		if e != nil {
			uploadFailure(c, e)
			return
		}
		contentType := http.DetectContentType(b)
		ext := map[string]string{"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp"}[contentType]
		if ext == "" {
			uploadFailure(c, errors.New("只支持 PNG、JPEG、WebP"))
			return
		}
		id := uuid.NewString()
		stage := filepath.Join(r.Data, "uploads", id)
		if e = os.MkdirAll(stage, 0755); e != nil {
			uploadFailure(c, e)
			return
		}
		original := filepath.Join(stage, "original"+ext)
		if e = assets.Write(original, b); e != nil {
			uploadFailure(c, e)
			return
		}
		r2root := filepath.Join(stage, "r2")
		midroot := filepath.Join(r.Data, "media")
		stem := id + "." + assets.Digest(b)[:12]
		t, e := assets.Convert(assets.MediaOptions{Source: original, Destination: filepath.Join(r2root, prefix, "t", stem+".webp"), Width: 300, Height: 450, Quality: 80, Method: 6})
		if e != nil {
			uploadFailure(c, e)
			return
		}
		m, e := assets.Convert(assets.MediaOptions{Source: original, Destination: filepath.Join(midroot, prefix, "i", stem+".webp"), Width: 1200, Height: 1620, Quality: 82, Method: 4})
		if e != nil {
			uploadFailure(c, e)
			return
		}
		o := filepath.Join(r2root, "o", prefix, stem+ext)
		if e = assets.Copy(original, o); e != nil {
			uploadFailure(c, e)
			return
		}
		if e = assets.SyncR2(c.Request.Context(), assets.R2FromEnv(r2root, 4)); e != nil {
			uploadFailure(c, e)
			return
		}
		rel := func(root, p string) string { x, _ := filepath.Rel(root, p); return strings.ReplaceAll(x, "\\", "/") }
		c.JSON(200, gin.H{"code": 0, "msg": "上传成功", "data": gin.H{"t": rel(r2root, t), "m": rel(midroot, m), "i": rel(midroot, m), "o": rel(r2root, o)}})
	})
	return nil
}
func uploadFailure(c *gin.Context, e error) {
	c.JSON(400, gin.H{"code": 400, "data": nil, "msg": e.Error()})
}
