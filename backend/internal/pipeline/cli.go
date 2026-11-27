package pipeline

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
)

func Run(ctx context.Context, args []string) error {
	if len(args) == 0 {
		return errors.New("usage: posewear build|serve|assets|catalog|seo")
	}
	switch args[0] {
	case "build":
		f := flag.NewFlagSet("build", flag.ContinueOnError)
		o := Options{}
		f.StringVar(&o.Root, "root", ".", "repository root")
		f.StringVar(&o.Output, "out", "dist", "output")
		f.StringVar(&o.Site, "site", os.Getenv("POSEWEAR_SITE"), "site origin")
		f.StringVar(&o.AssetHost, "asset-host", os.Getenv("POSEWEAR_ASSET_HOST"), "R2 origin")
		f.StringVar(&o.RawDir, "raw", "", "original source directory")
		f.StringVar(&o.SnapshotDir, "snapshot", "", "frozen catalog directory")
		f.BoolVar(&o.AllowPartial, "allow-partial", false, "development only")
		if e := f.Parse(args[1:]); e != nil {
			return e
		}
		m, e := Build(ctx, o)
		if e == nil {
			fmt.Println(m.String())
		}
		return e
	case "catalog":
		if len(args) < 3 || args[1] != "check" {
			return errors.New("usage: catalog check BUILD_DIR")
		}
		return Check(args[2])
	case "assets":
		return runAssets(ctx, args[1:])
	case "seo":
		if len(args) < 2 || args[1] != "indexnow" {
			return errors.New("usage: seo indexnow [--root dist --site ORIGIN --key FILE --all]")
		}
		f := flag.NewFlagSet("indexnow", flag.ContinueOnError)
		root := f.String("root", "dist", "published root")
		site := f.String("site", os.Getenv("POSEWEAR_SITE"), "site origin")
		key := f.String("key", "indexnow.key", "verification key file")
		all := f.Bool("all", false, "submit all")
		endpoint := f.String("endpoint", "https://api.indexnow.org/indexnow", "submission endpoint")
		if e := f.Parse(args[2:]); e != nil {
			return e
		}
		return IndexNow(ctx, *root, *site, *key, *endpoint, *all)
	case "serve":
		f := flag.NewFlagSet("serve", flag.ContinueOnError)
		root := f.String("root", "dist", "build root")
		addr := f.String("addr", "127.0.0.1:8787", "listen address")
		if e := f.Parse(args[1:]); e != nil {
			return e
		}
		if _, e := os.Stat(filepath.Join(*root, "index.html")); e != nil {
			return e
		}
		srv := &http.Server{Addr: *addr, Handler: http.FileServer(http.Dir(*root)), ReadHeaderTimeout: 10 * time.Second}
		ctx, stop := signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)
		defer stop()
		go func() {
			<-ctx.Done()
			shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
			defer cancel()
			_ = srv.Shutdown(shutdown)
		}()
		fmt.Println("Serving", *root, "at http://"+*addr)
		e := srv.ListenAndServe()
		if errors.Is(e, http.ErrServerClosed) {
			return nil
		}
		return e
	default:
		return fmt.Errorf("unknown command %q", args[0])
	}
}
func runAssets(ctx context.Context, args []string) error {
	if len(args) == 0 {
		return errors.New("usage: assets fetch|prepare|sync-r2|mirror")
	}
	f := flag.NewFlagSet("assets "+args[0], flag.ContinueOnError)
	switch args[0] {
	case "fetch":
		raw := f.String("raw", "assets-raw", "source output")
		meta := f.Bool("meta-only", false, "metadata only")
		if e := f.Parse(args[1:]); e != nil {
			return e
		}
		return assets.Fetch(ctx, *raw, f.Args(), *meta)
	case "prepare":
		o := assets.PrepareOptions{}
		f.StringVar(&o.Archive, "archive", "", "image archive")
		f.StringVar(&o.Snapshots, "snapshots", "", "upstream metadata snapshots")
		f.StringVar(&o.Raw, "raw", "assets-raw", "output")
		if e := f.Parse(args[1:]); e != nil {
			return e
		}
		return assets.Prepare(o)
	case "sync-r2":
		workers := f.Int("workers", 8, "1-8")
		root := f.String("root", "dist-assets", "upload root")
		journal := f.String("journal", "", "journal path")
		if e := f.Parse(args[1:]); e != nil {
			return e
		}
		o := assets.R2FromEnv(*root, *workers)
		if *journal != "" {
			o.Journal = *journal
		}
		return assets.SyncR2(ctx, o)
	case "mirror":
		snapshot := f.String("snapshot", "data/bootstrap", "catalogs")
		source := f.String("source", "", "old site origin")
		root := f.String("out", "data/media", "media volume")
		if e := f.Parse(args[1:]); e != nil {
			return e
		}
		if !strings.HasPrefix(*source, "https://") {
			return errors.New("mirror source must be an explicit HTTPS origin")
		}
		catalogs, e := LoadSnapshot(*snapshot, false)
		if e != nil {
			return e
		}
		jobs := []assets.Download{}
		seen := map[string]bool{}
		var walk func(any) error
		walk = func(v any) error {
			switch x := v.(type) {
			case map[string]any:
				for k, value := range x {
					if k == "m" || k == "i" {
						if s, ok := value.(string); ok && s != "" && !strings.Contains(s, "://") {
							rel := strings.TrimPrefix(s, "/")
							if !seen[rel] {
								p, e := assets.Inside(*root, rel)
								if e != nil {
									return e
								}
								jobs = append(jobs, assets.Download{URL: strings.TrimRight(*source, "/") + "/" + rel, Path: p})
								seen[rel] = true
							}
						}
					}
					if e := walk(value); e != nil {
						return e
					}
				}
			case []any:
				for _, v := range x {
					if e := walk(v); e != nil {
						return e
					}
				}
			}
			return nil
		}
		if e = os.MkdirAll(*root, 0755); e != nil {
			return e
		}
		for _, v := range catalogs {
			if e = walk(v); e != nil {
				return e
			}
		}
		fmt.Println("Mirroring", len(jobs), "same-origin media objects")
		return (assets.Fetcher{Workers: 4}).All(ctx, jobs)
	default:
		return fmt.Errorf("unknown asset operation %q", args[0])
	}
}
