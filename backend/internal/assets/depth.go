package assets

import (
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

func Translations(path string) (map[string][]string, error) {
	b, e := os.ReadFile(path)
	if e != nil {
		return nil, e
	}
	out := map[string][]string{}
	for _, line := range strings.Split(strings.TrimSpace(string(b)), "\n") {
		p := strings.Split(strings.TrimSpace(line), "|")
		if len(p) < 3 {
			return nil, fmt.Errorf("invalid translation line: %s", line)
		}
		out[p[0]] = p[1:]
	}
	return out, nil
}

var identifier = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$`)
var digits = regexp.MustCompile(`\d+`)

func Depth(root, trPath string) (Item, []Download, error) {
	tr, e := Translations(trPath)
	if e != nil {
		return nil, nil, e
	}
	dirs, e := os.ReadDir(root)
	if e != nil {
		return nil, nil, e
	}
	var items []Item
	var copies []Download
	var packs []any
	seen := map[string]bool{}
	for _, entry := range dirs {
		if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		base := filepath.Join(root, entry.Name())
		v, e := Read(filepath.Join(base, "manifest.json"))
		if e != nil {
			return nil, nil, e
		}
		m, ok := v.(map[string]any)
		if !ok {
			return nil, nil, fmt.Errorf("invalid manifest: %s", base)
		}
		pid := S(m, "id")
		if pid == "" {
			pid = entry.Name()
		}
		if !identifier.MatchString(pid) {
			return nil, nil, fmt.Errorf("invalid pack ID: %s", pid)
		}
		source := S(m, "source")
		if source == "" {
			source = "hotlink"
		}
		if source != "local" && source != "hotlink" {
			return nil, nil, fmt.Errorf("unknown depth source %s", source)
		}
		if S(m, "site") == "" {
			return nil, nil, fmt.Errorf("pack %s missing attribution site", pid)
		}
		ref := S(m, "referrerPolicy")
		if !map[string]bool{"": true, "no-referrer": true, "origin": true, "strict-origin": true, "strict-origin-when-cross-origin": true}[ref] {
			return nil, nil, fmt.Errorf("invalid referrer policy")
		}
		origin := S(m, "base")
		if origin == "" {
			origin = S(m, "site")
		}
		u, e := url.Parse(origin)
		if e != nil || u.Scheme != "https" || u.Host == "" {
			return nil, nil, fmt.Errorf("invalid depth origin %s", origin)
		}
		origin = u.Scheme + "://" + u.Host
		if source == "hotlink" {
			e = filepath.WalkDir(base, func(path string, d os.DirEntry, err error) error {
				if err != nil {
					return err
				}
				if !d.IsDir() && map[string]bool{".png": true, ".jpg": true, ".jpeg": true, ".webp": true, ".avif": true, ".gif": true}[strings.ToLower(filepath.Ext(path))] {
					return fmt.Errorf("hotlink pack contains image: %s", path)
				}
				return nil
			})
			if e != nil {
				return nil, nil, e
			}
		}
		rel := S(m, "items")
		if rel == "" {
			rel = "items.json"
		}
		ip, e := Inside(base, rel)
		if e != nil {
			return nil, nil, e
		}
		doc, e := Read(ip)
		if e != nil {
			return nil, nil, e
		}
		rows, e := Rows(doc)
		if e != nil || len(rows) == 0 {
			return nil, nil, fmt.Errorf("empty depth pack %s", pid)
		}
		fields := Item{}
		for k, v := range Dict("depthpack.py", "FIELDS") {
			fields[k] = v
		}
		if f, ok := m["fields"].(map[string]any); ok {
			for k, v := range f {
				fields[k] = v
			}
		}
		gated := map[string]bool{}
		if a, ok := m["gatedLines"].([]any); ok {
			for _, x := range a {
				gated[Text(x)] = true
			}
		}
		groups := map[string]Item{}
		order := []string{}
		for _, r := range rows {
			f := func(k string) string { return S(r, Text(fields[k])) }
			id := f("id")
			sep := strings.LastIndex(id, "_")
			if sep < 0 {
				return nil, nil, fmt.Errorf("invalid view ID %s", id)
			}
			gid := id[:sep]
			if !identifier.MatchString(gid) {
				return nil, nil, fmt.Errorf("invalid depth ID")
			}
			name, line, cat, ang := f("name"), f("line"), f("cat"), f("angle")
			translation, ok := tr[name]
			if !ok {
				return nil, nil, fmt.Errorf("missing depth translation %s", name)
			}
			lz, le, e := Pair("depthpack.py", "LINE", line)
			if e != nil {
				return nil, nil, e
			}
			az, ae, e := Pair("depthpack.py", "ANG", ang)
			if e != nil {
				return nil, nil, e
			}
			cz, ok := Dict("depthpack.py", "CAT")[cat]
			if !ok {
				return nil, nil, fmt.Errorf("unknown depth category %s", cat)
			}
			thumb, full := f("thumb"), f("full")
			for _, p := range []string{thumb, full} {
				if _, e := Inside(base, p); e != nil {
					return nil, nil, e
				}
			}
			turl, iurl := origin+"/"+thumb, origin+"/"+full
			if source == "local" {
				for _, p := range []string{thumb, full} {
					src, e := Inside(base, p)
					if e != nil {
						return nil, nil, e
					}
					if _, e = os.Stat(src); e != nil {
						return nil, nil, e
					}
					copies = append(copies, Download{src, "d/" + pid + "/" + p})
				}
				turl = "/d/" + pid + "/" + thumb
				iurl = "/d/" + pid + "/" + full
			}
			g := groups[gid]
			if g == nil {
				g = Item{"id": gid, "no": f("no"), "line": lz, "lineEn": le, "lineJa": line, "cat": cz, "catJa": cat, "ja": name, "zh": translation[0], "en": translation[1], "pack": pid, "site": m["site"], "credit": m["credit"], "unofficial": m["unofficial"], "angles": []any{}}
				if source == "hotlink" {
					g["ext"] = 1
					if ref == "" {
						ref = "no-referrer"
					}
					g["ref"] = ref
				}
				if gated[line] || Adult(g) {
					g["a"] = 1
				}
				groups[gid] = g
				order = append(order, gid)
			} else if S(g, "ja") != name || S(g, "lineJa") != line || S(g, "catJa") != cat || S(g, "no") != f("no") {
				return nil, nil, fmt.Errorf("inconsistent depth views %s", gid)
			}
			angles := g["angles"].([]any)
			for _, a := range angles {
				if S(a.(map[string]any), "ja") == ang {
					return nil, nil, fmt.Errorf("duplicate depth angle %s", gid)
				}
			}
			g["angles"] = append(angles, Item{"zh": az, "en": ae, "ja": ang, "t": turl, "i": iurl})
		}
		angleOrder := map[string]int{"正面": 0, "斜め": 1, "横": 2, "上から": 3, "下から": 4}
		sort.SliceStable(order, func(i, j int) bool {
			a, b := groups[order[i]], groups[order[j]]
			if S(a, "a") != S(b, "a") {
				return S(a, "a") < S(b, "a")
			}
			na, _ := strconv.Atoi(digits.FindString(S(a, "no")))
			nb, _ := strconv.Atoi(digits.FindString(S(b, "no")))
			if S(a, "lineJa") != S(b, "lineJa") {
				return S(a, "lineJa") < S(b, "lineJa")
			}
			return na < nb
		})
		for _, id := range order {
			if seen[id] {
				return nil, nil, fmt.Errorf("duplicate depth ID %s", id)
			}
			seen[id] = true
			g := groups[id]
			aa := g["angles"].([]any)
			sort.SliceStable(aa, func(i, j int) bool {
				return angleOrder[S(aa[i].(map[string]any), "ja")] < angleOrder[S(aa[j].(map[string]any), "ja")]
			})
			items = append(items, g)
		}
		pub := Item{}
		for _, k := range []string{"id", "site", "siteName", "author", "authorUrl", "credit", "unofficial", "note", "referrerPolicy", "source"} {
			pub[k] = m[k]
		}
		packs = append(packs, pub)
	}
	if len(packs) == 0 {
		return nil, nil, fmt.Errorf("no depth packs")
	}
	pack := Item{}
	for k, v := range packs[0].(map[string]any) {
		pack[k] = v
	}
	pack["packs"] = packs
	return Item{"pack": pack, "items": items}, copies, nil
}
