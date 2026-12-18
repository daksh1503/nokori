package http

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

func TestSecurityHeaders(t *testing.T) {
	want := map[string]string{
		"X-Content-Type-Options":    "nosniff",
		"X-Frame-Options":           "DENY",
		"Content-Security-Policy":   "default-src 'none'; frame-ancestors 'none'",
		"Referrer-Policy":           "no-referrer",
		"Cache-Control":             "no-store",
		"Strict-Transport-Security": "max-age=63072000; includeSubDomains",
	}
	// Headers must be present on success, 404 and 405 alike.
	for _, tc := range []struct{ method, path string }{
		{http.MethodGet, "/healthz"},
		{http.MethodGet, "/nope"},
		{http.MethodPost, "/healthz"},
	} {
		t.Run(tc.method+" "+tc.path, func(t *testing.T) {
			rec := httptest.NewRecorder()
			testRouter(t).ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, nil))
			for k, v := range want {
				if got := rec.Header().Get(k); got != v {
					t.Errorf("%s = %q, want %q", k, got, v)
				}
			}
		})
	}
}

func TestSanitizeRequestID(t *testing.T) {
	tests := []struct {
		name     string
		incoming string
		keep     bool
	}{
		{name: "none", incoming: "", keep: false},
		{name: "simple", incoming: "abc-123_x.y", keep: true},
		{name: "exactly 64 chars", incoming: strings.Repeat("a", 64), keep: true},
		{name: "65 chars", incoming: strings.Repeat("a", 65), keep: false},
		{name: "spaces", incoming: "a b", keep: false},
		{name: "newline", incoming: "a\nb", keep: false},
		{name: "json breaker", incoming: `a","level":"ERROR`, keep: false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var got string
			h := sanitizeRequestID(middleware.RequestID(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
				got = middleware.GetReqID(r.Context())
			})))
			req := httptest.NewRequest(http.MethodGet, "/", nil)
			if tt.incoming != "" {
				req.Header["X-Request-Id"] = []string{tt.incoming}
			}
			h.ServeHTTP(httptest.NewRecorder(), req)
			if tt.keep && got != tt.incoming {
				t.Errorf("request id = %q, want client value %q", got, tt.incoming)
			}
			if !tt.keep && (got == tt.incoming || got == "") {
				t.Errorf("request id = %q, want a generated id", got)
			}
		})
	}
}

// The logger must record the route pattern, never the raw path, so secrets in
// paths (calendar feed tokens) never reach the logs.
func TestRequestLoggerLogsRoutePatternNotPath(t *testing.T) {
	const secret = "s3cr3t-feed-token"
	var buf bytes.Buffer
	r := chi.NewRouter()
	r.Use(requestLogger(slog.New(slog.NewJSONHandler(&buf, nil))))
	r.Get("/cal/{token}.ics", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })

	tests := []struct {
		name, path, wantRoute string
	}{
		{name: "matched", path: "/cal/" + secret + ".ics", wantRoute: "/cal/{token}.ics"},
		{name: "unmatched", path: "/other/" + secret, wantRoute: "unmatched"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			buf.Reset()
			r.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, tt.path, nil))
			if strings.Contains(buf.String(), secret) {
				t.Fatalf("log contains the secret: %s", buf.String())
			}
			var line map[string]any
			if err := json.Unmarshal(buf.Bytes(), &line); err != nil {
				t.Fatalf("decode log line: %v", err)
			}
			if line["route"] != tt.wantRoute {
				t.Errorf("route = %v, want %q", line["route"], tt.wantRoute)
			}
		})
	}
}
