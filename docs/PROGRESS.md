# Progress

Claude Code updates this file at the end of every milestone.

## Current milestone

Milestone 2: Rules engine (done, 2026-12-18, merged in PR #1). Milestone 3 (data + auth) is in progress on `feat/data-auth`.

## Done

### Milestone 1: Scaffold
- Monorepo: `api/` (Go), `web/` (Next.js), `docker-compose.yml` (Postgres 16), `.github/workflows/ci.yml`, `.gitignore`, `.editorconfig`.
- **API:** `chi` server with `GET /healthz`, plus env config (`internal/config`) with tests. Middleware: request ID, structured `slog` JSON request logs (no bodies, headers or query strings), panic recovery to the JSON error envelope, request size limit. Graceful shutdown. Makefile (`run`, `test`, `lint`, `build`). Multi-stage distroless Dockerfile. golangci-lint v2 config. `.env.example`.
- **Web:** Next.js 16.5 App Router static export, TypeScript strict, Tailwind v4 with design tokens (teal accent, caution orange, over red, dark mode, focus ring, reduced motion), next-intl with `/[locale]/` routes and `generateStaticParams`, typed `messages/en.json`. Placeholder landing page with the disclaimer. Typed API client `lib/api.ts` (`health()`, `ApiError`). `vercel.json` with a `/` → `/en/` redirect and `/api/*` and `/cal/*` rewrites (placeholder Cloud Run URL).
- **Tests:** Go table tests (config, routes, panic recovery, body limit at the limit and one byte over). Vitest: 8 tests (landing, API client, messages). Playwright: 3 smoke tests × mobile (Pixel 7) and desktop (1280px), run against `out/` by `scripts/serve-static.mjs`.
- **Verified with Docker:** the API image builds (15 MB distroless) and serves `/healthz`; compose Postgres 16 starts healthy.
- **CI:** gofmt, golangci-lint, `go test -race` and build for the API. `npm ci`, lint, Prettier check, typecheck, Vitest, build and Playwright for the web app.

### Milestone 2: Rules engine
- `api/internal/rules`, pure (standard library only, no I/O, no clock, no globals). `Evaluate` returns per-day minutes tagged class/vacation, every 7-day window touching the range (class and total minutes, each cap with ratio and remaining, binding limit, status, `IsCrossover`), named violations, hours left today and the tightest day in the next 14 days, and the busiest window. `CanTakeShift` returns safe, issues (rule, amount, whether already over), `MaxSafeMinutes`, `LegalMaxMinutes` and the "what if" busiest window. `ValidateTemplate` checks a weekly pattern in a class week and a vacation week.
- **Tests:** 139 cases; 36 window table cases run in both modes covering every §6 case (rolling example gives legal max 120, max safe 30). Fuzz test `FuzzAddShiftNeverDecreases` (about 470k inputs, no failures). Run it with `cd api && go test -run=^$ -fuzz=FuzzAddShiftNeverDecreases -fuzztime=30s ./internal/rules/`.

## Next

Milestone 3: Data + auth (in progress on `feat/data-auth`). It should call `internal/rules` for every hour figure and store `limit_settings.safety_buffer_minutes` with a minimum of 30.

## Decisions made

- **Go module path `github.com/daksh1503/nokori/api`** (matches the user's GitHub account).
- **`go.mod` says `go 1.27`** (was 1.24; changed 2026-12-18). govulncheck in CI found five standard-library vulnerabilities in Go 1.24.13, fixed only in 1.26.11+, including a `MaxBytesReader` server crash (GO-2026-6859) and multipart memory issues. 1.24 and 1.25 no longer get security fixes. No patch number, so `setup-go` and the `golang:1.27` Docker tag always pick up the latest patch release. Still meets the "1.23+" convention.
- **Next.js 16.5 with `cacheComponents` and `partialPrefetching` off**: the Next docs say neither is supported with `output: "export"`.
- **`trailingSlash: true`**: the export emits `en/index.html`, which works on any static host. Vercel is set to match.
- **Root `/` redirect**: static export has no middleware. Vercel redirects `/` → `/en/`, and `app/page.tsx` does a client-side redirect as a fallback for other hosts.
- **No web font download**: uses a system font stack with Hiragino/Noto Sans JP fallbacks. Builds work offline and Japanese text renders well.
- **ESLint `react/jsx-no-literals`** on `app/` and `components/` enforces the "no hard-coded UI strings" rule automatically.
- **Local API base URL**: Next rewrites are not allowed with static export, so local dev uses `NEXT_PUBLIC_API_BASE_URL=http://localhost:8080`. In production the value is empty (same origin through Vercel). CORS middleware will be added when the web app first calls the API (M3).
- **Dev dependencies added (all from SPEC §3 tooling):** vitest, @vitejs/plugin-react, jsdom, @testing-library/{react,dom,jest-dom,user-event}, @playwright/test, prettier, prettier-plugin-tailwindcss, eslint-config-prettier. `@types/node` was bumped from ^20 to ^24 for vitest 5's peer range.
- **npm 10.9.2 crashes** (`edgesOut` arborist bug) when adding vitest 5, so the lockfile was generated with `npx npm@11`. `npm ci` on npm 10 installs from it fine (verified). npm 11 blocked the install scripts of `@swc/core` and `@parcel/watcher`. Both come from next-intl's optional message extractor, which we don't use, and both ship prebuilt binaries.

### Milestone 2 (rules engine)

- **Safety buffer minimum 30 min** (`rules.MinSafetyBufferMinutes`), decided with the product owner: planning never goes above 27h 30m. Default stays 1h 30m. Added to SPEC §2.1.
- **Inside the buffer but legal = safe with a warning.** The legal max is still reported, labelled as risky in the UI.
- **The buffer applies to all three caps** (28h, 40h, 8h).
- **`MaxSafeMinutes` leaves exactly the buffer** (remaining ≥ buffer), matching the SPEC's 30-minute example; a shift of exactly that length shows `caution`, as §2.2 says.
- **Breaks on midnight shifts** are shared between the two days in proportion to the time on each; day totals always add up exactly (`// RULE:` comment in `shift.go`).
- **Standard mode applies a cap only where it can matter:** the class-day cap only to windows with a class day, the total cap only to windows with a vacation day.
- **The vacation daily cap counts towards hours left** on its own day only; in Standard mode the class-day cap does not limit work on a vacation day.
- **The max-length search keeps the proposed start and break.** A single shift over 24h is invalid input.
- **The "what if" busiest window** compares only the windows that contain the proposed shift.
- **Tokyo is a fixed UTC+9 zone** (Japan has no daylight saving), so nothing depends on the server's tzdata.
- **Mode is an int with Safe as the zero value**, so an unset mode is always Safe. `ParseMode`/`String` map to the `safe`/`standard` strings stored in the database.

### Security checks (2026-12-18)

- **gosec runs inside golangci-lint** (no new tool, under 1s). `math/rand` (G404) is allowed in `_test.go` files only.
- **Separate `Security` workflow**, parallel to CI so the build isn't slower: `govulncheck` for Go, `npm audit --omit=dev --audit-level=high` for the web app (reads the lockfile only, no install). It also runs every Monday to catch new advisories against unchanged code.
- **Dependabot** weekly, grouped to one PR per ecosystem (Go, npm prod, npm dev, Actions).
- **Secret scanning and push protection** were already on in GitHub, so no gitleaks.
- **Fixed now:** Postgres in docker-compose binds to 127.0.0.1 only; request logs record the chi route pattern (`/cal/{token}.ics`), never the raw path; security headers on every API response (nosniff, DENY framing, `default-src 'none'` CSP, no-referrer, `no-store`, HSTS); client `X-Request-Id` accepted only if it matches `[A-Za-z0-9._-]{1,64}`; production refuses to start without an explicit https `WEB_ORIGIN`, and any `WEB_ORIGIN` must be a bare origin (no `*`, path or credentials).
- **SQL injection:** gosec (G201/G202/G701) fails the lint step on SQL built with `fmt.Sprintf` or `+`; verified with a probe file. All queries go through sqlc parameters from M3.
- **Frontend:** `vercel.json` sends a CSP (`default-src 'self'`, no eval, no wildcards, only `accounts.google.com/gsi/` as a third party for Google Sign-In, `frame-ancestors 'none'`), HSTS, nosniff, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy and COOP `same-origin-allow-popups` (needed by the Google popup). `script-src` keeps `'unsafe-inline'` because Next's static export emits inline bootstrap scripts and static hosting can't use nonces; upgrade path is per-page script hashes generated after build. The E2E static server applies the same headers, so Playwright fails on any CSP violation (verified by breaking the CSP). ESLint bans `eval`, `new Function`, `dangerouslySetInnerHTML`, `javascript:` URLs and unsafe `target="_blank"`. Fixed a prefix bug and a malformed-URL crash in `scripts/serve-static.mjs`.
- **Browser storage rule (SPEC §14, added 2026-12-18 at the product owner's request):** only harmless UI preferences go in browser storage. `web/lib/storage.ts` is the only module allowed to touch it, with an allowlist of keys and values (tampered values read as null; works when storage is blocked). ESLint bans `localStorage`, `sessionStorage`, `indexedDB` and `document.cookie` everywhere else.
- **Still to do, by milestone:** M3: cap date ranges before `rules.Evaluate`, per-IP/per-user rate limiting, ownership checks on every referenced ID plus cross-user authorization tests, CSRF Origin + JSON content-type check, require `DATABASE_URL` with TLS in production, session cookie `__Host-` prefix. M5: multipart uploads kept in memory (no temp files), magic-byte type checks, per-user AI cache, atomic AI counters, prompt-injection guards. M3 (web): encode IDs in API paths (`encodeURIComponent`), call `clearPreferences()` on logout, CSRF header on writes. M8: push endpoint allowlist, constant-time cron secret, clear the SW cache on logout. M9: XLSX zip-bomb limit, CSV formula escaping. M10: RFC 5545 escaping in .ics feeds.

## Known issues / TODO

- `vercel.json` still contains `REPLACE_WITH_CLOUD_RUN_URL`.
- `GET /healthz` is not proxied by Vercel (only `/api/*` and `/cal/*`). That's fine because Cloud Run health checks hit the service directly.
- SPEC typos: §12 subsections are numbered 9.1–9.4, and §6 lists "per-day worked minutes" twice. Cosmetic only.

## Manual setup I (the human) still need to do

- [ ] Google Cloud project (Cloud Run, Cloud Scheduler)
- [ ] Google OAuth client ID for sign-in
- [ ] Gemini API key
- [ ] Neon Postgres database
- [ ] Vercel project (root directory `web/`)
- [ ] VAPID keys for web push (Claude Code can generate these locally)
