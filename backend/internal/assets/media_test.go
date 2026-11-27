package assets

import (
	"bytes"
	"context"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/gen2brain/webp"
)

func samplePNG(t *testing.T, width, height int) []byte {
	t.Helper()
	var b bytes.Buffer
	if e := png.Encode(&b, image.NewNRGBA(image.Rect(0, 0, width, height))); e != nil {
		t.Fatal(e)
	}
	return b.Bytes()
}

func TestWebPDimensionsAndImmutablePaths(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "sample.png")
	if e := Write(src, samplePNG(t, 80, 120)); e != nil {
		t.Fatal(e)
	}
	for _, size := range []struct{ w, h, wantW, wantH int }{{40, 40, 26, 40}, {300, 450, 80, 120}} {
		options := MediaOptions{src, filepath.Join(dir, "new.webp"), size.w, size.h, 80, 4}
		path, e := Convert(options)
		if e != nil {
			t.Fatal(e)
		}
		b, e := os.ReadFile(path)
		if e != nil {
			t.Fatal(e)
		}
		cfg, e := webp.DecodeConfig(bytes.NewReader(b))
		if e != nil || cfg.Width != size.wantW || cfg.Height != size.wantH {
			t.Fatalf("dimensions: %+v %v", cfg, e)
		}
		if again, e := Convert(options); e != nil || again != path {
			t.Fatal("unstable image path", again, e)
		}
	}
	legacy := filepath.Join(dir, "existing.webp")
	if e := Write(legacy, []byte("immutable legacy image")); e != nil {
		t.Fatal(e)
	}
	if e := Copy(src, legacy); e == nil {
		t.Fatal("immutable image overwritten")
	}
}

func TestDownloadCompletenessAndResume(t *testing.T) {
	content := samplePNG(t, 20, 30)
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { calls++; w.Write(content) }))
	defer server.Close()
	file := filepath.Join(t.TempDir(), "image.png")
	f := Fetcher{Client: server.Client()}
	for i := 0; i < 2; i++ {
		if e := f.One(context.Background(), Download{server.URL, file}); e != nil {
			t.Fatal(e)
		}
	}
	if calls != 1 {
		t.Fatal("valid cached image downloaded again")
	}
	if e := os.WriteFile(file, content[:len(content)/2], 0600); e != nil {
		t.Fatal(e)
	}
	if e := f.One(context.Background(), Download{server.URL, file}); e == nil {
		t.Fatal("truncated cached image accepted")
	}
	if calls != 1 {
		t.Fatal("cache corruption must be reported explicitly")
	}
}

func TestArchiveBoundariesAndInvalidPortraitRanking(t *testing.T) {
	source, destination := t.TempDir(), t.TempDir()
	for _, p := range []string{"../outside.png", "/outside.png", "C:/outside.png", "a\\outside.png"} {
		if e := copyPrepared(source, p, destination, "image.png"); e == nil {
			t.Fatal("source traversal accepted", p)
		}
		if e := copyPrepared(source, "image.png", destination, p); e == nil {
			t.Fatal("destination traversal accepted", p)
		}
	}
	if e := Prepare(PrepareOptions{filepath.Join(source, "missing"), source, destination}); e == nil {
		t.Fatal("missing archive created silently")
	}
	if e := Write(filepath.Join(source, "portrait/images.js"), []byte("const images = [];")); e != nil {
		t.Fatal(e)
	}
	if e := Write(filepath.Join(source, "portrait/ranking.js"), []byte(`const ranking = {"top":[]};`)); e != nil {
		t.Fatal(e)
	}
	if e := rawPortraits(RawOptions{Raw: source}, map[string]any{}); e == nil {
		t.Fatal("malformed ranking accepted")
	}
	if _, e := InlineData(`const D = (() => { throw Error("execute") })();`); e == nil {
		t.Fatal("executable upstream data accepted")
	}
}
