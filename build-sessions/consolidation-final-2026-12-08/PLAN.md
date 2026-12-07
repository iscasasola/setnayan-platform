# Consolidation: the final plan (8 Dec 2026)

> **PLAN ONLY.** No app code changed, nothing deleted, nothing merged.
> It turns the 6 Dec draft (PR #8809, `report.md` + `SITE.draft.md`) into one plan the owner can approve.
> Every verdict was re-checked against `origin/main` @ `bd9af9dd89` (8 Dec). Specs corpus @ `214b625d`.
> Sources: the 8 audits (#8798–#8804, #8806), `MASTER-PLAN-2026-12-06.md` Phases 2–8, `DESIGN-PLAN-DRAFT-2026-12-06.md` § A–G,
> DECISION_LOG rows of 6 Dec (E1–E10, `/our-story`, the fix rulings).
> Already answered and **not asked again:** E1–E10 · offline stays at 5 places · this repo is the design master ·
> the pricing quiz is removed · every public demo stays · `/our-story` is removed · one Documents page.

---

## 0 · The owner's answers (8 Dec 2026): every question is answered

The owner answered in this session, on the question cards. **Every answer is the recommendation in § 2.** Nothing was changed from it.

**How they were asked, said plainly.** Questions 1–33 were asked in six groups, each card listing every item and its recommendation, with the choices "Yes, as recommended" · "Ask me one by one" · "No, hold all". The owner chose "as recommended" for all six and never asked for one by one. Question 34 and the eight unread answers were each asked on their own.

| Group | Questions | The owner's pick |
|---|---|---|
| Host | 1–6 | "Yes, as recommended" |
| Supplier | 7–11 | "Yes, as recommended" |
| Public website | 12–15 | "Yes, as recommended" |
| Admin | 16–25 | "Yes, as recommended" |
| Guest and pop-ups | 26–28 | "Yes, all three" |
| Doubles across the site | 29–33 | "Yes, all five" |
| Resume Fable's drawings | 34 | "Yes, resume" |

**What that means, line by line**

- **Yes:** 2, 3, 4, 5, 8, 9, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34.
- **Yes, but only after the owner walks the preview:** 1 (#8833) and 7 (#8843). The walk has not happened. Neither goes live before it.
- **Not yet:** 6 (the 4 old Live Watch setup pages wait for the roam switch to be read in production) and 24 (Payments "Approve N selected" stays until a builder proves it is the same action as Work's).
- **No:** 11 (`/vendor-dashboard/*` is not renamed now).

**Conditions that came with a yes and still hold**

- 4 and 9: the page that goes forwards only after the page that stays has every field (4) or shows the same albums (9).
- 8, 29, 30, 32: a Fable drawing and the owner's OK come before any build.
- 13: the control-room demo moves before `/panood` forwards.
- 14 and 15: no forward before the sample event is updated and switched on. 15 is last.
- 19: Fabric types and Makers join the main admin menu before the Studio rail goes.
- 20: an action loses its "Are you sure?" only after a builder proves it can be undone. **Payout hold and release are checked first**; if a released payout cannot be pulled back, it keeps its confirm.
- 29: waits for the guided first login (#8863) to land.
- 31: a switch that is off is brought to the owner. It is never switched on or deleted silently.

**The eight answers accepted unread on 6 Dec: each now read and answered on its own**

| # | Question | The owner's pick |
|---|---|---|
| 1 | Sponsors are a filter on the one guest list | "Yes, a filter" |
| 2 | Documents opens from Today or from Suppliers | "Today" |
| 3 | The host may type what they pay their own crew, counted by the one budget reader | "Yes" |
| 4 | The locked Live stream card is built as drawn on 16 Nov | "Yes, as drawn" |
| 5 | Drop the headline "Everywhere else, they watch. Here, they book." | "Yes, drop it" |
| 6 | "Try it again" on an expired Papic demo | "Yes" |
| 7 | Admin: the record is titled "Dispute" and the map is named "Screens map" | "Yes, both" |
| 8 | The Invitation page says Logo and Event Hub, not "Your monogram" and "Your invitation site" | "Yes, change the words" |

**Still the owner's, and not answered by this:** the walk of the two held previews (#8833, then #8843) · each Fable drawing as it arrives · the list of switched-off features that question 31 produces · the rest of the 6 Dec batch approvals in the draft's § 8.6, which only these eight lines of were re-asked.

**The risks, told to the owner the same day** (he asked: *"what are the risks of all you recommended?"* and *"will it be true to all our plans?"*)

| Risk | Where | What holds it |
|---|---|---|
| The answers were given by group, as on 6 Dec | all 34 | Nothing here is final at the yes: every removal has a backup tag and a 301, and every visible change comes back as a drawing. |
| A rewrite, not a look change. It bends "improve, never recode" | 29 (one start flow), 30 (one chat), 32 (one sign-in door) | Drawing first, built last. The owner can still say no at the drawing. These three carry bookings, payments in chat, and sign-in. |
| A merge drops a field or an option | 3, 4, 8, 9, 17 | The page that goes forwards only after a parity list is shown in the hand-over and checked by a second session. |
| A printed or emailed link stops landing | 10, 26, and every forward | The one redirect list with its guards; each rename is tested from the old address before release. Print cannot be fixed afterwards. |
| Search ranking dips for weeks | 12, 13 | A 301 per page, unique content moved first, Search Console watched. The dip is real but these pages compete with their own twins today. |
| An accidental tap acts at once | 20 | Only proven-undoable actions lose their confirm (condition above). |
| The panels misbehave on a real phone or in dark mode | 1, 7 | Held until the owner's walk. Known: a panel turns light for a person in dark mode. |
| A switch is flipped by mistake | 31 | Read-only in production; the off ones go to the owner as a list. |
| Three weeks of builders with no new feature, colliding with the lanes in flight | Phases 5–8 | The master plan's order stands: this starts after the builds in flight, the admin fix and the documentation step. Only the two held previews and Fable's drawings move now. |

**Is it true to the plans?** Yes on the North Star (no feature, table or reader is removed; a guest still never logs in; a host still starts with no account), on the area order, on "every removal: list → approve → tag → remove → 301", and on Fable draws and Opus builds. **Two places it is not fully true:** questions 29, 30 and 32 are rewrites of working code, and this plan swaps the master plan's Phase 6 and Phase 7. **What it does not do:** it adds no feature and brings no new guest or sale by itself. It makes what exists simpler to use and cheaper to change.

**The owner's go, after the risks (8 Dec).** He was told the risks above, then asked *"making it simpler will lose some features we have?"* He was told: none by design (only the pricing quiz and the Papic pop-up go, both by his word), with four places a feature could be lost by accident (the merges, the three rewrites, Music Maker and Patiktok after their last event, the unread switches). He was offered "keep all your answers, or hold the three rewrites (29, 30, 32) until their drawings". Owner, verbatim: ***"ok proceed"***.
- **Confirmed in his own words.** "ok proceed" did not pick between the two choices, so this session wrote down its reading and told him. His reply, verbatim: ***"keep all, including the three rewrites"***. Every answer stands: 29 (start flow), 30 (chat) and 32 (sign-in) included. This is no longer a reading.
- **Every condition in this section still holds.** His word lifts the hold on scheduling; it approves no drawing, no preview walk and no merge of a PR. 29, 30 and 32 still cannot be built before he approves a drawing of each, and 29 still waits for #8863.

**For the controller.** These are owner rulings, so they need a row in the specs corpus `DECISION_LOG.md` before any build starts from them. This session did not write to the corpus. A row can cite this section and PR #8867. The approved target is the right-hand column of the table in § 1: **309 keep · 176 forward · 21 merge · 0 delete.**

---

## 1 · One-page summary

**The count.** 506 addresses were judged on 6 Dec. Verdicts are per template, never per account.

| | Today on `main` | After a yes to every recommendation in § 2 |
|---|---|---|
| **KEEP** | 328 | 309 |
| **FORWARD** (the address stays alive as a one-hop redirect) | 173 | 176 |
| **MERGE** (the job moves into another page first, then the address forwards) | 5 | 21 |
| **DELETE** (the address dies) | 0 | 0 |

- **No live address is deleted.** Old links, emails and printed QR codes must keep landing, so every removal is a forward.
- **Most of the forwards cost nothing.** Of the 173, about 150 already forward today. 32 of them lost their page file on 6–7 Dec and live only in the one redirect list.
- **What still needs your yes is small:** 22 pages that would stop rendering (11 old feature pages, 4 old tours, 6 Event Hub editor copies, 1 guest page), 5 merges from the draft, 16 more merges found since (3 of them already ruled: the one Documents page), and 9 pop-up changes. That is the list in § 2: **34 questions**.
- **Not counted as pages:** the 133 `/dev` labs (never built into the live site) and about 60 redirect-only addresses with no page file.

**The five biggest wins**

1. **Pages open on top of their tab.** 48 host pages and 26 supplier pages stop being separate screens with a back button. They open over the tab they were tapped from and close back to it. Both are built and held for your walk (#8833, #8843). Nothing is removed and every address still works as a deep link.
2. **One page per feature.** `/features/<slug>` is the one. 12 older stand-alone pages repeat it, each with its own search address, so a search engine sees two pages for one feature.
3. **One editor per thing.** 6 copies of Event Hub editor panels forward into the Maker, which already draws each of them. A supplier's shop page gets one editor in place of three.
4. **One design system that cannot drift.** About 175 screens still wear the old look. They move onto 15 layouts drawn once, after about 6 fix-once changes to shared pieces, with guards that stop new debt from day one.
5. **Safety work already live.** One redirect list, one admin menu, one price reader, honest "Couldn't read" states for supplier and guest, and every email link built by the route builders. All shipped 6–7 Dec (§ 4).

---

## 2 · The owner decision list

Each line is a yes or no. **Rec** is the recommendation. Grouped by area, biggest first.
Rule for every yes: list → your approval → backup tag → remove → 301 in the one redirect list → every door moved with it.
A merge moves the whole job first: the page that goes forwards only after the page that stays has every field and option it had.

### A · Host (the event dashboard)

| # | Question | Rec | Why |
|---|---|---|---|
| 1 | Put the held event dashboard change live: **48 pages open on top of the five tabs** (#8833)? You walk the preview first. | **Yes, after your walk** | It is the shipped pages, not a redraw. Nothing is removed. Known gap: a panel turns light for a person in dark mode until its page is dark-ready. |
| 2 | Forward the **6 Event Hub editor copies** (`website/privacy`, `hero-photo`, `our-photos`, `photo-moments`, `site-chrome`, `widgets`) into the Maker at `launch?open=<row>`? | **Yes** | The Maker already draws each panel. Two editors for one thing is where the old lock-card clash lived. |
| 3 | Merge **`galleries` into Memories**? | **Yes** | Memories already mounts the same recap card, and the menu already lights Memories for it. |
| 4 | Merge the second **add-a-guest page (`guests/new`)** into the quick-add sheet on Guests? | **Yes, after field parity** | Two forms for one act. Plus-one, role and tea-ceremony fields must be in the sheet first. |
| 5 | Forward a **guest's own page (`guests/[guestId]`)** to `guests?inspect=<id>`? | **Yes** | It draws the same guest card as the peek on the list. |
| 6 | Retire the **4 old Live Watch setup pages** (`studio/panood/setup`, `venue-check`, `cameras`, `cameras/print`)? | **Not yet** | They serve only the path used when the roam switch is off. Nobody has read that switch in production. Read it first (question 31). |

### B · Supplier (the console)

| # | Question | Rec | Why |
|---|---|---|---|
| 7 | Put the held supplier change live: **26 pages open on top of the five supplier tabs** (#8843)? You walk the preview first. It goes after #8833. | **Yes, after your walk** | The supplier twin of question 1. No new routes, nothing removed. |
| 8 | Make **one shop editor** from three (`/vendor-dashboard/shop`, `/website`, `/profile`)? | **Yes, drawing first** | All three edit the same public shop page. |
| 9 | Make **one albums list** from two (`collections/albums` and `services/their-work`)? | **Yes, after a parity check** | Both list albums by booked event. |
| 10 | Rename the emailed claim link **`/vendor/claim/…` to `/supplier/claim/…`**, with a 301 from the old one? | **Yes** | A supplier reads that address in an email, and "vendor" is a retired word. |
| 11 | Rename **`/vendor-dashboard/*`** to a supplier word now? | **No, not now** | It touches the sign-in gate, the route builders and every email. Large risk, no gain a person feels. |

### C · Public website

| # | Question | Rec | Why |
|---|---|---|---|
| 12 | Forward the **11 old feature pages** to `/features/<slug>`: `/alaala`, `/palogo`, `/pawebsite`, `/mood-board`, `/budget`, `/schedule`, `/seat-plan`, `/guest-list`, `/samahan`, `/marketplace`, `/setnayan-ai`? | **Yes** | One page per feature. Any FAQ only the old page carries moves over first. Search Console is watched for weeks after. |
| 13 | Merge **`/panood` into `/features/live-watch`**, moving its "Try the control room" demo first? | **Yes** | It holds the only door to that demo, so the demo moves before the forward. |
| 14 | Forward the **5 old tour pages** (`/tour`, `/tour/budget`, `/tour/gallery`, `/tour/seating`, `/tour/vendors`) into the sample event, with their 3 pop-ups? | **Yes, but only after the sample event is updated and switched on** | Two tour stops show nothing today. The sample is switched off in production, so no forward happens before it is live. |
| 15 | Later, fold **`/papic/try` and `/pa3d/try`** into the one sample event too? `/papic` and `/pa3d` stay as pages either way. | **Yes, last** | One place to try things. You ruled every demo stays, so they forward only once the sample holds the real camera and the real 3D room. |

Already ruled, waiting for a build, not asked again: **`/our-story` forwards to `/about`** (it is still a page today; the Drive, YouTube and Privacy lines move onto `/about` first; #8836 renames the menu item).

### D · Admin

| # | Question | Rec | Why |
|---|---|---|---|
| 16 | Open the **5 admin new and edit pages as sheets** on their lists (`discount-codes/new`, `discount-codes/[id]/edit`, `venues/new`, `venues/[id]`, `categories/requests/[requestId]`)? | **Yes** | A form with a back button becomes a sheet over its list. The address stays a deep link. |
| 17 | Make **one supplier record** in admin, with `edit`, `plan` and `team` as folds on it? | **Yes** | Three pages for one supplier. |
| 18 | Merge **`/admin/ask` into `/admin/help/guides`**? | **Yes** | The avatar shows Help twice. |
| 19 | Remove the **3 in-page menus** that repeat the main menu (the Studio rail, the Ugat tab strip, the Payments pills)? | **Yes** | One menu. Fabric types and Makers are added to the main menu first, because the Studio rail is their only door today. |
| 20 | Drop the **"Are you sure?" step on 6 undoable admin actions** (payout hold and release, discount on and off, correction decline, recommendation add and accept, mood board retire, Papic copy jobs) and show Undo in the toast? | **Yes** | The house rule: confirm only what cannot be undone. The reason box stays where one exists. |
| 21 | Remove the **People rows that re-open Papers and Approvals**, and the **second AI-paywall form** in Integrations? | **Yes** | Each repeats a control that has its own home. |
| 22 | Merge the **always-open desktop search box into ⌘K**? | **Yes** | Two searches for one job. |
| 23 | Move the **People filter chips into the Show & sort sheet**, and the top-bar toggles into the pinned row? | **Yes** | One place for choices. |
| 24 | Merge Payments' **"Approve N selected" into Work's "Approve all N green"**? | **Not yet** | Nobody has proved they are the same action. A builder checks; if they differ, both stay. |
| 25 | **Music Maker and Patiktok:** keep the owner-only pages until the last owning event has passed, then remove the pages and their admin views? | **Yes** | Your 20 Nov ruling keeps them for events that own the product. They are never redrawn. |

### E · Guest

| # | Question | Rec | Why |
|---|---|---|---|
| 26 | Rename **`/[slug]/pabuya` to `/[slug]/gifts`** (and the host's `pabuya` and `monogram` pages to `gifts` and `logo-maker`), each with a 301? | **Yes** | A guest reads that address. "Pabuya" and "Monogram" are retired words. Printed links keep working through the 301. |

### F · Pop-ups outside admin

| # | Question | Rec | Why |
|---|---|---|---|
| 27 | **Schedule:** one add-moment sheet, one moment editor, and the broadcast card folded into the Announce sheet? | **Yes** | The page has about 16 pop-ups today, with two that add a moment and two that edit one. |
| 28 | **Discover:** drop the hand-built filter drawer and keep the full-screen filter sheet? | **Yes** | Two filter surfaces for one list. |

### G · The doubles across the whole site

| # | Question | Rec | Why |
|---|---|---|---|
| 29 | **One way to start an event:** `/onboarding/simple` and `/dashboard/create-event` forward into `/onboarding/[type]`, on one event creator? | **Yes, drawing first, after the guided first login lands** | Three start flows and four event inserts today. The guided first login (#8863) touches the same screens, so this waits for it. |
| 30 | **One chat thread** for host, supplier, coordinator and group chat? | **Yes, drawing first, built last** | Four thread builds today. It is the riskiest piece, so it goes after everything else is stable. |
| 31 | **Settle the 48 feature switches:** a session reads each one in production, removes the switch where it is on, and brings you the list of the ones that are off, flag by flag? | **Yes** | Nothing is guessed and nothing is switched on or deleted silently. Known unknowns: E-Gifts public page, live streaming, guest columns, Live Watch roam. |
| 32 | **One sign-in door:** `/signup` forwards into `/login`, which knows if you are new? | **Yes, drawing first** | One door in place of two. It changes no account rule. |
| 33 | **One receipt look** for an order, a payment and a fee? The three addresses stay. | **Yes** | They are in sent emails, so only the look and the reader become one. |
| 34 | **Resume Fable's drawings?** You paused them on 6 Dec. | **Yes** | Questions 8, 14, 29, 30 and 32, and all of Phase 8, wait on a drawing. Nothing visible is built without one. |

### Answers you accepted on 6 Dec without reading them

You said: *"i only used your recommendation but i never read them."* Nothing is built from these until you read them. Each is a yes or no.

1. Sponsors become a **filter on the one guest list**, not a third choice beside Guests and Seats.
2. **Documents sits under Today.** (One Documents page was your own pick; the Today placement was not.)
3. **Manpower:** the host types what they pay their own crew, and the one budget reader counts it.
4. The **Live stream lock card** is approved as drawn, with no new lock-card drawing.
5. Public: drop the headline "Everywhere else, they watch. Here, they book."
6. Guest: "Try it again" on an expired Papic demo.
7. Admin: the dispute record is titled **"Dispute"**; the map is named **"Screens map"**.
8. The Invitation page keeps "Your monogram" and "Your invitation site" (your own pick, "as drawn"). Both break the word rules in `docs/brand.md`. **Rec: change the words** to Logo and Event Hub.

### The controller decides these (look only, no owner question)

- Round the 1,071 half-pixel text sizes and the 16 px sizes to the nearest step of the type scale.
- Fold the 9 off-standard motion speeds into the 5 standard ones.
- Rebuild the hand-built pop-ups on the shared `Sheet` (78 files carry their own `aria-modal` today).
- One main button per screen on the pages named in the design plan § C.
- Keep the redirect list where it is (`lib/legacy-redirects.ts`); do not rename it.

---

## 3 · Build order, Phases 3–8

**Rules that hold in every phase.** Opus 5.5 builds. Fable only draws. At most 4 builders plus Ship. One owner per file. Builders never merge and never regenerate baselines. One area per release. Order of areas: suppliers + payments → couples + guests → admin. A preview deploy shares the production database, so previews use existing test accounts and create no data.

### First, before Phase 3: the two held builds

| Step | What | Who decides |
|---|---|---|
| 0a | Owner walks #8833 (event dashboard). On "ship it": Ship regenerates the screens map, takes it out of draft, merges, publishes. | Owner (question 1) |
| 0b | #8843 (supplier console) retargets to `main`, same steps. | Owner (question 7) |

These go first because Phase 6 moves the same folders. The branch is 140 commits behind `main` and still merges clean today.

### Phase 3 · The six files (lane: Infra, 2 PRs, no drawing)

| File | Note |
|---|---|
| `PRODUCT.md`, `AGENTS.md`, `docs/MAP.md`, `CODEOWNERS`, `docs/adr/` | As the master plan lists them. |
| `DESIGN.md` + `design/design-tokens.json` | This repo becomes the design master (answered 6 Dec). The 11 places where the standards disagree (DECISION_LOG 6 Dec, "WHERE THE STANDARDS DISAGREE") are settled here, by the controller. |
| `SITE.md` | **Generated**, from the page files plus the redirect list. It is never hand-edited. |
| The redirect list | Already exists and is live: `lib/legacy-redirects.ts` with its guards. Left to do: move the last 9 `next.config.ts` rules and about 65 stub `page.tsx` files into it. Stub folders that hold live components keep everything but the `page.tsx`. |

Gate: the files exist and `CLAUDE.md` imports them.

### Phase 4 · Guards (lane: Infra, 2 PRs, no drawing)

Each new guard starts as a ratchet at today's count and must fail a deliberately broken test PR.

| New guard | Blocks | Count today |
|---|---|---|
| type-scale | `text-[Npx]` | 7,251 (1,071 half-pixel) |
| one-pop-up, one-scrim | a hand-built modal or backdrop | 78 files |
| one-confirm | `window.confirm`, `alert` | 14 + 2 |
| no-spinner | `animate-spin`, `animate-pulse`, `Loader2` | 217 |
| one-button, one-state, one-template | legacy buttons, local error and empty states, a page outside the 5 templates | per the draft § 4.4 |
| site-row | a new address with no `SITE.md` row, a redirect outside the list, a redirect chain | new |
| route-budget | a deploy near Vercel's 2,048-route cap | new; the 6 Dec preview failed at 2,051 |

Ship alone regenerates the baselines.

### Phase 5 · Fix-once pieces and speed (lane: Pieces, about 8 PRs, look only)

The shared-piece boards are already drawn (`prototypes/house_templates_2026-12-06/piece-*.html`, not yet approved). The controller approves the look.

| PR | Piece | Reach |
|---|---|---|
| 1 | Press motion: Tap 100 / Release 280 Spring; alias the retired motion tokens | every control |
| 2 | `PickMenu` and `InfoTip` meet K3; `RiseScreen` gets Esc | 268 pop-up rows, 425 importers |
| 3 | `ConfirmDialog` rebuilt on `Sheet` (consequence · reason · typed word); the 16 browser dialogs go through it | about 40 admin callers |
| 4 | One `ReadFailed` and one `ErrorState`; `TryAgain` moves to a shared folder | every `error.tsx` |
| 5 | Bell and account-switcher motion; the badge's endless pulse goes | host top bar |
| 6 | The `/pricing` auto-tour is removed (E2, answered; still in the code today) | `/pricing` |
| 7 | Speed, public: cache the public pages; the signed-in strip becomes a client island | 76 of 77 public pages |
| 8 | Speed, signed in: one batched read on the Event Hub and on the slow host pages | hub, Live Watch, Mood Board |

Admin's own P1s (dangers under "Account actions ▾", the 6 "Apply" buttons, one `Promise.all` per admin screen) belong to the admin fix, step 2b of the master plan, and are not repeated here.

### Phase 7 before Phase 6 · Remove what misleads (one PR per area, after § 2 is answered)

**Recommended change to the master plan's order:** remove first, move folders second. Fewer files to move, and fewer redirects to re-test.

| Lane | Removals (each needs its yes in § 2) |
|---|---|
| Supplier | questions 8–10; the stub `page.tsx` files and their `loading.tsx`; the leftover two-hop links (`/help`, `/services/requests/new`) |
| Host + guest | questions 2–5, 26–28; Documents sections (already ruled); `live-studio-control/setup` |
| Public | questions 12–15; `/our-story` (already ruled) |
| Admin | questions 16–25; fold `lib/admin/admin-tabs.ts` (15 importers) into `admin-pages.ts` |
| Infra | dead code by Knip (packages → exports → files); stale root docs to `docs/history/` |

Every removal PR shows in its hand-over: the backup tag, the 301, the doors it moved, and the route count before and after.

### Phase 6 · Folder layout (lane: Infra, one area per PR)

Route groups `(public)` `(auth)` `(host)` `(supplier)` `(guest)` `(admin)`. `git mv` only. Gate: every address answers the same before and after, and the route count stays under the cap. Run it when few PRs are open, because every open PR that touches a moved folder will conflict.

### Phase 8 · Move the old-look screens onto the layouts (about 175 screens)

**Fable draws each layout once. The owner sees it. Opus builds one batch per area, look only, keeping every route, action and map link.**

The 6 Dec count was 182. Six leave it: `/pricing/plan` (gone), `/our-story` (ruled), `/admin/ask` (question 18) and the three retired admin views (question 25). **176 remain**, about 166 if questions 8, 9, 16 and 17 pass.

| Layout | Screens | Areas | Drawing |
|---|---|---|---|
| List with a row sheet | 56 | host, supplier, admin | board exists |
| Settings form | 24 | host, supplier, admin | board exists |
| One record with folds | 16 | supplier, admin | board exists; **owner question:** the supplier client card has seven tabs today, so folds change how it works |
| Join / accept card | 13 | public, guest | board exists (first drawing of its kind) |
| Maker / full-screen tool | 10 | host, admin | board exists |
| Step-by-step setup | 10 | host, supplier, public | board exists; **owner question:** `/open-shop` is drawn as four steps |
| Guest Event Hub page | 8 | guest | board exists |
| Live control room | 8 | host, supplier | board exists (first proposal); **owner question:** "Live / Not live" wording, and whether ending a live is final |
| Numbers / insights | 8 | supplier, admin | board exists |
| Directory / search results | 7 | public, supplier | board exists |
| Public story / landing | 6 | public | board exists |
| Print sheet | 4 | host, admin | board exists |
| Public shop page | 4 | public | board exists |
| Pricing | 1 | public | **board is stale:** it still draws the 3-question quiz you removed |
| Chat thread | 1 | supplier | **no board yet** (waits on question 30) |

**Still to draw (needs question 34):**
- the chat thread, the one start flow, the one sign-in door, the one shop editor;
- the sample event (your "stay but update it");
- up to four more layouts for 58 kept screens that fit no board: photo gallery (9), add-on or lock card (8), QR or share-link card (6), home dashboard (6).

**Not redrawn at all:** the shipped supplier console and event dashboard (you: *"I like how supplier and event dashboard feels"*), My Home, the front page v6, sign-in, onboarding steps, the admin five tabs.

**Who decides what in Phase 8**

| Look only: the controller decides | Function: the owner decides |
|---|---|
| Colours, type sizes, spacing, radius, motion | Any page merged, forwarded or removed |
| Which shared piece draws a control | Steps added to or taken out of a flow |
| Button weight; which button is the main one | Words that change a meaning or a promise |
| Skeleton, empty and error states | Anything about money, plans or locks |
| Dark-mode parity | The questions the boards raise, marked above |

**Batches (each: five checks, one release, a live re-walk):** supplier (2 batches) → payments and receipts (1) → host (3) → guest (1) → public (1) → admin (2).

---

## 4 · What changed since the 6 Dec draft, and what in it was wrong

### Done since the draft (dropped from the decision list)

All live at `58608c4` on 7 Dec, from PRs #8834, #8835, #8837, #8838, #8840, #8842, #8844, #8847 and #8848.

| Draft item | State on `main` today |
|---|---|
| D-F3 `/waitlist` → `/start` | Done. The page file is gone; the forward is in the list. |
| D-F6 `/[slug]/find-my-table` → `find-seat` | Done. |
| D-M6 / E1 the pricing quiz | Removed by your word. `/pricing/plan` forwards to `/pricing`. |
| D-F7 doorless pages | `seating/lab`, `studio/setnayan-ai`, `/dashboard/api-keys` are gone and in the list. `live-studio-control/setup` is still a stub page. |
| D-N1 one admin menu | Done: the legacy menu, `/admin/more` and the phone grid are gone. Left: `lib/admin/admin-tabs.ts`. |
| D-R1 one redirect list | Live, with guards. `next.config.ts` went from 19 rules to 9. About 65 stub pages remain. |
| D-R2 admin forwards stay 307 | Kept as shipped, by design. |
| D-R3, D-R4 `/storytellers`, `/monogram`, 307 → 301 | Done. |
| D-L1 the 12 `/dev` prototypes | None of the 12 exists on `main`. Nothing to delete. |
| Papic pop-up | Gone. The demo gives 5 shared credits and saves to the phone. |
| Two price readers | One. `_feature-price.ts` is gone. |
| W3, W4, W13 the safety step | Live for supplier and guest. Admin's honest reads belong to the admin fix. |
| "Patiktok" in the Alaala copy; the booking fee shown to hosts | Fixed. |

Page files went from 486 to 465.

### New since the draft

- **`/our-story` is removed** (your own words, 6 Dec). Not built yet.
- **The two panel builds exist** and are held: #8833 (48 pages) and #8843 (26 pages).
- **The house-template boards exist** in the corpus: 25 boards, none approved. Fable is paused.
- **Two hard limits were found:** Vercel refuses a deploy over 2,048 routes (the 6 Dec preview hit 2,051), and a preview shares the production database.

### What the draft got wrong

1. **Its headline numbers disagree with its own table.** The summary says 329 keep · 172 forward · 5 merge. `SITE.draft.md` holds 328 · 173 · 5, because the quiz row changed after the summary was written. This plan uses the table.
2. **"Every one of the 182 old pages now has an approved drawing" is false.** The draft itself says, two paragraphs later, that those approvals were accepted unread, and its § 9 then parks the drawings. No Phase 8 drawing is approved today.
3. **It planned host and supplier pages as forwards, then replaced that plan.** § 2 and § 5 forward old pages into their home; § 9 opens them on top instead. The builds followed § 9. Only true duplicates still forward (questions 2–5, 8, 9).
4. **It contradicts itself on the try pages.** § 8.5 keeps `/papic` and `/pa3d` as pages; § 9.3 forwards `/papic/try` and `/pa3d/try` into the sample. This plan makes it one question (15), ordered last.
5. **D-L1 asked to delete 12 lab prototypes that are not on `main`.**
6. **The design plan's "about 222 old-design pages" and the draft's 218 and 182 are one number counted three ways.** The real figure is 176 screens on 15 layouts.
7. **The pricing board draws a quiz that no longer exists.** It must be redrawn before the pricing page is touched.
8. **The master plan says "Fable draws and builds UI".** The standing rule (22 Nov, `CLAUDE.md` § 2) is that Fable only draws and Opus builds everything. This plan follows `CLAUDE.md`.
9. **The master plan puts the folder move (Phase 6) before the removals (Phase 7).** Removing first is cheaper and safer; § 3 recommends swapping them.
10. **The links checker's "✕ silently adds the logo layer" was not a bug.** The draft corrected it; it stays corrected here.

### Not verified, said plainly

- No page was opened signed in for this plan. Reach comes from the code and from the audits' walks.
- The 48 switches, `sample_event_enabled` and the Live Watch roam flag were **not** read in production (question 31).
- The 15-layout placement comes from the draft's Appendix C. A builder re-checks each screen's layout when opening it.
- E3 (`/suppliers` shows real cards), E7 (the Event page door) and E9 (dark on every host route) were not re-checked on `main`.
- `/weddings` was shipped as a forward to `/?discover=1` per the 6 Dec handover; the draft had proposed `/weddings/:slug` → `/:slug`. Not re-tested here.
