package usermaterials

import (
	"bytes"
	"context"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"os"
	"path/filepath"

	"github.com/disintegration/imaging"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"github.com/gen2brain/webp"
	_ "golang.org/x/image/webp"
)

const maxImageBytes = 25 << 20
const maxImagePixels = 100_000_000

func prepareImages(ctx context.Context, dir string, data []byte) (map[string]string, int, int, error) {
	if len(data) == 0 || len(data) > maxImageBytes {
		return nil, 0, 0, errors.New("图片不能超过 25 MiB")
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	ext := map[string]string{"jpeg": ".jpg", "png": ".png", "webp": ".webp"}[format]
	if err != nil || ext == "" {
		return nil, 0, 0, errors.New("只支持有效的 PNG、JPEG、WebP 图片")
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > maxImagePixels {
		return nil, 0, 0, errors.New("图片不能超过 100 百万像素")
	}
	img, err := imaging.Decode(bytes.NewReader(data), imaging.AutoOrientation(true))
	if err != nil {
		return nil, 0, 0, err
	}
	if err = os.MkdirAll(dir, 0700); err != nil {
		return nil, 0, 0, err
	}
	original := "original" + ext
	if err = os.WriteFile(filepath.Join(dir, original), data, 0600); err != nil {
		return nil, 0, 0, err
	}
	files := map[string]string{"o": original}
	for _, spec := range []struct {
		tier            string
		w, h, q, method int
	}{{"t", 300, 450, 80, 6}, {"m", 1200, 1620, 82, 4}} {
		if err = ctx.Err(); err != nil {
			return nil, 0, 0, err
		}
		resized := img
		if img.Bounds().Dx() > spec.w || img.Bounds().Dy() > spec.h {
			resized = imaging.Fit(img, spec.w, spec.h, imaging.Lanczos)
		}
		var output bytes.Buffer
		if err = webp.Encode(&output, resized, webp.Options{Quality: spec.q, Method: spec.method}); err != nil {
			return nil, 0, 0, err
		}
		name := spec.tier + "." + assets.Digest(output.Bytes())[:12] + ".webp"
		if err = os.WriteFile(filepath.Join(dir, name), output.Bytes(), 0600); err != nil {
			return nil, 0, 0, err
		}
		files[spec.tier] = name
	}
	files["i"] = files["m"]
	return files, img.Bounds().Dx(), img.Bounds().Dy(), nil
}
