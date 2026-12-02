package usermaterials

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/accounts"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func (s *Service) upload(c *gin.Context) {
	if s.AllowUpload != nil {
		if err := s.AllowUpload(c.Request.Context(), owner(c)); err != nil {
			status := 503
			if errors.Is(err, ErrUploadLimited) {
				status = 429
			}
			fail(c, status, err)
			return
		}
	}
	select {
	case s.conversion <- struct{}{}:
		defer func() { <-s.conversion }()
	default:
		message(c, 429, "图片处理繁忙，请稍后重试")
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxImageBytes+(1<<20))
	if err := c.Request.ParseMultipartForm(1 << 20); err != nil {
		message(c, 400, "上传无效或超过 25 MiB")
		return
	}
	defer func() {
		if err := c.Request.MultipartForm.RemoveAll(); err != nil {
			slog.Error("private upload multipart cleanup failed", "error", err)
		}
	}()
	form := c.Request.MultipartForm
	if len(form.File) != 1 || len(form.File["image"]) != 1 || len(form.Value) != 1 || len(form.Value["type"]) != 1 || !validType(form.Value["type"][0]) {
		message(c, 400, "上传参数无效")
		return
	}
	kind := form.Value["type"][0]
	header := form.File["image"][0]
	if header.Size <= 0 || header.Size > maxImageBytes {
		message(c, 400, "图片不能超过 25 MiB")
		return
	}
	file, err := header.Open()
	if err != nil {
		fail(c, 400, err)
		return
	}
	data, err := io.ReadAll(io.LimitReader(file, maxImageBytes+1))
	closeErr := file.Close()
	if err == nil {
		err = closeErr
	}
	if err != nil {
		fail(c, 400, err)
		return
	}
	if err = os.MkdirAll(s.Root, 0700); err != nil {
		fail(c, 503, err)
		return
	}
	stage, err := os.MkdirTemp(s.Root, ".upload-")
	if err != nil {
		fail(c, 503, err)
		return
	}
	committed := false
	target := stage
	defer func() {
		if !committed {
			if err := os.RemoveAll(target); err != nil {
				c.Error(fmt.Errorf("cleanup private upload: %w", err))
				slog.Error("private upload cleanup failed", "path", target, "error", err)
			}
		}
	}()
	files, w, h, err := s.Prepare(c.Request.Context(), stage, data)
	if err != nil {
		fail(c, 400, err)
		return
	}
	id := uuid.NewString()
	final, err := assets.Inside(s.Root, id)
	if err != nil {
		fail(c, 500, err)
		return
	}
	if err = os.Rename(stage, final); err != nil {
		fail(c, 503, err)
		return
	}
	target = final
	name := filepath.Base(strings.ReplaceAll(header.Filename, "\\", "/"))
	name = strings.TrimSuffix(name, filepath.Ext(name))
	if name == "" {
		name = "我的素材"
	}
	if utf8.RuneCountInString(name) > 180 {
		name = string([]rune(name)[:180])
	}
	payload := map[string]any{"id": "user_" + id, "ti": name, "cat": "", "catEn": "", "kw": "", "zh": "", "en": "", "ja": "", "w": w, "h": h}
	if kind == "pose" {
		payload["no"] = ""
		payload["line"] = ""
		payload["lineEn"] = ""
		payload["lineJa"] = ""
	}
	if kind == "portrait" {
		for _, field := range []string{"no", "sec", "len", "st"} {
			payload[field] = ""
		}
	}
	b, err := json.Marshal(payload)
	if err != nil {
		fail(c, 500, err)
		return
	}
	paths, err := json.Marshal(files)
	if err != nil {
		fail(c, 500, err)
		return
	}
	var member accounts.Member
	version := c.MustGet("member").(accounts.Member).SessionVersion
	if err = s.DB.WithContext(c.Request.Context()).Where("id = ? AND enabled = ? AND session_version = ?", owner(c), true, version).First(&member).Error; err != nil {
		rowFailure(c, err)
		return
	}
	row := Material{ID: id, OwnerID: member.ID, Type: kind, Payload: string(b), Files: string(paths), Revision: 1}
	if err = s.DB.WithContext(c.Request.Context()).Create(&row).Error; err != nil {
		fail(c, 503, err)
		return
	}
	committed = true
	item, err := s.item(row, false)
	if err != nil {
		fail(c, 500, err)
		return
	}
	respond(c, item)
}

func (s *Service) media(c *gin.Context, admin bool) {
	var row Material
	var err error
	if admin {
		err = s.DB.WithContext(c.Request.Context()).First(&row, "id = ?", c.Param("id")).Error
	} else {
		row, err = s.owned(c, true)
	}
	if err != nil {
		rowFailure(c, err)
		return
	}
	var files map[string]string
	if err = json.Unmarshal([]byte(row.Files), &files); err != nil {
		fail(c, 500, err)
		return
	}
	name := files[c.Param("tier")]
	if name == "" {
		message(c, 404, "图片不存在")
		return
	}
	path, err := assets.Inside(s.Root, row.ID+"/"+name)
	if err != nil {
		message(c, 404, "图片不存在")
		return
	}
	file, err := os.Open(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			message(c, 404, "图片不存在")
		} else {
			fail(c, 503, err)
		}
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || info.IsDir() {
		message(c, 503, "图片不可用")
		return
	}
	c.Header("Content-Type", map[string]string{".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}[filepath.Ext(name)])
	http.ServeContent(c.Writer, c.Request, name, info.ModTime(), file)
}
