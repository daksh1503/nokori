package http

import (
	"context"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/daksh1503/nokori/api/internal/auth"
	"github.com/daksh1503/nokori/api/internal/demo"
	"github.com/daksh1503/nokori/api/internal/rules"
	"github.com/daksh1503/nokori/api/internal/store"
)

type userDTO struct {
	ID            string     `json:"id"`
	Email         *string    `json:"email"`
	DisplayName   string     `json:"displayName"`
	Locale        string     `json:"locale"`
	Timezone      string     `json:"timezone"`
	PermitStatus  string     `json:"permitStatus"`
	IsDemo        bool       `json:"isDemo"`
	DemoExpiresAt *time.Time `json:"demoExpiresAt,omitempty"`
}

func (a *api) userDTO(u store.User) userDTO {
	d := userDTO{
		ID: uuidString(u.ID), Email: u.Email, DisplayName: u.DisplayName, Locale: u.Locale,
		Timezone: u.Timezone, PermitStatus: u.PermitStatus, IsDemo: u.IsDemo,
	}
	if u.IsDemo {
		exp := u.CreatedAt.Add(a.demoTTL).UTC()
		d.DemoExpiresAt = &exp
	}
	return d
}

type meResponse struct {
	User userDTO `json:"user"`
}

// POST /api/auth/google {idToken}: verifies the Google ID token, creates the
// user on first sign-in and starts a session (cookie). Every sign-in also
// deletes all expired sessions (they can no longer be used; this just keeps
// the table small). The session token is
// never put in the response body, so page scripts cannot read it.
func (a *api) signInWithGoogle(w http.ResponseWriter, r *http.Request) {
	if a.google == nil {
		writeError(w, http.StatusServiceUnavailable, "google_signin_disabled", "Google sign-in is not configured on this server.")
		return
	}
	var body struct {
		IDToken string `json:"idToken"`
	}
	if err := decodeJSON(r, &body); err != nil {
		badRequest(w, err)
		return
	}
	if body.IDToken == "" || len(body.IDToken) > 8192 {
		badRequest(w, invalid("idToken", "Send the ID token from Google Sign-In."))
		return
	}
	id, err := a.google.Verify(r.Context(), body.IDToken)
	if errors.Is(err, auth.ErrInvalidIDToken) {
		writeError(w, http.StatusUnauthorized, "invalid_id_token", "Google sign-in failed. Please try again.")
		return
	}
	if err != nil {
		a.internal(w, r, "verify google token", err)
		return
	}
	var user store.User
	err = a.store.InTx(r.Context(), func(q *store.Queries) error {
		name := id.Name
		if utf8.RuneCountInString(name) > maxNameRunes {
			name = string([]rune(name)[:maxNameRunes])
		}
		var err error
		user, err = q.UpsertGoogleUser(r.Context(), store.UpsertGoogleUserParams{GoogleSub: &id.Subject, Email: &id.Email, DisplayName: name})
		if err != nil {
			return err
		}
		if err := q.CreateDefaultLimitSettings(r.Context(), user.ID); err != nil {
			return err
		}
		if _, err := q.DeleteExpiredSessions(r.Context(), a.now()); err != nil {
			return err
		}
		return a.startSession(r.Context(), w, q, user.ID, a.sessionTTL)
	})
	if err != nil {
		a.internal(w, r, "sign in", err)
		return
	}
	writeJSON(w, http.StatusOK, meResponse{User: a.userDTO(user)})
}

// POST /api/demo/session: creates a demo user with seeded data and a session
// that both expire after the demo TTL (24h). Expired demo users are deleted
// first; their rows go with them through ON DELETE CASCADE.
func (a *api) startDemo(w http.ResponseWriter, r *http.Request) {
	now := a.now()
	var user store.User
	err := a.store.InTx(r.Context(), func(q *store.Queries) error {
		if _, err := q.DeleteExpiredDemoUsers(r.Context(), now.Add(-a.demoTTL)); err != nil {
			return err
		}
		if _, err := q.DeleteExpiredSessions(r.Context(), now); err != nil {
			return err
		}
		var err error
		if user, err = q.CreateDemoUser(r.Context(), store.CreateDemoUserParams{DisplayName: demo.DisplayName, CreatedAt: now}); err != nil {
			return err
		}
		if err := q.CreateDefaultLimitSettings(r.Context(), user.ID); err != nil {
			return err
		}
		if err := demo.Seed(r.Context(), q, user.ID, now, demo.DefaultPlan()); err != nil {
			return err
		}
		return a.startSession(r.Context(), w, q, user.ID, a.demoTTL)
	})
	if err != nil {
		a.internal(w, r, "start demo", err)
		return
	}
	writeJSON(w, http.StatusCreated, meResponse{User: a.userDTO(user)})
}

// POST /api/auth/logout: deletes the session (if any) and clears the cookie.
// Always succeeds, so a stale cookie can always be cleared.
func (a *api) logout(w http.ResponseWriter, r *http.Request) {
	if token := sessionToken(r); auth.ValidTokenFormat(token) {
		// A detached context: finish deleting even if the client disconnects.
		if err := a.store.DeleteSession(context.WithoutCancel(r.Context()), auth.HashToken(token)); err != nil {
			a.internal(w, r, "delete session", err)
			return
		}
	}
	a.clearSessionCookie(w)
	w.WriteHeader(http.StatusNoContent)
}

// GET /api/me
func (a *api) getMe(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, meResponse{User: a.userDTO(userFrom(r.Context()))})
}

var localePattern = regexp.MustCompile(`^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$`)

// PATCH /api/me {displayName?, locale?, permitStatus?}
func (a *api) patchMe(w http.ResponseWriter, r *http.Request) {
	var body struct {
		DisplayName  optional[string] `json:"displayName"`
		Locale       optional[string] `json:"locale"`
		Timezone     optional[string] `json:"timezone"`
		PermitStatus optional[string] `json:"permitStatus"`
	}
	if err := decodeJSON(r, &body); err != nil {
		badRequest(w, err)
		return
	}
	u := userFrom(r.Context())
	p := store.UpdateUserProfileParams{ID: u.ID, DisplayName: u.DisplayName, Locale: u.Locale, Timezone: u.Timezone, PermitStatus: u.PermitStatus}
	if body.DisplayName.Set {
		name := strings.TrimSpace(body.DisplayName.Value)
		if body.DisplayName.Null || utf8.RuneCountInString(name) > maxNameRunes {
			badRequest(w, invalid("displayName", "Use at most %d characters.", maxNameRunes))
			return
		}
		p.DisplayName = name
	}
	if body.Locale.Set {
		if body.Locale.Null || !localePattern.MatchString(body.Locale.Value) {
			badRequest(w, invalid("locale", "Use a language code such as \"en\"."))
			return
		}
		p.Locale = body.Locale.Value
	}
	if body.Timezone.Set {
		// Any IANA zone. Saved shifts keep their exact moment and are shown in
		// the new zone; the work-hour rules stay Japan's.
		if _, err := rules.LoadLocation(body.Timezone.Value); body.Timezone.Null || err != nil || len(body.Timezone.Value) > 64 {
			badRequest(w, invalid("timezone", "Use an IANA time zone such as \"Asia/Tokyo\"."))
			return
		}
		p.Timezone = body.Timezone.Value
	}
	if body.PermitStatus.Set {
		if v := body.PermitStatus.Value; body.PermitStatus.Null || (v != "comprehensive" && v != "none") {
			badRequest(w, invalid("permitStatus", "Use \"comprehensive\" or \"none\"."))
			return
		}
		p.PermitStatus = body.PermitStatus.Value
	}
	updated, err := a.store.UpdateUserProfile(r.Context(), p)
	if err != nil {
		a.internal(w, r, "update profile", err)
		return
	}
	writeJSON(w, http.StatusOK, meResponse{User: a.userDTO(updated)})
}
