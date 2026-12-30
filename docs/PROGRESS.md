# Progress

Claude Code updates this file at the end of every milestone.

## Current milestone

Milestone 4: Core UI (done, 2026-12-19). Milestones 1–4 and the follow-up Home/theme fixes (PRs #1–#3, #6–#9) are all merged into `main`. Waiting for the go-ahead on Milestone 5.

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

### Redesign: "Time as light" (2026-12-28, branch `feat/ui-redesign`)

The product owner asked for a high-tech UI that makes people say "wow" on Home, Calendar and Settings. Replaces the Tokyo train line. The landing page is pixel-identical to before (checked in both themes, desktop and phone).

- **Idea:** a day is a strip of sky, midnight to midnight, and shifts glow in it. The sky over Japan at this minute is behind every signed-in page (`components/sky.tsx`, colours in `lib/sky.ts`), 残り is shown in LED digits (`components/dot-digits.tsx`), and Home has a glass 7-day window you drag over 34 days (`components/home/rolling-window.tsx`). Calendar: month, week and day are strips of the same sky. Settings: a control panel that draws what each setting does. Add shift and "Can I take this shift?" share a planner with a draggable day.
- **No new dependencies.** The sky is a small hand-written WebGL shader with a CSS fallback; page and month changes use React's `<ViewTransition>`.
- **Three reviews, then fixes** (visual, correctness, accessibility). The ones that mattered most, several of them older than the redesign: an old "Safe to take" stayed on screen while new times were being checked, and Save worked without a warning; Home kept yesterday's figures after midnight; days were called "Free" when the shifts request failed; opening a healthy week said "Fixed"; a five-digit year crashed the app; a failed save in Settings overwrote a newer one that had worked; closing a sheet while it saved could lose typing; "max safe length" was an hour off on nights the clocks change.
- **Checked:** 364 unit tests and 45 end-to-end tests pass (1 skipped: a desktop shortcut on the phone project). axe finds nothing in 32 views (Home, month, fixing a week, week, Settings, both sheets; desktop and phone; light and dark). Home does not move while it loads, and the calendar keeps its height through months, weeks and slow connections (both tested). With the CPU slowed 4×, worst frame while dragging the window 33 ms on desktop and 50 ms on a phone.

### Night sky landing and a new light mode (2026-12-31, branch `feat/night-sky`, from `feat/ui-redesign`)
- The owner picked this design again from a recording, likes the dark version, and asked for a landing page that matches and a better light mode. SPEC §9.1 and §9.2 updated first.
- **Landing:** opens on the same sky as Home (it runs from midnight to the time in Tokyo), with the 残り LED digits reading out the hours left in the rolling 7-day window under them. The phone mockup and icon cards are gone; the rule is drawn as three pictures. The sample's figures (`web/lib/landing-sample.ts`) were worked out by `api/internal/rules`; a test catches them drifting from the shifts drawn.
- **Light mode:** the same sky with its light turned up (`LIGHT` in `web/lib/sky.ts`), white rail, sky-tinted page, cleaner day strips, bright shift blocks with dark ink (`.shift-block`), cobalt for today and the selected day (`--pick`). Contrast is tested for all 1440 minutes in both themes. Dark mode keeps its colours.
- **Live** at https://nokori-web-vert.vercel.app since PR #16. `vercel.json` still has the placeholder API address, so real accounts need a hosted API; the demo no longer does (below).

### Hours left by day, exact dates and the Fix list (2026-12-31, branch `feat/night-sky`)
- **API:** identical to `api/` on `redesign/ui-v2`: `left` for each day and `over` in `GET /api/calendar`, `over` in `GET /api/status`, `GET /api/calendar/fix`, and `tightest` and `nextSafeDate` in `POST /api/check-shift` (SPEC §11). No migrations.
- **Calendar:** today and later days show the hours left if work is added on only that day, with one sentence saying so; they are never added up. The chosen day names the limit and its 7 days. Stretches over the limit are listed with their exact dates, on Home too.
- **Fix list** (`components/calendar/fix.tsx`): each shift that has not started, with what removing it alone would do, in date order and all drawn alike, so nothing is recommended. Remove asks first and has Undo. While figures are being fetched the rows say "Checking…".
- **Can I take this shift?** A yes names the closest limit and its dates; a no offers the next day the same times are safe, or says there is none in the 6 weeks after.
- **Bugs fixed:** words typed while a job, branch or vacation was being saved were lost (now the form stays open, says "Not saved yet." and the next save updates the same entry); Safari did not give the focus back to the button that opened a sheet; after following a link, focus could stay on the page's container when the new page was still loading.
- **Checked:** Go tests and lint; 412 unit tests; 51 end-to-end tests (1 skipped); Safari's engine by hand for the focus fix; the Fix list with Undo against the real API and Postgres.
- **Known:** axe notes that some calendar labels word the visible text differently ("Thursday, December 31" for "31 木") and that the week view skips a heading level. Both are older than this work.

### The demo runs in the browser (2026-12-31, branch `feat/browser-demo`)
- **"Try the demo" needs no server** (SPEC §9.4, ported from `redesign/ui-v2`). `api/cmd/demo` is the real API compiled to WebAssembly with its data in memory (`internal/memstore`); a Web Worker runs it (`web/public/demo/`). `web/lib/demo.ts` sends every request of a demo there and none to the server; at any other time it is the reverse. Real accounts still use only the hosted API.
- **Ready before the tap:** the landing page downloads the engine (2.9 MB) one second after it has loaded, only when nobody is signed in, no demo is starting and the browser's data saver is off.
- **A refresh ends the demo**, and the banner says so. Nothing of it is kept in browser storage.
- **After changing Go code run `cd api && make demo`** and commit `web/public/demo` and `web/scripts/demo-sources.json`; a unit test fails when they are out of date. It compares only our own Go code: after an update of a Go dependency or of Go itself, run it too.
- **Checked:** the API tests on Postgres and on the in-memory store; 429 unit tests, among them that the engine answers like the real API did in `e2e/recorded`; end-to-end tests on phone and desktop; `demo.spec.ts` also in Playwright's WebKit. There the policy's `upgrade-insecure-requests` has to be left out, because WebKit applies it to `http://localhost` too.
- **Known:** on a desktop the "Shift deleted. Undo" message lies over the Save button of the shift sheet for up to 20 seconds. Older than this work.

### Smooth page changes (2026-12-31, branch `fix/smooth-navigation`)
- **Why Calendar and Settings felt slow:** every page's sky has its own height, so each page change resized the WebGL canvas and drew it three times (one first visit to Calendar on the live site froze for 300 ms). Calendar and Settings also loaded their data only once open, so placeholders showed first and Calendar then grew by 132px.
- **The sky's canvas only grows** (`roomFor` in `lib/sky.ts`); each page draws in a corner of it, once.
- **The other pages load ahead** (`lib/load-ahead.ts`), 0.6 s after the first page. A failed load ahead is forgotten, so opening the page tries again.
- **Date formatters are made once** (`dateFormat` in `lib/dates.ts`).
- **The horizon moves from page to page** (`Screen`, `Words` and the sheet in `app-shell.tsx`, 290 ms in all): the old text leaves in 80 ms, the bare sheet glides to its new height with a line of light on its edge, and the new text drifts in from the side its page lies on. Before, the title was missing until the end, the sheet flew up with the new page on it and the menu jumped. React only animates a new page from its outermost element, so `Screen` must stay there.
- **Shorter wait after a click:** every element was restyled three times per page change. Two were avoidable: `::selection` with variables in it (now `body ::selection`) and a variable set on `:root` (now an animation name). The sky measures its size once, and the unlit LED dots are one shape. On a processor slowed 4x, the median wait from click to motion went from 132 to 93 ms (Home) and 120 to 97 ms (Calendar). The horizon also starts gently instead of jumping 146px in its first frame.
- **With a mouse, pages open on the press** (`useAim` in `app-shell.tsx`): with 100 ms between press and release, the time from press to motion went from 144 to 41 ms. Keeping all pages built in the background (`<Activity>`) was tried and gave no clear gain, so it was left out.
- **Settings starts with "You"**, and "This device" is now "Appearance".
- **Checked:** 432 unit tests; Playwright 70 passed, 2 skipped. In 8 first visits each, before and after: placeholders in 8, then in none.

### Faster checks (2026-12-31, branch `ci/faster-checks`)
- **About 70 seconds instead of 3 minutes** from push to all green, with the same checks and the same 66 browser tests. `ci.yml` became `ci-api.yml` and `ci-web.yml`: their jobs run side by side, and the browser tests are split over 3 machines. The first run after a Go dependency changes takes about 90 seconds, because the Go cache starts empty.
- **Skipped only when it cannot matter:** documents alone skip both, `web/` alone skips the Go checks. Every push to `main` runs everything.
- **If checks are ever made required** in GitHub's branch rules: a skipped workflow never reports back, so such a pull request would wait for ever. Change how they skip first.

### Failed checks keep a push offline (2026-12-31, branch `ci/gate-deployments`)
- **How:** on `main`, `checks.yml` starts the API, web and security checks. Its last job, "Ready to go live", passes only if all three did. Vercel (project `nokori-web`, Deployment Checks) builds a push at once and gives it the live address only after that job. The Vercel check was added on 2026-12-31. The first push with it was built after 15 seconds, waited, and went live by itself after 115 seconds.
- **Renaming the job** means changing it in Vercel too, or nothing goes live any more.
- **When a push does not show up:** open its "Checks" run in GitHub Actions. If a check failed for no good reason, rerun the failed jobs. In an emergency, press "Force Promote" in Vercel.
- **The weekly security run** has a concurrency group of its own. It runs on `main` too, and would otherwise cancel the checks a push is waiting for.
- **Browser fonts are cached**, because one of Ubuntu's servers can be very slow and a timeout does not help while data keeps coming. A server that stops answering is given up on after 10 seconds. Every job stops after 5 minutes (the longest so far took 164 seconds).
- **Checked:** actionlint; the last job's script with all 64 combinations of success, failure, cancelled and skipped: only three times success passes.

## Next

Milestone 5: AI shift import (extractor interface, Gemini implementation, validation + retry, review UI, FakeExtractor, demo samples).

## Decisions made

- **Go module path `github.com/daksh1503/nokori/api`** (matches the user's GitHub account).
- **`go.mod` says `go 1.27`** (was 1.24; changed 2026-12-18). govulncheck in CI found five standard-library vulnerabilities in Go 1.24.13, fixed only in 1.26.11+, including a `MaxBytesReader` server crash (GO-2026-6859) and multipart memory issues. 1.24 and 1.25 no longer get security fixes. No patch number, so `setup-go` and the `golang:1.27` Docker tag always pick up the latest patch release. Still meets the "1.23+" convention.
- **Next.js 16.5 with `cacheComponents` and `partialPrefetching` off**: the Next docs say neither is supported with `output: "export"`.
- **`trailingSlash: true`**: the export emits `en/index.html`, which works on any static host. Vercel does *not* set `trailingSlash` (it would 308 `POST /api/x` to `/api/x/` before the rewrite, and the Go router 404s on the slash); Next already emits trailing-slash links, and `/en/` serves `en/index.html` either way.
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
- **Dependabot** monthly (weekly until 2026-12-31), routine updates grouped to one PR per ecosystem (Go, npm, Actions). Major npm updates come as separate PRs.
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
- **Fixed from Milestone 3:** the shift response still carried an unused `overlapsWith` field (always null); removed here.

## Known issues / TODO

- Dependabot PR #10 (web dev tools) was closed on 2026-12-28 without merging. It failed CI because it mixed safe bumps with major jumps: TypeScript 5.9 → 7.1, jsdom 27 → 31 and @types/node 24 → 26. PR #11 changes `.github/dependabot.yml` so npm groups take only minor and patch updates, majors come as separate PRs, and TypeScript and @types/node majors are ignored. TypeScript 7 is a planned upgrade for later. (Actions PR #4 merged 2026-12-28.)

- `vercel.json` still contains `REPLACE_WITH_CLOUD_RUN_URL`.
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

### Redesign (2026-12-28)

- **"Over the limit" is drawn apart from "at the limit".** The curve on Home jumps clear of the limit line from the first minute over. It is a picture; the exact figures stand beside it and come from the rules engine.
- **Minutes of work become a clock time in the browser** (`clockAfter` in `lib/clock.ts`, tested through both clock changes). That is time-zone arithmetic, not a limit calculation; the maximum itself still comes from the API.
- **`status` is cached per day** (`status:YYYY-MM-DD`), so a new day always asks again; figures are also refreshed when the tab comes back after 5 minutes.
- **Undo stays for 20 seconds** (other messages 4 to 8), so it can be reached by keyboard.
- **Known issues:** the phone mockup on the landing page still shows the old Home. The browser's own date and time fields follow the browser's language (05:00 PM on some computers), so the planner repeats the time in 24 hours. The on-screen keyboard and real screen readers have only been simulated. N and C can't be switched off, which WCAG 2.1.4 asks for: it needs a setting and a line in SPEC §13, so it is the product owner's call.
