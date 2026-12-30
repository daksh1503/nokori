# CLAUDE.md: Nokori

Nokori (残り) is a PWA for international students in Japan that tracks part-time work hours against the legal rolling 7-day limit, across multiple jobs and branches.

## Source of truth

- **`docs/SPEC.md` is the full specification.** Read it at the start of every session before writing code. Follow it exactly; if something in it seems wrong or contradictory, stop and ask me instead of guessing.
- **`docs/PROGRESS.md` tracks where we are.** Read it at the start of every session. Update it at the end of every milestone (what's done, what's next, known issues, decisions made).
- If I change a requirement in chat, update `docs/SPEC.md` first, then the code.

## How we work

- Build **one milestone at a time** (SPEC section "Milestones"). Don't start the next milestone until I say so.
- At the start of a milestone: read the relevant SPEC sections, then show me a short plan (files to create, key decisions) before writing code.
- Keep the app runnable and all tests green at the end of every milestone.
- Commit at logical checkpoints with clear messages (`feat(rules): rolling window engine`, `test(rules): safe mode crossover cases`). Never push or deploy unless I ask.
- End each milestone with: a summary of what was built, how to run and test it, and what I need to do by hand (accounts, keys, env vars).

## Hard rules

- The rules engine (`api/internal/rules`) is the **only** place hour limits are calculated. The UI, the agent and the API all call it. The AI never adds up hours itself.
- **Safe mode is the default** limit mode.
- Nothing from AI (extraction or agent) is saved without the user confirming it. The agent never sends messages; it only drafts them.
- Never store uploaded images. Never log tokens, images or personal data.
- Browser storage (`localStorage`, `sessionStorage`, IndexedDB) holds only harmless UI preferences, via the allowlist in `web/lib/storage.ts`. Never tokens, secrets, feed URLs or personal data (SPEC §14).
- No paid services and no new dependencies beyond the SPEC without asking me first.
- No hard-coded user-facing strings in the frontend: everything goes through `messages/en.json`.
- Every new rule or calculation gets table tests, including edge cases at exactly the limit and one minute over.

## Conventions

- **Go:** Go 1.23+, `gofmt`/`goimports`, `golangci-lint` clean, wrap errors with context (`fmt.Errorf("load shifts: %w", err)`), `slog` for logs, small packages under `internal/`, no globals, inject time ("now") into anything date-based.
- **Times:** all user-facing dates and times are in the user's time zone (`users.timezone`, IANA name, default `Asia/Tokyo`). Shifts are stored as instants. Be careful with shifts crossing midnight and daylight-saving changes. The rules are always Japan's.
- **Frontend:** TypeScript strict, Next.js static export, Tailwind, components in `web/components`, typed API client in `web/lib/api.ts`, accessible by default (labels, focus states, 44px touch targets, AA contrast).
- **Database:** migrations in `api/migrations`, queries via `sqlc`. Every query is scoped to the current user.

## Commands

```bash
# local Postgres (used from Milestone 3)
docker compose up -d db

# backend (Go 1.27+, golangci-lint v2)
cd api && make run        # start API on :8080 (reads api/.env if present)
cd api && go test ./...   # tests (DB tests start Postgres in Docker via testcontainers)
cd api && make lint       # golangci-lint (includes gosec security rules)
cd api && make sec        # govulncheck: known vulnerabilities in deps + stdlib
cd api && make build      # binary in api/bin/server
cd api && make migrate    # apply DB migrations (make migrate-down rolls back one)
cd api && make demo       # recompile the browser demo (web/public/demo) after changing Go code or its dependencies
cd api && make sqlc       # regenerate internal/store from queries (needs Docker)

# frontend (Node 22+)
cd web && npm run dev         # http://localhost:3000 (/ redirects to /en/)
cd web && npm test            # Vitest unit tests
cd web && npm run lint        # ESLint (incl. no hard-coded JSX strings)
cd web && npm run typecheck
cd web && npm run format      # Prettier
cd web && npm run build       # static export to web/out
cd web && npm run test:e2e    # Playwright against web/out (run build first)
```
