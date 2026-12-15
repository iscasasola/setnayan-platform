# Host dashboard QA walk for 18 Dec (15 Dec 2026)

Area: the host dashboard except Guests and the seat plan. Priority: what the couple and their coordinator touch in the
three days before and on the day — Memories, Papic's host side, Schedule, Suppliers, notifications, messages.

**How it was run.** No database and no dev server (it runs out of memory here). The real components were bundled with
esbuild on the dev labs' own fixtures (`app/dev/*-lab`; `next/*` and `'use server'` actions stubbed; Tailwind built from
`app/globals.css`; the production UI face, Hanken Grotesk, loaded — the first pass used a fallback serif and under-read
every width) and driven in Chromium by Playwright at **390 × 844 with touch** and **1280 × 800 with a mouse**. A crawler
pressed every button on each lab page (one fresh load per press) and reported page errors, a page or sheet that scrolls
sideways, off-screen buttons, clipped labels and sheets Escape does not close. A second pass made every stubbed server
action reject ("Failed to fetch") to see what a press does with no signal.

## Walked

| Screen (lab) | 390 touch | 1280 mouse | Result |
|---|---|---|---|
| Event › Memories (`bar-lab/…/memories`): Papic block, head picker, credits, Add photos (file chooser opens in the tap), keepsake sheets ×5, Albums ▾, Chapter ▾, Needs a look, ⚙, viewer (open, ‹ ›, Esc), Select | ✔ | ✔ | **2 fixed** (top row, keepsake row) |
| Schedule (`schedule-lab`): a moment's sheet, Add a moment, ＋ gap, Requests, Host / MC, Running late, View as, show / hide to guests | ✔ | ✔ | **1 fixed** (the sheet's foot) |
| Planning list (`schedule-lab?view=preparation`) | ✔ | ✔ | OK |
| Suppliers (`suppliers-lab`): Find, My list, ★, open your record, categories | ✔ | ✔ | **fixed** (no-signal presses) |
| Budget (`budget-lab`) | ✔ | ✔ | OK; one open item (ⓘ, below) |
| Chats list (`chat-lab`), chat cards (`unichat-a`, `unichat-f`), group chat | ✔ | ✔ (list) | OK |
| Bell (`notifications-lab`): the sheet, Mark read, View all | ✔ | ✔ | OK |
| Event Today (`home-lab`), account Home (`unihome-lab`), Profile & settings (`account-lab`), People, onboarding (`onboarding-lab`, `you-lab`), add-your-own claim door, files, date sheet, check a date, their event | ✔ (render, no sideways scroll, no crash) | — | OK |

## Fixed

1. **Memories › "Needs a look" fell off the top row on a phone.** One truncated line held the count and the button; at
   390 px the line is 152 px in a 142-px cell, and a button is one unbreakable box, so the whole button became "…".
   `top-row-390-filter-on-before.png` → `…-after.png`. Measured after: the button's box is inside the cell at 320 · 360
   · 390 px, filter off and on, 64 and 404 photos; nothing moves at 1280.
2. **Keepsake row: "Thank Y…", "Countd…".** Five equal columns since Countdown joined (7 Dec) leave 57 px a word at
   390 px; the words need 59 and 65. `keepsakes-390-before.png` → `…-after.png`. After: 62 · 62 · 62 · 67 · 73 at 390;
   equal at 430 (73 each), 768 and 1280; under 360 px the old rule (truncate, never a sideways scroll: 320 px → 51 each).
3. **Add a moment's foot ran off both edges.** `add-moment-390-before.png` → `…-after.png`. Before: foot −20 → 410 px,
   buttons 0 → 190 and 200 → 390, the sheet scrolls sideways; at 1280 the foot ran 20 px past the panel. After: foot
   0 → 390, buttons 20 → 190 and 200 → 370. A tapped moment's own foot is unchanged.
4. **A press with no signal took the whole screen.** `star-no-signal-390-before.png` (the app's error boundary; the
   list is gone) → `…-after.png` ("Couldn't change your set. Check your connection and try again." with Retry, the ★
   put back). 42 presses across Memories, Suppliers, the supplier workspace, messages, the day's broadcast card, the
   photo wall and Live Watch — the list is in the guard's header and the changelog.

## Found, not fixed

- **An open ⓘ near the right edge widens the page on a phone** (shared `InfoTip`, `app/_components/info-tip.tsx` +
  `.sn-tip` in `globals.css`; seen on Budget › "About Agreed"). The bubble is slid back on screen with `translate`, but
  in Chromium's phone emulation its un-slid box (to 487 px in a 390-px page) still widens the layout viewport while the
  tip is open: fixed bars are laid out 487 wide (Budget's thumb row loses its search button off the right edge) and the
  page can be panned sideways. It ends when the tip closes. Not seen without phone emulation. Shared component, every
  area uses it — left for its owner. Suggested fix: place the bubble with `left`/`right` computed before it is shown
  (or `position: fixed`), so no un-slid box is ever laid out.
- **A supplier's "asks · start …" ghost can cover the moment it is about.** On the rail an ask that overlaps moments
  is drawn on the right half (`left-1/2 right-0`, above the moments). When the moment it changes is itself in the
  right lane (it runs beside another), the ghost covers it completely until the ask is answered — the moment cannot be
  tapped; the Requests sheet still shows it and Decline / OK frees it. `schedule/_components/day-rail.tsx` ~1232.
  Needs a placement ruling, not a patch.
- **Sheets with a pinned foot show 16 px of the form under the foot** (`Sheet`'s own bottom padding sits below a
  `sticky bottom-0` foot). Same on a tapped moment (shipped that way). Cosmetic.
- **18 planning-time presses still await uncaught** (build a set, Change pick / I'm done, Book / Dismiss a proposal,
  fill from quotes, the count rule, Suppliers ⚙ rows, guest setup rows) — listed with ceilings in the guard.

## Not verified

- No real phone, no WKWebView, no iOS Safari: Chromium touch emulation only.
- Nothing ran against a database: reads, saves, uploads (Papic Add photos past the file chooser), realtime, pushes and
  emails were not exercised. The no-signal pass used stubbed actions that reject.
- Server-rendered pages without a lab were read, not walked: Memories' page shell and ⚙ rows that need a session,
  Papic's camera settings, Live Watch's control room, the supplier workspace (#deposit), RSVP management, event
  settings, the Countdown and Thank-You pages.
- The Tag / Chapter panels' new "couldn't reach" words were not walked (the lab's Tag panel runs on a fixture and
  makes no request); they are held by the scan and the type check.
