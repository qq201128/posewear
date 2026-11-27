package assets

import (
	"context"
	"path/filepath"
	"testing"
)

func TestOriginalAssetSampleWithoutInterpreter(t *testing.T) {
	root, e := filepath.Abs("../../..")
	if e != nil {
		t.Fatal(e)
	}
	raw, output, remote := t.TempDir(), t.TempDir(), t.TempDir()
	row := Item{"id": "sample_pose_front", "ポーズ番号": "999", "ポーズ名": "M字開脚（座位・両手を膝に）", "系統": "全身1人・標準系", "分類": "立ち", "アングル": "正面", "サムネ": "thumb.png", "原寸": "full.png"}
	if e = WriteJSON(filepath.Join(raw, "pose/data.json"), []Item{row}); e != nil {
		t.Fatal(e)
	}
	for _, name := range []string{"thumb.png", "full.png"} {
		if e = Write(filepath.Join(raw, "pose", name), samplePNG(t, 20, 30)); e != nil {
			t.Fatal(e)
		}
	}
	for name, content := range map[string]string{"images.js": "const images = [];", "ranking.js": `const ranking = {"top":{"総合":[]}};`} {
		if e = Write(filepath.Join(raw, "portrait", name), []byte(content)); e != nil {
			t.Fatal(e)
		}
	}
	catalogs, e := BuildRaw(context.Background(), RawOptions{Root: root, Raw: raw, Output: output, AssetOutput: remote, AllowPartial: true})
	if e != nil {
		t.Fatal(e)
	}
	rows, e := Rows(catalogs["poses"])
	if e != nil || len(rows) != 1 || S(rows[0], "id") != "sample_pose" {
		t.Fatal("lost raw pose", rows, e)
	}
	view := rows[0]["angles"].([]any)[0].(Item)
	if S(view, "zh") != "正面" || S(view, "o") != "o/p/sample_pose_front.png" {
		t.Fatal("raw view contract", view)
	}
	if len(catalogs) != 12 {
		t.Fatal("partial build must still describe all catalogs")
	}
}
