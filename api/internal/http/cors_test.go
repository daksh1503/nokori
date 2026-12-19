package http

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestCORS(t *testing.T) {
	h := NewRouter(Deps{
		Logger: slog.New(slog.NewTextHandler(io.Discard, nil)), Now: time.Now, WebOrigin: "http://localhost:3000",
	})
	tests := []struct {
		name       string
		method     string
		origin     string
		preflight  bool
		wantStatus int
		wantAllow  string
	}{
		{"same-origin request has no CORS headers", http.MethodGet, "", false, http.StatusOK, ""},
		{"allowed origin", http.MethodGet, "http://localhost:3000", false, http.StatusOK, "http://localhost:3000"},
		{"allowed preflight", http.MethodOptions, "http://localhost:3000", true, http.StatusNoContent, "http://localhost:3000"},
		{"other origin gets no allow header", http.MethodGet, "https://evil.example", false, http.StatusOK, ""},
		{"other origin preflight refused", http.MethodOptions, "https://evil.example", true, http.StatusForbidden, ""},
		{"lookalike origin refused", http.MethodOptions, "http://localhost:3000.evil.example", true, http.StatusForbidden, ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(tt.method, "/healthz", nil)
			if tt.origin != "" {
				req.Header.Set("Origin", tt.origin)
			}
			if tt.preflight {
				req.Header.Set("Access-Control-Request-Method", http.MethodPost)
			}
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, req)
			if rec.Code != tt.wantStatus {
				t.Errorf("status = %d, want %d", rec.Code, tt.wantStatus)
			}
			if got := rec.Header().Get("Access-Control-Allow-Origin"); got != tt.wantAllow {
				t.Errorf("allow origin = %q, want %q", got, tt.wantAllow)
			}
			if tt.wantAllow != "" && rec.Header().Get("Access-Control-Allow-Credentials") != "true" {
				t.Error("credentials not allowed")
			}
		})
	}
}

func TestClientIP(t *testing.T) {
	tests := []struct {
		name string
		xff  []string
		hops int
		want string
	}{
		{"no proxies uses the peer", []string{"203.0.113.9"}, 0, "192.0.2.1"},
		{"one proxy", []string{"203.0.113.9"}, 1, "203.0.113.9"},
		{"vercel then cloud run (2 hops)", []string{"203.0.113.9, 76.76.21.1"}, 2, "203.0.113.9"},
		{"spoofed entries on the left are ignored", []string{"6.6.6.6, 203.0.113.9, 76.76.21.1"}, 2, "203.0.113.9"},
		{"split across headers", []string{"203.0.113.9", "76.76.21.1"}, 2, "203.0.113.9"},
		{"fewer entries than hops falls back to the peer", []string{"203.0.113.9"}, 2, "192.0.2.1"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := httptest.NewRequest(http.MethodGet, "/", nil)
			r.RemoteAddr = "192.0.2.1:5555"
			for _, v := range tt.xff {
				r.Header.Add("X-Forwarded-For", v)
			}
			if got := clientIP(r, tt.hops); got != tt.want {
				t.Errorf("clientIP = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestUUIDRoundTrip(t *testing.T) {
	const s = "0f766e00-c241-4c0c-9d2a-0123456789ab"
	u, ok := parseUUID(s)
	if !ok || uuidString(u) != s {
		t.Errorf("round trip = %q, %v", uuidString(u), ok)
	}
	for _, bad := range []string{"", "nope", "0f766e00-c241-4c0c-9d2a-0123456789", "../../etc"} {
		if _, ok := parseUUID(bad); ok {
			t.Errorf("parseUUID(%q) accepted", bad)
		}
	}
}
