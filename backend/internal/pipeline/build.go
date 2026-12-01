package pipeline

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
)

type Options struct {
	Root, Output, Site, AssetHost, RawDir, SnapshotDir, ReleaseID string
	AllowPartial                                                  bool
}
type File struct {
	URL    string `json:"url"`
	SHA256 string `json:"sha256"`
	Count  int    `json:"count"`
}
type Manifest struct {
	Version   string          `json:"version"`
	Site      string          `json:"site"`
	AssetHost string          `json:"assetHost"`
	Files     map[string]File `json:"files"`
}

func Build(ctx context.Context, o Options) (Manifest, error) {
	m := Manifest{Site: strings.TrimRight(o.Site, "/"), AssetHost: strings.TrimRight(o.AssetHost, "/"), Files: map[string]File{}}
	if e := ctx.Err(); e != nil {
		return m, e
	}
	u, e := url.Parse(m.Site)
	if e != nil || u.Host == "" || (u.Scheme != "https" && u.Scheme != "http") {
		return m, errors.New("set POSEWEAR_SITE to the actual HTTP(S) origin")
	}
	if o.Root == "" {
		o.Root = ".."
	}
	if o.Output == "" {
		return m, errors.New("build output is required")
	}
	root, e := filepath.Abs(o.Root)
	if e != nil {
		return m, e
	}
	output, e := filepath.Abs(o.Output)
	if e != nil {
		return m, e
	}
	for _, protected := range []string{root, filepath.Join(root, "src"), filepath.Join(root, "backend"), filepath.Join(root, "admin")} {
		rel, relErr := filepath.Rel(protected, output)
		if relErr == nil && (rel == "." || (protected != root && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)))) {
			return m, errors.New("build output overlaps source")
		}
	}
	if e = os.MkdirAll(filepath.Join(output, "assets"), 0755); e != nil {
		return m, e
	}
	var catalogs map[string]any
	if o.SnapshotDir != "" {
		catalogs, e = LoadSnapshot(o.SnapshotDir, o.AllowPartial)
	} else if o.RawDir != "" {
		catalogs, e = assets.BuildRaw(ctx, assets.RawOptions{Root: root, Raw: o.RawDir, Output: output, AssetOutput: filepath.Join(filepath.Dir(output), "dist-assets"), AllowPartial: o.AllowPartial})
	} else {
		e = errors.New("choose --snapshot or --raw explicitly")
	}
	if e != nil {
		return m, e
	}
	if o.AllowPartial {
		if e = assets.Write(filepath.Join(output, ".posewear-partial"), []byte("partial development build")); e != nil {
			return m, e
		}
	}
	if e = writePrivateCatalogs(output, catalogs, m.AssetHost); e != nil {
		return m, e
	}
	mappings := map[string]string{}
	versionParts := []string{}
	put := func(name string, b []byte) (string, error) {
		digest := assets.Digest(b)
		ext := filepath.Ext(name)
		rel := "assets/" + strings.TrimSuffix(name, ext) + "." + digest[:10] + ext
		if e := assets.Write(filepath.Join(output, rel), b); e != nil {
			return "", e
		}
		mappings[name] = "/" + rel
		versionParts = append(versionParts, name+digest)
		return "/" + rel, nil
	}
	for _, c := range assets.Collections {
		v := catalogs[c.File]
		if v == nil {
			return m, fmt.Errorf("missing catalog %s", c.File)
		}
		public, e := CatalogSubset(v, false)
		if e != nil {
			return m, e
		}
		b, e := assets.Marshal(public)
		if e != nil {
			return m, e
		}
		items, e := assets.Rows(public)
		if e != nil {
			return m, e
		}
		if len(items) == 0 && !o.AllowPartial {
			return m, fmt.Errorf("empty catalog %s", c.File)
		}
		rel, e := put(c.File+".json", b)
		if e != nil {
			return m, e
		}
		m.Files[c.File] = File{rel, assets.Digest(b), len(items)}
	}
	clientNames := []string{}
	if names, ok := assets.Tables["post.py"]["CLIENT_FILES"].([]any); ok {
		for _, x := range names {
			clientNames = append(clientNames, assets.Text(x))
		}
	} else {
		return m, errors.New("client registry missing")
	}
	for _, name := range clientNames {
		if name == "app.js" {
			continue
		}
		b, e := os.ReadFile(filepath.Join(root, "src", name))
		if e != nil {
			return m, e
		}
		if _, e = put(name, b); e != nil {
			return m, e
		}
	}
	app, e := os.ReadFile(filepath.Join(root, "src/app.js"))
	if e != nil {
		return m, e
	}
	appText := strings.ReplaceAll(string(app), "const AH='';", "const AH="+quoted(m.AssetHost+"/")+";")
	for _, c := range assets.Collections {
		appText = strings.ReplaceAll(appText, "'"+c.File+".json'", quoted(m.Files[c.File].URL))
	}
	if _, e = put("app.js", []byte(appText)); e != nil {
		return m, e
	}
	idx, e := os.ReadFile(filepath.Join(root, "src/index.html"))
	if e != nil {
		return m, e
	}
	home := strings.ReplaceAll(string(idx), "https://posewear.pages.dev", m.Site)
	for name, rel := range mappings {
		home = strings.ReplaceAll(home, `"`+name+`"`, `"`+rel+`"`)
	}
	stats := map[string]string{"poses": "pose", "depths": "depth", "costumes": "cos", "anime": "ani", "portraits": "por", "expressions": "exp", "hair": "hair", "dynasties": "dyn", "scenes": "scene", "lights": "light", "props": "prop", "furniture": "furn"}
	for file, key := range stats {
		items, _ := assets.Rows(catalogs[file])
		safe := 0
		for _, it := range items {
			if !Adult(it) {
				safe++
			}
		}
		re := regexp.MustCompile(`<b data-stat="` + key + `"[^>]*>[^<]*</b>`)
		home = re.ReplaceAllString(home, fmt.Sprintf(`<b data-stat="%s" data-n="%d" data-na="%d">%d</b>`, key, safe, len(items), safe))
	}
	links := "<details class=\"footer-index\"><summary>分类索引</summary>"
	for _, c := range assets.Collections {
		if c.ID == "pose" || c.ID == "costume" || c.ID == "anime" || c.ID == "portrait" {
			links += "<a href=\"/" + c.ID + "/\">" + html.EscapeString(c.Label) + "</a> "
		}
	}
	links += "</details>"
	home = regexp.MustCompile(`(?s)<footer class="foot">.*?</footer>`).ReplaceAllStringFunc(home, func(footer string) string {
		at := strings.LastIndex(footer, "</footer>")
		return footer[:at] + links + footer[at:]
	})
	poseRows, _ := assets.Rows(catalogs["poses"])
	ssr := ""
	shown := 0
	for _, it := range poseRows {
		if Adult(it) {
			continue
		}
		title := assets.S(it, "zh")
		image := imagePath(it)
		if !strings.Contains(image, "://") {
			image = m.Site + "/" + strings.TrimPrefix(image, "/")
		}
		ssr += "<a class=\"card ssr\" href=\"/pose/" + html.EscapeString(assets.S(it, "id")) + "/\"><img loading=\"lazy\" src=\"" + html.EscapeString(image) + "\" alt=\"" + html.EscapeString(title) + "\"><span>" + html.EscapeString(title) + "</span></a>"
		shown++
		if shown == 24 {
			break
		}
	}
	home = strings.Replace(home, `<main id="grid" class="grid" aria-live="polite">`, `<main id="grid" class="grid" aria-live="polite">`+ssr, 1)
	if e = assets.Write(filepath.Join(output, "index.html"), []byte(home)); e != nil {
		return m, e
	}
	entries, e := os.ReadDir(filepath.Join(root, "src"))
	if e != nil {
		return m, e
	}
	for _, f := range entries {
		if f.IsDir() || f.Name() == "index.html" || f.Name() == "sw.js" || mappings[f.Name()] != "" {
			continue
		}
		if e = assets.Copy(filepath.Join(root, "src", f.Name()), filepath.Join(output, f.Name())); e != nil {
			return m, e
		}
	}
	sort.Strings(versionParts)
	m.Version = assets.Digest([]byte(strings.Join(versionParts, "\n") + m.Site))[:20]
	if o.ReleaseID != "" {
		if !validID(o.ReleaseID) {
			return m, errors.New("invalid release identifier")
		}
		m.Version += "-" + o.ReleaseID
	}
	precache := []string{"/", "/favicon.svg"}
	for _, name := range clientNames {
		precache = append(precache, mappings[name])
	}
	precache = append(precache, m.Files["poses"].URL, m.Files["depths"].URL)
	sw, e := os.ReadFile(filepath.Join(root, "src/sw.js"))
	if e != nil {
		return m, e
	}
	cacheJSON, _ := json.Marshal(precache)
	swText := regexp.MustCompile(`const VERSION = .*?;`).ReplaceAllString(string(sw), "const VERSION = 'posewear-"+m.Version+"';")
	swText = regexp.MustCompile(`const PRECACHE = .*?;`).ReplaceAllString(swText, "const PRECACHE = "+string(cacheJSON)+";")
	if e = assets.Write(filepath.Join(output, "sw.js"), []byte(swText)); e != nil {
		return m, e
	}
	if e = assets.WriteJSON(filepath.Join(output, "catalog-manifest.json"), m); e != nil {
		return m, e
	}
	if e = BuildSEO(output, m, catalogs); e != nil {
		return m, e
	}
	if e = writeHeaders(output, home, catalogs, m.AssetHost); e != nil {
		return m, e
	}
	if !o.AllowPartial {
		e = Check(output)
	}
	return m, e
}
func LoadSnapshot(dir string, partial bool) (map[string]any, error) {
	out := map[string]any{}
	for _, c := range assets.Collections {
		v, e := assets.Read(filepath.Join(dir, c.File+".json"))
		if e != nil {
			if os.IsNotExist(e) && partial {
				out[c.File] = []any{}
				continue
			}
			return nil, e
		}
		if _, e = assets.Rows(v); e != nil {
			return nil, fmt.Errorf("%s: %w", c.File, e)
		}
		out[c.File] = v
	}
	return out, nil
}
func quoted(s string) string    { b, _ := json.Marshal(s); return string(b) }
func Adult(it assets.Item) bool { return assets.Adult(it) }
func Origins(v any, out map[string]bool) {
	switch x := v.(type) {
	case map[string]any:
		for k, value := range x {
			if k == "t" || k == "m" || k == "i" || k == "o" {
				if s, ok := value.(string); ok && strings.HasPrefix(s, "https://") {
					if u, e := url.Parse(s); e == nil && u.Host != "" {
						out[u.Scheme+"://"+u.Host] = true
					}
				}
			}
			Origins(value, out)
		}
	case []any:
		for _, value := range x {
			Origins(value, out)
		}
	case []assets.Item:
		for _, value := range x {
			Origins(value, out)
		}
	}
}
func writeHeaders(output, home string, catalogs map[string]any, assetHost string) error {
	origins := map[string]bool{}
	for _, v := range catalogs {
		Origins(v, origins)
	}
	if assetHost != "" {
		origins[assetHost] = true
	}
	a := []string{}
	for o := range origins {
		a = append(a, o)
	}
	sort.Strings(a)
	hashes := []string{}
	re := regexp.MustCompile(`(?s)<script(?:\s[^>]*)?>(.*?)</script>`)
	for _, match := range re.FindAllStringSubmatch(home, -1) {
		if strings.TrimSpace(match[1]) == "" {
			continue
		}
		raw := assets.Digest([]byte(match[1]))
		var bytes []byte
		for j := 0; j < len(raw); j += 2 {
			var n byte
			fmt.Sscanf(raw[j:j+2], "%02x", &n)
			bytes = append(bytes, n)
		}
		hashes = append(hashes, "'sha256-"+base64.StdEncoding.EncodeToString(bytes)+"'")
	}
	csp := "default-src 'self'; script-src 'self' " + strings.Join(hashes, " ") + "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: " + strings.Join(a, " ") + "; font-src 'self' data:; connect-src 'self' data: blob: https: http://localhost:* http://127.0.0.1:*; worker-src 'self'; manifest-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
	return assets.Write(filepath.Join(output, "nginx-headers.conf"), []byte("add_header Content-Security-Policy "+quoted(csp)+" always;\nadd_header X-Content-Type-Options nosniff always;\nadd_header Referrer-Policy strict-origin-when-cross-origin always;\n"))
}
