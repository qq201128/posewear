package assets

import (
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

//go:embed data/tables.json
var tableFS embed.FS

type Item = map[string]any
type Collection struct{ ID, File, Prefix, Label string }

var Collections = []Collection{
	{"pose", "poses", "p", "姿势"}, {"depth", "depths", "d", "深度姿势"},
	{"costume", "costumes", "c", "服装"}, {"anime", "anime", "a", "动画服装"},
	{"portrait", "portraits", "r", "人像"}, {"expr", "expressions", "e", "表情"},
	{"hair", "hair", "h", "发型"}, {"dyn", "dynasties", "y", "历代服饰"},
	{"scene", "scenes", "s", "场景"}, {"light", "lights", "l", "光影"},
	{"prop", "props", "t", "道具"}, {"furn", "furniture", "f", "家具"},
}

func Text(v any) string {
	if v == nil {
		return ""
	}
	return fmt.Sprint(v)
}
func S(m Item, k string) string { return Text(m[k]) }
func Items(v any) []Item {
	a, ok := v.([]any)
	if !ok {
		return nil
	}
	out := make([]Item, 0, len(a))
	for _, x := range a {
		if m, ok := x.(map[string]any); ok {
			out = append(out, m)
		}
	}
	return out
}
func Decode(b []byte) (any, error) {
	var v any
	err := json.Unmarshal(b, &v)
	return v, err
}
func Read(path string) (any, error) {
	b, e := os.ReadFile(path)
	if e != nil {
		return nil, e
	}
	return Decode(b)
}
func Rows(v any) ([]Item, error) {
	if m, ok := v.(map[string]any); ok {
		v = m["items"]
	}
	if rows, ok := v.([]Item); ok {
		return rows, nil
	}
	items := Items(v)
	if items == nil {
		return nil, errors.New("catalog items must be an array of objects")
	}
	a := v.([]any)
	if len(items) != len(a) {
		return nil, errors.New("invalid catalog record")
	}
	return items, nil
}
func Marshal(v any) ([]byte, error) { return json.Marshal(v) }
func Digest(b []byte) string        { d := sha256.Sum256(b); return hex.EncodeToString(d[:]) }
func Write(path string, b []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		return err
	}
	f, e := os.CreateTemp(filepath.Dir(path), ".posewear-*")
	if e != nil {
		return e
	}
	name := f.Name()
	defer os.Remove(name)
	if _, e = f.Write(b); e != nil {
		f.Close()
		return e
	}
	if e = f.Sync(); e != nil {
		f.Close()
		return e
	}
	if e = f.Close(); e != nil {
		return e
	}
	return os.Rename(name, path)
}
func WriteJSON(path string, v any) error {
	b, e := Marshal(v)
	if e != nil {
		return e
	}
	return Write(path, b)
}
func Inside(root, rel string) (string, error) {
	if rel == "" || strings.Contains(rel, "\\") || strings.Contains(rel, ":") || strings.HasPrefix(rel, "/") {
		return "", fmt.Errorf("invalid relative path %q", rel)
	}
	base, e := filepath.Abs(root)
	if e != nil {
		return "", e
	}
	full := filepath.Join(base, filepath.FromSlash(rel))
	r, e := filepath.Rel(base, full)
	if e != nil || r == ".." || strings.HasPrefix(r, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("path escapes root: %q", rel)
	}
	// Resolve an existing ancestor so a symlink cannot move an otherwise lexical path outside root.
	ancestor := full
	for {
		_, e = os.Lstat(ancestor)
		if e == nil {
			break
		}
		if !os.IsNotExist(e) {
			return "", e
		}
		parent := filepath.Dir(ancestor)
		if parent == ancestor {
			return "", e
		}
		ancestor = parent
	}
	resolved, e := filepath.EvalSymlinks(ancestor)
	if e != nil {
		return "", e
	}
	resolvedBase, e := filepath.EvalSymlinks(base)
	if e != nil {
		return "", e
	}
	r, e = filepath.Rel(resolvedBase, resolved)
	if e != nil || r == ".." || strings.HasPrefix(r, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("symlink escapes root: %q", rel)
	}
	return full, nil
}
func Copy(src, dst string) error {
	b, e := os.ReadFile(src)
	if e != nil {
		return e
	}
	if old, e := os.ReadFile(dst); e == nil {
		if Digest(old) != Digest(b) {
			return fmt.Errorf("immutable file differs: %s", dst)
		}
		return nil
	} else if !os.IsNotExist(e) {
		return e
	}
	return Write(dst, b)
}

var Tables = func() map[string]map[string]any {
	b, e := tableFS.ReadFile("data/tables.json")
	if e != nil {
		panic(e)
	}
	var v map[string]map[string]any
	if e = json.Unmarshal(b, &v); e != nil {
		panic(e)
	}
	return v
}()

func Dict(file, name string) Item {
	v, ok := Tables[file][name].(map[string]any)
	if !ok {
		panic("missing table " + file + ":" + name)
	}
	return v
}
func Pair(file, name, key string) (string, string, error) {
	v, ok := Dict(file, name)[key].([]any)
	if !ok || len(v) < 2 {
		return "", "", fmt.Errorf("unknown %s: %s", name, key)
	}
	return Text(v[0]), Text(v[1]), nil
}
