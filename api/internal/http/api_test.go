package http

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/daksh1503/nokori/api/internal/auth"
	"github.com/daksh1503/nokori/api/internal/memstore"
	"github.com/daksh1503/nokori/api/internal/store"
	"github.com/daksh1503/nokori/api/internal/testdb"
)

var dbURL string

func TestMain(m *testing.M) { os.Exit(testdb.Main(m, &dbURL)) }

// fakeGoogle accepts "valid-<name>" as an ID token for <name>@example.com.
type fakeGoogle struct{}

func (fakeGoogle) Verify(_ context.Context, tok string) (auth.GoogleIdentity, error) {
	name, ok := strings.CutPrefix(tok, "valid-")
	if !ok {
		return auth.GoogleIdentity{}, auth.ErrInvalidIDToken
	}
	return auth.GoogleIdentity{Subject: "sub-" + name, Email: name + "@example.com", Name: name}, nil
}

// clock is a settable "now" shared by the router and the test.
type clock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *clock) now() time.Time { c.mu.Lock(); defer c.mu.Unlock(); return c.t }
func (c *clock) advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = c.t.Add(d)
}

type env struct {
	h     http.Handler
	clock *clock
	store store.Store
}

// inMemory makes newEnv use the store of the browser demo; see memory_test.go.
var inMemory bool

func newEnv(t *testing.T) *env {
	t.Helper()
	c := &clock{t: time.Now().Truncate(time.Second)}
	var s store.Store
	if inMemory {
		s = memstore.New(c.now)
	} else {
		s = openPostgres(t)
	}
	h := NewRouter(Deps{
		Logger: slog.New(slog.NewTextHandler(io.Discard, nil)), MaxBodyBytes: 1 << 20, Now: c.now,
		Store: s, Google: fakeGoogle{}, WebOrigin: "http://localhost:3000",
		SessionTTL: 30 * 24 * time.Hour, DemoTTL: 24 * time.Hour,
	})
	return &env{h: h, clock: c, store: s}
}

func openPostgres(t *testing.T) *store.Postgres {
	t.Helper()
	testdb.Require(t, dbURL)
	s, err := store.Open(context.Background(), dbURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(s.Close)
	if err := s.Migrate(); err != nil {
		t.Fatal(err)
	}
	return s
}

// client is one browser: it keeps the session cookie between requests.
type client struct {
	t      *testing.T
	e      *env
	cookie *http.Cookie
	ip     string
}

func (e *env) client(t *testing.T) *client { return &client{t: t, e: e, ip: "192.0.2.1:1234"} }

// signIn signs in as name through POST /api/auth/google.
func (e *env) signIn(t *testing.T, name string) *client {
	c := e.client(t)
	res := c.do(http.MethodPost, "/api/auth/google", map[string]string{"idToken": "valid-" + name})
	c.want(res, http.StatusOK)
	return c
}

func (c *client) do(method, path string, body any) *httptest.ResponseRecorder {
	c.t.Helper()
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			c.t.Fatal(err)
		}
		rd = bytes.NewReader(b)
	}
	req := httptest.NewRequest(method, path, rd)
	req.RemoteAddr = c.ip
	if method != http.MethodGet && method != http.MethodDelete {
		req.Header.Set("Content-Type", "application/json")
	}
	if c.cookie != nil {
		req.AddCookie(c.cookie)
	}
	rec := httptest.NewRecorder()
	c.e.h.ServeHTTP(rec, req)
	for _, ck := range rec.Result().Cookies() {
		if ck.Name == sessionCookie {
			if ck.MaxAge < 0 {
				c.cookie = nil
			} else {
				c.cookie = ck
			}
		}
	}
	return rec
}

func (c *client) want(res *httptest.ResponseRecorder, status int) {
	c.t.Helper()
	if res.Code != status {
		c.t.Fatalf("status = %d, want %d; body %s", res.Code, status, res.Body.String())
	}
}

// json decodes the response body into a map.
func decode(t *testing.T, res *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var m map[string]any
	if err := json.Unmarshal(res.Body.Bytes(), &m); err != nil {
		t.Fatalf("decode %q: %v", res.Body.String(), err)
	}
	return m
}

func obj(t *testing.T, res *httptest.ResponseRecorder, key string) map[string]any {
	t.Helper()
	m, ok := decode(t, res)[key].(map[string]any)
	if !ok {
		t.Fatalf("no %q object in %s", key, res.Body.String())
	}
	return m
}

func list(t *testing.T, res *httptest.ResponseRecorder, key string) []any {
	t.Helper()
	l, ok := decode(t, res)[key].([]any)
	if !ok {
		t.Fatalf("no %q list in %s", key, res.Body.String())
	}
	return l
}

func errCode(t *testing.T, res *httptest.ResponseRecorder) string {
	t.Helper()
	e, _ := decode(t, res)["error"].(map[string]any)
	code, _ := e["code"].(string)
	return code
}

// mkJob creates a job and returns its id.
func (c *client) mkJob(name string) string {
	res := c.do(http.MethodPost, "/api/jobs", map[string]any{"name": name, "color": "#0f766e", "hourlyWageYen": 1150})
	c.want(res, http.StatusCreated)
	return obj(c.t, res, "job")["id"].(string)
}

func (c *client) mkBranch(jobID, name string) string {
	res := c.do(http.MethodPost, "/api/jobs/"+jobID+"/branches", map[string]any{"name": name})
	c.want(res, http.StatusCreated)
	return obj(c.t, res, "branch")["id"].(string)
}

func (c *client) mkShift(body map[string]any) map[string]any {
	res := c.do(http.MethodPost, "/api/shifts", body)
	c.want(res, http.StatusCreated)
	return obj(c.t, res, "shift")
}

func TestSignInWithGoogle(t *testing.T) {
	e := newEnv(t)
	c := e.client(t)

	res := c.do(http.MethodPost, "/api/auth/google", map[string]string{"idToken": "valid-alice"})
	c.want(res, http.StatusOK)
	u := obj(t, res, "user")
	if u["email"] != "alice@example.com" || u["isDemo"] != false || u["permitStatus"] != "comprehensive" || u["timezone"] != "Asia/Tokyo" {
		t.Errorf("user = %v", u)
	}
	if strings.Contains(res.Body.String(), c.cookie.Value) {
		t.Error("session token leaked into the response body")
	}
	ck := c.cookie
	if !ck.HttpOnly || ck.SameSite != http.SameSiteLaxMode || ck.Path != "/" || ck.MaxAge != 30*24*3600 {
		t.Errorf("cookie = %+v", ck)
	}

	again := e.signIn(t, "alice")
	if obj(t, again.do(http.MethodGet, "/api/me", nil), "user")["id"] != u["id"] {
		t.Error("signing in twice created a second user")
	}
	limits := obj(t, c.do(http.MethodGet, "/api/settings/limits", nil), "limits")
	if limits["mode"] != "safe" || limits["safetyBufferMinutes"] != float64(90) || limits["minSafetyBufferMinutes"] != float64(30) {
		t.Errorf("default limits = %v", limits)
	}

	bad := e.client(t)
	res = bad.do(http.MethodPost, "/api/auth/google", map[string]string{"idToken": "forged"})
	bad.want(res, http.StatusUnauthorized)
	if errCode(t, res) != "invalid_id_token" {
		t.Errorf("code = %s", errCode(t, res))
	}
	bad.want(bad.do(http.MethodPost, "/api/auth/google", map[string]string{}), http.StatusBadRequest)
	bad.want(bad.do(http.MethodPost, "/api/auth/google", map[string]string{"idToken": "valid-x", "extra": "y"}), http.StatusBadRequest)
}

func TestGoogleSignInDisabled(t *testing.T) {
	e := newEnv(t)
	h := NewRouter(Deps{Logger: slog.New(slog.NewTextHandler(io.Discard, nil)), Now: e.clock.now, Store: e.store, SessionTTL: time.Hour, DemoTTL: time.Hour})
	c := &client{t: t, e: &env{h: h, clock: e.clock, store: e.store}, ip: "192.0.2.9:1"}
	res := c.do(http.MethodPost, "/api/auth/google", map[string]string{"idToken": "valid-alice"})
	c.want(res, http.StatusServiceUnavailable)
}

func TestSessions(t *testing.T) {
	e := newEnv(t)
	anon := e.client(t)
	anon.want(anon.do(http.MethodGet, "/api/me", nil), http.StatusUnauthorized)

	anon.cookie = &http.Cookie{Name: sessionCookie, Value: "not-a-token"}
	anon.want(anon.do(http.MethodGet, "/api/me", nil), http.StatusUnauthorized)
	tok, _, _ := auth.NewSessionToken()
	anon.cookie = &http.Cookie{Name: sessionCookie, Value: tok} // well formed but unknown
	anon.want(anon.do(http.MethodGet, "/api/me", nil), http.StatusUnauthorized)

	c := e.signIn(t, "bea")
	c.want(c.do(http.MethodGet, "/api/me", nil), http.StatusOK)

	t.Run("bearer header works like the cookie", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/me", nil)
		req.Header.Set("Authorization", "Bearer "+c.cookie.Value)
		rec := httptest.NewRecorder()
		e.h.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("status %d", rec.Code)
		}
	})

	t.Run("expires after the TTL", func(t *testing.T) {
		s := e.signIn(t, "cal")
		e.clock.advance(30*24*time.Hour - time.Second)
		s.want(s.do(http.MethodGet, "/api/me", nil), http.StatusOK)
		e.clock.advance(time.Second)
		s.want(s.do(http.MethodGet, "/api/me", nil), http.StatusUnauthorized)
		e.clock.advance(-30 * 24 * time.Hour)
	})

	t.Run("signing in deletes expired sessions", func(t *testing.T) {
		old := e.signIn(t, "dee")
		hash := auth.HashToken(old.cookie.Value)
		e.clock.advance(31 * 24 * time.Hour)
		defer e.clock.advance(-31 * 24 * time.Hour)
		e.signIn(t, "eli") // anyone signing in cleans up
		// Asked with an early clock, an expired session that is still stored would be found.
		_, err := e.store.GetSessionUser(context.Background(), store.GetSessionUserParams{TokenHash: hash})
		if !store.IsNotFound(err) {
			t.Errorf("expired session row is still there: %v", err)
		}
	})

	t.Run("logout ends the session", func(t *testing.T) {
		token := c.cookie.Value
		res := c.do(http.MethodPost, "/api/auth/logout", nil)
		c.want(res, http.StatusNoContent)
		if c.cookie != nil {
			t.Error("cookie not cleared")
		}
		c.cookie = &http.Cookie{Name: sessionCookie, Value: token}
		c.want(c.do(http.MethodGet, "/api/me", nil), http.StatusUnauthorized)
		c.want(c.do(http.MethodPost, "/api/auth/logout", nil), http.StatusNoContent) // idempotent
	})
}

func TestDemoSession(t *testing.T) {
	e := newEnv(t)
	d := e.client(t)
	res := d.do(http.MethodPost, "/api/demo/session", nil)
	d.want(res, http.StatusCreated)
	u := obj(t, res, "user")
	if u["isDemo"] != true || u["demoExpiresAt"] == nil || u["email"] != nil {
		t.Errorf("demo user = %v", u)
	}
	if d.cookie.MaxAge != 24*3600 {
		t.Errorf("demo cookie max age = %d", d.cookie.MaxAge)
	}

	jobs := list(t, d.do(http.MethodGet, "/api/jobs", nil), "jobs")
	if len(jobs) != 2 {
		t.Fatalf("demo jobs = %d", len(jobs))
	}
	// Both jobs are created in one transaction (same created_at), so find by name.
	for _, j := range jobs {
		job := j.(map[string]any)
		want := map[string]int{"Konbini": 2, "Ramen shop": 1}[job["name"].(string)]
		if n := len(list(t, d.do(http.MethodGet, "/api/jobs/"+job["id"].(string)+"/branches", nil), "branches")); n != want {
			t.Errorf("%s branches = %d, want %d", job["name"], n, want)
		}
	}
	today := e.clock.now().In(time.FixedZone("JST", 9*3600))
	from, to := today.AddDate(0, 0, -7).Format(time.DateOnly), today.AddDate(0, 0, 13).Format(time.DateOnly)
	if n := len(list(t, d.do(http.MethodGet, "/api/shifts?from="+from+"&to="+to, nil), "shifts")); n != 14 {
		t.Errorf("demo shifts = %d, want 14", n)
	}
	if n := len(list(t, d.do(http.MethodGet, "/api/vacations", nil), "vacations")); n != 1 {
		t.Errorf("demo vacations = %d", n)
	}

	t.Run("expired demos are deleted when a new one starts", func(t *testing.T) {
		e.clock.advance(25 * time.Hour)
		defer e.clock.advance(-25 * time.Hour)
		n := e.client(t)
		n.ip = "192.0.2.77:1"
		n.want(n.do(http.MethodPost, "/api/demo/session", nil), http.StatusCreated)
		uid, _ := parseUUID(u["id"].(string))
		if _, err := e.store.GetUser(context.Background(), uid); !store.IsNotFound(err) {
			t.Errorf("expired demo user still exists: %v", err)
		}
	})

	t.Run("rate limited per IP", func(t *testing.T) {
		r := e.client(t)
		r.ip = "198.51.100.5:1"
		for i := range 10 {
			if res := r.do(http.MethodPost, "/api/demo/session", nil); res.Code != http.StatusCreated {
				t.Fatalf("demo %d: %d", i+1, res.Code)
			}
		}
		r.want(r.do(http.MethodPost, "/api/demo/session", nil), http.StatusTooManyRequests)
	})
}

func TestProfile(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "dan")
	tests := []struct {
		name   string
		body   map[string]any
		status int
	}{
		{"set permit none", map[string]any{"permitStatus": "none"}, http.StatusOK},
		{"rename", map[string]any{"displayName": "  Dan  "}, http.StatusOK},
		{"locale", map[string]any{"locale": "vi"}, http.StatusOK},
		{"bad permit", map[string]any{"permitStatus": "maybe"}, http.StatusBadRequest},
		{"bad locale", map[string]any{"locale": "English"}, http.StatusBadRequest},
		{"name too long", map[string]any{"displayName": strings.Repeat("a", 101)}, http.StatusBadRequest},
		{"unknown field", map[string]any{"email": "x@y.z"}, http.StatusBadRequest},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) { c.want(c.do(http.MethodPatch, "/api/me", tt.body), tt.status) })
	}
	u := obj(t, c.do(http.MethodGet, "/api/me", nil), "user")
	if u["permitStatus"] != "none" || u["displayName"] != "Dan" || u["locale"] != "vi" {
		t.Errorf("profile = %v", u)
	}
}

func TestJSONOnlyWrites(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "eve")
	req := httptest.NewRequest(http.MethodPost, "/api/jobs", strings.NewReader("name=x"))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.AddCookie(c.cookie)
	rec := httptest.NewRecorder()
	e.h.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnsupportedMediaType {
		t.Errorf("form post: status %d", rec.Code)
	}
}
