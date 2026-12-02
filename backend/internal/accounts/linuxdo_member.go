package accounts

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func (s *Service) resolveLinuxDOMember(ctx context.Context, flow linuxDOState, identity linuxDOUser) (Member, error) {
	var member Member
	err := s.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		// Serialize completion with settings updates and other OAuth completions.
		var settings LinuxDOSettings
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&settings, "id = ?", 1).Error; err != nil {
			return err
		}
		if !settings.Enabled || settings.Revision != flow.Revision {
			return errLinuxDODisabled
		}
		var err error
		if flow.Bind {
			member, err = bindLinuxDOMember(tx, flow, identity)
		} else {
			member, err = loginLinuxDOMember(tx, identity, flow.ClientIP)
		}
		return err
	})
	return member, err
}

func bindLinuxDOMember(tx *gorm.DB, flow linuxDOState, identity linuxDOUser) (Member, error) {
	var member Member
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&member,
		"id = ? AND enabled = ? AND session_version = ?", flow.MemberID, true, flow.SessionVersion).Error; err != nil {
		return member, err
	}
	var count int64
	if err := tx.Model(&Member{}).Where("linuxdo_id = ?", identity.ID).Count(&count).Error; err != nil {
		return member, err
	}
	if member.LinuxDOID != nil && *member.LinuxDOID == identity.ID {
		member.LinuxDOUsername = identity.Username
		return member, tx.Model(&member).Update("linuxdo_username", identity.Username).Error
	}
	if member.LinuxDOID != nil || count != 0 {
		return member, errLinuxDOBinding
	}
	member.LinuxDOID, member.LinuxDOUsername = &identity.ID, identity.Username
	return member, tx.Save(&member).Error
}

func loginLinuxDOMember(tx *gorm.DB, identity linuxDOUser, ip string) (Member, error) {
	var member Member
	err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&member, "linuxdo_id = ?", identity.ID).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return member, err
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		id := uuid.NewString()
		member = Member{ID: id, Username: "ld_" + strings.ReplaceAll(id, "-", "")[:26], Name: identity.Name,
			LinuxDOID: &identity.ID, LinuxDOUsername: identity.Username, Enabled: true, RegistrationIP: ip}
		return member, tx.Create(&member).Error
	}
	if !member.Enabled {
		return member, errLinuxDOState
	}
	member.LinuxDOUsername = identity.Username
	return member, tx.Model(&member).Update("linuxdo_username", identity.Username).Error
}
