package accounts

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"image"
	"image/png"
	"io"
	"net/http"
	"strings"
	"testing"
)

type freeTransport func(*http.Request) (*http.Response, error)

func (f freeTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func freePNG(t *testing.T) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 2, 2))); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}
func freeReply(status int, body string) *http.Response {
	return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(body)), Header: make(http.Header)}
}

func TestFreeUpstreamProtocolsAndImages(t *testing.T) {
	s := linuxDOTestService(t)
	fixture := freePNG(t)
	encoded, _ := json.Marshal(map[string]any{"data": []any{map[string]any{"b64_json": base64.StdEncoding.EncodeToString(fixture)}}})
	for _, protocol := range []string{"json", "edits"} {
		for _, references := range []bool{false, true} {
			t.Run(protocol+map[bool]string{true: "-references", false: "-text"}[references], func(t *testing.T) {
				cfg := FreeGenerationSettings{BaseURL: "https://relay.example", Model: "server-fixed-model", Protocol: protocol, ImageField: "image[]"}
				input := freeImageInput{Prompt: "draw a tree", Ratio: "2:3"}
				if references {
					input.Images = []freeImage{{Data: fixture, MIME: "image/png"}}
				}
				s.Config.FreeGenerationHTTPClient = &http.Client{Transport: freeTransport(func(req *http.Request) (*http.Response, error) {
					if req.Header.Get("Authorization") != "Bearer fixture-provider-key" {
						t.Fatal("missing auth")
					}
					if protocol == "edits" && references {
						if req.URL.Path != "/v1/images/edits" {
							t.Fatal(req.URL.Path)
						}
						if err := req.ParseMultipartForm(1 << 20); err != nil {
							t.Fatal(err)
						}
						if req.FormValue("model") != cfg.Model || req.FormValue("n") != "1" || req.FormValue("size") != "1024x1536" {
							t.Fatal(req.Form)
						}
						f, _, err := req.FormFile("image[]")
						if err != nil {
							t.Fatal(err)
						}
						defer f.Close()
						data, _ := io.ReadAll(f)
						if !bytes.Equal(data, fixture) {
							t.Fatal("reference changed")
						}
					} else {
						if req.URL.Path != "/v1/images/generations" {
							t.Fatal(req.URL.Path)
						}
						var body map[string]any
						if err := json.NewDecoder(req.Body).Decode(&body); err != nil {
							t.Fatal(err)
						}
						if body["model"] != cfg.Model || body["n"] != float64(1) || body["prompt"] != input.Prompt {
							t.Fatal(body)
						}
						if references && !strings.HasPrefix(body["image"].([]any)[0].(string), "data:image/png;base64,") {
							t.Fatal("missing images")
						}
					}
					return freeReply(200, string(encoded)), nil
				})}
				result, err := s.generateFreeImage(t.Context(), cfg, "fixture-provider-key", input)
				if err != nil || !bytes.Equal(result.Data, fixture) || result.MIME != "image/png" {
					t.Fatal(result.MIME, err)
				}
			})
		}
	}
}

func TestFreeUpstreamDownloadAndFailures(t *testing.T) {
	s := linuxDOTestService(t)
	pngData := freePNG(t)
	s.Config.FreeGenerationHTTPClient = &http.Client{Transport: freeTransport(func(r *http.Request) (*http.Response, error) {
		if r.URL.Host != "images.example" || r.Header.Get("Authorization") != "" {
			t.Fatal("image download credential leak")
		}
		return freeReply(200, string(pngData)), nil
	})}
	result, err := s.freeResultImage(t.Context(), []byte(`{"data":[{"url":"https://images.example/result.png?signature=fixture"}]}`))
	if err != nil || !bytes.Equal(result.Data, pngData) {
		t.Fatal(err)
	}
	for _, body := range []string{`{}`, `{"data":[]}`, `{"data":[{},{}]}`, `{"data":[{"b64_json":"invalid"}]}`, `{"data":[{"b64_json":"aGk="}]}`, `{"data":[{"url":"http://127.0.0.1/private"}]}`} {
		if _, err := s.freeResultImage(t.Context(), []byte(body)); err == nil {
			t.Fatal("accepted invalid response", body)
		}
	}
	s.Config.FreeGenerationHTTPClient.Transport = freeTransport(func(*http.Request) (*http.Response, error) {
		return freeReply(401, `{"error":{"message":"invalid secret-fixture"}}`), nil
	})
	cfg := FreeGenerationSettings{BaseURL: "https://relay.example/v1", Model: "test", Protocol: "json"}
	if _, err := s.generateFreeImage(t.Context(), cfg, "secret-fixture", freeImageInput{}); err == nil || strings.Contains(err.Error(), "secret-fixture") || !strings.Contains(err.Error(), "401") {
		t.Fatal("lost status or leaked key", err)
	}
	s.Config.FreeGenerationHTTPClient.Transport = freeTransport(func(*http.Request) (*http.Response, error) { return nil, context.DeadlineExceeded })
	if _, err := s.generateFreeImage(t.Context(), cfg, "secret-fixture", freeImageInput{}); err == nil || !strings.Contains(err.Error(), "超时") {
		t.Fatal(err)
	}
	if _, err := readFreeBounded(strings.NewReader("12345"), 4); err == nil {
		t.Fatal("no response size limit")
	}
}

func TestFreeTargetBoundaries(t *testing.T) {
	for _, base := range []string{"https://user:password@relay.example/v1", "http://127.0.0.1:8000", "http://[::1]", "https://relay.example/v1?key=x", "https://relay.example/#x"} {
		if _, err := freeAPIURL(base, "/images/generations"); err == nil {
			t.Fatal(base)
		}
	}
	for _, base := range []string{"https://relay.example", "https://relay.example/v1/"} {
		got, err := freeAPIURL(base, "/images/generations")
		if err != nil || got != "https://relay.example/v1/images/generations" {
			t.Fatal(got, err)
		}
	}
	if !errors.Is(newFreeImageClient().CheckRedirect(nil, nil), http.ErrUseLastResponse) {
		t.Fatal("redirects enabled")
	}
}
