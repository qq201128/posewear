package accounts

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"net/http"
	"net/netip"
	"net/url"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/proxy"
	_ "golang.org/x/image/webp"
)

func validatedFreeImage(data []byte) (freeImage, error) {
	if len(data) == 0 || len(data) > freeMaxImageBytes {
		return freeImage{}, errors.New("图片为空或超过 32 MB")
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > 100000000 {
		return freeImage{}, errors.New("免费生图服务返回了无效图片")
	}
	return freeImage{Data: data, MIME: "image/" + format}, nil
}

func freeResultURL(raw string) error {
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" || !in(u.Scheme, "https", "http") || u.User != nil || u.Fragment != "" {
		return errors.New("结果图片地址无效")
	}
	if ip, err := netip.ParseAddr(u.Hostname()); err == nil && !proxy.PublicIP(ip) {
		return errors.New("结果图片不能访问内网地址")
	}
	return nil
}

func (s *Service) freeResultImage(ctx context.Context, data []byte) (freeImage, error) {
	var result struct {
		Data []struct {
			Base64 string `json:"b64_json"`
			URL    string `json:"url"`
		} `json:"data"`
	}
	if err := json.Unmarshal(data, &result); err != nil {
		return freeImage{}, errors.New("免费生图服务返回了无效 JSON")
	}
	if len(result.Data) != 1 {
		return freeImage{}, errors.New("免费生图服务未返回一张有效图片")
	}
	first := result.Data[0]
	if first.Base64 != "" {
		decoded, err := base64.StdEncoding.DecodeString(first.Base64)
		if err != nil {
			return freeImage{}, errors.New("免费生图服务返回了无效图片编码")
		}
		return validatedFreeImage(decoded)
	}
	if err := freeResultURL(first.URL); err != nil {
		return freeImage{}, err
	}
	req, err := http.NewRequestWithContext(ctx, "GET", first.URL, nil)
	if err != nil {
		return freeImage{}, err
	}
	// The configured client's SafeDial checks every DNS address. Never forward the API key to image hosts.
	response, err := s.Config.FreeGenerationHTTPClient.Do(req)
	if err != nil {
		return freeImage{}, errors.New("免费生图结果图片下载失败")
	}
	defer response.Body.Close()
	if response.StatusCode != 200 {
		return freeImage{}, errors.New("免费生图结果图片下载失败")
	}
	imageData, err := readFreeBounded(response.Body, freeMaxImageBytes)
	if err != nil {
		return freeImage{}, err
	}
	return validatedFreeImage(imageData)
}
