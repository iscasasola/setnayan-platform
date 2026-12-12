# Walk: My Home per template, 8 Dec 2026 (report only)

**Code read from:** `6414dfb59` (this branch's base, main at 18:34 +08, 8 Dec 2026). No app code changed.
**Scope (controller, owner ruling of 8 Dec):** walk each **template** once per **state** (full · empty · failed · role variants), never per account. My Home is the signed-in person's own side: Home (Yours), People, Memories, the account menu, Profile and the rest of the account tree, and what `/` does for someone signed in.

## How it was walked

- **No production.** Nothing signed in to setnayan.com and nothing written to any database. Shots and measurements come from a local `next dev` only.
- **No local Supabase.** `supabase start` needs Docker images. Docker Hub answered `429 Too Many Requests` and the ECR mirror answered "Data limit exceeded", so no local database or auth could start. The real routes (`/dashboard`, `/dashboard/profile`, …) therefore send a signed-out browser to `/login` and could not be walked as a person.
- **Walked instead: the dev labs.** These are the house's own fixture renders of the **shipped** components, with no sign-in and no database (`app/dev/*-lab`). They run under `next dev` with the dummy lab env (`NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co`, as `e2e.yml` sets it). A lab row means the real component was rendered with fixture props. The page's own reads, redirects and gates were **not** exercised; those rows are "code only".
  - Labs used: `unihome-lab` (Home), `people-lab`, `memories-lab`, `notifications-lab`, `billing-lab`, `account-lab` (Profile & settings), `search-lab` (signed-in search and Discover), `you-lab?door=picker` (create-event type picker).
  - Each lab's `?fail=1` / `?state=unread` / `?empty=1` switch was used for the failed and empty states.
- **Each lab page:**
  - Screenshots at 375 (first screen) and 1440, light, with the Next dev overlay hidden.
  - Sideways overflow measured at 375 and 320.
  - Every visible `a`, `button` and `[role=button]` checked for an accessible name.
  - Every `#anchor` link checked against the page.
  - One visible `<h1>` checked.
  - Console errors read. Apart from the lab env's expected `getaddrinfo ENOTFOUND example.supabase.co` (layout-level reads), there were two: a dev webpack 500 on the Discover lab at 1440, and a hydration warning on the type picker at 1440.
- **Everything else is "code only":** the route's read path, its failure path and the exact condition for each state, from `page.tsx` / `layout.tsx` and their `lib/` readers. Two read-only code sweeps covered the account pages and the front door / account menu. Every fault below was re-checked by hand in the code (symbol named) before it was listed.
- **Not measured:** load time. A dev server compiles on first open (a lab took 7–117 s), so its timings say nothing about production. Load is judged from the code (sequential awaits vs one `Promise.all`) and marked **risk, code only**.
- **Not walked:** dark. The `/dev` labs are kept light on purpose (`billing-lab` header: "the ready-list keeps /dev Light"), and OS dark did not change them.

Screenshots are in `shots/`, named `<template-state>_<width>.jpg`.

## The templates (from code)

Every My Home route sits in one of **two frames**. Both are the same `AppRailShell` (`app/_components/frontdoor/app-rail-shell.tsx`, app variant, `boundary="tab"`) with the same top bar slot (`UnreadBellBadge` + `AccountSwitcher`) and the same bottom bar (`AccountBarSlot` → `AccountBottomNav` → `BottomNav`). Both sit under the gate `DashboardLayout` (`app/dashboard/layout.tsx`): sign-in redirect, deleted-account sign-out, `SecureAccountBanner` for an anonymous account, Terms re-ask, tours.

| Frame | Component | Routes |
|---|---|---|
| **H** (hub) | `HubLayout`, `app/(hub)/layout.tsx` | `/dashboard` Home ("Yours", `Unihome`) · `/dashboard?seg=people` (`PeopleSegment`) · `/dashboard?seg=memories` (`MemoriesSegment`) · `/?discover=1` Discover signed in (`FrontDoor`). The `@modal/(.)create-event` panel opens over Home. |
| **A** (account) | `AccountDashboardLayout`, `app/dashboard/(account)/layout.tsx` (adds `SettingsRailContext`) | `profile` · `notifications` · `billing` · `create-event` · `search` · `creator` · `life-flash` · `people/[dependentId]` · `samahan/new` · `samahan/[communityId]`. Forwarders that draw nothing: `library` → `?seg=memories`, `people` → `?seg=people`, `samahan` → `?seg=people&view=samahan`. |
| Sheets over H and A | `AccountSwitcher` (account menu) · `HomeGearSheet` (`MenuSettingsButton menu="myhome"`) · `YoursShowSort` · `EventCardMenu` (row ⋯) · the bell pop-over | — |

**Where a signed-in person lands (code):**
- `/` → `/dashboard?hub=1`, through `signedInRootLanding` → `landingForAccount` in `app/(hub)/page.tsx`. Discover is `/?discover=1`, or `/?q=…`.
- `/dashboard` with no `?hub=1` **jumps into the event** when the person organises exactly one unfinished event (`landHome` → `landingJumpTarget`). A supplier or admin with no events is sent to `/vendor-dashboard` or `/admin`. The bar's Home is `?hub=1`, so the bar always shows Home.
- The middleware has no signed-in redirect and no loop (`middleware.ts`: the old `user && pathname === '/'` bounce was removed).

## Counts

| | Count |
|---|---|
| Template × state rows | **72** |
| Lab render (walked) | **39** |
| Code only | **30** |
| OK | **45** |
| FAULT rows | **24**, holding **24** distinct faults (F1–F24) |
| NOT WALKED | **3** |
| Off-template findings | **7** (O1–O7) |

Across the lab pages:
- Nothing overflowed sideways at 320 or 375.
- No visible control lacked an accessible name.
- Every page had exactly one visible `<h1>`, except People › Following (none, **F24**) and the Search lab (none visible; the real page mounts an `sr-only` `PageMasthead` "Search").
- No page errors, except the signed-in Discover lab at 1440 (a dev-server webpack 500, see row 38) and one hydration warning on the type picker at 1440 (O7).

## Template × state

Result key: **OK**, **FAULT Fn**, **NOT WALKED**. Source: **lab** (rendered with fixtures) or **code** (read only).

### Frame H: `HubLayout` (Home, People, Memories, Discover)

| # | Template | State | Source | Result | Shot |
|---|---|---|---|---|---|
| 1 | Home "Yours" | host who also owns a shop, plans, helps and is invited (full) | lab `?who=shop` | OK: hero card, shop row "6 new · 2 of 3 cards online", "2 people are asking to connect", rows with days left | `home-shop-full_375/1440` |
| 2 | ″ | "N need you" figures | lab `&need=1` | OK | `home-shop-need_375` |
| 3 | ″ | every read refused | lab `&fail=1` | OK: "Couldn't count your events", "Couldn't read all your events just now. Nothing has changed — reload in a moment.", "Couldn't read your shop just now." No zero, no "Plan your first event" | `home-shop-failed_375/1440` |
| 4 | ″ | empty (no event ahead), owns a shop | lab `?who=empty` | OK: shop row, "Plan your first event", "Your photos" | `home-empty-shop_375` |
| 5 | ″ | empty, reads refused | lab `?who=empty&fail=1` | OK | `home-empty-shop-failed_375` |
| 6 | ″ | brand-new account | lab `?who=new` | OK: only "Plan your first event" (and the Create button) | `home-new_375/1440` |
| 7 | ″ | brand-new, reads refused | lab `?who=new&fail=1` | OK | `home-new-failed_375` |
| 8 | ″ | guest at two events + host of one, no shop | lab `?who=guest` | OK: hero is the event they run; invited rows say "You're invited" | `home-guest_375` |
| 9 | ″ | after "Leave this event" | lab `&left=1` | OK: "You left Maria & Jose's wedding." line; the row is gone | `home-guest-left_375` |
| 10 | ″ | guest, reads refused | lab `?who=guest&fail=1` | OK | `home-guest-failed_375` |
| 11 | ″ | Show › Celebrated | lab `&show=celebrated` | OK | `home-show-celebrated_375` |
| 12 | ″ | search, nothing matches | lab `&q=zzzz` | OK: `EmptyState` "Nothing matches "zzzz"" + Show all; the sort dot marks a changed view | `home-search-nomatch_375` |
| 13 | ″ | Show & sort sheet | lab (press ⇅) | OK: Show chips with counts, Worth planning, Sort | `home-sort-sheet_375` |
| 14 | ″ | scrolled to the end, 375 and 320 | lab | OK: the floating "Create an event" never covers the last row or its ⋯ (`.page` pads nav + 96 px) | `home-shop-scrolled-end_375/320` |
| 15 | ″ | invited row whose host's Event Hub is private | code | **FAULT F16** | – |
| 16 | ″ | host of exactly one unfinished event, plain `/dashboard` | code | OK by design: jumps into `/dashboard/{id}` (`landHome` → `landingJumpTarget`). The bar's Home carries `?hub=1`. Two doors still miss it: F14, F18 | – |
| 17 | ″ | supplier or admin with no events | code | OK by design: `/vendor-dashboard` or `/admin` (`landHome`) | – |
| 18 | ″ | anonymous (a draft plan) | code | OK: `SecureAccountBanner`; the menu offers "Secure your plan". Not if the menu's read throws: **FAULT F1** | – |
| 19 | ″ | a read throws (schema blip, `rethrowIfSchemaBlip`) | code | **FAULT F8** (root error page, no chrome) | – |
| 20 | ″ | dark | – | NOT WALKED (labs are kept light) | – |
| 21 | Home ⚙ sheet (`HomeGearSheet`) | shop owner | lab (press ⚙) | **FAULT F14** on its "Told" row; otherwise OK: Profile, Public page, Shops, Your story | `gear-sheet_375` |
| 22 | Event row ⋯ (`EventCardMenu`) | organiser row | lab | OK: Open your Event Hub, Open Chat, Open your Memories, Publish Story (locked: "Opens the day after your event"), Put away | `event-menu_375` |
| 23 | Account menu (`AccountSwitcher`) | shop owner | lab (press avatar) | OK: Profile & settings, Your events ✓, the shop, View page, Add another account, Billing & receipts, Appearance, Help, Sign out. Every target exists | `switcher-sheet-shop_375` |
| 24 | ″ | no shop | lab | OK: "Create your shop" in place of the shop | `switcher-sheet-new_375` |
| 25 | ″ | internal / admin | code | OK: "Setnayan HQ" → `/admin` (`isAdmin`) | – |
| 26 | ″ | its read throws | code | **FAULT F1** | – |
| 27 | People (`PeopleSegment`) | full | lab | OK: Needs you (asking / waiting), Your people by label, Loved ones, Groups, connection tree | `people-full_375/1440` |
| 28 | ″ | empty | lab `?empty=1` | OK: "Nobody here yet." + Add someone, Loved ones · 0, Groups · 0 | `people-empty_375` |
| 29 | ″ | roster and groups refused | lab `?fail=1` | OK: "We couldn't load your people just now. Nothing is lost — refresh in a moment." and the same for groups. (Its "No loved ones yet." line is the lab's stand-in; the real one is F2) | `people-failed_375` |
| 30 | ″ | Loved ones read refused | code | **FAULT F2** | – |
| 31 | ″ | Requests view | lab `?view=requests` | OK | `people-requests_375` |
| 32 | ″ | Following view | lab `?view=following` | **FAULT F24** (no title); the list itself is OK: Connected chips, Unfollow | `people-following_375` |
| 33 | Memories (`MemoriesSegment`) | full | lab | OK: Life-Flash card, events with frames | `memories-full_375/1440` |
| 34 | ″ | empty | lab `?empty=1` | OK: "Your story starts with an event — photos and clips land here as they happen."; tiles "Nothing yet" | `memories-empty_375` |
| 35 | ″ | wall read refused | lab `?fail=1` | OK: "Some of your memories could not be loaded just now. This is not an empty album — try again in a moment." | `memories-failed_375` |
| 36 | ″ | one event picked | lab `?event=ev-ci` | OK: "Life-Flash · Cale & Ice", chapters ("Getting ready · 4") | `memories-one-event_375` |
| 37 | ″ | Saved suppliers tab | code | **FAULT F15** | – |
| 38 | Discover, signed in (`FrontDoor`) | full | lab `search-lab?state=discover` | Partly walked: at 375 only the Suppliers shelf drew, with an honest "Shops couldn't load just now — try again in a moment." (the lab has no database). The 1440 render hit a dev-server webpack error (500, `reading 'call'`), which was not reproduced and is likely dev-only. The event shelves were not seen | `discover-signed-in_375` |
| 39 | ″ | the rail's account read throws | code | **FAULT F7** | – |
| 40 | `/` signed in | any | code | OK: → `/dashboard?hub=1` (`signedInRootLanding`); a failed type read still lands on Home | – |

### Frame A: `AccountDashboardLayout` (the account pages)

| # | Template | State | Source | Result | Shot |
|---|---|---|---|---|---|
| 41 | Profile & settings (`SettingsShell`) | full | lab `account-lab` | OK: profile card, six groups, Account ID, Delete account | `profile-settings_375/1440` |
| 42 | ″ | `users` read refused | code | OK: `ReadRefusedNotice what="your profile"` | – |
| 43 | ″ | face-profile read refused | code | **FAULT F4** | – |
| 44 | ″ | a malformed `?error=` | code | **FAULT F9** | – |
| 45 | ″ | internal account | code | OK: "Setnayan HQ ↗" and the team row | – |
| 46 | ″ | load | code | **FAULT F13** (risk) | – |
| 47 | Notifications (`NotificationsList`) | full | lab `?view=all` | OK: rows by day with place and role ("You organise", "Your shop", "Invited"), Mark all read | `notifications-all_375/1440` |
| 48 | ″ | empty | lab `&empty=1` | **FAULT F18** (host-only words) | `notifications-empty_375` |
| 49 | ″ | bell pop-over read fails | lab `?fail=1` | OK in the end: "These did not load · View all to try again". **FAULT F23** while it loads (a blank box) | `notifications-bell-failed_375` |
| 50 | ″ | page read fails (throws on purpose) | code | **FAULT F8** | – |
| 51 | Billing & receipts (`BillingList`) | full | lab `?state=rows` | OK: Waiting for payment with Pay, groups by event | `billing-full_375/1440` |
| 52 | ″ | empty | lab `?state=empty` | OK: "No purchases yet" (hand-rolled, O2) | `billing-empty_375` |
| 53 | ″ | orders read refused | lab `?state=unread` | OK: "Your purchases didn't load. Refresh the page to try again." | `billing-failed_375` |
| 54 | ″ | supplier (shop's own lists) | lab `&supplier=1` | OK: Purchases, Your shop, Gifts given… | `billing-supplier_375` |
| 55 | ″ | supplier whose shop read fails | code | **FAULT F5** | – |
| 56 | Create event (`EventTypePicker`) | type picker | lab `you-lab?door=picker` | OK at 375/320; one hydration warning in the dev console at 1440 (O7, not verified on a real build) | `create-event-picker_375` |
| 57 | ″ | reads refused | code | **FAULT F21**, **F13** (risk) | – |
| 58 | Search (`FrontDoorResults place="shell"`) | results | lab `?state=after` | OK: "Results for "seda" · 2 things" (the real page adds the `sr-only` `PageMasthead` "Search", which the lab doesn't mount) | `search-results_375/1440` |
| 59 | ″ | nothing matches | lab `?state=empty` | OK | `search-empty_375` |
| 60 | ″ | own items unread | code | **FAULT F17** | – |
| 61 | Loved one page (`DependentPage`) | full | code | **FAULT F10** | – |
| 62 | ″ | refused | code | OK: `ReadRefusedNotice what="this loved one's page"` | – |
| 63 | Group page (`GroupHome` / `GroupChatroom`) | chat home | code | OK: chat empty "No one has said anything yet. Start it off."; chat refused "We couldn't load the chat just now…" | – |
| 64 | ″ | Members | code | **FAULT F11** | – |
| 65 | ″ | events read refused (home) / group read refused | code | **FAULT F6** | – |
| 66 | New group (`NewSamahanPage`) | form | code | **FAULT F12** | – |
| 67 | Your chapters (`creator`) | full / empty | code | OK: "No chapters yet. Create one above, write your story, then publish." | – |
| 68 | ″ | failed | code | **FAULT F3** | – |
| 69 | ″ | a way in | code | **FAULT F19** | – |
| 70 | Life-Flash | full / empty / failed | code | OK: "Your story starts with an event." / "Your story couldn't load just now. Try again in a moment." | – |
| 71 | All account pages | dark | – | NOT WALKED | – |
| 72 | All My Home pages | load time | – | NOT WALKED (no production walk; F13 is the code risk) | – |

## Faults, most severe first

Severity scale (from the brief): blocks · wrong data · looks broken · minor. Every row was checked in code by hand.

| ID | Severity | Where | Saw (code / lab) | Fix in one line | File + greppable symbol |
|---|---|---|---|---|---|
| **F1** | wrong data | Account menu, every signed-in page | If `getSwitcherData` throws, its own catch returns a hard-coded account: `isAnonymous: false`, `email: ''`, `displayName: null`. An **anonymous host (a draft plan) is offered "Sign out" instead of "Secure your plan"**, and can lose the plan. A real account is named "Guest — draft plan" with a blank initial. Nothing says the read failed. The layout's own `minimalSwitcherFallback` (built from the verified user) is never reached, because the throw is caught inside. | Build the fallback from the verified user (`is_anonymous`, `email`) and say "Couldn't read your account". | `app/_components/account-switcher/get-switcher-data.ts` `getSwitcherData` (catch `'[AccountSwitcher] getSwitcherData threw unexpectedly'`); `account-switcher.tsx` `'Guest — draft plan'` |
| **F2** | wrong data | People › Loved ones | A refused `dependents` read is logged and then drawn as **"No loved ones yet."**. The file's own comment says: "Refused, their list reads as empty". The same goes for the spouse link and the godparents ("a named godparent disappears"). | Keep `dataError` as an unread flag and draw `ReadRefusedNotice`, as the roster above it already does. | `app/dashboard/(account)/people/_components/dependents-section.tsx` `DependentsSection` (`DependentsSection.data`) |
| **F3** | wrong data | Your chapters (`/dashboard/creator`) | `chaptersMeasured` only drops the count from the heading. The body still tests `chapters.length === 0` and says **"No chapters yet. Create one above…"** on a failed read. `fetchCreatorInbox` ignores its error, so offers vanish silently. | Branch on `chaptersMeasured` and draw `ReadRefusedNotice`. | `app/dashboard/(account)/creator/page.tsx` `chaptersMeasured` |
| **F4** | wrong data | Profile › Privacy › face profile | A refused `user_face_profiles` read leaves `faceProfileOptedIn = false`. The switch shows **Off** for someone who is on, and its hidden input posts `enabled=true`. The code's comment admits: "the page offers to create one they already have". | Track measured; disable the switch with "Couldn't read" when unread. | `app/dashboard/(account)/profile/page.tsx` `faceProfileOptedIn` (`AccountProfilePage.faceProfile`) |
| **F5** | wrong data | Billing & receipts, supplier | `resolveActiveShop(...).catch(() => null)` turns a failed shop read into "no shop". A shop owner is shown the guest list, with no shop sections and no notice. | Tell "unread" from "none" and draw the shop sections' `Unread`. | `app/dashboard/(account)/billing/page.tsx` `resolveActiveShop` |
| **F6** | wrong data | Group page (`samahan/[communityId]`) | On the chat home, `eventsRead === null` reaches `GroupHome` as `[]`, so the pinned next event and the event cards vanish silently (the Events tab is honest). A refused `fetchCommunity` returns `null` → **`notFound()`**, so a failed read looks like "this group does not exist". | Pass `eventsUnread` to `GroupHome`; return an unread marker from `fetchCommunity` and draw `ReadRefusedNotice`. | `app/dashboard/(account)/samahan/[communityId]/page.tsx` (`eventsRead`, `fetchCommunity`) |
| **F7** | wrong data | Discover signed in (`/?discover=1`, `/?q=`) | The chrome asks `hubDrawsTheShell()`, but the content asks `account.signedIn` from `resolveRailAccount`, whose catch returns `signedOut`. If that read throws, a signed-in person gets the **marketing landing inside the app chrome**, and `?q=` sends them to sign in. That is the split `lib/hub-shell.ts` exists to prevent. Code path verified; how often it happens is not known. | Key `FrontDoor`'s signed-in content to the same verified user the shell uses; keep `account` for rail details only. | `app/_components/frontdoor/front-door.tsx` (`const signedOut = !account.signedIn`); `app/_components/frontdoor/rail-data.ts` `resolveRailAccount` |
| **F8** | looks broken | Every My Home page | There is **no `error.tsx`** under `app/(hub)/dashboard`, `app/dashboard` (outside `[eventId]`) or `app/dashboard/(account)`. A thrown read lands on the root `app/error.tsx` ("Something on our end didn't work."), full screen with **no rail, top bar or bottom bar**, so there is no way back but the browser. Notifications throws on purpose (`fetchOwnNotifications`). Home rethrows a schema blip (`rethrowIfSchemaBlip`). | Add one `error.tsx` per frame on `ErrorState` (frame H and frame A), so the chrome stays. | `app/(hub)/dashboard/` (no `error.tsx`); `app/dashboard/(account)/` (no `error.tsx`) |
| **F9** | looks broken | Profile, Your chapters | `decodeURIComponent(search.error)` prints any `?error=` text in a red flash. A malformed one (`?error=%`) **throws `URIError` and the page fails** (→ F8). Any link can also put arbitrary words in Setnayan's red error box. | Map `?error=` to a fixed `ERROR_COPY` key, as create-event and groups already do. | `app/dashboard/(account)/profile/page.tsx` and `creator/page.tsx` (`FormFlash tone="error">{decodeURIComponent(search.error)}`) |
| **F10** | looks broken | Loved one page (`people/[dependentId]`) | The person's name is only in an `sr-only` `PageMasthead`. On screen: "‹ Loved ones", then "Child" pulled up 1rem (`-mt-4`), then "Timeline". **The page never shows whose page it is.** | `PageMasthead title={dependent.name} shown`. | `app/dashboard/(account)/people/[dependentId]/page.tsx` `PageMasthead title={dependent.name}` |
| **F11** | looks broken | Group page, `?tab=members` | **Two `<h1>`s**: the view title "Members" (`VIEW_TITLE[view]`) and `SamahanIdentityHeader`'s group name. | Demote the identity header's name to `h2`. | `samahan/[communityId]/page.tsx` `VIEW_TITLE`; `_components/samahan-identity-header.tsx` |
| **F12** | looks broken | New group (`samahan/new`) | No visible title and no back link. The page starts at the "Name *" field (`PageMasthead` is `sr-only`). | `PageMasthead … shown` plus the back row the group pages use (`GroupBack`). | `app/dashboard/(account)/samahan/new/page.tsx` `NewSamahanPage` |
| **F13** | looks broken (slow), **risk, code only** | Profile, Create event | Reads in sequence, not one batch: `profile/page.tsx` has 13 `await`s, `create-event/page.tsx` has 19, and between them they hold 4 `Promise.all`. The house budget is one batched read per screen, under 0.7 s. Not timed (no production walk). | Fold the independent reads into one `Promise.all`. | `app/dashboard/(account)/profile/page.tsx`, `create-event/page.tsx` |
| **F14** | minor (dead door) | Home ⚙ › Your story › **Told** | Goes to `/dashboard?seg=events#published`. `yoursFromHash` has no `published` case, so it lands on the plain All list. Without `?hub=1`, a one-event host is jumped into the event instead (`landHome`). | Add the `published` case (or point Told at the real published list), and keep `hub=1`. | `lib/home-gear.ts` `HOME_STORY_DOORS`; `lib/unihome.ts` `yoursFromHash` |
| **F15** | minor (stale words, dead door) | Memories › Saved suppliers | The tip says "these live in **Spaces on your home**, beside your shop and consoles" and links to `/dashboard`. Home has no Spaces since the simpler My Home (2 Dec). | Reword to where saved suppliers live now; drop the link. | `app/dashboard/(account)/library/_components/memories-segment.tsx` (`Spaces on your home`) |
| **F16** | minor | Home, guest-only row | An invited row whose host's Event Hub is private (`hubRead` keeps only public or unlisted) is a static `div`: it can't be pressed and gives no reason. `deriveEventView` already computes `closedReason` ("The host hasn't opened their page yet"), but `toCard` drops it. | Pass `closedReason` into the card and show it under the row. | `app/(hub)/dashboard/page.tsx` `deriveEventView` / `toCard`; `unihome.tsx` `EventRow` (`data-yours-static-row`) |
| **F17** | minor (false words) | Search, nothing matches | `loadCommandItems` degrades a failed read to `[]` (by design, "a shorter list"), but the empty answer still says "We searched … **anything of yours**". | Carry a measured flag and drop "anything of yours" when it wasn't read. | `app/_components/frontdoor/command-data.ts` `loadCommandItems`; `front-door-results.tsx` (`anything of yours`) |
| **F18** | minor (wrong words for the role) | Notifications, empty | Every account gets the host's line: "head to the **dashboard** and add a supplier or start a thread". A guest-only account or a supplier can't act on it, and "dashboard" is not a house word. "Back to events" → `/dashboard` (no `?hub=1`), which jumps a one-event host into the event. | Role-neutral empty line; `/dashboard?hub=1`. | `app/dashboard/(account)/notifications/page.tsx` (`No notifications yet.`, `kick things off`) |
| **F19** | minor (no door) | Your chapters (`/dashboard/creator`) | No menu, rail, bar or ⚙ row reaches it. Only `/help` and notification links do. `command-data.ts` computes `chapterCount` and never uses it. | Add a door (⚙ › Your story, or Memories), or retire the page. | `app/dashboard/(account)/creator/page.tsx`; `app/_components/frontdoor/command-data.ts` `chapterCount` |
| **F20** | minor | People and Memories tabs | `/dashboard`'s `metadata = { title: 'Home' }` also titles `?seg=people` and `?seg=memories`, so the browser tab and history say "Home" on People. | `generateMetadata` keyed on `seg`. | `app/(hub)/dashboard/page.tsx` `metadata` |
| **F21** | minor (wrong data, rare) | Create event | A refused dependents read silently empties the "For ▾" loved ones (`hiddenTypeKeys=[]`). A refused `?existing=` read drops the "already made" life-event notice: "Refused, the page reads as though they have made none". | Carry unread flags into the picker and say so. | `app/dashboard/(account)/create-event/page.tsx` (`CreateEventPage.ev`) |
| **F22** | minor (house rules) | Life-Flash, the ⚙ sheet, many account parts | Hex `#c9cee0` in a component. `text-[12.5px]` (a half pixel) on the house ⚙ sheet's line. `text-[Npx]` across `group-chatroom.tsx` (14), `samahan-stories.tsx` (11), `people-roster-view` (10), `notifications-list.tsx`, `billing-list.tsx`. | Tokens (`--color-*`, `text-sn-*`) when each file is next touched (the ratchet). | `life-flash/_components/flash.tsx` (`#c9cee0`); `app/_components/menu-settings-button.tsx` (`text-[12.5px]`) |
| **F23** | minor (loading looks empty) | Bell pop-over (every signed-in page) | While the notices load, the sheet shows a blank cream box. In the lab it stayed blank for over 4 s before "These did not load · View all to try again". A blank box reads as "nothing here". | Draw the list's rows with `Sk`/`Ghost` (the house skeleton). | `app/_components/unread-bell-badge.tsx` (`data-notifications-loading`) |
| **F24** | looks broken (minor) | People › Following / Followers | No title and no top row: the view opens on a paragraph ("Following is one-way…"), with no `<h1>`, no who line, and no ⇅ or ⚙. Every other People view draws `AccountListTop` with "People". | Render `PeoplePinnedRow` / `AccountListTop` above the list, as the roster views do. | `app/dashboard/(account)/people/_components/follow-list-view.tsx` `FollowListView` |

**Checked and not a fault:**
- **The floating "Create an event" button.** It never covers the last Home row or its ⋯ at 375 or 320 (measured scrolled to the end). `.page` pads the nav height + 96 px.
- **The top bar's logo link on account pages.** Mark-only at phone width, it would have no name. With the account bar present the word shows (`front-door.css`, `:has([data-account-bar]) .fd-wordmark-text`), so on My Home it is named. Pages with app chrome and no account bar (the event tree) are outside this walk. Worth a look there.
- **The `#dashboard`, `#hub`, `#chat`, `#memories` and `#messages` links the walker flagged.** They are the labs' own fixture hrefs, not product.
- **Home's events read.** A transient failure rethrows (`fetchUserEventsOrReconnect` → `rethrowIfSchemaBlip`), and a refusal sets `counted: false` (`userEventsReadRefused`, the same `cache()`d read). The board says "Couldn't read all your events" and never shows "Plan your first event" (row 3), except for the chrome-less error page in F8.

**Question, not a fault:** an empty Home offers the same verb twice: the "Plan your first event" card and the floating "Create an event" button, both to `/dashboard/create-event` (row 6). The house says one main verb per screen. If the drawing (`my_home_simpler_2026-12-02` frame 6) shows both, fine.

## Off template

The owner's rule is one template per job. Each row is a page or part that does the job its own way. They are listed as off template, not as faults; the controller decides which ones are on purpose.

| ID | Template (the one piece) | Off it | What it does instead |
|---|---|---|---|
| **O1** | Page title (`PageMasthead`) | Home ("Yours"), People, Memories | Their own header: `YoursList` `u.yhead` (`<h1>Yours</h1>`), and `AccountListTop` for People and Memories. It is drawn that way in the approved `prototypes/my_home_simpler_2026-12-02/` and `people_and_memories_template_2026-10-22.html`, so it is likely on purpose. `lint:masthead` doesn't catch it, because it only knows the eyebrow-over-h1 shape. |
| ″ | ″ | Notifications | `NotificationsHead level="page"`: a visible `<h1 className="text-[22px]">`. |
| ″ | ″ | Group pages | `<h1>{VIEW_TITLE[view]}</h1>`, `GroupChatroom` `<h1>{name}</h1>`, `SamahanIdentityHeader` (see F11). |
| ″ | ″ | Create event | `NewEventHead` eyebrow + `EventTypePicker` h1. |
| **O2** | Empty state (`app/_components/states/empty-state.tsx`) | Billing ("No purchases yet"), Your chapters, Life-Flash ("Your story starts with an event."), Notifications (`NotificationsList` `emptyState`), group tabs ("Walang event pa.") | Hand-rolled empties. Home's search-no-match is the only My Home empty on `EmptyState`. |
| **O3** | Failed state (`ErrorState` / `ReadRefusedNotice`) | Memories (`MemoriesUnreadable`), Billing (`data-billing-state="unread"`), Home (`data-yours-unread` line), People follow lists | Each says it honestly but in its own words and shape. Copies drift. |
| **O4** | Button (`ActionButton`) | Notifications empty "Back to events" | The legacy `.button-secondary` class. |
| **O5** | Shell (`AppRailShell`) | `/u/[userSlug]` (the public page that ⚙ › Public page opens) | A bare `<main className="uprof">` with `ProfileBack`. That is probably right for a public page, but the owner sees their own page without the app chrome. Its failure is its own `app/u/error.tsx` ("Couldn't read this profile"). |
| ″ | ″ | `/alaala` signed in | The marketing page in the `(shell)` doorway frame. Signed in, it changes only the chrome, and it has no door to the person's own Memories (`/dashboard?seg=memories`). |
| **O6** | The account tree's two frames | Frames H and A | Two layouts that draw the same chrome (`HubLayout`, `AccountDashboardLayout`), each with its own copy of the same `Promise.all` (`getDashboardShell`, `getSwitcherData`, `waitingRequestCount`, `getNavSlotMap`, the privacy control). The comments in `app/(hub)/layout.tsx` explain why (one layout must stay mounted across Home ↔ Discover). It is a second copy of one read set nonetheless. |
| **O7** | The labs (walking tools, not product) | `unihome-lab` | Draws Home in `FrontDoorShell` with `AccountBottomNav tabs={['home','discover']}`, while the real Home is `HubLayout` → `AppRailShell` with Home · People · Memories · Discover. The Home shots therefore show a two-cell bar and a top bar with no bell. `notifications-lab` draws the **event** bottom bar (Home · Guests · Suppliers · Hub) under the account's notifications page. `you-lab?door=picker` logged a hydration mismatch at 1440 (dev console). A walk that trusts the labs is shown a bar production does not draw. |

## Not verified, said plainly

- **No real signed-in page was walked.** Without a local Supabase, every route-level read, redirect (`landHome`, `signedInRootLanding`), gate (`DashboardLayout`) and failure path is **code only**. The labs prove the components draw each state honestly; they don't prove that the page hands the component the right state.
- **Load time** was not measured; see the sequential-await counts in F13.
- **Dark:** not walked (the labs are kept light).
- **The real bottom bar on Home:** `unihome-lab` mounts `AccountBottomNav tabs={['home','discover']}`, while the real layout mounts Home · People · Memories · Discover (`accountBarTabs`). The 375 shots of Home show a two-cell bar that production does not draw (O7).
- **Role variants** (host, supplier who is also a host, guest only, internal, anonymous) come from the lab's `?who=` fixtures for Home and from code for everything else. No real account of each kind was opened.
- **A real phone.**
