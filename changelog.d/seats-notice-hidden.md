## 2026-12-03 · fix(notices): the alerts question floats, and the update card is one surface under the top bar

Live fault (owner, prod 3d14e6e, desktop ~2000 px): on Guests › Seats, "Get a notice on this phone when guests reply? · Yes · Not now" sat half hidden under the pinned row. The cause: on Seats 2D · 3D and the Map the pinned row is fixed over the plan, its holder gives its height back and the plan's surface is lifted to the top bar — the page's top slot was not lifted, so it stayed inside the row's band (36 px of it on a desk, 91 px on a phone). On the List the same row pushed the counts and the list down. The owner approved a floating card instead (specs `prototypes/floating_notice_card_2026-12-03/`), which replaces an in-page fix.

- **Alerts questions float, never in the page.** `arrange` (`lib/notices.ts`) keeps every `ask` out of the top, the end and the tray (`float`). `<Notice ask>` draws the first one itself (`FloatingAsk`, `notices.tsx`), portalled to `<body>`: on a phone 16 px above the bottom bar or a floating thumb row (measured off the rows, `useFloorLift`), from 1024 bottom-right, 32 · 24 px in, 400 px wide; on the Pop layer, under every sheet.
  - #21 couple (Guests), #2 supplier (Today), #33 guest (Seat Pass; it moved from `InlineNotice` to `<Notice>`).
  - Yes is the one filled main (`ActionButton tone="brand" main`); the quiet word is "Not now"; no ×.
  - The rules stay: 2.5 s after the list settles, stops after the second Not now, iPhone Safari has only the ⓘ, the app's own push path.
  - #41 (the Papic app) and #34 (the booth rating) stay in their pages.
- **One card at a time** (`floatingSpotHolder`, `floating-spot.ts`): the update card, then a toast, then a question. A question also waits under a sheet or the full-screen chat, while a text box has focus, and on Guests › Seats while editing until Done (`data-floating-ask-wait`).
- **The update card** ("Setnayan was updated"):
  - One surface: the card (`floating-card.module.css`: frame colour, radius and lift; 8 · 16; a hairline in dark) and no inner bordered panel (`NoticeLine flat`).
  - It rests 8 px under the top bar's measured bottom, centred on the page area (`<main>`), not the window (`updateCardPlace`, `lib/build-version.ts`).
  - Its drop starts 8 px up, so its top edge never leaves the screen.
  - The card is the notice's own wrapper, so nothing is drawn while the notice loads or after Hide.
- **Guards:** `lib/an-alerts-question-floats.test.ts`, `lib/the-floating-card-is-one-surface.test.ts`, `lib/the-update-card-rests-under-the-bar.test.ts`; `lib/notices.test.ts`, `the-notice-never-pushes-the-page` and `the-update-notice-is-on-top` follow the new shape.
- **Its own chunk:** the floating card (`floating-ask.tsx`, its stylesheet, its watchers in `floating-spot.ts`) loads only in the browser, once an ask is the first one waiting — never in a page's first load or a server render.
- **Lab:** `/dev/guests-lab?part=screen&notice=1` shows the reply question at once.
- No migration. No new server action. No email.

SPEC IMPACT: None beyond the approved drawing (`prototypes/floating_notice_card_2026-12-03/`): it lifts "Nothing pops up by itself" for alerts questions, as the owner approved on 3 Dec 2026.
