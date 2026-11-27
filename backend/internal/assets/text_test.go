package assets

import (
	"encoding/json"
	"os"
	"testing"
)

func TestLegacyCostumeText(t *testing.T) {
	b, e := os.ReadFile("data/text-golden.json")
	if e != nil {
		t.Fatal(e)
	}
	var cases []struct {
		Keywords, Category, ID string
		Result                 []string
	}
	if e = json.Unmarshal(b, &cases); e != nil {
		t.Fatal(e)
	}
	for _, c := range cases {
		z, en, title := CostumeText(c.Keywords, c.Category, c.ID)
		got := []string{z, en, title}
		for j := range got {
			if got[j] != c.Result[j] {
				t.Fatalf("%s part %d: got %q want %q", c.ID, j, got[j], c.Result[j])
			}
		}
	}
}
func TestInsideBoundary(t *testing.T) {
	d := t.TempDir()
	for _, p := range []string{"../other", "/root", "a\\b", "http://x"} {
		if _, e := Inside(d, p); e == nil {
			t.Fatal(p)
		}
	}
}
