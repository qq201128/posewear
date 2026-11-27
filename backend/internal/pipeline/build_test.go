package pipeline

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
)

func repository(t *testing.T) string {
	t.Helper()
	root, e := filepath.Abs("../../..")
	if e != nil {
		t.Fatal(e)
	}
	return root
}
func TestFrozenSnapshotBuild(t *testing.T) {
	root := repository(t)
	out := t.TempDir()
	m, e := Build(context.Background(), Options{Root: root, Output: out, SnapshotDir: filepath.Join(root, "data/bootstrap"), Site: "https://selfhost.example", AssetHost: "https://pwimg.0vo.pro"})
	if e != nil {
		t.Fatal(e)
	}
	if len(m.Files) != 12 || m.Files["poses"].Count != 288 || m.Files["costumes"].Count != 1407 {
		t.Fatal("lost catalog records", m)
	}
	home, e := os.ReadFile(filepath.Join(out, "index.html"))
	if e != nil {
		t.Fatal(e)
	}
	for _, s := range []string{`<footer class="foot">`, `<details class="footer-index">`, `class="card ssr"`, "https://selfhost.example", m.Files["poses"].URL} {
		if !strings.Contains(string(home), s) {
			t.Fatal("missing generated HTML", s)
		}
	}
	catalogs, e := LoadSnapshot(filepath.Join(root, "data/bootstrap"), false)
	if e != nil {
		t.Fatal(e)
	}
	for _, c := range []string{"poses", "anime"} {
		rows, _ := assets.Rows(catalogs[c])
		for _, r := range rows {
			if Adult(r) || (c == "anime" && assets.S(r, "ext") == "1") {
				kind := "pose"
				if c == "anime" {
					kind = "anime"
				}
				if _, e := os.Stat(filepath.Join(out, kind, assets.S(r, "id"), "index.html")); !os.IsNotExist(e) {
					t.Fatal("excluded SEO detail was generated", r["id"])
				}
				break
			}
		}
	}
	if e = Check(out); e != nil {
		t.Fatal(e)
	}
	f := m.Files["poses"]
	if e = os.WriteFile(filepath.Join(out, strings.TrimPrefix(f.URL, "/")), []byte("[]"), 0600); e != nil {
		t.Fatal(e)
	}
	if e = Check(out); e == nil {
		t.Fatal("tampered catalog accepted")
	}
}
func TestBuildRequiresExplicitInput(t *testing.T) {
	_, e := Build(context.Background(), Options{Root: repository(t), Output: t.TempDir(), Site: "https://selfhost.example"})
	if e == nil {
		t.Fatal("implicit source accepted")
	}
}
func TestIndexNowDoesNotAdvanceOnFailure(t *testing.T) {
	dir := t.TempDir()
	root := filepath.Join(dir, "site")
	if e := assets.Write(filepath.Join(root, "index.html"), []byte("page")); e != nil {
		t.Fatal(e)
	}
	if e := assets.Write(filepath.Join(root, "urls.txt"), []byte("https://selfhost.example/\n")); e != nil {
		t.Fatal(e)
	}
	key := filepath.Join(dir, "key")
	if e := os.WriteFile(key, []byte("testing-key"), 0600); e != nil {
		t.Fatal(e)
	}
	status := 500
	calls := 0
	web := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		var body map[string]any
		if e := json.NewDecoder(r.Body).Decode(&body); e != nil {
			t.Error(e)
		}
		w.WriteHeader(status)
	}))
	defer web.Close()
	if e := IndexNow(context.Background(), root, "https://selfhost.example", key, web.URL, false); e == nil {
		t.Fatal("upstream failure ignored")
	}
	if _, e := os.Stat(filepath.Join(dir, ".indexnow-state.json")); !os.IsNotExist(e) {
		t.Fatal("state advanced on failure")
	}
	status = 202
	if e := IndexNow(context.Background(), root, "https://selfhost.example", key, web.URL, false); e != nil {
		t.Fatal(e)
	}
	if e := IndexNow(context.Background(), root, "https://selfhost.example", key, web.URL, false); e != nil {
		t.Fatal(e)
	}
	if calls != 2 {
		t.Fatal("unchanged URLs were resubmitted", calls)
	}
}
