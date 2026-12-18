package http

import (
	"net/http"
	"regexp"
)

// securityHeaders sets headers that suit a JSON API: no MIME sniffing, no
// framing, no caching of personal data, no referrer leaks, HTTPS only.
// Endpoints that need caching (the .ics feeds) override Cache-Control.
func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cache-Control", "no-store")
		h.Set("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
		next.ServeHTTP(w, r)
	})
}

// validRequestID matches the request IDs we accept from clients.
var validRequestID = regexp.MustCompile(`^[A-Za-z0-9._-]{1,64}$`)

// sanitizeRequestID drops a client-supplied X-Request-Id that is too long or
// has unexpected characters, so chi's RequestID middleware generates its own
// and clients can't fill the logs with junk.
func sanitizeRequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if id := r.Header.Get("X-Request-Id"); id != "" && !validRequestID.MatchString(id) {
			r.Header.Del("X-Request-Id")
		}
		next.ServeHTTP(w, r)
	})
}
