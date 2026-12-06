# SITE.md: DRAFT (consolidation checker, 6 Dec 2026). PLAN ONLY: nothing here is built or removed

> One row per URL. Generated from the code on `origin/main` @ `9f8c9fac5` (every `page.tsx` under `apps/web/app`, the Ugat
> screens map, `next.config.ts` redirects and the middleware map `lib/legacy-redirects.ts`), judged against the 8 audit reports.
> The reasons and evidence are in `report.md` (same folder). **Every DELETE and MERGE needs the owner's yes** (report § 5).
>
> **Columns.** URL · template (`public` · `app/host` · `supplier` · `guest` · `admin`) · lane · verdict · redirect target · reason.
> **Verdicts.** KEEP = the page stays (it may still need a redraw; see the area audit). FORWARD-ONLY = the URL stays alive only as a
> redirect to the target (the file may stay if another page mounts its body). MERGE INTO = its job moves into the target, then the URL
> forwards there. DELETE = the URL goes (none proposed for a live URL; see report.md § 5).
> **Redirect rules.** 301 (permanent), one-to-one, one hop, never a whole tree to the homepage. Every redirect moves into ONE list
> (proposed: `lib/legacy-redirects.ts`, renamed `redirects.ts` in Phase 3), which costs no route against Vercel's 2,048 cap.
> Admin forwards: the code holds them as 307 on purpose (`lib/admin/admin-pages.ts`: a view may move again); owner question D-R2.
> Dynamic segments are templates: `[eventId]`, `[slug]` etc. stand for every account and event (owner rule, 6 Dec).
> Pop-up routes (`(.)…` intercepts and `@slot` clearers) are listed under their area; they re-draw a kept screen.


## public (89 URLs)

| URL | template | lane | verdict | redirect target | reason |
|---|---|---|---|---|---|
| `/` | public | marketing | KEEP |  | The front door; 154 doors. |
| `/3d_plan/demo/[token]` | public | demo | KEEP |  | QR leg of the 3D demo; token minted per tap. |
| `/about` | public | marketing | KEEP |  | Canonical brand/entity page for search; cut the 2,725-word wall. |
| `/acceptable-use` | public | legal | KEEP |  | Legal. |
| `/alaala` | public | marketing | FORWARD-ONLY | `/features/alaala` | Same feature twice; old DoorwayPage, own canonical. Three phone loops. |
| `/api/v1` | public | other | FORWARD-ONLY | `/dashboard` | Retired API reference; already 308s; no door, noindex. |
| `/articles` | public | articles | KEEP |  | Articles list. |
| `/articles/[slug]` | public | articles | KEEP |  | Article page; drop the card frame. |
| `/articles/write` | public | articles | KEEP |  | Needs an account; sign-in bounce is right. |
| `/budget` | public | marketing | FORWARD-ONLY | `/features/budget` | Same feature twice; old DoorwayPage, own canonical. |
| `/cookies` | public | legal | KEEP |  | Legal. |
| `/creators` | public | marketing | KEEP |  | Storytellers page; the only door that explains /u pages. |
| `/demo-capture/[slug]` | public | other | KEEP |  | Internal video-capture route; 404 in production. |
| `/download` | public | marketing | KEEP |  | App download page; trim the technical wall. |
| `/explore/compare` | public | discovery | KEEP |  | Signed-in compare; fix the two-hop "Try it" door (check area). |
| `/features` | public | marketing | KEEP |  | The one features hub (lib/feature-pages). |
| `/features/[slug]` | public | marketing | KEEP |  | Canonical one-page-per-feature template, EN+TL, FAQ+HowTo JSON-LD. |
| `/for-coordinators` | public | marketing | KEEP |  | Coordinator front page. |
| `/for-suppliers` | public | marketing | KEEP |  | Supplier front page and plan table; 24 doors. |
| `/forgot-password` | public | auth | KEEP |  | Password reset request. |
| `/guest-list` | public | marketing | FORWARD-ONLY | `/features/guest-list` | Same feature twice; old DoorwayPage, own canonical. |
| `/help` | public | help | KEEP |  | Help home (approved 13 Nov); show top questions. |
| `/help/[slug]` | public | help | KEEP |  | Indexable answers; move onto the public top bar. |
| `/help/guides/[key]` | public | help | KEEP |  | Guide page (approved 21 Nov). |
| `/help/topics` | public | help | KEEP |  | Approved "All 14" list; check signed-out shows one topic. |
| `/help/topics/[key]` | public | help | KEEP |  | Topic page; public articles link it behind sign-in (fix doors). |
| `/i/[slug]` | public | other | KEEP |  | Supplier-to-supplier invite door (printed QR). |
| `/login` | public | auth | KEEP |  | Sign in; 416 doors. |
| `/marketplace` | public | marketing | FORWARD-ONLY | `/features/marketplace` | Same feature twice; old DoorwayPage, own canonical. |
| `/mood-board` | public | marketing | FORWARD-ONLY | `/features/mood-board` | Same feature twice; old DoorwayPage, own canonical. |
| `/onboarding/[type]` | public | auth | KEEP |  | Onboarding per event type. |
| `/onboarding/simple` | public | auth | KEEP |  | Reached by data (onboarding_href) Ugat cannot see. |
| `/onboarding/wedding` | public | auth | KEEP |  | Wedding onboarding; fewer steps. |
| `/our-story` | public | marketing | KEEP |  | Brand manifesto; check overlap with /about before keeping both. |
| `/pa3d` | public | marketing | KEEP |  | Owner-asked imagery page hosting the 3D demo; check overlap with /features/3d-plan. |
| `/pa3d/try` | public | demo | KEEP |  | Pasteable link to the same 3D demo (no copy). Owner, 6 Dec: stays, updated to the current 3D plan look (drawing first). |
| `/pakanta` | public | marketing | FORWARD-ONLY | `/features` | Retired product (Music Maker); already forwards. |
| `/palogo` | public | marketing | FORWARD-ONLY | `/features/logo-maker` | Same feature twice; old DoorwayPage, own canonical. Repoint /monogram too. |
| `/panood` | public | marketing | MERGE INTO /features/live-watch | `/features/live-watch` | Same feature; move the control-room demo button, then 301. |
| `/panood/demo/[token]` | public | demo | KEEP |  | QR camera leg of the Live Watch demo. |
| `/papic` | public | marketing | KEEP |  | Papic product+price page (catalog reads, demo); feature page points here. |
| `/papic/try` | public | demo | KEEP |  | Pasteable link to the same Papic demo. Owner, 6 Dec: it stays; 5 credits (register face, take a photo, tagged); each photo goes straight to the phone; Setnayan keeps none. |
| `/patiktok` | public | marketing | FORWARD-ONLY | `/features` | Retired product; already forwards. |
| `/pawebsite` | public | marketing | FORWARD-ONLY | `/features/event-hub` | Same feature twice; old DoorwayPage, own canonical. Copy says "site" (word rule). |
| `/pricing` | public | pricing | KEEP |  | The one couples price page; remove the auto-tour (E2). |
| `/pricing/plan` | public | pricing | FORWARD → `/pricing` |  | Owner, 6 Dec: "remove pricing quiz". 301 to `/pricing`. |
| `/privacy` | public | legal | KEEP |  | Legal; add a jump PickMenu. |
| `/privacy/google-access` | public | legal | KEEP |  | Google OAuth disclosure page. |
| `/refunds` | public | legal | KEEP |  | Legal. |
| `/reset-password` | public | auth | KEEP |  | Password reset. |
| `/samahan` | public | marketing | FORWARD-ONLY | `/features/groups` | Same feature twice; old DoorwayPage, own canonical. Slowest public page. |
| `/samahan/chat/[threadId]` | public | other | KEEP |  | Signed-in group chat; area mislabelled public (check). |
| `/samahan/chat/new` | public | other | KEEP |  | Hosts-only new group; signed-out should go to sign-in, not 404. |
| `/sample` | public | demo | KEEP |  | The one "try it" page (3 personas); its switch is off now. Owner, 6 Dec: stays, updated to the current shell, Event Hub and five-tab event (drawing first). |
| `/sample/[...rest]` | public | other | KEEP |  | Guard catch-all (stops /sample/* falling into [slug]); not a page. |
| `/sample/hub/[guestKey]` | public | demo | KEEP |  | Sample guest hub persona; dark until the switch is on. |
| `/schedule` | public | marketing | FORWARD-ONLY | `/features/schedule` | Same feature twice; old DoorwayPage, own canonical. |
| `/seat-plan` | public | marketing | FORWARD-ONLY | `/features/seat-plan` | Same feature twice; old DoorwayPage, own canonical. |
| `/setnayan-ai` | public | marketing | FORWARD-ONLY | `/features/setnayan-ai` | Same feature twice; old DoorwayPage, own canonical. |
| `/signup` | public | auth | KEEP |  | Create account. |
| `/signup/you` | public | auth | KEEP |  | Post-sign-up name card, not a duplicate (signed-out bounces to /signup). |
| `/start` | public | marketing | KEEP |  | Public event-type picker before sign-up; 34 doors. |
| `/suppliers` | public | discovery | KEEP |  | SEO supplier directory; draw real verified cards (E3). |
| `/suppliers/[event]/[category]` | public | discovery | KEEP |  | SEO landing; EmptyState with counted exit. |
| `/suppliers/[event]/[category]/[city]` | public | discovery | KEEP |  | SEO landing per city. |
| `/terms` | public | legal | KEEP |  | Legal. |
| `/tl/about` | public | marketing | KEEP |  | Tagalog twin of /about (hreflang). |
| `/tl/features` | public | marketing | KEEP |  | Tagalog hub; render the same hub component as /features. |
| `/tl/features/[slug]` | public | marketing | KEEP |  | Tagalog twin of /features/[slug]. |
| `/tour` | public | demo | FORWARD-ONLY | `/sample` | Older June tour; /sample replaces it once switched on. |
| `/tour/budget` | public | demo | MERGE INTO /sample | `/sample` | Only couple-side demo; belongs to the sample host persona. |
| `/tour/gallery` | public | demo | FORWARD-ONLY | `/sample` | Demo shows "warming up", 10 s load; hide door now (E4). |
| `/tour/seating` | public | demo | FORWARD-ONLY | `/sample` | Working name demo; the sample guest hub covers seats. |
| `/tour/vendors` | public | demo | FORWARD-ONLY | `/sample` | Demo shows "ranked 0 suppliers"; hide door now (E4). |
| `/u/[userSlug]` | public | discovery | KEEP |  | Public account page; 17 doors. |
| `/u/[userSlug]/c/[chapterId]` | public | discovery | KEEP |  | Storyteller chapter page. |
| `/v/[slug]` | public | discovery | KEEP |  | Render file for /{shop}; /v/ URL already 308s. |
| `/v/[slug]/booth` | public | discovery | KEEP |  | Should draw its soft "not set up" card, not 404 (check). |
| `/v/[slug]/cached` | public | other | KEEP |  | Internal offline copy; mark internal in Ugat. |
| `/v/[slug]/dates` | public | discovery | FORWARD-ONLY | `/[shop]?dates=1` | Already only redirects to the date sheet over the shop (printed QR). |
| `/v/[slug]/guest-review` | public | discovery | KEEP |  | Guest rates a supplier; give strangers a way back. |
| `/v/[slug]/story/[eventSlug]` | public | discovery | KEEP |  | Ultra shop story page (308 from /v). |
| `/vendor-invite/[slug]` | public | public-shop | FORWARD-ONLY | `/[shop]/invite` | Already a 308 in middleware; file stays as the render target. |
| `/vendor/claim/[token]` | public | other | KEEP |  | Emailed claim link; "vendor" only in URL (check rename). |
| `/vendor/claim/[token]/finalize` | public | other | KEEP |  | Second step of the claim link (check rename). |
| `/vendor/fit/[ref]` | public | other | KEEP |  | Supplier fit page by ref (check rename). |
| `/vendor/lock/[token]` | public | other | KEEP |  | Date-lock code page (check rename). |
| `/waitlist` | public | marketing | FORWARD-ONLY | `/start` | "No waitlist, we are live" page duplicates /start; no door. |
| `/web-only` | public | other | KEEP |  | Store-shell landing for web-only features (App Review). |

## guest (44 URLs)

| URL | template | lane | verdict | redirect target | reason |
|---|---|---|---|---|---|
| `/[slug]` | guest | event-hub | KEEP |  | The guest Event Hub; one Reply button on the cover. |
| `/[slug]/avatar` | guest | event-hub | KEEP |  | Avatar maker for the 3D room. |
| `/[slug]/cached/[key]` | guest | event-hub | KEEP |  | Internal cache render of /[slug]; never addressed directly. |
| `/[slug]/everyone` | guest | event-hub | KEEP |  | Full guest/entourage list; one "Open my invitation" (E8). |
| `/[slug]/find-my-table` | guest | event-hub | FORWARD-ONLY | `/[slug]/find-seat` | Older wayfinding map; find-seat already draws seat, map and path. |
| `/[slug]/find-seat` | guest | event-hub | KEEP |  | Canonical seat finder (keyed + name search, map, door pass). |
| `/[slug]/hub` | guest | event-hub | FORWARD-ONLY | `/[slug]` | Second bar retired 20 Nov; already a stub. |
| `/[slug]/invite` | guest | event-hub | KEEP |  | Branded join link; same JoinFlow as /join/[eventId]. |
| `/[slug]/invite/enter` | guest | event-hub | KEEP |  | Thank-you/shortcut step after a reply. |
| `/[slug]/invite/reply` | guest | event-hub | KEEP |  | The RSVP page. |
| `/[slug]/pabuya` | guest | event-hub | KEEP |  | E-Gifts page; URL keeps retired word "pabuya" (check rename). |
| `/[slug]/print` | guest | event-hub | KEEP |  | A3 keepsake print. |
| `/[slug]/recap` | guest | event-hub | FORWARD-ONLY | `/[slug]` | Recap folded into the story (13 Nov); already forwards. |
| `/[slug]/request` | guest | event-hub | KEEP |  | Requester's pending ticket. |
| `/[slug]/seat` | guest | event-hub | KEEP |  | Printed QR / table-sign resolver (paid); check: tokenless view could forward to find-seat. |
| `/[slug]/venue` | guest | event-hub | KEEP |  | 3D room; light page, Ghost loader, hide avatar door without key. |
| `/[slug]/welcome` | guest | event-hub | KEEP |  | Plus-one's own door. |
| `/claim/[token]` | guest | other | KEEP |  | Alaga claim link; use the shared ErrorState. |
| `/join/[eventId]` | guest | event-hub | KEEP |  | Opaque poster/token join entry. |
| `/join/[eventId]/connect/confirm` | guest | event-hub | KEEP |  | "This invitation is for X" confirm. |
| `/join/[eventId]/set-password` | guest | event-hub | KEEP |  | Optional password step. |
| `/join/[eventId]/success` | guest | event-hub | KEEP |  | "You're in" step. |
| `/join/crew/[token]` | guest | event-hub | KEEP |  | Supplier crew QR landing; use the shared ErrorState. |
| `/live` | guest | event-hub | KEEP |  | Venue TV pairing. |
| `/live/screen` | guest | event-hub | KEEP |  | Paired TV picture. |
| `/panood/cam/[token]` | guest | other | KEEP |  | Camera-operator join link. |
| `/papic/(.)decorate` | guest | papic | KEEP |  | Intercept: same page body risen over My photos. |
| `/papic/(.)pool` | guest | papic | KEEP |  | Intercept: same page body risen over My photos. |
| `/papic/[...rest]` | guest | papic | KEEP |  | Slot-clearing catch-all, renders null. |
| `/papic/claim/[token]` | guest | papic | KEEP |  | Seat claim link. |
| `/papic/decorate` | guest | papic | KEEP |  | Kwento decorator; dead end needs one button (E8). |
| `/papic/demo/[token]` | guest | demo | KEEP |  | QR leg of the Papic demo; expired state needs "Try it again". |
| `/papic/guest` | guest | papic | KEEP |  | Guest camera; dead end needs "Open my invitation" (E8). |
| `/papic/join/[token]` | guest | papic | KEEP |  | Universal-link target for every Papic QR. |
| `/papic/me/[token]` | guest | papic | KEEP |  | Guest's own photos + camera bridge. |
| `/papic/order/[token]` | guest | pay | KEEP |  | Guest's own order, no account. |
| `/papic/pool` | guest | papic | KEEP |  | Everyone's photos; dead end needs one button (E8). |
| `/papic/seat/[token]` | guest | papic | KEEP |  | The one camera, seat mode. |
| `/pay/[reference]` | guest | pay | KEEP |  | The one payment page. |
| `/receipts/[receiptId]` | guest | pay | KEEP |  | Paid receipt slip. |
| `/receipts/order/[orderId]` | guest | pay | KEEP |  | Same slip before payment; forwards once paid. |
| `/receipts/payment/[paymentId]` | guest | pay | KEEP |  | Supplier-payment receipt for hosts. |
| `/samahan/join/[token]` | guest | other | KEEP |  | Group invite accept. |
| `/wall/[eventId]` | guest | event-hub | KEEP |  | Live photo wall. |

## app/host (140 URLs)

| URL | template | lane | verdict | redirect target | reason |
|---|---|---|---|---|---|
| `/dashboard` | app/host | home | KEEP |  | My Home: every account lands here; seg views hold library/people/samahan/year |
| `/dashboard/(.)create-event` | app/host | home | KEEP |  | Intercept: same CreateEventPage inside CreateEventPanel over My Home |
| `/dashboard/[eventId]` | app/host | home | KEEP |  | Today: the event front page (menu "Today") |
| `/dashboard/[eventId]/access-requests` | app/host | team | KEEP |  | Host answers coordinator access asks |
| `/dashboard/[eventId]/activity` | app/host | home | KEEP |  | Activity feed; door from event-dashboard |
| `/dashboard/[eventId]/alaala` | app/host | memories | KEEP |  | Catalog-only "Kept alive" story; no per-event data — check merge into Memories |
| `/dashboard/[eventId]/alaala/assignments` | app/host | memories | KEEP |  | Story assignments |
| `/dashboard/[eventId]/apple-pro` | app/host | home | KEEP |  | App Store shell buy screen; web forwards to Today |
| `/dashboard/[eventId]/budget` | app/host | budget | KEEP |  | Budget, Home page (resolveEventMoney) |
| `/dashboard/[eventId]/checklist` | app/host | schedule | FORWARD-ONLY | `/dashboard/[eventId]/schedule?view=preparation&filter=todo` | 18-line stub; Schedule Preparation is the one list |
| `/dashboard/[eventId]/clearance` | app/host | schedule | KEEP |  | Close out the day (Day-of → After gate) |
| `/dashboard/[eventId]/contracts` | app/host | suppliers | KEEP |  | Supplier contracts list; check merge into Documents |
| `/dashboard/[eventId]/contracts/[contractId]` | app/host | suppliers | KEEP |  | One contract |
| `/dashboard/[eventId]/date-selection` | app/host | home | KEEP |  | Pick your date flow; check overlap with find-date + Settings date row |
| `/dashboard/[eventId]/details` | app/host | settings | KEEP |  | Helper read-only record; couple → Home ⚙ Event settings |
| `/dashboard/[eventId]/details/(.)field/[row]` | app/host | settings | KEEP |  | Intercept: same RecordFieldSlot over the record |
| `/dashboard/[eventId]/details/change` | app/host | settings | FORWARD-ONLY | `/dashboard/[eventId]?settings=1&row=event` | 0 doors; today 2 hops for couples (→details/field/area→settings) |
| `/dashboard/[eventId]/details/field/[row]` | app/host | settings | KEEP |  | Helper field view; couple forwards per row |
| `/dashboard/[eventId]/disputes` | app/host | suppliers | KEEP |  | Open a dispute; doors from booked rows/workspace |
| `/dashboard/[eventId]/documents` | app/host | suppliers | KEEP |  | Aggregates paperwork+contracts+receipts; check merge with /contracts |
| `/dashboard/[eventId]/event-page` | app/host | website | FORWARD-ONLY | `/[slug]` | Owner E7: host Event page door opens guest view; slug lookup keeps page |
| `/dashboard/[eventId]/event-qr` | app/host | guests | KEEP |  | Crew device QR |
| `/dashboard/[eventId]/find-date` | app/host | home | KEEP |  | Renders for coordinators/no-Hub types; couples with Hub → Maker Date |
| `/dashboard/[eventId]/galleries` | app/host | memories | MERGE INTO /dashboard/[eventId]/memories | `/dashboard/[eventId]/memories` | Old After-phase hub; Memories already holds recap/Papic; broken layout |
| `/dashboard/[eventId]/guests` | app/host | guests | KEEP |  | Guests: list · seats · march views (?gview), ⚙ sheet |
| `/dashboard/[eventId]/guests/[guestId]` | app/host | guests | FORWARD-ONLY | `/dashboard/[eventId]/guests?inspect=[guestId]` | Same GuestCard as the ?inspect peek: two homes for one card |
| `/dashboard/[eventId]/guests/checkin` | app/host | guests | KEEP |  | Door check-in desk (roles honest) |
| `/dashboard/[eventId]/guests/claims` | app/host | guests | KEEP |  | Claims queue |
| `/dashboard/[eventId]/guests/import` | app/host | guests | KEEP |  | File import (gated until 19 Dec); cut the future-date promise |
| `/dashboard/[eventId]/guests/invite` | app/host | guests | KEEP |  | Share link + QR (ShareLinkPanel, also on Home first screen) |
| `/dashboard/[eventId]/guests/new` | app/host | guests | MERGE INTO /dashboard/[eventId]/guests | `/dashboard/[eventId]/guests` | Second "add a guest" form beside quick-add-sheet; check field parity |
| `/dashboard/[eventId]/guests/send` | app/host | guests | KEEP |  | Send invites flow |
| `/dashboard/[eventId]/guests/souvenirs` | app/host | guests | KEEP |  | Souvenir desk (from check-in) |
| `/dashboard/[eventId]/guests/tea-ceremony` | app/host | guests | KEEP |  | Only for Chinese-tradition events; drop doors otherwise (owner E5) |
| `/dashboard/[eventId]/guests?gview=seats` | app/host | seating | KEEP |  | Seat plan view of Guests (seat=3d\|map\|list); not a route |
| `/dashboard/[eventId]/hosts` | app/host | team | KEEP |  | Helper-without-guest-list view; couples forward to /guests |
| `/dashboard/[eventId]/invitation` | app/host | website | KEEP |  | Invitations; drop its second logo editor (point to Logo Maker) |
| `/dashboard/[eventId]/invitation/print` | app/host | website | KEEP |  | Print sheet of invitations |
| `/dashboard/[eventId]/launch` | app/host | website | KEEP |  | THE Event Hub Maker: one canonical editor door (menu "Hub") |
| `/dashboard/[eventId]/live` | app/host | studio | KEEP |  | Memory lane / wall console (couple or coordinator) |
| `/dashboard/[eventId]/manpower` | app/host | suppliers | KEEP |  | Day-of crew gigs |
| `/dashboard/[eventId]/memories` | app/host | memories | KEEP |  | Memories tab: this event's gallery |
| `/dashboard/[eventId]/memories/download-all` | app/host | memories | KEEP |  | Zips download |
| `/dashboard/[eventId]/memories/thank-you` | app/host | memories | KEEP |  | Thank-You video maker (moved here R3) |
| `/dashboard/[eventId]/messages` | app/host | messages | KEEP |  | Chats list |
| `/dashboard/[eventId]/messages/(..)vendors/[vendorId]/workspace` | app/host | messages | KEEP |  | Intercept re-exports workspace page over Chats |
| `/dashboard/[eventId]/messages/[threadId]` | app/host | messages | KEEP |  | One chat thread |
| `/dashboard/[eventId]/monogram` | app/host | website | KEEP |  | Logo Maker for no-Hub types; Hub couples → Maker Logo |
| `/dashboard/[eventId]/more` | app/host | home | FORWARD-ONLY | `/dashboard/[eventId]` | Stub; More left the menu 22 Oct |
| `/dashboard/[eventId]/nikah` | app/host | other | KEEP |  | Only for events with that tradition; drop doors otherwise (owner E5) |
| `/dashboard/[eventId]/orders` | app/host | other | KEEP |  | Orders list |
| `/dashboard/[eventId]/orders/[orderId]` | app/host | other | KEEP |  | One order |
| `/dashboard/[eventId]/orders/new` | app/host | other | FORWARD-ONLY | `/dashboard/[eventId]/studio/website-pro` | Stub to Event services |
| `/dashboard/[eventId]/pabuya` | app/host | other | KEEP |  | E-Gifts manager; title says "Pabuya" (word rule) |
| `/dashboard/[eventId]/paperwork` | app/host | schedule | KEEP |  | Government paperwork + traditions |
| `/dashboard/[eventId]/people` | app/host | team | KEEP |  | Who is here: one view over five rosters |
| `/dashboard/[eventId]/plan3d` | app/host | seating | FORWARD-ONLY | `/dashboard/[eventId]/guests?gview=seats&seat=3d` | 20-line stub |
| `/dashboard/[eventId]/prints` | app/host | website | KEEP |  | Prints page (Maker on prints surface) |
| `/dashboard/[eventId]/progress` | app/host | home | FORWARD-ONLY | `/dashboard/[eventId]` | Stub, keeps ?sai |
| `/dashboard/[eventId]/refer` | app/host | home | KEEP |  | Referral page; flag off → Today today (check flag) |
| `/dashboard/[eventId]/schedule` | app/host | schedule | KEEP |  | Run of show + Preparation; Home page |
| `/dashboard/[eventId]/seating` | app/host | seating | FORWARD-ONLY | `/dashboard/[eventId]/guests?gview=seats` | Standalone always forwards; module is imported by Guests |
| `/dashboard/[eventId]/seating/chart` | app/host | seating | KEEP |  | Entrance seating chart print |
| `/dashboard/[eventId]/seating/lab` | app/host | seating | FORWARD-ONLY | `/dashboard/[eventId]/guests?gview=seats&seat=3d` | No door; permanentRedirect; move _components out of lab/ |
| `/dashboard/[eventId]/seating/walkthrough` | app/host | seating | KEEP |  | Walk-in zones; its refusal redirects to /seating (2 hops) — point at Guests seats |
| `/dashboard/[eventId]/sponsors` | app/host | guests | KEEP |  | Sponsors page under Guests |
| `/dashboard/[eventId]/story` | app/host | website | KEEP |  | Story Maker (Post-event story) |
| `/dashboard/[eventId]/studio/[addon]` | app/host | studio | FORWARD-ONLY | `launch \| launch?tool=details&item=logo \| orders \| ?more=services` | Stub map; rsvp/event/editorial/landing-page/monogram/supplies all hop twice |
| `/dashboard/[eventId]/studio/about/[addon]` | app/host | studio | KEEP |  | Add-on detail; retired → Today |
| `/dashboard/[eventId]/studio/guest-columns` | app/host | website | KEEP |  | Custom guest columns (door from Maker) |
| `/dashboard/[eventId]/studio/indoor-blueprint` | app/host | seating | FORWARD-ONLY | `/dashboard/[eventId]/guests?gview=seats&seat=map` | Stub, 0 doors; retire routes.dashboard.addOns.indoorBlueprint |
| `/dashboard/[eventId]/studio/live-studio-control` | app/host | studio | KEEP |  | Live Watch add-on page; rebuild as one lock card |
| `/dashboard/[eventId]/studio/live-studio-control/setup` | app/host | studio | FORWARD-ONLY | `/panood/control/[eventId]` | No door; forwards when flag on, 404 when off |
| `/dashboard/[eventId]/studio/mood-board` | app/host | website | KEEP |  | Mood Board for no-Hub types; Hub couples → Maker item |
| `/dashboard/[eventId]/studio/pakanta` | app/host | studio | KEEP |  | Retired; owners keep it, others → Today (owner 20 Nov) |
| `/dashboard/[eventId]/studio/panood` | app/host | studio | FORWARD-ONLY | `/dashboard/[eventId]/studio/live-studio-control` | Retired Cast page; flag on → Live Watch page (flag off → panood/setup) |
| `/dashboard/[eventId]/studio/panood/broadcast` | app/host | studio | FORWARD-ONLY | `/panood/control/[eventId]` | Flag on: always forwards; old control room is flag-off only |
| `/dashboard/[eventId]/studio/panood/cameras` | app/host | studio | KEEP |  | Flag-off legacy path; only door is broadcast control-room — check |
| `/dashboard/[eventId]/studio/panood/cameras/print` | app/host | studio | KEEP |  | Join cards print; door from /panood/control |
| `/dashboard/[eventId]/studio/panood/setup` | app/host | studio | KEEP |  | YouTube setup; flag-off legacy — check retire when flag permanent |
| `/dashboard/[eventId]/studio/panood/setup/venue-check` | app/host | studio | KEEP |  | Venue check step of setup |
| `/dashboard/[eventId]/studio/papic/crew` | app/host | papic | KEEP |  | Papic crew QR + link |
| `/dashboard/[eventId]/studio/papic/crew/poster` | app/host | papic | KEEP |  | Crew poster |
| `/dashboard/[eventId]/studio/papic/crew/print` | app/host | papic | FORWARD-ONLY | `/dashboard/[eventId]/studio/papic/crew/poster` | 17-line stub, 0 doors |
| `/dashboard/[eventId]/studio/papic/moderation` | app/host | papic | KEEP |  | Photo moderation |
| `/dashboard/[eventId]/studio/papic/recap` | app/host | papic | KEEP |  | Papic recap (also a Memories sheet) |
| `/dashboard/[eventId]/studio/patiktok` | app/host | studio | KEEP |  | Retired; owners keep it, others → Today |
| `/dashboard/[eventId]/studio/patiktok/[templateId]` | app/host | studio | KEEP |  | Retired; owners only |
| `/dashboard/[eventId]/studio/patiktok/booth` | app/host | studio | KEEP |  | Retired; owners only |
| `/dashboard/[eventId]/studio/photo-delivery` | app/host | memories | KEEP |  | Photo delivery release choice |
| `/dashboard/[eventId]/studio/playlist` | app/host | studio | KEEP |  | Playlist; only door is chat tool card — check reachability |
| `/dashboard/[eventId]/studio/save-the-date` | app/host | website | KEEP |  | Save-the-Date builder (film preview); check overlap with Maker STD stage |
| `/dashboard/[eventId]/studio/save-the-date/stamp` | app/host | website | KEEP |  | Wax seal step |
| `/dashboard/[eventId]/studio/setnayan-ai` | app/host | studio | FORWARD-ONLY | `/dashboard/[eventId]/studio/website-pro?add=ai` | No door; permanentRedirect |
| `/dashboard/[eventId]/studio/website-pro` | app/host | studio | KEEP |  | Event services: the one place to buy for an event |
| `/dashboard/[eventId]/vendors` | app/host | suppliers | KEEP |  | Suppliers tab |
| `/dashboard/[eventId]/vendors/[vendorId]` | app/host | suppliers | FORWARD-ONLY | `/dashboard/[eventId]/vendors/[vendorId]/workspace` | 17-line stub |
| `/dashboard/[eventId]/vendors/[vendorId]/review` | app/host | suppliers | KEEP |  | Review a supplier |
| `/dashboard/[eventId]/vendors/[vendorId]/workspace` | app/host | suppliers | KEEP |  | Booked supplier workspace |
| `/dashboard/[eventId]/vendors/categories` | app/host | suppliers | KEEP |  | Find a supplier by category; check overlap with vendors?tab=shortlist&open= |
| `/dashboard/[eventId]/vendors/packages/[bookingId]` | app/host | suppliers | KEEP |  | Booked package detail |
| `/dashboard/[eventId]/website` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch` | Stub |
| `/dashboard/[eventId]/website/colors` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch?open=colors` | Today 2 hops via website/editor |
| `/dashboard/[eventId]/website/editor` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch?stage=<phase>` | Alone it always forwards; module stays (launch imports it) |
| `/dashboard/[eventId]/website/editorial` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/story` | Stub (client redirect) |
| `/dashboard/[eventId]/website/hero-photo` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch?open=hero` | Maker draws the same panel inline; kills Plus/Pro lock contradiction |
| `/dashboard/[eventId]/website/living-hero` | app/host | website | KEEP |  | Boomerang encoder, no inline twin; fix one-plan lock card (E6) |
| `/dashboard/[eventId]/website/our-photos` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch?open=gallery` | Maker row "Photos you add" has the same panel |
| `/dashboard/[eventId]/website/our-story` | app/host | website | KEEP |  | Love Story page for one-person types; two-people Hub couples → Maker item |
| `/dashboard/[eventId]/website/photo-moments` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch?open=photo-moments` | Maker row "Camera cues" has PhotoMomentsPanel |
| `/dashboard/[eventId]/website/privacy` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch?open=visibility` | Maker row "Who can view" has VisibilityPanel; page is a wall of text |
| `/dashboard/[eventId]/website/site-chrome` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch?open=music` | Maker rows music + hero-video draw the same panels |
| `/dashboard/[eventId]/website/special-message` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch?open=special-message` | Today 2 hops via website/editor |
| `/dashboard/[eventId]/website/stories` | app/host | website | KEEP |  | Choose supplier stories on the Hub; unique job |
| `/dashboard/[eventId]/website/what-to-bring` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch?open=what-to-bring` | Today 2 hops via website/editor |
| `/dashboard/[eventId]/website/widgets` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch?open=sections-order` | Maker rows open-browse/backdrop/details/sections-order draw it inline |
| `/dashboard/api-keys` | app/host | settings | FORWARD-ONLY | `/dashboard` | No door, permanentRedirect only; no public API in V1 |
| `/dashboard/billing` | app/host | settings | KEEP |  | Billing & receipts, account menu row |
| `/dashboard/create-event` | app/host | home | KEEP |  | Create an event; full-page twin of the intercept (refresh/deep link) |
| `/dashboard/creator` | app/host | settings | KEEP |  | Creator profile form; own job |
| `/dashboard/library` | app/host | memories | FORWARD-ONLY | `/dashboard?seg=memories` | Stub: forwardToHome(memories) keeps query |
| `/dashboard/life-flash` | app/host | memories | KEEP |  | Life-Flash, own product page |
| `/dashboard/notifications` | app/host | home | KEEP |  | Bell "View all" list |
| `/dashboard/people` | app/host | team | FORWARD-ONLY | `/dashboard?seg=people` | Stub: forwardToHome(people) |
| `/dashboard/people/[dependentId]` | app/host | team | KEEP |  | A loved one's own page |
| `/dashboard/profile` | app/host | settings | KEEP |  | Profile & settings |
| `/dashboard/samahan` | app/host | team | FORWARD-ONLY | `/dashboard?seg=people&view=samahan` | Stub; fix rail-active.ts data:href to link the target |
| `/dashboard/samahan/[communityId]` | app/host | team | KEEP |  | One group (Usapan/Members/Events) |
| `/dashboard/samahan/new` | app/host | team | KEEP |  | New group form; fix empty-state "+ New" door to reach it |
| `/dashboard/search` | app/host | home | KEEP |  | Shell results page for ?q=; empty q forwards to Discover |
| `/dashboard/year` | app/host | home | FORWARD-ONLY | `/dashboard?seg=events#worth-planning` | Stub, 0 doors |
| `/dashboard?hub=1` | app/host | home | KEEP |  | Same My Home template, view param only (not a route) |
| `/host/accept/[token]` | app/host | team | KEEP |  | Co-host invite door; fix terminal states (no 404) |
| `/panood/control/[eventId]` | app/host | studio | KEEP |  | Live Watch controller (one unified) |
| `/panood/program/[eventId]` | app/host | studio | KEEP |  | OBS program output |
| `/proposals/[publicId]` | app/host | suppliers | KEEP |  | Shared proposal for both parties |
| `/site-editor/[eventId]` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch` | Legacy; today 2 hops via website/editor |
| `/site-editor/[eventId]/editorial` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch` | Legacy, 0 doors, 2 hops today |
| `/site-editor/[eventId]/event` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch` | Legacy, 0 doors, 2 hops (131 s crawl) |
| `/site-editor/[eventId]/rsvp` | app/host | website | FORWARD-ONLY | `/dashboard/[eventId]/launch` | Legacy, 0 doors, 2 hops; RSVP item now Guests ⚙ |

## supplier (105 URLs)

| URL | template | lane | verdict | redirect target | reason |
|---|---|---|---|---|---|
| `/open-shop` | supplier | onboarding | KEEP |  | The one sign-up door; fix one main button and raw select. |
| `/open-shop/invite` | supplier | onboarding | KEEP |  | Door C closing step; Later and Done land the same place: keep Done. |
| `/open-shop/logo` | supplier | onboarding | KEEP |  | Step 2 logo and cover after the shop opens; frame-step is hand modal. |
| `/vendor-dashboard` | supplier | home | KEEP |  | Today: the supplier's first tab. |
| `/vendor-dashboard  (@rise/page.tsx)` | supplier | home | KEEP |  | Parallel-slot clearer (returns null); required by the @rise pattern. |
| `/vendor-dashboard/(.)profile` | supplier | shop | KEEP |  | Intercept twin: avatar row rises over the page; re-exports profile/page. |
| `/vendor-dashboard/(.)services/[serviceId]` | supplier | services | KEEP |  | Intercept twin: card maker rises over Service cards. |
| `/vendor-dashboard/(.)services/new` | supplier | services | KEEP |  | Intercept twin of the new-card maker. |
| `/vendor-dashboard/(.)services/new/[category]` | supplier | services | KEEP |  | Intercept twin of the category maker. |
| `/vendor-dashboard/(.)settings` | supplier | settings | KEEP |  | Intercept twin: avatar row rises over the page; re-exports settings/page. |
| `/vendor-dashboard/(.)subscription` | supplier | plan | KEEP |  | Intercept twin: avatar row rises over the page; re-exports subscription/page. |
| `/vendor-dashboard/(.)team` | supplier | team | KEEP |  | Intercept twin: avatar row rises over the page; re-exports team/page. |
| `/vendor-dashboard/(.)theft-watch` | supplier | shop | KEEP |  | Intercept twin: avatar row rises over the page; re-exports theft-watch/page. |
| `/vendor-dashboard/(.)track-record` | supplier | shop | KEEP |  | Intercept twin: avatar row rises over the page; re-exports track-record/page. |
| `/vendor-dashboard/(.)website` | supplier | shop | KEEP |  | Intercept twin: avatar row rises over the page; re-exports website/page. |
| `/vendor-dashboard/[...rest]` | supplier | other | KEEP |  | Null slot-clearer for the @rise pop-up slot (pop-up route). |
| `/vendor-dashboard/[...rest]  (@rise)` | supplier | other | KEEP |  | Catch-all slot clearer (returns null); required. |
| `/vendor-dashboard/activities` | supplier | on-the-day | KEEP |  | Emcee segments library; sibling of lines and repertoire by design. |
| `/vendor-dashboard/attributes` | supplier | services | KEEP |  | Per-category traits; reached from card maker; old design (raw select). |
| `/vendor-dashboard/booking-fees` | supplier | money | KEEP |  | Billing and receipts list; title repeated on the filter row. |
| `/vendor-dashboard/booking-fees/[orderId]` | supplier | money | KEEP |  | Pay page for one fee order. |
| `/vendor-dashboard/bookings` | supplier | customers | FORWARD-ONLY | `/vendor-dashboard/customers?tab=bookings&seg=money#bookings` | Stub already; repoint 2 notification links; folder keeps live surface.tsx. |
| `/vendor-dashboard/branches` | supplier | shop | FORWARD-ONLY | `/vendor-dashboard/profile#where` | Stub already; its loading.tsx flashes a list first: delete that. |
| `/vendor-dashboard/calendar` | supplier | customers | FORWARD-ONLY | `/vendor-dashboard/customers?tab=calendar#calendar` | No page file; middleware forward; upcoming-schedule door still links it. |
| `/vendor-dashboard/calendar/[date]` | supplier | customers | FORWARD-ONLY | `/vendor-dashboard/customers?seg=dates&day=<date>` | Unflagged stub; calendar action redirects into it (2 hops). |
| `/vendor-dashboard/clients` | supplier | customers | FORWARD-ONLY | `/vendor-dashboard/customers?tab=clients` | Stub already; client card, challenge-photos and an email still point here. |
| `/vendor-dashboard/clients/[eventId]` | supplier | customers | KEEP |  | The client card; biggest old-design page; also drawn over Clients and Chats. |
| `/vendor-dashboard/clients/[eventId]/challenge-photos` | supplier | customers | KEEP |  | Papic challenge photos, behind its flag; its gate redirect hits the /clients stub. |
| `/vendor-dashboard/clients/[eventId]/cocktail` | supplier | customers | KEEP |  | Booked supplier edits the cocktail area; one door from the card. |
| `/vendor-dashboard/clients/[eventId]/editorial-media` | supplier | customers | KEEP |  | Recommended pick uploads day-of media; masthead wrongly says 'Upload a contract' (check). |
| `/vendor-dashboard/clients/[eventId]/mood-board` | supplier | customers | KEEP |  | Read-only couple mood board for booked suppliers. |
| `/vendor-dashboard/clients/[eventId]/production-sheet` | supplier | customers | KEEP |  | Caterer production sheet from live RSVP counts. |
| `/vendor-dashboard/clients/[eventId]/seat-plan` | supplier | customers | KEEP |  | Read-only published floor plan for floor suppliers. |
| `/vendor-dashboard/clients/[eventId]/their-event/[part]` | supplier | customers | KEEP |  | One part of the couple's event, opened alone from chat. |
| `/vendor-dashboard/collections` | supplier | shop | KEEP |  | Portfolio tab; /vendor-dashboard/portfolio already forwards here. |
| `/vendor-dashboard/collections/albums` | supplier | shop | KEEP |  | Albums by booked event; overlaps services/their-work (check). |
| `/vendor-dashboard/contracts` | supplier | customers | FORWARD-ONLY | `/vendor-dashboard/customers?tab=contracts#customer-tools` | Stub already; no live door; folder keeps surface.tsx and actions. |
| `/vendor-dashboard/contracts/[contractId]` | supplier | customers | KEEP |  | One contract, November look. |
| `/vendor-dashboard/contracts/new` | supplier | customers | KEEP |  | Upload a contract. |
| `/vendor-dashboard/creators` | supplier | shop | KEEP |  | Creator discounts tool; filter hidden behind sort icon. |
| `/vendor-dashboard/customers` | supplier | customers | KEEP |  | Clients tab hub: Events, Dates, Money. |
| `/vendor-dashboard/customers  (@client/page.tsx)` | supplier | customers | KEEP |  | Empty default of the @client slot (returns null). |
| `/vendor-dashboard/customers/(..)clients/[eventId]` | supplier | customers | KEEP |  | Intercept twin: client card over the Clients list. |
| `/vendor-dashboard/deep-search` | supplier | shop | KEEP |  | Monthly web research on own shop, included in paid plans. |
| `/vendor-dashboard/demand` | supplier | shop | FORWARD-ONLY | `/vendor-dashboard/shop/business` | Unflagged stub; no live door, only nav-registry slot. |
| `/vendor-dashboard/disputes` | supplier | customers | KEEP |  | Contest disputes before they touch the rating. |
| `/vendor-dashboard/earnings` | supplier | money | FORWARD-ONLY | `/vendor-dashboard/customers?seg=money#payday` | Stub already; payout notification still links here: repoint. |
| `/vendor-dashboard/events` | supplier | on-the-day | FORWARD-ONLY | `/vendor-dashboard/on-the-day` | Stub already; no live door. |
| `/vendor-dashboard/funnel` | supplier | shop | FORWARD-ONLY | `/vendor-dashboard/shop/business` | Chain: forwards to /performance stub, which forwards again. Point straight. |
| `/vendor-dashboard/help` | supplier | settings | FORWARD-ONLY | `/vendor-dashboard/settings?help=1` | Stub already; SETTINGS_HELP_HREF still names it. |
| `/vendor-dashboard/invite` | supplier | customers | KEEP |  | Booked and Crew QR codes; bare address hops to /shop/qrs/shortlist. |
| `/vendor-dashboard/lines` | supplier | on-the-day | KEEP |  | Emcee script library; door from client card script tab. |
| `/vendor-dashboard/locked-qr` | supplier | customers | FORWARD-ONLY | `/vendor-dashboard/invite?mode=locked&ledger=1#issued` | Stub already; no live door. |
| `/vendor-dashboard/manpower` | supplier | other | KEEP |  | Owner: kept by address, no door; a tool row still links (check). |
| `/vendor-dashboard/messages` | supplier | messages | KEEP |  | The supplier's chats, full screen. |
| `/vendor-dashboard/messages/(..)clients/[eventId]` | supplier | messages | KEEP |  | Intercept twin: client card over the chat list. |
| `/vendor-dashboard/messages/[threadId]` | supplier | messages | KEEP |  | One chat; quote maker crammed in thread (fix, not merge). |
| `/vendor-dashboard/moodboard-library` | supplier | shop | KEEP |  | Stylist inspiration library, trade-gated. |
| `/vendor-dashboard/more` | supplier | settings | FORWARD-ONLY | `/vendor-dashboard/settings` | Stub already; no live door; routes.ts more() unused. |
| `/vendor-dashboard/notifications` | supplier | settings | KEEP |  | Recent notifications; one failed read repeats per row. |
| `/vendor-dashboard/on-the-day` | supplier | on-the-day | KEEP |  | The event hub: set up each booked event. |
| `/vendor-dashboard/on-the-day/live/[eventId]` | supplier | on-the-day | KEEP |  | Day-of console. |
| `/vendor-dashboard/on-the-day/live/[eventId]/papic` | supplier | on-the-day | KEEP |  | Supplier Papic and the event album. |
| `/vendor-dashboard/packages` | supplier | services | KEEP |  | Bundles list behind its flag; door Service cards ⚙ Bundles. |
| `/vendor-dashboard/packages/[packageId]` | supplier | services | KEEP |  | Bundle maker (new and edit in one). |
| `/vendor-dashboard/partnerships` | supplier | shop | KEEP |  | Trusted partners. |
| `/vendor-dashboard/payday` | supplier | money | FORWARD-ONLY | `/vendor-dashboard/customers?…#payday` | No page file; middleware forward. |
| `/vendor-dashboard/payment-options` | supplier | money | FORWARD-ONLY | `/vendor-dashboard/profile#pay` | Stub already; no live door; folder keeps surface and actions. |
| `/vendor-dashboard/performance` | supplier | shop | FORWARD-ONLY | `/vendor-dashboard/shop/business` | Unflagged stub; also target of /funnel legacy forward (1 hop each). |
| `/vendor-dashboard/portfolio` | supplier | shop | FORWARD-ONLY | `/vendor-dashboard/collections` | No page file; already forwarded (temporary 307): make permanent. |
| `/vendor-dashboard/profile` | supplier | shop | KEEP |  | Your details; /verify, /payment-options, /branches land in its folds. |
| `/vendor-dashboard/proposals` | supplier | customers | FORWARD-ONLY | `/vendor-dashboard/customers?tab=proposals#customer-tools` | Stub already; its own actions redirect into it 7 times: repoint. |
| `/vendor-dashboard/real-stories` | supplier | shop | FORWARD-ONLY | `/vendor-dashboard` | Real Stories retired; promote comment says #share instead (check). |
| `/vendor-dashboard/recaps` | supplier | shop | FORWARD-ONLY | `/vendor-dashboard/shop/promote#share` | Stub already; no live door. |
| `/vendor-dashboard/recommendations` | supplier | shop | KEEP |  | Add-ons to recommend to couples. |
| `/vendor-dashboard/repertoire` | supplier | on-the-day | KEEP |  | Band set list; many doors incl. song desk. |
| `/vendor-dashboard/reviews` | supplier | shop | FORWARD-ONLY | `/vendor-dashboard/website#reviews` | No page file; middleware forward. |
| `/vendor-dashboard/services` | supplier | services | KEEP |  | Service cards tab. |
| `/vendor-dashboard/services/[serviceId]` | supplier | services | KEEP |  | Edit one card in the one maker. |
| `/vendor-dashboard/services/new` | supplier | services | KEEP |  | Door to the same maker for a new card. |
| `/vendor-dashboard/services/new/[category]` | supplier | services | KEEP |  | Same maker, kind already picked. |
| `/vendor-dashboard/services/requests` | supplier | services | KEEP |  | Your trade requests list. |
| `/vendor-dashboard/services/requests/[requestId]` | supplier | services | KEEP |  | One request and Setnayan's note. |
| `/vendor-dashboard/services/requests/new` | supplier | services | FORWARD-ONLY | `/vendor-dashboard/services/new (Tell-us params)` | Unflagged stub; two lib constants still link here: repoint. |
| `/vendor-dashboard/services/their-work` | supplier | services | KEEP |  | Event albums naming the cards booked; overlaps collections/albums (check). |
| `/vendor-dashboard/settings` | supplier | settings | KEEP |  | Settings list from the avatar. |
| `/vendor-dashboard/shop` | supplier | shop | KEEP |  | Shop tab: the public page edited in place. |
| `/vendor-dashboard/shop/badges` | supplier | shop | KEEP |  | Every badge and its ladder. |
| `/vendor-dashboard/shop/business` | supplier | shop | KEEP |  | The one analytics carousel; /performance and /demand land here. |
| `/vendor-dashboard/shop/promote` | supplier | shop | KEEP |  | My QRs, prints, gifts, share your work. |
| `/vendor-dashboard/shop/qrs` | supplier | shop | FORWARD-ONLY | `/vendor-dashboard/shop/promote#my-qrs` | Unflagged stub; MY_QRS_HREF names it, so /shop/qrs/[code] hops twice. |
| `/vendor-dashboard/shop/qrs/[code]` | supplier | shop | KEEP |  | One QR code's own page. |
| `/vendor-dashboard/shop/store` | supplier | shop | KEEP |  | Toolkit store: tools, graphs, badges. |
| `/vendor-dashboard/shop/store/[shelf]` | supplier | shop | KEEP |  | One shelf; badges shelf forwards to /shop/badges. |
| `/vendor-dashboard/shop/store/[shelf]/[item]` | supplier | shop | KEEP |  | One store item. |
| `/vendor-dashboard/spaces` | supplier | shop | KEEP |  | Halls, rooms and rentals; upload says 'saved' too early. |
| `/vendor-dashboard/subscription` | supplier | plan | KEEP |  | Plan hub; same screen as Shop ⚙ Plan fold. |
| `/vendor-dashboard/tax-documents` | supplier | money | FORWARD-ONLY | `/vendor-dashboard` | No page file; middleware forward. |
| `/vendor-dashboard/team` | supplier | team | KEEP |  | Shop team (Shop, Branch, Account Manager); no accept step yet. |
| `/vendor-dashboard/team/roles` | supplier | team | FORWARD-ONLY | `/vendor-dashboard/team?section=roles` | Stub already; zero doors; folder keeps roles-form.tsx. |
| `/vendor-dashboard/team/roles/inquiries` | supplier | team | FORWARD-ONLY | `/vendor-dashboard/team?section=inquiries` | Stub already; zero doors. |
| `/vendor-dashboard/theft-watch` | supplier | shop | KEEP |  | Portfolio theft reports. |
| `/vendor-dashboard/track-record` | supplier | shop | KEEP |  | Reputation by event type; door from Shop › Business. |
| `/vendor-dashboard/verify` | supplier | shop | FORWARD-ONLY | `/vendor-dashboard/profile#docs` | Stub already; five live doors still point here: repoint. |
| `/vendor-dashboard/website` | supplier | shop | KEEP |  | Your page editor (draft, one Apply); reviews anchor lives here. |

## admin (128 URLs)

| URL | template | lane | verdict | redirect target | reason |
|---|---|---|---|---|---|
| `/admin` | admin | work | KEEP |  | Focus home; the one ask box + what needs you. |
| `/admin/account-deletions` | admin | work | FORWARD-ONLY | `/admin/work?view=account-deletions` | Already forwards; body is the Work view (keep file as body). |
| `/admin/accounts` | admin | people | KEEP |  | Look up · Who ▾ (people, shops, events, venues, demo). |
| `/admin/addons` | admin | money | FORWARD-ONLY | `/admin/pricing` | Pure redirect stub. |
| `/admin/admin-log` | admin | setup | KEEP |  | Team ▾ Admin log; the only audit trail. |
| `/admin/app-performance` | admin | insights | KEEP |  | Insights landing + View ▾; drop the cockpit stacked under the landing. |
| `/admin/app-performance?tab=offline` | admin | problems | KEEP |  | check: 'Scaffolded for pilot' — hide until the daemon is live. |
| `/admin/approvals` | admin | work | FORWARD-ONLY | `/admin/work?view=approvals` | Forwards; body is Work view. Also mounted by directory?show=needs-decision (drop that). |
| `/admin/ask` | admin | setup | MERGE INTO /admin/help/guides | `/admin/help/guides` | Second Help in the avatar; cheat sheet becomes a section of Team help. |
| `/admin/background-videos` | admin | content | FORWARD-ONLY | `/admin/studio?tab=background-videos` | Forwards; body mounted as Studio view. |
| `/admin/booking-fees` | admin | money | FORWARD-ONLY | `/admin/payments?view=fees` | Forwards; body is To approve · Fees owed. |
| `/admin/brain` | admin | catalogue | FORWARD-ONLY | `/admin/ugat?tab=brain` | Pure redirect stub. |
| `/admin/budget-planner` | admin | catalogue | KEEP |  | Services ▾ Budget benchmarks; only editor of the benchmarks. |
| `/admin/business` | admin | setup | KEEP |  | Setup · Business, keys & privacy (6 views). |
| `/admin/catalogue` | admin | catalogue | KEEP |  | Catalogue tab landing. |
| `/admin/categories` | admin | catalogue | KEEP |  | Services ▾ categories, event types, religions, hub tools. |
| `/admin/categories/requests` | admin | catalogue | KEEP |  | Services ▾ Requests queue. |
| `/admin/categories/requests/[requestId]` | admin | catalogue | KEEP |  | Open-one request decision page. |
| `/admin/chat-flags` | admin | work | FORWARD-ONLY | `/admin/work?view=chat-flags` | Forwards; body is Work view. |
| `/admin/colours` | admin | setup | FORWARD-ONLY | `/admin/switches?view=colours` | Forwards; body is Switches view. |
| `/admin/completions` | admin | work | FORWARD-ONLY | `/admin/work?view=completions` | Forwards; body is Work view. |
| `/admin/compliance` | admin | setup | FORWARD-ONLY | `/admin/business` | Pure redirect stub. |
| `/admin/compliance/data-sheet` | admin | setup | FORWARD-ONLY | `/admin/business?view=data-sheet` | Forwards; print body mounted as Business view. |
| `/admin/connection-logs` | admin | problems | FORWARD-ONLY | `/admin/app-performance?tab=connection-logs` | Pure redirect stub. |
| `/admin/corrections` | admin | work | FORWARD-ONLY | `/admin/work?view=corrections` | Forwards; body is Work view. |
| `/admin/data-privacy` | admin | setup | FORWARD-ONLY | `/admin/business?view=privacy` | Forwards; body is Business view. |
| `/admin/demand` | admin | insights | FORWARD-ONLY | `/admin/app-performance?tab=demand` | Forwards; body is Insights view. |
| `/admin/demo-vendors` | admin | people | FORWARD-ONLY | `/admin/accounts?tab=demo-vendors` | Pure redirect stub ('vendor' URL). |
| `/admin/demo-vendors/inquiries` | admin | work | FORWARD-ONLY | `/admin/help?view=demo-inquiries` | Forwards; body is Messages · From ▾ view. |
| `/admin/demo-vendors/inquiries/[threadId]` | admin | work | KEEP |  | Open-one demo inquiry thread. |
| `/admin/directory` | admin | people | KEEP |  | People landing; drop Show 'To verify/Documents/Needs my decision' (duplicate homes). |
| `/admin/discount-codes` | admin | money | FORWARD-ONLY | `/admin/offers?view=discount-codes` | Stub never runs (middleware first); its Studio target is stale. |
| `/admin/discount-codes/[id]/edit` | admin | money | KEEP |  | Open-one voucher edit; fix Cancel href (old Studio address). |
| `/admin/discount-codes/new` | admin | money | KEEP |  | Open-one voucher create; Cancel → Offers view, not Studio. |
| `/admin/disputes` | admin | work | FORWARD-ONLY | `/admin/work?view=disputes` | Forwards; body is Work view. |
| `/admin/editorial-review` | admin | work | FORWARD-ONLY | `/admin/work?view=editorial` | Forwards; body is Work view. |
| `/admin/editorial-review/[editorialId]` | admin | work | KEEP |  | Open-one editorial review. |
| `/admin/email-delivery` | admin | setup | FORWARD-ONLY | `/admin/switches?view=email` | Forwards; body is Switches view. |
| `/admin/event-deletions` | admin | work | FORWARD-ONLY | `/admin/work?view=event-removals` | Forwards; body is Work view. |
| `/admin/events` | admin | people | FORWARD-ONLY | `/admin/accounts?tab=events` | Pure redirect stub. |
| `/admin/events/[eventId]` | admin | people | KEEP |  | Event record; force-delete moves here under Account actions ▾. |
| `/admin/force-majeure` | admin | work | FORWARD-ONLY | `/admin/work?view=force-majeure` | Forwards; body is Work view (inner links still use old address). |
| `/admin/force-majeure/[flagId]` | admin | work | KEEP |  | Open-one case; 6 Apply buttons → one Outcome ▾ + confirm. |
| `/admin/founder-seats` | admin | money | FORWARD-ONLY | `/admin/offers?view=founder-seats` | Forwards; body is Offers view. |
| `/admin/fraud` | admin | work | FORWARD-ONLY | `/admin/work?view=fraud` | Forwards; body is Work view. |
| `/admin/funnels` | admin | insights | FORWARD-ONLY | `/admin/app-performance?tab=funnels` | Pure redirect stub. |
| `/admin/gifts` | admin | money | FORWARD-ONLY | `/admin/offers?view=gifts` | Forwards; body is Offers view (split by view later). |
| `/admin/growth` | admin | insights | FORWARD-ONLY | `/admin/app-performance?tab=growth` | Pure redirect stub. |
| `/admin/help` | admin | work | KEEP |  | Messages · From ▾ (help + demo inquiries). |
| `/admin/help/guides` | admin | setup | KEEP |  | Team help; absorbs the 'What can I ask?' sheet. Not in admin-pages (check). |
| `/admin/hub-music` | admin | content | FORWARD-ONLY | `/admin/studio?tab=hub-music` | Forwards; body mounted as Studio view. |
| `/admin/insights` | admin | insights | FORWARD-ONLY | `/admin/app-performance` | Pure redirect stub. |
| `/admin/integrations` | admin | setup | FORWARD-ONLY | `/admin/business?view=integrations` | Forwards; delete its AI-paywall form (Switches owns that switch). |
| `/admin/integrity-watch` | admin | work | FORWARD-ONLY | `/admin/work?view=integrity` | Forwards; body is Work view. |
| `/admin/intelligence` | admin | insights | FORWARD-ONLY | `/admin/app-performance?tab=intelligence` | Pure redirect stub. |
| `/admin/journal-spotlights` | admin | content | FORWARD-ONLY | `/admin/studio?tab=journal-spotlights` | Pure redirect stub (rename view to Articles). |
| `/admin/launch-offer` | admin | money | FORWARD-ONLY | `/admin/offers` | Forwards; body is Offers · Launch offer. |
| `/admin/live-studio-channels` | admin | setup | FORWARD-ONLY | `/admin/switches?view=live-watch` | Forwards; flag-dark body (notFound) mounted as Switches view. |
| `/admin/menus` | admin | catalogue | FORWARD-ONLY | `/admin/ugat?tab=menus` | Pure redirect stub. |
| `/admin/money` | admin | money | KEEP |  | Money landing + Records · Show ▾. |
| `/admin/moodboard-library` | admin | content | FORWARD-ONLY | `/admin/studio?tab=moodboard-library` | Pure redirect stub. |
| `/admin/more` | admin | other | FORWARD-ONLY | `/admin/work?view=all` | Body never renders (middleware forwards); 'All surfaces' copies the old menu. |
| `/admin/notifications` | admin | setup | FORWARD-ONLY | `/admin/switches?view=email` | Chain today (→ email-delivery → switches); point straight at the view. |
| `/admin/npc-readiness` | admin | setup | FORWARD-ONLY | `/admin/business?view=privacy&tab=checklist` | Chain today (→ data-privacy → business); point straight at the view. |
| `/admin/offers` | admin | money | KEEP |  | Offers & gifts · What ▾ (6 views). |
| `/admin/offline` | admin | problems | FORWARD-ONLY | `/admin/app-performance?tab=offline` | Pure redirect stub. |
| `/admin/onboarding` | admin | catalogue | FORWARD-ONLY | `/admin/ugat?tab=onboarding` | Pure redirect stub. |
| `/admin/operations-hiring` | admin | insights | FORWARD-ONLY | `/admin/app-performance?tab=operations` | Pure redirect stub. |
| `/admin/pakanta` | admin | work | FORWARD-ONLY | `/admin/work?view=music-maker` | Forwards; body is Work view (product retired, check). |
| `/admin/papic-storage` | admin | insights | FORWARD-ONLY | `/admin/app-performance?tab=papic-storage` | Forwards; body is Insights · Costs view. |
| `/admin/patiktok` | admin | content | FORWARD-ONLY | `/admin/studio?tab=patiktok` | Pure redirect stub (product retired, check view). |
| `/admin/pax-changes` | admin | work | FORWARD-ONLY | `/admin/work?view=pax-changes` | Forwards; read-only trail in Work (check: belongs in Records?). |
| `/admin/payment-options` | admin | money | FORWARD-ONLY | `/admin/payments?view=payment-options` | Forwards; body is To approve view. |
| `/admin/payments` | admin | money | KEEP |  | To approve · What ▾; drop in-page 3-pill row. |
| `/admin/payments/supplier-refunds` | admin | money | FORWARD-ONLY | `/admin/payments?view=refunds` | Forwards; body is To approve · Refunds. |
| `/admin/payouts` | admin | money | FORWARD-ONLY | `/admin/payments?view=payouts` | Forwards; body is To approve · Payouts. |
| `/admin/price-bands` | admin | money | FORWARD-ONLY | `/admin/pricing?tab=price-bands` | Pure redirect stub. |
| `/admin/pricing` | admin | money | KEEP |  | Prices · What ▾; the one catalogue price editor. |
| `/admin/queues` | admin | work | FORWARD-ONLY | `/admin/work?view=all` | Stub never runs (middleware first) and targets the landing. |
| `/admin/real-stories` | admin | content | FORWARD-ONLY | `/admin/studio?tab=real-stories` | Pure redirect stub. |
| `/admin/recaps` | admin | content | FORWARD-ONLY | `/admin/studio?tab=recaps` | Pure redirect stub. |
| `/admin/receipts` | admin | money | FORWARD-ONLY | `/admin/money?view=receipts` | Forwards; body is Records view. |
| `/admin/referrals` | admin | money | FORWARD-ONLY | `/admin/offers?view=referrals` | Stub never runs (middleware first); its Studio target is stale. |
| `/admin/repost-watch` | admin | work | FORWARD-ONLY | `/admin/work?view=repost` | Forwards; body is Work view. |
| `/admin/reveal-studio` | admin | content | FORWARD-ONLY | `/admin/studio?tab=reveal-studio` | Pure redirect stub. |
| `/admin/reviews` | admin | work | FORWARD-ONLY | `/admin/work?view=reviews` | Forwards; body is Work view. |
| `/admin/search-memory` | admin | catalogue | FORWARD-ONLY | `/admin/ugat?tab=search` | Forwards; body is Finds · Search view. |
| `/admin/secrets` | admin | setup | FORWARD-ONLY | `/admin/business?view=secrets` | Forwards; body not audited (read denied) — check. |
| `/admin/seo` | admin | insights | FORWARD-ONLY | `/admin/app-performance?tab=seo` | Pure redirect stub. |
| `/admin/settings` | admin | setup | FORWARD-ONLY | `/admin/business` | Stub; its ?tab=notifications branch chains via email-delivery — fix. |
| `/admin/settings/demo-mode` | admin | setup | FORWARD-ONLY | `/admin/switches#demo-mode` | Pure redirect stub. |
| `/admin/settings/payment-methods` | admin | setup | FORWARD-ONLY | `/admin/business?view=accounts` | Forwards; body is Receiving accounts view. |
| `/admin/social-queue` | admin | content | FORWARD-ONLY | `/admin/studio?tab=social-queue` | Pure redirect stub. |
| `/admin/songs` | admin | content | FORWARD-ONLY | `/admin/studio?tab=songs` | Pure redirect stub. |
| `/admin/spotlight-awards` | admin | money | FORWARD-ONLY | `/admin/offers?view=badges` | Stub never runs (middleware first); its Studio target is stale. |
| `/admin/studio` | admin | content | KEEP |  | Studio · What ▾; delete its own 13-item rail. |
| `/admin/studio?tab=discount-codes` | admin | money | FORWARD-ONLY | `/admin/offers?view=discount-codes` | Studio code redirect; old ⌘K menu still links here. |
| `/admin/studio?tab=fabric-types` | admin | content | KEEP |  | Reachable only from Studio's own rail; add to What ▾ before rail goes. |
| `/admin/studio?tab=makers` | admin | content | KEEP |  | Reachable only from Studio's own rail; add to What ▾ before rail goes. |
| `/admin/studio?tab=patiktok` | admin | content | KEEP |  | check: Patiktok retired 20 Nov, 0 buyers; candidate to drop from What ▾. |
| `/admin/studio?tab=referrals` | admin | money | FORWARD-ONLY | `/admin/offers?view=referrals` | Studio code redirect; old ⌘K menu still links here. |
| `/admin/studio?tab=spotlight-awards` | admin | money | FORWARD-ONLY | `/admin/offers?view=badges` | Studio code redirect; old ⌘K menu still links here. |
| `/admin/subscriptions` | admin | money | FORWARD-ONLY | `/admin/payments?view=subscriptions` | Forwards; body is To approve view. |
| `/admin/switches` | admin | setup | KEEP |  | Setup · Switches & delivery; sole owner of for-everyone switches. |
| `/admin/team` | admin | setup | KEEP |  | Setup · Team & permissions. |
| `/admin/ugat` | admin | catalogue | KEEP |  | How the app finds things · What ▾; drop the 4-tab strip. |
| `/admin/ugat/map` | admin | catalogue | KEEP |  | Entity map console (check: 'Screens map' view claims it too). |
| `/admin/ugat?tab=brain` | admin | catalogue | KEEP |  | check: label 'AI brain (old)'; remove Coming-soon tabs, failed read shows 0. |
| `/admin/user-reports` | admin | work | FORWARD-ONLY | `/admin/work?view=user-reports` | Forwards; body is Work view. |
| `/admin/users` | admin | people | FORWARD-ONLY | `/admin/accounts?tab=users` | Pure redirect stub. |
| `/admin/users/[userId]` | admin | people | KEEP |  | Person record; dangers into one Account actions ▾ (owner E10). |
| `/admin/vendor-partnerships` | admin | people | KEEP |  | Ties · Show ▾ ('vendor' only in the URL). |
| `/admin/vendor-recommendations` | admin | people | FORWARD-ONLY | `/admin/vendor-partnerships?view=recommendations` | Forwards; body is Ties view. |
| `/admin/vendors` | admin | people | FORWARD-ONLY | `/admin/accounts?tab=vendors` | Pure redirect stub. |
| `/admin/vendors/[vendorProfileId]` | admin | people | KEEP |  | Supplier record; one main button, dangers under Account actions ▾. |
| `/admin/vendors/[vendorProfileId]/edit` | admin | people | KEEP |  | Edit an unclaimed shop; only editor for it. |
| `/admin/vendors/[vendorProfileId]/plan` | admin | people | KEEP |  | Tier change form (check: could become a Change plan sheet). |
| `/admin/vendors/[vendorProfileId]/team` | admin | people | KEEP |  | Shop team members (read). |
| `/admin/vendors/verification` | admin | people | FORWARD-ONLY | `/admin/verify` | next.config redirect; no page file. Fine as is. |
| `/admin/venues` | admin | people | FORWARD-ONLY | `/admin/accounts?tab=venues` | Pure redirect stub. |
| `/admin/venues/[id]` | admin | people | KEEP |  | Venue edit (same VenueForm as new). |
| `/admin/venues/new` | admin | people | KEEP |  | Venue create; People ＋ button. |
| `/admin/verification-docs` | admin | people | KEEP |  | Papers ▾ ID documents; drop its directory Show copy. |
| `/admin/verify` | admin | people | KEEP |  | Papers · Three papers; /admin/vendors/verification already forwards here. |
| `/admin/website` | admin | content | FORWARD-ONLY | `/admin/studio?tab=website` | Pure redirect stub. |
| `/admin/website-media` | admin | content | FORWARD-ONLY | `/admin/studio?tab=website-media` | Forwards; body mounted as Studio view. |
| `/admin/work` | admin | work | KEEP |  | Work landing + Queue · Kind ▾ (17 queues). |
| `/admin/work?view=music-maker` | admin | work | KEEP |  | check: Music Maker retired, 0 buyers; queue can never fill. |

## Redirect-only URLs with no page file (already live)

| URL | template | redirect target (proposed) | where it lives today | verdict |
|---|---|---|---|---|
| `/how-it-works` | public | `/features` | next.config (308) | OK. Three explainers became one (1 Sep). |
| `/tl/how-it-works` | public | `/tl/features` | next.config (308) | OK. Locale twin. |
| `/why-setnayan` | public | `/features` | next.config (308) | OK. |
| `/monogram` | public | `/features/logo-maker` | next.config (308) → /palogo today | CHANGE: /palogo itself forwards (row above), so repoint to stay one hop. |
| `/for-vendors` | public | `/for-suppliers` | next.config (308) | OK. |
| `/vendors` | public | `/for-suppliers` | next.config (308) | OK. |
| `/weddings` | public | `/` | next.config (308) | CHECK: lands on the homepage. Acceptable only if the front door is the wedding page; else /features/event-hub. |
| `/weddings/:slug` | public | `/:slug (check)` | next.config (308) → / today | CHANGE: a whole tree to the homepage breaks the rule. Old Event Hub addresses; send each to `/:slug` if those slugs survive, else /. |
| `/storytellers` | public | `/creators` | next.config (307) → / today | CHANGE: points at the homepage; /creators is the page that replaced it. |
| `/help/papic-pool-vs-papic-one` | public | `/help/papic-giving-a-camera-its-own-shots` | next.config (308) | OK. |
| `/help/how-to-prepare-bank-account-proof` | public | `/help/how-are-vendors-verified` | next.config (308) | CHECK: target slug says "vendors"; if it is renamed later this becomes a chain. |
| `/help/verified-filipino-wedding-vendors-no-commission` | public | `/help/verified-filipino-wedding-suppliers` | next.config (308) | OK. |
| `/help/sign-up-as-vendor` | public | `/help/sign-up-as-supplier` | next.config (308) | OK. |
| `/help/track-vendor` | public | `/help/track-supplier` | next.config (308) | OK. |
| `/help/start-thread-with-vendor` | public | `/help/start-thread-with-supplier` | next.config (308) | OK. |
| `/blog, /blog/*` | public | `/articles, /articles/<slug>` | middleware (journalTarget) | OK. Retired name Blog. |
| `/signin, /sign-in` | public | `/login` | middleware (KEEPS_QUERY) | OK. |
| `/realstories, /features/real-stories, /tl/features/real-stories` | public | `/?discover=1` | middleware (RETIRED_TREES) | OK (Discover). |
| `/explore, /explore/categories` | public | `/?discover=1` | middleware | OK, but 9 code links still point here (links.md WRONG PLACE): repoint them. |
| `/dashboard/:eventId/today · /for-you · /design · /suite · /studio` | app/host | `event home · vendors · More menu` | middleware (EVENT_SCOPED) | OK. |
| `/dashboard/:eventId/website/launch` | app/host | `/dashboard/[eventId]/launch` | middleware → website/editor today | CHANGE: 2 hops (website/editor forwards again). |
| `/dashboard/:eventId/website/dress-code` | app/host | `/dashboard/[eventId]/studio/mood-board` | middleware | CHECK: mood-board forwards Hub couples to the Maker item: a 2nd hop for them. |
| `/dashboard/:eventId/studio/animated-monogram` | app/host | `/dashboard/[eventId]/monogram` | middleware | CHECK: monogram forwards Hub couples to the Maker: a 2nd hop for them. |
| `/dashboard/:eventId/studio/thank-you · /studio/editorial-pro` | app/host | `memories/thank-you · story` | middleware | OK. |
| `/dashboard/:eventId/studio/live-studio-roam(/*)` | app/host | `/dashboard/[eventId]/studio/live-studio-control(/*)` | next.config (307) | CHANGE: make it 301 (the rename is final). |
| `/vendor-dashboard/portfolio` | supplier | `/vendor-dashboard/collections` | next.config (307) | CHANGE: make it 301. |
| `/vendor-dashboard/funnel` | supplier | `/vendor-dashboard/shop/business` | middleware → /performance today | CHANGE: 2 hops (/performance is a stub). |
| `/vendor-dashboard/tax-documents` | supplier | `/vendor-dashboard` | middleware | OK (area home, retired page). |
| `/vendor-dashboard/real-stories` | supplier | `/vendor-dashboard/shop/promote#share (check)` | middleware → /vendor-dashboard today | CHECK: a promote comment says #share. |
| `/vendor-dashboard/reviews · /payday · /calendar` | supplier | `(per SUPPLIER_FORWARDS)` | middleware | OK; repoint `lib/upcoming-schedule-door.ts` off /calendar. |
| `/admin/vendors/verification` | admin | `/admin/verify` | next.config (307) | OK (admin 307 by design, D-R2). |
| `/admin/refinements · /taxonomy · /taxonomy/aliases · /event-types · /wedding-traditions · /wedding-types` | admin | `/admin/categories(?list=…)` | middleware (FIXED) | OK. |
| `/admin/marketing` | admin | `/admin/studio` | middleware (FIXED) | OK. |
| `/admin/* merged views (ADMIN_MERGED_FORWARDS)` | admin | `the view in admin-pages.ts` | middleware | OK; fix the 3 chains named in the admin rows (notifications, npc-readiness, settings?tab=notifications). |

## Not shipped: the `/dev/*` labs (131 routes)

`page.lab.tsx` files are not compiled by `next build` (`next.config.ts` `pageExtensions`; held by `app/dev/the-labs-never-ship.test.ts`),
so none is a live URL. Verdict: **KEEP** as the drawing-proof bench (119 of them mount shipped components).
The 12 that import nothing outside `app/dev/` are frozen prototypes of variants that were not chosen: **DELETE candidates** (owner D-L1):
`/dev/booth-lab`, `/dev/cake-maker-lab`, `/dev/chat-cards-c-lab`, `/dev/chat-cards-lab`, `/dev/check-a-date-lab`, `/dev/date-sheet-lab`, `/dev/gown-shop-lab`, `/dev/offer-card-lab`, `/dev/offer-maker-lab`, `/dev/rise-route-lab/[row]`, `/dev/unichat-a-lab`, `/dev/unichat-f-lab`.
Also internal and not a public URL: `/demo-capture/[slug]` (404 in production), `/sample/[...rest]` (a guard catch-all), `/v/[slug]/cached`, `/[slug]/cached/[key]`.

