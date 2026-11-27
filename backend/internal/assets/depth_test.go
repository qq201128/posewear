package assets

import (
	"path/filepath"
	"testing"
)

func TestDepthFrozenCounts(t *testing.T) {
	root, e := filepath.Abs("../../..")
	if e != nil {
		t.Fatal(e)
	}
	v, copies, e := Depth(filepath.Join(root, "depth/packs"), filepath.Join(root, "tr_pose.txt"))
	if e != nil {
		t.Fatal(e)
	}
	rows, e := Rows(v)
	if e != nil {
		t.Fatal(e)
	}
	images := 0
	for _, r := range rows {
		images += len(r["angles"].([]any))
	}
	if len(rows) != 288 || images != 1439 || len(copies) != 0 {
		t.Fatalf("depth contract changed: %d %d %d", len(rows), images, len(copies))
	}
}
