package pipeline

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/xml"
	"fmt"
	"html/template"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
)

const seoTemplate = `<!doctype html><html lang="{{.Lang}}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{{.Title}} · 衣姿</title><meta name="description" content="{{.Description}}"><link rel="canonical" href="{{.Canonical}}"><link rel="alternate" hreflang="zh" href="{{.ZH}}"><link rel="alternate" hreflang="en" href="{{.EN}}"><link rel="stylesheet" href="{{.CSS}}"></head><body><header><a href="/">衣姿 PoseWear</a><nav><a href="/pose/">姿势</a> · <a href="/costume/">服装</a> · <a href="/anime/">动画服装</a> · <a href="/portrait/">人像</a></nav></header><main><h1>{{.Title}}</h1><p>{{.Description}}</p>{{if .Image}}<img style="max-width:100%;height:auto" src="{{.Image}}" alt="{{.Title}}" referrerpolicy="no-referrer">{{end}}<a href="{{.AppURL}}">{{.Action}}</a><section>{{range .Cards}}<a href="{{.URL}}"><img loading="lazy" style="width:150px;max-width:100%" src="{{.Image}}" alt="{{.Title}}" referrerpolicy="no-referrer">{{.Title}}</a>{{end}}</section>{{if .Credit}}<footer>{{.Credit}} · <a href="{{.Source}}" rel="noopener">素材来源</a></footer>{{end}}</main></body></html>`

type seoCard struct{ Title, Image, URL string }
type seoPage struct {
	Lang, Title, Description, Canonical, ZH, EN, CSS, Image, AppURL, Action, Credit, Source string
	Cards                                                                                   []seoCard
}

func imagePath(it assets.Item) string {
	image := it
	if aa := assets.Items(it["angles"]); len(aa) > 0 {
		image = aa[0]
	}
	for _, k := range []string{"m", "i", "o", "t"} {
		if s := assets.S(image, k); s != "" {
			return s
		}
	}
	return ""
}
func publicImage(path string, m Manifest) string {
	if strings.HasPrefix(path, "https://") {
		return path
	}
	return m.Site + "/" + strings.TrimLeft(path, "/")
}
func BuildSEO(out string, m Manifest, catalogs map[string]any) error {
	t, e := template.New("seo").Parse(seoTemplate)
	if e != nil {
		return e
	}
	urls := []string{}
	css := ""
	entries, e := filepath.Glob(filepath.Join(out, "assets", "style.*.css"))
	if e != nil {
		return e
	}
	if len(entries) == 1 {
		css = "/assets/" + filepath.Base(entries[0])
	}
	render := func(route string, p seoPage) error {
		p.Canonical = m.Site + route
		p.ZH = m.Site + strings.TrimPrefix(route, "/en")
		p.EN = m.Site + "/en" + strings.TrimPrefix(route, "/en")
		p.CSS = css
		dst, e := assets.Inside(out, strings.TrimPrefix(route, "/")+"index.html")
		if e != nil {
			return e
		}
		if e = os.MkdirAll(filepath.Dir(dst), 0755); e != nil {
			return e
		}
		f, e := os.Create(dst)
		if e != nil {
			return e
		}
		e = t.Execute(f, p)
		ce := f.Close()
		if e != nil {
			return e
		}
		if ce != nil {
			return ce
		}
		urls = append(urls, p.Canonical)
		return nil
	}
	tags := map[string][]seoCard{}
	for _, c := range assets.Collections {
		if c.ID != "pose" && c.ID != "costume" && c.ID != "anime" && c.ID != "portrait" {
			continue
		}
		rows, e := assets.Rows(catalogs[c.File])
		if e != nil {
			return e
		}
		for _, lang := range []string{"zh", "en"} {
			prefix := ""
			if lang == "en" {
				prefix = "/en"
			}
			index := seoPage{Lang: lang, Title: c.Label, Description: c.Label + "参考素材库", AppURL: "/?t=" + c.ID, Action: "打开素材库"}
			categories := map[string][]seoCard{}
			for _, it := range rows {
				if Adult(it) {
					continue
				}
				id := assets.S(it, "id")
				title := assets.S(it, "ti")
				if title == "" {
					title = assets.S(it, "zh")
				}
				desc := assets.S(it, "zh")
				if lang == "en" {
					title = assets.S(it, "en")
					desc = title
				}
				image := publicImage(imagePath(it), m)
				route := prefix + "/" + c.ID + "/" + url.PathEscape(id) + "/"
				card := seoCard{title, image, route}
				index.Cards = append(index.Cards, card)
				cat := assets.S(it, "cat")
				if cat == "" {
					cat = assets.S(it, "sec")
				}
				if cat != "" {
					categories[cat] = append(categories[cat], card)
				}
				if c.ID == "costume" {
					for _, tag := range strings.Fields(assets.S(it, "kw")) {
						if _, ok := assets.Dict("costume_text.py", "N")[tag]; ok {
							tags[prefix+"/tag/"+url.PathEscape(tag)+"/"] = append(tags[prefix+"/tag/"+url.PathEscape(tag)+"/"], card)
						}
					}
				}
				if c.ID == "anime" && assets.S(it, "ext") == "1" {
					continue
				}
				source, credit := "", ""
				if s, ok := assets.Dict("seo.py", "SOURCES")[c.ID].([]any); ok && len(s) >= 3 {
					source, credit = assets.Text(s[1]), assets.Text(s[2])
				}
				if e = render(route, seoPage{Lang: lang, Title: title, Description: desc, Image: image, AppURL: "/?t=" + c.ID + "&q=" + url.QueryEscape(id), Action: "使用此参考图", Credit: credit, Source: source}); e != nil {
					return e
				}
			}
			if e = render(prefix+"/"+c.ID+"/", index); e != nil {
				return e
			}
			for cat, cards := range categories {
				slug := categorySlug(c.ID, cat)
				if slug == "" {
					continue
				}
				if e = render(prefix+"/"+c.ID+"/"+slug+"/", seoPage{Lang: lang, Title: cat, Description: cat + "参考素材", Cards: cards, AppURL: "/?t=" + c.ID + "&q=" + url.QueryEscape(cat), Action: "打开素材库"}); e != nil {
					return e
				}
			}
		}
	}
	for route, cards := range tags {
		if len(cards) < 4 {
			continue
		}
		lang := "zh"
		if strings.HasPrefix(route, "/en/") {
			lang = "en"
		}
		label := strings.TrimSuffix(filepath.Base(strings.TrimSuffix(route, "/")), "/")
		if e = render(route, seoPage{Lang: lang, Title: label, Description: label + "参考素材", Cards: cards, AppURL: "/?q=" + url.QueryEscape(label), Action: "打开衣姿"}); e != nil {
			return e
		}
	}
	if e = render("/en/", seoPage{Lang: "en", Title: "PoseWear — Visual reference library", Description: "Poses, outfits, portraits and image creation workspace.", AppURL: "/?lang=en", Action: "Open workspace"}); e != nil {
		return e
	}
	urls = append(urls, m.Site+"/")
	sort.Strings(urls)
	esc := func(s string) string { var b strings.Builder; _ = xml.EscapeText(&b, []byte(s)); return b.String() }
	sitemap := strings.Builder{}
	sitemap.WriteString(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`)
	for _, u := range urls {
		sitemap.WriteString("<url><loc>" + esc(u) + "</loc></url>")
	}
	sitemap.WriteString("</urlset>")
	for _, name := range []string{"sitemap.xml", "sitemap-pages.xml"} {
		if e = assets.Write(filepath.Join(out, name), []byte(sitemap.String())); e != nil {
			return e
		}
	}
	index := `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>` + esc(m.Site+"/sitemap.xml") + `</loc></sitemap></sitemapindex>`
	if e = assets.Write(filepath.Join(out, "sitemap_index.xml"), []byte(index)); e != nil {
		return e
	}
	if e = assets.Write(filepath.Join(out, "robots.txt"), []byte("User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\nSitemap: "+m.Site+"/sitemap_index.xml\n")); e != nil {
		return e
	}
	if e = assets.Write(filepath.Join(out, "urls.txt"), []byte(strings.Join(urls, "\n")+"\n")); e != nil {
		return e
	}
	keyPath := filepath.Join(filepath.Dir(out), "indexnow.key")
	key, e := os.ReadFile(keyPath)
	if os.IsNotExist(e) {
		var b [16]byte
		if _, e = rand.Read(b[:]); e != nil {
			return e
		}
		key = []byte(hex.EncodeToString(b[:]))
		e = assets.Write(keyPath, key)
	}
	if e != nil {
		return e
	}
	if e = assets.Write(filepath.Join(out, strings.TrimSpace(string(key))+".txt"), key); e != nil {
		return e
	}
	return assets.Write(filepath.Join(out, "404.html"), []byte(`<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="robots" content="noindex"><title>页面不存在</title><a href="/">返回衣姿</a></html>`))
}
func categorySlug(kind, cat string) string {
	table := map[string]string{"pose": "POSE_CATEGORIES", "costume": "COSTUME_CATEGORIES", "anime": "COSTUME_CATEGORIES", "portrait": "PORTRAIT_SECTIONS"}[kind]
	if a, ok := assets.Dict("seo.py", table)[cat].([]any); ok && len(a) > 0 {
		return assets.Text(a[0])
	}
	return ""
}
func (m Manifest) String() string {
	return fmt.Sprintf("published %s (%d catalogs)", m.Version, len(m.Files))
}
