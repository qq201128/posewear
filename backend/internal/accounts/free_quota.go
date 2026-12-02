package accounts

import (
	"context"
	"errors"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const freeRequestTimeout = 3 * time.Minute
const freeReservationTTL = 5 * time.Minute

var freeDayZone = time.FixedZone("Asia/Shanghai", 8*60*60)
var errFreeExhausted = errors.New("今日免费额度已用完，请明日再试或切换自有服务")
var errFreeDuplicate = errors.New("此生成请求已提交，请刷新额度后重试")
var errFreeExpired = errors.New("生成额度预占已过期，请重新生成")

type FreeGenerationUsage struct {
	UserID   string `gorm:"type:char(36);primaryKey"`
	Day      string `gorm:"type:char(10);primaryKey"`
	Used     int
	Reserved int
}

func (FreeGenerationUsage) TableName() string { return "pw_free_generation_usage" }

type FreeGenerationRequest struct {
	UserID    string    `gorm:"type:char(36);primaryKey;index:idx_free_pending,priority:1"`
	RequestID string    `gorm:"type:char(36);primaryKey"`
	Day       string    `gorm:"type:char(10);index:idx_free_pending,priority:2"`
	Status    string    `gorm:"size:16;index:idx_free_pending,priority:3"`
	ExpiresAt time.Time `gorm:"index:idx_free_pending,priority:4"`
	CreatedAt time.Time
}

func (FreeGenerationRequest) TableName() string { return "pw_free_generation_requests" }

func (s *Service) freeNow() time.Time {
	if s.Config.FreeGenerationNow != nil {
		return s.Config.FreeGenerationNow()
	}
	return time.Now()
}

func freeDay(now time.Time) (string, time.Time) {
	local := now.In(freeDayZone)
	reset := time.Date(local.Year(), local.Month(), local.Day()+1, 0, 0, 0, 0, freeDayZone)
	return local.Format("2006-01-02"), reset
}

// Every quota mutation locks the daily row first, including expiry and settlement.
func lockFreeUsage(tx *gorm.DB, userID, day string, now time.Time) (FreeGenerationUsage, error) {
	row := FreeGenerationUsage{UserID: userID, Day: day}
	if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&row).Error; err != nil {
		return row, err
	}
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&row, "user_id = ? AND day = ?", userID, day).Error; err != nil {
		return row, err
	}
	expired := tx.Model(&FreeGenerationRequest{}).Where("user_id = ? AND day = ? AND status = ? AND expires_at <= ?", userID, day, "pending", now).Update("status", "expired")
	if expired.Error != nil {
		return row, expired.Error
	}
	if expired.RowsAffected > 0 {
		row.Reserved -= int(expired.RowsAffected)
		if row.Reserved < 0 {
			return row, errors.New("free generation reservation count inconsistent")
		}
		if err := tx.Save(&row).Error; err != nil {
			return row, err
		}
	}
	return row, nil
}

func (s *Service) freeUsage(ctx context.Context, userID string) (FreeGenerationUsage, time.Time, error) {
	now := s.freeNow()
	day, reset := freeDay(now)
	var row FreeGenerationUsage
	err := s.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var err error
		row, err = lockFreeUsage(tx, userID, day, now)
		return err
	})
	return row, reset, err
}

func (s *Service) reserveFree(ctx context.Context, userID, requestID string, limit int) (FreeGenerationRequest, error) {
	now := s.freeNow()
	day, _ := freeDay(now)
	request := FreeGenerationRequest{UserID: userID, RequestID: requestID, Day: day, Status: "pending", ExpiresAt: now.Add(freeReservationTTL), CreatedAt: now}
	err := s.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		row, err := lockFreeUsage(tx, userID, day, now)
		if err != nil {
			return err
		}
		var count int64
		if err = tx.Model(&FreeGenerationRequest{}).Where("user_id = ? AND request_id = ?", userID, requestID).Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			return errFreeDuplicate
		}
		if row.Used+row.Reserved >= limit {
			return errFreeExhausted
		}
		if err = tx.Create(&request).Error; err != nil {
			return err
		}
		return tx.Model(&row).Update("reserved", row.Reserved+1).Error
	})
	return request, err
}

func (s *Service) finishFree(ctx context.Context, request FreeGenerationRequest, success bool) error {
	return s.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		row, err := lockFreeUsage(tx, request.UserID, request.Day, s.freeNow())
		if err != nil {
			return err
		}
		var saved FreeGenerationRequest
		if err = tx.First(&saved, "user_id = ? AND request_id = ?", request.UserID, request.RequestID).Error; err != nil {
			return err
		}
		if saved.Status != "pending" {
			return errFreeExpired
		}
		if row.Reserved <= 0 {
			return errors.New("free generation reservation count inconsistent")
		}
		row.Reserved--
		status := "failed"
		if success {
			row.Used++
			status = "succeeded"
		}
		if err = tx.Save(&row).Error; err != nil {
			return err
		}
		return tx.Model(&saved).Update("status", status).Error
	})
}
