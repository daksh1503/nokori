// Package config loads server configuration from environment variables.
package config

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

// defaultDevDatabaseURL is the docker-compose Postgres (development only).
const defaultDevDatabaseURL = "postgres://nokori:nokori@localhost:5432/nokori?sslmode=disable" //nolint:gosec // G101: the local docker-compose database, not a secret

// Config holds all runtime settings for the API server.
type Config struct {
	// Port is the TCP port the HTTP server listens on.
	Port int
	// Env is the deployment environment ("development" or "production").
	Env string
	// DatabaseURL is the Postgres connection string. Required in production;
	// in development it defaults to the docker-compose database.
	DatabaseURL string
	// GoogleClientID is the OAuth client id Google ID tokens must be issued to.
	// Required in production; in development Google sign-in is disabled without
	// it (the demo still works).
	GoogleClientID string
	// TrustedProxyHops is how many proxies in front of the API append to
	// X-Forwarded-For (Vercel → Cloud Run is 2). 0 means use the TCP peer
	// address. It decides which client IP is rate-limited.
	TrustedProxyHops int
	// SessionTTL is how long a sign-in session lasts.
	SessionTTL time.Duration
	// DemoTTL is how long a demo user and its data live.
	DemoTTL time.Duration
	// WebOrigin is the allowed CORS origin for the frontend.
	WebOrigin string
	// MaxBodyBytes caps the size of request bodies.
	MaxBodyBytes int64
	// ShutdownTimeout bounds graceful shutdown.
	ShutdownTimeout time.Duration
}

// Load reads configuration using the given lookup function (os.LookupEnv in
// production; a map-backed func in tests).
func Load(lookup func(string) (string, bool)) (Config, error) {
	cfg := Config{
		Port:            8080,
		Env:             "development",
		WebOrigin:       "http://localhost:3000",
		MaxBodyBytes:    10 << 20, // 10 MiB: room for an 8 MB image plus multipart overhead.
		ShutdownTimeout: 10 * time.Second,
		SessionTTL:      30 * 24 * time.Hour,
		DemoTTL:         24 * time.Hour,
	}

	if v, ok := lookup("PORT"); ok && v != "" {
		p, err := strconv.Atoi(v)
		if err != nil || p <= 0 || p > 65535 {
			return Config{}, fmt.Errorf("parse PORT %q: must be 1-65535", v)
		}
		cfg.Port = p
	}
	if v, ok := lookup("APP_ENV"); ok && v != "" {
		v = strings.ToLower(v)
		if v != "development" && v != "production" {
			return Config{}, fmt.Errorf("parse APP_ENV %q: must be development or production", v)
		}
		cfg.Env = v
	}
	if v, ok := lookup("DATABASE_URL"); ok && v != "" {
		cfg.DatabaseURL = v
	}
	if cfg.DatabaseURL == "" {
		if cfg.Env == "production" {
			return Config{}, errors.New("DATABASE_URL is required in production")
		}
		cfg.DatabaseURL = defaultDevDatabaseURL
	}
	if v, ok := lookup("GOOGLE_CLIENT_ID"); ok {
		cfg.GoogleClientID = strings.TrimSpace(v)
	}
	if cfg.GoogleClientID == "" && cfg.Env == "production" {
		return Config{}, errors.New("GOOGLE_CLIENT_ID is required in production")
	}
	if v, ok := lookup("TRUSTED_PROXY_HOPS"); ok && v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 0 || n > 5 {
			return Config{}, fmt.Errorf("parse TRUSTED_PROXY_HOPS %q: must be 0-5", v)
		}
		cfg.TrustedProxyHops = n
	}
	webOrigin, hasOrigin := lookup("WEB_ORIGIN")
	if hasOrigin && webOrigin != "" {
		cfg.WebOrigin = webOrigin
	}
	if err := validateWebOrigin(cfg.WebOrigin, cfg.Env, hasOrigin && webOrigin != ""); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

// LoadFromEnv is Load backed by the process environment.
func LoadFromEnv() (Config, error) {
	return Load(os.LookupEnv)
}

// validateWebOrigin checks WEB_ORIGIN, which becomes the only allowed CORS
// origin. In production it must be set explicitly and use https, so a missing
// env var can never fall back to localhost.
func validateWebOrigin(origin, env string, explicit bool) error {
	if env == "production" && !explicit {
		return errors.New("WEB_ORIGIN is required in production")
	}
	u, err := url.Parse(origin)
	if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") ||
		(u.Path != "" && u.Path != "/") || u.RawQuery != "" || u.Fragment != "" || u.User != nil {
		return fmt.Errorf("parse WEB_ORIGIN %q: must be an origin like https://example.com", origin)
	}
	if env == "production" && u.Scheme != "https" {
		return fmt.Errorf("parse WEB_ORIGIN %q: must use https in production", origin)
	}
	return nil
}
