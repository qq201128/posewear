package pipeline

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
)

func Check(root string) error {
	if _, e := os.Stat(filepath.Join(root, ".posewear-partial")); e == nil {
		return errors.New("partial development builds cannot be published")
	} else if !os.IsNotExist(e) {
		return e
	}
	b, e := os.ReadFile(filepath.Join(root, "catalog-manifest.json"))
	if e != nil {
		return e
	}
	var m Manifest
	if e = json.Unmarshal(b, &m); e != nil {
		return e
	}
	if len(m.Files) != len(assets.Collections) {
		return errors.New("expected all 12 catalogs")
	}
	headers, e := os.ReadFile(filepath.Join(root, "nginx-headers.conf"))
	if e != nil {
		return e
	}
	imageSources, e := allowedImages(headers)
	if e != nil {
		return e
	}
	origins := map[string]bool{}
	for _, c := range assets.Collections {
		f, ok := m.Files[c.File]
		if !ok {
			return fmt.Errorf("missing catalog: %s", c.File)
		}
		p, e := assets.Inside(root, strings.TrimPrefix(f.URL, "/"))
		if e != nil {
			return e
		}
		b, e := os.ReadFile(p)
		if e != nil {
			return e
		}
		if assets.Digest(b) != f.SHA256 {
			return fmt.Errorf("catalog checksum mismatch %s", c.File)
		}
		v, e := assets.Decode(b)
		if e != nil {
			return e
		}
		rows, e := assets.Rows(v)
		if e != nil {
			return e
		}
		if len(rows) == 0 || len(rows) != f.Count {
			return fmt.Errorf("catalog count mismatch %s", c.File)
		}
		seen := map[string]bool{}
		for _, r := range rows {
			if Adult(r) {
				return fmt.Errorf("public catalog contains restricted record: %s", c.File)
			}
			id := assets.S(r, "id")
			if !validID(id) || seen[id] {
				return fmt.Errorf("invalid/duplicate catalog ID %s", id)
			}
			seen[id] = true
		}
		Origins(v, origins)
	}
	if m.AssetHost != "" {
		origins[m.AssetHost] = true
	}
	for origin := range origins {
		if !imageSources[origin] {
			return fmt.Errorf("CSP missing image origin: %s", origin)
		}
	}
	for _, s := range []string{"Content-Security-Policy", "http://localhost:*", "http://127.0.0.1:*"} {
		if !strings.Contains(string(headers), s) {
			return fmt.Errorf("security policy missing %s", s)
		}
	}
	home, e := os.ReadFile(filepath.Join(root, "index.html"))
	if e != nil {
		return e
	}
	if strings.Count(string(home), `<details class="footer-index">`) != 1 {
		return errors.New("expected one footer category index")
	}
	return nil
}

func allowedImages(headers []byte) (map[string]bool, error) {
	line := strings.Split(string(headers), "\n")[0]
	encoded := strings.TrimSuffix(strings.TrimPrefix(line, "add_header Content-Security-Policy "), " always;")
	var policy string
	if e := json.Unmarshal([]byte(encoded), &policy); e != nil {
		return nil, fmt.Errorf("invalid CSP header: %w", e)
	}
	for _, directive := range strings.Split(policy, ";") {
		fields := strings.Fields(directive)
		if len(fields) > 0 && fields[0] == "img-src" {
			sources := map[string]bool{}
			for _, source := range fields[1:] {
				sources[source] = true
			}
			return sources, nil
		}
	}
	return nil, errors.New("CSP missing img-src")
}
func validID(s string) bool {
	if s == "" || len(s) > 180 {
		return false
	}
	for _, r := range s {
		if !(r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '_' || r == '-' || r == '.') {
			return false
		}
	}
	return true
}
