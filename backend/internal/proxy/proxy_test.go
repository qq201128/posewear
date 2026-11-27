package proxy

import (
	"net/netip"
	"testing"
)

func TestPrivateDestinations(t *testing.T) {
	for _, s := range []string{"127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.1", "169.254.169.254", "::1", "::ffff:127.0.0.1", "fc00::1", "100.64.0.1", "198.18.0.1"} {
		if PublicIP(netip.MustParseAddr(s)) {
			t.Fatal(s)
		}
	}
	if !PublicIP(netip.MustParseAddr("8.8.8.8")) {
		t.Fatal("public")
	}
}
func TestTargetRules(t *testing.T) {
	for _, s := range []string{"http://api.openai.com/v1/images/generations", "https://api.openai.com:444/v1/images/generations", "http://localhost/admin", "https://a:password@example.com/v1/images/edits", "http://127.0.0.1:8000/v1/images/generations"} {
		if _, e := ValidateTarget(s, false, true); e == nil {
			t.Fatal(s)
		}
	}
	for _, s := range []string{"https://api.openai.com/v1/images/edits", "http://example.com:8081/v1/images/generations"} {
		if _, e := ValidateTarget(s, false, true); e != nil {
			t.Fatal(s, e)
		}
	}
}
