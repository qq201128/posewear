package accounts

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/proxy"
)

const freeMaxImageBytes = 32 << 20
const freeMaxJSONBytes = 48 << 20

var freeAPIVersion = regexp.MustCompile(`/v\d+$`)

type freeImage struct {
	Data []byte
	MIME string
}
type freeImageInput struct {
	Prompt, Ratio string
	Images        []freeImage
}

func newFreeImageClient() *http.Client {
	return &http.Client{Timeout: freeRequestTimeout, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		Transport: &http.Transport{Proxy: nil, DialContext: proxy.SafeDial, TLSHandshakeTimeout: 15 * time.Second,
			ResponseHeaderTimeout: freeRequestTimeout, MaxIdleConns: 20, IdleConnTimeout: 90 * time.Second, ForceAttemptHTTP2: true}}
}

func freeAPIURL(base, path string) (string, error) {
	u, err := url.Parse(strings.TrimRight(base, "/"))
	if err != nil || u.Host == "" || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" || u.User != nil {
		return "", errors.New("免费生图 Base URL 无效")
	}
	if !freeAPIVersion.MatchString(u.Path) {
		u.Path += "/v1"
	}
	u.Path += path
	if _, err = proxy.ValidateTarget(u.String(), false, true); err != nil {
		return "", err
	}
	return u.String(), nil
}

func freeImageSize(model, ratio string) string {
	switch ratio {
	case "2:3", "3:4", "9:16":
		return "1024x1536"
	case "4:3", "16:9":
		return "1536x1024"
	case "1:1":
		return "1024x1024"
	default:
		if strings.HasPrefix(model, "gpt-image") {
			return "auto"
		}
		return "1024x1024"
	}
}

func freeJSONBody(cfg FreeGenerationSettings, input freeImageInput) (io.Reader, string, string, error) {
	body := map[string]any{"model": cfg.Model, "prompt": input.Prompt, "n": 1, "size": freeImageSize(cfg.Model, input.Ratio)}
	if len(input.Images) > 0 {
		images := make([]string, len(input.Images))
		for i, image := range input.Images {
			images[i] = "data:" + image.MIME + ";base64," + base64.StdEncoding.EncodeToString(image.Data)
		}
		body["image"] = images
	}
	encoded, err := json.Marshal(body)
	return bytes.NewReader(encoded), "application/json", "/images/generations", err
}

func freeMultipartBody(cfg FreeGenerationSettings, input freeImageInput) (io.Reader, string, string, error) {
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	for _, field := range [][2]string{{"model", cfg.Model}, {"prompt", input.Prompt}, {"n", "1"}, {"size", freeImageSize(cfg.Model, input.Ratio)}} {
		if err := writer.WriteField(field[0], field[1]); err != nil {
			return nil, "", "", err
		}
	}
	for i, image := range input.Images {
		h := make(textproto.MIMEHeader)
		h.Set("Content-Disposition", fmt.Sprintf(`form-data; name="%s"; filename="reference-%d"`, cfg.ImageField, i+1))
		h.Set("Content-Type", image.MIME)
		part, err := writer.CreatePart(h)
		if err != nil {
			return nil, "", "", err
		}
		if _, err = part.Write(image.Data); err != nil {
			return nil, "", "", err
		}
	}
	if err := writer.Close(); err != nil {
		return nil, "", "", err
	}
	return &body, writer.FormDataContentType(), "/images/edits", nil
}

func readFreeBounded(reader io.Reader, limit int64) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(reader, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(data)) > limit {
		return nil, errors.New("免费生图服务响应过大")
	}
	return data, nil
}

func (s *Service) generateFreeImage(ctx context.Context, cfg FreeGenerationSettings, key string, input freeImageInput) (freeImage, error) {
	build := freeJSONBody
	if cfg.Protocol == "edits" && len(input.Images) > 0 {
		build = freeMultipartBody
	}
	body, contentType, path, err := build(cfg, input)
	if err != nil {
		return freeImage{}, err
	}
	target, err := freeAPIURL(cfg.BaseURL, path)
	if err != nil {
		return freeImage{}, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", target, body)
	if err != nil {
		return freeImage{}, err
	}
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("Authorization", "Bearer "+key)
	client := s.Config.FreeGenerationHTTPClient
	response, err := client.Do(req)
	if err != nil {
		return freeImage{}, errors.New("免费生图服务连接失败或超时")
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return freeImage{}, freeUpstreamError(response, key)
	}
	data, err := readFreeBounded(response.Body, freeMaxJSONBytes)
	if err != nil {
		return freeImage{}, err
	}
	return s.freeResultImage(ctx, data)
}

func freeUpstreamError(response *http.Response, key string) error {
	data, err := readFreeBounded(response.Body, 64<<10)
	if err != nil {
		return fmt.Errorf("免费生图服务返回 HTTP %d，错误响应读取失败", response.StatusCode)
	}
	var result struct {
		Error struct {
			Message string `json:"message"`
		} `json:"error"`
		Message string `json:"message"`
	}
	if json.Unmarshal(data, &result) != nil {
		return fmt.Errorf("免费生图服务返回 HTTP %d", response.StatusCode)
	}
	detail := result.Error.Message
	if detail == "" {
		detail = result.Message
	}
	detail = strings.ReplaceAll(detail, key, "[redacted]")
	runes := []rune(detail)
	if len(runes) > 300 {
		detail = string(runes[:300])
	}
	return fmt.Errorf("免费生图服务返回 HTTP %d：%s", response.StatusCode, detail)
}
