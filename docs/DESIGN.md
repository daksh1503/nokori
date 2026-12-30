# Nokori design guide: Pixel town

This file is enough to build a new screen. SPEC §12 says what each screen must do; this file says how it looks, moves and speaks. The rules in SPEC §2 and §14 always win.

## 1. The idea

A small 16-bit street in a Japanese town, in the winter of 1993. The student stands in it. **Hours left are rice balls in a lunch box.** You eat one for each hour you work; the wrapped ones at the side are the safety buffer, kept for shifts that run late. Everything else in the town exists to serve that picture.

| In the town | Means |
|-|-|
| Rice balls in the box | Hours you can still work today, buffer kept |
| Wrapped rice balls beside the leaf | The safety buffer |
| Telephone box | "Can I take a shift?" |
| Notice board with paper slips | Shifts; add a shift |
| Town map | Calendar |
| Your door, your room | Settings |
| A shop with its shutter up | A coming shift, in the job's colour |
| A shop with its shutter down | A shift already worked |
| Snow on the ground | No time left on that day |
| Grass and a wooden sign | Time left on that day |
| Bare earth | A past day, or hours that are not known right now |
| The lid on the lunch box | The hours are being counted again |
| The Big Futon, asleep on the road | These days are over the limit |
| The Big Futon before the town map (Home) | The same, asleep; when the last such week is put right it rolls up and hops off, once |
| Big sign 営業中 with its lamp on (Home) | Time is left today, and that is known |
| The same sign 準備中, grey, lamp out | No time left, over the limit, no permit, counting, or not loaded |
| Slips on the notice board (Home) | One for each coming shift in the colour of its job, four at most; bare cork: none, or not known |
| Break: cup upside down, tea, tea and rice cracker, tea and lunch box | None, 30m, 45m, 1h; the name tags say it too |
| Pink on the small town map (Home) | Days in the coming weeks are over a limit |
| A board on two cords at the top | The demo, and when it ends |
| Orange and white kerb | The 7 days that decide the day you tapped |
| Day and night | Light and dark theme |

If a new screen needs a new object, choose a thing a student would pass on that street, and give it one meaning only.

## 2. Ground rules

1. **Words first.** The answer is readable on the first frame, before anything moves and without the picture. A picture never carries a fact alone.
2. **One text box.** Facts and actions live in the framed text box (`Panel`), in the clear reading face. The world stands behind and above it, never under small text without a plate.
3. **Numbers are the engine's.** Nothing in `web/` adds, subtracts or compares hours to make a new figure. Finding the first day in a list with time left is allowed; working out how much is not.
4. **True pixels.** Everything drawn sits on one grid per screen (section 4). No half pixels, no smooth curves, no blur, no gradients except dithering, no rounded corners, no soft shadows.
5. **Never:** trains, railway signals, split-flap boards, the Tokyo skyline, washi notebooks, cherry blossom, torii gates, existing characters or brands, dashboards made of cards, charts for decoration, emoji.

## 3. Colour roles

Colours are chosen by job, never by name. The three jobs never share a colour: **actions**, **status**, **the student's jobs**. Tokens are in `web/app/globals.css`; components use only the tokens.

| Role (Tailwind) | Day | Night | Use |
|-|-|-|-|
| `background` (`--sky`) | `#8cc6e4` | `#141736` | The sky behind everything; also the browser bar |
| `paper` | `#fffaf0` | `#26313c` | Inside of the text box, slips, fields |
| `ink` | `#2a2036` | `#fff1d2` | Text on paper |
| `soft` | `#5b4a5e` | `#d3c6b4` | Second-line text on paper |
| `line` | `#2a2036` | `#0c0e24` | The dark outline round every object |
| `key` / `key-ink` | `#f4d9a0` / `#2a2036` | `#cf9f6a` / `#2a2036` | Ordinary buttons, like a wooden key; duller by night, so the main action is the brightest |
| `action` / `action-ink` | `#2f4a8f` / `#ffffff` | `#3f62b4` / `#ffffff` | The one main action of a screen; enamel blue, like a street sign |
| `picked` / `picked-ink` | `#f2b63c` / `#2a2036` | same | The selected day, tab or choice; today |
| `link` | `#2f4a8f` | `#a9c1ff` | Words that lead somewhere, always underlined |
| `status-ok` | `#23614a` | `#b7e08c` | Words: time left, under the limit |
| `status-caution` | `#96330c` | `#ffb886` | Words: no time left, safety buffer, risky |
| `status-over` | `#a32838` | `#ffab98` | Words: over the limit, "No" |
| `fix` / `fix-ink` | `#b83238` / `#ffffff` | same | Only "Fix", and only the last step of removing something |

- Every pair above meets WCAG AA (4.5:1 for text). `web/tests/unit/design-tokens.test.ts` checks them. A new pair goes into that test.
- **On the sky and on drawings only `ink`,** as town lettering with a rim or as reading text on a `Plate`. Status words, `soft` and `link` do not have enough contrast there: they stand on paper or a plate.
- **Which status fits which words:** `ok` "Under the limit" and time left; `caution` "No time left", "inside your safety buffer" and "Risky"; `over` "over the limit" and "No".
- **Status always has a second sign:** the word, and a thing (grass, snow, kerb, futon, rice ball).
- **Job colours** are hex values the student saved. Drawings get a four-step ramp made from the saved colour (`jobRamp`), so any colour works by day and by night. In text a job is a small square with a dark outline **and the job's name**; a letter on a shop always has a legend with full names.
- The palette of the drawings (wood, tiles, grass, snow …) lives in `web/lib/pixel/px.ts`. Those are the colours of things, not roles. Do not use them for text or controls.

## 4. The pixel grid

- One **dot** is `--u` CSS pixels. Usually 3 on phones, less on short screens; the calendar map on phones 2 (1.5 under 370px); wide screens from 2 up. Always a whole number of device pixels. `useScene()` works it out and sets `--u` on the scene's box. Never scale a drawing by anything else.
- One exception: icons (`PixelIcon`) are drawn at 2 px to a dot in text and controls, whatever the scene has.
- Borders, offsets and movements of drawn things are whole dots. `image-rendering: pixelated` on every drawing.
- Light comes from the upper left. An object has a one-dot dark outline, a light edge on top and left, a dark edge below and right.
- Shading is ordered dithering between neighbours of one ramp. No transparency inside a drawing.

## 5. Type

| Face | Token | Use |
|-|-|-|
| **Town 16** (from DotGothic16, OFL) | `town` (`town-2x` on wide screens), 16 dots | The one big answer of a screen. `<TownText size="big">` or `"biggest"` |
| **Town 8** (drawn for Nokori) | `town-sm`, 10 dots | Short headings and figures: "4–10 Jan", "17:00". `<TownText>` |
| **Familjen Grotesk** (OFL) | `font-sans` | Everything you read. Weights 400 to 700. Covers Vietnamese |
| **Zen Kaku Gothic New** (OFL) | `font-ja` | Japanese, only the characters used |

- Reading sizes: `text-lead` 18 px, `text-read` 16 px, `text-tight` 15 px, `text-label` 13 px for labels on the map, never under 12 px. Line height at least 1.25. Use no other sizes.
- **Always use `<TownText>`,** never the classes alone. When the text has a letter the pixel face lacks (Vietnamese ờ, ạ), the whole text is set in the reading face at the same height. Two faces never mix in one text.
- Town faces only at whole multiples of their dots. Never for a sentence, never for anything the student typed (names, notes): use the reading face.
- Town lettering on the sky or on a drawing gets a rim of one dot (`rim`). Reading text there stands on a `Plate`; it never gets a rim.
- Translations may be 35% longer. Labels wrap; boxes grow; nothing has a fixed height that holds text.
- New Japanese: add it to `messages/en.json` (keys end in `Ja`), then follow `web/scripts/fonts/README.md`. A unit test fails when a character is missing from the font.

## 6. Components (`web/components/ui`)

Frames are drawn dot by dot by `web/scripts/draw-ui.mjs`, which writes them into `app/pixel-frames.css` (run it after changing it and commit the result). They are used as nine-part borders, so a box can have any size, and they are there on the first frame.

| Component | Look | Notes |
|-|-|-|
| `Panel` | Wooden frame, paper inside | The text box. One per view where possible |
| `Button` `primary` | Enamel blue | At most one per screen or sheet |
| `Button` `secondary` | Wooden key | All other buttons |
| `Button` `danger` | Red key | "Fix", and the confirming "Remove" only |
| `Button` `ghost` | Underlined words | Quiet actions; still 44 px high |
| `Sign` | Flat board with nails; `snow` has a cap of snow | Names a thing in the street. Never a control |
| `Plate` | Flat paper | Reading text on the sky or a drawing |
| `Slip` | Flat paper with a pin | A shift or a fact to read |
| `SlipButton`, `slipClass()` | The same paper with a thick lower edge and an arrow | A shift to open, a choice, a row in Settings; `aria-pressed` shows it picked |
| `JobName` | Small square in the job's colour and the name | Every mention of a job |
| `TextField`, `SelectField` | Paper with a dark outline | Label above, hint or error below. `type="date"` only for dates far away (vacations) |
| `DayField` | A week of day keys, Monday to Sunday | The day of a shift |
| `TimeField` | A 24-hour time between − and + keys | Its value is "" until the time is complete. One under the other on phones |
| `Confirm` | A question and two keys | The last step before removing. Takes the place of the buttons that asked |
| `Segmented` | Keys side by side, the picked one yellow and pressed | Native radio buttons |
| `Sheet` | The text box, rising from the bottom; with `scene`, a drawing above it and the full screen on phones | Radix dialog. `unsaved` asks before closing (`useLeaveQuestion`, shared with the boxes of My room). `sceneFrom="wide"`: the drawing only from 1000 px. From 640 px the slips of the notice board hang under the sign of their day. The focus goes back to where it came from |
| `useToast()` | A small text box with the sparrow | Polite live region; Undo stays 8 seconds. On phones at the foot of the picture (the element marked `data-toasts-low`), else at the top; on wide screens at the bottom; at the top while a sheet is open |
| `Counting`, `useFreshness()` | "Counting again" with the sparrow | While hours are reloading slowly, or after a failed reload, no old amount and no picture of one is shown |
| `StatusWord` | Icon and word in the status colour | "Under the limit", "No time left", "1h over the limit" |
| `EmptyState`, `ErrorState`, `Loading` | A small drawing, one sentence, one action | The sparrow hops while loading; never grey bars. A rice ball is never decoration: it means an hour |

States of every control: **hover** a little lighter; **pressed** moves down one dot and loses its lower edge (only things you can press have a thick lower edge); **focus** a yellow ring three pixels wide with a dark line on both sides; **disabled** flat, faded, still readable, with the reason in words nearby; **busy** (`busy="Saving…"`) stays down, keeps its width, says so and shows three stepping dots; **error** red outline and a sentence.

Icons come from `components/pixel-icon.tsx`, on a 12-dot grid in the colour of the text. An icon never stands alone without an accessible name, and on phones not without a visible word, except "close".

### The town around the parts (`web/components/town`)

| Part | Use |
|-|-|
| `useScene(draw, kind?)` and `<SceneBox>` | The drawing behind a screen. Handles size, dots, day and night, movement and tests. `draw(frame, grid)` paints one picture |
| `<Sprite pic>` | One small drawing inside HTML |
| `<ScreenHeader title>` | "Back", the title and the choices of a screen |
| `<TownLink href>`, `useTown().go(href)` | Going to another screen, with the walk and the circle |
| `useDoor(ready, { leave, arrive })` | How the student leaves and enters this screen |
| `useMovement()`, `useNight()` (`lib/movement.ts`) | Whether things move; whether it is night |

The drawings themselves are in `web/lib/pixel`: plain functions that return a `Pic`. They know nothing about hours or limits.

A plain screen is built like this:

```tsx
export function ExampleScreen() {
  const t = useTranslations("Example");
  const scene = useScene(({ g, stage }, { width, height }) => {
    g.drawImage(stage.layer(`room${width}x${height}`, () => roomPic(width, height, [], true)), 0, 0);
  });
  useDoor(!!scene.stage, {});
  return (
    <SceneBox boxRef={scene.boxRef} canvasRef={scene.canvasRef} className="min-h-svh">
      <ScreenHeader title={t("title")} />
      <Panel className="mx-2 flex max-w-[34rem] flex-col gap-3">
        <p>{t("answer")}</p>
        <SlipButton onClick={open}>{t("row")}</SlipButton>
        <Button>{t("action")}</Button>
      </Panel>
    </SceneBox>
  );
}
```

## 7. Layout

- **Spacing:** `--inset` is the room inside a box (3 dots, 5 on wide screens). Between things that belong together `gap-1` or `gap-2`, between groups `gap-3` or `gap-4`. Nothing else.
- **Layers:** scene (behind), content, sheet shade 40, sheet 50, messages and the closing circle 60.
- Behind an ordinary screen there is always a place (the room, the street), never flat colour with boxes on it.

- **Phones first.** A screen is: sky with the answer, the scene, the text box. The answer and any trouble are visible without scrolling at 390 × 844.
- **Wide screens** (from 1000 px) get a wider street, not a stretched phone and not a column in a void. Text boxes stay under 34 rem.
- The page scrolls when text is large or the screen is small. Never lock a height that holds text. Works at 320 px and at 200% zoom without sideways scrolling.
- **My room** fills the window from 1000 px; the complete list of settings is behind "All settings" (on phones it stands under the room). A tapped thing opens its box beside it, on phones at the foot of the window: never over the thing, which stays lit and shows the change with "Not saved yet".
- No tab bar and no sidebar. From Home you go to a thing in the street; every other screen has "Back" to the street at the top left, and the actions that belong to it. A new screen gets its own thing in the street (free places: the shop window right of the map, the letter box by the door).

## 8. Motion

| Moment | What moves | Time |
|-|-|-|
| Opening the app | Signs swing in, the student walks in, the lid slides off the box | 1.6 s, once per page load |
| The street at rest | One small thing at a time: birds, the cat, a neighbour, a rice ball, a stroll. Nothing rings or looks like news | every 3.5 to 11 s |
| Adding a shift | The shop drops onto its plot; rice balls leave the box | 0.6 s |
| Removing a shift | The shop goes up in dust; the sign comes back | 0.6 s |
| "Yes" | The shutter rolls up, a rice ball is thrown over | 1.2 s |
| "Risky" | The shutter slips, the keeper catches it and holds it half open | 0.6 s |
| "No" | The shutter closes, the Big Futon drops in front of it; the picture does not shake | 0.7 s |
| Adding from the check | The student steps up while the shift is being saved, then a rice ball comes over the counter: only after the server has said yes | 1.05 s, then the check closes and the message comes |
| A new question | "Checking…" takes the place of the word at once, the shutter goes to half | 0.3 s |
| Hours are counted again | The lid goes on the lunch box and comes off with the new answer; on the map the signs go and the earth is bare | 0.2 s |
| No time left today | Snow falls on Home. It never snows for another reason | at rest |
| Changing screens | The student walks to the thing; the picture closes to a circle (160 ms) and opens (210 ms) | 0.6 s at most to the closed picture. A tap skips it; with the keyboard there is no walk and no circle |
| Into the telephone box | The student sets off under the finger, the door folds open, a quick circle (70 ms closed, 60 ms open) | 0.2 s; with the keyboard at once |
| A message after a change | On phones it waits until the rice has moved, so that it does not lie over the movement. Errors never wait | 2.5 s at most |
| Day and night | The sky turns in eight steps, lamps come on one by one | 1.2 s |

- Movement is in steps (`steps(n)` or whole dots), like the machines of the time. Exits are quicker than entrances. Pressing answers within 100 ms.
- Only `transform`, `opacity` and the canvas move. The canvas stops when it is off screen or the tab is hidden, draws 10 pictures a second at rest and 30 while something moves, and none under a sheet that fills the window.
- No flashing: nothing changes brightness over a large area more than once a second. No glow; lamps are drawn light, not blur.
- Movement off, or `prefers-reduced-motion`: the finished picture at once, no walking, no idle movement. Everything still works.

## 9. Words

- Short, plain and exact. No jokes about limits, no blame. The town may be sweet; numbers and warnings are serious.
- **Fixed words:** "left", "No time left", "over the limit", "safety buffer", "Risky". Never "close", "full", "tight", "on track".
- **Always with dates:** "1h over the limit, 4–10 Jan". A figure names its limit: "27h of 28h used, 25–31 Dec".
- When the buffer is touched, say it in the same sentence: "The last 1h is inside your safety buffer."
- A "no" gives the reason and the next step: "With this shift, 4–10 Jan would be 34h. The limit is 28h." then "Try Tue 12 Jan".
- One problem range at a time. Never list overlapping 7-day windows next to each other. The student sees the stretch over the limit, one plain range of days with no time left, and, after tapping a day, the one window that decides it.
- Signs on the map show the time left **if you work that day**. Say once on the screen: "Days share this time, so do not add them up."
- Past days never show time left. An empty space is never used for "nothing left"; write "0h".
- Nokori never says it told a manager, and never invents an offer. "Remove shift", not "Give back".
- "Can I take this shift?" never says yes to a time that has passed, to an unfinished time, without a permit, or to an overlap. "Add a shift" does accept a past shift the student forgot, in neutral words: "Add to your record".
- Japanese beside the English: シフトに入れます / シフトに入れません (you can / cannot take the shift); never 入れません alone. 残り, 予備 (buffer), 休み (vacation).
- All strings are in `messages/en.json`.

## 10. The calendar map

- Seven plots to a row, Monday to Sunday, at every width. Month names and vacation names stand on the road.
- A plot from top to bottom: day plate, shop or sign, times. On phones times are short ("17–22", "9–15:30"); the accessible name has the full words.
- Labels on the road never cover a time, a plate or another label. A row with two shifts on one day is taller.
- The futon and its label ("1h over the limit 4–10 Jan") stay while another day is selected. The frame for the selected day's 7 days is drawn on top of the kerb, on every row it touches.
- **"7 days"** is seven different houses, one for each weekday (`lib/pixel/day-house.ts`, `day-roof.ts`, `day-room.ts`), with the hours of the day from roof to door. At the hours of a shift the student stands at the counter in the job's colour; a finished shift has its shutter down; in the small hours without a shift the student sleeps upstairs.
- Under the houses: snow = no time left, grass or flowers = time left, bare earth = a past day, or hours not known. The Big Futon lies on the road only while these 7 days are known to be over the limit.
- On wide screens the answer of "7 days" is a bar on the road, and the key of the month map is a guide board in a park (`lib/pixel/park.ts`) that opens the same sheet as on phones.
- A calendar that did not load shows the bare town at night with a lantern (`components/calendar/empty-town.ts`), never a town that looks free of shifts.
- The head and the text box stick only while half of the window stays for the map (`hasRoomToStick`); otherwise they scroll with the page. Words on the map grow with the browser's text size.

## 11. Adding a screen: checklist

1. Which question does it answer? Put that answer in words at the top.
2. Which thing in the street leads to it, and what is its one meaning?
3. Text box, one main action, "Back".
4. Loading, empty, error, no permit, over the limit, very long names.
5. Day and night; 320, 390, 768, 1440; 200% zoom; keyboard; reduced motion; movement off.
6. Every figure traced to an API field.
7. Look at it. Would it be mistaken for a planner with the logo covered? Then it is not finished.
