## 2026-12-08 · feat(event hub): the day template — Live leads with what a guest needs now

Owner-approved drawing (PR #8894, `build-sessions/event-hub-day-template-2026-12-08/`, "all yes" 8 Dec 2026), plus the walk faults of PR #8891.

**Live, first screen** (`site-body.tsx`): the announcement · the ticket, with the **table as the big value**, Show my QR and the stub strip (today `YourNumberCard`; the stub ticket book stays on #8874) · **My seat · Directions · E-Gifts** in one row (`day-quick-row.tsx`; a tile whose data is not set is absent, a failed seat read says "Seat didn't load · tap to retry") · **Now · Next** (`day-now-next.tsx`).
- Below it, Live's order follows the moment (`liveOrder`, `lib/day-moment.ts`): before · during · between · after. A viewer with no ticket sees the stream first.
- The program's now/next is ONE reader now (`dayNowNext`, moved out of `ScheduleWidget`); Live's program lists only what is left.
- Song is a one-line door into the Hub's one `Sheet`; while a course is on, a "Now serving" door opens it (`day-doors.tsx`).
- Before the start, a "What to wear" door opens the full dress code on Details.

**Details on the day**: the full dress code (every role) under the guest's own look, with a "Make your avatar" door; **the menu** from the couple's print menu (`events.print_details.menu`, `loadGuestMenu`, no new data; hideable on The Day in "What guests see" as part `menu`); a door to **Everyone who will be there** (guests only). With nothing filed on Details it says so (F3).

**Removed**: the "Live now" box, the second camera on Live, the guest's locked Camera slot (a camera that is off is not there), "You are invited" on the day (reads "Today"), Our love story on the day, the Details sub-line, Live's own Get directions button (the row has it), the Photo moments and Your photos scenes on Live.

**Walk faults fixed**: F1 no "Watch the event live" without a stream (lands on the player) · F2 after the day, Film/Suppliers/Memories and "See the photos" only where the recap draws them for this reader · F3 empty Details · F4 the cover's "details ↓" opens Details · F6 a guest who said No is not promised a QR or an update · F8 no "check back soon" / "updates by itself" weeks after the day. F5 the reply form names a linked seat by its profile name (the Event Hub's rule, `linkedNamesOnce` + `wearProfileNames`), never the couple's typing. F9 checked and not a fault: the three controls it flagged carry their text ("Scan QR", "Lost QR? Login", "Home"); the walk read them while hidden. F7 is not in this PR (the speed job owns it).

**The Maker follows the page**: Our love story is one rule (`SCENES_OFF_THE_DAY`, `lib/what-guests-see.ts`) read by the page, the Maker's list (no "Our story" tile on The Day) and "What guests see" (a dash on The Day: "On the day, guests see what is happening now."). The tabbed day draws no "Today's programme" press for a guest with no pass (it led to an anchor the day's tabs do not have). The page record `every-stage-is-todays-page.golden.json` moved on The Day's 6 cases (this build) and Post Event's 6 (F8's words).

**Review 1 (HOLD) fixed**:
- "Watch live" is drawn on the player's own condition, a stream AND live media this viewer may see (`pickHomeSpotlight` call in `lib/site-body-plan.ts`). It lands on the player in both trees: the no-ticket tree's player carries `#site-watch-live` too.
- Live's first screen holds only what the drawing holds:
  - no cover above the ticket (`guestCoverDrawn` is false on the day template);
  - no second "Happening now · Watch live" card under Now · Next.
  - The guard reads the rendered page, from Live's top to Now · Next, against an allow-list.
- A guest with no ticket gets the stream ABOVE the first screen; it is drawn once (`streamLeads`, `liveWatchSection`).
- After the last moment there is no stream (`liveOrder` after → Memory lane only).
- Honest failures:
  - A failed stream read says "Couldn't load the stream · Reload" where the player stands, never "no broadcast" (`watchLiveUnreadable`; `readEventWatchUrls` takes an `onUnreadable`).
  - A failed program read no longer throws the whole Event Hub. Where Now · Next stands it says "Couldn't load the program · Reload" (`scheduleUnreadable`).
  - A failed E-Gifts read draws "E-Gifts didn't load · tap to retry" in the row (`fetchEgiftMethodsRead`, `egiftsUnreadable`).
  - The live wall's `liveWallUnreadable` now reaches the page: the loader read it and page.tsx dropped it.
- The failed-read tiles are 15 px (`text-sn-lg`).
- The hub's camera is a gate only: `GuestPapicCamera = { open: true }`. The loader no longer reads the quota, terms, style, share choice, mark or dress for a camera the hub does not draw (the Camera page reads its own). That is five fewer reads per guest render.

🔒 `app/[slug]/_components/the-day-template-holds.test.ts`.

**Review 2 (HOLD) fixed**:
- An anonymous visitor on the day now sees "Couldn't load the stream" when the stream read fails, where the player would stand: plain, and in the couple's Theatre or Wall-first arrangement. A guest whose couple arranged the stream with the wall sees it too.
- "Couldn't load the program" now also shows on the Invitation's Details › Schedule and on the anonymous day page. It is one shared line (`program-unreadable-line.tsx`), never "nothing planned".
- The Reload beside those lines (and the seat's line) is 15 px, like the tiles.
- The ticket follows the page's day, not the calendar. The arrival action takes the page's own answer (`onTheDay`), so a test event's forced `?phase=event` draws the ticket. Day two of a multi-day event shows the ticket, not "See the photos".
- The wait reads in days past 24 hours ("63 days 2 h", never "1552 h").
- The first-screen guard now walks every rendered element from Live's top to the end of the first screen against the drawing's list. A new card fails by being there, whatever its attributes. It also renders a ticket holder, whose first screen must be ticket · row · Now · Next. The stream and program failure lines are rendered for every reader instead of read off the source. The fixture renderer mounts an inert app router so a Reload can render.

SPEC IMPACT: None. Builds the approved drawing as specified; no new data or rule (the menu part is a new "What guests see" row, same mechanism).
