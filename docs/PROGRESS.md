# Progress

Claude Code updates this file at the end of every milestone.

## Current milestone

Milestone 4: Core UI (done, 2026-12-19, on `feat/core-ui`, branched from `feat/data-auth-v2` because PR #6 is not merged yet). Waiting for the go-ahead on Milestone 5.

**UI redesign (branch `redesign/ui-v2`, from 2026-12-28).** Not a milestone: a full redesign of every existing screen; features, rules engine and numbers stay the same. Working files are in `design-lab/` (ignored by git). The owner rejected all three Stage 2 directions; Stage 2B (retro Japanese worlds, `docs/UI-REDESIGN.md` Part 1) is done: Matchbox, Bathhouse and Pixel town are moving prototypes to compare in `design-lab/compare.html`. **The owner chose Pixel town (2026-12-29).**

- **Stage 3, the design system, is done (2026-12-29).** SPEC §12 and `docs/DESIGN.md` describe Pixel town. The parts are in `web/components/ui` and `web/components/town`, the drawings in `web/lib/pixel` (plain code, no packages), frames and icons are made by `web/scripts/draw-ui.mjs`, fonts by `web/scripts/fonts` (about 99 KB in all). A fresh critic reviewed it by day and by night; all 15 findings were fixed, among them two bugs: a tap on a message closed the open sheet and lost what was typed, and the keyboard focus was lost when a sheet closed.
- **The API has four new facts, all from `internal/rules` (SPEC §11):** hours left for each day (`left`), whole stretches over the limit (`over`), what removing each shift would do (`GET /api/calendar/fix`) and the next safe day for the same times (`nextSafeDate`). The interface needs them so that it never works out hours itself.
- **Stage 4, the screens, is done (2026-12-30).** Landing, onboarding, Home, the notice board, the calendar (month, 7 days, Fix), the shift sheet, the check and Settings are rebuilt as Pixel town. Each part had a fresh critic and a second round. One motion pass went over all screens. The old screens, their style sheet (`legacy.css`) and their drawings are deleted; the tests describe the new screens. Every fact the old tests protected has a home in the new ones.
- **Stages 5 (trying to break it) and 6 (final checks) are done (2026-12-30).** Five rounds with AI testers. Every round found at least one serious fault, also the fifth; all of them are fixed. After the last fixes the fifth tester's own steps and random tests were repeated and found no old hours, but no sixth round with a new tester was run.
- **After stage 6 (2026-12-31):** words typed while a new job, vacation or branch is being saved stay in the form ("Not saved yet"), and the next save changes the same entry (`use-typed.ts`). A tapped button takes the focus in Safari as in other browsers, so a closed sheet can give it back (`use-focus-on-tap.ts`). The browser tests were also run once on WebKit at iPhone size: three tests that use plain Tab fail there, because Safari's Tab skips buttons by default (Option+Tab reaches them). `trouble.spec.ts:39` can fail on WebKit when the computer is very busy, also without these changes.
- **Next:** this branch is separate from `main` and stays so (owner, 2026-12-31): no pull request, no merge. It is hosted at https://nokori-pixel-town.vercel.app, a Vercel project of its own (`nokori-pixel-town`, root `web`, production branch `redesign/ui-v2`): every push to this branch goes live there. `main` has its own project, `nokori-web`. On GitHub the first 11 commits of the redesign are one, because iCloud never gave some old git objects back; the full history is the local branch `redesign/ui-v2-full-history`. Milestone 5 (AI import) waits for the go-ahead.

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

### Milestone 3: Data + auth

- **Database:** migration `000001_core` (users, sessions, limit_settings, jobs, branches, shifts, vacation_periods) applied with golang-migrate from files embedded in the binary (`make migrate`, `make migrate-down`). sqlc queries in `internal/store/queries`, every one scoped by `user_id` (`make sqlc` regenerates via the official Docker image).
- **Auth:** `POST /api/auth/google` verifies the Google ID token (google.golang.org/api/idtoken: signature, audience, issuer, verified email) and starts a 30-day session: random 256-bit token, stored as a SHA-256 hash, sent as an httpOnly + SameSite=Lax cookie (Secure in production). `Authorization: Bearer` is accepted too. `POST /api/auth/logout`, `GET/PATCH /api/me`.
- **Demo:** `POST /api/demo/session` creates a demo user with 2 jobs (3 branches), 14 shifts over 3 weeks (a window at caution today and one projected over next week, checked with the rules engine in `demo_test.go`), and one vacation period. Demo user and session last 24h; expired demo users are deleted when a new demo starts.
- **CRUD:** jobs, branches, shifts (Tokyo `date` + `HH:MM`, midnight-crossing), limit settings (validated by `rules.Settings.Validate`), vacations. Errors use the `{error:{code,message}}` envelope.
- **Security:** CORS allows only `WEB_ORIGIN`; POST/PUT/PATCH must be `application/json` (blocks cross-site form posts); per-IP rate limits on sign-in (10/min) and demo creation (10/hour); per-user limit of 600 requests/min. Logs never include tokens, bodies or personal data.
- **Web:** `lib/api.ts` has typed methods for every new endpoint.
- **Time zones:** each user can have their own IANA time zone (default Asia/Tokyo); the engine and API use it, with daylight-saving tests.
- **Tests:** database tests on real Postgres 16 through testcontainers-go (skipped locally without Docker, fail in CI). Authorization tests: 13 cross-user requests all return 404 and leave the other user's data untouched. Schema-constraint tests, migration up/down/up, session expiry at exactly the TTL, demo expiry, rate limits, CORS, client IP parsing. Vitest: 35 tests.

### Milestone 4: Core UI

- **API (thin wrappers around `internal/rules`):** `GET /api/status` (hours left today and the tightest day in the next 14 days, the window behind the gauge, busiest week and alerts over the next 4 weeks, next 7 days), `GET /api/calendar` (per-day totals and the worst status of any window containing each day, at most 62 days), `POST /api/check-shift` (verdict, issues, max safe and legal max, what-if busiest week, overlapping shifts; `excludeShiftId` checks an edit). Table tests at exactly the max safe length, exactly the legal limit and one minute over.
- **Pages:** landing (headline, 28-hour rule, phone mockup, Try the demo, Google sign-in, disclaimer, install hint); onboarding (permit → classes note → jobs → vacations, every step skippable); dashboard (gauge with buffer marker and Standard-mode bars, busiest week, tightest upcoming day, alerts, next 7 days, quick actions, no-permit warning, no-jobs empty state); calendar (month and week, job colours, day totals, vacation shading, over/caution outlines, legend, day panel); settings (profile, permit, language, searchable IANA time zone, jobs and branches with archive, limits with Safe/Standard explanation and buffer ≥ 30 min, vacation periods with edit).
- **Sheets from anywhere:** add/edit shift (live check, overlap warning that blocks Save, server refusal shown after an optimistic save, two-tap delete with Undo) and "Can I take this shift?" (verdict, max safe length, risky legal max, what-if, "Use the max safe length", "Add this shift"). Shortcuts N and C on desktop.
- **Background motion: the rolling window (2026-12-19):** `components/scene.tsx`. Landing: a band of sample days (each a midnight-to-midnight sky with glowing shift bands in job colours) sliding one day at a time under a fixed "Any 7 days in a row" window, pausable (`sceneMotion` preference). A first try with a Tokyo skyline was not original enough.
- **Home, creative pass (2026-12-19):** the user found the board's bar strip boring. The 4 weeks are now railway signals on a track inside the board (`components/signals.tsx`), lit by the engine's status, with a train that stops before the first red one (`trainStop`); "Right now" is a split-flap display (`components/flap.tsx`); "This week's route" is a clock-face dial with shifts as arcs at their real times and the engine's 7-day total in the middle (`components/week-dial.tsx`, geometry in `lib/dial.ts`, table-tested including midnight crossings). The alert chips, the stations list and the walking window are gone (the signals carry the same weeks). Entrance animation plays once per page load (`useIntro`), never with reduced motion.
- **Softer signal lamps (2026-12-19):** the user said the lamp glow hurt their eyes. Lit lamps are matte with a small halo and fade on instead of flickering; the board's corner glow is dimmer.
- **Home clarity pass and theme switch (2026-12-19):** "Right now", the dial's "to spare" and the signals described different 7-day windows without saying so, and "6h to spare" was wrong in practice (adding it today would break a window that reaches back into past days). Now: the board is full width; "Room today" (split-flap, hours and minutes) names the binding limit and its dates (SPEC §2.2); the caution line names the week; signals are labelled with their dates (`rangeShort`, no years); the track has a "Today" platform and a buffer stop, and the headlight only shines on a red signal; the dial's middle shows hours booked and the shift count, never room; the glow is replaced by a status line across the top. Dial and "Next 7 days" sit side by side below (container queries). Theme: Match device / Light / Dark in Settings → Appearance and in the sidebar (`components/theme-switch.tsx`, `lib/theme.ts`), saved as the allowlisted `theme` preference and applied before first paint by `THEME_BOOT_SCRIPT` (`lib/storage.ts`); `dark:` now follows `data-theme`. The demo banner moved into the content column so the sidebar's Sign out is no longer cut off. Segmented controls are 44px tall.
- **Calendar status line under the limit (2026-12-19):** days with room now carry a thin teal line along the top (SPEC §11: "teal while there is room"), so a week the user fixes turns teal instead of going blank. Three shapes as well as three colours: thin solid (room), dashed (inside the buffer), thick solid (over). Legend gained "Week with room to spare", ordered room → buffer → over.
- **Foundations:** design tokens (light + dark, every text pair AA, lowest 4.62:1), UI primitives (button, card, Radix dialog sheet, fields, segmented control, skeleton/empty/error states, toasts), `lib/query.tsx` (in-memory cache with prefix invalidation and optimistic updates, nothing in browser storage), `lib/dates.ts`, `lib/format.ts`, `lib/gauge.ts`.
- **Tests:** Go: status/calendar/check-shift handler tests. Vitest: 93 (dates, gauge, cache, check verdicts at the limit and one minute over, shift sheet overlap and delete, landing demo flow, time-zone search). Playwright: 29 on phone and desktop against the static build with an in-memory fake API (`e2e/fake-api.ts`), including CSP checks on signed-in pages. Also run by hand against the real Go API and Postgres (overlap, save, London time zone, vacation edit).

## Next

Milestone 5: AI shift import (extractor interface, Gemini implementation, validation + retry, review UI, FakeExtractor, demo samples).

## Decisions made

- **Go module path `github.com/daksh1503/nokori/api`** (matches the user's GitHub account).
- **`go.mod` says `go 1.27`** (was 1.24; changed 2026-12-18). govulncheck in CI found five standard-library vulnerabilities in Go 1.24.13, fixed only in 1.26.11+, including a `MaxBytesReader` server crash (GO-2026-6859) and multipart memory issues. 1.24 and 1.25 no longer get security fixes. No patch number, so `setup-go` and the `golang:1.27` Docker tag always pick up the latest patch release. Still meets the "1.23+" convention.
- **Next.js 16.5 with `cacheComponents` and `partialPrefetching` off**: the Next docs say neither is supported with `output: "export"`.
- **`trailingSlash: true`**: the export emits `en/index.html`, which works on any static host. Vercel does _not_ set `trailingSlash` (it would 308 `POST /api/x` to `/api/x/` before the rewrite, and the Go router 404s on the slash); Next already emits trailing-slash links, and `/en/` serves `en/index.html` either way.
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

### Milestone 3 (data + auth)

- **Time storage (SPEC §5 asked us to pick one):** shift start/end are `timestamptz` instants; the API speaks the user's local `date` + `HH:MM`, where an end at or before the start means the next day (`endsNextDay` in responses, also for an end of exactly 00:00). Vacation dates are plain `date` columns (calendar days in the user's zone, both ends included). All API timestamps are UTC.
- **Per-user time zones (requirement added 2026-12-18, SPEC §5 and CLAUDE.md updated):** `users.timezone` is any IANA zone (default `Asia/Tokyo`), set with `PATCH /api/me`; the Settings picker comes in M4. The rules engine takes it as `rules.Settings.Location` (nil = Tokyo) and splits minutes at the user's midnight; shift times are wall-clock times, so daylight-saving nights count their real hours (tested for London and New York; the fuzz test also runs across a clock change). Changing the zone keeps every shift at the same moment and shows it in the new zone. The limits are always Japan's; other countries' rules are Phase 2. Zone data is compiled into the server (`time/tzdata`), so no library and no host files are needed.
- **Ownership in the schema:** child rows reference `(id, user_id)` (and shifts reference `(branch_id, job_id)`), so the database itself refuses a row pointing at another user's job or a branch of a different job. Another user's row always answers 404, the same as a missing one.
- **Expired sessions are deleted at every sign-in** (decided 2026-12-18): Google and demo sign-in both run `DeleteExpiredSessions` in the sign-in transaction. Expired sessions were already refused; this keeps the table small. M8's daily job can still sweep.
- **Vacation periods can be edited** (decided 2026-12-18): `PATCH /api/vacations/{id}` changes the label and/or dates of the user's own period; the whole period is re-checked (end ≥ start, at most 366 days). Another user's period answers 404.
- **Overlapping shifts are rejected** (decided 2026-12-18, SPEC §2.1): creating or editing a shift that overlaps another of the user's shifts (any job) returns `409 overlapping_shift` with `conflicts` (the existing shifts in the way, in local time) for the UI to show as a warning. Migration `000002` adds a `btree_gist` exclusion constraint so the database refuses overlaps too, even from two requests at once. Touching shifts (22:00 end, 22:00 start) are allowed. Other users' shifts never conflict.
- **Deleting a job that has shifts is refused (409 `job_has_shifts`)**; archive it instead, so worked hours never drop out of the limit calculation. Deleting a branch keeps its shifts (branch becomes empty).
- **`permit_status` defaults to `comprehensive`**; onboarding (M4) asks the user.
- **The session token is never in a response body**, only in the httpOnly cookie. Bearer is accepted for future native apps; issuing tokens to them is left for when they exist.
- **Google sign-in is optional in development** (no `GOOGLE_CLIENT_ID` → 503 `google_signin_disabled`; the demo still works). `DATABASE_URL` and `GOOGLE_CLIENT_ID` are required in production.
- **Per-IP limits use `TRUSTED_PROXY_HOPS`** (0 locally, 2 behind Vercel → Cloud Run) to pick the client from `X-Forwarded-For`, ignoring entries a client could forge. Limits are in memory, so per Cloud Run instance.
- **sqlc runs from its Docker image** (`make sqlc`): its Go module can't be run with `go run`, and this keeps it out of `go.mod`.
- **New Go dependencies (SPEC §3 plus the approved one):** pgx/v5, golang-migrate/v4, testcontainers-go (tests only), and google.golang.org/api for ID-token checks (approved 2026-12-18; it brings a large indirect dependency tree).
- **`migrations.FS` is a package-level `embed.FS`**: Go's `//go:embed` needs a package variable. It is read-only.

### Milestone 4 (core UI)

- **New web dependencies (both listed in SPEC §3):** `lucide-react` (icons) and `@radix-ui/react-dialog` (accessible sheets). Other Radix primitives weren't needed: native `<select>`, radio-based segmented controls and `<details>` cover the rest. Recharts waits for the timeline/earnings milestones.
- **No data-fetching library:** a ~150-line cache (`lib/query.tsx`) does shared reads, prefix invalidation and optimistic updates. It lives in memory only (SPEC §14).
- **All hour figures come from the API.** The UI never adds up hours: the gauge, bars, verdicts and max lengths are drawn from `status`, `calendar` and `check-shift`. An optimistic shift shows no worked time until the server answers.
- **Overlaps are caught before saving:** the live check returns the overlapping shifts, so Save is disabled with the warning; if the server still refuses (a race), the sheet reopens with the conflict.
- **A shift that goes over is saved, with a "Not safe" warning first** (confirmed by the product owner 2026-12-19, SPEC §2.3): students enter upcoming shifts, often a month ahead, to see whether everything fits; the warning lets them change shifts or ask their manager to remove one. Only overlapping shifts are refused.
- **The legal caps (28h/40h/8h) are read-only in Settings** (confirmed by the product owner 2026-12-19, SPEC §12.13). Only the mode and the safety buffer are editable.
- **Onboarding is shown when a signed-in user has no jobs** (no extra database field). The classes step is a note until Milestone 9.
- **Home redesign (2026-12-19, owner: "the main page looks so ugly"):** Home now answers "Is next month OK?" first (owner's choice): a one-sentence answer, a 4-week outlook chart (one bar per day = the 7 days up to that day, cap as a ruled line, buffer as a highlighter band, red only above the cap; tap/drag/arrow keys explain each day), "Weeks to fix" rows linking to the calendar, then "Right now" (a smaller gauge) and the next 7 days as planner rows. Visual language from a student's techō: ruled lines, highlighter-yellow for caution, red pen for over; one border-only sheet style instead of identical shadowed cards with icons. SPEC §12 design direction and Home updated first. The API's `GET /api/status` gained `outlook` (window ending each of the next 28 days: the tightest 7-day cap as `window`, the tightest meter of all as `binding`, so a vacation day over 8h still shows), with table tests at the buffer, the limit and one minute over. Design guidance: Anthropic's `frontend-design` skill. The `impeccable` skill was tried and removed (it ran a downloaded binary, called its author's server and put instructions in its output).
- **Second design pass (2026-12-19, owner found the first redesign ugly, Settings too):** design skills chosen by the owner, led by `design-taste-frontend` ("spotlight" direction), `frontend-design`, `emil-design-eng` and the `better-*` set (`refero-design` supplementary only). Ink-and-paper palette (neutral greys, teal only for the main action), Figtree self-hosted under `public/fonts` with its OFL licence (an asset, no npm package), neutral chart bars with amber/red only in the buffer/over parts, Home as one raised panel plus quiet hairline lists, Settings as grouped rows with a section index, buttons that scale on press, semibold instead of bold. All colour pairs re-checked for AA (graphics ≥ 3:1).
- **Third design pass (2026-12-19):** the owner found the calm version boring; of three mockups (washi notebook, bright, Tokyo train line) they chose the train line. Home is now a departure board, 4 weeks as stations (`lib/line.ts`, table-tested: severity first, exactly-at-limit and one-minute-over cases, vacation 8h vs 40h) and this week as a route; the outlook chart and gauge were removed. Calendar status is a top strip; "Fix this week" opens month view with the window outlined and a live banner that confirms the fix (owner reported the week's marks silently vanishing). Limit mode became two choice cards. The bright amber line (#e5a92e) is 2.1:1 on white: it is always paired with text, never the only signal.
- **Interface review (2026-12-19, `better-interface` with the `better-*` skills, `visual-qa-testing`):** fixed horizontal scroll at 320px / 200% zoom (route stops now flex), status by colour alone (calendar: dashed amber vs solid red strip, status in each day's accessible name; board chips: icons and status in the name), the danger red on the non-destructive Fix action (now ink), the amber graphic below 3:1 (light `--caution-mark` #c08608, 3.16:1 on white), route stops whose accessible name didn't start with the visible text, and the `browsing-topics` Permissions-Policy entry Chrome rejects.
- **Colour key toggle** (branch/job/status/custom) is Milestone 10; the calendar colours by job for now with a legend.
- **Dates are handled as plain calendar strings** (`lib/dates.ts`) and today's date comes from the user's IANA zone, so the browser's own zone never shifts a day.
- **`scripts/serve-static.mjs` can proxy `/api/*`** to a local Go API (`API_PROXY=http://localhost:8080`), matching Vercel's rewrite, to try the static build end to end on one origin.
- **Fixed from Milestone 3:** the shift response still carried an unused `overlapsWith` field (always null); removed here. PR #6's branch still has it until this branch is merged.

### The demo runs in the browser (2026-12-31)

- Asked for by the owner: "Try the demo" works on a site without a backend. Real accounts still need the hosted API; only the demo uses the engine in the browser.
- **It is the real API, not a copy of the rules:** `api/cmd/demo` compiles the router, validation and rules engine to WebAssembly. Only the store differs: `store.Store` is now an interface with two versions, `store.Postgres` and `internal/memstore`. A new query goes into `store.Querier`, and memstore does not compile until it has it.
- **Kept apart:** `web/lib/demo.ts` sends every request of a demo to the worker and none to the server; without a demo it is the reverse. Signing in with Google ends a demo first.
- **Proof that both agree:** the API's own tests also run on memstore (`memory_test.go`), and `demo-engine.test.ts` asks the committed file all 189 answers in `e2e/recorded`. 185 came from the real API on Postgres; 4 were added later from the committed file itself (see the next section).
- **After changing Go code run `make demo`** and commit `web/public/demo` and `web/scripts/demo-sources.json`; a web test fails until then. The file is committed because Vercel's build has no Go.
- **A refresh ends the demo**, because shifts may not be kept in browser storage (SPEC §14). The visitor lands on the landing page and can start again. The sign over the screens says so.
- **Size and speed:** 3.0 MB. It is downloaded and started one second after the landing page has loaded (owner, 2026-12-31), but not for signed-in users, and with the browser's data saver on only on the tap. Measured from tap to Home on a Mac: about 0.3 s once it is there, which takes roughly 1 s at 30 Mbps, 3 s at 10 Mbps and 9 s at 3 Mbps; who taps earlier waits for the rest. After that an answer takes 1 to 3 ms. Not measured on a real phone.
- `GET /api/me` answered with 404 counts as "not signed in": a site without an API behind it.

### Checks on every push (2026-12-31)

- **This branch had no checks** although every push goes live. Now every push to it is checked. The first run was green: all 174 browser tests (12 parts), 987 unit tests (2 parts), the Go tests and every other check.
- **Measured, from push to the last job:** 80 s with empty caches, 71 to 88 s with full ones, depending on how long GitHub takes to give a machine. About 9 s of that is GitHub starting the machines. The slowest job was a browser part (61 s): 19 to 36 s go to installing the browser and its fonts, 8 to 18 s to the tests. More parts would hardly help.
- **Known:** in two of the first four runs one of Ubuntu's servers sent the 22 MB of fonts for one browser part so slowly (170 KB/s) that the job took about three minutes. A time limit for silence does not help, because the data keeps coming. So the fonts are kept in GitHub's cache, and every job ends after 5 minutes at the latest. The package lists (7 MB) still come from Ubuntu.
- **A push whose checks fail does not go live.** `checks.yml` starts the other three workflows, and its last job, "Ready to go live", passes only if every check passed or was not needed. Vercel (project `nokori-pixel-town`, Deployment Checks) keeps the version before online until then. Renaming that job means changing it in Vercel too. First push with it: built after 42 s, live after about 2 min 20 s, and the version before was online all the while.
- **Skipped only when it cannot matter:** documents alone skip the API and web checks, `web/` alone skips the Go checks (`.github/scripts/needed-checks.sh`). The comparison is with the last push that passed, so a change of documents after a failed push does not take the failure live. `main` has its own workflows.

### Tests that could not fail (2026-12-31)

- **What was looked for:** tests that compare a value with itself or with a copy of the same formula, that pass on an empty list, or that never reach their check. All were read; each suspect in the web unit tests, `auth` and `config` was tried by breaking the code behind it. Those breaks went unnoticed before and are caught now.
- **Rewritten:** contrast of the drawn frames (now read from the pictures in `pixel-frames.css`), the exact list of outside addresses in the CSP, the side of each box in the room, the bed in the houses, the student at work, the futon, the pauses in the street, the landing page without Google, deleting a job, the seeded numbers; in the browser: the demo (now really adds a shift), signing out, changing a shift; in Go: the token hash, the configuration, the list of shifts of another user.
- **Removed:** `timezone.test.ts` (its first two tests moved to `zone-search.test.ts`, the third repeated what the search tests check) and the exports only it used.
- **Found on the way:** two browser tests failed now and then on a busy computer, because a shift that stays open for a moment is checked and that answer was not recorded. Four answers were added to `demo.json`. They come from the demo engine, so for them `demo-engine.test.ts` only guards against later changes.
- **Now:** 987 unit tests, 174 browser tests.

### UI redesign, stage 6 (2026-12-30)

- **Checks after the last change of code:** ESLint, Prettier, TypeScript, 963 unit tests, 164 browser tests (Chromium, phone and desktop size), `go test ./...` and golangci-lint all pass.
- **Pictures:** every screen was photographed in its states, light and dark, at 390 and 1440 px, with movement off. The director looked through them, most of them side by side at reduced size: good for finding something broken, not proof of every small word. The figures were compared with the API by the testers of stage 5.
- **Found while testing the start command:** when the landing page was left, one last picture could still be drawn without a size and threw an error nobody sees (2 of 6 times with "Try the demo"). A scene that has left the page draws nothing now (15 tries without the error; `scene.test.tsx`).
- **One main key:** a saved shift opened without a change has "Save the change" as its main key; the suggestions step back.
- **A last AI reader without any notes** read today's answer, the problem days and the next free day correctly from four pictures, and called it "a cosy retro Japanese pixel game", not a planner. It distrusted "29h" because the shifts add up to 30h, so "7 days" now says "Unpaid breaks do not count." It would take the "Movement" and "Day" switches out of the sky on Home; they stay for now.
- **Known and accepted:** long job names are cut in the houses of "7 days" (the box has them in full); the shift keys there are 36 px wide at 320 px; at 200% text on a 320 px screen some words break inside; on phones a message can cover other words for a few seconds; one pause of about 0.4 s when the calendar opens on a processor slowed 6 times; when both the answer to a time zone change and the question after it are lost, the old zone's name stays until the next refresh.
- **Not tested:** real phones, Safari and Firefox, a real screen reader, real students, a native Japanese reader for the new sentences.

### UI redesign, stage 5 (done 2026-12-30)

- **Hours are counted in the student's chosen time zone.** The owner decided this again after the testers showed that choosing Los Angeles can turn "2h over the limit" into "2h 30m left". SPEC §5 stays as it is and the engine is unchanged. The time zone box in My room warns before a change: "This changes how days are counted. If you work in Japan, keep Asia/Tokyo."
- **`POST /api/check-shift` also answers with `tightest`** (from `internal/rules`): the 7 days and the limit that come closest with the new shift. A "Yes" names that limit; before, it could name 40h while a 28h week decided.
- **No old hours while something is being saved.** `cache.whileSaving` marks shifts, status and calendar; screens show "Counting again" when it takes long.
- **A failed save, sign-out or list of branches is always said,** with a way to try again. The words come from our own list by error code (`lib/error-words.ts`), never from the server.
- **Limit changes are saved one after the other,** each built from what the server has at that moment. The API takes all limits at once, so an older copy could turn Safe back into Standard. After a failed change, limits and hours are asked for again: the server may have saved it (`QueryCache.change`, `inTurn`).
- **A lost answer is not "Not saved".** Without an answer nobody knows, so the app says "We don't know if this was saved" and leads to the calendar.
- **"Is under the limit now" is only said when nothing else on those days is over.** Else Fix names the next problem and goes on; the shifts removed so far stay on the list for the manager.
- **Midnight:** every screen changes to the new day by itself (`useToday`).
- **Old hours stay old.** What the calendar keeps while it loads counts as current only if nothing failed or is still being counted again (`useLast` in `use-days.ts`). The reviewer's failing orders of events are tests now.
- **Fix foretells what the calendar shows afterwards.** It used to look only at the asked days and could name a smaller problem than the one that was left. It now looks four weeks to each side.
- **A day with two problems names both** in its box.
- **"Can I take this shift?" drops its answer** as soon as anything that changes the hours is being saved (shift, limit, vacation, time zone), and asks again when it is through. It used to watch shifts only.
- **A late answer about the student changes only what was asked for,** so a slow name change cannot bring back an old work permit.
- **Another device:** when the student comes back to the app after 15 seconds or more, everything on the screen is asked for again (`useRefreshOnReturn`). Before, hours changed on the phone stayed old on a laptop until the next change or the next day.
- **Random testing:** about 1,600 random orders of changes, slow, failed and lost answers on Home, Month, "7 days" and the check end without one old amount on the screen after 1.3 seconds.
- **Home's signs never go away once they are there:** they swing when the hours arrive instead of dropping in again, because they are keys.
- **In a low window or with very large text** the keys of the Shifts board scroll away with the list, and the title of My room is only spoken, so that it cannot cover the law sign.
- **Standard mode** asks for the university's word wherever class and vacation days are mixed: Home, My room, the day box and "7 days". This also holds where only class days are counted.
- **Smoothness** (processor slowed 6 times, 390x844, no graphics card): at rest, scrolling and the answer of the check have no frame over 50 ms; one pause of about 0.4 s when the calendar map is painted for the first time. Memory stays level over 16 rounds through the screens, and a hidden tab draws nothing.
- **Large text:** heights and columns that depend on the text are media queries in `em`. Letters painted on a picture (the law sign, the title of My room) keep the size of the picture; the list below says the same in text.
- **A device with a wrong date** gets "Check the date" on Home instead of hours of another day.
- **Speed** (Lighthouse 13, phone settings, compressed as a host does, middle of three): landing 100, Home 89, Calendar 88, My room 100; accessibility 97 to 100. The local test server does not compress, so measured directly Home scores 75: that is the server, not the app.

### UI redesign, stage 4 (2026-12-30)

- **A picture never says what the words have taken back.** After a change the hours are "known", "counting" or "old" (`lib/use-slow-refresh.ts`). While they are not known, the lunch box has its lid on, the map is bare earth without signs, a futon waits, and no old amount is shown. Snow only ever means "no time left"; past and unknown days are bare earth.
- **Reading requests give up after 25 seconds** and then count as a lost connection, with "Try again". Saving never gives up by itself, because the server may have saved.
- **The check** opens with "Which shift?" and "Check these times". When a check fails there is "Try again", and "Add it, not checked" for the shift sheet. Changing only the note or the branch needs no check.
- **Yes, Risky, No:** exactly the recommended maximum is a "Yes", one minute more is "Risky".
- **Problems are listed by date**, the first one first, on Home, the board and the calendar. A link to a problem names both ends (`/calendar?fix=…&to=…`), because a vacation day over 8h and the 7 days from it can begin on the same day.
- **Onboarding** saves the permit and the buffer the moment they are picked. All steps stay in place, so "Back" loses nothing.
- **Movement:** 10 pictures a second at rest, 30 while something moves, none under a full sheet or in a hidden tab. The walk to a near place takes 0.40 s, not the 0.3 s we aimed at: shorter, it cannot be seen. With the keyboard there is no walk. A slip taken off the notice board has no animation of its own; the message with "Undo" says it.
- **Messages** stand at the foot of the picture on phones (Home, calendar), so they never cover the answer or the keys at the top.
- **Jobs and branches come in a stable order** (`ORDER BY archived, created_at, name, id`): two made in the same moment used to change places. No change to the saved data.
- **`lucide-react` is removed:** all icons are our own pixel drawings (SPEC §3).
- **Browser tests** replay recorded answers of the real API (`web/e2e/recorded`). A question that was not recorded fails the test. To record again, delete the file and run `RECORD=http://127.0.0.1:8080 npx playwright test --workers=1` against a local API. They do not notice when the API itself changes; the Go tests cover that.
- **Known:** late in the evening the answer can still say "24h+ left today": it is the limit's room, and a shift may run past midnight, but the day itself is nearly over.

### UI redesign, stage 2B (2026-12-28)

- **The owner rejected The Box, The Opening and The Return:** "They look like a time management app." New order: Nokori must feel like stepping into a small retro Japanese world, full of animation and personality. Full text in `docs/UI-REDESIGN.md` Part 1, which wins over Part 2.
- **Six worlds** were each designed by one lead as moving sketches: Matchbox, Bathhouse, Coffee shop, Pixel town, Cassette, Meal ticket machine. All figures come from the real Go rules engine, compiled to WebAssembly for the lab only (4,510 answers compared with recorded API responses, no difference).
- **Logo-hidden test:** one cold reader per world, without any project notes. Every one called their world a "game" or an "old machine", none a planner or dashboard, and all read today's room, the problem week and the next free day correctly. One reader each: a good sign, not proof.
- **Judging:** three judges (student, designer, truth and accessibility), 15 pairs each: Matchbox 13, Bathhouse 12, Pixel town 11, Ticket machine 5, Coffee shop 4, Cassette 0. The first three are being built.
- **Rules the sketches broke, now fixed rules for any design:** without a work permit the check never says yes; Fix shows the choices and asks, it never picks a shift; shifts already worked are never offered for removal; an old verdict disappears the moment day or time changes; amounts never count through false values; the buffer tag says how much of the buffer is really left.
- **Words:** "Near the limit", "At the limit" and "1h over the limit" replace "Close" and "Full", which readers took for a closed shop or a full box. A "no" says "with this shift, 4–10 Jan would be 34h". Japanese beside the English was checked by a separate copy-editing pass (for example never 入れません alone, which reads as "you cannot come in").

- **The three prototypes (finished 2026-12-29)** run on the real engine with every screen, day and night, phone and laptop, and 12 to 15 short films each. A fresh critic tested each one, its faults were fixed, and a second checker confirmed the fixes. Their own self-tests pass: Matchbox 113, Bathhouse 93, Pixel town 87. Not tested: a real phone, a screen reader, a native Japanese reader.
- **First-time readers** got the dates, shifts and answers right in all three. They still gave the app labels such as "calendar app" or "time tracker", because it is about hours. On the calendars: Pixel town "more a place", Matchbox "a place that is also a planner", Bathhouse "planner", even after it was redrawn as pools and laundry lines.
- **More rules for any design, found by the critics:** calendar rows always run left to right; a day without time left says so ("0h left"), never an empty space; past days never show time left; an unfinished time ("23:3") gets no answer; removing a shift asks first and can be undone; the vacation 8h rule names its day, not a 7-day range; "Fix" is not offered when everything in the stretch is already worked.
- **Past times:** the check never says yes to a time that has passed. Adding must still accept a shift that was worked but forgotten, with neutral words ("Add to your record"). The Matchbox prototype refuses it; the real app must keep today's feature.
- **Owner's choice, 2026-12-29: Pixel town.** Known weak point to solve first: on a phone its calendar rows show four days, not a full week.
- **Open design question for the chosen world:** every reader found the overlapping "near / at / over the limit" date ranges confusing.

### UI redesign, stages 0 to 2 (2026-12-28)

- Six directions were designed separately, then judged by three reviewers (a tired student, a senior designer, a truth and accessibility reviewer) and by readers who saw one picture without any explanation. Pairs won out of 15: The Box 13, The Opening 11, Headroom 8, The Return 7, Squeeze 4, The Space 2. The Return went through instead of Headroom, because Headroom was The Opening turned on its side and drew every amount above 12h at the same height.
- Whichever direction is chosen, these findings hold for the real app:
  - The legal maximum leaves the headline. Next to "No time left today" every reader took it for a contradiction. It sits behind "What does the law allow today?", still labelled risky.
  - "Safety buffer" is explained at first use on a screen: time kept free in case a shift runs late.
  - Over, full (exactly the limit) and close are three different words, each stretch on its own line with its dates.
  - A suggested day must pass a real `check-shift` call. In the demo, Mon 11 Jan has 3h 30m left, so it does not fit a refused 5h shift; Tue 12 Jan does.
  - A clean "Yes" means no overlaps and `proposedMinutes <= maxSafeMinutes`. `safe: true` alone also covers shifts that use up the buffer.
  - `maxSafeMinutes` ignores overlaps with other shifts, so a longest length is shown only when it does not run into one.
  - Hours left on neighbouring days are one shared amount. The screen says so and never invites adding them up.
- Possible API addition, to build only if the chosen direction needs it: hours left per day on each `outlook[]` entry in `GET /api/status`. Today that needs one `?date=` call per day.
- Two fresh reviewers voted on the finished prototypes without knowing their names. Student: The Box, The Return, The Opening. Designer: The Return, The Opening, The Box.

## Known issues / TODO

- `vercel.json` still contains `REPLACE_WITH_CLOUD_RUN_URL`: sign-in does not work on the hosted sites yet. The demo does.
- `GET /healthz` is not proxied by Vercel (only `/api/*` and `/cal/*`). That's fine because Cloud Run health checks hit the service directly.
- SPEC typos: §12 subsections are numbered 9.1–9.4, and §6 lists "per-day worked minutes" twice. Cosmetic only.

## Manual setup I (the human) still need to do

- [ ] Run `cd api && make migrate` once on any database you use (local compose is already migrated)

- [ ] Google Cloud project (Cloud Run, Cloud Scheduler)
- [ ] Google OAuth client ID for sign-in
- [ ] Gemini API key
- [ ] Neon Postgres database
- [ ] Vercel project (root directory `web/`)
- [ ] VAPID keys for web push (Claude Code can generate these locally)
