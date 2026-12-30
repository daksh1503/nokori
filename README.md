# Nokori 残り

**Know how many hours you have left.**
Nokori is an installable web app (PWA): one codebase that runs as a website, a desktop app on Windows and Mac, and a phone app on Android and iPhone. It helps international students in Japan stay within their legal part-time work limit across all their jobs, and checks that they're paid correctly for the hours they worked.

> ⚠️ Nokori is a helper, not legal advice. Always confirm the rules and your vacation dates with your university's international office.

| By day | By night | Can I take a shift? |
|---|---|---|
| ![Home on a phone by day: 13h 30m left today, and 13 and a half rice balls in the lunch box](docs/screenshots/home-day.png) | ![Home on a phone at night: no time left today, 1h over the limit on 4–10 January](docs/screenshots/home-night.png) | ![The answer Yes to a shift on Wed 30 December](docs/screenshots/check-yes.png) |

![The calendar on a laptop: weeks as streets of a small town, with a shop for each shift and signs with the time left](docs/screenshots/calendar.png)

The town is drawn in the browser, pixel by pixel. One rice ball is one hour you can still work today, snow means there is no time left, and a week over the limit has a big futon asleep on it. More pictures: [docs/screenshots](docs/screenshots). How it is designed: [docs/DESIGN.md](docs/DESIGN.md).

---

## The problem

International students on a "Student" visa may only work part-time with a work permit (資格外活動許可), and only up to **28 hours in any 7 consecutive days**, counted across **all jobs combined**. During the long vacations set by their university, the limit is higher (commonly up to 8 hours a day). Going over can hurt a student's next visa renewal.

### How Nokori counts hours

Every 7-day sliding window (starting on any day) is checked, because immigration can pick any 7-day span.

**Safe mode (default)**

- Any window that includes even one class day: **≤ 28h total**
- A window entirely inside your university's long vacation: **≤ 40h**
- Each long-vacation day: **≤ 8h**

**Standard mode (optional):** class-day hours ≤ 28h and total ≤ 40h, so extra hours above 28h can only come from vacation days. Confirm with your university before using it.

Nokori also keeps a **safety buffer** (default 1.5h) because shifts often run late, so it warns you at 26.5h, not 28h. Long-vacation dates are the ones you enter from your university's calendar, and all limits are adjustable in settings.

## What Nokori does

| Feature | What it does |
|---|---|
| ➕ **Four ways to add schedules** | Add shifts and your class timetable one at a time, in bulk (grid, repeat rules, paste text), by importing CSV/Excel/.ics files, or from a photo using AI. You review everything before it's saved. |
| 🚃 **Travel time & class clash check** | Save the travel time between each campus and branch (with an optional rush-hour time). Nokori warns when a shift overlaps a class or you can't get from school to your baito in time. |
| ⏱️ **Sliding-window checker** | Checks every 7-day window across all your jobs against the class-day, total and vacation daily limits. Shows hours left, which limit you're closest to, and warns before you go over. |
| ❓ **"Can I take this shift?"** | Enter a new shift offer and instantly see whether it's safe, the maximum hours you can take inside your safety buffer, and how it changes your busiest week. |
| 📈 **Rolling timeline** | A bar for every 7-day window against the limit line, with crossover weeks (into or out of vacation) highlighted. |
| 🗓️ **Weekly template** | Enter your usual weekly pattern once and check it instantly. |
| 🤖 **Shift offer assistant** | Paste or screenshot a manager's message ("Can you work Saturday 17–22?"). The agent checks it against your limits, suggests a safe alternative, and drafts a polite Japanese reply to accept, decline or counter. |
| ✅ **Actual-hours check-in** | After each shift, a notification asks if it ended on time. Late finishes are logged, because real hours count. |
| 💴 **Payslip check** | Upload a payslip. Nokori compares it with your logged hours and flags missing hours, wrong rates and missing night premiums, and the agent can draft a polite message asking your manager to check. |
| 📊 **Earnings dashboard** | Monthly hours and earnings per job, plus your weekly hour gauge. |
| 📅 **Calendar feeds** | Subscribe to your shifts in Google Calendar, iPhone/Mac Calendar or Outlook with a private link. Choose your own colours and what each means (per job, per branch, or by limit status), shown as a key. One tap creates a separate calendar per branch, so each workplace shows in its own colour. |
| 🔔 **Reminders** | Push notifications when you're close to the limit and before shifts. |
| 🧪 **Demo mode** | Try everything with sample data, no sign-up. |

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | Next.js (static export) + TypeScript + Tailwind CSS, installable as a PWA |
| Frontend hosting | Vercel |
| Backend | Go (chi router), REST API |
| Backend hosting | Google Cloud Run |
| Database | Neon Postgres |
| AI | Google Gemini Flash (vision + structured JSON output) |
| Auth | Google Sign-In → Go-issued session |
| Scheduled jobs | Google Cloud Scheduler → Go internal endpoints |
| Notifications | Web Push (VAPID) |
| i18n | English at launch; ready for Chinese, Vietnamese, Nepali, Spanish |

## Architecture

```
            ┌──────────────────────────┐
 Browser /  │  Next.js PWA (Vercel)    │
 installed  │  static export           │
   app  ───▶│  /api/* rewritten ───────┼──┐
            └──────────────────────────┘  │ same-origin requests
                                          ▼
            ┌──────────────────────────────────────────┐
            │  Go API (Cloud Run)                      │
            │  auth · shifts · rules engine · payslips │
            │  AI extraction · push · cron endpoints   │
            └───────┬──────────────┬──────────────┬────┘
                    │              │              │
              Neon Postgres    Gemini API    Web Push services
                    ▲
       Cloud Scheduler (reminders, daily checks)
```

The rules engine (the 28-hour logic) is pure Go with no external dependencies and is fully unit-tested. It's the heart of the project.

The AI agent is a tool-calling loop in Go. It never does hour maths itself: every number it gives comes from the rules engine, and it only proposes changes and drafts messages for you to approve.

## Project structure

```
nokori/
├── web/                # Next.js PWA
├── api/                # Go backend
│   ├── cmd/server/     # main entrypoint
│   ├── internal/
│   │   ├── rules/      # rolling-window limit engine (pure, tested)
│   │   ├── extract/    # Gemini shift & payslip extraction
│   │   ├── agent/      # tool-calling agent (shift offers, pay messages)
│   │   ├── payslip/    # pay reconciliation
│   │   ├── store/      # Postgres queries (sqlc)
│   │   ├── auth/       # Google sign-in, sessions
│   │   ├── push/       # web push
│   │   └── http/       # handlers, middleware
│   ├── migrations/
│   └── eval/           # extraction accuracy test set
└── docs/
```

## Running locally

Requirements: Go 1.27+, Node 22+, Docker (for Postgres), and [golangci-lint](https://golangci-lint.run/) v2 for linting.

```bash
# 1. Start Postgres
docker compose up -d db

# 2. Backend
cd api
cp .env.example .env        # GEMINI_API_KEY, GOOGLE_CLIENT_ID, etc. as milestones need them
make run                    # http://localhost:8080/healthz

# 3. Frontend
cd web
cp .env.example .env.local
npm install
npm run dev                 # http://localhost:3000
```

Database migrations (`make migrate`) arrive with the data layer.

## Testing

```bash
cd api && go test ./...          # unit tests incl. rules engine
cd api && make lint              # golangci-lint
cd web && npm test               # frontend unit tests (Vitest)
cd web && npm run build && npm run test:e2e   # Playwright E2E on mobile + desktop viewports
```

CI (`.github/workflows/checks.yml`, which starts `ci-api.yml`, `ci-web.yml` and `security.yml`) runs lint, tests and builds for both apps on every push to `redesign/ui-v2` and on every pull request. It skips only what cannot have changed since the last version that passed: documents alone skip both, and changes under `web/` alone skip the Go checks. The security checks always run. A push whose checks fail does not go live. Pushes to `main` run everything (`main` has its own copy of these files).

## Extraction accuracy

| Field | Accuracy |
|---|---|
| Shift date | _TBD_ |
| Start / end time | _TBD_ |
| Payslip total hours | _TBD_ |

_Measured on the labelled test set in `api/eval/`._

## Cost

Built to run on free tiers: Vercel Hobby, Cloud Run, Neon, Cloud Scheduler and Gemini's free tier. AI is called only when a photo is uploaded, demo results are cached, and per-user and global daily limits prevent surprise bills.

## Privacy

- Uploaded images are processed and then deleted. Only the confirmed shifts and payslip figures are stored.
- Users can export or delete all their data at any time.

## Roadmap

- [x] Phase 1: MVP (shift import, rolling checker, payslip check, dashboard, reminders, shift offer assistant, actual-hours check-in, calendar feeds with custom colour key, demo mode)
- [ ] Phase 2: Agent upgrades (monthly shift planner, university vacation date finder, "ask your data", schedule-change detection, yearly hours summary PDF)
- [ ] Phase 3: More languages (Chinese, Vietnamese, Nepali, Spanish)
- [ ] Phase 4: Two-way Google Calendar sync
- [ ] Phase 5: Native apps via Capacitor (phone) and Tauri (PC)

## License

MIT
