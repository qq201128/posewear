//go:build integration

package accounts

import (
	"bytes"
	"database/sql"
	"errors"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"

	mysqlDriver "github.com/go-sql-driver/mysql"
	"github.com/google/uuid"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func freeMySQLService(t *testing.T) *Service {
	t.Helper()
	cfg, err := mysqlDriver.ParseDSN(os.Getenv("POSEWEAR_TEST_MYSQL_DSN"))
	if err != nil || !strings.HasPrefix(cfg.DBName, "posewear_test") {
		t.Fatal("requires POSEWEAR_TEST_MYSQL_DSN with posewear_test* database")
	}
	// This test may initialize only its explicitly isolated test database.
	name := cfg.DBName
	if strings.ContainsAny(name, "`\\/'\"; ") {
		t.Fatal("invalid test database name")
	}
	cfg.DBName = ""
	admin, err := sql.Open("mysql", cfg.FormatDSN())
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close()
	if _, err = admin.ExecContext(t.Context(), "CREATE DATABASE IF NOT EXISTS `"+name+"`"); err != nil {
		t.Fatal(err)
	}
	cfg.DBName = name
	cfg.ParseTime = true
	db, err := gorm.Open(mysql.Open(cfg.FormatDSN()), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	connection, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = connection.Close() })
	s, err := New(db, nil, Config{Site: "http://posewear.test", EncryptionKey: bytes.Repeat([]byte{1}, 32)})
	if err != nil {
		t.Fatal(err)
	}
	if err = s.Migrate(t.Context()); err != nil {
		t.Fatal(err)
	}
	return s
}

func TestFreeQuotaRealMySQLConcurrency(t *testing.T) {
	s := freeMySQLService(t)
	user := uuid.NewString()
	t.Cleanup(func() {
		s.DB.Where("user_id = ?", user).Delete(&FreeGenerationRequest{})
		s.DB.Where("user_id = ?", user).Delete(&FreeGenerationUsage{})
	})
	var admitted, rejected atomic.Int32
	var workers sync.WaitGroup
	requests := make(chan FreeGenerationRequest, 32)
	for range 32 {
		workers.Go(func() {
			request, err := s.reserveFree(t.Context(), user, uuid.NewString(), 3)
			if err == nil {
				admitted.Add(1)
				requests <- request
			} else if errors.Is(err, errFreeExhausted) {
				rejected.Add(1)
			} else {
				t.Error(err)
			}
		})
	}
	workers.Wait()
	close(requests)
	if admitted.Load() != 3 || rejected.Load() != 29 {
		t.Fatalf("admitted=%d rejected=%d", admitted.Load(), rejected.Load())
	}
	i := 0
	for request := range requests {
		if err := s.finishFree(t.Context(), request, i != 0); err != nil {
			t.Fatal(err)
		}
		i++
	}
	usage, _, err := s.freeUsage(t.Context(), user)
	if err != nil || usage.Used != 2 || usage.Reserved != 0 {
		t.Fatal(usage, err)
	}
	if _, err = s.reserveFree(t.Context(), user, uuid.NewString(), 3); err != nil {
		t.Fatal("failed request did not refund", err)
	}
}
