package app

import (
	"github.com/flipped-aurora/gin-vue-admin/server/internal/assets"
	"testing"
)

func TestEveryCatalogSupportsSameOriginMedia(t *testing.T) {
	for _, c := range assets.Collections {
		if !isMedia("/" + c.Prefix + "/i/image.webp") {
			t.Fatal("missing media route", c.ID)
		}
	}
	for _, p := range []string{"/api/app/me", "/admin/index.html", "/p/"} {
		if isMedia(p) {
			t.Fatal("non-media route accepted", p)
		}
	}
}
