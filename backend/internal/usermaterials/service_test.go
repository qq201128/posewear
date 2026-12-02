package usermaterials

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"hash/crc32"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/accounts"
	systemRequest "github.com/flipped-aurora/gin-vue-admin/server/model/system/request"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func testService(t *testing.T) (*Service, *gin.Engine, string, string) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "test.db")), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	connection, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { connection.Close() })
	if err = db.AutoMigrate(&accounts.Member{}); err != nil {
		t.Fatal(err)
	}
	a, b := uuid.NewString(), uuid.NewString()
	for _, id := range []string{a, b} {
		if err = db.Create(&accounts.Member{ID: id, Username: id, Enabled: true}).Error; err != nil {
			t.Fatal(err)
		}
	}
	s := New(db, t.TempDir(), "http://posewear.test")
	if err = s.Migrate(t.Context()); err != nil {
		t.Fatal(err)
	}
	router := gin.New()
	members := router.Group("/api/app", func(c *gin.Context) {
		id := c.GetHeader("X-Test-Owner")
		if id == "" {
			message(c, 401, "login required")
			return
		}
		c.Set("member", accounts.Member{ID: id})
		c.Next()
	})
	s.RegisterMember(members)
	admin := router.Group("/api/admin", func(c *gin.Context) {
		if c.GetHeader("X-Test-Admin") != "yes" {
			message(c, 403, "admin required")
			return
		}
		c.Set("claims", &systemRequest.CustomClaims{BaseClaims: systemRequest.BaseClaims{ID: 1}})
		c.Next()
	})
	s.RegisterAdmin(admin)
	return s, router, a, b
}
func pngData(t *testing.T, w, h int) []byte {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, w, h))
	img.SetNRGBA(0, 0, color.NRGBA{R: 255, A: 128})
	var buffer bytes.Buffer
	if err := png.Encode(&buffer, img); err != nil {
		t.Fatal(err)
	}
	return buffer.Bytes()
}
func call(router http.Handler, method, path, owner string, body []byte, contentType string, admin bool) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, bytes.NewReader(body))
	req.Header.Set("X-Test-Owner", owner)
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("Origin", "http://posewear.test")
	if admin {
		req.Header.Set("X-Test-Admin", "yes")
	}
	reply := httptest.NewRecorder()
	router.ServeHTTP(reply, req)
	return reply
}
func uploadBody(t *testing.T, data []byte) ([]byte, string) {
	t.Helper()
	var buffer bytes.Buffer
	writer := multipart.NewWriter(&buffer)
	if err := writer.WriteField("type", "costume"); err != nil {
		t.Fatal(err)
	}
	file, err := writer.CreateFormFile("image", "dress.jpg")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = file.Write(data); err != nil {
		t.Fatal(err)
	}
	if err = writer.Close(); err != nil {
		t.Fatal(err)
	}
	return buffer.Bytes(), writer.FormDataContentType()
}
func uploadOne(t *testing.T, router http.Handler, owner string) string {
	t.Helper()
	body, contentType := uploadBody(t, pngData(t, 24, 32))
	reply := call(router, "POST", "/api/app/me/materials", owner, body, contentType, false)
	if reply.Code != 200 {
		t.Fatalf("upload: %d %s", reply.Code, reply.Body)
	}
	var result struct{ Data struct{ ID string } }
	if err := json.Unmarshal(reply.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	return result.Data.ID
}
func TestOwnershipRevisionAndRetention(t *testing.T) {
	s, router, a, b := testService(t)
	id := uploadOne(t, router, a)
	path := "/api/app/me/materials/" + id
	for _, owner := range []string{a, b, ""} {
		want := 200
		if owner == b {
			want = 404
		}
		if owner == "" {
			want = 401
		}
		reply := call(router, "GET", path+"/media/t", owner, nil, "", false)
		if reply.Code != want {
			t.Fatalf("owner %s status %d", owner, reply.Code)
		}
		if owner == a && (reply.Header().Get("Cache-Control") != "no-store" || reply.Header().Get("Content-Type") != "image/webp") {
			t.Fatal("private image headers missing")
		}
	}
	key := "c:user_" + id
	if err := s.ValidateKeys(t.Context(), b, []string{key}); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatal("foreign key accepted", err)
	}
	if err := s.ValidateKeys(t.Context(), a, []string{"r:user_" + id}); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatal("wrong type accepted", err)
	}
	for _, change := range []struct {
		owner, body string
		status      int
	}{{b, `{"revision":1,"payload":{"ti":"stolen"}}`, 404}, {a, `{"revision":1,"payload":{"t":"/public.png"}}`, 400}, {a, `{"revision":9,"payload":{"ti":"stale"}}`, 409}, {a, `{"revision":1,"payload":{"ti":"my dress","en":"linen dress"}}`, 200}} {
		if reply := call(router, "PUT", path, change.owner, []byte(change.body), "application/json", false); reply.Code != change.status {
			t.Fatalf("edit: %d %s", reply.Code, reply.Body)
		}
	}
	reply := call(router, "DELETE", path, a, []byte(`{"revision":2}`), "application/json", false)
	if reply.Code != 200 {
		t.Fatal(reply.Body)
	}
	if reply = call(router, "GET", path+"/media/o", a, nil, "", false); reply.Code != 404 {
		t.Fatal("removed image accessible")
	}
	if reply = call(router, "GET", "/api/admin/user-materials/"+id+"/media/o", "", nil, "", true); reply.Code != 200 {
		t.Fatal("admin lost retained original", reply.Body)
	}
	if reply = call(router, "GET", "/api/admin/user-materials?state=removed", "", nil, "", true); reply.Code != 200 || !strings.Contains(reply.Body.String(), id) {
		t.Fatal("removed row missing in admin", reply.Body)
	}
	if reply = call(router, "GET", "/api/app/me/materials", a, nil, "", false); reply.Code != 200 || strings.Contains(reply.Body.String(), id) {
		t.Fatal("removed row visible to user", reply.Body)
	}
}

func TestPrivatePoseUsesExistingAngleShape(t *testing.T) {
	s, router, a, b := testService(t)
	body, ct := uploadBody(t, pngData(t, 20, 30))
	body = bytes.Replace(body, []byte("\r\n\r\ncostume\r\n"), []byte("\r\n\r\npose\r\n"), 1)
	w := call(router, "POST", "/api/app/me/materials", a, body, ct, false)
	if w.Code != 200 {
		t.Fatalf("pose upload: %d %s", w.Code, w.Body)
	}
	var result struct {
		Data struct {
			ID      string
			Type    string
			Payload map[string]any
		}
	}
	if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	angles := result.Data.Payload["angles"].([]any)
	if result.Data.Type != "pose" || len(angles) != 1 || angles[0].(map[string]any)["i"] != result.Data.Payload["i"] {
		t.Fatal(result)
	}
	key := "p:user_" + result.Data.ID
	if err := s.ValidateKeys(t.Context(), a, []string{key}); err != nil {
		t.Fatal(err)
	}
	if err := s.ValidateKeys(t.Context(), b, []string{key}); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("cross owner: %v", err)
	}
	w = call(router, "GET", "/api/app/me/materials?type=pose", a, nil, "", false)
	if w.Code != 200 || !bytes.Contains(w.Body.Bytes(), []byte(result.Data.ID)) {
		t.Fatalf("pose filter: %s", w.Body)
	}
}
func TestAdminDisableOriginAndResolve(t *testing.T) {
	_, router, a, b := testService(t)
	id := uploadOne(t, router, a)
	adminPath := "/api/admin/user-materials/" + id + "/status"
	request := httptest.NewRequest("PUT", adminPath, strings.NewReader(`{"revision":1,"disabled":true}`))
	request.Header.Set("X-Test-Admin", "yes")
	reply := httptest.NewRecorder()
	router.ServeHTTP(reply, request)
	if reply.Code != 403 {
		t.Fatal("cross origin status change allowed")
	}
	if reply = call(router, "PUT", adminPath, "", []byte(`{"revision":1,"disabled":true}`), "application/json", false); reply.Code != 403 {
		t.Fatal("member could disable")
	}
	if reply = call(router, "PUT", adminPath, "", []byte(`{"revision":1,"disabled":true}`), "application/json", true); reply.Code != 200 {
		t.Fatal(reply.Body)
	}
	if reply = call(router, "GET", "/api/app/me/materials/"+id+"/media/m", a, nil, "", false); reply.Code != 404 {
		t.Fatal("disabled image accessible")
	}
	for _, owner := range []string{a, b} {
		reply = call(router, "POST", "/api/app/me/materials/resolve", owner, []byte(`{"keys":["c:user_`+id+`"]}`), "application/json", false)
		if reply.Code != 200 || strings.Contains(reply.Body.String(), id) {
			t.Fatal("resolve leaked disabled/foreign row", reply.Body)
		}
	}
	if reply = call(router, "PUT", adminPath, "", []byte(`{"revision":2,"disabled":false}`), "application/json", true); reply.Code != 200 {
		t.Fatal(reply.Body)
	}
	if reply = call(router, "GET", "/api/app/me/materials/"+id+"/media/m", a, nil, "", false); reply.Code != 200 {
		t.Fatal("reenabled image inaccessible")
	}
}
func TestUploadFailureLeavesNoVisibleFiles(t *testing.T) {
	s, router, a, _ := testService(t)
	s.Prepare = func(context.Context, string, []byte) (map[string]string, int, int, error) {
		return nil, 0, 0, errors.New("encoder failed")
	}
	body, contentType := uploadBody(t, pngData(t, 2, 3))
	reply := call(router, "POST", "/api/app/me/materials", a, body, contentType, false)
	if reply.Code != 400 || !strings.Contains(reply.Body.String(), "encoder failed") {
		t.Fatal(reply.Body)
	}
	entries, err := os.ReadDir(s.Root)
	if err != nil || len(entries) != 0 {
		t.Fatal("failed upload left files", entries, err)
	}
	var count int64
	if err = s.DB.Model(&Material{}).Count(&count).Error; err != nil {
		t.Fatal(err)
	}
	if count != 0 {
		t.Fatal("failed upload created row")
	}
	s.Prepare = prepareImages
	if err = s.DB.Migrator().DropTable(&Material{}); err != nil {
		t.Fatal(err)
	}
	reply = call(router, "POST", "/api/app/me/materials", a, body, contentType, false)
	if reply.Code != 503 {
		t.Fatal("database failure hidden", reply.Body)
	}
	entries, err = os.ReadDir(s.Root)
	if err != nil || len(entries) != 0 {
		t.Fatal("database failure retained files", err, entries)
	}
}
func TestImageFormatsDimensionsAndAlpha(t *testing.T) {
	data := pngData(t, 400, 800)
	dir := t.TempDir()
	files, w, h, err := prepareImages(t.Context(), dir, data)
	if err != nil || w != 400 || h != 800 {
		t.Fatal(w, h, err)
	}
	for tier, want := range map[string]image.Point{"t": {225, 450}, "m": {400, 800}, "i": {400, 800}} {
		file, err := os.Open(filepath.Join(dir, files[tier]))
		if err != nil {
			t.Fatal(err)
		}
		img, format, err := image.Decode(file)
		file.Close()
		if err != nil || format != "webp" || img.Bounds().Size() != want {
			t.Fatal("bad webp tier", tier, format, err)
		}
		if tier == "m" {
			_, _, _, alpha := img.At(0, 0).RGBA()
			if alpha == 65535 {
				t.Fatal("alpha flattened")
			}
		}
	}
	for _, data := range [][]byte{[]byte("not an image"), nil, append([]byte("GIF89a"), make([]byte, 20)...), pngData(t, 2, 2)[:20]} {
		if _, _, _, err := prepareImages(t.Context(), t.TempDir(), data); err == nil {
			t.Fatal("invalid upload accepted")
		}
	}
	var jpg bytes.Buffer
	if err := jpeg.Encode(&jpg, image.NewNRGBA(image.Rect(0, 0, 30, 20)), nil); err != nil {
		t.Fatal(err)
	}
	// Minimal EXIF little-endian TIFF, orientation 6 (rotate 90 degrees).
	exif := []byte{'E', 'x', 'i', 'f', 0, 0, 'I', 'I', 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0}
	rotated := append([]byte{}, jpg.Bytes()[:2]...)
	rotated = append(rotated, 0xff, 0xe1, 0, byte(len(exif)+2))
	rotated = append(rotated, exif...)
	rotated = append(rotated, jpg.Bytes()[2:]...)
	if _, w, h, err = prepareImages(t.Context(), t.TempDir(), rotated); err != nil || w != 20 || h != 30 {
		t.Fatal("EXIF not rotated", w, h, err)
	}
	webpData, err := os.ReadFile(filepath.Join(dir, files["m"]))
	if err != nil {
		t.Fatal(err)
	}
	if _, _, _, err = prepareImages(t.Context(), t.TempDir(), webpData); err != nil {
		t.Fatal("webp input unsupported", err)
	}
	original, err := os.ReadFile(filepath.Join(dir, files["o"]))
	if err != nil || !bytes.Equal(original, data) {
		t.Fatal("original changed")
	}
}

func TestUploadBoundariesAndStorageFailures(t *testing.T) {
	s, router, a, _ := testService(t)
	oversized := pngData(t, 2, 2)
	binary.BigEndian.PutUint32(oversized[16:20], 100_000_001)
	binary.BigEndian.PutUint32(oversized[20:24], 1)
	binary.BigEndian.PutUint32(oversized[29:33], crc32.ChecksumIEEE(oversized[12:29]))
	if _, _, _, err := prepareImages(t.Context(), t.TempDir(), oversized); err == nil || !strings.Contains(err.Error(), "100") {
		t.Fatal("pixel limit not enforced", err)
	}
	if _, _, _, err := prepareImages(t.Context(), t.TempDir(), make([]byte, maxImageBytes+1)); err == nil {
		t.Fatal("byte limit not enforced")
	}
	s.AllowUpload = func(context.Context, string) error { return errors.New("Redis offline") }
	body, ct := uploadBody(t, pngData(t, 3, 4))
	if reply := call(router, "POST", "/api/app/me/materials", a, body, ct, false); reply.Code != 503 {
		t.Fatal("limit service failure must be explicit", reply.Body)
	}
	s.AllowUpload = func(context.Context, string) error { return ErrUploadLimited }
	if reply := call(router, "POST", "/api/app/me/materials", a, body, ct, false); reply.Code != 429 {
		t.Fatal("rate limit not enforced", reply.Body)
	}
	s.AllowUpload = nil
	s.conversion <- struct{}{}
	if reply := call(router, "POST", "/api/app/me/materials", a, body, ct, false); reply.Code != 429 {
		t.Fatal("concurrent conversion allowed", reply.Body)
	}
	<-s.conversion
	if err := os.WriteFile(s.Root, []byte("not a directory"), 0600); err != nil {
		t.Fatal(err)
	}
	if reply := call(router, "POST", "/api/app/me/materials", a, body, ct, false); reply.Code != 503 {
		t.Fatal("disk failure hidden", reply.Body)
	}
}
