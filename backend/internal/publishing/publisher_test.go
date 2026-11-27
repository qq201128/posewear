package publishing

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/catalog"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/pipeline"
)

func TestInterruptedBuildCannotActivate(t *testing.T) {
	root := t.TempDir()
	old := []byte(`{"version":"0123456789abcdef0123"}`)
	if e := assets.Write(filepath.Join(root, "current.json"), old); e != nil {
		t.Fatal(e)
	}
	snapshot := map[string]any{}
	for _, collection := range assets.Collections {
		snapshot[collection.File] = []any{}
	}
	b, e := json.Marshal(snapshot)
	if e != nil {
		t.Fatal(e)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	worker := &Worker{Config: Config{Root: root}, Build: func(context.Context, pipeline.Options) (pipeline.Manifest, error) {
		cancel()
		return pipeline.Manifest{Version: "1234567890abcdef0123"}, nil
	}}
	if _, e = worker.publish(ctx, catalog.Job{ID: "interrupted", Snapshot: string(b)}); !errors.Is(e, context.Canceled) {
		t.Fatal("cancellation ignored", e)
	}
	after, e := os.ReadFile(filepath.Join(root, "current.json"))
	if e != nil || string(after) != string(old) {
		t.Fatal("interrupted build changed live release", e)
	}
}
