## 2026-12-08 · feat(event hub): the day template — Live leads with what a guest needs now

Owner-approved drawing (PR #8894, `build-sessions/event-hub-day-template-2026-12-08/`, "all yes" 8 Dec 2026), plus the walk faults of PR #8891.

**Live, first screen** (`site-body.tsx`): the announcement · the ticket, with the **table as the big value**, Show my QR and the stub strip (today `YourNumberCard`; the stub ticket book stays on #8874) · **My seat · Directions · E-Gifts** in one row (`day-quick-row.tsx`; a tile whose data is not set is absent, a failed seat read says "Seat didn't load · tap to retry") · **Now · Next** (`day-now-next.tsx`).
- Below it, Live's order follows the moment (`liveOrder`, `lib/day-moment.ts`): before · during · between · after. A viewer with no ticket sees the stream first.
- The program's now/next is ONE reader now (`dayNowNext`, moved out of `ScheduleWidget`); Live's program lists only what is left.
- Song is a one-line door into the Hub's one `Sheet`; while a course is on, a "Now serving" door opens it (`day-doors.tsx`).
- Before the start, a "What to wear" door opens the full dress code on Details.

**Details on the day**: the full dress code (every role) under the guest's own look, with a "Make your avatar" door; **the menu** from the couple's print menu (`events.print_details.menu`, `loadGuestMenu`, no new data; hideable on The Day in "What guests see" as part `menu`); a door to **Everyone who will be there** (guests only). With nothing filed on Details it says so (F3).

**Removed**: the "Live now" box, the second camera on Live, the guest's locked Camera slot (a camera that is off is not there), "You are invited" on the day (reads "Today"), Our love story on the day, the Details sub-line, Live's own Get directions button (the row has it), the Photo moments and Your photos scenes on Live.

**Walk faults fixed**: F1 no "Watch the event live" without a stream (lands on the player) · F2 after the day, Film/Suppliers/Memories and "See the photos" only where the recap draws them for this reader · F3 empty Details · F4 the cover's "details ↓" opens Details · F6 a guest who said No is not promised a QR or an update · F8 no "check back soon" / "updates by itself" weeks after the day. F9 checked and not a fault: the three controls it flagged carry their text ("Scan QR", "Lost QR? Login", "Home"); the walk read them while hidden. F5 and F7 are not in this PR.

**The Maker follows the page**: Our love story is one rule (`SCENES_OFF_THE_DAY`, `lib/what-guests-see.ts`) read by the page, the Maker's list (no "Our story" tile on The Day) and "What guests see" (a dash on The Day: "On the day, guests see what is happening now."). The tabbed day draws no "Today's programme" press for a guest with no pass (it led to an anchor the day's tabs do not have). The page record `every-stage-is-todays-page.golden.json` moved on The Day's 6 cases (this build) and Post Event's 6 (F8's words).

🔒 `app/[slug]/_components/the-day-template-holds.test.ts`.

SPEC IMPACT: None. Builds the approved drawing as specified; no new data or rule (the menu part is a new "What guests see" row, same mechanism).
