.PHONY: run test lint sec fmt build migrate eval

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

# Added in Milestone 3 (golang-migrate).
migrate:
	@echo "migrations arrive in Milestone 3" && exit 1

# Added in Milestone 12.
eval:
	@echo "eval harness arrives in Milestone 12" && exit 1
