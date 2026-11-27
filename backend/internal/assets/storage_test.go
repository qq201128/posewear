package assets

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func TestR2VerifiesRemoteEvenWithLegacyJournal(t *testing.T) {
	root := t.TempDir()
	content := []byte("new media")
	if e := Write(filepath.Join(root, "p/image.webp"), content); e != nil {
		t.Fatal(e)
	}
	if e := Write(filepath.Join(root, ".r2-journal"), []byte("p/image.webp\n")); e != nil {
		t.Fatal(e)
	}
	var remote []byte
	puts, gets := 0, 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/bucket/p/image.webp" {
			t.Errorf("unexpected key %s", r.URL.Path)
			w.WriteHeader(400)
			return
		}
		switch r.Method {
		case "HEAD":
			if remote == nil {
				w.WriteHeader(404)
				return
			}
			w.Header().Set("Content-Length", fmt.Sprint(len(remote)))
		case "GET":
			gets++
			w.Write(remote)
		case "PUT":
			puts++
			var e error
			remote, e = io.ReadAll(r.Body)
			if e != nil {
				t.Error(e)
			}
			if r.Header.Get("X-Amz-Meta-Sha256") != Digest(content) {
				t.Error("missing digest")
			}
			if r.Header.Get("Cache-Control") != "public, max-age=31536000, immutable" {
				t.Error("incorrect cache policy")
			}
		default:
			t.Errorf("unexpected method %s", r.Method)
		}
	}))
	defer server.Close()
	o := R2Options{server.URL, "fixture", "fixture", "bucket", root, filepath.Join(root, ".r2-journal"), 2}
	for i := 0; i < 2; i++ {
		if e := SyncR2(context.Background(), o); e != nil {
			t.Fatal(e)
		}
	}
	if puts != 1 || gets != 1 {
		t.Fatalf("remote not verified on resume: puts=%d gets=%d", puts, gets)
	}
	remote = []byte("changed")
	if e := SyncR2(context.Background(), o); e == nil {
		t.Fatal("remote immutable object overwritten")
	}
	if puts != 1 {
		t.Fatal("conflicting object uploaded")
	}
	o.Workers = 9
	if e := SyncR2(context.Background(), o); e == nil {
		t.Fatal("excessive concurrency accepted")
	}
}
