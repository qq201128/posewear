package pipeline

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
)

func IndexNow(ctx context.Context, root, site, keyFile, endpoint string, all bool) error {
	u, e := url.Parse(site)
	if e != nil || u.Host == "" {
		return errors.New("invalid IndexNow site")
	}
	key, e := os.ReadFile(keyFile)
	if e != nil {
		return e
	}
	k := strings.TrimSpace(string(key))
	if !validID(k) {
		return errors.New("invalid IndexNow key")
	}
	b, e := os.ReadFile(filepath.Join(root, "urls.txt"))
	if e != nil {
		return e
	}
	urls := strings.Fields(string(b))
	statePath := filepath.Join(filepath.Dir(root), ".indexnow-state.json")
	old := map[string]string{}
	if b, e := os.ReadFile(statePath); e == nil {
		if e = json.Unmarshal(b, &old); e != nil {
			return e
		}
	} else if !os.IsNotExist(e) {
		return e
	}
	current := map[string]string{}
	todo := []string{}
	for _, address := range urls {
		p, e := url.Parse(address)
		if e != nil || p.Scheme != u.Scheme || p.Host != u.Host {
			return fmt.Errorf("IndexNow URL outside site: %s", address)
		}
		rel := strings.TrimPrefix(p.Path, "/")
		if strings.HasSuffix(p.Path, "/") {
			rel += "index.html"
		}
		full, e := assets.Inside(root, rel)
		if e != nil {
			return e
		}
		data, e := os.ReadFile(full)
		if e != nil {
			return e
		}
		digest := assets.Digest(data)
		current[address] = digest
		if all || old[address] != digest {
			todo = append(todo, address)
		}
	}
	client := &http.Client{Timeout: 60 * time.Second}
	for start := 0; start < len(todo); start += 10000 {
		end := start + 10000
		if end > len(todo) {
			end = len(todo)
		}
		body, _ := json.Marshal(map[string]any{"host": u.Hostname(), "key": k, "keyLocation": strings.TrimRight(site, "/") + "/" + k + ".txt", "urlList": todo[start:end]})
		req, e := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
		if e != nil {
			return e
		}
		req.Header.Set("Content-Type", "application/json")
		r, e := client.Do(req)
		if e != nil {
			return e
		}
		io.Copy(io.Discard, io.LimitReader(r.Body, 4096))
		r.Body.Close()
		if r.StatusCode != 200 && r.StatusCode != 202 {
			return fmt.Errorf("IndexNow rejected batch: HTTP %d", r.StatusCode)
		}
	}
	return assets.WriteJSON(statePath, current)
}
