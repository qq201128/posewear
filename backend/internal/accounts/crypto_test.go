package accounts

import (
	"bytes"
	"testing"
)

func TestPasswordsAndEncryption(t *testing.T) {
	hash, e := HashPassword("secret-pass")
	if e != nil {
		t.Fatal(e)
	}
	if !CheckPassword("secret-pass", hash) || CheckPassword("wrong", hash) || CheckPassword("x", "$invalid") {
		t.Fatal("password validation")
	}
	key := bytes.Repeat([]byte{7}, 32)
	sealed, e := Encrypt(key, "user-a", "provider-secret")
	if e != nil {
		t.Fatal(e)
	}
	plain, e := Decrypt(key, "user-a", sealed)
	if e != nil || plain != "provider-secret" {
		t.Fatal("roundtrip", e)
	}
	if _, e = Decrypt(key, "user-b", sealed); e == nil {
		t.Fatal("cross-user decryption")
	}
}
