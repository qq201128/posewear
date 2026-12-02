package generationhistory

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/accounts"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func setup(t *testing.T) (*Service, *gin.Engine, accounts.Member, accounts.Member) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "history.db")), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	conn, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	s := New(db, t.TempDir())
	if err = s.Migrate(t.Context()); err != nil {
		t.Fatal(err)
	}
	if err = db.AutoMigrate(&accounts.Member{}); err != nil {
		t.Fatal(err)
	}
	a := accounts.Member{ID: uuid.NewString(), Username: "alice", Enabled: true}
	b := accounts.Member{ID: uuid.NewString(), Username: "bob", Enabled: true}
	for _, m := range []accounts.Member{a, b} {
		if err = db.Create(&m).Error; err != nil {
			t.Fatal(err)
		}
	}
	r := gin.New()
	s.RegisterMember(r.Group("/api/app", func(c *gin.Context) {
		id := c.GetHeader("X-Owner")
		if id == "" {
			c.AbortWithStatus(401)
			return
		}
		c.Set("member", accounts.Member{ID: id})
	}))
	return s, r, a, b
}
func call(r http.Handler, method, path, owner, contentType string, body []byte) *httptest.ResponseRecorder {
	q := httptest.NewRequest(method, path, bytes.NewReader(body))
	q.Header.Set("X-Owner", owner)
	q.Header.Set("Content-Type", contentType)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, q)
	return w
}
func uploadBody(t *testing.T, op string, revision uint64, raw string, data []byte) ([]byte, string) {
	t.Helper()
	var b bytes.Buffer
	w := multipart.NewWriter(&b)
	for k, v := range map[string]string{"metadata": raw, "revision": revisionString(revision), "operationId": op} {
		if err := w.WriteField(k, v); err != nil {
			t.Fatal(err)
		}
	}
	f, err := w.CreateFormFile("image0", "untrusted.jpg")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = f.Write(data); err != nil {
		t.Fatal(err)
	}
	if err = w.Close(); err != nil {
		t.Fatal(err)
	}
	return b.Bytes(), w.FormDataContentType()
}
func imageData(t *testing.T) []byte {
	t.Helper()
	var b bytes.Buffer
	if err := png.Encode(&b, image.NewNRGBA(image.Rect(0, 0, 2, 3))); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}
func data(t *testing.T, w *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var envelope struct {
		Data map[string]any `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &envelope); err != nil {
		t.Fatal(err)
	}
	return envelope.Data
}

const metadata = `{"t":12345.25,"prompt":"test","after":{"$pwHistoryBlob":"image0"},"before":null,"inputs":{"poses":[{"k":"p:user_example","ai":0}]}}`

func TestSyncIsolationConflictDeletionAndRestore(t *testing.T) {
	s, r, a, b := setup(t)
	id, op := uuid.NewString(), uuid.NewString()
	path := "/api/app/me/history/" + id
	body, contentType := uploadBody(t, op, 0, metadata, imageData(t))
	if w := call(r, "PUT", path, "", contentType, body); w.Code != 401 {
		t.Fatalf("anonymous: %d", w.Code)
	}
	w := call(r, "PUT", path, a.ID, contentType, body)
	if w.Code != 200 {
		t.Fatalf("upload: %d %s", w.Code, w.Body)
	}
	row := data(t, w)
	if row["revision"] != float64(1) {
		t.Fatal(row)
	}
	media := row["media"].([]any)[0].(map[string]any)["url"].(string)
	w = call(r, "GET", media, a.ID, "", nil)
	if w.Code != 200 || w.Header().Get("Cache-Control") != "no-store" || !bytes.Equal(w.Body.Bytes(), imageData(t)) {
		t.Fatalf("media %d", w.Code)
	}
	if w = call(r, "GET", media, b.ID, "", nil); w.Code != 404 {
		t.Fatalf("cross owner media: %d", w.Code)
	}
	w = call(r, "GET", "/api/app/me/history", b.ID, "", nil)
	if len(data(t, w)["list"].([]any)) != 0 {
		t.Fatal("cross owner list")
	}
	w = call(r, "PUT", path, a.ID, contentType, body)
	if w.Code != 200 || data(t, w)["revision"] != float64(1) {
		t.Fatalf("idempotent %d", w.Code)
	}
	body, contentType = uploadBody(t, uuid.NewString(), 0, metadata, imageData(t))
	if w = call(r, "PUT", path, a.ID, contentType, body); w.Code != 409 {
		t.Fatalf("stale: %d", w.Code)
	}
	delOp := uuid.NewString()
	del := []byte(fmt.Sprintf(`{"revision":1,"operationId":%q,"t":12345.25}`, delOp))
	w = call(r, "DELETE", path, a.ID, "application/json", del)
	if w.Code != 200 {
		t.Fatalf("delete: %d %s", w.Code, w.Body)
	}
	if w = call(r, "GET", media, a.ID, "", nil); w.Code != 404 {
		t.Fatal("deleted media accessible")
	}
	w = call(r, "DELETE", path, a.ID, "application/json", del)
	if w.Code != 200 || data(t, w)["revision"] != float64(2) {
		t.Fatal("delete retry failed")
	}
	w = call(r, "GET", "/api/app/me/history", a.ID, "", nil)
	deleted := data(t, w)["list"].([]any)[0].(map[string]any)
	if deleted["deleted"] != true || deleted["metadata"] != nil {
		t.Fatal("missing tombstone")
	}
	if w = call(r, "PUT", path, a.ID, contentType, body); w.Code != 409 {
		t.Fatal("stale upload resurrected")
	}
	body, contentType = uploadBody(t, uuid.NewString(), 2, metadata, imageData(t))
	w = call(r, "PUT", path, a.ID, contentType, body)
	if w.Code != 200 || data(t, w)["revision"] != float64(3) {
		t.Fatalf("undo %d %s", w.Code, w.Body)
	}
	var saved Record
	if err := s.DB.First(&saved, "owner_id = ? AND id = ?", a.ID, id).Error; err != nil {
		t.Fatal(err)
	}
	var files map[string]string
	if err := json.Unmarshal([]byte(saved.Files), &files); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(s.Root, files["image0"])); err != nil {
		t.Fatal(err)
	}
}

func TestUploadValidationAndRetention(t *testing.T) {
	s, r, a, _ := setup(t)
	for _, test := range []struct {
		raw   string
		image []byte
	}{{metadata, []byte("not an image")}, {`{"t":12345.25,"after":{"$pwHistoryBlob":"image1"}}`, imageData(t)}, {`{"t":12345.25,"key":"secret","after":{"$pwHistoryBlob":"image0"}}`, imageData(t)}} {
		body, ct := uploadBody(t, uuid.NewString(), 0, test.raw, test.image)
		w := call(r, "PUT", "/api/app/me/history/"+uuid.NewString(), a.ID, ct, body)
		if w.Code != 400 {
			t.Fatalf("validation %d %s", w.Code, w.Body)
		}
	}
	for i := 0; i < 200; i++ {
		row := Record{ID: uuid.NewString(), OwnerID: a.ID, T: float64(i + 1), Revision: 1, Metadata: "{}", Files: "{}"}
		if err := s.DB.Create(&row).Error; err != nil {
			t.Fatal(err)
		}
	}
	next := Record{ID: uuid.NewString(), T: 1000, OperationID: uuid.NewString(), Metadata: "{}", Files: "{}"}
	_, retired, err := s.mutate(t.Context(), a, next, 0)
	if err != nil {
		t.Fatal(err)
	}
	if len(retired) != 1 || retired[0].T != 1 {
		t.Fatalf("retention %#v", retired)
	}
	var active, deleted int64
	s.DB.Model(&Record{}).Where("owner_id = ? AND deleted = ?", a.ID, false).Count(&active)
	s.DB.Model(&Record{}).Where("owner_id = ? AND deleted = ?", a.ID, true).Count(&deleted)
	if active != 200 || deleted != 1 {
		t.Fatalf("counts %d/%d", active, deleted)
	}
	if err := s.DB.Model(&accounts.Member{}).Where("id = ?", a.ID).Update("session_version", 1).Error; err != nil {
		t.Fatal(err)
	}
	if _, _, err = s.mutate(t.Context(), a, Record{ID: uuid.NewString(), T: 2000, OperationID: uuid.NewString()}, 0); err == nil {
		t.Fatal("revoked session wrote history")
	}
}

func TestInvalidRecordShapes(t *testing.T) {
	for _, raw := range []string{
		`{"t":1,"after":{"$pwHistoryBlob":"image0"},"before":"https://example.com/image.png"}`,
		`{"t":1,"after":{"$pwHistoryBlob":"image0"},"prompt":{}}`,
		`{"t":1,"after":{"$pwHistoryBlob":"image0"},"inputs":{"persons":"invalid"}}`,
		`{"t":1,"after":{"$pwHistoryBlob":"image0"},"inputs":{"poses":[{"k":{},"ai":0}]}}`,
	} {
		if _, err := validateMetadata(raw, map[string]string{"image0": "image0.png"}); err == nil {
			t.Fatalf("accepted invalid shape: %s", raw)
		}
	}
}
