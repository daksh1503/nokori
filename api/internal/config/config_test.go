package config

import "testing"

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
		{name: "production", env: map[string]string{"APP_ENV": "PRODUCTION"}, wantPort: 8080, wantEnv: "production"},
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
			if cfg.Env != tt.wantEnv {
				t.Errorf("Env = %q, want %q", cfg.Env, tt.wantEnv)
			}
		})
	}
}
