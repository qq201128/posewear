package assets

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

type RawOptions struct {
	Root, Raw, Output, AssetOutput string
	AllowPartial                   bool
}

func dataRows(path string) ([]Item, error) {
	v, e := Read(path)
	if e != nil {
		return nil, e
	}
	if m, ok := v.(map[string]any); ok {
		if d, ok := m["D"]; ok {
			v = d
		}
	}
	return Rows(v)
}
func jsonAssignment(path, open, close string) (any, error) {
	b, e := os.ReadFile(path)
	if e != nil {
		return nil, e
	}
	s := string(b)
	a, z := strings.Index(s, open), strings.LastIndex(s, close)
	if a < 0 || z < a {
		return nil, fmt.Errorf("JSON assignment missing: %s", path)
	}
	return Decode([]byte(s[a : z+1]))
}
func relative(root, path string) (string, error) {
	p, e := filepath.Rel(root, path)
	if e != nil {
		return "", e
	}
	return filepath.ToSlash(p), nil
}
func rawVariant(o RawOptions, folder, path, rel string, w, h, q, method int) (string, error) {
	src, e := Inside(filepath.Join(o.Raw, folder), path)
	if e != nil {
		return "", e
	}
	root := o.Output
	if strings.Contains(rel, "/t/") || strings.HasPrefix(rel, "o/") {
		root = o.AssetOutput
	}
	dst, e := Inside(root, rel)
	if e != nil {
		return "", e
	}
	out, e := Convert(MediaOptions{src, dst, w, h, q, method})
	if e != nil {
		return "", e
	}
	return relative(root, out)
}
func rawCopy(o RawOptions, folder, path, rel string) (string, error) {
	src, e := Inside(filepath.Join(o.Raw, folder), path)
	if e != nil {
		return "", e
	}
	root := o.Output
	if strings.Contains(rel, "/t/") || strings.HasPrefix(rel, "o/") {
		root = o.AssetOutput
	}
	dst, e := Inside(root, rel)
	if e != nil {
		return "", e
	}
	return rel, Copy(src, dst)
}
func BuildRaw(ctx context.Context, o RawOptions) (map[string]any, error) {
	for _, root := range []string{o.Output, o.AssetOutput} {
		if e := os.MkdirAll(root, 0755); e != nil {
			return nil, e
		}
	}
	catalogs := map[string]any{}
	tr, e := Translations(filepath.Join(o.Root, "tr_pose.txt"))
	if e != nil {
		return nil, e
	}
	poses, e := dataRows(filepath.Join(o.Raw, "pose/data.json"))
	if e != nil {
		return nil, e
	}
	groups := map[string]Item{}
	var order []string
	for _, r := range poses {
		if e = ctx.Err(); e != nil {
			return nil, e
		}
		id := S(r, "id")
		sep := strings.LastIndex(id, "_")
		if sep < 0 {
			return nil, fmt.Errorf("invalid pose ID: %s", id)
		}
		gid := id[:sep]
		z, en, err := Pair("build.py", "LINE", S(r, "系統"))
		if err != nil {
			return nil, err
		}
		az, ae, err := Pair("build.py", "ANG", S(r, "アングル"))
		if err != nil {
			return nil, err
		}
		t, ok := tr[S(r, "ポーズ名")]
		if !ok {
			return nil, fmt.Errorf("missing pose translation")
		}
		cat, ok := Dict("build.py", "CAT")[S(r, "分類")]
		if !ok {
			return nil, fmt.Errorf("unknown pose category")
		}
		g := groups[gid]
		if g == nil {
			g = Item{"id": gid, "no": r["ポーズ番号"], "line": z, "lineEn": en, "cat": cat, "ja": r["ポーズ名"], "zh": t[0], "en": t[1], "angles": []any{}}
			groups[gid] = g
			order = append(order, gid)
		}
		thumb, err := rawVariant(o, "pose", S(r, "サムネ"), "p/t/"+id+".webp", 0, 0, 80, 6)
		if err != nil {
			return nil, err
		}
		mid, err := rawVariant(o, "pose", S(r, "原寸"), "p/i/"+id+".webp", 1200, 1200, 82, 4)
		if err != nil {
			return nil, err
		}
		orig, err := rawCopy(o, "pose", S(r, "原寸"), "o/p/"+id+".png")
		if err != nil {
			return nil, err
		}
		g["angles"] = append(g["angles"].([]any), Item{"zh": az, "en": ae, "t": thumb, "i": mid, "o": orig})
	}
	list := []Item{}
	for _, id := range order {
		g := groups[id]
		if c, ok := Dict("build.py", "PAIR_CAT_FIXES")[id]; ok {
			g["cat"] = c
		}
		if S(g, "line") == "双人互动" || S(g, "line") == "全身·性感" || S(g, "cat") == "挤胸·乳沟" || S(g, "cat") == "性感·大胆" {
			g["a"] = 1
		}
		list = append(list, g)
	}
	sort.SliceStable(list, func(i, j int) bool { return S(list[i], "a") < S(list[j], "a") })
	catalogs["poses"] = list
	for _, lib := range []struct{ Folder, File, Prefix string }{{"costume", "costumes", "c"}, {"anime", "anime", "a"}} {
		rows, err := dataRows(filepath.Join(o.Raw, lib.Folder, "data.json"))
		if os.IsNotExist(err) && o.AllowPartial {
			catalogs[lib.File] = []Item{}
			continue
		}
		if err != nil {
			return nil, err
		}
		items := []Item{}
		for _, r := range rows {
			if e = ctx.Err(); e != nil {
				return nil, e
			}
			id := S(r, "id")
			cat, cen, err := Pair("build.py", "CC", S(r, "カテゴリ"))
			if err != nil {
				return nil, err
			}
			zh, en, title := CostumeText(S(r, "キーワード"), cen, id)
			t, err := rawCopy(o, lib.Folder, S(r, "サムネ"), lib.Prefix+"/t/"+filepath.Base(S(r, "サムネ")))
			if err != nil {
				return nil, err
			}
			i, err := rawCopy(o, lib.Folder, S(r, "画像"), lib.Prefix+"/i/"+filepath.Base(S(r, "画像")))
			if err != nil {
				return nil, err
			}
			m, err := rawVariant(o, lib.Folder, S(r, "画像"), lib.Prefix+"/m/"+id+".webp", 1080, 1620, 80, 4)
			if err != nil {
				return nil, err
			}
			orig, err := rawCopy(o, lib.Folder, S(r, "原寸"), "o/"+lib.Prefix+"/"+id+".png")
			if err != nil {
				return nil, err
			}
			item := Item{"id": id, "cat": cat, "catEn": cen, "kw": r["キーワード"], "zh": zh, "en": en, "ti": title, "t": t, "m": m, "i": i, "o": orig}
			if cat == "内衣" || cat == "性感" {
				item["a"] = 1
			}
			items = append(items, item)
		}
		catalogs[lib.File] = items
	}
	if e = rawPortraits(o, catalogs); e != nil {
		return nil, e
	}
	if e = rawExtensions(o, catalogs); e != nil {
		return nil, e
	}
	depth, copies, e := Depth(filepath.Join(o.Root, "depth/packs"), filepath.Join(o.Root, "tr_pose.txt"))
	if e != nil {
		return nil, e
	}
	for _, c := range copies {
		dst, e := Inside(o.Output, c.Path)
		if e != nil {
			return nil, e
		}
		if e = Copy(c.URL, dst); e != nil {
			return nil, e
		}
	}
	catalogs["depths"] = depth
	return catalogs, nil
}
func rawPortraits(o RawOptions, catalogs map[string]any) error {
	v, e := jsonAssignment(filepath.Join(o.Raw, "portrait/images.js"), "[", "]")
	if e != nil {
		return e
	}
	rows, e := Rows(v)
	if e != nil {
		return e
	}
	ranking, e := jsonAssignment(filepath.Join(o.Raw, "portrait/ranking.js"), "{", "}")
	if e != nil {
		return e
	}
	document, ok := ranking.(map[string]any)
	if !ok {
		return fmt.Errorf("portrait ranking must be a JSON object")
	}
	top, ok := document["top"].(map[string]any)
	if !ok {
		return fmt.Errorf("portrait ranking missing top object")
	}
	all, catRanks := map[string]int{}, map[string]int{}
	for k, a := range top {
		ids, ok := a.([]any)
		if !ok {
			return fmt.Errorf("portrait ranking %s must be an array", k)
		}
		for j, id := range ids {
			if k == "総合" {
				all[Text(id)] = j + 1
			} else {
				catRanks[Text(id)] = j + 1
			}
		}
	}
	tr, e := Translations(filepath.Join(o.Root, "tr_portrait.txt"))
	if e != nil {
		return e
	}
	seq := map[string]int{}
	out := []Item{}
	for _, r := range rows {
		id := S(r, "id")
		sec, se, e := Pair("build.py", "PORTRAIT_SECTION", S(r, "section"))
		if e != nil {
			return e
		}
		hair, he, e := Pair("build.py", "PORTRAIT_HAIR", S(r, "hair"))
		if e != nil {
			return e
		}
		style, styleEN := "", ""
		if t, ok := tr[S(r, "style")]; ok {
			style, styleEN = t[0], t[1]
		}
		seq[S(r, "section")]++
		p := "F"
		desc := "正面半身肖像，浅灰纯色背景，柔和均匀的光线"
		if S(r, "section") != "face" {
			p = "S"
			desc = "自拍风生活照，室内自然光"
		}
		title := style
		if title == "" {
			title = hair + " · " + sec
		}
		zh := "一位亚洲年轻女性，" + hair
		if style != "" {
			zh += "，" + style
		}
		zh += "，" + desc + "。作为人物面部参考，保持五官和脸型一致。"
		en := "young Asian woman, " + he
		if styleEN != "" {
			en += ", " + styleEN
		}
		en += ", " + se + ", consistent facial features, face reference"
		t, e := rawCopy(o, "portrait", S(r, "thumb"), "r/t/"+id+".webp")
		if e != nil {
			return e
		}
		m, e := rawVariant(o, "portrait", S(r, "full"), "r/m/"+id+".webp", 1080, 1350, 80, 4)
		if e != nil {
			return e
		}
		orig, e := rawCopy(o, "portrait", S(r, "full"), "o/r/"+id+".png")
		if e != nil {
			return e
		}
		ja := S(r, "style")
		if ja == "" {
			ja = S(r, "hair")
		}
		item := Item{"id": id, "no": fmt.Sprintf("%s%03d", p, seq[S(r, "section")]), "sec": sec, "len": hair, "st": style, "ti": title, "zh": zh, "en": en, "ja": ja, "t": t, "m": m, "i": m, "o": orig, "w": r["w"], "h": r["h"]}
		if n := all[id]; n > 0 {
			item["rk"] = n
		}
		if n := catRanks[id]; n > 0 {
			item["rc"] = n
		}
		out = append(out, item)
	}
	catalogs["portraits"] = out
	return nil
}
func rawExtensions(o RawOptions, catalogs map[string]any) error {
	for _, lib := range []struct{ Sub, File, Prefix string }{{"expression", "expressions", "e"}, {"dynasty", "dynasties", "y"}, {"scene", "scenes", "s"}, {"light", "lights", "l"}, {"prop", "props", "t"}, {"furn", "furniture", "f"}} {
		rows, e := dataRows(filepath.Join(o.Raw, lib.Sub, "data.json"))
		if os.IsNotExist(e) && o.AllowPartial {
			catalogs[lib.File] = []Item{}
			continue
		}
		if e != nil {
			return e
		}
		out := []Item{}
		for _, r := range rows {
			item := Item{}
			for _, k := range []string{"id", "cat", "ti", "zh", "en", "ja", "line", "lineEn"} {
				item[k] = r[k]
			}
			item["no"] = r["id"]
			if ex, ok := r["extra"].(map[string]any); ok {
				for k, v := range ex {
					item[k] = v
				}
			}
			views, ok := r["views"].(map[string]any)
			if !ok {
				return fmt.Errorf("missing views: %s", S(r, "id"))
			}
			aa := []any{}
			for _, view := range []string{"front", "diag", "side", "back", "above", "below", "eye", "tq"} {
				file := Text(views[view])
				if file == "" {
					continue
				}
				z, en, e := Pair("build.py", "VIEW_MAP", view)
				if e != nil {
					return e
				}
				stem := S(r, "id") + "_" + view + ".webp"
				a := Item{"zh": z, "en": en}
				for _, x := range []struct{ Tier, Key, Path string }{{"w300", "t", lib.Prefix + "/t/" + stem}, {"w900", "i", lib.Prefix + "/i/" + stem}, {"w900", "o", "o/" + lib.Prefix + "/" + stem}} {
					rel, e := rawCopy(o, lib.Sub, "files/"+x.Tier+"/"+file, x.Path)
					if e != nil {
						return e
					}
					a[x.Key] = rel
				}
				aa = append(aa, a)
			}
			if len(aa) == 0 {
				return fmt.Errorf("empty views: %s", S(r, "id"))
			}
			item["angles"] = aa
			out = append(out, item)
		}
		catalogs[lib.File] = out
	}
	hair, e := dataRows(filepath.Join(o.Raw, "charadb/hair.json"))
	if os.IsNotExist(e) && o.AllowPartial {
		hair = []Item{}
	} else if e != nil {
		return e
	}
	catalogs["hair"] = hair
	cdb, e := dataRows(filepath.Join(o.Raw, "charadb/outfits.json"))
	if os.IsNotExist(e) && o.AllowPartial {
		return nil
	}
	if e != nil {
		return e
	}
	anime, ok := catalogs["anime"].([]Item)
	if !ok {
		return fmt.Errorf("missing anime catalog")
	}
	for _, r := range cdb {
		tags := []string{}
		if a, ok := r["tagsZh"].([]any); ok {
			for j, x := range a {
				if j > 0 {
					tags = append(tags, Text(x))
				}
			}
		}
		item := Item{"id": r["id"], "cat": r["cat"], "catEn": r["catEn"], "kw": r["kw"], "zh": S(r, "name") + "，" + strings.Join(tags, "、") + "。", "en": r["kw"], "ti": r["name"], "t": r["t"], "m": r["m"], "i": r["i"], "o": "", "ext": 1}
		if r["sens"] == true {
			item["a"] = 1
		}
		anime = append(anime, item)
	}
	catalogs["anime"] = anime
	return nil
}
