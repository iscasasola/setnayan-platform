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
- **Tests:**
  - New `app/sw-the-ticket-is-kept-for-its-guest.test.ts`: 15 tests, one per rule, run on the real worker.
  - The worker was mutated 8 times on scratch copies: no client check, a key without the viewer, no erase on refusal, no sealed-page gate, a stranger's answer refreshing the copy, no erase with the event, no size cap, `/venue?t=` not reduced. Each mutation turned a test red.
  - New `tests/e2e/the-day-works-with-no-signal.spec.ts`: the real `sw.js` in Chromium, on a stand-in origin. It does a warm load, cuts the network, then checks that the saved Me shows the guest's own ticket picture, the code saves, and the Gallery shell and the tokened 3D walk open. It also checks the two leak rules in the browser. With main's `sw.js` it fails.
  - Updated `lib/offline-copies.test.ts` and `app/sw-offline-copies.test.ts` to the new lists and cap.

SPEC IMPACT: The R18 offline row changes. The Gallery's shell (no photos), the 3D walk and the guest's own ticket picture are now in the guest's saved copy. Photo files stay out, and "Photos need a signal." is the no-signal Gallery line. A DECISION_LOG row should note this. This session could not write it: it has no push access to the specs corpus. It is handed to the controller.
