# Build "Nokori": Claude Code project prompt

You are building **Nokori (残り)**, a production-quality portfolio project. Work as a senior full-stack engineer. Build it in the milestones below, commit after each one, and keep the app runnable at every step. A `README.md` for the project is already in the repo root; keep it accurate as you build.

---

## 1. Product summary

Nokori is an installable web app (PWA) for **international students in Japan** who work part-time (アルバイト / baito). It:

1. Reads shift schedules from photos and screenshots using AI, across multiple jobs.
2. Enforces the legal work-hour limit with a **rolling 7-day window** across all jobs combined, aware of the student's university vacation calendar.
3. Warns before a student goes over, and answers "Can I take this shift?"
4. Compares payslips with logged hours and flags pay problems.
5. Shows an earnings and hours dashboard and sends reminders.
6. Runs an **AI agent** that handles shift offers from managers, checks in after shifts to log real hours, and drafts polite messages about pay problems. The agent always calls the rules engine for any hour calculation and never saves or sends anything without the user's approval.

Primary language: **English**. Architecture must make adding more languages (Chinese, Vietnamese, Nepali, Spanish) a matter of adding translation files.

The audience for the code is also **recruiters**: code quality, tests, README and a working demo matter as much as features.

---

## 2. Domain rules (implement exactly, keep configurable)

These rules power the core feature. Put every number in a config struct, never hard-code it, and show a disclaimer in the UI: *"Nokori is a helper, not legal advice. Confirm the rules and your vacation dates with your university."*

### 2.1 Work-hour limit

Every day is either a **class day** or a **long-vacation day**. Long-vacation days are only the date ranges the user enters (their university's official long vacations); every other day is a class day. Hours are always summed across **all jobs**.

Check **every 7-consecutive-day sliding window** (every possible start day, not just Mon–Sun). Immigration can pick any 7-day span, so every one must pass.

The rules for windows that cross into or out of a vacation are not clearly defined, so Nokori uses two modes. **Safe mode is the default.**

**Safe mode (default)**

1. **Window touches any class day** (even one): **total** minutes in the window (class + vacation days) ≤ **28h**.
2. **Window is entirely long-vacation days:** total ≤ **40h**.
3. **Every long-vacation day:** ≤ **8h** worked, in any window. (Class days have no daily cap from this rule.)

So the 40h limit only ever applies to a full 7 days inside the vacation. Crossover windows are held to 28h.

**Standard mode (opt-in, shown with a warning to confirm with the university)**

1. Minutes worked on the window's **class days** ≤ **28h**.
2. **Total** minutes in the window ≤ **40h** (only binds when the window contains a vacation day).
3. Every long-vacation day ≤ **8h**.

Reference example, vacation starting the 20th, window 17th–23rd:

| Hours | Safe mode | Standard mode |
|---|---|---|
| 20h on 17th–19th + 8h on 20th–23rd = 28h | OK | OK |
| 20h on 17th–19th + 15h on 20th–23rd = 35h | Over by 7h | OK |
| 30h on 17th–19th | Over | Over (class-day cap) |
| 20h + 24h = 44h | Over | Over (total cap) |

Reference rolling example (all class days): Mon 2h, Tue 2h, Wed 4h, Thu 4h, Fri 4h, Sat 6h, Sun 6h = 28h is OK; the next Monday the maximum safe shift is 2h because Tue–Sun already total 26h. 8h a day for 4 class days in a row (32h) is over.

All caps (28h, 40h, 8h) and the mode are per-user settings with these defaults.

**Safety buffer:** shifts often run late and actual hours count, not scheduled ones. Each user chooses their own safety buffer (default **1h 30m**, **minimum 30m**, so nobody can plan right up to a legal cap: with the 28h cap the planning limit is at most 27h 30m). The same buffer applies to every cap (28h, 40h and the 8h vacation day). Nokori warns when a window comes within the buffer of its cap (e.g. at 26h 30m against 28h), and "Can I take this shift?" reports both the maximum length that keeps the full buffer (the recommended figure) and the absolute legal maximum (shown smaller and labelled as risky, not recommended).

- **Worked hours** = shift end − shift start − unpaid break minutes. Shifts can cross midnight; split their minutes onto the calendar days they occur on (this matters when a shift crosses from a class day into a vacation day). The break time is not recorded, so it is shared between the days in proportion to the time worked on each.
- **Overlapping shifts are not allowed.** A user cannot have two shifts (across all jobs) whose times overlap. Creating or editing a shift that would overlap is rejected with `409 overlapping_shift`, and the error lists the existing shift(s) in the way (id, job, date, start, end) so the UI can show it as a warning: "You already have a shift at this time (17:00–22:00, Konbini)." The database enforces the same rule. Shifts that only touch (one ends 22:00, the next starts 22:00) do not overlap.
- Users can mark the permit as "none" and the app should then warn that any paid work needs a permit.

### 2.2 Status levels

For each window compute its applicable cap(s) under the user's mode, the remaining minutes for each, and the **binding** limit (the one with the least remaining). Status:

- `ok`: remaining > safety buffer
- `caution`: 0 ≤ remaining ≤ safety buffer
- `over`: remaining < 0

The vacation daily cap is a meter too: it counts towards "hours left" on its own day only, and in Standard mode the class-day cap does not limit work on a vacation day.

"Hours left" = the smallest remaining amount across all windows containing today (and, separately, the tightest upcoming window in the next 14 days). The UI must name the binding limit (e.g. "2h left: 28h limit for this week" or "1h left today: 8h vacation daily limit").

Also expose the **busiest window**: the highest 7-day total in the visible range, its dates, and its buffer.

### 2.3 "Can I take this shift?"

Given a proposed shift (date, start, end, break), return:

- whether it's safe: safe means no limit goes over; a shift that is legal but reaches into the buffer is still safe, shown with a warning,
- every 7-day window it would push over or into the buffer, which rule and by how much, and whether that window was already over before this shift,
- the **maximum length** of a shift on that date that keeps the full safety buffer (remaining ≥ buffer; a shift of exactly that length shows `caution`), and the absolute legal maximum (binary search over worked minutes using the engine, keeping the proposed start time and break),
- how the shift changes the busiest window total ("what if" view).

**Saving a shift that goes over is allowed, with a warning.** Students enter their upcoming shifts (often a whole month) to see whether everything stays under the limit. A shift that would push a window over is still saved, after a clear "Not safe" warning, and the dashboard, calendar and alerts then show the problem so the student can change the shift or ask their manager to remove it. Only overlapping shifts are refused (§2.1).

### 2.4 Pay checks (Japan labour rules)

For each job store hourly wage, and optional transport allowance per shift. When reconciling a payslip for a pay period:

- Expected base pay = worked hours × hourly wage.
- **Late-night premium:** minutes worked between 22:00 and 05:00 earn ≥ 25% extra.
- **Overtime premium:** minutes beyond 8 hours in a day, or beyond 40 hours in a week **at the same employer**, earn ≥ 25% extra.
- Compare against the payslip's extracted total hours, rate and gross pay. Flag: missing hours, rate mismatch, missing premiums, gross mismatch beyond a ¥ tolerance (configurable, default ¥100).
- Results are "possible issues to ask your employer about", never accusations. Tone matters.

---

## 3. Tech stack (fixed)

| Area | Choice |
|---|---|
| Frontend | Next.js (App Router) with `output: "export"` (static), TypeScript strict, Tailwind CSS |
| UI components | shadcn/ui-style components built with Radix primitives; Recharts for charts; lucide-react icons |
| Frontend hosting | Vercel (Hobby). Use `vercel.json` rewrites so `/api/*` proxies to the Cloud Run URL, making API calls same-origin |
| Backend | Go 1.23+, `chi` router, `pgx` + `sqlc`, `golang-migrate` |
| Backend hosting | Google Cloud Run (Dockerfile, multi-stage, distroless) |
| Database | Neon Postgres |
| AI | Google Gemini Flash via the official Go GenAI SDK, structured JSON output with a response schema. Model name from env var `GEMINI_MODEL` |
| Auth | Google Identity Services on the frontend → ID token sent to Go → Go verifies it and issues its own session token (httpOnly, Secure, SameSite=Lax cookie). The API must also accept `Authorization: Bearer <token>` so native wrappers can work later |
| Scheduled jobs | Google Cloud Scheduler calling `/internal/cron/*` endpoints protected by a shared secret header |
| Notifications | Web Push with VAPID (`SherClockHolmes/webpush-go`), behind a `Notifier` interface so native push can be added later |
| PWA | Web app manifest, service worker (offline shell + cached last dashboard), install prompt UI, iOS "Add to Home Screen" instructions |
| i18n | `next-intl` with locale-prefixed routes and `generateStaticParams`; all UI strings in `messages/en.json`. No hard-coded user-facing strings |
| Testing | Go: `testing` + table tests + `testcontainers-go` for DB tests. Web: Vitest + Testing Library, Playwright for E2E |
| Tooling | `golangci-lint`, ESLint, Prettier, GitHub Actions CI (lint, test, build for both apps) |

Do **not** introduce other paid services. Everything must run on free tiers.

---

## 4. Repository layout

```
nokori/
├── README.md
├── docker-compose.yml          # local Postgres
├── .github/workflows/          # checks.yml (main) starts ci-api.yml, ci-web.yml, security.yml
├── web/                        # Next.js PWA
│   ├── app/[locale]/...
│   ├── components/
│   ├── lib/api.ts              # typed API client
│   ├── messages/en.json
│   ├── public/manifest.webmanifest, icons, samples/
│   └── vercel.json
└── api/
    ├── cmd/server/main.go
    ├── internal/
    │   ├── config/
    │   ├── rules/              # PURE engine, no I/O
    │   ├── extract/            # Gemini client + prompts + schemas
    │   ├── agent/              # tool-calling agent: tools, prompts, approvals
    │   ├── payslip/            # reconciliation logic (pure)
    │   ├── store/              # sqlc queries
    │   ├── auth/
    │   ├── push/
    │   ├── ratelimit/
    │   └── http/               # handlers, middleware, DTOs
    ├── migrations/
    ├── eval/                   # labelled images + expected JSON + runner
    ├── Dockerfile
    ├── Makefile
    └── .env.example
```

---

## 5. Data model (Postgres)

Use UUID primary keys and `created_at`/`updated_at` timestamps. Shift times are stored as `timestamptz` instants and converted to the user's time zone (`users.timezone`, default `Asia/Tokyo`) by the API and the rules engine; test midnight-crossing shifts and daylight-saving transitions.

**Time zones:** each user has an IANA time zone (default `Asia/Tokyo`), chosen in Settings. Calendar days, the 7-day windows, vacation dates and the times shown in the UI all use that zone. Changing it keeps every saved shift at the same real moment and shows it in the new zone. The work-hour rules are always Japan's (section 2); time zones do not change them. Rules for other countries are out of scope (see section 18).

- `users`: id, google_sub, email, display_name, locale, timezone (IANA name, default `Asia/Tokyo`, editable in Settings), permit_status (`comprehensive` | `none`), is_demo
- `limit_settings`: user_id, mode (`safe` | `standard`, default `safe`), class_window_cap_minutes (1680), vacation_window_cap_minutes (2400), vacation_daily_cap_minutes (480), safety_buffer_minutes (90)
- `calendar_feeds`: id, user_id, name, token_hash, group_by (`job` | `status` | `custom`), filter_json (which jobs/categories this feed includes), show_status_marker (bool), show_hours_in_title (bool), last_fetched_at, revoked_at
- `colour_keys`: id, user_id, kind (`job` | `branch` | `status` | `custom`), ref_id (job id, branch id or status name, nullable for custom), label (user-written meaning, e.g. "Konbini", "Near limit", "Exam week"), colour_hex, emoji_marker (optional, e.g. ⚠️), sort_order
- `class_terms`: id, user_id, name (e.g. "Fall 2026"), start_date, end_date
- `class_sessions`: id, user_id, term_id, weekday, start, end, course_name, room (optional), campus (optional), source (`manual` | `bulk` | `import` | `ai_import`)
- `class_exceptions`: id, user_id, date, kind (`no_class` | `extra_class` | `exam`), start, end, note
- `campuses`: id, user_id, name, address (optional); `class_sessions.campus_id` references it (a student may have more than one campus)
- `travel_times`: id, user_id, from_kind (`campus` | `branch`), from_id, to_kind, to_id, minutes, rush_hour_minutes (nullable), mode (`train` | `walk` | `bike` | `bus` | `mixed`), note. Stored per direction (A→B can differ from B→A); the UI offers "same both ways" by default.
- `users.default_travel_minutes` (default 30) used when no pair is set, and `users.extra_margin_minutes` (default 10) added on top for delays and changing clothes
- `weekly_templates`: id, user_id, job_id, weekday, start, end, break_minutes (a student's usual weekly pattern)
- `vacation_periods`: id, user_id, label, start_date, end_date
- `jobs`: id, user_id, name, color, hourly_wage_yen, transport_yen_per_shift, pay_period_close_day, archived
- `branches`: id, job_id, user_id, name (e.g. "Shibuya store"), address (optional), archived. A job (employer) can have several branches; wages default to the job's but can be overridden per branch (`hourly_wage_yen` nullable).
- `shifts`: id, user_id, job_id, branch_id (nullable), start_at, end_at, break_minutes, source (`manual` | `ai_import`), import_id, note
- `imports`: id, user_id, kind (`shift` | `payslip`), status (`pending_review` | `confirmed` | `discarded`), raw_ai_json, model, created_at. **No image stored.**
- `payslips`: id, user_id, job_id, period_start, period_end, total_minutes, hourly_rate_yen, gross_yen, night_premium_yen, overtime_premium_yen, raw_ai_json
- `payslip_findings`: id, payslip_id, kind, expected, actual, difference, message_key
- `shift_offers`: id, user_id, job_id (nullable until confirmed), raw_text, source (`paste` | `screenshot`), parsed_json, verdict (`safe` | `partial` | `unsafe`), suggested_start, suggested_end, reply_draft_ja, reply_draft_en, status (`open` | `accepted` | `declined` | `countered` | `dismissed`), created_at
- `shift_checkins`: id, shift_id, user_id, asked_at, answered_at, outcome (`on_time` | `late` | `early` | `missed` | `no_answer`), actual_end, actual_break_minutes
- `agent_runs`: id, user_id, kind (`shift_offer` | `pay_message` | `checkin_summary`), input_tokens, output_tokens, model, tool_calls_json, status, error, created_at (for debugging and cost tracking; no images, no full personal text beyond what the feature stores)
- `push_subscriptions`: id, user_id, endpoint, p256dh, auth
- `notification_log`: id, user_id, kind, sent_at, window_start (prevents duplicate alerts)
- `usage_counters`: user_id, date, ai_calls (rate limiting)

---

## 6. Rules engine (`internal/rules`): the core

- Pure functions, no database, no clock (inject "now"), no globals.
- Input: shifts (across jobs), vacation periods, limit settings, date range.
- Output:
  - per-day worked minutes,
  - per-day worked minutes, each day tagged `class` or `vacation`,
  - every 7-day window touching the range with: class-day minutes, total minutes, which caps apply, each meter's ratio, the binding limit, and status,
  - current "hours left" (the tightest window containing today) and which limit is binding,
  - violations list, each naming the rule broken (`class_window_cap`, `vacation_window_cap`, `standard_class_day_cap`, `standard_total_cap`, `vacation_daily_cap`),
  - `isCrossover` on each window that contains both class and vacation days,
  - the busiest window.
- `ValidateTemplate(template, settings)`: a repeating weekly pattern gives the same total in every window, so validate it instantly (including the vacation daily cap) and report the weekly total and buffer.
- `CanTakeShift(existing, proposed, settings, vacations) → {safe, violatedWindows, maxSafeMinutes}`.
- **Tests (minimum 35 table cases, each run in both modes where relevant)**, including: windows starting on every weekday; two jobs on the same day; shift crossing midnight, including from a class day into the first vacation day; all-class window at exactly 28h (ok) and 28h 1m (over); all-vacation window at exactly 40h (ok) and 40h 1m (over); vacation day at 8h (ok) and 8h 1m (over); every row of the 17th–23rd reference table above with the expected result per mode; the reference rolling example, with `CanTakeShift` for the following Monday returning a legal maximum of 120 minutes (and 30 minutes inside the default buffer); 8h a day for 4 class days in a row (over); windows overlapping both the start and the end of a vacation; two vacation periods close together; status `caution` exactly at the buffer edge; unpaid breaks; empty input; leap day; no UTC off-by-one around 00:00 JST.
- Add a fuzz test asserting: adding a shift never decreases any window total.

---

## 7. AI extraction (`internal/extract`)

### 7.1 Flow (human-in-the-loop)

1. `POST /api/imports/shifts` (multipart image, optional `jobId`, optional hint text). Max 8 MB; accept JPEG, PNG, WebP, HEIC (convert HEIC server-side or reject with a clear message).
2. Go sends the image to Gemini with a strict response schema and returns **draft shifts** plus per-field confidence. The image is discarded after the call.
3. Frontend shows an editable review table, highlighting low-confidence fields. User edits, assigns a job, then confirms.
4. `POST /api/imports/{id}/confirm` saves shifts. Nothing is saved without confirmation.

### 7.2 Shift extraction schema

```json
{
  "documentType": "shift_table | chat_screenshot | other",
  "employerNameGuess": "string | null",
  "personNameOnSchedule": "string | null",
  "shifts": [
    {
      "date": "YYYY-MM-DD",
      "start": "HH:MM",
      "end": "HH:MM",
      "breakMinutes": 0,
      "confidence": 0.0,
      "sourceText": "exact text the shift was read from"
    }
  ],
  "warnings": ["string"]
}
```

Prompt requirements: handle Japanese dates (`12/24(火)`, `12月24日`, Reiwa era years like `令和8年`), 24h and `〜` ranges (`17:00〜22:00`, `17-22`), end times past midnight (`22:00〜翌2:00`, `26:00`), multiple people on one table (only extract the rows for the user's name if provided as a hint, otherwise return all and warn), and year inference from "now". Never invent shifts: if unreadable, return a warning.

### 7.3 Payslip extraction schema

Fields: employerNameGuess, periodStart, periodEnd, totalWorkedMinutes, hourlyRateYen, basePayYen, nightPremiumYen, overtimePremiumYen, transportYen, grossYen, deductions (array of {label, yen}), netYen, confidence per field, warnings. Handle common Japanese payslip labels (出勤日数, 労働時間, 深夜手当, 残業手当, 交通費, 総支給額, 差引支給額).

### 7.4 Validation & retries

Validate the AI JSON in Go (dates real, end after start after adjusting for overnight, minutes 0–1440, numbers non-negative). If invalid, retry once with the validation errors appended; then return what passed plus warnings.

### 7.5 Provider interface

Define `type Extractor interface { ExtractShifts(...); ExtractPayslip(...) }` with a Gemini implementation and a deterministic `FakeExtractor` for tests and demo mode.

### 7.6 Evaluation harness (`api/eval`)

- Folder of sample images (create 8–10 **synthetic** shift tables and payslips yourself as HTML rendered to PNG, in Japanese and English, including messy ones) with expected JSON.
- `make eval` runs the real extractor and prints per-field accuracy as a Markdown table, which the README embeds.

---

## 8. AI agent (`internal/agent`)

The agent is a small **tool-calling** loop in Go on top of Gemini function calling. It is what makes Nokori more than a chatbot: it works on the user's real saved data, uses the rules engine for every number, and proposes actions the user approves.

### 8.1 Principles

- **The rules engine is the only source of truth for hours and limits.** The model must never add up hours itself; it calls `check_shift` / `get_status`. Enforce this in the system prompt and in tests (any hour figure in the agent's final answer must come from a tool result).
- **Human approval for every write.** Tools that change data (`create_shift`, `update_shift`) return a *proposal*; the UI shows it and the user confirms. The agent can never send a message to anyone; it only drafts text for the user to copy.
- **Bounded:** max 6 tool calls per run, 30 s timeout, counted against the user's daily AI limit. On failure, fall back to the non-AI flow (manual entry, rules check only).
- **Provider interface** like extraction, with a deterministic `FakeAgent` for tests and demo mode.

### 8.2 Tools

| Tool | Purpose | Writes? |
|---|---|---|
| `get_jobs` | List the user's jobs with wages | No |
| `get_shifts(from, to)` | Shifts in a range | No |
| `get_status(date)` | Hours left, binding limit, busiest window | No |
| `check_shift(date, start, end, break)` | Full `CanTakeShift` result incl. max inside buffer and legal max | No |
| `get_payslip_findings(payslip_id)` | Findings from reconciliation | No |
| `propose_shift(job_id, date, start, end, break)` | Returns a proposal object for the user to confirm | Proposal only |
| `draft_message(purpose, facts, tone)` | Writes a polite Japanese message plus an English translation | No |

### 8.3 Feature: Shift offer assistant

1. User pastes a manager's message or uploads a screenshot (e.g. 「土曜17時から22時まで入れますか？」).
2. Agent extracts the offered date(s), times and employer (matching to a saved job and branch; ask the user if unclear).
3. Calls `check_shift` for each offered shift.
4. Returns a card: verdict (`safe` / `partial` / `unsafe`), the reason in plain English naming the binding limit, a suggested safe alternative when partial (e.g. "17:00–20:00 keeps you inside your buffer"), and **reply drafts** in polite Japanese (accept / decline / counter-offer) with English translations and a copy button.
5. If the user accepts, show the `propose_shift` result to confirm and save.

Reply tone rules: polite です/ます form, short, appropriate for a part-time worker writing to a manager on LINE, never mention visas unless the user toggles "explain the reason", no emoji.

### 8.4 Feature: Actual-hours check-in

- Cron (every 15 min) finds shifts that ended 10–40 min ago without a check-in and sends a push: "Did your shift at {job} end on time?" with actions **On time** / **Ran late** / **Didn't work**.
- "Ran late" opens a small sheet to enter the actual end time and break. The shift is updated (actual hours are what count) and the rules engine re-runs; if this pushes a window into caution/over, show it immediately.
- Respect quiet hours; if unanswered, show the pending check-in on the dashboard instead of re-notifying.
- Weekly summary card: "Your shifts ran late 3 times this month (+1h 20m). Consider a bigger safety buffer." This summary is generated from stored data with simple rules; the agent is only used to phrase it if the user asks for advice.
- No AI cost for the check-in itself.

### 8.5 Feature: Pay issue message helper

From a payslip finding, the user taps "Help me ask about this". The agent calls `get_payslip_findings` and `get_shifts`, then drafts a polite Japanese message with an English translation that states the facts (dates, hours, expected vs paid) neutrally and asks the manager to check, plus a simple evidence table the user can screenshot. Never accusatory, never legal threats.

### 8.6 Agent tests

- Unit tests for each tool handler (authorization: tools only ever see the calling user's data).
- Scenario tests with `FakeAgent` scripted tool-call sequences: safe offer, partial offer with counter-suggestion, unsafe offer, ambiguous employer, multiple offered days in one message, tool error fallback, tool-call limit reached.
- A small eval set in `api/eval/offers/` (10+ real-style Japanese LINE messages with expected parsed shifts and verdicts) run by `make eval`, reporting parse accuracy and verdict accuracy.

## 9. Calendar feeds (one-way subscription)

Users can see their Nokori shifts in Google Calendar, iPhone/Mac Calendar, Outlook or any Android calendar by subscribing to a private `.ics` link. One-way only (Nokori → calendar).

### 9.1 Colour key (user-defined)

- Users manage a **colour key** in Settings → Colours: each entry is a colour + a label saying what it means + an optional emoji marker.
- Three kinds of entries:
  - **Job** (one per employer, e.g. teal = "FamilyMart", orange = "Ramen shop"),
  - **Branch** (one per workplace location, e.g. teal = "FamilyMart Shibuya", blue = "FamilyMart Shinjuku"). A branch's colour overrides its job's colour when set, so a student working at two branches of the same company sees them in different colours,
  - **Status** (e.g. green = "Safe", amber = "Near limit", red = "Over limit"), computed by the rules engine for the window(s) the shift belongs to,
  - **Custom** (user-made, e.g. purple = "Exam week", assigned to shifts manually or by date range).
- Colour picker with an accessible preset palette (all presets meet WCAG AA against white and dark text) plus a hex input. Warn if two entries use colours that are hard to tell apart, and always pair colour with a label or emoji so meaning never depends on colour alone.
- The same colour key is used everywhere inside Nokori (calendar, timeline, dashboard) and is shown as a **legend** ("Key") on those pages.

### 9.2 Getting colours into external calendars

Calendar apps mostly colour a whole subscribed calendar, not individual events from a feed. So:

- **One-tap setup: "One calendar per branch"** (also "per job" and "per status"). Nokori creates a feed for each branch, named `Nokori · FamilyMart Shibuya`, `Nokori · FamilyMart Shinjuku`, etc. Example: Monday's shift at Shibuya and Thursday's shift at Shinjuku land in two different subscribed calendars, each shown in its own colour in Google/Apple Calendar.
- Users can also create **one feed per colour-key entry or group** manually (e.g. "Nokori: FamilyMart", "Nokori: Near limit"). Each feed is subscribed as its own calendar and the user sets its colour in their calendar app to match. This is the main way colours carry over.
- Each event also includes the RFC 7986 `COLOR` property (CSS colour name closest to the chosen hex) for apps that support it, and `CATEGORIES` set to the key label.
- Event titles carry the visible key so meaning survives in any app: optional emoji marker + label + times + hours, e.g. `⚠️ FamilyMart Shibuya 17:00–22:00 · 5h`, and the branch address goes in the event `LOCATION` so maps work. Users choose what appears in the title per feed.
- Event description includes the window status in words ("This week: 26h 30m of 28h. Near limit.") and a link back to the shift in Nokori.
- After creating a feed, show a **setup sheet** with: the link (copy button), a QR code for phones, step-by-step instructions for Google Calendar (web: Other calendars → From URL), iPhone (Settings → Calendar → Accounts → Add Subscribed Calendar), Mac Calendar (File → New Calendar Subscription), Outlook and Android, plus a reminder of which colour to pick in that app to match the key.

### 9.3 Implementation

- `GET /cal/{token}.ics`: public endpoint, no cookie auth; the 256-bit random token is the secret (store only its hash). Return `text/calendar`, `Cache-Control` of 15 min, ETag. Include shifts from 60 days ago to 180 days ahead. Rate-limit per token.
- Generate valid iCalendar (RFC 5545) with stable `UID`s per shift, `DTSTAMP`, `SEQUENCE` bumped on edits, times in the user's time zone with a `VTIMEZONE`, and correct handling of shifts crossing midnight. Write golden-file tests and validate output against an iCalendar parser.
- Users can rename, edit filters, regenerate (new token, old link stops working) or delete feeds.
- "Add to calendar" button on each shift downloads a single-event `.ics` file.
- Note in the UI that subscribed calendars refresh on the calendar app's schedule (often every few hours), not instantly.

## 10. Adding schedules: four ways in

Both **shifts** and the **class timetable** can be added four ways. Every method ends in the same **review table** (editable rows, validation errors inline, job/branch picker for shifts, term picker for classes) before anything is saved, and every saved shift goes through the rules engine immediately.

### 10.1 Single entry
A fast form: date, start, end, break, job, branch. Smart defaults from the last shift at that branch. Keyboard friendly on desktop.

### 10.2 Bulk entry
- **Grid:** a spreadsheet-like table (add rows, tab between cells, copy a row down, multi-select days on a mini calendar to create the same shift on all of them).
- **Repeat:** "Every Mon and Thu, 17:00–22:00, FamilyMart Shibuya, from Jan 6 to Mar 31", with exceptions (skip dates).
- **Paste text:** paste free text like `12/24 17-22 shibuya` or a copied LINE message with several lines; a deterministic parser handles common formats (`17-22`, `17:00〜22:00`, `翌2:00`, `26:00`, `12/24(火)`, `12月24日`), and only falls back to AI for lines it can't parse.
- **Weekly template:** apply the saved weekly pattern to a date range.

### 10.3 File import
- **CSV / Excel (.xlsx):** column-mapping step (auto-detect date, start, end, break, job/branch columns; remember the mapping per user). Provide a downloadable CSV template.
- **Calendar file (.ics):** import events from another calendar or an employer scheduling app, with a filter (keyword or calendar name) to pick which events are shifts.
- **Class timetable** CSV/.ics import uses the same flow with weekday/period columns.

### 10.4 AI from a photo or screenshot
- **Shift tables and LINE screenshots:** the extraction flow in section 7.
- **Class timetable (時間割) photos and university portal screenshots:** extract weekday, period number or times, course name and room. Japanese universities often use period numbers (1限, 2限…), so ask the user once for their university's period times (a quick editor pre-filled from what the photo shows) and convert periods to times.
- Same rules: never invent rows, low-confidence cells highlighted, nothing saved without confirmation, counted against the daily AI limit.

### 10.5 Travel time between school and baito
- Users add their **campuses** and each **branch** has an address. For every campus↔branch pair they actually use (and branch↔branch, for days with two jobs), Nokori asks once for the door-to-door travel time, with a **"Check route in Google Maps"** button that opens a free Maps directions link (no paid API) so they can look it up, and an optional rush-hour time.
- Prompt for a missing pair the first time a shift and a class (or two shifts) fall on the same day.
- Required gap = travel time for that exact pair (rush-hour value between 07:00–09:30 and 17:00–19:30 if set) + extra margin. Fall back to the default when a pair is missing, and say so in the warning.
- Travel time is **not** work time and never counts toward the 28h limit.
- Keep this behind a `TravelTimeProvider` interface (`UserEnteredProvider` now) so an automatic routing provider can be added later.

### 10.6 Clash detection (classes vs shifts)
- Using the class timetable, term dates, exceptions and travel times, flag any shift that overlaps a class, starts too soon after a class ends (or ends too late before a class starts), and back-to-back shifts at different branches without enough travel time.
- Warning text names the route: "Class ends 16:20 at Ichigaya campus. Travel to FamilyMart Shibuya takes 35 min + 10 min margin, so the earliest start is 17:05. This shift starts 17:00." 
- Shown in the review table, on the calendar (striped red), in "Can I take this shift?", and used by the shift offer assistant ("You have a class until 16:20 at Ichigaya campus; with travel time the earliest start is 17:05").
- Clashes are warnings, not blocks (the student may have permission to miss a class), with a "this is fine" dismiss per shift.

## 11. API

All JSON, versionless under `/api`. Errors as `{ "error": { "code": "...", "message": "..." } }`; some errors add details next to `code` (for example `conflicts` for `overlapping_shift`). Validate every input.

- `POST /api/auth/google` · `POST /api/auth/logout` · `GET /api/me` · `PATCH /api/me`
- `POST /api/demo/session`: creates an ephemeral demo user with seeded data, expires after 24h. The website asks the copy of the API in the browser for it (§9.4), not the server
- `GET/POST/PATCH/DELETE /api/jobs` · `GET/POST/PATCH/DELETE /api/jobs/{id}/branches`
- `GET/POST/PATCH/DELETE /api/shifts?from=&to=`
- `GET/PUT /api/settings/limits` · `GET/POST/PATCH/DELETE /api/vacations` (users can edit a period's label and dates)
- `GET /api/status?date=`: hours left, current windows, status
- `GET /api/calendar?from=&to=`: per-day totals and window statuses, and `left` for today and later days: the hours left on that day with the limit and the 7 days that decide it (the same shape as `today` in `/api/status`; `null` for past days). Also `over`, as in `/api/status`: the stretches over a limit, each with its days and the exact 7 days (or the one vacation day) that are over by the most
- `GET /api/calendar/fix?from=&to=`: for each shift between two dates that has not started yet, whether the stretch is under the limit without it, and which stretches would still be over, each described as the calendar will show it afterwards (its worst 7 days may lie outside the asked days). Nothing is changed.
- `POST /api/check-shift`: "Can I take this shift?" (includes what-if busiest-window change, `tightest`: the limit with the least left after the shift, with its days, and `nextSafeDate`: when the shift is not safe, the first of the next 42 days on which the same times are safe and free, or `null`)
- `GET /api/timeline?from=&to=`: every 7-day window total, cap, buffer, status, `isCrossover`
- `GET/POST/PATCH/DELETE /api/colour-keys`
- `GET/POST/PATCH/DELETE /api/calendar-feeds` · `POST /api/calendar-feeds/{id}/regenerate`
- `GET /cal/{token}.ics` (public, token-authenticated feed) · `GET /api/shifts/{id}/ics` (single event)
- `POST /api/shifts/bulk` (validated batch, returns per-row errors) · `POST /api/shifts/parse-text`
- `POST /api/imports/file` (CSV, XLSX, ICS; returns preview rows + detected column mapping) · `GET /api/imports/csv-template`
- `POST /api/imports/timetable` (photo) · `GET/POST/PATCH/DELETE /api/classes` · `GET/POST /api/class-terms` · `GET/POST/DELETE /api/class-exceptions` · `GET /api/clashes?from=&to=` · `GET/POST/PATCH/DELETE /api/campuses` · `GET/PUT /api/travel-times`
- `GET/PUT /api/templates` · `POST /api/templates/validate` · `POST /api/templates/apply` (fill shifts for a date range)
- `POST /api/imports/shifts` · `POST /api/imports/payslips` · `GET /api/imports/{id}` · `POST /api/imports/{id}/confirm` · `POST /api/imports/{id}/discard`
- `GET /api/payslips` · `GET /api/payslips/{id}` (with findings)
- `POST /api/agent/shift-offers` (text or image) · `GET /api/agent/shift-offers` · `POST /api/agent/shift-offers/{id}/accept|decline|dismiss`
- `POST /api/agent/pay-message` (`payslipId`, `findingId`)
- `GET /api/checkins/pending` · `POST /api/checkins/{id}` (outcome, actual end, break)
- `GET /api/dashboard?month=YYYY-MM`: hours and earnings per job, expected vs paid
- `POST/DELETE /api/push/subscriptions`
- `GET /api/export` (JSON of all user data) · `DELETE /api/account`
- `POST /internal/cron/daily-check` · `POST /internal/cron/shift-reminders` · `POST /internal/cron/checkins` (every 15 min) (secret header)
- `GET /healthz`

Middleware: request ID, structured logging (`slog`, JSON), CORS locked to the web origin, auth, per-user rate limit, panic recovery, request size limit.

---

## 12. Frontend: pages and UI

### 9.1 Design direction

**Time as light** (product owner, 2026-12-28: "high-tech", "I just want people to say wow"; it replaces the Tokyo train line). Nokori is an instrument for time. One idea runs through the whole product, starting on the landing page: **a day is a strip of sky, midnight to midnight, and shifts glow in it in their job's colour.** The landing page is part of it (product owner, 2026-12-31): it opens on the same sky, with the same LED digits, strips and window as Home.

- **The sky.** Behind the top of every screen is the sky over Japan at this minute in the user's time zone: indigo with stars at night, ember at dawn and dusk, deep azure by day. It is always deep enough for white text (WCAG AA at every minute of the day, tested), in the light and the dark theme. Home shows it tall; other pages show a band behind their title, and their content sits on a sheet that overlaps it. It is drawn once a minute with a small WebGL shader, with a CSS gradient of the same colours underneath as the fallback. It does not animate while the app is in use.
- **LED digits.** The one number that matters, the hours left (残り), is set in a dot-matrix face like the displays on Japanese platforms. It is used for that number and very few others; everything else is Figtree (self-hosted, OFL).
- **Two lights, one world** (product owner, 2026-12-31: the dark version is right, the light one was "a bit bad and ugly"). Dark is the night: near-black indigo and blue-black sheets. Light is the same sky with the light turned up, never a black sky on grey paper: cobalt at night, azure by day, a white rail, a page tinted by the sky, day strips that pass cleanly from periwinkle through lilac and peach to pale blue, and shifts as bright blocks with dark ink and an edge in the job's own colour. Today and the selected day are cobalt.
- **Colour.** Sky-tinted white in light mode, blue-black in dark mode. Teal is the main action. Status is mint or teal while there is room, amber inside the safety buffer, red over the limit, and always also a word, shape or icon. Each job has one colour, used everywhere; on the sky it is lightened so it glows.
- **Japan.** Weekdays carry their kanji (月火水木金土日) beside the English, and 残り labels the hours left. No flags, cherry blossom, lanterns or other souvenirs, and no real company's branding.
- **Quality floor.** Mobile-first; no emoji (lucide icons); WCAG AA; keyboard accessible; touch targets at least 44px; `prefers-reduced-motion` respected; no page scrolls sideways at 320px.

The theme follows the device by default; Settings → Appearance (and a switch in the desktop rail) can pin it to Light or Dark, kept as the allowlisted UI preference `theme` (SPEC §14) and applied before the first paint, so a page never flashes the wrong theme.

**Frame.** Desktop: a slim rail on the left, dark at night and white in light mode (logo, pages, theme, sign out), and on the sky a bar with the date, a clock in the user's time zone, "Can I take this shift?" and "Add shift". Phones: the logo, clock and check button on the sky, and a tab bar at the bottom.

**Motion.** Smoothness is a requirement. Only `transform` and `opacity` animate (the LED dots, sky and charts redraw in place, never moving layout). Interface motion is under 300ms, interruptible and never blocks a tap. Moving between pages, months and views uses the browser's View Transitions through React's `<ViewTransition>`. Between pages the sky and the menu stay and the horizon moves: the old text leaves, the empty sheet glides to its new height with a short line of light on its edge, and the new text drifts in from the side its page lies on in the menu. Nothing goes missing on the way. The menu highlight answers the press itself, before the page is ready. With a mouse the page also opens on the press; letting go anywhere else goes back (WCAG 2.5.2). A finger opens it on release. Content never collapses while loading: the old period stays, or the skeleton has the same size as what replaces it. *Landing:* the 7-day window rolls over sample shifts on a loop, one day at a time, and the LED digits show the hours left in it, with a 44px pause button (`sceneMotion`, SPEC §14). *Home:* one entrance per page load: the sky runs from midnight to now while the digits light up. After that nothing on Home moves by itself except the clock. With reduced motion the finished picture shows at once.

### 9.2 Pages

1. **Landing** (`/`): headline "Know how many hours you have left.", short explanation of the 28-hour rule, buttons "Try the demo" and "Sign in with Google", and Home's own instruments on the sky with sample shifts: the 残り LED digits over the rolling 7-day window (the sample's figures are worked out by the rules engine and stored with it). Below: the three parts of the rule as pictures, what Nokori does, the disclaimer, and an install-app hint.
2. **Onboarding** (first sign-in, 4 steps): permit status → add classes (photo of timetable, import, or skip) → add jobs (name, colour, wage) and their branches (name, colour, optional address) → add university vacation periods (with a link explaining why official dates matter). Skippable, editable later.
3. **Home / Dashboard**: answers, without scrolling on a 1440×900 screen, how much you can work today, whether the next month is OK, and when your next shift is.
   - **Room today** (残り), the hero, in LED digits on the sky: the hours left today across every limit today counts towards (`today` from `GET /api/status`), naming the binding limit and its dates as §2.2 requires ("28h limit for any 7 days", "Tightest 7 days: Dec 16 – 22"). Amber inside the buffer; red, as "Over the limit today", when over. Its label says what the number means: "You can still work today".
   - **The answer**: one sentence ("All 4 weeks are under the limit." / "1 week goes over the limit."), one line of evidence that names the week (or the day, when a vacation day's own cap is the problem), the limit mode as a link to Settings, and, when a week is over, "Fix <dates>", the clearest action on the page. Beside it, the **next shift**: job, when, and how long until it starts.
   - **The rolling window**: the last 6 and the next 28 days side by side as strips of sky with the user's real shifts glowing in them. Above them a line shows, for each day, how full the 7 days ending that day are, against the limit. A glass window covers 7 days; drag it, use the arrow keys or pick a week, and it reads out that window's dates, hours, limit and room from `outlook` (the rules engine; the UI never adds up hours). It starts on the first window over the limit, or else the tightest one. Hours above the limit are filled in red, and going over by one minute is already drawn as a clear step above the line: the line is a picture, the figures beside it are exact.
   - **Your 4 weeks**: one entry per block of 7 days of `outlook`, each the block's most severe window (then least room left), so no window over the limit or inside the buffer is hidden: the week's own dates, then "Fullest 7 days" with the dates the hours are about (or the day, when a vacation day's 8h cap is the problem), hours, and "Over" / "Tight" / "Clear". Its link names the dates, "X of 28h" and "Xh to spare" / "inside your buffer" / "Xh over", and opens that window in the calendar.
   - **Next 7 days**: one row per day with a 24-hour track, shifts at their real times (a night shift carries on into the next row), a line for now, and the day's hours. Each row opens that day. If the shifts can't be loaded, no day is called free.
   - In Standard mode, when the current window includes vacation days, two bars: "Class-day hours: 20 / 28h" and "Total: 34 / 40h".
   - Quick actions (as their milestones arrive): "Import shifts", "Add shift", "Can I take this shift?", "Got a shift offer?"; and the pending check-ins card ("How did yesterday's shift go?").
4. **Calendar** (`/calendar`): month and week views; shifts coloured by the user's colour key (toggle: colour by branch / job / status / custom) with a visible legend; vacation periods shaded.
   - The month or the week's dates are the page's title.
   - **Month**: a quiet grid. Days inside a window over the limit or in the buffer carry a continuous band across the days it covers (red solid / amber dashed), at full strength even for days of the neighbouring month. Each day shows its shifts and hours, and on wide screens its 24 hours as a small strip. Selecting a day shows its shifts at once: in a panel beside the grid on desktop, and directly in view on a phone.
   - **Week**: a true time grid, midnight to midnight over the sky's colours: shifts sized by their length, night shifts carrying on into the next day, a line for now. Selecting an empty slot adds a shift at that time. On phones, a strip of the 7 days above one day of hours.
   - Future shifts say "planned", past ones "worked".
   - **Hours left on a day**: today and every later day show `left` from `GET /api/calendar`: the time the law still allows on that day, amber inside the buffer and red over the limit, never on past days. Each figure means "if you add work on only this day". Days close together share the same 7-day limit, so the figures are never added up and no weekly total of hours left is shown; one short sentence on the calendar says so, and that the safety buffer is included. The chosen day names the limit and the 7 days that decide its figure.
   - **Over the limit** is always said with exact dates: the days `worstFrom`–`worstTo` of each stretch in `over`.
   - **Fixing a week** (from Home): month view with that window's 7 days outlined and a banner that follows its total as shifts change, then confirms "Fixed" (and reminds you to tell your manager) once it is back under the limit. "Fixed" is only said about a window that needed it during that visit; any other window under the limit is "clear". The outline stays only while the window is still over the limit or in the buffer: once it is fixed, or the banner is closed, the outline and its legend entry go away. While it is over, the banner lists the shifts in the stretch that have not started yet, in date order, each with what removing it alone would do (`GET /api/calendar/fix`): back under the limit, or what would still be over and when. The student chooses: Nokori never recommends or highlights one, asks before removing, and offers Undo. If every shift in it has started or is worked, it says so.
5. **Rolling timeline** (`/timeline`): a bar chart with one bar per start date showing that 7-day window's total, a cap line (28h, stepping to 40h only for windows fully inside a vacation in Safe mode), and a dashed buffer line. Bars coloured by status. Crossover windows get a distinct pattern and a "crossover week" label, since that's where most violations happen. Tap a bar to see the 7 days and shifts that make it up.
6. **Can I take this shift?** (sheet/modal from anywhere): date + time inputs, instant result card ("Safe" / "Over by 2h in the window Dec 20–26"), and "max safe length on this day: 3h 30m". A "yes" names the limit that comes closest and its dates (`tightest`: "Closest limit: 24h of 28h, Jan 4 – 10"). A "no" (over a limit, or at the same time as another shift) offers the first later day on which the same times are safe (`nextSafeDate`), or says that there is none in the next 6 weeks. A verdict is only ever shown for exactly the times on screen: while new ones are being checked it says so. In the add/edit shift sheet, Save pressed during a check waits for the answer and stops at a warning; saving a shift that goes over the limit (§2.3), or one that couldn't be checked, is labelled "Save anyway". New shifts start on the first day with a free evening.
7. **Add schedule** (`/add`): one hub with tabs Single · Bulk (grid / repeat / paste text) · Import file · Photo (AI), for shifts and for the class timetable, all ending in the shared review table. Includes a **Classes** view to see and edit the timetable, term dates and exceptions.
8. **Shift offers** (`/offers`): paste box or screenshot upload; result card with verdict, binding limit, safe alternative, and reply drafts (Japanese + English, copy buttons, accept/decline/counter tabs); history list of past offers and what you decided.
9. **Photo import** (inside `/add`, Photo tab): drag-and-drop or camera capture (`capture="environment"`), progress state, then the editable review table with low-confidence cells highlighted, job selector, and confirm/discard.
10. **Payslips** (`/payslips`): list per job and month; detail page shows extracted vs expected side by side and findings with friendly explanations and a "Help me ask about this" button that opens the pay issue message helper.
11. **Earnings** (`/earnings`): month picker; bar chart of hours per week stacked by job; earnings per job; expected vs paid.
12. **Weekly template** (`/template`): enter your usual weekly pattern per job; Nokori validates it instantly and can fill the calendar from it for a date range.
13. **Settings** (in this order on the page: You, limits, jobs, vacations, Appearance, account): profile, language, time zone (searchable list of IANA zones, default Asia/Tokyo), jobs, **Colours** (colour key editor with legend preview), **Calendar feeds** (create feeds, setup sheet with link + QR + per-app instructions, regenerate/delete), limits (Safe / Standard mode with a plain-English explanation of each and a "confirm with your university" note when switching to Standard, the legal caps shown **read-only** (28h, 40h, 8h: users cannot edit them in the UI), safety buffer), vacation periods, notifications (enable push, quiet hours), export data, delete account.

### 9.3 States

Every page needs loading skeletons the size of what replaces them (nothing moves when data arrives), empty states with a helpful next action, and error states with retry. Optimistic updates for adding and editing shifts. Words typed in a form while it is being saved are never lost: the form stays open with them, says "Not saved yet", and the next save changes the entry just made. A closed sheet gives the focus back to what opened it, in Safari too.

### 9.4 Demo mode

"Try the demo" creates a demo session with: 2 jobs (a konbini and a restaurant), 3 weeks of shifts including one window at caution and one projected over, one vacation period, one payslip with a missing night premium finding, one pending check-in, and two sample manager messages (one safe, one that would break the limit) whose agent results come from `FakeAgent`. Sample shift images in `public/samples/` use cached extraction results via `FakeExtractor`, so demo imports cost no AI calls. A banner says that the demo resets when the page is refreshed.

**The demo runs in the visitor's browser** and needs no server and no database. `api/cmd/demo` is the real API (router, validation, rules engine) compiled to WebAssembly with an in-memory store (`api/internal/memstore`) in place of Postgres. A Web Worker runs it. It is downloaded and started quietly once the landing page has loaded, so that "Try the demo" opens at once; with the browser's data saver on, only on the tap. Its data exists only in the memory of that tab: a refresh ends the demo. The hours are never worked out in TypeScript, and never by a second set of rules. The compiled file (`web/public/demo/`, made by `make demo`) is committed, and a test fails when it is older than the Go code. Signed-in users never download it.

---

## 13. PWA

- Manifest with name, short_name "Nokori", theme colour, icons (192, 512, maskable), `display: standalone`.
- Service worker: cache the app shell and the last fetched dashboard/status so the gauge works offline (read-only, marked "offline").
- Nokori must work as **one codebase on three surfaces**: the website in any browser, an installed desktop app on Windows/Mac, and an installed phone app on Android/iPhone. Design responsive layouts for phone (≥ 360px), tablet and desktop (≥ 1280px, with a side rail and wider calendar/timeline), and test all three in Playwright with mobile and desktop viewports.
- Install flow: an "Install app" button using `beforeinstallprompt` (Chrome/Edge on Android, Windows, Mac), plus a platform-detected instructions sheet where that event doesn't exist: iPhone/iPad Safari ("Share → Add to Home Screen"), Mac Safari ("File → Add to Dock"). Hide the button when already running installed (`display-mode: standalone`).
- Installed desktop windows: set `display_override: ["window-controls-overlay", "standalone"]`, sensible `start_url`, and keyboard shortcuts for common actions (N = new shift, C = check a shift).
- Web Push: ask permission only after the user taps "Enable reminders", never on page load. Explain that on iPhone notifications require installing to the home screen first.

### Notifications sent

- Daily check: when the tightest upcoming window reaches caution or over.
- Shift reminder: evening before a shift (configurable, respects quiet hours).
- Shift check-in: 10–40 minutes after a shift ends, with On time / Ran late / Didn't work actions.
- Payslip nudge: a few days after a job's pay period closes, "Upload your payslip to check it".
- De-duplicate with `notification_log`.

---

## 14. Security, privacy, cost

- Verify Google ID tokens server-side (audience = client ID). Session tokens random 256-bit, stored hashed. Expired sessions are deleted whenever someone signs in (Google or demo).
- Authorization on every query: users only access their own rows (test this).
- Uploaded images live in memory only and are never written to disk or the database.
- Per-user AI limit (default 20 calls/day) and a global daily AI cap (env var). When exceeded, return a friendly error and suggest manual entry.
- Cache AI results by image SHA-256 per user to avoid paying twice.
- Secrets only via env vars; provide `.env.example` files. Never log images, tokens or full AI responses with personal data.
- Security headers on the frontend (CSP allowing Google Sign-In), HTTPS only. The CSP allows `'wasm-unsafe-eval'` for the demo (§9.4): it lets WebAssembly from our own site run, and does not allow `eval` or scripts from elsewhere.
- **Browser storage holds only data that can't be used to breach security or privacy.** `localStorage`, `sessionStorage` and IndexedDB may only hold UI preferences (for example the calendar colour-by toggle, a dismissed install prompt, the Light/Dark theme choice). Never: session or Google tokens, any credential or secret, calendar feed URLs (the token is in the URL), push subscriptions, API responses, personal data (name, email, workplaces, shifts, pay, payslips), AI results or images. Frontend JavaScript never reads or writes `document.cookie`; the session cookie is `httpOnly` and set by the API. All browser storage goes through one wrapper (`web/lib/storage.ts`) with an allowlist of keys, enforced by ESLint.

---

## 15. Deployment

- `api/Dockerfile` for Cloud Run; document `gcloud run deploy` commands, env vars and Cloud Scheduler job setup in `docs/deploy.md`.
- `web/vercel.json` with the `/api/*` rewrite to the Cloud Run URL.
- Neon connection via `DATABASE_URL`; migrations run on deploy via a Make target.
- GitHub Actions: on a PR run lint, tests and build for both apps, in jobs side by side. A PR may skip only what it cannot affect: documents alone skip both apps, and changes under `web/` alone skip the Go checks. Go changes always run the web checks too, because the demo is built from the Go code (§9.4). On main everything runs. A push to main whose checks fail never goes live: Vercel builds it at once, but gives it the live address only after the job "Ready to go live" has passed, which needs every other job to pass. Until then, and after a failure, the version before stays online. In an emergency the owner can press "Force Promote" in Vercel.

---

## 16. Milestones (commit after each, keep everything green)

1. **Scaffold**: monorepo, docker-compose Postgres, Go server with `/healthz`, Next.js app with Tailwind and i18n, CI pipeline.
2. **Rules engine**: `internal/rules` with all tests and the fuzz test. Nothing else depends on it yet.
3. **Data + auth**: migrations, sqlc, Google sign-in, sessions, demo session, jobs/shifts/settings/vacations CRUD with authorization tests.
4. **Core UI**: onboarding, dashboard, calendar, add/edit shift, "Can I take this shift?" wired to the API.
5. **AI shift import**: extractor interface, Gemini implementation, validation + retry, review UI, FakeExtractor, demo samples.
6. **Payslips**: extraction, reconciliation logic with tests, payslip pages.
7. **Earnings dashboard**: charts and summaries.
8. **PWA + notifications**: manifest, service worker, install UI, web push, cron endpoints.
9. **Schedule input**: Add-schedule hub, bulk grid, repeat rules, text parser (with tests for every format listed), CSV/XLSX/ICS import with column mapping, class timetable (manual, import, AI photo with period-time conversion), travel times (campuses, per-pair minutes, rush hour, Maps link), clash detection with tests (overlap, too-short gap, rush hour, missing pair fallback, two branches same day).
10. **Calendar feeds + colour key**: colour key editor and legend, .ics feeds with golden-file tests, setup sheet, single-event download.
11. **Agent**: tool-calling loop, tools, shift offer assistant, actual-hours check-in, pay issue message helper, FakeAgent, scenario tests, offer eval set.
12. **Eval + polish**: eval harness and README table, accessibility pass, empty/error states, Lighthouse PWA and accessibility ≥ 90, deploy docs.

---

## 17. Definition of done

- `go test ./...`, web unit tests and Playwright E2E (demo flow: start demo → see gauge → check a shift → import a sample image → confirm → paste a sample shift offer → see verdict and reply draft → answer a check-in as "ran late" and see the gauge update) all pass in CI.
- No hard-coded user-facing strings; everything in `messages/en.json`.
- The demo works with zero AI cost.
- No agent answer contains an hour figure that didn't come from a rules-engine tool result.
- README sections (setup, architecture, accuracy table, screenshots placeholders) are accurate.
- Lighthouse on the deployed site: Performance ≥ 85, Accessibility ≥ 90, Best Practices ≥ 90, PWA installable.

---

## 18. Not in this build (Phase 2, do not implement)

Keep the code ready for these, but don't build them now: monthly shift planner (income goal + exams → plan), automatic travel-time estimates from a routing API, university vacation date finder (web search with source links), "ask your data" chat, schedule-change detection between shift tables, yearly hours summary PDF for visa renewal, two-way Google Calendar sync (read classes, write shifts), more languages, work-hour rules for countries other than Japan, native apps via Capacitor and Tauri.

## 19. How to work

- Before Milestone 1, print a short plan and any assumptions, then proceed without waiting unless something in this prompt is contradictory.
- Prefer simple, readable code over clever abstractions. Add doc comments to exported Go functions and to the rules engine's tricky logic.
- Implement the work-hour rules in section 2.1 exactly as written, with Safe mode as the default. When any other legal or pay rule is ambiguous, implement the conservative default, make it configurable, and add a `// RULE:` comment explaining the choice.
- Ask me before adding any dependency not listed here, any paid service, or changing the stack.
- At the end of each milestone, summarise what was built, how to run it, and what's next.
