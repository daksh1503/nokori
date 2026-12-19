// Command migrate applies or rolls back the database migrations embedded in
// the api/migrations package, using DATABASE_URL.
//
//	go run ./cmd/migrate up     # apply all pending migrations
//	go run ./cmd/migrate down   # roll back the latest migration
package main

import (
	"context"
	"fmt"
	"os"

	"github.com/daksh1503/nokori/api/internal/config"
	"github.com/daksh1503/nokori/api/internal/store"
)

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "migrate:", err)
		os.Exit(1)
	}
}

func run(args []string) error {
	if len(args) != 1 || (args[0] != "up" && args[0] != "down") {
		return fmt.Errorf("usage: migrate up|down")
	}
	cfg, err := config.LoadFromEnv()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}
	db, err := store.Open(context.Background(), cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer db.Close()
	if args[0] == "up" {
		err = db.Migrate()
	} else {
		err = db.MigrateDown()
	}
	if err != nil {
		return err
	}
	fmt.Println("migrate", args[0], "done")
	return nil
}
