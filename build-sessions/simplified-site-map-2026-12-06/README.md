# Simplified site map · 6 Dec 2026 · DRAWINGS (not yet approved)

> **PARKED, NEVER MERGE.** Drawings only. No app code is touched, nothing is deleted.

> **Start here: `prototype.html`, the simplified app, working.** Owner, 6 Dec: *"I think you missed the idea. We want to simplify the
> app."* · *"Your prototype is too simple. It still needs to be functional as is"* · *"I like how supplier and event dashboard feels"* ·
> *"use fable to design the prototype"*. The plan is report § 9 (keep · remove · include · build). The old-page boards and the demo
> board below are **parked, not used**: an old page is not redrawn, it opens on top of its main page or becomes a forward.

## The prototype (`prototype.html`) · awaiting the owner's OK

One phone, built from the house pieces. **Every part is in: the host's event dashboard, My Home, the supplier console, the
visitor and guest paths, and admin.** A switch above the phone changes the person (User · Host · Supplier · Admin).

- **User** (a visitor, a guest): the front page, Features, Suppliers, Pricing, Articles, Help, with the public header and footer;
  the one sign-in door; Start an event (it lands in the host's event, no account asked); the one sample event with the Papic and 3D
  demos; the guest's Event Hub (Ana Reyes's link); the links people receive in one look; pay and one receipt look.
- **Host, the event's five tabs, as shipped and as approved:** Today (3 Dec) · Guests, Hub, Memories (1 Dec) · Suppliers (3 Dec), with
  Chat on the top bar (20 Nov). **My Home:** Home · People · Memories · Discover. **Supplier:** Today · Clients · Service cards · Shop ·
  Portfolio, with chats and the photo menu. Each is built from the shipped page and its approved drawing. Nothing is redesigned.
- **Admin** (approved 17 Nov): Focus | Full. Focus is one calm screen with the ask box and the money-and-papers counts; Full is
  Work · Money · People · Catalogue · Insights, each old set of pages folded into one page with one dropdown; Setup sits under the
  photo. Monochrome, no glow; buttons keep their colour.
- **Every page behind a screen opens on top of it** and closes back: 519 panels in all (350 half-height panels, 72 full-screen
  tools, 97 full pages; most full pages are public pages and links). Placement follows the site map (`_src/site.mjs`).
- **Six app pages stay full pages**, to agree with the build: Event Details, one of its fields, the send-invites run, Prints, an open
  chat, and the live-stream control room. They have Back.
- **It works:** forms take typing and say what is missing, switches switch, searches filter, lists add and remove with Undo, live
  counts follow, a quote can be locked in chat, a guest's reply changes the Event Hub, the demo camera uses up its 5 shared credits.
- **One sample world** runs through every screen: the host's event booked the supplier's shop and invited the guest. Its own money is
  sample data, shown with a dotted underline. **No Setnayan price is typed:** it reads "₱ —". The pricing quiz is gone.
- **Dark** puts the glow on the top block only (events glow for the host, Blue Hour for the supplier). Public pages and the Event Hub
  are light only, as shipped.
- **Screenshots:** `prototype-shots/`, at 375 px (90 files): each host, supplier and admin screen with one panel open, light and
  dark; the four My Home tabs, light and dark; each public screen and the Event Hub with one panel open, light.
- **How it is made:** `_src/proto/kit.mjs` (the working pieces and the sample world), one module per part (`host-*`, `home-*`,
  `sup-*`, `user-*`, `guest-*`, `adm-*`), `_src/proto/assemble.mjs` (the page and its small script), `_src/proto/check.cjs` (the browser
  check). The build fails on a door that leads nowhere or an id used twice. No outside request.
- **Checked in Chromium:** 21 screens; all 519 panels opened and closed back (1313 open-and-close passes, panels inside panels too);
  0 dead controls; no console error; no sideways scroll at 375.
- **Said plainly:**
  - Totals do not add up again after you type a payment or a target. Nothing is saved: a reload starts over.
  - The 3D room, the camera and the photos are grey blocks.
  - On Suppliers, "Your set", Compare and sort from the approved 3 Dec drawing are not built yet.
  - Seven retired or switched-off pages are left out of Hub › Tools, and the supplier's Manpower page; "not a place" addresses
    (cached copies, catch-alls) are not screens.
  - On supplier Clients only "Show" filters the list. Supplier Today asks to confirm a reservation fee the host's side shows as paid.
  - The plan limits on the supplier's Plan panel are copied from the shipped limits file as it stood on 6 Dec; the build reads them.
  - Each part was built by a helper session from the shipped code and the approved drawing. I checked every screen and one panel per
    screen by eye and every panel by machine; I did not compare each panel's words with the code.
- **What was placed differently, and the questions for the owner,** are under the phone on the page itself.

> Owner, 5 Dec: *"we want to simplify the whole website."* Owner to the controller: *"have fable draw the simplified site map."*
> **Owner's correction, 6 Dec, on the first version:** *"we already have a design for today. and the other menus."*
> **Owner, 5 Dec, twice more:** *"most of the initial pages are already simplified but still useful and has an easy way to navigate."* ·
> *"make sure to focus on the pages that are still old."*
> So this set draws no home and proposes no change to an approved home or menu. It **points at the approved drawings** in the specs corpus
> (`iscasasola/Setnayan-specs`, `prototypes/`) and does only the site map's own job: which address lands where, the forwards
> with their one target, and the flows. Source plan: `build-sessions/consolidation-audit-2026-12-06/report.md` § 8 (W1 to W14)
> and `SITE.draft.md`.

> **Owner, 6 Dec:** *"Let us finish visitor, guest host and supplier first."* So the old screens of those four people that had no
> approved drawing are now **drawn**, 74 of them. Admin comes after.

> **182 drawn · owner-approved: batch 2, D-M7 and the pricing quiz removal · the rest provisional.**
> **Owner, 6 Dec:** *"i only used your recommendation but i never read them."* So the 6 Dec approvals recorded in report § 8.6 are
> **not reviewed approvals**. On every board they read **"Provisional · recommendation accepted, not yet reviewed by the owner"**, and
> each answer is labelled the **checker's recommendation**. Report § 8.7 lists what the owner should read first.
>
> **The owner's own rulings of 6 Dec** (not recommendations) stay as rulings:
> - **Batch 2:** five hub and guest pages, "as drawn". Tagged "Approved 6 Dec".
> - **D-M7:** one Documents page.
> - ***"remove pricing quiz"***: `/pricing/plan` is removed and forwards 301 to `/pricing`. Its frames are off the visitor board.
> - **The Papic demo stays:** *"5 credits to test it out. register face tag, take a photo."* · *"photos will not be saved."* ·
>   *"all photos taken should be directly saved to your phone."* Setnayan keeps nothing; each photo goes straight to the phone that
>   took it, with no save button.
> - **D-P3, *"stay but update it."*** Every public demo stays. The sample event and the 3D plan demo move to the current look and product.
>
> **New board, `draw-demos.html`:** the Papic demo, the sample event and the 3D plan demo, drawn to those rulings. Every frame is tagged
> "Drawn 6 Dec · awaiting owner OK". Nothing on it is approved.
>
> In numbers: all 182 old pages have a drawing or a ruling. 104 were approved before 6 Dec and are unchanged. 6 are the owner's own
> (the 5 pages of batch 2 and the removed quiz). 72 are provisional: 21 from older drawings and 51 names from this set's drawings
> (50 screens; Appendix C names one twice). Ten frames differ from their answer; they are marked "Redraw to the answer" and are not redrawn.
> Also from the owner that day: *"Remember the background for dark mode has a theme."*

Open the five `draw-*.html` boards for the new drawings, `old-pages.html` for the full list, or `index.html` for the map.
Every board has one switch: **Target · Today · Notes**.

## The old pages, drawn: supplier, host, guest, visitor

| Board | Screens | The owner's own rulings of 6 Dec | Provisional, from an older drawing | Provisional, from this set | To redraw to the answer | Questions with a recommendation |
|---|---|---|---|---|---|---|
| `draw-supplier.html` | 7 | 0 | 1 | 6 | 0 | 9 of 9 |
| `draw-host.html` | 39 | 5 (batch 2) | 20 | 14 | 3 | 23 of 23 |
| `draw-guest.html` | 11 | 0 | 0 | 11 | 3 | 9, and 1 answered by the owner |
| `draw-visitor.html` | 17 | 1 (the quiz, removed) | 0 | 16 | 1 | 10 of 10 |
| `draw-admin.html` | 3 | 0 | 0 | 3 | 3 | 15 of 15 |
| All | 77 | 6 | 21 | 50 | 10 | 66, and 1 answered by the owner |

Every question on the boards shows the **checker's recommendation** from report § 8.6. The owner accepted these without reading
them, so none is a reviewed answer. The questions were 95: the 26 screens with older drawings lost theirs (40), D-M7 answered one, and
one line on `/our-story` was a note, not a question. That left 53 on the first four boards, and the admin board added 15: 68. The removed quiz took its 2 away and the Papic demo added 1 open question: 67.

- **`/pricing/plan` is removed** (owner, own words: *"remove pricing quiz"*). It forwards 301 to `/pricing`. Its frames are taken off
  `draw-visitor.html`, and its two questions (the three-question quiz and the old-way block) are superseded and no longer counted.
  The `/pricing` frame still draws the link "See what Setnayan does for you"; that link goes too, and the frame is already marked to redraw.
- **The Papic demo stays** (owner, own words). Its older frame on `draw-guest.html` reads 5 demo credits but still draws a "Save"
  button, so it is marked "Redraw to the answer". The owner answered the save question: *"all photos taken should be directly saved
  to your phone."* The demo is drawn again, to the rulings, on `draw-demos.html`.
- **Three recommendations say "read from the live setting (W5), not assumed"** (the guest gift page switch, the live-stream switch, the old
  six-step wizard flag). They are shown as that; nothing is decided by the drawing.

### Provisional: this set's drawings, with the checker's recommendations

| Person | The recommendation the owner accepted | Screens |
|---|---|---|
| Visitor | "Approve all 17, my answers" | 16 (the quiz is the owner's own ruling: removed) |
| Guest | "Approve all 11, my answers" | 11 |
| Host | "Approve 14, my answers" | 14 |
| Supplier | "Approve 6, my answers" | 6 |
| Admin | "Approve all 3, my answers" | 3 |

Each of these is tagged **"Provisional · recommendation accepted, not yet reviewed by the owner"** on its board, and each question
shows the checker's recommendation. The frames were not changed.

**Ten frames differ from their answer.** Each is marked "Redraw to the answer" and is **not redrawn**. None should be redrawn until
the owner has read the recommendation:

| Screen | The checker's recommendation |
|---|---|
| Sponsors `/dashboard/[eventId]/sponsors` | A filter on the one guest list (25 Nov rule), not a third Guests · Seats choice |
| Documents `/dashboard/[eventId]/documents` | Folds into Today, not Suppliers |
| Guest columns `/dashboard/[eventId]/studio/guest-columns` | Not drawn while the switch and the privacy control are off; when they come on, they belong under Hub |
| Pricing `/pricing` | Names the first level "Free Event" (the frame says "Free") |
| The venue TV screen `/live` | Stays dark (the frame is drawn light) |
| Save this invitation? `/join/[eventId]/connect/confirm` | An already-assigned event QR gets "Open my invitation" (the frame has nothing to press) |
| Editorial review `/admin/editorial-review/[editorialId]` | A failed read gets "Try again" (the "Couldn't read" frame has no button) |
| Dispute `/admin/force-majeure/[flagId]` | Says "supplier", never the stored "vendor" (a change order in the frame reads "Raised by vendor"); an unreadable flag says "Couldn't read this flag" in place (not drawn) |
| Screens map `/admin/ugat/map` | Named "Screens map" and shows every entity type in the code, grouped (the frame is titled "Entity map" and draws nine) |
| Papic live demo `/papic/demo/*` | The owner's own ruling, not a recommendation: every photo saves straight to the phone, with no Save button (the frame draws "Save"). Drawn again on `draw-demos.html` |

The controller's count was six; the three admin frames are marked too, because their answers also differ from what is drawn.
I did not check every other answer against its frame.

The site map follows the recommendations, each labelled provisional beside its row: Documents and its three sections sit under Today,
and Guest columns is held under Hub. If the owner decides otherwise, those rows move back.

### The 26 older drawings (report § 8.6): batch 2 approved, the rest provisional

Each of these names its older file on its board. This set's own frame for it stays **as reference only**, and where the two differ the
older drawing wins. **Batch 2 is the owner's own pick and is tagged "Approved 6 Dec".** Batches 1, 3 and 4 were the checker's
recommendation, accepted without reading: they are tagged provisional. The rows are in report § 8.6 on
`origin/audit/consolidation-2026-12-06`.

| Batch | Picked | Pages | Drawing (`prototypes/…`) |
|---|---|---|---|
| 1 · provisional | "Approve all 11" | Kept alive `alaala` · Story Assignments `alaala/assignments` · Photos to Drive `studio/photo-delivery` · Thank-You Video `memories/thank-you` · Playlist `studio/playlist` · Live stream `studio/live-studio-control` · its setup, venue check and cameras `studio/panood/setup`, `…/setup/venue-check`, `studio/panood/cameras` · Memory lane `live` · Shared code `studio/papic/crew` | `event_pages_memories_doors_2026-11-16/` |
| 2 · **approved, the owner's own pick** | "Approve all 5 as drawn" | Requests `guests/claims` · Invite guests `guests/invite` · Invitation `invitation` · Save the Date `studio/save-the-date` · Living hero `website/living-hero` | `event_pages_hub_doors_2026-11-17/` |
| 3 · provisional | "Approve all 4" | Supplier contracts `contracts` · Disputes `disputes` · Import guests `guests/import` · Your services `orders` | `event_pages_suppliers_doors_2026-11-16/` · `event_pages_guests_doors_2026-11-16/` · `event_dashboard_clean_2026-11-16/` ("Your services, opened") |
| 4 · provisional | "Approve all 5 fixes" | Find your date `date-selection` (§ 2) · Souvenirs `guests/souvenirs` (§ 3) · Paperwork `paperwork` (§ 5) · the seating chart and walkthrough `seating/chart`, `seating/walkthrough` (§ 8) · supplier Deep Search `/vendor-dashboard/deep-search` (B5) | `final-check-area-2_2026-11-25/` · `final-check-area-5_2026-11-25/` |

Host addresses above sit under `/dashboard/[eventId]/`.

- **One thing for the controller, from § 8.6:** the approved Invitation page keeps its own "Your monogram" editor and the words
  "Your invitation site". Both clash with `docs/brand.md`. It is flagged on the board and must be reconciled before the build.

### Admin: the last three, drawn (`draw-admin.html`), provisional

Owner, 6 Dec, through the controller: draw the 3 admin screens; the other 65 old admin screens were already covered by approved drawings.
The same day the owner accepted the recommendation *"Approve all 3, my answers"* without reading, so the three are provisional. Each of
the 15 questions shows the checker's recommendation.

| Screen | Drawn as | Questions |
|---|---|---|
| `/admin/editorial-review/[editorialId]` | A record with folds, opened from its Work queue row. Each flag is a fold | 4 |
| `/admin/force-majeure/[flagId]` | A record with folds, opened from its Work queue row | 6 |
| `/admin/ugat/map` | A full-screen tool under Catalogue, from the existing "Screens map" door row | 5 |

- **Each is drawn from the shipped page:** the same fields, the same actions and the same words. The files read are named under each drawing.
- **Each shows full, empty and "Couldn't read",** at 390 and at 1280, light and dark: 12 frames a screen.
- **The frame is the approved admin one** (five tabs 13 Nov, Focus | Full in the top bar 14 Nov, the 17 Nov regroup) in the house admin look:
  monochrome, and no glow in dark. All 18 dark frames were measured: none paints a glow.
- **Where the drawing changes a control's form, the board asked, and the checker recommended yes each time:** the six dispute outcomes become one
  dropdown; "Take ownership" becomes the head's main button; the flags and the sections become folds; the map's search becomes an icon
  and its own colours go.
- **Found while reading the pages; the checker's recommendation for the build:** a change order's amount goes through `lib/php.ts`; the page says "supplier";
  an unreadable flag says "Couldn't read this flag" in place; the dispute record is titled "Dispute"; the map is named "Screens map" and
  shows every entity type, grouped.
- Not drawn: the entity map's Joints and Fields views, its search results, its audit-finding card and the rows of a table.

### The public demos, drawn (`draw-demos.html`), awaiting the owner's OK

Owner, 6 Dec, own words: the Papic demo stays with 5 demo credits, Setnayan keeps nothing, and *"all photos taken should be directly
saved to your phone"*; on the other public demos, *"stay but update it."* The three demos are drawn to those rulings. **Every frame is
tagged "Drawn 6 Dec · awaiting owner OK". None is approved.**

| Part | Screens | What is drawn |
|---|---|---|
| The Papic demo | `/papic/try` · `/papic/demo/[token]` | The page with its two QR codes, the style row and the demo credits left; the phone leg on the real camera: the real face step → the camera ready → the real Tag scanner → a shot saved to the phone → the iPhone share-sheet moment → the camera's own "credits ran out" state → a save that failed |
| The sample event | `/sample` · `/sample/hub/[guestKey]` · the couple's event | The landing in the public shell; the guest personas' Event Hub (Home, Details, Me); the couple's five-tab event on Today, and its Suppliers tab on My list |
| The 3D plan demo | `/pa3d/try` · `/3d_plan/demo/[token]` | The page before the tap, the room open with a guest's code, "View only", a failed load; the phone leg straight in, at the seat, walking around, the ended card, a failed read |

- 7 screens and 53 frames, at 390 and on a desktop, light and dark. Public pages are light only in the app today; their dark frames
  show the events family, with the glow on the top block only. All 24 dark frames were measured: each has exactly one glow block.
- Each screen lists "Changes from today's code" for the builder, and its yes/no questions.
- **Answered by the owner, 6 Dec, in their own words: *"1. shared 2. remove pop-up 3. yes 4. yes"*** (report § 8.6). They are marked
  "Owner, 6 Dec" on the board:
  1. The 5 Papic demo credits are one count shared by both phones.
  2. The Papic pop-up is removed and the codes stay on the page. Its four frames are off the board, the home-page-button question is
     dropped, and the expired card points to "the Papic page".
  3. The sample couple's event gets sample suppliers, a budget and payments as fixtures: never a table, never real money. "To pay"
     and a Suppliers tab frame now show them. **The amounts are drawn as read slots ("₱ sample amount"), not typed:** the builder
     writes the fixture amounts. The supplier names on the frame are placeholders.
  4. The 3D demo copies the host's real 3D room (Guests › Seats › 3D room, "Guide me · Walk in · View only"), as drawn.
- **Owner, 6 Dec, on the phone leg: *"use actual face tagging and camera page"*** (after the 22 Nov ruling "one camera interface").
  The demo's own consent, register and shoot screens retire. The phone leg is redrawn from the one approved camera
  (`prototypes/papic_camera_complete_2026-10-24_fable.html`), the shipped face step and the shipped tag scanner, opened in a demo
  mode the way a seat opens it. Demo mode changes only: the count reads the 5 shared demo credits; each shot saves to the phone and is
  never uploaded; the guest-only parts that need an event are hidden.
  - **The one choice put to the owner, as a yes/no:** a friend is tagged by face on its own (the two phones match the faces from the
    real face step), and the real Tag button also works by reading the friend's code on the big screen. No means face only, with Tag hidden.
  - **Three places could not be copied word for word, and are flagged as questions:** the scanner's line names a guest's invite QR
    (drawn: the friend's code on the big screen); the ran-out words name hosts who can add more (drawn: "This demo's credits have
    run out."); the face step's saved line speaks of an event (not drawn).
- **30 yes/no questions stay open** and 5 read "Owner, 6 Dec" (the four above, and the expired-card wording that answer 2 settles).
  The frames stay "awaiting owner OK".
- **Found while reading the code, said plainly:**
  - The save helper opens the share sheet on Android too; the ruling wants a download there. On an iPhone the tap can expire before the photo file exists.
  - The sample has no supplier persona and no address for the couple; the couple's event is drawn under the sample's catch-all address.
- Drawn by helper sessions (three, then one for the phone-leg redraw). I looked over every frame on a contact sheet; I did not check each word against the code.

### Documents, with three sections (D-M7 yes, 6 Dec)

Contracts, paperwork and orders stop being pages of their own. Each is a **section of Documents** (`/dashboard/[eventId]/documents`), and
its old address forwards to that section, 301, one hop. On `draw-host.html` they are shown together under "Today › Documents";
on `host.html` and `old-pages.html` the three rows sit under Documents, marked Merge. D-M7 itself is the owner's own pick and stays approved. The
drawings of the three sections and of the Documents page are provisional. By the checker's recommendation Documents folds into Today,
not Suppliers: its frame still shows it over Suppliers and is marked "Redraw to the answer".
`SITE.draft.md` still lists the three as KEEP, so the per-area counts are unchanged.

### Dark mode, checked against the house dark standard

Every dark frame on the four boards was measured in Chromium: the page colour, and where the glow is painted.

- **Host** (38 dark frames): the page is flat, and only the top block carries the events family's terracotta glow.
- **Supplier** (7 dark frames): Luminous Blue Hour. A navy page, the blue and amber glow on the top block only, cards a step lighter.
- **Guest** screens wear the couple's theme and never the app glow. **Visitor** pages and link doors are light only (K2.4).
- **Two frames were flat everywhere and are fixed:** `/open-shop/invite` (its top block now carries the supplier glow) and
  `/host/accept/[token]` (a link door, so it is now drawn light only, like the other doors).
- No frame glowed across the whole page, and none showed the old supplier navy.

### How the drawings were made

- **Each screen is drawn from the shipped page.** The files that were read are named under each drawing, with what the drawing keeps and
  what it removes. It sits on the approved home it folds into and on its house layout. No approved home, tab or menu changes.
- **No price and no count is typed.** A dashed slot marks a value read at runtime.
- **Signed-in screens show light and dark; public pages and link doors are light only; guest screens show two couple themes.**
- **Drawn by seven helper sessions, one batch each.** I looked over a contact sheet of every batch and opened one screen in full; I did
  not check every frame against its page. Each drawing lists its sources so a reviewer can.
- **Things the helpers could not draw truthfully are said on the board**, as a question or under "Keeps". The main ones:
  - Host: `studio/guest-columns` is switched off today and is a review queue, not list columns. `/dashboard/creator` is "Your Chapters",
    not a profile form. Three Live Watch pages belong to the switched-off path. The Live Watch add-on page is drawn as one lock card.
    "Pick your date" counts its steps two ways in the code.
  - Guest: `/live` is dark in the app and drawn light. The Papic join link's app-store notice and the crew landing's coordinator-only
    parts are listed, not drawn.
  - Supplier: the new-card screen is drawn as the one-form maker; behind a flag the app can still show the older six-step wizard.
  - Visitor: the three quiz questions on `/pricing/plan` are a proposal (E1 asks for at most three). `/v/[slug]/booth` 404s while its
    flag is off and only its Back is drawn. `/our-story` is drawn as `/about`, which it forwards to.
- On `old-pages.html` the five batch 2 pages read "Approved 6 Dec 2026"; the other 6 Dec rows read "Provisional", with the older file
  or a link to this set's board; the quiz reads "Removed · forwards to /pricing". Its tallies count 182 names: 104 approved before
  6 Dec, 6 the owner's own rulings, 72 provisional.
  Still to do: the owner's own review (report § 8.7 says what to read first), then the 9 redraws.


## What each board shows

| Board | Shows | Illustrates |
|---|---|---|
| `draw-supplier.html` · `draw-host.html` · `draw-guest.html` · `draw-visitor.html` · `draw-admin.html` | **The new drawings.** Every old screen of that person that had no approved drawing, drawn from the shipped page on its approved home, with what it keeps, what it removes, its sources and its questions. | § 8.4 step 0 · W1 (D-W1) · W7 (D-W7) |
| `draw-demos.html` | **The public demos, drawn to the owner's rulings of 6 Dec:** the Papic demo, the sample event and the 3D plan demo, at 390 and desktop, light and dark. Awaiting the owner's OK. | D-P3 · W2 |
| `old-pages.html` | **The full list.** Every screen that still wears the old design (report Appendix C, 182 screens), by person, then by the approved home it folds into. Each row: the address, what it is, the tab it folds into and how it opens, the house template and layout it moves onto, and whether an approved drawing already shows it. A filter shows one person. | § 8.0 · § 8.4 step 0 · W1 (D-W1) · W7 (D-W7) |
| `index.html` | Six people, each with the approved drawing of their home, the drawing's path and approval date, and how many addresses map onto it. Then the § 8.3 before and after. | § 8.1 · § 8.3 · W1 (D-W1) · W3 (D-W3) |
| `visitor.html` | The approved front page (20 Nov), small and tagged Done; then the public pages still old; then the forwards. All 89 public rows. | § 8.1 Visitor · W3 · W8 (D-W8) · D-F1, D-F2, D-F3, D-M1, D-M2 |
| `guest.html` | The approved guest Event Hub (1 Dec) and its way out and "Leave this event" (3 Dec). All 44 guest rows, with the 17 token links grouped. | § 8.1 Guest · W1 · W2 (D-W2) · W12 (D-W12) · D-F6 |
| `host.html` | The approved event tabs (Today 3 Dec · Guests, Hub, Memories 1 Dec · Suppliers 3 Dec) and My Home, People and Discover (2 Dec). All 140 host rows. | § 8.1 Host · W1 · W7 (D-W7) · W3 · D-F4, D-F5, D-F7, D-M3, D-M4 |
| `supplier.html` | The approved five tabs (1 Dec). All 105 supplier rows. | § 8.1 Supplier · W1 · W3 |
| `coordinator.html` | The approved coordinator seat inside the hosts' event (21 Nov). Cross-references only; no rows of its own. | § 8.1 Coordinator / photographer |
| `admin.html` | The approved Focus and Full (13, 14, 17 Nov). All 128 admin rows. | § 8.1 Admin · W3 (D-R2) · W6 (D-W6, D-PD1) · D-N1, D-M5, D-M10, D-M11 |
| `flows.html` | Six flows across people, each shown with its approved frames, then what its W line would add: token link, start an event, chat, sign in, pay and receipt, email link. | W2 · W9 · W10 · W11 · W12 · W13 |

On each person's board the approved home is shown small with a "Done · approved" tag, and the biggest section is that person's old pages; then the forward-only addresses with their one target; then, folded away, the kept addresses that are not on the old list.

W4, W5, W6 (outside admin) and W14 change no address, so they have no board.

## Still old, no approved drawing

**Every screen now has a drawing or a ruling, but 72 of them are provisional**, not reviewed approvals (see the top of this file). The generated
list below is empty because it lists only screens with no drawing to build from.
Ordered by how often a person meets the page, most often first. The order is a rule (`_src/old.mjs`), not a measured number:
a tab's own screen or view, then a record or tool opened from a tab's list, then set-up done now and then, then rare pages. Within a group the owner's order: supplier, host, guest, visitor, admin.
The full list, with the screens that are already drawn, is `old-pages.html`.

<!-- still-old:start -->

<!-- still-old:end -->

## The approved drawings shown

Each frame's caption prints the drawing's path and the date the owner approved it (each date checked against `DECISION_LOG.md`).

| Home | Drawing (`prototypes/…`) | Approved |
|---|---|---|
| Host · Today | `today_planners_2026-12-03/index.html` (v7) | 3 Dec, "Approve, build it" |
| Host · Guests, Hub, Hub › Tools, Memories | `event_dashboard_simpler_2026-12-01/index.html` | 1 Dec, "Approve it" |
| Host · Suppliers, the quote in chat | `suppliers_simplest_2026-12-02/index.html` | 3 Dec, "Approve it" |
| My Home · People · Discover | `my_home_simpler_2026-12-02/` · `people_list_needs_you_2026-12-02/` · `discover_everything_else_2026-12-02/` | 2 Dec |
| Supplier, five tabs | `supplier_five_tabs_2026-12-01/` | 1 Dec, "yes to all" |
| Guest Event Hub | `walkthrough5_two_drawings_2026-12-01.html` · `event_hub_exit_and_leave_2026-12-03_fable.html` | 1 Dec · 3 Dec |
| Coordinator seat | `locked_parts_handling_2026-11-21/locked_parts_handling_fable.html` | 21 Nov |
| Admin Focus and Full | `admin_reorg_2026-11-16/admin_reorg_2026-11-16_fable.html` (on the five tabs of 13 Nov and Focus \| Full of 14 Nov) | 17 Nov, "Yes, all 5" |
| Front page | `front_page_home_2026-11-20_usp/` | 20 Nov, "Approve v6" |
| Sign in, Create account | `login_simple_dark_2026-11-24/login_simple_dark_2026-11-24_fable.html` | 24 Nov |
| Onboarding steps, the name card | `onboarding_every_step_2026-11-10/index.html` | 10 Nov |
| Chat | `unichat_live_v3_2026-11-20.html` | 20 Nov |
| Pay | `pay_maya_2026-11-21/pay_maya_fable.html` (v3) | 21 Nov |

**No approved drawing found** (grey placeholders on the boards, nothing invented): a card for a link that has ended; one receipt slip;
W9's shorter start; W11's one email-first door; group chat in the Unichat thread; seat, venue and E-Gifts as sheets over the Event Hub;
the "Their event" door (its 21 Nov drawing awaits a verdict); a photographer's seat.

**Still drawn here, each marked "Proposal · not approved":** only the ended and the used token card (flows board). Nothing drawn here changes an approved home or menu.

## How the boards are made

- **Every address is the audit's.** `_src/site.mjs` reads `SITE.draft.md` and places each row under one home. The build fails if a row is
  left out, if the placement names a URL the draft does not have, or if a board names an address found in neither the draft nor report § 8.
  All 506 rows are placed; the per-area counts match report § 0 (public 89 · guest 44 · host 140 · supplier 105 · admin 128).
- **The old-pages list** joins four things per screen: Appendix C and the draft (what it is), this set's placement (the tab and how it opens),
  `_src/house-layout-map.json` copied from PR #8811 (template and layout), and `_src/approved-coverage.json` (the corpus search of 6 Dec:
  for each screen, the approved drawing that shows it, its frame and its `DECISION_LOG` line, or none). "Drawn" was judged strictly by
  helper sessions; check the named frame before a build starts.
- **Every home frame is a capture of the approved drawing**, not a redraw. `_src/approved/*.jpg` are the drawing's own shots where it
  ships them, otherwise its frame rendered in Chromium at 2x. `_src/approved.mjs` holds each capture's drawing, frame and approval date.
- **Rows follow the approved designs.** Host: Budget and Schedule under Today; services, Prints and Studio under Hub › Tools; chat on the
  top bar; Papic under Memories; My Home as a home of its own. Supplier: no Menu; Settings on the photo and under Shop. Where a drawing
  does not show a page, the page sits under the tab the shipped menu lights for it. Whether a kept page opens as a sheet or a full tool
  is this set's proposal for W1, to confirm per row.
- **The reason beside each row is the audit's own text.** It may quote a retired word that the audit is flagging.
- **Self-contained.** No JavaScript and no outside request; fonts and captures are inlined. The board look reuses the house template
  set's stylesheet (PR #8811).
- **To rebuild:** `npm pack lucide-static`, unpack it, then
  `LUCIDE_ICONS=<that folder>/package/icons node build-sessions/simplified-site-map-2026-12-06/_src/build.mjs`.

## Checked

In Chromium (Playwright), all fifteen boards, all three views, at 320 · 375 · 768 · 1280, light and dark: no sideways page scroll, nothing
wider than the screen outside a frame strip, no console error, no outside request. Not checked: a real phone, Safari, Firefox.

## Found while doing this, said plainly

- **The approved Today drawing's light phone frames collapse** when the file is opened in a browser (the phone lays out as a row).
  The dark frame and the pinned-row frame are shown. The corpus file was not edited.
- **One approved frame is left out on purpose:** My Home's account sheet (frame 5), because its shot shows a real email address.
  It is described in words on the host board.
- **§ 8.1 differs from two approved designs.** It says "Host: 5 tabs + Account" and "Supplier: 5 tabs + Menu"; the approved drawings have
  My Home as its own home and no Menu. The boards follow the drawings. (The audit's § 8.0 and § 8.1 were corrected to say the same.)
- **`/our-story`:** the owner said on 6 Dec *"Keep about remove our story"* (row parked on PR #8811). The draft still says KEEP, so the
  visitor board lists it as kept with the ruling beside it.
- **The sidebar rule** (2 Dec) is the owner's; its drawing `prototypes/sidebar_rule_2026-12-02/` has no approval row yet, so no rail
  frame is shown beyond the approved desktop frames.
- A guest "pass" sheet (§ 8.1) has no URL in the draft. `/admin/secrets`: the audit could not read its body. The 131 dev labs are not drawn.

## Already ruled (taken out of the questions)

| Was | Ruling |
|---|---|
| Q-H1 where chat lives | 3 Dec: chat stays on the top bar |
| Q-H2 account and My Home | 2 Dec: My Home is a home of its own; Billing and Appearance sit behind its photo |
| Q-H3 where services open | 1 Dec: Hub › Tools |
| Q-H4 E-Gifts manager | 1 Dec drawing: a tile of Hub › Tools |
| Q-S1 supplier Menu | 1 Dec: no Menu; the photo holds Settings, My Home and Sign out |
| Q-S2 Your details | 1 Dec: rows of Shop › Settings (Your page, Papers, Getting paid) |
| Q-C2 coordinator seat | 21 Nov: everything except media files and payments; Edit · View only · Closed |
| Q-A1 admin phone bar | 14 Nov: Focus has no bottom bar; Full has the five tabs; the switch is in the top bar |
| Q-A2 badge progress | 17 Nov: not a queue; an Ask answered in place on Focus |
| Q-V1, Q-V3 the public top bar | 20 Nov: the approved front page v6 stays: ☰ menu · wordmark · one quiet "Sign in" |
| Q-G1 pay and receipts | 21 Nov: every purchase lands on the one payment page; receipts open at their own address |
| Q-G3 E-Gifts address | 30 Sep: renamed to "gifts" with a permanent forward, in the one rename build before the Apple check |
| Q-F3 wedding wizard | 25 Oct · 10 Nov: each type keeps its own steps |
| Q-F4 password | 24 Nov: Google · Apple · "Use email" with a password |
| Q-F6 quote amount | 21 Nov: quotes are built from service cards |
| The pricing quiz `/pricing/plan` | 6 Dec, owner's own words, "remove pricing quiz": removed; forwards 301 to `/pricing` |
| The Papic demo | 6 Dec, owner's own words: it stays, with 5 demo credits. Setnayan keeps nothing; each photo goes straight to the phone that took it, with no save button |
| Q-V2 the public demos (D-P3) | 6 Dec, owner's own words, "stay but update it.": every public demo stays; the sample event and the 3D plan demo move to the current look and product |
| Q-H5 one Documents page (D-M7) | 6 Dec: yes. Contracts, paperwork and orders are sections of Documents; each old address forwards there |

## Provisional: recommendations accepted on 6 Dec, not yet reviewed by the owner

These are **not rulings**. The owner accepted the checker's recommendation without reading (report § 8.6). Report § 8.7 lists the ones
to read first.

| Topic | The checker's recommendation |
|---|---|
| Where Documents opens | Under Today, not Suppliers |
| Sponsors | A filter on the one guest list, not a third Guests · Seats choice |
| Guest columns | Not drawn or built while its switch and the privacy control are off; under Hub when they come on |
| Manpower | A view under Suppliers; the host types what they pay their own crew, read by the one budget reader |
| The 66 answered questions on the five draw boards | Each recommendation is printed under its question |
| Admin dispute record | Titled "Dispute"; says "supplier"; an unreadable flag is said in place |
| The admin map | Named "Screens map"; shows every entity type, grouped |

## Questions still open (yes or no)

- **Q-V4.** `/papic` and `/pa3d` stay as pages under Features. Yes?
- **Q-G2.** The venue screens (`/live`, `/live/screen`, `/wall/[eventId]`) stay outside the one link. Yes?
- **Q-G4.** W1 would open seat, venue and E-Gifts as sheets over the Event Hub. Nothing approved does that today. Draw it? Yes or no.
- **Q-S3.** The emcee and band libraries sit behind Shop › Settings › More tools. Yes?
- **Q-S4.** D-M8 would make Shop, Your page and Your details one editor; the 1 Dec drawing keeps all three. Leave them as drawn? Yes or no.
- **Q-C1.** The only way into the hosts' event is the coordinator's own shop (Clients). Yes?
- **Q-C3.** A photographer needs nothing beyond Supplier Papic, editorial media, and the crew and camera links. Yes?
- **Q-A3.** D-R2: admin forwards stay 307 while every other forward is 301. Yes?
- **Q-F1 (W2).** Draw one card for every token link that has ended: who to ask and, where the guest is known, "Open my invitation"? Yes or no.
- **Q-F2 (W2).** `/host/accept/[token]` and `/i/[slug]` wear the same card. Yes?
- **Q-F5 (W12).** One receipt slip has no approved drawing. Draw it? Yes or no.

## Status

**182 drawn · owner-approved: batch 2, D-M7 and the pricing quiz removal · the rest provisional.** The home designs shown here were
approved before this set, and so were 104 of the old pages. Batch 2, D-M7, the pricing quiz removal and the Papic demo ruling are the
owner's own words of 6 Dec. The other 72 old-page drawings are provisional: recommendation accepted, not yet reviewed by the owner.
Still open: the owner's own review (report § 8.7), the owner's OK on the public demos drawn on `draw-demos.html`, ten frames to
redraw to their answer once reviewed, and the owner's yes on the address map, the forwards and each D-W line.
