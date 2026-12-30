// Package http wires the API's routes, middleware and handlers.
package http

import (
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/daksh1503/nokori/api/internal/auth"
	"github.com/daksh1503/nokori/api/internal/ratelimit"
	"github.com/daksh1503/nokori/api/internal/store"
)

// Deps are the dependencies the router needs. Grows as milestones add stores
// and services.
type Deps struct {
	Logger       *slog.Logger
	MaxBodyBytes int64
	// Now returns the current time; injected so handlers are testable.
	Now func() time.Time

	// Store is where the data is kept. When nil, only /healthz is served (used by the
	// middleware tests, which need no database).
	Store store.Store
	// Google verifies Google ID tokens; nil disables Google sign-in.
	Google auth.GoogleVerifier
	// WebOrigin is the only origin allowed to call the API from a browser.
	WebOrigin string
	// SecureCookies sets the Secure flag on the session cookie (production).
	SecureCookies    bool
	SessionTTL       time.Duration
	DemoTTL          time.Duration
	TrustedProxyHops int
}

// NewRouter builds the HTTP handler for the API.
func NewRouter(d Deps) http.Handler {
	r := chi.NewRouter()
	r.Use(securityHeaders)
	if d.WebOrigin != "" {
		r.Use(cors(d.WebOrigin))
	}
	r.Use(sanitizeRequestID)
	r.Use(middleware.RequestID)
	r.Use(requestLogger(d.Logger))
	r.Use(recoverer(d.Logger))
	r.Use(maxBody(d.MaxBodyBytes))

	r.NotFound(func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusNotFound, "not_found", "Not found.")
	})
	r.MethodNotAllowed(func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "Method not allowed.")
	})

	r.Get("/healthz", healthHandler(d.Now))
	if d.Store != nil {
		r.Route("/api", newAPI(d).routes)
	}
	return r
}

// newAPI builds the /api handlers from the router's dependencies.
func newAPI(d Deps) *api {
	return &api{
		log: d.Logger, store: d.Store, google: d.Google, now: d.Now,
		secureCookie: d.SecureCookies, sessionTTL: d.SessionTTL, demoTTL: d.DemoTTL, proxyHops: d.TrustedProxyHops,
		signInLimit: ratelimit.New(10, time.Minute, d.Now),
		demoLimit:   ratelimit.New(10, time.Hour, d.Now),
		userLimit:   ratelimit.New(600, time.Minute, d.Now),
	}
}

// routes registers every /api endpoint. Everything except sign-in, logout and
// the demo needs a session, and every query is scoped to that session's user.
func (a *api) routes(r chi.Router) {
	r.Use(requireJSON)

	r.With(a.limitByIP(a.signInLimit)).Post("/auth/google", a.signInWithGoogle)
	r.Post("/auth/logout", a.logout)
	r.With(a.limitByIP(a.demoLimit)).Post("/demo/session", a.startDemo)

	r.Group(func(r chi.Router) {
		r.Use(a.requireUser)

		r.Get("/me", a.getMe)
		r.Patch("/me", a.patchMe)

		r.Route("/jobs", func(r chi.Router) {
			r.Get("/", a.listJobs)
			r.Post("/", a.createJob)
			r.Route("/{jobID}", func(r chi.Router) {
				r.Get("/", a.getJob)
				r.Patch("/", a.patchJob)
				r.Delete("/", a.deleteJob)
				r.Get("/branches", a.listBranches)
				r.Post("/branches", a.createBranch)
				r.Patch("/branches/{branchID}", a.patchBranch)
				r.Delete("/branches/{branchID}", a.deleteBranch)
			})
		})

		r.Get("/shifts", a.listShifts)
		r.Post("/shifts", a.createShift)
		r.Get("/shifts/{shiftID}", a.getShift)
		r.Patch("/shifts/{shiftID}", a.patchShift)
		r.Delete("/shifts/{shiftID}", a.deleteShift)

		r.Get("/status", a.getStatus)
		r.Get("/calendar", a.getCalendar)
		r.Get("/calendar/fix", a.getFixOptions)
		r.Post("/check-shift", a.checkShift)

		r.Get("/settings/limits", a.getLimits)
		r.Put("/settings/limits", a.putLimits)

		r.Get("/vacations", a.listVacations)
		r.Post("/vacations", a.createVacation)
		r.Patch("/vacations/{vacationID}", a.patchVacation)
		r.Delete("/vacations/{vacationID}", a.deleteVacation)
	})
}

// requestLogger logs one structured line per request. It never logs bodies,
// headers, query strings or raw paths, which may contain tokens or personal
// data: it logs the matched route pattern (e.g. /cal/{token}.ics) instead.
func requestLogger(log *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			ww := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
			next.ServeHTTP(ww, r)
			log.LogAttrs(r.Context(), slog.LevelInfo, "request",
				slog.String("request_id", middleware.GetReqID(r.Context())),
				slog.String("method", r.Method),
				slog.String("route", routePattern(r)),
				slog.Int("status", ww.Status()),
				slog.Int("bytes", ww.BytesWritten()),
				slog.Duration("duration", time.Since(start)),
			)
		})
	}
}

// recoverer turns panics into a 500 JSON error and logs them.
func recoverer(log *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			defer func() {
				if rec := recover(); rec != nil {
					if err, ok := rec.(error); ok && errors.Is(err, http.ErrAbortHandler) {
						panic(rec)
					}
					log.ErrorContext(r.Context(), "panic recovered",
						slog.String("request_id", middleware.GetReqID(r.Context())),
						slog.Any("panic", rec),
					)
					writeError(w, http.StatusInternalServerError, "internal", "Something went wrong.")
				}
			}()
			next.ServeHTTP(w, r)
		})
	}
}

// maxBody limits request body size.
func maxBody(n int64) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if n > 0 && r.Body != nil {
				r.Body = http.MaxBytesReader(w, r.Body, n)
			}
			next.ServeHTTP(w, r)
		})
	}
}

// routePattern returns the chi route pattern that matched r, or "unmatched".
// Call it after the router has served r.
func routePattern(r *http.Request) string {
	if rc := chi.RouteContext(r.Context()); rc != nil {
		if p := rc.RoutePattern(); p != "" {
			return p
		}
	}
	return "unmatched"
}
