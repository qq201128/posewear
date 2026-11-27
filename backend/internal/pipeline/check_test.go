package pipeline

import "testing"

func TestCSPChecksImageDirective(t *testing.T) {
	policy := `add_header Content-Security-Policy "default-src 'self'; img-src 'self' https://images.example; connect-src https://other.example" always;` + "\n"
	sources, e := allowedImages([]byte(policy))
	if e != nil {
		t.Fatal(e)
	}
	if !sources["https://images.example"] || sources["https://other.example"] {
		t.Fatal("non-image directive accepted")
	}
	if _, e = allowedImages([]byte("malformed header")); e == nil {
		t.Fatal("invalid CSP accepted")
	}
}
