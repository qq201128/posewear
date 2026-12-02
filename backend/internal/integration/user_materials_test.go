//go:build integration

package integration

import (
	"bytes"
	"encoding/json"
	"image"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"testing"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/accounts"
	"github.com/flipped-aurora/gin-vue-admin/server/internal/usermaterials"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func TestPrivateMaterialsRealMemberSessions(t *testing.T) {
	db, redis := databases(t)
	gin.SetMode(gin.TestMode)
	router := gin.New()
	server := httptest.NewUnstartedServer(router)
	site := "http://" + server.Listener.Addr().String()
	materials := usermaterials.New(db, t.TempDir(), site)
	account, err := accounts.New(db, redis, accounts.Config{Site: site, EncryptionKey: bytes.Repeat([]byte{7}, 32), ValidateMaterialKeys: materials.ValidateKeys})
	if err != nil {
		t.Fatal(err)
	}
	if err = account.Migrate(t.Context()); err != nil {
		t.Fatal(err)
	}
	if err = materials.Migrate(t.Context()); err != nil {
		t.Fatal(err)
	}
	materials.RegisterMember(account.Register(router))
	server.Start()
	t.Cleanup(server.Close)
	clients := make([]*http.Client, 2)
	for i := range clients {
		jar, err := cookiejar.New(nil)
		if err != nil {
			t.Fatal(err)
		}
		clients[i] = &http.Client{Jar: jar}
		body, _ := json.Marshal(map[string]string{"username": "private_" + uuid.NewString()[:12], "password": "fixture-password-123"})
		req, _ := http.NewRequest("POST", site+"/api/app/auth/register", bytes.NewReader(body))
		req.Header.Set("Origin", site)
		req.Header.Set("Content-Type", "application/json")
		response, err := clients[i].Do(req)
		if err != nil {
			t.Fatal(err)
		}
		response.Body.Close()
		if response.StatusCode != 200 {
			t.Fatal("register", response.StatusCode)
		}
	}
	var imageData, body bytes.Buffer
	if err = png.Encode(&imageData, image.NewNRGBA(image.Rect(0, 0, 20, 30))); err != nil {
		t.Fatal(err)
	}
	form := multipart.NewWriter(&body)
	if err = form.WriteField("type", "costume"); err != nil {
		t.Fatal(err)
	}
	part, err := form.CreateFormFile("image", "linen.jpg")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = part.Write(imageData.Bytes()); err != nil {
		t.Fatal(err)
	}
	if err = form.Close(); err != nil {
		t.Fatal(err)
	}
	req, _ := http.NewRequest("POST", site+"/api/app/me/materials", &body)
	req.Header.Set("Origin", site)
	req.Header.Set("Content-Type", form.FormDataContentType())
	response, err := clients[0].Do(req)
	if err != nil {
		t.Fatal(err)
	}
	var result struct {
		Data struct {
			ID       string
			Revision uint64
		}
	}
	err = json.NewDecoder(response.Body).Decode(&result)
	response.Body.Close()
	if err != nil || response.StatusCode != 200 || result.Data.ID == "" {
		t.Fatal("upload failed", response.StatusCode, err)
	}
	material := site + "/api/app/me/materials/" + result.Data.ID
	for i, client := range clients {
		response, err = client.Get(material + "/media/t")
		if err != nil {
			t.Fatal(err)
		}
		response.Body.Close()
		want := 200
		if i == 1 {
			want = 404
		}
		if response.StatusCode != want {
			t.Fatal("ownership", i, response.StatusCode)
		}
		if response.Header.Get("Cache-Control") != "no-store" {
			t.Fatal("private cache policy")
		}
	}
	req, _ = http.NewRequest("DELETE", material, bytes.NewBufferString(`{"revision":1}`))
	req.Header.Set("Origin", site)
	req.Header.Set("Content-Type", "application/json")
	response, err = clients[0].Do(req)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != 200 {
		t.Fatal("remove", response.StatusCode)
	}
	var row usermaterials.Material
	if err = db.First(&row, "id = ?", result.Data.ID).Error; err != nil || row.RemovedAt == nil {
		t.Fatal("retention", err)
	}
	response, err = clients[0].Get(material + "/media/o")
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != 404 {
		t.Fatal("removed original accessible")
	}
}
