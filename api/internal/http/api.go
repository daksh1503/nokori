package http

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/daksh1503/nokori/api/internal/auth"
	"github.com/daksh1503/nokori/api/internal/ratelimit"
	"github.com/daksh1503/nokori/api/internal/rules"
	"github.com/daksh1503/nokori/api/internal/store"
)

// sessionCookie is the name of the httpOnly session cookie.
const sessionCookie = "nokori_session"

// api holds what the /api handlers share.
type api struct {
	log          *slog.Logger
	store        *store.Store
	google       auth.GoogleVerifier // nil: Google sign-in disabled
	now          func() time.Time
	secureCookie bool
	sessionTTL   time.Duration
	demoTTL      time.Duration
	proxyHops    int
	signInLimit  *ratelimit.Limiter // per client IP
	demoLimit    *ratelimit.Limiter // per client IP
	userLimit    *ratelimit.Limiter // per signed-in user
	zones        sync.Map           // IANA name → *time.Location
}

type ctxKey int

const (
	userKey ctxKey = iota
	locKey
)

// userFrom returns the signed-in user put in the context by requireUser.
func userFrom(ctx context.Context) store.User {
	u, _ := ctx.Value(userKey).(store.User)
	return u
}

// userLoc returns the signed-in user's time zone (Asia/Tokyo by default).
func userLoc(ctx context.Context) *time.Location {
	if loc, ok := ctx.Value(locKey).(*time.Location); ok {
		return loc
	}
	return rules.Tokyo()
}

// location resolves a stored IANA zone name. An unknown name (which PATCH
// /api/me never stores) falls back to Asia/Tokyo rather than failing requests.
func (a *api) location(ctx context.Context, name string) *time.Location {
	if name == "" || name == "Asia/Tokyo" {
		return rules.Tokyo()
	}
	if loc, ok := a.zones.Load(name); ok {
		return loc.(*time.Location)
	}
	loc, err := rules.LoadLocation(name)
	if err != nil {
		a.log.WarnContext(ctx, "unknown stored time zone, using Asia/Tokyo", slog.String("error", err.Error()))
		return rules.Tokyo()
	}
	a.zones.Store(name, loc)
	return loc
}

// requireUser resolves the session from the cookie, or from an
// "Authorization: Bearer" header (for future native apps), and refuses the
// request if there is no valid, unexpired session. It also applies the
// per-user rate limit.
func (a *api) requireUser(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token := sessionToken(r)
		if !auth.ValidTokenFormat(token) {
			writeError(w, http.StatusUnauthorized, "unauthenticated", "Sign in to continue.")
			return
		}
		row, err := a.store.GetSessionUser(r.Context(), store.GetSessionUserParams{TokenHash: auth.HashToken(token), Now: a.now()})
		if store.IsNotFound(err) {
			writeError(w, http.StatusUnauthorized, "unauthenticated", "Sign in to continue.")
			return
		}
		if err != nil {
			a.internal(w, r, "load session", err)
			return
		}
		if !a.userLimit.Allow(uuidString(row.User.ID)) {
			writeError(w, http.StatusTooManyRequests, "rate_limited", "Too many requests. Try again in a minute.")
			return
		}
		ctx := context.WithValue(r.Context(), userKey, row.User)
		ctx = context.WithValue(ctx, locKey, a.location(ctx, row.User.Timezone))
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// limitByIP applies a per-client-IP rate limit.
func (a *api) limitByIP(l *ratelimit.Limiter) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if !l.Allow(clientIP(r, a.proxyHops)) {
				writeError(w, http.StatusTooManyRequests, "rate_limited", "Too many attempts. Try again later.")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func sessionToken(r *http.Request) string {
	if c, err := r.Cookie(sessionCookie); err == nil && c.Value != "" {
		return c.Value
	}
	if h := r.Header.Get("Authorization"); len(h) > 7 && strings.EqualFold(h[:7], "bearer ") {
		return strings.TrimSpace(h[7:])
	}
	return ""
}

// startSession stores a new session for userID and sets the cookie.
func (a *api) startSession(ctx context.Context, w http.ResponseWriter, q *store.Queries, userID pgtype.UUID, ttl time.Duration) error {
	token, hash, err := auth.NewSessionToken()
	if err != nil {
		return err
	}
	if err := q.CreateSession(ctx, store.CreateSessionParams{UserID: userID, TokenHash: hash, ExpiresAt: a.now().Add(ttl)}); err != nil {
		return err
	}
	// Secure comes from config: always true in production, false only for
	// plain-http localhost development. HttpOnly and SameSite=Lax are fixed.
	http.SetCookie(w, &http.Cookie{ //nolint:gosec // G124: see above
		Name: sessionCookie, Value: token, Path: "/",
		MaxAge: int(ttl / time.Second), HttpOnly: true, Secure: a.secureCookie, SameSite: http.SameSiteLaxMode,
	})
	return nil
}

func (a *api) clearSessionCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{ //nolint:gosec // G124: Secure as in startSession
		Name: sessionCookie, Value: "", Path: "/",
		MaxAge: -1, HttpOnly: true, Secure: a.secureCookie, SameSite: http.SameSiteLaxMode,
	})
}

// internal logs an unexpected error (never request bodies or personal data:
// only what failed and the error) and returns a generic 500.
func (a *api) internal(w http.ResponseWriter, r *http.Request, what string, err error) {
	a.log.ErrorContext(r.Context(), what,
		slog.String("request_id", middleware.GetReqID(r.Context())),
		slog.String("error", err.Error()))
	writeError(w, http.StatusInternalServerError, "internal", "Something went wrong.")
}

// badRequest writes a 400 for a decoding or validation error.
func badRequest(w http.ResponseWriter, err error) {
	var ve *validationError
	switch {
	case errors.As(err, &ve):
		writeError(w, http.StatusBadRequest, "invalid_"+ve.Field, ve.Message)
	case errors.Is(err, errBadJSON):
		writeError(w, http.StatusBadRequest, "invalid_json", "The request body is not valid JSON for this endpoint.")
	default:
		writeError(w, http.StatusBadRequest, "invalid_request", err.Error())
	}
}

func notFound(w http.ResponseWriter, what string) {
	writeError(w, http.StatusNotFound, "not_found", what+" not found.")
}

// parseUUID parses a path or body id. Malformed ids are treated as not found.
func parseUUID(s string) (pgtype.UUID, bool) {
	var u pgtype.UUID
	if err := u.Scan(s); err != nil || !u.Valid {
		return pgtype.UUID{}, false
	}
	return u, true
}

// uuidString formats a UUID as the canonical 36-character string ("" if null).
func uuidString(u pgtype.UUID) string {
	if !u.Valid {
		return ""
	}
	const hex = "0123456789abcdef"
	out := make([]byte, 0, 36)
	for i, b := range u.Bytes {
		if i == 4 || i == 6 || i == 8 || i == 10 {
			out = append(out, '-')
		}
		out = append(out, hex[b>>4], hex[b&0x0f])
	}
	return string(out)
}

func uuidPtr(u pgtype.UUID) *string {
	if !u.Valid {
		return nil
	}
	s := uuidString(u)
	return &s
}
