# Claim stubs as tickets · build plan (8 Dec 2026, Fable)

**Status: APPROVED.** Owner, 8 Dec 2026: *"Yes, all six"* (every pick accepted: a pressed stub opens big; it tears by itself within
about 10 s on the event day; used stubs tuck into a pile only past six; the saved ticket picture and the Apple Wallet pass do **not**
carry the stubs; a shop with no logo shows the service's icon; a supplier may **not** pick another picture, it is the shop logo).
Owner, 10 Dec 2026: *"Yes, build them"*, queued after the 12 Dec Event Hub fixes (#8925 B3, B2, W1, L1). The build goes onto
#8874 (`claude/claim-stubs`); its migration GO is re-pinned to the new blob. Drawing and plan only; no app code in this PR; never merge.
**Drawing:** [`claim_stub_tickets_2026-12-08_fable.html`](claim_stub_tickets_2026-12-08_fable.html) (script-free; the steps under each phone are radio buttons). Proof shots in [`shots/`](shots/).
**Builds on:** PR #8874 "every scanner gives the guest a claim stub" (held, `claude/claim-stubs`) and PR #8877 "the day leads with your ticket" (merged).

Owner, verbatim: "we want to be able to create visual stubs with the supplier's logo. so their digital ticket will change and claim stubs will animate being used/torn or something. research a way to be able to show multiple stubs".

## 1 · What exists, what is missing, the change (RULE 0)

| | |
|---|---|
| **Exists** | `ClaimStubList` (`app/[slug]/_components/claim-stub-list.tsx`): the text list. `claimStubView` / `sortedStubViews` / `buildClaimStubs` (`lib/claim-stubs.ts`): every status, word and order. `readGuestClaimStubs` (`lib/guest-claim-stubs.server.ts`): one batched read. `YourNumberCard`: where it is mounted on Live and Me, and the failed-read words. |
| **Exists** | The guest's ticket: `GuestTicket` + `TicketPicture` on Me (one PNG from `/api/guest/pass-card`), and the ticket strip on Live (`ArrivalActionRow` with `TicketStrip`, in `arrival-action.tsx`). |
| **Exists** | The shop's logo: `vendor_profiles.logo_url` with `logo_focal_x`, `logo_focal_y`, `logo_zoom`; shown through `displayUrlForStoredAsset` (`lib/uploads.ts`). |
| **Missing** | The logo on the stub's read (`event_claim_stub_services` returns the shop's name only). A ticket shape. Any motion when a booth scans. A way for an open page to hear of a scan (today the stubs change only when the page is read again). |
| **Change** | Restyle the same rows as tickets, add the logo to the same one read, add the tear, hang a stub strip on the two tickets. No new page, no new table, no new column. |

## 2 · What the drawing decides

- **The stub is a ticket in two parts.** Left: the supplier's logo, the service, the shop, the one line. Right: the guest's end with the status and the number. Between them a dashed tear line with a half-round notch at each end.
- **One scan tears it.** The guest's end comes free and the number prints on it. Claim once: To claim → torn, "Claimed". Ordered: torn at the order, then the torn end carries Being made → Ready → Received.
- **A pass is never torn.** Unlimited, Group session and Roaming stubs have a plain line, not a tear line. Each scan lands a count stamp ("×3") and swaps the number.
- **No logo, or a logo that will not load:** the service's own icon (`tileIcon`) in the same round slot.
- **Many stubs, recommended:** the ticket book. One list of slim tickets, Ready first; used stubs tuck into one pile at the bottom that a tap opens.
- **The guest's ticket changes:** it grows a tear-off strip with the suppliers' logos, the count, and "1 ready now". On Live the strip hangs under the name and "Show my QR". On Me it hangs under the ticket picture. A press jumps to Your stubs.
- **A stub, opened:** pressing a stub opens it as the tall ticket (the owner's tall reference) in the Hub's sheet, with the logo and number large.

Not taken from the references: the two-colour diagonal split. The house standard allows no decorative gradient, and the guest Event Hub wears the couple's colours. The references gave the shape.

## 3 · Files a builder changes

Extend the PR's pieces. No new page. Paths are from `apps/web/`.

| File | Change |
|---|---|
| `lib/claim-stubs.ts` | `ClaimStub` gains `logo: string \| null` (a display URL) and its crop. `StubView` gains `torn: boolean` (a claim exists and the mode is not repeatable) and `count: number` (the claims of a repeatable stub). Pure, as today. |
| `lib/guest-claim-stubs.server.ts` | Carry the logo through the same `Promise.all`; turn it into a display URL with `displayUrlForStoredAsset`. A logo that cannot be read gives `null`. It never fails the stubs. |
| `supabase/migrations/…` | `event_claim_stub_services` also returns `logo_url`, `logo_focal_x`, `logo_focal_y`, `logo_zoom`. Function only. See § 4. |
| `app/[slug]/_components/claim-stub-list.tsx` | Each `<li>` becomes the ticket: body, tear line, end. Logo slot with the icon stand-in (also on the image's error, the way `TicketPicture` swaps in its fallback). The used pile. The tear, played only for a stub whose `torn` turned true or whose `count` rose since the last view. The minute clock stays. |
| a small stylesheet beside it | The notch bites, the tear and the stamp. The Hub is the one self-styled surface, so it keeps its own sheet (as `papic-challenges.css` does), written in the Hub's own colour variables and the motion tokens. |
| `app/[slug]/_components/your-number-card.tsx` | The failed read as a dashed ghost ticket with the same words and Try again. The read moves up (next row). |
| `app/[slug]/page.tsx`, `_components/site-body.tsx` | Read the stubs once per screen and hand them to both the list and the strip. Today `YourNumberCard` reads inside itself; two mounts would be two reads. |
| `app/[slug]/_components/arrival-action.tsx` | The Live ticket strip sits on a ticket; the stub strip hangs under its tear line. Still one main button, still no second QR. |
| `app/[slug]/_components/guest-ticket.tsx` | The stub strip under `TicketPicture`, for a real ticket only (`pass`). The PNG is untouched. |
| the Hub's existing sheet | The opened stub. No new sheet or modal piece: reuse the one the reply uses. |
| `app/dev/supplier-lab/scan-lab.tsx` | A "scan" button in the lab so the tear, the stamp and reduced motion can be walked. |
| `lib/every-scanner-gives-the-guest-a-stub.test.ts` and a new guard | `torn` and `count` for every mode; a stub with no logo still draws; a stub already used on first paint does not animate. |

Guards this will meet:
- `no-frame-on-what-you-cannot-press`: the list is unframed today because nothing in it is pressed. A ticket has an outline. If the owner says yes to question 1 the stub is pressable and the outline is legal. If not, the builder asks the ship controller how to hold it before building.
- `the-guest-hub-stays-cacheable.test.ts`, `the-day-leads-with-your-ticket.test.ts`, `each-guest-page-has-one-main-action.test.ts`, `ticket-shadow-has-its-own-layer.test.ts`.
- `lint:no-card`, `lint:radius`, the raw-motion lint. Tokens only.

Suggested split, one after another (they share `claim-stub-list.tsx`):
1. Logo + ticket shape + every state + the pile. Static.
2. The tear, the stamp, and the page hearing of a scan (after question 2).
3. The stub strip on Live and Me, and the opened stub (after questions 1 and 4).

## 4 · Schema

**No table and no column.** The logo is already on `vendor_profiles`.

One function's return grows. Postgres cannot change a function's return shape with `CREATE OR REPLACE`, so:
- **Preferred:** while #8874 is still held, add the four logo columns to `event_claim_stub_services` inside that PR's own migration, before it ships.
- **Otherwise:** a new function-only migration (`pnpm migration:new`) that drops and recreates it. `do-not-auto-merge`, the controller's GO, pinned to a blob.
- Not recommended: a second `vendor_profiles` read keyed by the ids the function returned. It works with no SQL but adds a round trip to every Hub load.

## 5 · Motion (house tokens only, nothing new)

| Step | What moves | Token |
|---|---|---|
| Tug | The supplier's part presses to 0.985 and back | Tap 100 in, Release 280 back, Settle |
| Tear | The guest's end turns 3° from its lower corner and drops 6 px | Move 320, Spring |
| Print | The number rises 4 px and fades in; the status word swaps | Quick 200, Settle, after 180 ms |
| Stamp (pass) | The count stamp lands from 1.5 to 1; the number swaps | Quick 200, Settle |
| Ready | Paper turns to the accent tint; the row moves to the top | Quick 200 colour; Move 320 for the row |
| Used | Words and logo dim | Quick 200, Settle |
| Pile opens | The used stubs unfold | Move 320 (Open section) |
| Reduced motion | No travel; shown torn with one 120 ms fade | the standard's reduce rule |

- Only `transform` and `opacity` move, plus one colour fade. Nothing changes size, so a cheap Android phone keeps up.
- The shape is two bordered boxes with a quarter-round "bite" at each tear corner, so a torn piece keeps its own half of the notch. No `mask` and no `clip-path`: a mask cuts the hairline and costs paint on every frame.
- The bite paints the surface behind it, so a ticket must sit on a flat surface. True on the Hub's page and in its sheet.
- Nothing loops. The tear plays once per scan.

## 6 · How the open page hears of a scan (for the controller, after question 2)

Today the stubs are server-rendered and change on the next page read. To tear while the guest is looking:
- Ask again only on the event day, only while the tab is visible, and on return to the tab. `live-wall-block.tsx` already does this (about 25 s, spread so phones drift apart, gated by `visibilitychange`).
- The cheapest door is one guest route beside `/api/guest/pass-card` that returns the same `ClaimStub[]` for the guest in the cookie. It never takes an id from the browser. `router.refresh()` also works but re-reads the whole Hub.
- The Hub must stay cacheable; the route is per guest and not cached.
- With no signal nothing breaks: the stub tears on the next read that succeeds.

## 7 · Not verified

- Real logos. The drawing uses sample marks. Wide, transparent or dark logos in a round slot are not tried; the builder checks real ones in the lab.
- The couple's own themes. Drawn in the Hub's default light and dark only. The paper, ink and accent must map to the event's five colours.
- A real cheap Android phone and a real iPhone (the Spring curve). Checked in desktop Chrome only.
- Eleven stubs do not fit one screen as slim tickets: on Live about six and a half show under "Now", the rest is one short scroll. Five fit.
- Taxonomy labels. The service names in the drawing are samples.

## 8 · Questions for the owner (what it does)

1. **Does pressing a stub open it big?** Pick: yes. A large number and logo to hold up at the booth.
2. **Should a stub tear by itself while the guest is looking at the phone?** Pick: yes, within about ten seconds of the scan, while the page is open on the event day. The other choice: it shows torn the next time the page is opened.
3. **Do used stubs tuck into a pile?** Pick: yes, only past six stubs. With six or fewer every stub stays in view.
4. **Should the saved ticket picture and the Apple Wallet pass also carry the stubs?** Pick: no. They are still copies; the Event Hub is the live one.
5. **A shop with no logo: the service's icon, or the shop's initials?** Pick: the icon, as drawn.
6. **May a supplier pick a different picture for the stub than their shop logo?** Pick: no, the shop logo only.

## 9 · Look calls for the controller

- The paper: one warm flat tint with a hairline, no shadow.
- A pass shows a small number and a count stamp, where the PR's list shows the big number. Tear-off stubs keep the big serif number.
- The shop's own page colour (`microsite_accent`) as a thin bar on the opened stub: drawn as an option on board F, not the pick.
- The pile's threshold (more than six stubs and at least two used).

## 10 · Read for this drawing

- Ticket shape in CSS: Ahmad Shadeed, "Football ticket" (https://ishadeed.com/article/football-ticket-css-svg/); Chrome for Developers, "Shaped cutouts" (https://developer.chrome.com/docs/modern-web-guidance/guides/visual-design/shaped-cutouts); a coupon write-up on why `clip-path` cannot cut half-circles (https://medium.com/attenchen-to-detail/frontend-adventures-making-a-coupon-ticket-using-css-c1c11374afc9).
- Tear order (stretch, tear down the line, then stamp; honours reduced motion): Framer "Tear Ticket" (https://www.framer.com/marketplace/components/tear-ticket/), as a behaviour reference only.
- Cheap-phone motion: web.dev "How to create high-performance CSS animations" (https://web.dev/articles/animations-guide) and "Stick to compositor-only properties" (https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count). Reduced motion: https://web.dev/articles/prefers-reduced-motion and Chrome's motion guide (https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/motion).
- Wallet passes: Apple Human Interface Guidelines, Wallet (https://developer.apple.com/design/human-interface-guidelines/wallet); "Creating an event pass using semantic tags" (https://developer.apple.com/documentation/walletpasses/creating-an-event-pass-using-semantic-tags); Ticketmaster's Apple Wallet pass guide (https://business.ticketmaster.co.uk/apple-wallet-passes-design-best-practices-and-fan-engagement-guide/).
- Many at once: NN/g "Mobile carousels" (https://www.nngroup.com/articles/mobile-carousels/); SAP Fiori "Carousel layout" (https://www.sap.com/design-system/fiori-design-ios/v25-8/components/cards-and-layouts/carousel-layout/usage): no changing status in a carousel; Mobbin "Stacked list" (https://mobbin.com/glossary/stacked-list).

## 11 · Rebuild the drawing

```bash
node build-sessions/claim-stub-tickets-2026-12-08/_src/gen.mjs apps/web/node_modules/lucide-react
```

It inlines the real Lucide shapes. Edit `_src/app.css` or `_src/gen.mjs`, then run it again.
