//go:build integration

package generationhistory

import (
	"fmt"
	"os"
	"strings"
	"testing"

	"github.com/flipped-aurora/gin-vue-admin/server/internal/accounts"
	"github.com/gin-gonic/gin"
	mysqlDriver "github.com/go-sql-driver/mysql"
	"github.com/google/uuid"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func mysqlHistory(t *testing.T) (*Service, *gin.Engine, accounts.Member, accounts.Member) {
	t.Helper()
	dsn := os.Getenv("POSEWEAR_TEST_MYSQL_DSN")
	parsed, err := mysqlDriver.ParseDSN(dsn)
	if err != nil || !strings.HasPrefix(parsed.DBName, "posewear_test") {
		t.Fatal("integration requires POSEWEAR_TEST_MYSQL_DSN with a posewear_test* database")
	}
	db, err := gorm.Open(mysql.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	conn, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	s := New(db, t.TempDir())
	if err := db.AutoMigrate(&accounts.Member{}, &Record{}); err != nil {
		t.Fatal(err)
	}
	a := accounts.Member{ID: uuid.NewString(), Username: uuid.NewString()[:24], Enabled: true}
	b := accounts.Member{ID: uuid.NewString(), Username: uuid.NewString()[:24], Enabled: true}
	if err := db.Create(&[]accounts.Member{a, b}).Error; err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		for _, model := range []any{&Record{}, &accounts.Member{}} {
			key := "owner_id"
			if _, ok := model.(*accounts.Member); ok {
				key = "id"
			}
			if err := db.Where(key+" IN ?", []string{a.ID, b.ID}).Delete(model).Error; err != nil {
				t.Error(err)
			}
		}
	})
	gin.SetMode(gin.TestMode)
	r := gin.New()
	s.RegisterMember(r.Group("/api/app", func(c *gin.Context) {
		c.Set("member", accounts.Member{ID: c.GetHeader("X-Owner")})
	}))
	return s, r, a, b
}

func TestMySQLHistoryUpload(t *testing.T) {
	s, r, a, b := mysqlHistory(t)
	id := uuid.NewString()
	path := "/api/app/me/history/" + id
	body, ct := uploadBody(t, uuid.NewString(), 0, metadata, imageData(t))
	for i := 0; i < 2; i++ {
		w := call(r, "PUT", path, a.ID, ct, body)
		if w.Code != 200 || data(t, w)["revision"] != float64(1) {
			t.Fatalf("upload/retry %d: %d %s", i, w.Code, w.Body)
		}
		media := data(t, w)["media"].([]any)[0].(map[string]any)["url"].(string)
		if w := call(r, "GET", media, b.ID, "", nil); w.Code != 404 {
			t.Fatalf("cross-owner image: %d", w.Code)
		}
	}
	var count int64
	if err := s.DB.Model(&Record{}).Where("owner_id = ?", a.ID).Count(&count).Error; err != nil || count != 1 {
		t.Fatalf("committed history count %d: %v", count, err)
	}
	del := []byte(fmt.Sprintf(`{"revision":1,"operationId":%q,"t":12345.25}`, uuid.NewString()))
	if w := call(r, "DELETE", path, a.ID, "application/json", del); w.Code != 200 {
		t.Fatalf("delete: %d %s", w.Code, w.Body)
	}
	if w := call(r, "PUT", path, a.ID, ct, body); w.Code != 409 {
		t.Fatalf("stale upload: %d %s", w.Code, w.Body)
	}
}

func TestMySQLHistoryRetention(t *testing.T) {
	for _, size := range []int{0, recordLimit - 1, recordLimit, recordLimit + 3} {
		t.Run(fmt.Sprint(size), func(t *testing.T) {
			s, _, a, b := mysqlHistory(t)
			rows := []Record{{OwnerID: b.ID, ID: uuid.NewString(), T: 1, Revision: 7, Files: "{}"}}
			for i := 0; i < size; i++ {
				rows = append(rows, Record{OwnerID: a.ID, ID: fmt.Sprintf("00000000-0000-4000-8000-%012d", i), T: 50, Revision: 1, Metadata: "{}", Files: "{}"})
			}
			if err := s.DB.Create(&rows).Error; err != nil {
				t.Fatal(err)
			}
			next := Record{ID: uuid.NewString(), T: 100, OperationID: uuid.NewString(), Metadata: "{}", Files: "{}"}
			_, retired, err := s.mutate(t.Context(), a, next, 0)
			if err != nil {
				t.Fatal(err)
			}
			wantRetired := max(0, size+1-recordLimit)
			if len(retired) != wantRetired {
				t.Fatalf("retired %d, want %d", len(retired), wantRetired)
			}
			for i, old := range rows[1:] {
				var saved Record
				if err := s.DB.First(&saved, "owner_id = ? AND id = ?", a.ID, old.ID).Error; err != nil {
					t.Fatal(err)
				}
				deleted := i < wantRetired
				wantRevision := uint64(1)
				if deleted {
					wantRevision++
				}
				if saved.Deleted != deleted || saved.Revision != wantRevision || (deleted && (saved.Metadata != "" || saved.OperationID != "")) {
					t.Fatalf("retention order/tombstone %s: %#v", old.ID, saved)
				}
			}
			var other Record
			if err := s.DB.First(&other, "owner_id = ? AND id = ?", b.ID, rows[0].ID).Error; err != nil || other.Deleted || other.Revision != 7 {
				t.Fatalf("other owner modified: %#v %v", other, err)
			}
		})
	}
}
