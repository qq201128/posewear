package accounts

import (
	"testing"
	"time"
)

func TestLinuxDOBindingAndRepeatLoginPreserveIdentityAndApprovals(t *testing.T) {
	s := linuxDOTestService(t)
	if err := s.DB.Create(&LinuxDOSettings{ID: 1, Enabled: true, Revision: 1}).Error; err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	member := Member{ID: "approved-local", Username: "original_user", Name: "Original", Enabled: true, PasswordHash: "existing", RegistrationIP: "192.0.2.1", AdultStatus: "approved", AdultConfirmedAt: &now, AdultReviewedAt: &now, AdultReviewedBy: 7}
	if err := s.DB.Create(&member).Error; err != nil {
		t.Fatal(err)
	}
	state := DefaultState()
	state.Preferences.Adult = true
	stamp := now.UnixMilli()
	state.Preferences.AgeConfirmedAt = &stamp
	state.Favorites = []string{"p:pose"}
	if err := s.DB.Create(&Personal{UserID: member.ID, State: marshal(state), Revision: 5}).Error; err != nil {
		t.Fatal(err)
	}
	identity := linuxDOUser{ID: 1234, Username: "original_user", Name: "Remote"}
	bound, err := s.resolveLinuxDOMember(t.Context(), linuxDOState{Revision: 1, Bind: true, MemberID: member.ID}, identity)
	if err != nil || bound.ID != member.ID {
		t.Fatal("binding replaced identity", err, bound.ID)
	}
	if !adultApproved(bound) {
		t.Fatal("binding discarded prior adult approval")
	}
	if again, err := s.resolveLinuxDOMember(t.Context(), linuxDOState{Revision: 1, Bind: true, MemberID: member.ID}, identity); err != nil || again.ID != member.ID {
		t.Fatal("same-account repeated binding should remain successful", err)
	}
	for range 2 {
		logged, err := s.resolveLinuxDOMember(t.Context(), linuxDOState{Revision: 1, ClientIP: "192.0.2.99"}, identity)
		if err != nil || logged.ID != member.ID || !adultApproved(logged) || logged.RegistrationIP != "192.0.2.1" {
			t.Fatal("repeat login lost binding or approval", err, logged)
		}
	}
	var saved Personal
	if err := s.DB.First(&saved, "user_id = ?", member.ID).Error; err != nil || saved.Revision != 5 || saved.State != marshal(state) {
		t.Fatal("binding modified saved account state", err, saved)
	}
}

func TestLinuxDOBindingPreservesUnapprovedStates(t *testing.T) {
	for index, status := range []string{"none", "pending", "rejected"} {
		t.Run(status, func(t *testing.T) {
			s := linuxDOTestService(t)
			if err := s.DB.Create(&LinuxDOSettings{ID: 1, Enabled: true, Revision: 1}).Error; err != nil {
				t.Fatal(err)
			}
			m := Member{ID: "local-member", Username: "local_user", Enabled: true, AdultStatus: status}
			if err := s.DB.Create(&m).Error; err != nil {
				t.Fatal(err)
			}
			identity := linuxDOUser{ID: int64(index + 100), Username: "remote"}
			linked, err := s.resolveLinuxDOMember(t.Context(), linuxDOState{Revision: 1, Bind: true, MemberID: m.ID}, identity)
			if err != nil || linked.AdultStatus != status || adultApproved(linked) {
				t.Fatal("binding changed unapproved status", err, linked.AdultStatus)
			}
			logged, err := s.resolveLinuxDOMember(t.Context(), linuxDOState{Revision: 1}, identity)
			if err != nil || logged.ID != m.ID || logged.AdultStatus != status {
				t.Fatal("login lost original account status", err, logged)
			}
		})
	}
}
