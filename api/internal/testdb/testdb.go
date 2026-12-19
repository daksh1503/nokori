// Package testdb starts a throwaway Postgres in Docker for database tests
// (testcontainers-go). Only test code imports it.
//
// Without Docker the database tests are skipped locally, but they fail in CI
// (CI=true), so a broken setup can never pass silently.
package testdb

import (
	"context"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/testcontainers/testcontainers-go"
	"github.com/testcontainers/testcontainers-go/modules/postgres"
)

// Image matches docker-compose.yml.
const Image = "postgres:16-alpine"

// Main starts Postgres, runs the package's tests with its URL in *url, and
// stops it. Call it from TestMain: os.Exit(testdb.Main(m, &dbURL)).
func Main(m *testing.M, url *string) int {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	c, err := postgres.Run(ctx, Image,
		postgres.WithDatabase("nokori"), postgres.WithUsername("nokori"), postgres.WithPassword("nokori"),
		postgres.BasicWaitStrategies(),
	)
	if err != nil {
		if os.Getenv("CI") != "" {
			fmt.Fprintln(os.Stderr, "testdb: cannot start Postgres in CI:", err)
			return 1
		}
		fmt.Fprintln(os.Stderr, "testdb: Docker unavailable, skipping database tests:", err)
		return m.Run()
	}
	defer func() { _ = testcontainers.TerminateContainer(c) }()

	if *url, err = c.ConnectionString(ctx, "sslmode=disable"); err != nil {
		fmt.Fprintln(os.Stderr, "testdb: connection string:", err)
		return 1
	}
	return m.Run()
}

// Require skips the test when no database was started.
func Require(t *testing.T, url string) {
	t.Helper()
	if url == "" {
		t.Skip("no test database (Docker unavailable)")
	}
}
