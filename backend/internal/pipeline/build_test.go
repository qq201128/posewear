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
	if len(m.Files) != 12 || m.Files["poses"].Count >= 288 || m.Files["costumes"].Count >= 1407 || m.Files["poses"].Count == 0 || m.Files["costumes"].Count == 0 {
		t.Fatal("lost catalog records", m)
	}
	if m.Files["poses"].Count != 98 || m.Files["depths"].Count != 98 {
		t.Fatal("pose/depth public catalog classification differs", m.Files["poses"], m.Files["depths"])
	}
	for _, name := range []string{"poses", "depths", "costumes"} {
		private, err := assets.Read(filepath.Join(out, ".private", name+".json"))
		if err != nil {
			t.Fatal(err)
		}
		rows, err := assets.Rows(private)
		if err != nil || len(rows) == 0 {
			t.Fatal("restricted catalog missing", err)
		}
		for _, row := range rows {
			if !Adult(row) {
				t.Fatal("private catalog contains public row")
			}
		}
		public, err := assets.Read(filepath.Join(out, strings.TrimPrefix(m.Files[name].URL, "/")))
		if err != nil {
			t.Fatal(err)
		}
		safe, _ := assets.Rows(public)
		for _, row := range safe {
			if Adult(row) {
				t.Fatal("public catalog leaked restricted row")
			}
		}
		want := 288
		if name == "costumes" {
			want = 1407
		}
		if len(rows)+len(safe) != want {
			t.Fatal("lost catalog rows", name)
		}
	}
	web := httptest.NewServer(StaticHandler(out))
	defer web.Close()
	response, err := http.Get(web.URL + "/.private/poses.json")
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != 404 {
		t.Fatal("private catalog exposed by standalone server")
	}
	home, e := os.ReadFile(filepath.Join(out, "index.html"))
	if e != nil {
		t.Fatal(e)
	}
	for _, s := range []string{`<footer class="foot">`, `<details class="footer-index">`, `class="card ssr"`,
		`href="/assets/reference-ui.`, `href="/assets/pose-library.`, `href="/assets/costume-library.`,
		`href="/assets/reference-overlays.`,
		`href="/assets/lightbox.`, `href="/assets/api-settings.`, `href="/assets/command-palette.`,
		`href="/assets/sketch.`, `href="/assets/empty-search.`, `href="/assets/age-privacy.`, `src="/assets/empty-search-art.`,
		`src="/assets/age-confirm-brand.`,
		`href="/assets/mobile-shell.`, `href="/assets/mobile-library.`, `src="/assets/mobile-library.`,
		`href="/assets/mobile-studio.`, `src="/assets/mobile-studio.`,
		`href="/assets/mobile-account.`, `src="/assets/mobile-account.`,
		`href="/assets/ui-consistency.`,
		`href="/assets/portrait-library.`, `src="/assets/portrait-library.`,
		`href="/assets/studio-board.`,
		`href="/assets/scene-library.`, `src="/assets/scene-library.`,
		`href="/assets/studio-result.`,
		`href="/assets/history.`,
		`href="/assets/account-guest.`,
		`href="/assets/account-member.`,
		`src="/assets/account-api-art.`,
		`src="/assets/history-empty-art.`,
		`href="/assets/studio-empty.`, `src="/assets/studio-empty.`, `src="/assets/studio-empty-art.`,
		`href="/assets/studio-choices.`, `src="/assets/studio-choices.`,
		`href="/assets/studio-composer.`, `src="/assets/studio-composer.`,
		`href="/assets/library-controls.`, `src="/assets/library-choices.`,
		`src="/assets/content-access.`,
		`href="/assets/recent.`, `src="/assets/recent.`,
		`href="/assets/favorites.`, `src="/assets/favorites.`,
		`src="/assets/costume-library.`, `src="/assets/costume-library-brand.`, `src="/assets/pose-library-brand.`,
		`src="/assets/pose-library-sketch.`, "https://selfhost.example", m.Files["poses"].URL} {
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
