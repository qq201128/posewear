package accounts

import (
	"encoding/json"
	"time"
)

type Member struct {
	ID               string     `json:"id" gorm:"type:char(36);primaryKey"`
	Username         string     `json:"username" gorm:"size:30;uniqueIndex"`
	Name             string     `json:"name" gorm:"size:80"`
	PasswordHash     string     `json:"-" gorm:"size:256"`
	LinuxDOID        *int64     `json:"-" gorm:"column:linuxdo_id;uniqueIndex"`
	LinuxDOUsername  string     `json:"-" gorm:"column:linuxdo_username;size:100"`
	Enabled          bool       `json:"enabled"`
	SessionVersion   uint64     `json:"-"`
	CreatedAt        time.Time  `json:"createdAt" gorm:"index"`
	RegistrationIP   string     `json:"-" gorm:"size:45;index"`
	LastLoginIP      string     `json:"-" gorm:"size:45;index"`
	LastLoginAt      *time.Time `json:"-" gorm:"index"`
	LoginCount       uint64     `json:"-" gorm:"not null;default:0"`
	AdultStatus      string     `json:"adultStatus" gorm:"size:16;not null;default:none"`
	AdultRequestedAt *time.Time `json:"adultRequestedAt"`
	AdultConfirmedAt *time.Time `json:"-"`
	AdultReviewedAt  *time.Time `json:"adultReviewedAt"`
	AdultReviewedBy  uint       `json:"adultReviewedBy"`
	AdultReviewNote  string     `json:"adultReviewNote" gorm:"size:500"`
}

func (Member) TableName() string { return "pw_members" }

type Personal struct {
	UserID   string `gorm:"type:char(36);primaryKey"`
	State    string `gorm:"type:longtext"`
	Revision uint64
}

func (Personal) TableName() string { return "pw_personal_state" }

type APIConfig struct {
	UserID       string `gorm:"type:char(36);primaryKey"`
	Metadata     string `gorm:"type:text"`
	EncryptedKey string `json:"-" gorm:"type:text"`
	Revision     uint64
}

func (APIConfig) TableName() string { return "pw_api_config" }

type Preferences struct {
	Theme          string `json:"theme"`
	UILocale       string `json:"uiLocale"`
	Lang           string `json:"lang"`
	TL             string `json:"tl"`
	CopyRefs       bool   `json:"copyRefs"`
	Adult          bool   `json:"adult"`
	AgeConfirmedAt *int64 `json:"ageConfirmedAt"`
}
type Reference struct {
	K  string `json:"k"`
	AI int    `json:"ai"`
}
type State struct {
	Favorites   []string    `json:"favorites"`
	References  []Reference `json:"references"`
	Preferences Preferences `json:"preferences"`
}
type Provider struct {
	Prov  string  `json:"prov"`
	Base  string  `json:"base"`
	Model string  `json:"model"`
	Field string  `json:"field"`
	Proto string  `json:"proto"`
	Proxy bool    `json:"proxy"`
	Key   *string `json:"key,omitempty"`
}

func DefaultState() State {
	return State{Favorites: []string{}, References: []Reference{}, Preferences: Preferences{Theme: "system", UILocale: "zh", Lang: "zh", TL: "zh", CopyRefs: true}}
}
func DefaultProvider() Provider { return Provider{Prov: "openai", Field: "image[]", Proto: "edits"} }
func safeMember(m Member) map[string]any {
	return map[string]any{"id": m.ID, "username": m.Username, "name": m.Name, "createdAt": m.CreatedAt,
		"hasPassword": m.PasswordHash != "", "linuxdo": map[string]any{"bound": m.LinuxDOID != nil, "username": m.LinuxDOUsername},
		"adultAccess": map[string]any{"status": adultStatus(m), "requestedAt": m.AdultRequestedAt, "reviewedAt": m.AdultReviewedAt}}
}
func marshal(v any) string { b, _ := json.Marshal(v); return string(b) }
