package config

import (
	"testing"
	"time"
)

func TestLoad(t *testing.T) {
	tests := []struct {
		name     string
		env      map[string]string
		wantErr  bool
		wantPort int
		wantEnv  string
	}{
		{name: "defaults", env: map[string]string{}, wantPort: 8080, wantEnv: "development"},
		{name: "custom port", env: map[string]string{"PORT": "9000"}, wantPort: 9000, wantEnv: "development"},
		{name: "production", env: map[string]string{"APP_ENV": "PRODUCTION", "WEB_ORIGIN": "https://nokori.app", "DATABASE_URL": "postgres://db/n", "GOOGLE_CLIENT_ID": "cid"}, wantPort: 8080, wantEnv: "production"},
		{name: "production without web origin", env: map[string]string{"APP_ENV": "production"}, wantErr: true},
		{name: "production without database url", env: map[string]string{"APP_ENV": "production", "WEB_ORIGIN": "https://nokori.app", "GOOGLE_CLIENT_ID": "cid"}, wantErr: true},
		{name: "production without google client id", env: map[string]string{"APP_ENV": "production", "WEB_ORIGIN": "https://nokori.app", "DATABASE_URL": "postgres://db/n"}, wantErr: true},
		{name: "proxy hops negative", env: map[string]string{"TRUSTED_PROXY_HOPS": "-1"}, wantErr: true},
		{name: "proxy hops not a number", env: map[string]string{"TRUSTED_PROXY_HOPS": "two"}, wantErr: true},
		{name: "production with empty web origin", env: map[string]string{"APP_ENV": "production", "WEB_ORIGIN": ""}, wantErr: true},
		{name: "production with http web origin", env: map[string]string{"APP_ENV": "production", "WEB_ORIGIN": "http://nokori.app"}, wantErr: true},
		{name: "development with http web origin", env: map[string]string{"WEB_ORIGIN": "http://localhost:3001"}, wantPort: 8080, wantEnv: "development"},
		{name: "web origin with trailing slash", env: map[string]string{"WEB_ORIGIN": "https://nokori.app/"}, wantPort: 8080, wantEnv: "development"},
		{name: "web origin with path", env: map[string]string{"WEB_ORIGIN": "https://nokori.app/app"}, wantErr: true},
		{name: "web origin wildcard", env: map[string]string{"WEB_ORIGIN": "*"}, wantErr: true},
		{name: "web origin without scheme", env: map[string]string{"WEB_ORIGIN": "nokori.app"}, wantErr: true},
		{name: "web origin javascript scheme", env: map[string]string{"WEB_ORIGIN": "javascript://nokori.app"}, wantErr: true},
		{name: "web origin with credentials", env: map[string]string{"WEB_ORIGIN": "https://user:pw@nokori.app"}, wantErr: true}, //nolint:gosec // fake credentials the validator must reject
		{name: "bad port", env: map[string]string{"PORT": "abc"}, wantErr: true},
		{name: "port out of range", env: map[string]string{"PORT": "70000"}, wantErr: true},
		{name: "bad env", env: map[string]string{"APP_ENV": "staging"}, wantErr: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			lookup := func(k string) (string, bool) { v, ok := tt.env[k]; return v, ok }
			cfg, err := Load(lookup)
			if tt.wantErr {
				if err == nil {
					t.Fatal("expected error, got nil")
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if cfg.Port != tt.wantPort {
				t.Errorf("Port = %d, want %d", cfg.Port, tt.wantPort)
			}
			if cfg.DatabaseURL == "" || cfg.SessionTTL <= 0 || cfg.DemoTTL <= 0 {
				t.Errorf("missing defaults: %+v", cfg)
			}
			if cfg.Env != tt.wantEnv {
				t.Errorf("Env = %q, want %q", cfg.Env, tt.wantEnv)
			}
		})
	}
}

func TestLoadKeepsEveryValue(t *testing.T) {
	env := map[string]string{
		"PORT": "9000", "APP_ENV": "production", "WEB_ORIGIN": "https://nokori.app",
		"DATABASE_URL": "postgres://db/n", "GOOGLE_CLIENT_ID": " cid ", "TRUSTED_PROXY_HOPS": "2",
	}
	got, err := Load(func(k string) (string, bool) { v, ok := env[k]; return v, ok })
	if err != nil {
		t.Fatal(err)
	}
	want := Config{
		Port: 9000, Env: "production", WebOrigin: "https://nokori.app",
		DatabaseURL: "postgres://db/n", GoogleClientID: "cid", TrustedProxyHops: 2,
		SessionTTL: 30 * 24 * time.Hour, DemoTTL: 24 * time.Hour,
		MaxBodyBytes: 10 << 20, ShutdownTimeout: 10 * time.Second,
	}
	if got != want {
		t.Errorf("config = %+v, want %+v", got, want)
	}
}
