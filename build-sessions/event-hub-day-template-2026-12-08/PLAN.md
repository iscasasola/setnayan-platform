# Event Hub: the day template (drawing, 8 Dec 2026)

**Drawing:** [`day_template_2026-12-08_fable.html`](day_template_2026-12-08_fable.html) (open it in a browser; it has no scripts).
**Screenshots:** [`shots/`](shots/) — one picture per board, `first-screen-live` (what shows before any scroll), and
`page-1-live` … `page-5-me` (each page, full; the dashed line is where the first screen ends).
**Status: APPROVED by the owner, 8 Dec 2026 — "Approve, build it"** (at commit `060e48a23c`), with yes to every question at
the end. This is a drawing; no app code is in this PR and **this PR is never merged**. The build goes in its own PRs.
The corpus copy is `prototypes/event_hub_day_template_2026-12-08/` with its DECISION_LOG row.

The owner, 8 Dec: *"the event hub will look different on the event day. because this is no longer a back story or
history, this is the event itself."* and *"each guest, event, user, supplier, follow the same template. so we only
need the templates and the rest should follow."*

So this is ONE template for the day (stage `event`, "The Day"), drawn in three states:

- **Full**: everything is set.
- **Bare**: a piece that is off or not set is simply not there. Never "not yet", never "TBA".
- **Failed**: a read that fails says so, in its own place. It never looks empty.

All paths below are under `apps/web/`. Symbols are greppable; no line numbers.

---

## 1 · Rule 0: exists · missing · delta

| | |
|---|---|
| **Exists** | The day's five pages and their bar (`resolveSiteNav` in `app/[slug]/_lib/site-nav.ts`): **Live · Details · Camera · Memories · Me**. The filing of parts to pages (`MAKER_STAGE_PAGES.event`, `hubTabFor`). The ticket strip on Live (`ArrivalActionRow`, `ticketStripLine`). The Details page (`DayDetailsHeading`, `GuestWelcome`). Almost every piece the owner listed (table in §3). |
| **Missing** | A guest reader for the menu. A way for a guest to message the coordinator. A door to Everyone. The full dress code on the day. The claim stubs (approved drawing, PR #8885; build is on the held #8874). |
| **Delta** | Live is re-ordered so that "what is on now" leads, by the clock. Three pieces gain a place on the day (dress code, menu, coordinator). Six small things are removed (§6). No page, tab or route goes away. |

**Approved drawings this extends** (it does not redraw them):

- `prototypes/the_day_guest_phone_2026-10-01_fable.html` (corpus; DECISION_LOG 2026-10-01, "THE DAY GUEST PAGES — APPROVED"): the five pages, the Camera, directions to one venue.
- `qr_ticket_and_event_day_2026-12-07_fable.html` (owner "OK all", 7 Dec; built in PR #8877): the ticket strip on Live, the Details page.
- `build-sessions/claim-stub-tickets-2026-12-08/` on branch `claude/stub-tickets-drawing-134661` (PR #8885, owner "Yes, all six"): the stub tickets. Copied here unchanged (`_src/stubs.approved.css`).
- Desktop Hub system (DECISION_LOG 2026-10-15): 68 px top bar with the pages in the centre, two columns, sheets as a side panel.

**The brief's tab names are out of date.** It names Live · Welcome · Camera · Gallery · Me (1 Oct). What ships is
Live · **Details** · Camera · **Memories** · Me (`DAY_DETAILS_TAB_LABEL`, owner 7 Dec; Memories, owner 20 Nov). The
drawing uses the shipped names. This is already ruled, so it is not an owner question.

---

## 2 · The answer: which page holds what

> **Live** is what is on right now. **Details** is what does not change. **Camera** takes. **Memories** shows. **Me** is yours.

### The first screen (owner, 8 Dec)

*"we want to prioritize important details on top before the rest of the details. so they need to be strategically
placed."*

On Live, the first screen (375 × 667, before any scroll) holds four things and nothing else:

1. **The announcement**, only when one is sent.
2. **The ticket**, read like a pass: the event on top, **your table as the one big value**, your name under it, Show
   my QR, and the stub strip under the tear line. With no table, the name is the big value.
3. **My seat · Directions · E-Gifts**: one row, 56 px tall, an icon and a word each.
4. **Now · Next** in one block: what is on, where, and what follows with its time.

Below the line, in the order a guest needs them during the event: Watch live (only while streaming) · Your stubs · the
course being served · Ask the band for a song · Memory lane · the program · Message the coordinator.

**The same rule on the other pages:**

| Page | Its first screen holds | Then |
|---|---|---|
| **Details** | When and where (both venues, each row opens directions) · What to wear: your own look, the avatar beside it | the full dress code · the menu · the entourage · what to bring · E-Gifts · Walk the room in 3D · Everyone |
| **Me** | your name, role and table · your QR ticket | the stub strip · Save my ticket · Apple Wallet · your table's plan · your stubs · who comes with you · your schedule · the rest |
| **Camera** | the camera itself | — |
| **Memories** | Memories of you | your shots · everyone's photos |

**The look:** one column. No boxes except the ticket and the stubs, which are objects. A section is a small label and
space. Short words.

**Read in a dark room:**

- Every word on Live's first screen is 15 px or more. Only the bar's labels are smaller (the shipped bar).
- Facts are in the theme's main ink: 14.3 : 1 on the default ground, 17.2 : 1 on a dark ground. The quieter ink
  (5.5 : 1) is used only for the event line and "Up next". Show my QR is 4.8 : 1 at 16 px bold.
- **The Event Hub has no dark mode of its own.** It wears the couple's theme, and the text flips by itself on a dark
  ground (`lib/hub-legibility.ts`, `AA_BODY`; the couple's shade is `HUB_MAIN_SHADES`). The dark frames in the drawing
  are a couple who chose a dark ground. No new theme is drawn.
- On the smallest phone (320 × 568) with an announcement showing, "Up next" sits just under the bar. With no
  announcement it fits.

### Why this order

- **One big value, a few small ones, the rest on the back.** Apple's Wallet pass layout gives a pass one primary field
  for the thing you act on and a handful of secondary fields, with short values read at a glance. The ticket follows it:
  the table is the primary field. <https://developer.apple.com/design/human-interface-guidelines/wallet>
- **What is on the first screen is read as what matters.** Progressive disclosure: show the few primary things first
  and keep the rest one step away. <https://www.nngroup.com/articles/progressive-disclosure/>
- **On the day, people check "what is on, what is next" again and again**, walking, in low light, on a weak signal. So
  big type, the next thing within two taps, and a saved copy. <https://swoogo.events/blog/attendee-mobile-experience/>
- **A few useful things, not everything.** <https://uxmag.com/articles/event-apps-think-tapas-not-smorgasbord>
- Guest apps for weddings commonly land on three actions: find my seat, directions, gifts. That is the owner's row.

(The research is the controller's, 8 Dec; this drawing applies it.)

**Always there, at every moment (owner, 8 Dec):** *"E Gifts and Where am i seated and get directions are something they
need to interact with immediately. so this is something we want them easy to find."* So Live keeps one row of three
equal buttons directly under the ticket: **My seat · Directions · E-Gifts**. It does not move and it does not drop.

| Moment of the day | What decides it (shipped) | The guest sees on Live, under the ticket and the row | What has dropped |
|---|---|---|---|
| **Before it starts** | the clock is on The Day and the first moment has not begun (`directionsLead`) | "Starts in…" with the first moment → the map of the first venue → What to wear → the program | the countdown, the reply form |
| **Happening now** | a moment of the program is on (`pickTriggerNowNext`) | Happening now · Up next → Watch live → Your stubs → doors (the course being served, song) → Memory lane → the program | What to wear, the map picture |
| **Between moments** | one moment ended, the next has not begun | "Up next · in 18 min", with where it is → stubs that are ready → Memory lane | the course being served, once its moment ends |
| **After the last moment** | the last moment ended; the clock still holds The Day until 06:00 next morning (`THE_DAY_PARTS`) | "Thank you for coming" → See today's photos → Memories of you. Stubs read "All used". Directions points at the reception venue | Happening now, Watch live, the program, the song door, the coordinator |

Never dropped: the ticket, and the row My seat · Directions · E-Gifts.

The announcement stays pinned to the top of every page, as shipped (`DayOfAnnouncement` in `app/[slug]/layout.tsx`).

---

## 3 · Every item → page · shipped piece · new or as-is · each state

`As-is` = shipped, only its place or order is confirmed. `New` = needs a build.

### Live

| Item | Shipped piece | New or as-is | Full | Bare | Failed |
|---|---|---|---|---|---|
| Event cover | `PahinaMasthead`, `HubCoverHold` (first open takes the whole screen) | as-is; the eyebrow reads "Today" on the day (today: "You are invited") | cover photo, names, date | no photo: names and date on the page colour (shipped) | the cover is the event row: if that fails the whole page is the route's error page |
| Ticket strip · Show my QR | `ArrivalActionRow`, `ticketStripLine`, `DAY_OF_PASS_LABEL` | as-is data, on a ticket with the stub strip (PR #8885); **delta**: the table is the one big value and the name sits under it (today the name is big) | the event · "Table 7" big · "Ana Reyes · 1 + 1" · Show my QR · stub strip | no table: the name is the big value. No stubs: no strip. No ticket: no strip at all | the name big, and "Couldn't read your table" (shipped words) in the danger ink |
| **My seat · Directions · E-Gifts** (one row) | My seat → `app/[slug]/find-seat` (the table is read as on `YourSeatBlock`). Directions → `DirectionsMenu` for the venue from `dayVenuesNow`. E-Gifts → `app/[slug]/pabuya` (`doorways.pabuya`) | **New row** (owner, 8 Dec); the three ends are shipped | three equal buttons, an icon and a word each: My seat · Directions · E-Gifts (the table itself is the big value on the ticket above) | a button whose data is not set is absent (no table, no venue, E-Gifts off) and the rest share the row; none of the three: no row | the seat button reads "Seat didn't load · Tap to retry"; the other two still work |
| What's happening now | `ScheduleWidget` + `pickTriggerNowNext` ("Happening now", "Up next") | **delta**: the two tags become the lead block under the ticket. Same reader | moment, place, since when, Up next | no program: no block | "Couldn't load the program. Your ticket still works at the door." + Try again |
| Announcements | `DayOfAnnouncement`, `latestAnnouncementFor`, `latestNoticeForGuest` | as-is (pinned, every page) | "From the coordinator: …" | none sent: no line | shipped: it retries quietly and keeps the last one. The no-signal line covers the rest |
| Live Watch | `WatchLiveBlock` | as-is; sits under Happening now for a ticket holder, leads for a viewer with no ticket | the player, LIVE mark, red dot on the Live tab | no stream: no block, no dot | "The stream didn't load. The event is still on." + Try again |
| Location | `DayDirections`, `dayVenuesNow`, `DirectionsMenu` | **delta**: on Live the way in is the Directions button in the row, at every moment. The "Getting there" block keeps only the place, the address and the map picture, and only before the start. Details keeps the full section | the Directions button; before the start, the map | no venue: no button, no map | (address is part of the page's own read) |
| Your stubs | `YourNumberCard` today; the ticket book is PR #8885 on the held #8874 | as approved (not redrawn) | the ticket book, Ready on top | no stubs: no section | "Couldn't read your stubs. Your QR still works at every booth." |
| Schedule (whole day) | `ScheduleWidget` ("The program") | as-is, lower on the page; **delta**: it lists what is left (the current moment and after) | the current moment marked, then the rest | no program: no section | with Happening now (one read) |
| Song requests | `SongRequestCard`, `songRequestCardShows` ("Ask the band for a song") | **delta**: a one-line door that opens the shipped card in the sheet | the door | off: no door | shipped `SONG_REQUEST_COPY` |
| Live Wall | `LiveWallBlock` ("Memory lane") | as-is; one row of the newest three (Memories holds the rest) | the newest photos, the count | no photos: no section | "We can't reach Memory lane right now." (shipped) |
| The menu: the course being served | — | **New** (door only; see Details) | "Dinner is served · Lechon, kare-kare and 3 more" → the sheet | no menu, or no course on now: no door | the door is absent; the failure shows on Details |
| E-Gifts (digital money dance) | `WelcomeGifts`, `WelcomeGiftsContent`, `doorways.pabuya` | as-is content; **delta**: on Live it is the E-Gifts button in the row (no separate door row). Details keeps the full section | the button | off: no button | the shipped door card stands in |
| Message the coordinator | — | **New** (see §5) | the door | no coordinator: reads "Message the hosts" (decided 8 Dec) | in the sheet: "Not sent · tap to try again" |
| Works with no signal | `HubSavedMark`, `GuestPreload` | as-is | "Saved for offline · updated 6:40 PM" | — | "No signal · showing what was saved at 6:40 PM"; photos say "Photos need a signal." Shipped: "Couldn't save for offline · try Update now" |

### Details

| Item | Shipped piece | New or as-is | Full | Bare | Failed |
|---|---|---|---|---|---|
| Dress code: your own look | `welcomePartsOnTheDay` → `DressCodeWidget part="you"` | as-is (it already shows on Details on the day) | "Formal", your line, the colours | not set, or hidden for The Day: no section | "Couldn't load the dress code." + Try again |
| Dress code: the full guide | `DressCodeWidget` (the `dress_code` scene); `STAGE_SCENES.event` leaves it out today | **New on the day**: add `dress_code` to `STAGE_SCENES.event`, drawn under your own look | Ladies · Gentlemen · Please avoid | no guide: only your own look | with the section above |
| Avatar | `AvatarMakerPage` (`app/[slug]/avatar`), `guestAvatarsEnabled` | as-is; **new door** beside What to wear ("Make your avatar"). It does not replace the dress code | the avatar wearing the palette | flag off, or no room: no avatar tile | the door still opens; the maker has its own error |
| What to bring | `GuestWelcome` part `reminders` | as-is | the list | none: no section | — |
| Entourage | `EntourageMarch` ("The entourage") | as-is | the roles, "You" on your line | none: no section | "Couldn't load the entourage." + Try again |
| When and where | `DayDirections`, `VenueWidget` | as-is; both venues listed once | both venues, Get directions | one venue: one row | (page's own read) |
| The menu, whole | data: `events.print_details.menu` (`MenuMoment`), read by `parseMenu` / `menuHasDishes` in `lib/print-pieces.ts`; written by `PrintMenuEditor` | **New reader** on the guest page. No new data | every course with its dishes | no dishes written: no section | "Couldn't load the menu." + Try again |
| E-Gifts | `WelcomeGifts` | as-is | — | off: absent | shipped |
| Walk the room in 3D | `GuestDoorwayStrip`, `app/[slug]/venue` | as-is | the door | no room: no door | — |
| Everyone (guests only) | `app/[slug]/everyone/page.tsx` ("Everyone who will be there") | page as-is; **new door** (nothing links to it today) | the door | not a guest: no door | the page's own |

### Camera

| Item | Shipped piece | New or as-is | Full | Bare | Failed |
|---|---|---|---|---|---|
| Camera (Papic) | the bar's Camera door to `/papic/…` (`cameraExitHref`), `PapicGuestCapture` | as approved 1 Oct | viewfinder, cue, shots left | camera off: **no Camera page** (today: a locked slot; decided 8 Dec: hidden) | "The camera didn't start. Your 3 photos are saved and will send." + Try again |
| Photo moments | `PhotoMomentsWidget` (a scene on Live today) | **Moves** to the camera as one card (approved 1 Oct, not built) | "Photo moment · A toast with someone new · 2 of 6 done" | none set: no card | no card |

### Memories

| Item | Shipped piece | New or as-is | Full | Bare | Failed |
|---|---|---|---|---|---|
| Memories of you | `PhotosOfYouGallery` | as-is | the plate, Blur me, Save all | face tagging off, or none yet: no plate | "We couldn't load your photos just now. Nothing is lost." (shipped) |
| Your shots | `YourShotsGallery` | as-is | your photos, the count | none yet: "Photos you take with the Camera land here." (shipped) | "We couldn't load your shots just now." (shipped) |
| Everyone's photos | the "Everyone's photos" door (`pool_gallery_open`) | as-is | the door with the count | gallery closed: no door | the door stays |
| The page itself | `papicOpensMemories`, `memoriesHasPhotos` | as-is | — | no camera and no photos: no Memories page | — |

### Me

| Item | Shipped piece | New or as-is | Full | Bare | Failed |
|---|---|---|---|---|---|
| Greeting | `MeGreeting` | as-is | name, role | no role: name only | — |
| QR ticket | `GuestTicket`, "Save my ticket", "Add to Apple Wallet" | as-is, stub strip under it (PR #8885) | the ticket picture | — | the copy saved on the phone, with its time |
| Where am I seated | `YourSeatBlock`, `HubSeatPicture`, `SeatDoorLine`; `app/[slug]/find-seat` | as-is, on Me (shipped filing); **moves** under the ticket. Live's My seat button is the fast way in, not a second home | "Your table", Table 7, the plan, See the venue map, Make your avatar | no table: no section | "Couldn't load your seat." + Reload (shipped) |
| Your stubs | as on Live | as approved | the book | none: absent | as on Live |
| The plus-one's own door | `YourGuests`, `SendTheirInvite`, `app/[slug]/welcome` | as-is | the name, "Send their invite" | no plus-one: no section | — |
| Your schedule | `YourScheduleCard` | as-is | your own moments | none: no section | "We couldn't load your schedule right now." (shipped) |
| Face tagging | `FaceTaggingRow` | as-is | On / Off | Papic off: no row | — |
| Who made the day? | `who-made-the-day.tsx` | as-is | the door | no suppliers: no row | — |
| Message the coordinator | — | **New** (same sheet as on Live) | the door | as on Live | as on Live |
| Sign out | "Sign out of this invitation" | as-is | — | — | — |

**Not on the day** (owner, 8 Dec): Wi-Fi, parking. Also dropped by this drawing: the countdown, the reply form
(`MeReply` is already Invitation-only), the Save the Date film, Our love story (decided 8 Dec).

---

## 4 · Where two rulings met

- **"The stream leads Live" (1 Oct) and "the day leads with your ticket" (7 Dec).** A guest who holds a ticket sees the
  ticket, then what is on, then the stream. A viewer with no ticket sees the stream first. Decided 8 Dec: yes.
- **"Empty means absent" (8 Dec) and the locked Camera slot** (`lockedReason: 'The host has not opened the camera'`).
  Drawn absent. Decided 8 Dec: hidden, not locked.
- **"No link that takes anyone outside the app" (10 Sep) and Directions.** `DirectionsMenu` opens the phone's map
  app, and Live Watch can open Facebook or YouTube. Both ship today and are left as they are. The coordinator contact is
  drawn in-app, with no `tel:` link.

## 5 · The three adds

1. **Dress code.** Your own look already shows on Details on the day. What is missing is the full guide
   (`STAGE_SCENES.event` has no `dress_code`). Add it under your own look. Before the first moment, Live shows one door
   to it. Me keeps no copy on the day (`GuestMeParts` stays Invitation-only), so there is one home.
2. **The menu.** One new read of `events.print_details` on the guest page, through `parseMenu`. Details shows all of
   it. Live shows a door only while a course is being served: match the menu moment's `title` to the program block that
   is on (`foodMoments` already seeds the menu's moments from the program's food blocks). No new data, no new writer.
3. **Coordinator contact: a message, in the app. DECIDED by the owner, 8 Dec 2026:** an in-app message, reusing Ask
   the hosts. No call button. Guests have no way to message anyone today. "Ask the hosts"
   (`AskTheHosts`, RPC `ask_hosts_for_more_access`) is the helpers' ask in the dashboard, not a guest piece.
   - **To the coordinator:** new. A small table and one action (a writer), and a reader on the coordinator's day desk
     and the hosts' notifications. This is a migration: both ends in the same PR, a `UGAT_TYPES` node, and
     `do-not-auto-merge`.
   - **Back to the guest:** already shipped. A coordinator can send a notice to one guest (`latestNoticeForGuest`,
     `lib/coordinator-broadcasts-server.ts`). The reply shows in the pinned line and in the sheet.
   - **Who is the coordinator:** `event_members.member_type = 'coordinator'` (`HOST_MEMBER_TYPES`), or the booked
     supplier whose services match `COORDINATOR_TRADE_SERVICES`.
   - **What "reusing Ask the hosts" means for the build:** copy its pattern, not its table. `ask_hosts_for_more_access`
     takes a helper's ask and lands an in-app notice on every host; the guest's message does the same toward the
     coordinator (and the hosts when there is no coordinator).
   - **Not chosen:** an in-app call (`joinCall` in `lib/call-webrtc.ts`). Nothing in the drawing calls.

## 6 · What this drawing removes

- The "Live now" box and its paragraph (`DayOfBanner kind="live"`). "Saved for offline · updated …" says it in one line.
- The second camera on Live (the `PapicGuestCapture` card). The Camera page is its one home.
- "You are invited" over the names on the day. It reads "Today".
- The locked Camera slot. A camera that is off is not there.
- Our love story on Details (`OurStory`; also a row in the 7 Dec drawing).
- The "Get directions" button inside Live's Getting there block, and a separate E-Gifts door on Live. Both are now
  buttons in the row under the ticket. Details and Me keep their full sections.
- The big name on Live's ticket. The table is the big value; the name is the line under it. And the small event line
  above the ticket: the ticket's own top line carries it.
- The line "Everything from your invitation, in one page." under the Details heading (`DAY_DETAILS_WORDS`).
- Moments that have ended, from the program on Live. More than one row of Memory lane on Live.
- The `photo_moments` and `your_photos` scenes on Live. Photo moments moves to the Camera; photos of you is the
  Memories page.
- From the 1 Oct drawing: the names Welcome and Gallery, and "the stream leads" for a ticket holder.

Nothing else. Every route, anchor (`#site-pass`, `#site-gallery`) and action stays.

## 7 · For the builder (Opus), in order

| Step | Files | Note |
|---|---|---|
| 1. Live's first screen and order by moment | `app/[slug]/_components/site-body.tsx`, `arrival-action.tsx`, `schedule-widget.tsx`, `lib/day-of-lead.ts` | The ticket with the table as the big value, the row, then Happening now · Up next above the stream. Add the between and after-the-last cases beside `directionsLead`. Guard test for the order at each moment. |
| 2. The row and the doors on Live | `site-body.tsx`, `arrival-action.tsx`, `day-directions.tsx`, `song-request-card.tsx` | My seat · Directions · E-Gifts as one row under the ticket strip, from the page's one batched read. Song as a door row into the Hub's one `Sheet`. Routes from `lib/routes.ts`. |
| 3. Full dress code on the day | `lib/stage-scenes.ts` (`STAGE_SCENES.event`), `guest-welcome.tsx` | One home on Details; the Avatar door beside it. |
| 4. The menu | `app/[slug]/page.tsx` (the one batched read), a new `day-menu.tsx`, `lib/print-pieces.ts` | Reader only. Add the part to `MAKER_STAGE_PAGES` (event › home) so a couple can hide it. |
| 5. Everyone door | `guest-doorway-strip.tsx`, `lib/routes.ts` | A door for guests only. |
| 6. Remove | `day-of-banner.tsx` use on the day, the Live camera card, the locked slot in `site-nav.ts` | Both decided 8 Dec: go. |
| 7. Message the coordinator | new migration, `app/[slug]/actions.ts`, a new sheet, the coordinator's desk | Last. Decided 8 Dec: a message; no call. |
| Stubs | PR #8885 on the held #8874 | Not part of this build. |

One batched read per page stays the rule. The stubs and Happening now ask again while the page is in view.

## 8 · Not verified

- The 7 Dec drawing file is in no corpus branch. PR #8877 and its `beside-drawing-C*.jpg` shots were used.
- Whether `DayDirections` and the `venue_map` scene both draw on Details today. The drawing shows the venues once.
- Whether a failed read of the entourage or the program shows a failure today. The drawing says how it must look.
- The page a viewer with no ticket gets on the day (`PublicEventDayBar`) was not walked in a browser.
- The "Now" frame on board 2 is drawn from the code's order, not from a screenshot of the live app.
- The first screen was measured in the drawing at 375 × 667 and 320 × 568 with the shipped bar's height taken as
  65 px. A phone browser's own bars take more; a build must check it on a real small phone.
- Low light was checked by contrast numbers, not on a dimmed phone in a dark room.
- The schedule kind that says "this block is a food moment" was read from `foodMoments` only by name.

## 9 · Rebuild the drawing

```bash
node build-sessions/event-hub-day-template-2026-12-08/_src/gen.mjs <path to node_modules/lucide-react>
```

The pictures in `shots/` (needs a Chromium binary in `EXE`):

```bash
node build-sessions/event-hub-day-template-2026-12-08/_src/shoot.mjs <path to node_modules/playwright>
```

`_src/stubs.approved.css` is the approved stub drawing's stylesheet, unchanged. `_src/day.css` is this drawing's own.
Icons are the app's Lucide shapes. Photos, names, shops and dishes are samples.

---

## The owner's answers (8 Dec 2026)

Owner: **"Approve, build it."** Nothing is left open.

| Question | Answer |
|---|---|
| Coordinator contact: message or call? | **An in-app message**, reusing Ask the hosts. No call button. |
| An event with no coordinator: does the same row message the hosts? | **Yes.** |
| Does Our love story leave the day's pages? | **Yes.** |
| When the host has not opened the camera, is the Camera page hidden? | **Hidden**, not locked. |
| A guest with a ticket sees the ticket first; a viewer with none sees the stream first? | **Yes.** |
| My seat · Directions · E-Gifts | One row under the ticket, at every moment: *"something they need to interact with immediately."* |
| The order of each page | The important details on top: *"prioritize important details on top before the rest of the details."* |

Also ruled with the approval: the faults found by the Event Hub walk (PR #8891) are fixed in the same build.

**Look calls, for the controller (not the owner):** the first screen as drawn (table as the big value, 15 px floor,
Now · Next compact); "Saved for offline" at the foot of Live and Me instead of the top; the program listing only what
is left; the order of sections on Details; the seat under the ticket on Me;
the row of three as quiet (neutral) buttons, so Show my QR stays the one main button; song as a one-line door; the pinned announcement in ink on every page; the map shown only before the start.
