package generationhistory

import (
	"bytes"
	"encoding/json"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	_ "golang.org/x/image/webp"
)

const maxFileBytes = 32 << 20
const maxRequestBytes = 160 << 20

var imageName = regexp.MustCompile(`^image([0-9]|[12][0-9]|3[01])$`)

func validateMetadata(raw string, files map[string]string) (float64, error) {
	if len(raw) > 128<<10 {
		return 0, errors.New("生成参数过大")
	}
	var data map[string]any
	if err := json.Unmarshal([]byte(raw), &data); err != nil {
		return 0, err
	}
	allowed := map[string]bool{}
	for _, k := range []string{"t", "adult", "prov", "model", "prompt", "orig", "neutral", "mode", "label", "before", "after", "inputs"} {
		allowed[k] = true
	}
	for k := range data {
		if !allowed[k] {
			return 0, errors.New("生成参数包含未知字段")
		}
	}
	t, ok := data["t"].(float64)
	if !ok || !validTime(t) {
		return 0, errors.New("生成时间无效")
	}
	if err := validateRecordFields(data); err != nil {
		return 0, err
	}
	used := map[string]bool{}
	var walk func(any, int) error
	walk = func(v any, depth int) error {
		if depth > 16 {
			return errors.New("生成参数嵌套过深")
		}
		switch x := v.(type) {
		case map[string]any:
			if marker, yes := x["$pwHistoryBlob"]; yes {
				name, ok := marker.(string)
				if !ok || len(x) != 1 || files[name] == "" {
					return errors.New("生成图片引用无效")
				}
				used[name] = true
				return nil
			}
			for _, child := range x {
				if err := walk(child, depth+1); err != nil {
					return err
				}
			}
		case []any:
			for _, child := range x {
				if err := walk(child, depth+1); err != nil {
					return err
				}
			}
		}
		return nil
	}
	if err := walk(data, 0); err != nil {
		return 0, err
	}
	result, ok := data["after"].(map[string]any)
	if !ok || result["$pwHistoryBlob"] == nil || len(used) != len(files) {
		return 0, errors.New("缺少生成结果或存在未引用图片")
	}
	return t, nil
}

func (s *Service) readFiles(c *gin.Context, dir string) (map[string]string, error) {
	files := map[string]string{}
	for name, headers := range c.Request.MultipartForm.File {
		if !imageName.MatchString(name) || len(headers) != 1 || len(files) >= 32 {
			return nil, errors.New("生成图片参数无效")
		}
		h := headers[0]
		if h.Size <= 0 || h.Size > maxFileBytes {
			return nil, errors.New("单张图片不能超过32MiB")
		}
		f, err := h.Open()
		if err != nil {
			return nil, err
		}
		b, err := io.ReadAll(io.LimitReader(f, maxFileBytes+1))
		closeErr := f.Close()
		if err != nil {
			return nil, err
		}
		if closeErr != nil {
			return nil, closeErr
		}
		cfg, format, err := image.DecodeConfig(bytes.NewReader(b))
		ext := map[string]string{"jpeg": ".jpg", "png": ".png", "webp": ".webp"}[format]
		if err != nil || ext == "" || len(b) > maxFileBytes || cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > 100_000_000 {
			return nil, errors.New("图片格式、大小或像素无效")
		}
		if _, _, err = image.Decode(bytes.NewReader(b)); err != nil {
			return nil, err
		}
		filename := name + ext
		if err = os.WriteFile(filepath.Join(dir, filename), b, 0600); err != nil {
			return nil, err
		}
		files[name] = filename
	}
	return files, nil
}

func (s *Service) put(c *gin.Context) {
	if _, err := uuid.Parse(c.Param("id")); err != nil {
		failure(c, 400, err)
		return
	}
	select {
	case s.processing <- struct{}{}:
		defer func() { <-s.processing }()
	default:
		failure(c, 429, errors.New("生成记录同步繁忙，请稍后重试"))
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxRequestBytes)
	if err := c.Request.ParseMultipartForm(1 << 20); err != nil {
		failure(c, 400, err)
		return
	}
	defer func() {
		if err := c.Request.MultipartForm.RemoveAll(); err != nil {
			slog.Error("history multipart cleanup failed", "error", err)
		}
	}()
	form := c.Request.MultipartForm
	if len(form.Value) != 3 || len(form.Value["metadata"]) != 1 || len(form.Value["revision"]) != 1 || len(form.Value["operationId"]) != 1 {
		failure(c, 400, errors.New("同步参数无效"))
		return
	}
	revision, err := strconv.ParseUint(c.PostForm("revision"), 10, 64)
	if err != nil {
		failure(c, 400, err)
		return
	}
	op := c.PostForm("operationId")
	if _, err = uuid.Parse(op); err != nil {
		failure(c, 400, err)
		return
	}
	if err = os.MkdirAll(s.Root, 0700); err != nil {
		failure(c, 503, err)
		return
	}
	dir, err := os.MkdirTemp(s.Root, "upload-")
	if err != nil {
		failure(c, 503, err)
		return
	}
	committed := false
	defer func() {
		if !committed {
			if err := os.RemoveAll(dir); err != nil {
				slog.Error("history upload cleanup failed", "error", err)
			}
		}
	}()
	files, err := s.readFiles(c, dir)
	if err != nil {
		failure(c, 400, err)
		return
	}
	raw := c.PostForm("metadata")
	t, err := validateMetadata(raw, files)
	if err != nil {
		failure(c, 400, err)
		return
	}
	for name, path := range files {
		files[name] = filepath.Base(dir) + "/" + path
	}
	encoded, err := json.Marshal(files)
	if err != nil {
		failure(c, 500, err)
		return
	}
	next := Record{ID: c.Param("id"), T: t, OperationID: op, Metadata: raw, Files: string(encoded)}
	row, retired, err := s.mutate(c.Request.Context(), member(c), next, revision)
	if err != nil {
		mutationFailure(c, err)
		return
	}
	committed = row.Files == string(encoded) && !row.Deleted
	if err = s.cleanup(retired); err != nil {
		failure(c, 503, err)
		return
	}
	item, err := s.item(row)
	if err != nil {
		failure(c, 500, err)
		return
	}
	reply(c, item)
}
