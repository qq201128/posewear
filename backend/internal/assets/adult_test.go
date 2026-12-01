package assets

import (
	"path/filepath"
	"testing"
)

func TestAdultPoseClassification(t *testing.T) {
	for _, key := range []string{"line", "cat"} {
		values := map[string][]string{"line": {"双人互动", "全身·性感"}, "cat": {"挤胸·乳沟", "性感·大胆"}}
		for _, value := range values[key] {
			for _, flag := range []any{nil, false, 0} {
				item := Item{key: value, "a": flag, "angles": []any{}}
				if !Adult(item) {
					t.Fatalf("restricted pose lost access classification: %v", item)
				}
			}
		}
	}
	for _, flag := range []any{true, 1, "1"} {
		if !Adult(Item{"a": flag}) {
			t.Fatal("explicit flag ignored", flag)
		}
	}
	for _, item := range []Item{{"line": "全身·标准", "cat": "坐姿", "angles": []any{}}, {"line": "上半身", "cat": "可爱", "angles": []any{}}, {"line": "全身·性感"}} {
		if Adult(item) {
			t.Fatal("unrelated/safe record was restricted", item)
		}
	}
}

func TestFrozenPoseDepthAccessMatches(t *testing.T) {
	poses, err := Read(filepath.Join("../../..", "data/bootstrap/poses.json"))
	if err != nil {
		t.Fatal(err)
	}
	depths, err := Read(filepath.Join("../../..", "data/bootstrap/depths.json"))
	if err != nil {
		t.Fatal(err)
	}
	poseRows, _ := Rows(poses)
	depthRows, _ := Rows(depths)
	flags := map[string]bool{}
	for _, item := range poseRows {
		flags[S(item, "id")] = Adult(item)
	}
	restricted := 0
	for _, item := range depthRows {
		want, exists := flags[S(item, "id")]
		if !exists || Adult(item) != want {
			t.Fatal("depth classification differs from its line-art pose", S(item, "id"))
		}
		if Adult(item) {
			restricted++
		}
	}
	if restricted != 190 || len(depthRows)-restricted != 98 {
		t.Fatalf("unexpected depth visibility: restricted=%d total=%d", restricted, len(depthRows))
	}
}
