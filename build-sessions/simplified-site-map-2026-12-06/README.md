# Simplified site map · 6 Dec 2026 · DRAWINGS (not yet approved)

> **PARKED, NEVER MERGE.** Drawings only. No app code is touched, nothing is deleted.
> Owner, 5 Dec: *"we want to simplify the whole website."* Owner to the controller: *"have fable draw the simplified site map."*
> These boards draw the plan in `build-sessions/consolidation-audit-2026-12-06/report.md` § 8 (W1 to W14, tables 8.1 to 8.4),
> row by row from `SITE.draft.md` in the same folder.

Open `index.html` first. Every board has one switch: **Target · Today · Notes**.

## What each board shows

| Board | Shows | Illustrates |
|---|---|---|
| `index.html` | The whole site on one board: six people, each person's one home and tabs, what opens on top, and the small "today" count beside each. Then the § 8.3 before and after. | § 8.1 · § 8.3 · W1 (D-W1) · W3 (D-W3) |
| `visitor.html` | One top bar (Features · Pricing · Suppliers · Articles · Help) and one Start button. All 89 public rows. | § 8.1 Visitor · W1 · W3 · W8 (D-W8) · D-F1, D-F2, D-F3, D-M1, D-M2 |
| `guest.html` | The one link `/[slug]` with reply, seat, venue, gifts and photos on top. All 44 guest rows, with the 17 token links grouped. | § 8.1 Guest · W1 · W2 (D-W2) · W12 (D-W12) · D-F6 |
| `host.html` | Today · Guests · Suppliers · Hub · Memories, and Account. All 140 host rows. | § 8.1 Host · W1 · W7 (D-W7) · W3 · D-F4, D-F5, D-F7, D-M3, D-M4 |
| `supplier.html` | Today · Clients · Service cards · Shop · Portfolio, and Menu. All 105 supplier rows. | § 8.1 Supplier · W1 · W3 |
| `coordinator.html` | A seat inside the same event, with fewer controls. No area of its own, so this board only cross-references rows of the other boards. | § 8.1 Coordinator / photographer · W1 |
| `admin.html` | Focus with the queues first, then one place per job: Work · Money · People · Catalogue · Insights, and Setup. All 128 admin rows. | § 8.1 Admin · W3 (D-R2) · W6 (D-W6, D-PD1) · D-N1, D-M5, D-M10, D-M11 |
| `flows.html` | Six flows that cross people: a token link (valid · ended · used), starting an event, one chat thread for every seat, one sign-in door, one receipt look, an email link landing on the right screen. | W2 · W9 · W10 · W11 · W12 · W13 (D-W2, D-W9 to D-W13) |

W4, W5, W6 (outside admin) and W14 change no address, so they have no board of their own.

## How the boards are made

- **Every address is the audit's.** `_src/site.mjs` reads `SITE.draft.md` and places each row under one home. The build fails if a row is
  left out, if the placement names a URL the draft does not have, or if a board names an address found in neither the draft nor report § 8.
  All 506 rows are placed; the per-area counts match report § 0 (public 89 · guest 44 · host 140 · supplier 105 · admin 128).
- **The reason beside each row is the audit's own text**, copied from the draft's reason column. It may quote a retired word that the
  audit is flagging. The words this drawing adds follow `docs/brand.md`.
- **This drawing adds two things per kept row:** which home or tab it sits under, and how it opens (view, sheet, full tool, page, token link,
  step, print, inside, held). Tabs follow the shipped menus where they claim a page (`lib/customer-menu.ts`,
  `vendor-nav-destinations.ts`, `lib/admin/admin-pages.ts`). Everything else is this drawing's proposal, to confirm per row, as § 8.3 says
  of its own estimate. "About 30 homes" is the audit's estimate and is labelled so on the boards.
- **Same set as the house templates.** `_src/css.mjs` and `_src/house-lib.mjs` are copied from PR #8811
  (`build-sessions/house-templates-2026-12-06/_src/`); `_src/map-css.mjs` holds the site-map additions. The frames show where a thing opens
  and how; they are not the design of that screen, which is its template or layout board in that set.
- **Self-contained.** No JavaScript and no outside request. Fonts are the repo's own files (`apps/web/app/_fonts`), inlined.
  Light and dark are paired. No price and no count is typed: a dashed slot names the reader of each value.
- **To rebuild:** `npm pack lucide-static`, unpack it, then
  `LUCIDE_ICONS=<that folder>/package/icons node build-sessions/simplified-site-map-2026-12-06/_src/build.mjs`.

## Checked

In Chromium (Playwright), all eight boards, all three views, at 320 · 375 · 768 · 1280, light and dark: no sideways page scroll, nothing
wider than the screen outside a frame strip, no console error, no outside request. Frame strips scroll sideways by design, as in the
template set. Not checked: a real phone, Safari, and Firefox.

## Could not place, said plainly

- **Coordinator and photographer** have no rows of their own in the draft. Their board is cross-references only, built from the audit's row
  notes and three DECISION_LOG rows (a coordinator is a supplier; the seat follows the booked card; the hosts' access approval is the consent).
  The exact list of controls hidden in a coordinator seat, screen by screen, is not in the audit and is not drawn.
- **A guest "pass" sheet** (§ 8.1 lists it) has no URL in the draft. The audit names the door pass inside `/[slug]/find-seat`. Not drawn.
- **"Badge progress"** (§ 8.1, an admin queue) has no address named in the report. The Focus frame points it at
  `/admin/offers?view=badges`; see Q-A2.
- **"Their event"** (the coordinator's door into the hosts' event): its 21 Nov drawing still awaits the owner's verdict, so it appears
  only as a row of the client card.
- **Sign-in for a new person:** what sits between the email and the name card (a password step, as today) is not drawn.
- **`/host/accept/[token]` and `/i/[slug]`** are links with a token that W2 does not name. They are left off the token flow.
- **`/admin/secrets`**: the audit could not read its body; it is listed as the forward the draft gives.
- **Ruling newer than the draft:** the owner said on 6 Dec *"Keep about remove our story"* (row parked on PR #8811). The draft still says
  KEEP for `/our-story`, so the visitor board lists it as kept and prints the ruling beside it. The count stays the draft's.
- The 131 dev labs are not live URLs and are not drawn.

## Questions for the owner (yes or no)

**Visitor**
- Q-V1. The top bar becomes Features · Pricing · Suppliers · Articles · Help plus Start, and "For suppliers" and "For coordinators" move to the footer and the home page's doors. Yes?
- Q-V2. D-P3 is still open: do the public demos survive the 23 Nov "no more try first" ruling? The feature frame shows a demo door; it goes if no.
- Q-V3. "Sign in" stays as a quiet word beside Start, so Start is the only filled button. Yes?
- Q-V4. `/papic` and `/pa3d` stay as pages under Features. Yes?

**Guest**
- Q-G1. `/pay/[reference]` and the three receipts stay pages of their own, because hosts and suppliers open them from emails too. Yes?
- Q-G2. The venue screens (`/live`, `/live/screen`, `/wall/[eventId]`) stay outside the one link. Yes?
- Q-G3. D-R6: rename `/[slug]/pabuya` to `/[slug]/e-gifts`, with a forward. Yes?

**Host**
- Q-H1. The chats stay a view of Suppliers, as the menu lights them today, not a sixth place. Yes?
- Q-H2. Account opens from the avatar on every tab, with My Home (`/dashboard`) as its first row. Yes?
- Q-H3. "Your services" (Papic, Live Watch, add-ons, orders) stays under Today. Yes?
- Q-H4. The E-Gifts manager sits under Hub. Yes?
- Q-H5. D-M7: fold contracts, paperwork and orders into Documents. Yes?

**Supplier**
- Q-S1. Menu holds Settings, Team, Plan, and Billing and receipts. Yes?
- Q-S2. "Your details" stays under Shop, where the menu lights it, not in Menu. Yes?
- Q-S3. The emcee and band libraries (repertoire, activities, lines) stay under Shop. Yes?
- Q-S4. D-M8: one shop editor in place of three. Yes?

**Coordinator and photographer**
- Q-C1. A coordinator reaches the event only from their shop's client card ("Their event"). Yes?
- Q-C2. In a coordinator seat the tabs are the host's five, minus the controls a coordinator may not use (no Book, no Pay). Yes?
- Q-C3. A photographer needs nothing beyond Supplier Papic, editorial media, and the crew and camera links. Yes?

**Admin**
- Q-A1. On a phone the bar holds Work · Money · People · Catalogue · Insights, and Focus is the home behind the wordmark. Yes?
- Q-A2. "Badge progress" is the queue at Offers & gifts › Badges. Yes?
- Q-A3. D-R2: admin forwards stay 307 while every other forward is 301. Yes?

**Flows**
- Q-F1 (W2). The ended card carries no button, only who to ask. Add "Open my invitation" (E8) when the guest is known? Yes or no.
- Q-F2 (W2). `/host/accept/[token]` and `/i/[slug]` wear the same token look. Yes?
- Q-F3 (W9). `/onboarding/wedding` stays as a type inside the one wizard; only `/onboarding/simple` and `/dashboard/create-event` forward. Yes?
- Q-F4 (W11). A new person still sets a password, as today, before the name card. Yes?
- Q-F5 (W12). Before payment the one main button is "Pay now"; after payment "Print receipt" is a quiet button. Yes?
- Q-F6 (W10). The supplier's quote amount is read from the service card, not typed into the chat tool. Yes?

## Status

Nothing here is approved. Each W line still needs the owner's yes on its D-W line, and W9, W10 and W11 each need their own drawing
before a build (§ 8.4).
