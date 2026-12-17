# Progress

Claude Code updates this file at the end of every milestone.

## Current milestone

Milestone 1: Scaffold (done, 2026-12-17). Waiting for the go-ahead on Milestone 2.

## Done

### Milestone 1: Scaffold
- Monorepo: `api/` (Go), `web/` (Next.js), `docker-compose.yml` (Postgres 16), `.github/workflows/ci.yml`, `.gitignore`, `.editorconfig`.
- **API:** `chi` server with `GET /healthz`, plus env config (`internal/config`) with tests. Middleware: request ID, structured `slog` JSON request logs (no bodies, headers or query strings), panic recovery to the JSON error envelope, request size limit. Graceful shutdown. Makefile (`run`, `test`, `lint`, `build`). Multi-stage distroless Dockerfile. golangci-lint v2 config. `.env.example`.
- **Web:** Next.js 16.5 App Router static export, TypeScript strict, Tailwind v4 with design tokens (teal accent, caution orange, over red, dark mode, focus ring, reduced motion), next-intl with `/[locale]/` routes and `generateStaticParams`, typed `messages/en.json`. Placeholder landing page with the disclaimer. Typed API client `lib/api.ts` (`health()`, `ApiError`). `vercel.json` with a `/` → `/en/` redirect and `/api/*` and `/cal/*` rewrites (placeholder Cloud Run URL).
- **Tests:** Go table tests (config, routes, panic recovery, body limit at the limit and one byte over). Vitest: 8 tests (landing, API client, messages). Playwright: 3 smoke tests × mobile (Pixel 7) and desktop (1280px), run against `out/` by `scripts/serve-static.mjs`.
- **CI:** gofmt, golangci-lint, `go test -race` and build for the API. `npm ci`, lint, Prettier check, typecheck, Vitest, build and Playwright for the web app.

## Next

Milestone 2: Rules engine (`api/internal/rules`, pure, with 35+ table cases in both modes and the fuzz test).

## Decisions made

- **Go module path `nokori/api`**: no GitHub username given yet. Easy to rename later with `go mod edit -module` and a find/replace of imports.
- **`go.mod` says Go 1.24**: `chi` v5.5 requires 1.24. Still meets the "1.23+" convention.
- **Next.js 16.5 with `cacheComponents` and `partialPrefetching` off**: the Next docs say neither is supported with `output: "export"`.
- **`trailingSlash: true`**: the export emits `en/index.html`, which works on any static host. Vercel is set to match.
- **Root `/` redirect**: static export has no middleware. Vercel redirects `/` → `/en/`, and `app/page.tsx` does a client-side redirect as a fallback for other hosts.
- **No web font download**: uses a system font stack with Hiragino/Noto Sans JP fallbacks. Builds work offline and Japanese text renders well.
- **ESLint `react/jsx-no-literals`** on `app/` and `components/` enforces the "no hard-coded UI strings" rule automatically.
- **Local API base URL**: Next rewrites are not allowed with static export, so local dev uses `NEXT_PUBLIC_API_BASE_URL=http://localhost:8080`. In production the value is empty (same origin through Vercel). CORS middleware will be added when the web app first calls the API (M3).
- **Dev dependencies added (all from SPEC §3 tooling):** vitest, @vitejs/plugin-react, jsdom, @testing-library/{react,dom,jest-dom,user-event}, @playwright/test, prettier, prettier-plugin-tailwindcss, eslint-config-prettier. `@types/node` was bumped from ^20 to ^24 for vitest 5's peer range.
- **npm 10.9.2 crashes** (`edgesOut` arborist bug) when adding vitest 5, so the lockfile was generated with `npx npm@11`. `npm ci` on npm 10 installs from it fine (verified). npm 11 blocked the install scripts of `@swc/core` and `@parcel/watcher`. Both come from next-intl's optional message extractor, which we don't use, and both ship prebuilt binaries.

## Known issues / TODO

- **The Docker image and compose Postgres are untested locally** (the Docker daemon wasn't running). Run `docker build api` and `docker compose up -d db` once to confirm.
- `vercel.json` still contains `REPLACE_WITH_CLOUD_RUN_URL`.
- `GET /healthz` is not proxied by Vercel (only `/api/*` and `/cal/*`). That's fine because Cloud Run health checks hit the service directly.
- SPEC typos: §12 subsections are numbered 9.1–9.4, and §6 lists "per-day worked minutes" twice. Cosmetic only.

## Manual setup I (the human) still need to do

- [ ] Start Docker Desktop and run `docker compose up -d db` once to confirm Postgres works
- [ ] Tell Claude your GitHub username if you want a `github.com/...` Go module path
- [ ] Google Cloud project (Cloud Run, Cloud Scheduler)
- [ ] Google OAuth client ID for sign-in
- [ ] Gemini API key
- [ ] Neon Postgres database
- [ ] Vercel project (root directory `web/`)
- [ ] VAPID keys for web push (Claude Code can generate these locally)
