package accounts

import (
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestFreeQuotaSettlementExpiryAndAccountIsolation(t *testing.T) {
	s := linuxDOTestService(t)
	now := time.Date(2026, 12, 2, 15, 58, 0, 0, time.UTC)
	s.Config.FreeGenerationNow = func() time.Time { return now }
	reserve := func(user string) FreeGenerationRequest {
		t.Helper()
		request, err := s.reserveFree(t.Context(), user, uuid.NewString(), 2)
		if err != nil {
			t.Fatal(err)
		}
		return request
	}
	a, b := reserve("alice"), reserve("alice")
	if _, err := s.reserveFree(t.Context(), "alice", uuid.NewString(), 2); !errors.Is(err, errFreeExhausted) {
		t.Fatal("over-reservation", err)
	}
	if _, err := s.reserveFree(t.Context(), "alice", a.RequestID, 2); !errors.Is(err, errFreeDuplicate) {
		t.Fatal("duplicate", err)
	}
	other := reserve("bob")
	if err := s.finishFree(t.Context(), a, true); err != nil {
		t.Fatal(err)
	}
	if err := s.finishFree(t.Context(), a, true); !errors.Is(err, errFreeExpired) {
		t.Fatal("double settlement", err)
	}
	if err := s.finishFree(t.Context(), b, false); err != nil {
		t.Fatal(err)
	}
	usage, reset, err := s.freeUsage(t.Context(), "alice")
	if err != nil || usage.Used != 1 || usage.Reserved != 0 || reset.Format(time.RFC3339) != "2026-12-03T00:00:00+08:00" {
		t.Fatalf("usage/reset: %+v %v %v", usage, reset, err)
	}
	if err := s.finishFree(t.Context(), other, true); err != nil {
		t.Fatal(err)
	}
	stale := reserve("alice")
	now = now.Add(6 * time.Minute) // Cross midnight; settlement belongs to the original day.
	if err := s.finishFree(t.Context(), stale, true); !errors.Is(err, errFreeExpired) {
		t.Fatal("expired settled", err)
	}
	usage, _, err = s.freeUsage(t.Context(), "alice")
	if err != nil || usage.Used != 0 || usage.Reserved != 0 || usage.Day != "2026-12-03" {
		t.Fatalf("day reset %+v %v", usage, err)
	}
	late := reserve("alice")
	if err := s.finishFree(t.Context(), late, true); err != nil {
		t.Fatal(err)
	}
	if _, err := s.reserveFree(t.Context(), "alice", a.RequestID, 2); !errors.Is(err, errFreeDuplicate) {
		t.Fatal("replayed old day", err)
	}
}

func TestFreeQuotaRefundReclaimAndLimitChanges(t *testing.T) {
	s := linuxDOTestService(t)
	now := time.Date(2026, 12, 2, 9, 0, 0, 0, time.UTC)
	s.Config.FreeGenerationNow = func() time.Time { return now }
	first, err := s.reserveFree(t.Context(), "alice", uuid.NewString(), 1)
	if err != nil {
		t.Fatal(err)
	}
	now = now.Add(freeReservationTTL)
	usage, _, err := s.freeUsage(t.Context(), "alice")
	if err != nil || usage.Reserved != 0 {
		t.Fatal("expiry not reclaimed", usage, err)
	}
	if err := s.finishFree(t.Context(), first, false); !errors.Is(err, errFreeExpired) {
		t.Fatal(err)
	}
	next, err := s.reserveFree(t.Context(), "alice", uuid.NewString(), 1)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.finishFree(t.Context(), next, false); err != nil {
		t.Fatal(err)
	}
	final, err := s.reserveFree(t.Context(), "alice", uuid.NewString(), 1)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.finishFree(t.Context(), final, true); err != nil {
		t.Fatal(err)
	}
	if _, err := s.reserveFree(t.Context(), "alice", uuid.NewString(), 1); !errors.Is(err, errFreeExhausted) {
		t.Fatal(err)
	}
	extra, err := s.reserveFree(t.Context(), "alice", uuid.NewString(), 2)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.finishFree(t.Context(), extra, true); err != nil {
		t.Fatal(err)
	}
	usage, _, err = s.freeUsage(t.Context(), "alice")
	if err != nil || usage.Used != 2 {
		t.Fatal("limit change reset usage", usage, err)
	}
}
