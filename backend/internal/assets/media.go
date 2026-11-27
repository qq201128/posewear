package assets

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/disintegration/imaging"
	"github.com/gen2brain/webp"
)

type MediaOptions struct {
	Source, Destination            string
	Width, Height, Quality, Method int
}

func Convert(o MediaOptions) (string, error) {
	b, e := os.ReadFile(o.Source)
	if e != nil {
		return "", e
	}
	cfg, _, e := image.DecodeConfig(bytes.NewReader(b))
	if e != nil {
		return "", e
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > 100_000_000 {
		return "", errors.New("image exceeds 100 megapixels")
	}
	img, _, e := image.Decode(bytes.NewReader(b))
	if e != nil {
		return "", e
	}
	if o.Width > 0 && o.Height > 0 && (cfg.Width > o.Width || cfg.Height > o.Height) {
		img = imaging.Fit(img, o.Width, o.Height, imaging.Lanczos)
	}
	var buf bytes.Buffer
	if e = webp.Encode(&buf, img, webp.Options{Quality: o.Quality, Method: o.Method}); e != nil {
		return "", e
	}
	data := buf.Bytes()
	ext := filepath.Ext(o.Destination)
	target := strings.TrimSuffix(o.Destination, ext) + "." + Digest(data)[:12] + ".webp"
	if old, e := os.ReadFile(target); e == nil {
		if !bytes.Equal(old, data) {
			return "", fmt.Errorf("immutable media collision: %s", target)
		}
		return target, nil
	} else if !os.IsNotExist(e) {
		return "", e
	}
	return target, Write(target, data)
}

type Download struct{ URL, Path string }
type Fetcher struct {
	Client  *http.Client
	Workers int
}

func DefaultClient() *http.Client {
	return &http.Client{Timeout: 90 * time.Second, CheckRedirect: func(r *http.Request, via []*http.Request) error {
		if len(via) >= 3 {
			return errors.New("too many redirects")
		}
		if r.URL.Scheme != "https" {
			return errors.New("download redirect must use HTTPS")
		}
		return nil
	}}
}
func (f Fetcher) One(ctx context.Context, d Download) error {
	if d.Path != "" {
		if s, e := os.Stat(d.Path); e == nil && s.Size() > 0 {
			return validateDownload(d.Path)
		} else if e != nil && !os.IsNotExist(e) {
			return e
		}
	}
	client := f.Client
	if client == nil {
		client = DefaultClient()
	}
	var last error
	for attempt := 0; attempt < 4; attempt++ {
		if attempt > 0 {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(time.Duration(attempt*2) * time.Second):
			}
		}
		req, e := http.NewRequestWithContext(ctx, http.MethodGet, d.URL, nil)
		if e != nil {
			return e
		}
		req.Header.Set("User-Agent", "PoseWear asset migration/2")
		r, e := client.Do(req)
		if e != nil {
			last = e
			continue
		}
		if r.StatusCode != 200 {
			r.Body.Close()
			last = fmt.Errorf("download %s: HTTP %d", d.URL, r.StatusCode)
			if r.StatusCode < 500 && r.StatusCode != 429 {
				return last
			}
			continue
		}
		var target *os.File
		if e = os.MkdirAll(filepath.Dir(d.Path), 0755); e == nil {
			target, e = os.CreateTemp(filepath.Dir(d.Path), ".download-*")
		}
		if e != nil {
			r.Body.Close()
			return e
		}
		n, copyErr := io.Copy(target, io.LimitReader(r.Body, 256<<20))
		closeErr := target.Close()
		r.Body.Close()
		if copyErr == nil && r.ContentLength >= 0 && n != r.ContentLength {
			copyErr = io.ErrUnexpectedEOF
		}
		if copyErr == nil && (n == 0 || n >= 256<<20) {
			copyErr = errors.New("empty or oversized download")
		}
		if copyErr == nil {
			copyErr = closeErr
		}
		if copyErr == nil {
			// The temporary file has no extension, so validate using the intended media type.
			copyErr = validateMediaFile(target.Name(), filepath.Ext(d.Path))
		}
		if copyErr == nil {
			copyErr = os.Rename(target.Name(), d.Path)
		}
		os.Remove(target.Name())
		if copyErr == nil {
			return nil
		}
		last = copyErr
	}
	return fmt.Errorf("download exhausted retries: %s: %w", d.URL, last)
}

func validateDownload(path string) error { return validateMediaFile(path, filepath.Ext(path)) }

func validateMediaFile(path, extension string) error {
	switch strings.ToLower(extension) {
	case ".png", ".jpg", ".jpeg", ".webp", ".gif":
	default:
		return nil
	}
	f, e := os.Open(path)
	if e != nil {
		return e
	}
	defer f.Close()
	cfg, _, e := image.DecodeConfig(f)
	if e != nil {
		return fmt.Errorf("invalid downloaded image %s: %w", path, e)
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > 100_000_000 {
		return errors.New("downloaded image exceeds 100 megapixels")
	}
	if _, e = f.Seek(0, io.SeekStart); e != nil {
		return e
	}
	if _, _, e = image.Decode(f); e != nil {
		return fmt.Errorf("incomplete downloaded image %s: %w", path, e)
	}
	return nil
}
func (f Fetcher) All(ctx context.Context, jobs []Download) error {
	workers := f.Workers
	if workers == 0 {
		workers = 4
	}
	if workers < 1 || workers > 8 {
		return errors.New("workers must be 1–8")
	}
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	queue := make(chan Download)
	var wg sync.WaitGroup
	var first error
	var once sync.Once
	for n := 0; n < workers; n++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for d := range queue {
				if e := f.One(ctx, d); e != nil {
					once.Do(func() { first = e; cancel() })
				}
			}
		}()
	}
send:
	for _, j := range jobs {
		select {
		case queue <- j:
		case <-ctx.Done():
			break send
		}
	}
	close(queue)
	wg.Wait()
	if first != nil {
		return first
	}
	return ctx.Err()
}
