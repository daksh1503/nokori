# Nokori UI redesign

This file has two parts. **Part 1 is newer and wins wherever the two disagree.** Part 2 is the original brief, unchanged.

# Part 1: Stage 2B, retro Japanese worlds (2026-12-28)

None of the three directions from Stage 2 (The Box, The Opening, The Return) was chosen: "They look like a time management app." Everything from Stages 0 and 1 is kept. Stage 2 runs again as Stage 2B with these changes.

## What I want

Nokori must feel like stepping into a small retro Japanese world, full of animation and personality. The "Avoid Japan as decoration" rule is removed. Decoration and atmosphere are welcome when they belong to the world. Still banned: trains, railway signals, split-flap boards, the Tokyo skyline, washi notebooks, cherry blossom, torii gates and copies of existing characters or brands.

## Six worlds, one Opus design lead each

- **A. Matchbox:** Showa matchbox label art with slightly misaligned printing. 28 matches are 28 hours. Matches burn down as hours are used.
- **B. Sento:** a retro bathhouse with tiles, wooden locker tags and steam. The water level is the hours left.
- **C. Kissaten:** a Showa coffee shop with amber glass, menu cards and melon soda. The drink level is the hours left.
- **D. Pixel game:** an original 16-bit Japanese town at night. Hours left are the stamina bar, and shifts are quests.
- **E. Cassette:** 1980s Japanese hi-fi. The tape left on the reel is the hours left, and shifts are tracks.
- **F. Meal ticket machine:** chunky buttons, printed tickets and a time clock stamp. Each shift is a ticket.

## Every world must have

- A full theme on every screen: colours, textures, lettering, icons, buttons, borders, illustrations and empty states. Not a normal dashboard with a picture on top.
- Original artwork made in SVG, CSS, canvas or pixel art.
- Retro Japanese lettering with an open licence, and short, correct Japanese beside the English. The total font limit is now 300 KB, with Japanese fonts cut down to the characters used.
- At least eight real animations: opening the app, the hours-left object moving while idle, adding a shift, removing a shift, a safe verdict, a "not safe" verdict, changing screens, and switching between day and night themes.
- Light and dark as day and night in the same world.

## Still true

Hours come only from the API, the hours left are clear within three seconds, text is readable, there is no harsh glow or flashing, and reduced motion is respected.

## Judging

Reject any direction that still looks like a dashboard or productivity app with the logo hidden. Build the best three as moving prototypes, and record short videos of them as well as screenshots. Update `design-lab/compare.html` so the animations play, then stop and let the owner choose.

## What this changes in Part 2

| Part 2 says | Now |
|-|-|
| Section 3: washi, trains, signals, split-flap and skyline were rejected | Still rejected. The Box, The Opening and The Return join the list, and so does anything that looks like a planner, dashboard or time management app |
| Section 4, test 3: remove everything that carries no information | Decoration and atmosphere may stay when they belong to the world. They may not make an answer slower to find |
| Section 4, test 4: one bold thing, everything around it quiet | The hours-left object is still the hero, but the world around it may be rich |
| Section 4: avoid Japan as decoration | Removed, apart from the banned list above |
| Section 5: fonts at most 150 KB on first load | At most 300 KB in total |
| Section 8, Stage 2: six lenses, three quiet key motions | The six worlds, and at least eight real animations |

Everything else in Part 2 still holds: the truth rules, the colour roles, the quality floor, the code rules, the stages after the choice, and "do not push, merge or deploy".

---

# The original brief

You are the design director and lead engineer for a complete redesign of Nokori's interface. You will run a large team of agents. I want the best interface this product can have: one that a stranger remembers the next day, that a tired student understands in three seconds, and that a recruiter opens and assumes a professional product team built.

This is a redesign, not a repaint. You may change the theme, the layout, the navigation, the structure of every screen, the wording, the logo, the type, the colours and the motion. The features, the rules engine and the numbers stay exactly as they are.

Think hard before you draw anything. The previous attempts failed because they started from a style. Start from the problem.

**What this brief overrides.** It replaces the design direction in `docs/SPEC.md` section 12 (the "Tokyo train line" direction, its motion paragraph, and the described layout of Home). Everything else in `SPEC.md` and `CLAUDE.md` still applies. This is not Milestone 5, so do not start on AI import.

---

## 1. Who this is for

**The student.** She has two part-time jobs in Tokyo and is allowed 28 hours in any 7 days in a row. It is 22:40, she has just finished a shift, and her manager messages: "Can you work Saturday, 17:00 to 22:00?" She opens Nokori with one hand, on a phone, with dim brightness and low energy. English may be her second language. If she says yes to the wrong shift she can put her visa at risk. If she says no when she had room, she loses money. She needs to feel relief: "I know exactly where I stand."

**The recruiter.** They open the live demo on a laptop and give it about sixty seconds. They should see one strong idea, carried through every screen with obvious care.

**The name.** 残り (nokori) means "what is left". That is the whole product. Today the app never makes you feel it.

---

## 2. What is wrong today

The current `main` was run with the demo shifts on 28 December 2026, and its screens were looked at on a phone (390 px) a desktop (1440 px). Check these findings yourself, then find what is missing from the list.

**The big ones**

1. **There is no single idea.** Home alone uses three unrelated metaphors: railway signals with a train, a split-flap display, and a clock dial. The landing page adds a fourth, glowing skies. They sit next to the information as decoration and do not explain it.
2. **The thing the app is named after is a side box.** The hours left today sit in a small panel in the corner of a very large black slab. On desktop there is an empty hole in the middle of that slab.
3. **Colour means three things at once.** Teal is the brand and button colour (`#0b7d70`), the "you have room" status, and the demo Konbini job (`#0F766E`). Ramen shop (`#C2410C`) sits right beside the "over the limit" red. The job palette in `components/settings/job-editor.tsx` also has an amber-brown close to the caution colour. A student cannot tell a job from a warning.
4. **The calendar hides the only emergency.** In the December view, the week that is over the limit (4 to 10 January) is drawn at 45% opacity because it belongs to the next month (`opacity-45` in `components/calendar.tsx`). Meanwhile three empty, finished weeks are lined with full-strength teal that says nothing. On a phone, the current week starts about 650 px down the screen.
5. **The most important answer looks like a form field.** In "Can I take this shift?", the verdict is a thin outlined box below all the inputs. When there is no room at all, the words "No safe room on this day" appear in large teal, which is the colour used for good news.
6. **The best feature is hidden on phones.** "Can I take this shift?" is an unlabelled shield icon in the header.

**The rest**

7. Four weeks are shown with twelve lamps, eight of them dark at any moment. Their date ranges overlap (4 to 10 January, then 5 to 11 January) with no explanation. An empty week reads "0m, Clear".
8. The dial and "Next 7 days" show the same data twice, and the dial is the harder one to read.
9. Week view has no time axis, so gaps, late nights and double-job days are invisible. At 1440 px the job names are cut to "Ramen sho…" while the lower part of the page is empty. On a phone, month view shows "Kon" and "Ra…".
10. Settings is a page about 2,300 px tall in a narrow column, with a look that belongs to no product in particular.
11. The landing page's phone picture shows an old version of Home that no longer exists, and stays light in dark mode. The page promises "a live gauge" that was removed. Three icon-in-a-rounded-square cards look like a template.
12. Type has no voice. It is one family, mostly semibold, at 18 different sizes, including 10 px and 11 px text. Page titles use different weights on different screens.
13. There are about ten different corner radii and 35 lines with hard-coded hex colours inside components.
14. The logo is a ring that reads as a loading spinner.
15. Dark mode is the light theme with the colours swapped. The main panel almost disappears into the background.
16. On phones the demo banner wraps to two lines, and the "Add shift" label sits lower than the other tab labels.

---

## 3. What has already been tried, and rejected

`docs/PROGRESS.md` has the full history. Do not bring any of these back in a new coat.

| Attempt | What I said about it |
|---|---|
| First dashboard: teal cards with a gauge | "So ugly" |
| Student planner: ruled lines, highlighter, red pen, bar chart | Still ugly, Settings too |
| Ink and paper: neutral greys, hairlines, very calm | Boring |
| Tokyo train line: departure board, stations | The bar strip was boring |
| Railway signals, split-flap digits, clock dial (live now) | The glow hurt my eyes, the numbers were confusing, and I want it replaced |
| Animated Tokyo skyline | Not original enough |
| Washi notebook and "bright" mockups | Offered, not chosen |

**The pattern.** The work swung between "too plain" and "too decorated". Each time a new skin went onto Home, the structure underneath stayed the same, and the other screens followed later at lower quality. This time, find an idea in which the interesting visual **is** the information, then apply it to every screen at the same level.

---

## 4. What "extremely good" means here

Every design decision is judged against these. They are tests, not adjectives.

1. **Three-second test.** Someone who has never seen the app looks at Home on a phone for three seconds and can say how much more they can work and whether anything is wrong.
2. **Covered-logo test.** Hide the logo. It must still be impossible to mistake a screen for another product, or for a generic dashboard.
3. **Nothing-to-remove test.** Every visual element carries information or makes an action easier. If removing it loses nothing, remove it.
4. **One bold thing.** There is a single signature element, tied to the idea of what is left. It appears in some form on every main screen. Everything around it is quiet.
5. **Works when things go wrong.** The over-the-limit state, the empty state and the error state are designed as carefully as the happy one.
6. **Two real themes.** Light and dark are each designed on purpose. Neither is an automatic swap of the other.
7. **Feels alive in the hand.** Press, open, save, fix and undo each have a considered response. When a change moves the numbers, the student sees them move and understands why.

**Avoid the default look of AI-made design.** That includes: cream background with a serif headline and a terracotta accent; near-black with one neon accent; identical rounded cards with the same soft shadow; purple or blue gradients; glass blur as decoration; icons inside tinted rounded squares; small all-caps labels above every heading; a monospace font for "technical" feeling; everything fading and sliding up on load; a big number with a small label and nothing else. If one of these is truly right for Nokori, argue for it in writing first.

**Avoid Japan as decoration.** No cherry blossom, torii gates, waves, rising sun, red seals, paper lanterns, trains or neon Tokyo. The student lives there. It is not a theme to her.

---

## 5. Rules that do not bend

**Truth**

- Hour limits are calculated only in `api/internal/rules`. The interface never adds up hours. Every figure on screen comes from an API response.
- Always name the limit and the dates a number comes from, as SPEC section 2.2 requires. Never turn "hours booked" into "hours left". The hours left on a day come only from the API's own field for that day (`today` in `GET /api/status`, which also accepts a `date`).
- Room today, the next 4 weeks and the hours booked over the next 7 days are three different measurements. Mixing them up was a real bug in an earlier version.
- The recommended maximum (which keeps the safety buffer) is always more prominent than the absolute legal maximum, which is always labelled as risky.
- The disclaimer in `messages/en.json` keeps its exact wording and stays visible on the landing page.

**Code**

- `web/AGENTS.md` is right: this Next.js version differs from what you remember. Read the guides in `web/node_modules/next/dist/docs/` first.
- Every visible string goes in `messages/en.json`. ESLint enforces it.
- Add no new npm packages. Use CSS, SVG, canvas and browser features. If a direction truly needs a package, name it, its size and the reason in the direction's document, and I will decide.
- The site is a static export under a strict content security policy (`web/vercel.json`): no outside fonts, images, scripts or styles. Fonts are self-hosted in `web/public/fonts` with their open licence file next to them.
- Browser storage goes only through `web/lib/storage.ts`.
- Keep the routes: `/`, `/onboarding`, `/home`, `/calendar`, `/settings`.
- This is frontend work. If a direction needs a number the API does not return, say so in its document and describe the smallest API addition. Build it only if I choose that direction.

**Colour**

- Separate three jobs completely: **brand and actions**, **status** (room, inside the buffer, over), and **the student's jobs**. No colour may serve two of them.
- Job colours are saved in the database as hex values that users picked. Saved colours must still look right in both themes. You may change the palette offered for new jobs.
- Status is never shown by colour alone. Pair it with a shape, a position or a word.

**Quality floor**

- WCAG AA contrast in both themes, full keyboard use, visible focus, screen reader names that start with the visible text, 44 px touch targets, no text below 12 px, no sideways scrolling at 320 px or at 200% zoom.
- `prefers-reduced-motion` shows the finished state straight away. No flashing, no glare, no strong glow. Bright lamps on black have already hurt my eyes once.
- Fonts on first load: at most 150 KB in total. Animate only `transform`, `opacity` and other properties that stay smooth on a mid-range Android phone.
- Layouts survive text that is 35% longer, because Vietnamese, Nepali, Chinese and Spanish are planned. Check that a chosen typeface covers Vietnamese.

---

## 6. What each screen has to do

These are the questions each screen answers, in order. How it answers them is open.

**Home**
1. How much more can I work today, and which limit decides that?
2. Is any week in the next 4 weeks over the limit or close to it, and which dates?
3. What do I do about it? (Opens the calendar on that week.)
4. What are my next shifts?

Questions 1 and 2 must both be answered without scrolling on a 390 × 844 phone, above the tab bar. Which one leads is yours to argue.

**Can I take this shift?** This is the heart of the product. The verdict must be the strongest thing on the screen, must update as the times change, and must stay in view while they are being changed. When the answer is no, the best next thing to offer the manager (the longest safe length that day) comes immediately after it. It must have a visible, labelled entry on phones.

**Add or edit a shift.** The fastest possible path for the common case: same job, same times, different day. The same live verdict as above. Overlaps block saving and show the shift in the way.

**Calendar.** Month view answers "where are my shifts, and which stretch is a problem?" Problem weeks must stand out whatever month they are in. Week view shows time of day, so late nights and gaps can be seen. "Fix this week" keeps the seven days marked and confirms clearly when the week is safe again. Rethink the grid on phones. A seven-column table of tiny boxes may not be the right answer.

**Settings.** Fast to scan, each setting explained in one plain sentence, legal caps visibly fixed by law. Give it the same design care as Home.

**Onboarding.** Four short steps that already feel like the product.

**Landing.** Explains the rolling 7-day rule better than any other page on the internet, in one interactive or animated picture. It then shows the real product and starts the demo in one tap. Product pictures must be built from the real components so they can never go out of date again.

**The frame.** The sidebar, tab bar, header, logo, favicon, browser theme colour, toasts, skeletons, and empty and error states all belong to the design. Leave a sle place in the navigation for screens that come later (photo import, payslips, earnings, shift offers, timeline). Do not build them.

---

## 7. How to run the team

Run each stage as its own dynamic workflow, because a workflow cannot stop halfway to ask me something. If workflows are not available, do the same thing with parallel subagents. I am explicitly asking for a large run, about 60 to 80 agents across all stages, so do not shrink it to the default size.

**Models.** You (Opus) direct, decide and combine. Use Opus agents for design directions, for judging and for the hardest screens. Use Sonnet agents for auditing, research, screenshots, fixtures, tests and straightforward building.

**How agents share the code safely**

- Every file has one owner per stage. No two agents edit the same file.
- Only you edit `app/globals.css`, `components/ui/*`, `messages/en.json`, `docs/*` and shared `lib/*` files. Agents return the strings and tokens they need, and you add them.
- Do not use git worktrees for building screens. By default they start from `main` and would miss the new design system.
- Agents do not run `next build` themselves, because they would overwrite each other's output. Run one shared dev server for everyone.
- Give every agent the context it needs in its own prompt: the relevant parts of this brief, the files it owns, the screenshots it must look at, and the exact form of its answer. Agents do not see this conversation.

**My computer is a MacBook Pro with an M1 chip.** The agents think in the cloud, so the total number of agents is not the problem. Browsers, builds and Docker run on my laptop, and those are what can slow it down or fill its memory.

- Before Stage 1, check the memory with `sysctl -n hw.memsize`. With 8 GB, run at most 4 agents at the same time and Playwright tests with `--workers=1`. With 16 GB or more, run at most 8 agents and `--workers=2`. Work through larger groups in batches. The total number of agents stays the same.
- Take all screenshots through the one script from Stage 0, which keeps one browser open at a time and works through a queue. Agents ask for pictures and never open their own browsers.
- Only one heavy job runs at a time: a build, the end-to-end tests, Lighthouse or Docker.
- Docker is needed only in Stage 0, to get real figures for the state library. Stop the database afterwards and tell me, so that I can quit Docker Desktop.
- Commit at the end of every stage, and keep `design-lab/STATUS.md` up to date with what is finished and what comes next. If the laptop sleeps or restarts, a new session must be able to continue from there.
- At the end, close the servers and browsers that you started.

**What looks good on my Mac is not proof.**

- An M1 is far faster than a student's phone. Judge motion and speed with the processor slowed down six times in Chrome, and use Lighthouse's mobile setting.
- My screen shows more vivid colours than many phones and laptops. Choose colours that hold up in standard sRGB. If you use wider P3 colours, they are an extra on top.
- Check every screen in Playwright's WebKit as well as Chromium, because WebKit is the closest thing here to Safari on an iPhone. Install both with `npx playwright install chromium webkit`.
- On a laptop, the browser's own bars take up space. Home on desktop must work in a visible area of 1440 × 780, not only in a tall screenshot.

**The loop that makes it good.** For anything visual: build it, take a screenshot, **look at the picture**, list what is wrong, fix it, repeat. The critic is always a fresh agent that did not build it. It sees the pictures and the chosen direction, not the builder's explanation. A screen is finished when a fresh critic finds nothing it would insist on changing, with a maximum of five rounds.

**Skills.** If design skills are installed (`frontend-design`, `design-taste-frontend`, `emil-design-eng`, the `better-*` set), load them and pass their useful parts to the agents. This brief wins where they disagree.

---

## 8. The stages

### Stage 0: Set up (you, alone)

1. Read `CLAUDE.md`, `docs/SPEC.md`, `docs/PROGRESS.md` and `web/AGENTS.md` in full. Create the branch `redesign/ui-v2`. Confirm that lint, type check, unit tests, build and end-to-end tests pass before you change anything.
2. Create `design-lab/` at the repository root and add it to `.gitignore`. All exploration lives there.
3. Build a **state library** for screenshots: realistic API responses for every state below. The existing `web/e2e/fake-api.ts` has one job, one shift and no problem weeks, so it makes every design look better than it is. Copy the shifts from `api/internal/demo/demo.go`, and get the figures from the real API and rules engine, not by hand.
   - One week over and one tight (the demo) · everything fine · today already over · exactly at the limit · no shifts · no jobs yet · a week crossing into vacation · a full vacation week with the 40 h cap · Standard mode · no work permit · six jobs with long names · a night shift past midnight · two jobs in one day · loading · server error
4. Write one screenshot script that captures any set of screens and states at 360, 390, 768 and 1440 px, in light and dark, in Chromium or WebKit. It reuses one browser and handles requests one after another. Leave `NEXT_PUBLIC_API_BASE_URL` empty for these runs so that Playwright can answer the API calls.
5. Save today's screens to `design-lab/before/`.

### Stage 1: Understand (about 16 agents)

- **Six screen auditors:** Home; Calendar; the two shift sheets; Settings; landing and onboarding; navigation and frame. Each studies the pictures and the code. Each reports what the screen must answer, where the eye really goes first, what confuses, what is wasted, and what is worth keeping.
- **Five cross-cutting auditors:** type, spacing and shape; colour meaning; one-handed phone use; accessibility; wording.
- **Four researchers,** using the web where it helps:
  - How excellent products show a limited amount being used up, inside and outside software. Collect principles, not screens to copy.
  - Typefaces with an open licence that have real character, clear figures and Vietnamese support, and how each sits beside Japanese text.
  - What current iPhone Safari and Android Chrome support for motion and layout (view transitions, scroll-driven animation, `linear()` easing, `@property`, anchor positioning, container queries), with a fallback for each.
  - How people misunderstand rolling windows, and the clearest ways to explain them.
- **One Opus agent** combines everything into `design-lab/01-diagnosis.md`, two pages at most: the problems ranked by harm to the student, the facts each screen must show, and no more than five design principles written for Nokori only.

### Stage 2: Explore widely, then choose (about 25 agents)

**Six design leads work alone** and do not see each other's work. Each starts from a different lens. A lens is a question, not a look. A lead may leave it behind if it finds something stronger.

- **A. The amount.** Hours left as something with a body, which you can judge at a glance before reading any digit.
- **B. The window.** The seven days as an object you can hold and slide, with everything else hanging from it.
- **C. The return.** In a rolling window, hours come back as old shifts drop out. Show when, and how many. (`GET /api/status?date=` already returns the hours left for a given date.)
- **D. The sentence.** The app answers in words. Type does nearly all the work, with almost no graphics.
- **E. The night.** Designed first for tired eyes at 23:00. The light theme is then designed from it with equal care.
- **F. The reply.** Everything is built around the manager's message: can I say yes, and if not, what can I offer?

Each lead writes: the idea in one sentence; why it could only be Nokori; the signature element, and what data drives it; colours for light and dark by role, with contrast figures; typefaces with licence and size; the phone and desktop layout for Home, Calendar and the check sheet; the over, tight, fine and empty states; three key motions and what each explains; what it removes from the current app; and its biggest risk. The lead then names the generic version of its own idea and changes whatever is too close to that.

**Three judges compare all six** with different eyes: the tired student on a phone; a senior product designer deciding whether to hire the author; and a truth and accessibility reviewer. They name each direction's weakest point first, rank by comparing pairs, and may recommend moving a strong element from one direction to another. Choose the **three strongest that are also clearly different from each other**.

**Build those three as working prototypes** in `design-lab/directions/`: self-contained HTML with the real demo data. Each has Home, Calendar and the check sheet on phone, and Home on desktop, in both themes, in the "over" and "fine" states, with the signature element really moving. Put each through at least three rounds of the look-and-fix loop.

Then build `design-lab/compare.html`: the current app and the three directions side by side, same data and same size, with switches for theme and state.

**Stop here.** Open the page for me in my browser with `open`. For each direction, give me the idea in one sentence, its best quality and its real cost. Tell me which one you would choose and why. Then wait. I may combine parts of several.

### Stage 3: Build the design system (you, with one or two Opus agents)

1. Update `docs/SPEC.md` section 12 first, then write `docs/DESIGN.md`: the idea, the colour roles, the type scale, the spacing and shape rules, the motion rules, and what we do not do. Future sessions will build new screens from this file alone, so make it enough.
2. Rebuild `globals.css` around roles, not colour names. Use a small, deliberate set of type sizes, corner radii and shadows, and one set of motion timings.
3. Rebuild `components/ui/*`, the logo, the favicon and the theme colours (`THEME_COLORS` in `lib/theme.ts` must match). Every control has default, hover, pressed, focused, disabled, loading and error states.
4. Have a fresh critic review the system in both themes. Commit before any screen work starts.

### Stage 4: Build every screen (about 20 agents)

One owner for each: **frame and navigation**; **Home**; **Calendar**; **shift and check sheets**; **Settings**; **landing and onboarding**. Each runs the look-and-fix loop with its own fresh critic, across all the states in the library, not only the pretty ones.

When all six are done, one agent makes a single pass over motion and small interactions across the whole app, so they feel like one hand made them. After that, one agent updates the tests.

Delete what the new design replaces: components, helpers, keyframes, strings and tokens. `lib/gauge.ts` is already unused by the app.

**Tests.** Some tests protect facts. Others protect decoration. When a decorative component goes, its tests go too, but every fact they protected needs a new home. Those facts are: a problem week is never hidden; status is readable in words; each week link names its dates, its hours and its status; when a vacation day's 8 h limit is the problem, the day is named instead of the week; "booked" is never presented as room to spare; drawings are hidden from screen readers while the same facts are available in words.

### Stage 5: Try to break it (about 12 agents)

- **Cold readers.** Fresh agents get one screenshot and no context. They answer: What is this app for? How much more can I work today? Is anything wrong, and when? What would you tap? Compare the answers with the real data. Any wrong answer is a design bug, not a reader mistake.
- **Visual checkers,** one per screen width: overlaps, cut-off text, uneven alignment, crowding, anything hidden behind the tab bar.
- **An accessibility checker:** contrast in both themes, keyboard only, screen reader names, 200% zoom, reduced motion.
- **A truth checker:** every number on screen is traced back to an API field.
- **A performance checker:** Lighthouse through `npx`, not added to the project. Performance at least 85, accessibility at least 95. Motion stays smooth with the processor slowed down six times.
- **A code reviewer:** dead code, duplicated styles, colours or sizes that bypass the design system.
- **A sceptic,** whose only job is to argue that this looks AI-made or like a template, with evidence from the pictures. Fix what it proves.

Confirm each finding before acting on it. Fix, then repeat until a full round finds nothing serious.

### Stage 6: Finish

- [ ] In `web/`: `npm run lint`, `format:check`, `typecheck`, `test`, `build` and `test:e2e` all pass. In `api/`: `go test ./...` passes, if you touched it.
- [ ] Every screen has been looked at, by eye, in every state it can be in, in both themes, on phone and desktop.
- [ ] All seven tests in section 4 pass, with a picture as evidence for each.
- [ ] All sixteen problems in section 2 are solved. List how, one line each.
- [ ] `docs/SPEC.md`, `docs/DESIGN.md` and `docs/PROGRESS.md` describe what really exists.
- [ ] Final screenshots are saved in `docs/screenshots/` and used in the README.
- [ ] Clear commits on `redesign/ui-v2`. Do not push, merge or deploy.

Then show me a before-and-after page of every screen, the five changes you are proudest of, anything you are not satisfied with, and the command to run it.

---

## 9. How to work with me

- The only planned stop is at the end of Stage 2. Otherwise, make sensible decisions and write them down in `docs/PROGRESS.md`.
- Stop and ask only if something would change the rules engine, the saved data, the cost of running the app, or a rule in section 5.
- Be honest. If a direction is not working, say so and change it. "It passes the tests" is not the same as "it is beautiful". I am asking for both.
- Write to me in plain English, in full sentences. Show me pictures rather than descriptions.
