package accounts

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func (s *Service) readFreeGeneration(c *gin.Context) {
	cfg, err := s.freeSettings(c.Request.Context())
	if err != nil {
		fail(c, 503, "免费生图配置读取失败")
		return
	}
	usage, reset, err := s.freeUsage(c.Request.Context(), current(c).ID)
	if err != nil {
		fail(c, 503, "免费生图额度读取失败")
		return
	}
	remaining := max(0, cfg.DailyLimit-usage.Used-usage.Reserved)
	if !cfg.Enabled {
		remaining = 0
	}
	ok(c, gin.H{"enabled": cfg.Enabled, "model": cfg.Model, "dailyLimit": cfg.DailyLimit, "used": usage.Used,
		"reserved": usage.Reserved, "remaining": remaining, "resetsAt": reset.Format(time.RFC3339)})
}

func readFreeInput(c *gin.Context) (string, freeImageInput, error) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 64<<20)
	if err := c.Request.ParseMultipartForm(64 << 20); err != nil {
		return "", freeImageInput{}, errors.New("免费生图请求无效或超过 64 MB")
	}
	form := c.Request.MultipartForm
	defer form.RemoveAll()
	for name, values := range form.Value {
		if !in(name, "requestId", "prompt", "ratio") || len(values) != 1 {
			return "", freeImageInput{}, errors.New("免费生图参数无效")
		}
	}
	requestID := c.Request.FormValue("requestId")
	if id, err := uuid.Parse(requestID); err != nil || id.String() != requestID {
		return "", freeImageInput{}, errors.New("免费生图请求标识无效")
	}
	input := freeImageInput{Prompt: strings.TrimSpace(c.Request.FormValue("prompt")), Ratio: c.Request.FormValue("ratio")}
	if input.Prompt == "" || utf8.RuneCountInString(input.Prompt) > 20000 || !in(input.Ratio, "auto", "1:1", "2:3", "3:4", "9:16", "4:3", "16:9") {
		return "", input, errors.New("提示词或画幅无效")
	}
	for name, files := range form.File {
		if name != "image[]" || len(files) > 20 {
			return "", input, errors.New("最多提交 20 张参考图片")
		}
		for _, file := range files {
			reader, err := file.Open()
			if err != nil {
				return "", input, err
			}
			data, err := readFreeBounded(reader, freeMaxImageBytes)
			closeErr := reader.Close()
			if err != nil {
				return "", input, err
			}
			if closeErr != nil {
				return "", input, closeErr
			}
			image, err := validatedFreeImage(data)
			if err != nil {
				return "", input, errors.New("参考图片无效或过大")
			}
			input.Images = append(input.Images, image)
		}
	}
	return requestID, input, nil
}

func freeAdmissionError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, errFreeExhausted):
		fail(c, 429, err.Error())
	case errors.Is(err, errFreeDuplicate):
		fail(c, 409, err.Error())
	default:
		fail(c, 503, "免费生图额度预占失败")
	}
}

func (s *Service) generateFree(c *gin.Context) {
	if !s.limit(c, "free-generation", 20) {
		return
	}
	cfg, err := s.freeSettings(c.Request.Context())
	if err != nil {
		fail(c, 503, "免费生图配置读取失败")
		return
	}
	if !cfg.Enabled {
		fail(c, 403, "免费生图服务未启用，请切换自有服务")
		return
	}
	requestID, input, err := readFreeInput(c)
	if err != nil {
		fail(c, 400, err.Error())
		return
	}
	key, err := Decrypt(s.Config.EncryptionKey, freeKeyContext, cfg.EncryptedKey)
	if err != nil || key == "" {
		fail(c, 503, "免费生图密钥不可用")
		return
	}
	request, err := s.reserveFree(c.Request.Context(), current(c).ID, requestID, cfg.DailyLimit)
	if err != nil {
		freeAdmissionError(c, err)
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), freeRequestTimeout)
	defer cancel()
	image, generationErr := s.generateFreeImage(ctx, cfg, key, input)
	// Settlement must survive the browser disconnecting, without using an unbounded context.
	settleCtx, settleCancel := context.WithTimeout(context.WithoutCancel(c.Request.Context()), 5*time.Second)
	defer settleCancel()
	if err = s.finishFree(settleCtx, request, generationErr == nil); err != nil {
		_ = c.Error(fmt.Errorf("free generation settlement failed: %w", err))
		fail(c, 503, "免费生图额度结算失败，请刷新额度")
		return
	}
	if generationErr != nil {
		fail(c, 502, strings.ReplaceAll(generationErr.Error(), key, "[redacted]"))
		return
	}
	c.Header("X-Content-Type-Options", "nosniff")
	c.Data(200, image.MIME, image.Data)
}
