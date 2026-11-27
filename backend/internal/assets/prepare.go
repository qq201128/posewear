package assets

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

type PrepareOptions struct{ Archive, Snapshots, Raw string }

func splitWords(s string) []string { return strings.Fields(s) }
func Prepare(o PrepareOptions) error {
	if o.Archive == "" || o.Snapshots == "" || o.Raw == "" {
		return errors.New("prepare requires --archive, --snapshots and --raw")
	}
	for _, p := range []string{o.Archive, o.Snapshots} {
		info, e := os.Stat(p)
		if e != nil {
			return e
		}
		if !info.IsDir() {
			return fmt.Errorf("source must be a directory: %s", p)
		}
	}
	if e := os.MkdirAll(o.Raw, 0755); e != nil {
		return e
	}
	if e := prepareExpression(o); e != nil {
		return e
	}
	if e := prepareChara(o); e != nil {
		return e
	}
	if e := prepareExtra(o, "costumes", "dynasty", ""); e != nil {
		return e
	}
	for _, x := range []struct{ Lib, Sub, Table string }{{"scenes", "scene", "SCENE_CAT"}, {"lights", "light", "LIGHT_CAT"}, {"props", "prop", "PROP_CAT"}, {"furniture", "furn", "FURN_CAT"}} {
		if e := prepareExtra(o, x.Lib, x.Sub, x.Table); e != nil {
			return e
		}
	}
	return nil
}
func prepDict(name string) Item { return Dict("scripts/prep-modules.py", name) }
func prepareExpression(o PrepareOptions) error {
	v, e := Read(filepath.Join(o.Snapshots, "expression/catalog.json"))
	if e != nil {
		return e
	}
	cat, ok := v.(map[string]any)
	if !ok {
		return errors.New("invalid expression catalog")
	}
	ids := []string{}
	for id := range cat {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	out := []Item{}
	for _, id := range ids {
		if !identifier.MatchString(id) {
			return fmt.Errorf("invalid expression ID %q", id)
		}
		r, ok := cat[id].(map[string]any)
		if !ok {
			return errors.New("invalid expression record")
		}
		emo, intensity := S(r, "category"), S(r, "intensity")
		ez, ok := prepDict("EMO_ZH")[emo]
		if !ok {
			return fmt.Errorf("unknown expression %s", emo)
		}
		iz, ok := prepDict("INT_ZH")[intensity]
		if !ok {
			return fmt.Errorf("unknown intensity")
		}
		name, ok := prepDict("NAME_ZH")[id]
		if !ok {
			return fmt.Errorf("missing expression translation %s", id)
		}
		en := r["desc"]
		if Text(en) == "" {
			en = prepDict("DESC_EN_FILL")[id]
		}
		if Text(en) == "" {
			return fmt.Errorf("missing expression description %s", id)
		}
		views := Item{"front": id + "_front.webp", "tq": id + "_three-quarter.webp"}
		for _, name := range views {
			for _, tier := range []string{"w300", "w900"} {
				if e := copyPrepared(o.Archive, "expression/"+Text(name), o.Raw, "expression/files/"+tier+"/"+Text(name)); e != nil {
					return e
				}
			}
		}
		out = append(out, Item{"id": id, "cat": ez, "ti": name, "zh": prepDict("DESC_ZH")[id], "en": en, "ja": r["name"], "line": ez, "lineEn": emo, "views": views, "extra": Item{"emo": ez, "emoEn": emo, "int": iz, "intEn": intensity, "code": r["code"]}})
	}
	return WriteJSON(filepath.Join(o.Raw, "expression/data.json"), out)
}
func prepareChara(o PrepareOptions) error {
	base := filepath.Join(o.Snapshots, "charadb-shisei/charadb")
	rows, e := dataRows(filepath.Join(base, "items_public.json"))
	if e != nil {
		return e
	}
	v, e := jsonAssignment(filepath.Join(base, "char-db-cn_data.js"), "{", "}")
	if e != nil {
		return e
	}
	chinese, e := Rows(v)
	if e != nil {
		return e
	}
	cn := map[string]Item{}
	for _, r := range chinese {
		cn[S(r, "id")] = r
	}
	kids := map[string][]Item{}
	for _, r := range rows {
		if S(r, "sub") == "style_color" {
			kids[S(r, "parent")] = append(kids[S(r, "parent")], r)
		}
	}
	out := []Item{}
	const host = "https://charadb-2fi.pages.dev"
	for _, r := range rows {
		if S(r, "set") != "hair" || S(r, "sub") != "style" {
			continue
		}
		id := S(r, "id")
		c, ok := cn[id]
		if !ok {
			return fmt.Errorf("missing CharaDB translation %s", id)
		}
		colors := kids[id]
		sort.Slice(colors, func(i, j int) bool { return S(colors[i], "id") < S(colors[j], "id") })
		views := append([]Item{r}, colors...)
		aa := []any{}
		for _, x := range views {
			color := S(x, "color")
			words := splitWords(color)
			if len(words) == 0 {
				return errors.New("empty hair color")
			}
			zh, ok := prepDict("COLOR_ZH")[words[0]]
			if !ok {
				return fmt.Errorf("unknown hair color %s", color)
			}
			aa = append(aa, Item{"zh": Text(zh) + "发", "en": color, "t": host + "/thumb/" + S(x, "id") + ".webp", "i": host + "/img/" + S(x, "id") + ".jpg", "o": ""})
		}
		out = append(out, Item{"id": id, "cat": "发型", "ti": c["zh"], "zh": c["zh"], "en": r["tags"], "kw": r["tags"], "ja": r["jp"], "line": "发型", "lineEn": "hairstyle", "no": id, "ext": 1, "angles": aa})
	}
	singles := []Item{}
	for _, r := range rows {
		if S(r, "set") == "hair" && S(r, "sub") != "style" && S(r, "sub") != "style_color" {
			singles = append(singles, r)
		}
	}
	order := map[string]int{"刘海": 0, "发色": 1, "发饰": 2, "瞳色": 3, "瞳型": 4}
	sort.SliceStable(singles, func(i, j int) bool {
		a, b := cn[S(singles[i], "id")], cn[S(singles[j], "id")]
		if order[S(a, "catZh")] != order[S(b, "catZh")] {
			return order[S(a, "catZh")] < order[S(b, "catZh")]
		}
		return S(singles[i], "id") < S(singles[j], "id")
	})
	for _, r := range singles {
		id := S(r, "id")
		c, ok := cn[id]
		if !ok {
			return fmt.Errorf("missing CharaDB translation %s", id)
		}
		out = append(out, Item{"id": id, "cat": c["catZh"], "ti": c["zh"], "zh": c["zh"], "en": r["tags"], "kw": r["tags"], "ja": r["jp"], "no": id, "ext": 1, "t": host + "/thumb/" + id + ".webp", "m": host + "/img/" + id + ".jpg", "i": host + "/img/" + id + ".jpg", "o": ""})
	}
	if e = WriteJSON(filepath.Join(o.Raw, "charadb/hair.json"), out); e != nil {
		return e
	}
	outfits, e := dataRows(filepath.Join(base, "costume-anime-zh_anhao.json"))
	if e != nil {
		return e
	}
	out = nil
	for _, r := range outfits {
		cen, ok := prepDict("CATEN")[S(r, "分类")]
		if !ok {
			return fmt.Errorf("unknown CharaDB category")
		}
		out = append(out, Item{"id": r["id"], "cat": r["分类"], "catEn": cen, "kw": r["关键词"], "name": r["服装名称"], "tagsZh": r["标签"], "t": r["缩略图"], "m": r["预览图"], "i": r["原图"], "sens": r["敏感"]})
	}
	for _, name := range []string{"items_public.json", "char-db-cn_data.js", "costume-anime-zh_anhao.json", "LICENSE.txt"} {
		if e = Copy(filepath.Join(base, name), filepath.Join(o.Raw, "charadb/source", name)); e != nil {
			return e
		}
	}
	return WriteJSON(filepath.Join(o.Raw, "charadb/outfits.json"), out)
}
func prepareExtra(o PrepareOptions, lib, sub, table string) error {
	path := filepath.Join(o.Archive, "shisei-extra/meta", lib+".json")
	if sub == "dynasty" {
		path = filepath.Join(o.Snapshots, "charadb-shisei/shisei/costumes.json")
	}
	v, e := Read(path)
	if e != nil {
		return e
	}
	doc, ok := v.(map[string]any)
	if !ok {
		return errors.New("invalid source archive")
	}
	rows, e := Rows(doc)
	if e != nil {
		return e
	}
	retired := map[string]bool{}
	if a, ok := doc["retired"].([]any); ok {
		for _, id := range a {
			retired[Text(id)] = true
		}
	}
	out := []Item{}
	for _, r := range rows {
		if retired[S(r, "id")] || (sub == "dynasty" && S(r, "cat") != "HC") {
			continue
		}
		views, ok := r["views"].(map[string]any)
		if !ok || len(views) == 0 {
			return fmt.Errorf("zero-view source record %s", S(r, "id"))
		}
		for _, file := range views {
			for _, tier := range []string{"w300", "w900"} {
				src := "shisei-extra/" + lib + "/" + tier + "/" + Text(file)
				if sub == "dynasty" {
					src = "shisei/" + tier + "/" + Text(file)
				}
				if _, e = Inside(o.Archive, Text(file)); e != nil {
					return e
				}
				if e = copyPrepared(o.Archive, src, o.Raw, sub+"/files/"+tier+"/"+Text(file)); e != nil {
					return e
				}
			}
		}
		cat, line, lineEN := "历代服饰", r["era_zh"], prepDict("ERA_EN")[S(r, "era")]
		extra := Item{"era": r["era_zh"], "eraEn": r["era_en"], "gender": r["gender"]}
		if sub != "dynasty" {
			cz, _, e := Pair("scripts/prep-modules.py", table, S(r, "cat"))
			if e != nil {
				return e
			}
			cat = cz
			line, lineEN = r["group_zh"], r["group_en"]
			extra = Item{}
			for _, k := range []string{"setting", "light"} {
				if x := r[k]; x != nil {
					extra[k] = x
				}
			}
			if d, ok := r["dims"].(map[string]any); ok {
				value := S(d, "w") + "×" + S(d, "d") + "×" + S(d, "h") + "cm"
				if d["seat"] != nil {
					value += "，座高 " + S(d, "seat") + "cm"
				}
				extra["dims"] = value
			}
		}
		out = append(out, Item{"id": r["id"], "cat": cat, "ti": r["name_zh"], "zh": r["name_zh"], "en": r["desc_en"], "ja": r["name_ja"], "line": line, "lineEn": lineEN, "views": views, "extra": extra})
	}
	return WriteJSON(filepath.Join(o.Raw, sub, "data.json"), out)
}

func copyPrepared(sourceRoot, source, destinationRoot, destination string) error {
	src, e := Inside(sourceRoot, source)
	if e != nil {
		return e
	}
	dst, e := Inside(destinationRoot, destination)
	if e != nil {
		return e
	}
	return Copy(src, dst)
}
