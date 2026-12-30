.PHONY: run test lint sec fmt build demo migrate migrate-down sqlc eval

# Load .env if present (never committed).
ifneq (,$(wildcard .env))
include .env
export
endif

run:
	go run ./cmd/server

test:
	go test ./...

lint:
	golangci-lint run ./...

# Known-vulnerability scan of dependencies and the Go standard library.
# gosec (code patterns) already runs as part of `make lint`.
sec:
	go run golang.org/x/vuln/cmd/govulncheck@v1.10.0 ./...

fmt:
	gofmt -w .

build:
	CGO_ENABLED=0 go build -o bin/server ./cmd/server

# Compile the API for "Try the demo", which runs in the browser (SPEC 9.4), into
# web/public/demo. Run it after changing Go code; a web test says when it is due.
demo:
	node ../web/scripts/build-demo.mjs

# Apply pending migrations to DATABASE_URL (default: the docker-compose database).
migrate:
	go run ./cmd/migrate up

# Roll back the most recent migration.
migrate-down:
	go run ./cmd/migrate down

# Regenerate internal/store from internal/store/queries/*.sql. sqlc's module
# can't be run with `go run`, so this uses the official image (needs Docker).
sqlc:
	docker run --rm -v "$(CURDIR)":/src -w /src sqlc/sqlc:1.31.0 generate

# Added in Milestone 12.
eval:
	@echo "eval harness arrives in Milestone 12" && exit 1
