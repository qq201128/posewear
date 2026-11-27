package assets

import (
	"hash/crc32"
	"sort"
	"strings"
	"unicode/utf8"
)

type garment struct {
	Mods           []string
	Word, ZH, Slot string
}

func wordMap(name string) Item                    { return Dict("costume_text.py", name) }
func has(m Item, k string) bool                   { _, ok := m[k]; return ok }
func tokenPair(m Item, k string) (string, string) { a := m[k].([]any); return Text(a[0]), Text(a[1]) }
func parseGarments(kw string) []garment {
	n, solo, col, mod := wordMap("N"), wordMap("SOLO"), wordMap("COL"), wordMap("MOD")
	t := strings.Fields(kw)
	var out []garment
	var mods []string
	for j, w := range t {
		next := ""
		if j+1 < len(t) {
			next = t[j+1]
		}
		if has(solo, w) && !has(n, w) && has(col, next) && !has(wordMap("SKIRT_LEN"), w) {
			z, s := tokenPair(solo, w)
			out = append(out, garment{mods, w, z, s})
			mods = nil
			continue
		}
		if has(n, w) || (!has(col, w) && !has(mod, w)) {
			z, s := w, "acc"
			if has(n, w) {
				z, s = tokenPair(n, w)
			}
			out = append(out, garment{mods, w, z, s})
			mods = nil
		} else {
			mods = append(mods, w)
		}
	}
	for _, w := range mods {
		if has(solo, w) {
			z, s := tokenPair(solo, w)
			exists := false
			for _, g := range out {
				if s == "outer" && g.Slot == s {
					exists = true
				}
			}
			if !exists {
				out = append(out, garment{nil, w, z, s})
			}
		} else if len(out) > 0 && has(col, w) {
			out[len(out)-1].Mods = append(out[len(out)-1].Mods, w)
		}
	}
	return out
}
func unique(a []string) []string {
	o := []string{}
	seen := map[string]bool{}
	for _, x := range a {
		if !seen[x] {
			o = append(o, x)
			seen[x] = true
		}
	}
	return o
}
func zhGarment(g garment) string {
	col, mod, lens := wordMap("COL"), wordMap("MOD"), wordMap("SKIRT_LEN")
	var cs, ms []string
	for _, m := range g.Mods {
		if has(mod, m) && strings.Contains(g.ZH, Text(mod[m])) {
			continue
		}
		if has(wordMap("SOLO"), g.Word) && !has(wordMap("N"), g.Word) && !has(col, m) {
			continue
		}
		if has(col, m) {
			cs = append(cs, m)
		} else if has(mod, m) && (g.Word == "skirt" || g.Word == "dress" || !has(lens, m)) {
			ms = append(ms, m)
		}
	}
	if len(cs) > 1 && (cs[0] == "mint" || cs[0] == "olive") && cs[1] == "green" {
		cs = append(cs[:1], cs[2:]...)
	}
	if len(cs) > 1 && cs[0] == "silver" && cs[1] == "grey" {
		cs = append([]string{"SG"}, cs[2:]...)
	}
	for j, c := range cs {
		if c == "SG" {
			cs[j] = "银灰色"
		} else {
			cs[j] = Text(col[c])
		}
	}
	z := g.ZH
	var attrs []string
	length := ""
	for _, m := range ms {
		if has(lens, m) {
			if length == "" {
				length = m
			}
		} else {
			attrs = append(attrs, Text(mod[m]))
		}
	}
	if length != "" {
		if g.Word == "skirt" {
			z = Text(lens[length])
		}
		if g.Word == "dress" {
			z = map[string]string{"mini": "短款", "midi": "中长", "maxi": "长款"}[length] + z
		}
	}
	return strings.Join(cs, "拼") + strings.Join(attrs, "") + z
}
func enGarment(g garment) string {
	mods := []string{}
	for _, m := range g.Mods {
		if g.Word == "skirt" || g.Word == "dress" || !has(wordMap("SKIRT_LEN"), m) {
			mods = append(mods, m)
		}
	}
	base := g.Word
	if has(wordMap("EN_SOLO"), g.Word) && !has(wordMap("N"), g.Word) {
		base = Text(wordMap("EN_SOLO")[g.Word])
	} else if v, ok := map[string]string{"pants": "trousers", "tote": "tote bag", "heels": "high heels", "mini": "miniskirt"}[g.Word]; ok {
		base = v
	}
	return strings.Join(append(mods, base), " ")
}
func CostumeText(kw, cat, id string) (string, string, string) {
	items := parseGarments(kw)
	slots := map[string][]string{}
	order := []string{}
	tags := []string{cat + " outfit"}
	for _, g := range items {
		if _, ok := slots[g.Slot]; !ok {
			order = append(order, g.Slot)
		}
		slots[g.Slot] = append(slots[g.Slot], zhGarment(g))
		tags = append(tags, enGarment(g))
	}
	b := slots["bottom"]
	if len(b) == 2 {
		var sk, sh string
		for _, x := range b {
			if strings.HasSuffix(x, "裙") {
				sk = x
			}
			if strings.HasSuffix(x, "短裤") {
				sh = x
			}
		}
		if sk != "" && sh != "" {
			slots["bottom"] = []string{strings.TrimSuffix(sk, "裙") + "裙裤"}
		}
	}
	for k, a := range slots {
		slots[k] = unique(a)
	}
	h := crc32.ChecksumIEEE([]byte(id))
	pick := func(n uint, a ...string) string { return a[int(h>>n)%len(a)] }
	join := func(k string) string {
		a := slots[k]
		if len(a) < 3 {
			return strings.Join(a, "与")
		}
		return strings.Join(a[:len(a)-1], "、") + "和" + a[len(a)-1]
	}
	p := []string{}
	if len(slots["one"]) > 0 {
		prefix := "身穿"
		if strings.HasSuffix(slots["one"][0], "裙") {
			prefix = pick(1, "身穿", "一条", "穿")
		}
		p = append(p, prefix+join("one"))
	}
	if len(slots["top"]) > 0 {
		prefix := pick(3, "上身是", "上身穿", "上衣选")
		if len(slots["outer"]) > 0 {
			prefix = "内搭"
		} else if len(slots["one"]) > 0 {
			prefix = "叠穿"
		}
		p = append(p, prefix+join("top"))
	}
	if len(slots["outer"]) > 0 {
		prefix := pick(5, "外搭", "外面套", "外穿")
		if len(slots["one"]) > 0 {
			prefix = "外披"
		}
		p = append(p, prefix+join("outer"))
	}
	for _, x := range []struct {
		k string
		n uint
		p []string
	}{{"bottom", 7, []string{"下身配", "下装是", "配"}}, {"legs", 9, []string{"搭配", "配", "腿上是"}}, {"shoes", 11, []string{"脚踩", "穿", "鞋子选"}}} {
		if len(slots[x.k]) > 0 {
			p = append(p, pick(x.n, x.p...)+join(x.k))
		}
	}
	if len(slots["acc"]) > 0 {
		a := join("acc")
		p = append(p, pick(13, "再加"+a, "配"+a, a+"作点缀", "点缀"+a))
	}
	zh := strings.Join(p, "，")
	if zh == "" {
		zh = kw
	}
	zh += "。"
	main := []string{}
	first := func(k string) {
		if len(slots[k]) > 0 {
			main = append(main, slots[k][0])
		}
	}
	if len(slots["one"]) > 0 {
		first("one")
		first("outer")
	} else {
		if len(slots["outer"]) > 0 {
			first("outer")
		} else {
			first("top")
		}
		first("bottom")
	}
	if len(main) == 0 {
		for _, k := range order {
			first(k)
			if len(main) == 2 {
				break
			}
		}
	}
	title := strings.Join(main, " + ")
	if utf8.RuneCountInString(title) > 14 {
		colors := []string{"银灰色"}
		for _, v := range wordMap("COL") {
			colors = append(colors, Text(v))
		}
		sort.Slice(colors, func(i, j int) bool { return len(colors[i]) > len(colors[j]) })
		for j, x := range main {
			original := x
			for {
				changed := false
				for _, c := range colors {
					if strings.HasPrefix(x, c) {
						x = strings.TrimPrefix(x, c)
						x = strings.TrimPrefix(x, "拼")
						changed = true
						break
					}
				}
				if !changed {
					break
				}
			}
			if x == "" {
				x = original
			}
			main[j] = x
		}
		title = strings.Join(main, " + ")
	}
	return zh, strings.Join(unique(tags), ", "), title
}
