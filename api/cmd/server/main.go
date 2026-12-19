// Command server runs the Nokori API.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
	_ "time/tzdata" // IANA zones for users' time zones, even in the distroless image

	"github.com/daksh1503/nokori/api/internal/auth"
	"github.com/daksh1503/nokori/api/internal/config"
	apihttp "github.com/daksh1503/nokori/api/internal/http"
	"github.com/daksh1503/nokori/api/internal/store"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(logger); err != nil {
		logger.Error("server exited", slog.String("error", err.Error()))
		os.Exit(1)
	}
}

func run(logger *slog.Logger) error {
	cfg, err := config.LoadFromEnv()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	db, err := store.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer db.Close()

	var google auth.GoogleVerifier
	if cfg.GoogleClientID != "" {
		if google, err = auth.NewGoogleVerifier(ctx, cfg.GoogleClientID); err != nil {
			return err
		}
	} else {
		logger.Warn("GOOGLE_CLIENT_ID is not set: Google sign-in is disabled (the demo still works)")
	}

	srv := &http.Server{
		Addr: fmt.Sprintf(":%d", cfg.Port),
		Handler: apihttp.NewRouter(apihttp.Deps{
			Logger:           logger,
			MaxBodyBytes:     cfg.MaxBodyBytes,
			Now:              time.Now,
			Store:            db,
			Google:           google,
			WebOrigin:        cfg.WebOrigin,
			SecureCookies:    cfg.Env == "production",
			SessionTTL:       cfg.SessionTTL,
			DemoTTL:          cfg.DemoTTL,
			TrustedProxyHops: cfg.TrustedProxyHops,
		}),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		logger.Info("listening", slog.Int("port", cfg.Port), slog.String("env", cfg.Env))
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- fmt.Errorf("listen: %w", err)
		}
		close(errCh)
	}()

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
	}

	logger.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("shutdown: %w", err)
	}
	return nil
}
