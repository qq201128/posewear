package assets

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var SourceSites = map[string]string{"pose": "https://ai-pose-gallery.pages.dev/", "costume": "https://ai-costume-gallery.pages.dev/", "anime": "https://ai-costume-anime-gallery.pages.dev/", "portrait": "https://ai-portrait-gallery.pages.dev/"}

func InlineData(html string) (Item, error) {
	out := Item{}
	for _, name := range []string{"META", "D", "ANG", "POSES", "PMAP", "JA"} {
		re := regexp.MustCompile(`(?m)const\s+` + name + `\s*=\s*(.*?);\s*$`)
		if m := re.FindStringSubmatch(html); len(m) > 0 {
			v, e := Decode([]byte(m[1]))
			if e != nil {
				return nil, fmt.Errorf("%s: invalid upstream JSON: %w", name, e)
			}
			out[name] = v
		}
	}
	if _, ok := out["D"]; !ok {
		return nil, fmt.Errorf("upstream page changed: missing const D JSON")
	}
	return out, nil
}
func Fetch(ctx context.Context, root string, libraries []string, metaOnly bool) error {
	if len(libraries) == 0 {
		libraries = []string{"pose", "costume", "anime", "portrait"}
	}
	f := Fetcher{Workers: 4}
	for _, lib := range libraries {
		base, ok := SourceSites[lib]
		if !ok {
			return fmt.Errorf("unknown source %s", lib)
		}
		dir := filepath.Join(root, lib)
		if e := os.MkdirAll(dir, 0755); e != nil {
			return e
		}
		files := []string{}
		if lib == "portrait" {
			for _, name := range []string{"images.js", "ranking.js"} {
				target := filepath.Join(dir, name)
				if e := downloadMetadata(ctx, base+"data/"+name, target); e != nil {
					return e
				}
			}
			v, e := jsonAssignment(filepath.Join(dir, "images.js"), "[", "]")
			if e != nil {
				return e
			}
			rows, e := Rows(v)
			if e != nil {
				return e
			}
			for _, r := range rows {
				for _, k := range []string{"thumb", "full"} {
					if s := S(r, k); s != "" {
						files = append(files, s)
					}
				}
			}
		} else {
			p := filepath.Join(dir, "index.html")
			if e := downloadMetadata(ctx, base, p); e != nil {
				return e
			}
			b, e := os.ReadFile(p)
			if e != nil {
				return e
			}
			v, e := InlineData(string(b))
			if e != nil {
				return e
			}
			if e = WriteJSON(filepath.Join(dir, "data.json"), v); e != nil {
				return e
			}
			rows, e := Rows(v["D"])
			if e != nil {
				return e
			}
			for _, r := range rows {
				for _, k := range []string{"サムネ", "画像", "原寸"} {
					if s := S(r, k); s != "" {
						files = append(files, s)
					}
				}
			}
		}
		if metaOnly {
			continue
		}
		jobs := []Download{}
		for _, rel := range unique(files) {
			p, e := Inside(dir, rel)
			if e != nil {
				return e
			}
			jobs = append(jobs, Download{base + strings.TrimPrefix(rel, "/"), p})
		}
		if e := f.All(ctx, jobs); e != nil {
			return e
		}
	}
	return nil
}
func downloadMetadata(ctx context.Context, u, dst string) error {
	// Always refresh source metadata into a separate file; cached image downloads are immutable.
	p := dst + ".incoming"
	if e := os.Remove(p); e != nil && !os.IsNotExist(e) {
		return e
	}
	if e := (Fetcher{}).One(ctx, Download{u, p}); e != nil {
		return e
	}
	if e := os.Rename(p, dst); e != nil {
		return e
	}
	return nil
}
