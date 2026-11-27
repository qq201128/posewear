package system

import (
	"context"
	"crypto/subtle"
	"errors"
	"github.com/flipped-aurora/gin-vue-admin/server/global"
	"github.com/redis/go-redis/v9"
	"go.uber.org/zap"
	"time"
)

type sharedCaptchaStore struct{}

func (*sharedCaptchaStore) Set(id, value string) error {
	if global.GVA_REDIS == nil {
		return errors.New("captcha Redis is unavailable")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	return global.GVA_REDIS.Set(ctx, "pw:admin-captcha:"+id, value, 10*time.Minute).Err()
}
func (*sharedCaptchaStore) Get(id string, clear bool) string {
	if global.GVA_REDIS == nil {
		return ""
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	var value string
	var err error
	if clear {
		value, err = global.GVA_REDIS.GetDel(ctx, "pw:admin-captcha:"+id).Result()
	} else {
		value, err = global.GVA_REDIS.Get(ctx, "pw:admin-captcha:"+id).Result()
	}
	if err != nil && !errors.Is(err, redis.Nil) {
		global.GVA_LOG.Error("captcha storage unavailable", zap.Error(err))
	}
	return value
}
func (s *sharedCaptchaStore) Verify(id, answer string, clear bool) bool {
	value := s.Get(id, clear)
	return value != "" && subtle.ConstantTimeCompare([]byte(value), []byte(answer)) == 1
}
