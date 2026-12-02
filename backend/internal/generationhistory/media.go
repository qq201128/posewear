package generationhistory

import (
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func (s *Service) cleanup(rows []Record) error {
	for _, row := range rows {
		if row.Files == "" {
			continue
		}
		var files map[string]string
		if err := json.Unmarshal([]byte(row.Files), &files); err != nil {
			return err
		}
		for _, name := range files {
			path, err := assets.Inside(s.Root, name)
			if err != nil {
				return err
			}
			if err = os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
				return err
			}
		}
	}
	return nil
}

func (s *Service) media(c *gin.Context) {
	var row Record
	if err := s.DB.WithContext(c.Request.Context()).First(&row, "owner_id = ? AND id = ? AND deleted = ?", member(c).ID, c.Param("id"), false).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			failure(c, 404, errors.New("生成图片不存在"))
		} else {
			failure(c, 503, err)
		}
		return
	}
	if c.Query("revision") != revisionString(row.Revision) {
		failure(c, 409, errConflict)
		return
	}
	var files map[string]string
	if err := json.Unmarshal([]byte(row.Files), &files); err != nil {
		failure(c, 500, err)
		return
	}
	name := files[c.Param("name")]
	if name == "" {
		failure(c, 404, errors.New("生成图片不存在"))
		return
	}
	path, err := assets.Inside(s.Root, name)
	if err != nil {
		failure(c, 500, err)
		return
	}
	f, err := os.Open(path)
	if err != nil {
		failure(c, 503, err)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || info.IsDir() {
		failure(c, 503, errors.New("生成图片不可用"))
		return
	}
	c.Header("Content-Type", map[string]string{".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}[filepath.Ext(name)])
	http.ServeContent(c.Writer, c.Request, filepath.Base(name), info.ModTime(), f)
}
