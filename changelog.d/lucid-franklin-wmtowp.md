## 2026-12-08 · fix(offline): the day's ticket and Memories work with no signal

The walk of the Event Hub (PR #8891, row 21 of "The Day") found three gaps in the guest's saved copy for a no-signal venue. This closes them inside the shipped saved copy (`public/sw.js` "THE SAVED COPY FOR A NO-SIGNAL VENUE", rules in `lib/offline-copies.ts`). The saving window (from 3 days before, to the day after) and the cache are unchanged. No migration and no page layout change.

- **The ticket is kept for its own guest.** `/api/guest/pass-card` and `/api/guest/qr` used to be skipped (every `/api/` address was). Now:
  - **Only the guest's own addresses are kept.** These are the exact addresses the guest's own sealed hub page draws (`guestPassAddressesIn`). The worker never keeps `?guest=`, the host's zip, or any other `/api/` address.
  - **The cookies must be the guest's.** A ticket is fetched only in a save where that sealed page was fetched, and passed its seal, a moment before.
  - **The key names the guest.** Each ticket is kept under `/__setnayan-sw/offline/pass/<viewer>/…`.
  - **With no signal, it opens only to that guest's page.** That is a page the worker opened the guest's saved copy into, or one that told it who it is (`OFFLINE_VIEWER` / `OFFLINE_SAVE`). Any other page gets the failure and draws its own fallback (the code in the page).
  - **With signal, the network answers first.** The answer to the guest's own page refreshes the kept picture. A stranger's answer never replaces it.
  - **These erase it:**
    - the route refusing the guest's own page (401, 403 or 404: signed out, removed, "can't come");
    - a broken seal (a rotated QR);
    - sign-out;
    - another person's page on the phone;
    - the end of the window.
  - **A size cap.** A picture over 4 MB (`OFFLINE_PASS_MAX_BYTES`) is not kept, and the save says it failed.
- **The Gallery's shell and the 3D walk are kept.**
  - `GUEST_HUB_TABS_KEPT` gains `gallery`, and `GUEST_HUB_ROOMS_KEPT` gains `venue`. `OFFLINE_MAX_PAGES` goes from 11 to 13.
  - Photo files are never put in the saved copy. With no signal, or on the saved copy, the Gallery's hub mark adds "Photos need a signal." (`PHOTOS_NEED_A_SIGNAL`).
  - `/venue` is kept in its bare form, so no sign-in token is kept in a saved address. With no signal, `/venue?t=…` opens that copy (`offlineReducedKey`).
  - `/venue` now draws `RoomSavedMark`, like every kept room.
  - `lib/needs-internet.ts` no longer greys the doors to the Gallery and `/venue` with no signal, because both are kept now. The avatar maker stays greyed.
- **The seat picture.** The 2D seat map is drawn into the `/find-seat` and `/seat` pages, so it was already kept with them. The 3D seat view is an on-demand read (`/api/venue-scene`) and is not kept. Offline, it shows the page's own "couldn't load" state.
- **The words did not change.** "Saved for offline · updated <time>", "No signal · showing the copy from <time>" and "Couldn't save for offline · try Update now" are the shipped ones. "Photos need a signal." is new: it was named in the brief but was not in the code.
- **Walk fault B3: the guest's saved copy never saved (found live on production, 9 Dec).** Every guest page said "Couldn't save for offline", and the worker answered `unsealed`.
  - **The cause.** A guest who holds only a pass is answered from the cached Event Hub (`app/[slug]/cached/[key]`), which Next renders statically. There, `useSearchParams()` hands its part of the page to the browser, up to the nearest `<Suspense>`. The guest bar (`SiteMenuBar`) and the tab frame (`HubShell`) read it with no boundary of their own. So the whole page body was drawn only in the browser: the HTML held the loading skeleton, and no seal. Production's `/ana-ben-2` HTML showed it.
  - **The fix.** Both now read the address inside their own `<Suspense>`. The hub's body, and its seal, are in the HTML again, and guests no longer wait for the browser to draw the whole page. On the cached hub the bar alone is drawn when the page hydrates. On the live render it is in the HTML as before.
  - **The seal is also drawn by the server.** `CopySeal` (`app/_components/offline-ready/copy-seal.tsx`) is a plain server element on every hub page and room a guest keeps.
- **Fixes after main moved (9 Dec):**
  - The no-signal e2e spec runs the full Chromium (`channel: 'chromium'`). The default headless shell ignores the flag that lets the stand-in origin register a service worker.
  - A4-70: the way back from an upload on the Gallery (`?tab=gallery&added=2`) now opens the saved Gallery, because the Gallery is a kept page.
- **Tests:**
  - New `app/[slug]/the-hub-body-never-bails-out.test.ts`. It renders the real bar, tab frame, hub mark and seal through React's server renderer, inside Next's own static-render store, so Next's real `useSearchParams` bails out as it does on the cached hub. A probe proves the bailout is reproduced. The test then checks that the body, the bar and the seal are in the HTML, read with the worker's own `copyViewerIn`. A guard walks every file the hub's routes import and fails any address read that has no Suspense of its own. With the old bar and frame, both checks fail.
  - `app/[slug]/_lib/each-tab-is-its-own-page.test.ts` follows the bar's and frame's new shape.
  - The page goldens (`lib/site-body-fixture.golden.html`, `lib/site-body-fixture-stranger.golden.html`, `lib/every-stage-is-todays-page.golden.json`) were re-recorded with `UPDATE_GOLDEN=1`. The bar's markup is byte for byte the same. React now streams it as its own boundary, so it moved to the end of the page with React's reveal script.
  - New `app/sw-the-ticket-is-kept-for-its-guest.test.ts`: 15 tests, one per rule, run on the real worker.
  - The worker was mutated 8 times on scratch copies: no client check, a key without the viewer, no erase on refusal, no sealed-page gate, a stranger's answer refreshing the copy, no erase with the event, no size cap, `/venue?t=` not reduced. Each mutation turned a test red.
  - New `tests/e2e/the-day-works-with-no-signal.spec.ts`: the real `sw.js` in Chromium, on a stand-in origin. It does a warm load, cuts the network, then checks that the saved Me shows the guest's own ticket picture, the code saves, and the Gallery shell and the tokened 3D walk open. It also checks the two leak rules in the browser. With main's `sw.js` it fails.
  - Updated `lib/offline-copies.test.ts` and `app/sw-offline-copies.test.ts` to the new lists and cap.

SPEC IMPACT: The R18 offline row changes. The Gallery's shell (no photos), the 3D walk and the guest's own ticket picture are now in the guest's saved copy. Photo files stay out, and "Photos need a signal." is the no-signal Gallery line. A DECISION_LOG row should note this. This session could not write it: it has no push access to the specs corpus. It is handed to the controller.
