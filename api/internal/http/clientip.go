package http

import (
	"net"
	"net/http"
	"strings"
)

// clientIP returns the address used for per-IP rate limits.
//
// With hops == 0 it is the TCP peer. Behind proxies, each trusted proxy
// appends the address it received the request from to X-Forwarded-For, so the
// client is the entry hops places from the right; anything further left could
// have been written by the client and is ignored. Vercel → Cloud Run is 2 hops.
func clientIP(r *http.Request, hops int) string {
	peer, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		peer = r.RemoteAddr
	}
	if hops <= 0 {
		return peer
	}
	var parts []string
	for _, h := range r.Header.Values("X-Forwarded-For") {
		for _, p := range strings.Split(h, ",") {
			if p = strings.TrimSpace(p); p != "" {
				parts = append(parts, p)
			}
		}
	}
	if len(parts) < hops {
		return peer
	}
	return parts[len(parts)-hops]
}
