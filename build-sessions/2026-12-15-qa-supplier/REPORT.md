# QA walk · the supplier side (15 Dec 2026)

Owner: *"finish all the codes… do a walkthrough… make sure each part that we built for the past 4 weeks are now
error-free."* Area: `app/vendor-dashboard/**`, `app/open-shop/**`, `app/for-suppliers/**`, the public shop page,
`app/pay/[reference]` (read only) and the supplier labs. First in line: what a supplier at the 18 Dec wedding uses —
the Hub on the day, the scanner, the Papic camera, the crew, chat.

**How it was run.** 213 merges touched the area since 17 Nov. (1) Every test in the area: 324 files, 1,622 tests in
the plain files plus the 29 bracket-path files run one by one — all green on `main`. (2) The shipped components,
bundled with esbuild (the app's `Providers`; `next/*`, node built-ins and `'use server'` actions stubbed; Tailwind
built from `app/globals.css`; the real Hanken Grotesk files) through the dev labs' own fixtures, opened in Chromium by
Playwright at **390 × 844 touch** and **1280 × 800 mouse**: 126 lab states (the Hub console, hub tools, scanner and its
camera, Papic desk, crew, crew phone, Today, Clients, Dates, Money, chat, quote, Shop, badges, QRs, open-shop, the shop
page, the tool pages), each checked for a crash, a console error and sideways overflow. (3) Flows driven by hand in the
same bundle: the Papic camera on a fake camera (consent → shutter × 4 → the limit), the scanner (Start scanning → Your
numbers → Done → Find by name), the crew list. (4) The live site, read only (GET only): `/for-suppliers`,
`/for-coordinators`, `/open-shop`, the one public shop page — 200, no broken image, no overflow, no console error.

## Found and fixed

| # | Fault | Fix |
|---|-------|-----|
| 1 | **The crew list never took a second answer.** `CrewPanel` kept `useState(passes)` and never read `passes` again, though every save ends in "re-read the crew list". A phone that scanned the crew QR while the page was open never appeared (its owner looking at "waiting for Allow") until the supplier left the page and came back. | The list takes each fresh server answer (not over a save still on its way), and while the QR is live it asks again every 15 s while looked at — the waiting phone's own beat. |
| 2 | **"It spends your Papic credits for this event."** on the Papic capture tool in the Hub and in its how-to — untrue since 23 Nov (a supplier's capture spends nothing; the plan sets the limit). | "It spends no Papic credits — your plan sets how many." |
| 3 | **The camera's limit line ran off a phone.** "7 of 10 photos at this event · Go Plus for unlimited" sat in a pill that could not shrink: at 390 px it ended 17 px past the right edge, cut mid-word, and squeezed the plan pill to 20 px ("Free" gone). Free and Verified shops only. | The pill takes the room left and breaks onto a second line. `papic-limit-pill-390-before.png` → `…-after.png` (measured at 360 · 375 · 390 · 430). |
| 4 | **Post an update did not come back with the signal.** Its first read failing (the Hub opened from its saved copy, no signal) was drawn as "switched off": no button, and none after the signal returned, until the page was opened again. | A read that never arrived is asked again — three times by itself (4 s, 8 s, 12 s), and whenever the phone comes back online. A button already on screen is not taken away by a later failed read. Walked on a stand-in read that fails first: the button comes 4 s later; with no signal it stays quiet after three tries and comes with `online`. |

Guard: `app/vendor-dashboard/on-the-day/the-day-of-hub-holds-on-the-day.test.ts` (5 tests; all fail on `main`).

## Seen, not changed

- A server action that rejects (the request never arrives) inside a transition is not caught in several Hub parts
  (e.g. the team-access switches); the page's error boundary takes it. The scanner, the camera and Find by name do
  catch it.
- The Papic shutter has no pointer capture: with a mouse, releasing outside the button leaves a clip recording until
  its 10 s cap. Touch is not affected.
- Production's `sitemap-vendors.xml` lists one shop, and it is a test shop (paused). Data, not code.

## Not verified here

No sign-in and no database: nothing that needs a real booking was run live (the scan claim itself, an upload reaching
storage, the booking-fee gate, a real crew phone joining). A real iPhone and the store app's WKWebView were not run;
Chromium's touch emulation was. `/pay/[reference]` was read and its tests run; no payment was made.
