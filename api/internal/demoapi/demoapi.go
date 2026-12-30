// Package demoapi is the whole API for one visitor, in memory: the same router,
// validation and rules engine as the server, without network or database. The
// demo in the browser runs it (SPEC §9.4, cmd/demo). It cannot reach the real
// API or its data.
package demoapi

import (
	"bytes"
	"context"
	"log/slog"
	"net/http"
	"strings"
	"time"

	apihttp "github.com/daksh1503/nokori/api/internal/http"
	"github.com/daksh1503/nokori/api/internal/memstore"
)

// demoTTL is as long as a demo on the server lasts.
const demoTTL = 24 * time.Hour

// API answers the requests of one visitor, one at a time.
type API struct {
	handler http.Handler
	now     time.Time
	cookie  *http.Cookie
}

// New returns an API without any data. POST /api/demo/session fills it.
func New() *API {
	a := &API{}
	now := func() time.Time { return a.now }
	a.handler = apihttp.NewRouter(apihttp.Deps{
		Logger: slog.New(slog.DiscardHandler), MaxBodyBytes: 1 << 20, Now: now,
		Store: memstore.New(now), SessionTTL: demoTTL, DemoTTL: demoTTL,
	})
	return a
}

// Do answers one request at the visitor's time now. It keeps the session
// cookie, as a browser would.
func (a *API) Do(now time.Time, method, path, body string) (status int, answer string) {
	a.now = now
	r, err := http.NewRequestWithContext(context.Background(), method, path, strings.NewReader(body))
	if err != nil {
		return http.StatusBadRequest, `{"error":{"code":"invalid_request","message":"The request is not valid."}}`
	}
	if body != "" {
		r.Header.Set("Content-Type", "application/json")
	}
	if a.cookie != nil {
		r.AddCookie(a.cookie)
	}
	w := &recorder{header: http.Header{}, status: http.StatusOK}
	a.handler.ServeHTTP(w, r)
	for _, line := range w.header.Values("Set-Cookie") {
		c, err := http.ParseSetCookie(line)
		if err != nil {
			continue
		}
		a.cookie = c
		if c.MaxAge < 0 {
			a.cookie = nil
		}
	}
	return w.status, w.body.String()
}

// recorder keeps an answer instead of sending it.
type recorder struct {
	header http.Header
	body   bytes.Buffer
	status int
}

func (w *recorder) Header() http.Header         { return w.header }
func (w *recorder) WriteHeader(status int)      { w.status = status }
func (w *recorder) Write(b []byte) (int, error) { return w.body.Write(b) }
