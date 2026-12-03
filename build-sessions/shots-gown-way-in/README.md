# Gown Maker way in: build beside drawing (PR #8699)

Drawing: `prototypes/gown_maker_way_in_2026-12-03/index.html` (Setnayan-specs, merged PR #43), cropped per frame.

Build: dev labs on sample reads, run headless at 390×844 and 1280×900. No database (dummy Supabase address).
- `/dev/gown-maker-lab?view=wayin&fx=…`
- `/dev/gown-shop-lab?view=looks`

File names:
- `<frame>-390-beside-drawing.png`: the drawing on the left, the build at 390 on the right.
- `<frame>-1280.png`: the same build state at 1280.
- `<frame>-390-dark-beside-drawing.png`: the same pair in dark.
  - The drawing side uses `data-theme="dark"`.
  - The build side has the app's own `dark` class held on `<html>`, the switch that `theme-bootstrap-script.ts` flips.
  - The bootstrap paints dark only on paths in `DARK_READY`, which is empty on main today. So real users do not see these surfaces in dark yet; the shots show what they will look like once it is turned on.

## Frames

| Frame | Build source | Notes |
|---|---|---|
| A1 | `fx=cards` (1st card) | |
| A2 | `fx=tray-couple`, press ＋ | Tile at the end of Ask (accepted). |
| A3 | `fx=tray-vendor`, ＋ › For your service | |
| A4 | `fx=maker-loading` | Head: ✕ · Gown Maker over the shop. |
| A5 | `fx=maker` | Head: ✕ · Gown Maker over the shop · Undo, using `RiseScreen`. The one-time note card with ✕ is shown once per chat. Shop chip at the stage's top-left. **Differs:** the chip shows the shop's **initials**, not its logo (see below). |
| A6 | `fx=maker-failed` | |
| A7 | `fx=send`, scrolled to Send | Title "Review and send" above the summary. |
| A8 | `fx=send-anon`, scrolled to Save and send | Same title. "Your email" is a boxed field, with the name above the box. |
| A9 · A10 · A11 | `fx=cards` (3rd · 4th · 5th card) | A11 is shot as "Couldn't read" only; the card's loading state has no lab seed. |
| B1 | `/dev/gown-shop-lab?view=looks` | |
| B2 | `fx=share` | The house title "Share a design", not the eyebrow. Each control has its name above it: Design, Event, They join as. The Design row shows the look's thumbnail and "From your looks". With no photo, the thumbnail is the design card's small gown figure (`GownSketch`). The house sheet opens at half height and scrolls inside. So the sheet's pinned foot holds They join as, its line and Make the QR: the choice, what it does and the button are never cut. Design and Event sit above. On Booked (B4), the three-line note tucks the bottom few pixels of the Event box under the foot's divider; the text stays readable and the body scrolls. |
| B3 | `fx=share`, Event ▾ pressed | The shipped PickMenu popover (accepted). |
| B4 | `fx=share`, Booked pressed | The date is on the shipped Booked form (accepted). |
| B5 | `fx=share-making` | |
| B6 | `fx=share-done` | The shipped QrCard. Share, Copy and Download are below the fold at 390. |
| B7 | `fx=share-empty` | |
| B8 | `fx=share-failed` | |
| C1 | `fx=landing-out` | The drawn page, signed out. Shop header (initials · name · category · city), gown picture, "A gown design for your wedding", the line, Start my wedding plan, "No account needed…", I already have an account. Uses the same `GownLookLanding` / `InviteStartPlan` as `/vendor-invite/[slug]`. **Differs:** the shop header is a plain row, not the drawing's white card. The house guards (`no-card-guard`, `template-score-ratchet`: rows, not cards) refuse a card here, and their baselines may only go down. |
| C2 | `fx=landing-in` | Signed in: "Add to which event?" ▾, then Add and open the chat, then Start a new event. Uses the same `InviteEventForm` as the page. |
| C3 | `fx=landing-ghost` (the route's `loading.tsx`) | |
| C4 | `fx=landing-unread` | "Couldn't read this code", using the page's own `InviteReadFailed`. |
| C5 | `fx=lock-used` | The shipped Booked refusal, "Already locked in", moved unchanged into `LockCodeDone` so the lab draws the page's own block. **Differs:** the drawing's C5 words are "This code was already used", with a shop header and "Open the shop's page". The drawing also labels C5 "the shipped Booked QR refusals, unchanged", so the shipped words were kept. |
| C6 | `fx=cards` (6th card) | Her side. |

One state per shot: C1, C2, C4 and C5 are separate lab states.

## Why the shop chip shows initials, not the logo

A shop's logo is a private storage reference. It is signed only by the shop page's reader (`shopFileUrl` in `app/v/[slug]/page.tsx`). `op:'open'` has no such read, and adding one would be a new signed read per open. So the chip shows the shop's initials. `ShopChip` already takes a `logoUrl` and draws it when one is passed.
