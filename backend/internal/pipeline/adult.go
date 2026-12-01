package pipeline

import (
	"net/http"
	"net/url"
	"path/filepath"
	"strings"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
)

// CatalogSubset keeps pack-level metadata while separating restricted records.
func CatalogSubset(v any, adult bool) (any, error) {
	rows, e := assets.Rows(v)
	if e != nil {
		return nil, e
	}
	selected := []assets.Item{}
	for _, it := range rows {
		if Adult(it) == adult {
			if adult {
				copy := assets.Item{}
				for key, value := range it {
					copy[key] = value
				}
				copy["a"] = 1
				it = copy
			}
			selected = append(selected, it)
		}
	}
	if obj, ok := v.(map[string]any); ok {
		out := map[string]any{}
		for k, value := range obj {
			out[k] = value
		}
		out["items"] = selected
		return out, nil
	}
	return selected, nil
}

func OwnedMediaPath(path, host string) string {
	if path == "" || strings.HasPrefix(path, "//") {
		return ""
	}
	u, e := url.Parse(path)
	if e != nil {
		return ""
	}
	if u.IsAbs() {
		origin, e := url.Parse(host)
		if e != nil || u.Host != origin.Host || u.Scheme != origin.Scheme {
			return ""
		}
	}
	if u.RawQuery != "" || u.Fragment != "" {
		return ""
	}
	return "/" + strings.TrimPrefix(u.Path, "/")
}

func ProtectCatalog(value any, site, host string) any {
	switch v := value.(type) {
	case map[string]any:
		out := map[string]any{}
		for key, entry := range v {
			if key == "t" || key == "m" || key == "i" || key == "o" {
				if text, ok := entry.(string); ok {
					if path := OwnedMediaPath(text, host); path != "" {
						out[key] = strings.TrimRight(site, "/") + path
						continue
					}
				}
			}
			out[key] = ProtectCatalog(entry, site, host)
		}
		return out
	case []any:
		out := make([]any, len(v))
		for i, entry := range v {
			out[i] = ProtectCatalog(entry, site, host)
		}
		return out
	case []assets.Item:
		out := make([]any, len(v))
		for i, entry := range v {
			out[i] = ProtectCatalog(entry, site, host)
		}
		return out
	}
	return value
}

func mediaPaths(v any, adult bool, paths map[string]bool, host string) {
	switch value := v.(type) {
	case map[string]any:
		for key, entry := range value {
			if key == "t" || key == "m" || key == "i" || key == "o" {
				if text, ok := entry.(string); ok {
					if path := OwnedMediaPath(text, host); path != "" {
						paths[path] = adult || paths[path]
					}
				}
			}
			mediaPaths(entry, adult, paths, host)
		}
	case []any:
		for _, entry := range value {
			mediaPaths(entry, adult, paths, host)
		}
	case []assets.Item:
		for _, entry := range value {
			mediaPaths(entry, adult, paths, host)
		}
	}
}

func writePrivateCatalogs(output string, catalogs map[string]any, host string) error {
	paths := map[string]bool{}
	for name, value := range catalogs {
		subset, e := CatalogSubset(value, true)
		if e != nil {
			return e
		}
		if e = assets.WriteJSON(filepath.Join(output, ".private", name+".json"), subset); e != nil {
			return e
		}
		rows, e := assets.Rows(value)
		if e != nil {
			return e
		}
		for _, it := range rows {
			mediaPaths(it, Adult(it), paths, host)
		}
	}
	return assets.WriteJSON(filepath.Join(output, ".private", "media.json"), paths)
}

// StaticHandler is public-only; protected catalogs require the account runtime.
func StaticHandler(root string) http.Handler {
	public := http.FileServer(http.Dir(root))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		for _, part := range strings.Split(strings.ReplaceAll(r.URL.Path, "\\", "/"), "/") {
			if strings.HasPrefix(part, ".") {
				http.NotFound(w, r)
				return
			}
		}
		if isCatalogMedia(r.URL.Path) {
			http.NotFound(w, r)
			return
		}
		public.ServeHTTP(w, r)
	})
}
func isCatalogMedia(path string) bool {
	path = strings.ToLower(path)
	if strings.HasPrefix(path, "/o/") {
		return true
	}
	for _, c := range assets.Collections {
		if strings.HasPrefix(path, "/"+c.Prefix+"/") {
			return true
		}
	}
	return false
}
