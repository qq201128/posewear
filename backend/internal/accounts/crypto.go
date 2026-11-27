package accounts

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"golang.org/x/crypto/argon2"
)

const memory = 64 * 1024

func randomBytes(n int) ([]byte, error) { b := make([]byte, n); _, e := rand.Read(b); return b, e }
func HashPassword(password string) (string, error) {
	salt, e := randomBytes(16)
	if e != nil {
		return "", e
	}
	hash := argon2.IDKey([]byte(password), salt, 3, memory, 2, 32)
	return "$argon2id$v=19$m=65536,t=3,p=2$" + base64.RawStdEncoding.EncodeToString(salt) + "$" + base64.RawStdEncoding.EncodeToString(hash), nil
}
func CheckPassword(password, encoded string) bool {
	p := strings.Split(encoded, "$")
	if len(p) != 6 || p[1] != "argon2id" || p[2] != "v=19" {
		return false
	}
	params := strings.Split(p[3], ",")
	if len(params) != 3 {
		return false
	}
	values := make([]int, 3)
	for i, s := range params {
		v, e := strconv.Atoi(strings.SplitN(s, "=", 2)[len(strings.SplitN(s, "=", 2))-1])
		if e != nil {
			return false
		}
		values[i] = v
	}
	if values[0] != memory || values[1] != 3 || values[2] != 2 {
		return false
	}
	salt, e := base64.RawStdEncoding.DecodeString(p[4])
	if e != nil || len(salt) != 16 {
		return false
	}
	want, e := base64.RawStdEncoding.DecodeString(p[5])
	if e != nil || len(want) != 32 {
		return false
	}
	got := argon2.IDKey([]byte(password), salt, 3, memory, 2, 32)
	return subtle.ConstantTimeCompare(got, want) == 1
}
func aead(key []byte) (cipher.AEAD, error) {
	if len(key) != 32 {
		return nil, errors.New("API encryption key must contain 32 bytes")
	}
	b, e := aes.NewCipher(key)
	if e != nil {
		return nil, e
	}
	return cipher.NewGCM(b)
}
func Encrypt(key []byte, userID, plain string) (string, error) {
	if plain == "" {
		return "", nil
	}
	a, e := aead(key)
	if e != nil {
		return "", e
	}
	nonce, e := randomBytes(a.NonceSize())
	if e != nil {
		return "", e
	}
	return base64.StdEncoding.EncodeToString(a.Seal(nonce, nonce, []byte(plain), []byte(userID))), nil
}
func Decrypt(key []byte, userID, sealed string) (string, error) {
	if sealed == "" {
		return "", nil
	}
	a, e := aead(key)
	if e != nil {
		return "", e
	}
	data, e := base64.StdEncoding.DecodeString(sealed)
	if e != nil || len(data) < a.NonceSize() {
		return "", errors.New("invalid encrypted API key")
	}
	plain, e := a.Open(nil, data[:a.NonceSize()], data[a.NonceSize():], []byte(userID))
	if e != nil {
		return "", fmt.Errorf("API key decryption failed: %w", e)
	}
	return string(plain), nil
}
