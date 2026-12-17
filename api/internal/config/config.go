// Package config loads server configuration from environment variables.
package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds all runtime settings for the API server.
type Config struct {
	// Port is the TCP port the HTTP server listens on.
	Port int
	// Env is the deployment environment ("development" or "production").
	Env string
	// DatabaseURL is the Postgres connection string. Optional until Milestone 3.
	DatabaseURL string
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
	if v, ok := lookup("DATABASE_URL"); ok {
		cfg.DatabaseURL = v
	}
	if v, ok := lookup("WEB_ORIGIN"); ok && v != "" {
		cfg.WebOrigin = v
	}
	return cfg, nil
}

// LoadFromEnv is Load backed by the process environment.
func LoadFromEnv() (Config, error) {
	return Load(os.LookupEnv)
}
