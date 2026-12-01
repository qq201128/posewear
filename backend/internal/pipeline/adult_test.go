package pipeline

import (
	"path/filepath"
	"testing"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
)

func TestUnflaggedDepthCannotEnterPublicCatalogOrMedia(t *testing.T) {
	item := assets.Item{"id": "depth", "line": "全身·性感", "angles": []any{assets.Item{"t": "https://cdn.example/d/thumb.jpg", "i": "/d/full.png"}}}
	value := assets.Item{"pack": "attribution", "items": []assets.Item{item, {"id": "safe", "line": "全身·标准", "angles": []any{}}}}
	public, err := CatalogSubset(value, false)
	if err != nil {
		t.Fatal(err)
	}
	rows, _ := assets.Rows(public)
	if len(rows) != 1 || assets.S(rows[0], "id") != "safe" {
		t.Fatal("unflagged adult depth leaked into public catalog", rows)
	}
	private, err := CatalogSubset(value, true)
	if err != nil {
		t.Fatal(err)
	}
	rows, _ = assets.Rows(private)
	if len(rows) != 1 || assets.S(rows[0], "a") != "1" || private.(map[string]any)["pack"] != "attribution" {
		t.Fatal("private classification or attribution lost", private)
	}
	if _, exists := item["a"]; exists {
		t.Fatal("filter mutated frozen input")
	}
	out := t.TempDir()
	if err = writePrivateCatalogs(out, map[string]any{"depths": value}, "https://cdn.example"); err != nil {
		t.Fatal(err)
	}
	index, err := assets.Read(filepath.Join(out, ".private/media.json"))
	if err != nil {
		t.Fatal(err)
	}
	paths := index.(map[string]any)
	if paths["/d/thumb.jpg"] != true || paths["/d/full.png"] != true {
		t.Fatal("unflagged adult depth images bypass authorization", paths)
	}
}
