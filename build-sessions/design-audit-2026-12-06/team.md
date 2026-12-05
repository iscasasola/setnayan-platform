# Design + motion audit · coordinator and team roles · 6 Dec 2026

READ-ONLY. Owner, 6 Dec: *"check all the pages and popup needs a simpler and easier design plus checking all animations."*
Checked at `origin/main` 6a3d5073a. Standards: corpus `HOUSE_DESIGN_STANDARD_2026-11-20.md` (Parts A, C–G, I, K),
`DARK_MODE_STANDARD_2026-11-20.md`, `MOTION_STANDARD_2026-11-18.md`, `BUILD_RULES.md`, plus the owner rules in the brief.
"(opinion)" marks an item no written rule covers.

## The 10 worst

| # | P | Route · element | Problem | Simpler fix |
|---|---|---|---|---|
| 1 | P1 | `/host/accept/[token]` | An accepted, declined, revoked or mistyped co-host invite shows the generic 404, "This page doesn't exist on Setnayan." `HostAcceptPage` calls `notFound()` when no row matches, and accept, decline and revoke all set `invitation_token: null`. So the Declined, Already-accepted and Revoked cards can never show, and pressing Decline lands on a 404. | Look the invite up by a token that is never nulled (or keep a tombstone row), and draw the existing terminal cards. A bad token gets "This invite link isn't valid · ask the host for a new one". |
| 2 | P1 | Shop team invite (`team/actions.ts:inviteVendorTeamMember`) | There is no accept step. A teammate is added silently by email: no notice, no way to decline, no pending state. Raw database error text (`error.message`) reaches the shop owner. | Add a pending invite plus a one-screen accept/decline door (copy the `/samahan/join` terminal-state set). Put errors in plain words. |
| 3 | P1 | Event menu by role (`lib/customer-menu.ts:buildEventMenuSections`) | The menu takes no role, so host, co-host, limited helper and coordinator all see the same tabs. A helper taps into refusal pages. The role shows only in a banner (`CoordinatingLine` / `ViewOnlyLine`). | Pass the viewer's parts and drop the rows they cannot open. Each role sees only what it needs. |
| 4 | P1 | Event access › Helpers (`details-lab?access=grant` = the shipped access-grant rows) | Nine rows each carry a filled accent "View". That is nine main buttons on one screen (K1: "at most ONE main button"). Greyed Edit/Off cells have no reason shown. Two explainer captions. "Coordinator access · Off" sits under a named, dated coordinator. | Use one compact row per person, "Guests · View ▾" (PickMenu), with the parts behind it. The state is a neutral word, not an accent pill. Cut the captions. |
| 5 | P1 | `/dashboard/[eventId]/schedule` (run of show) | About 16 separate pop-ups, including two "add moment" sheets (`AddMomentSheet` and `NewMomentSheet`), two moment editors (moment-inspector and `MomentSheet`), and release in two places. On the travel path (`ros-p2`, `AddBlockForm`, `VendorSuggestionsQueue`) a view-only helper sees edit and approve controls the server refuses. The role hides behind an ⓘ. "View as" is a bare icon. | One add sheet and one moment sheet. Gate every edit on `dayRole !== 'view'`. Show a role chip and a worded "View as · Everyone ▾". |
| 6 | P2 | Layers on top (K3), measured | PickMenu lists (Desk part, View as) open with no dim, no blur and no scroll lock, and the page stays usable. The chat group sheet leaves the page behind non-inert (`main.inert=false`). The account switcher is a hand-rolled `aria-modal` with its own scrim and a `0.3s ease` entrance, with no reduced-motion rule found. The emcee script dialog is hand-rolled too. | Route every layer, the PickMenu list included, through the one shared backdrop (dim + blur + inert + scroll lock), and move the switcher and the emcee script onto `Sheet`. |
| 7 | P2 | Dark mode on team screens | These routes are not in `DARK_READY` (`lib/appearance.ts`): `/vendor-dashboard/team`, `/lines`, `/invite`, `/dashboard/*/hosts`, `/people`, `/access-requests`, `/guests/checkin`, `/live`. A dark-mode coordinator jumps between dark Schedule/Chats and light Desk/Access/Team in one shift. K2.3: "Every build that touches a signed-in screen proves dark." | Sweep these screens and add them to `DARK_READY`, the day-of screens first (Desk, Live). |
| 8 | P2 | Invite doors (host · crew · samahan · papic · join · supplier invite) | There are five different "bad link" designs: the generic 404; the crew strip (a centred phone column on desktop, against Law 2's "no centred phone strip"); a card with a button; a card with NO button (Papic); and a serif 404 for `/vendor-invite/*`. About 9 doors still drive the main action with legacy `.button-primary`. | One door card with one way on, the same on every invite (Law 5, "same piece, same place, same words"), and ActionButton everywhere. |
| 9 | P2 | Coordinator · "Events you run" (`EventsYouRunRows`) | Each row has three accent-outlined pills: Dashboard · Chats · Hub. Dashboard repeats the title link (K1.2: a second button is never accent-outlined). The clipboard icon sits in a pastel circle (Part I.2). "Nothing needs you right now" is in accent red. | Tap the row to open the Dashboard. Chats and Hub become two neutral icon buttons. Status in ink, with accent only when something needs you. |
| 10 | P2 | `/vendor-dashboard/team` (`HelpersView`) | After you vote Agree, a second filled main button appears. There are four red danger buttons. Each admin gets a cluster of 3 buttons. Two explainer captions. The layer says "Helpers" while the page says "Team". A non-manager is bounced home without a word. | One "Ask to… ▾" PickMenu per person. Danger only inside the confirm. One name, "Team". Show `RoleLock` instead of a silent redirect. |

**Pages still in the old design: 11 of 31 audited pages** (Yes in the OLD column below). Two more are partly old: the travel path of `/schedule` and the samahan join button.

## How this was checked, and what was not reached (said plainly)

- **No live sign-in was possible.** `WHAT_IS_LEFT.md` names `testnayan1–5@test.com` but says *"The password is not written here … Ask the owner."* No session env holds it. So:
  - **Live (setnayan.com):** every signed-out and token screen in the area, at 375 light, 375 dark and 1280 light, with load timing and an animation capture (`document.getAnimations()`), plus a reduced-motion pass.
  - **Signed-in screens:** the REAL shipped components were rendered through the dev labs (`/dev/booked-coordinator-lab`, `checkin-desk-lab?as=host|coordinator|helper|supplier`, `event-group-chat-lab`, `schedule-lab`, `details-lab?access=grant`, `clients-lab`), using `next dev` locally with no database. Pop-ups were opened and their motion recorded.
  - Three read-only code passes covered the rest: supplier team, co-host/invite/coordinator, and day-of. Their findings are marked "code".
- **Dark could not be shot for signed-in screens.** Dark paints only for a signed-in person on a `DARK_READY` route, and `/dev/*` is neither, so the lab "dark" shots render light. They are not included as dark evidence. See item 7.
- **Signed-in load times are not measured.** Local dev with no database is not representative. Speed for those pages is judged from the code's read waterfalls (§ Speed).
- **Not reached at all:** `/vendor-dashboard/team` (and its roles/inquiries sections), `/lines`, `/invite`, `/dashboard/*/hosts`, `/people`, `/access-requests`, `/live`, `/panood/program/*`, and the real `/join/*` and `/host/accept` happy paths (they need a live token). These have no lab, so they are code-only. `details-lab?access=claim` and the Announce sheet in `schedule-lab` crashed the dev server (out of memory) or could not be pressed, and were not shot.
- The red "N · 3 Issues" pill in lab shots is the Next.js dev overlay, not the product.

## Findings · one row per page and per pop-up

Screenshots are in `team/`. `m` = 375 light, `md` = 375 dark, `d` = 1280 light. OLD = still looks pre-standard.

### Invites and accepting them

| Route | Element | P | OLD | Problem (one line) | Simpler fix (one line) | Shots |
|---|---|---|---|---|---|---|
| `/host/accept/[token]` | bad/used token | P1 | Yes | Generic 404 "This page doesn't exist on Setnayan" for every used, declined, revoked or bad invite (top-10 #1). | Specific terminal card plus one way on. | `host-accept-bad__m/md/d` |
| `/host/accept/[token]` | Accept / Decline (code) | P2 | Yes | `SubmitButton className="button-primary"` / `"button-secondary"` (legacy); the signed-out branch on the same page uses `actionButtonClass`. | ActionButton brand-main + neutral. | code |
| `/host/accept/[token]` | Decline → `?declined=1` (code) | P1 | – | The decline redirect 404s, because the token is already nulled. | Draw the Declined card before `notFound()`. | code |
| `/join/[eventId]` | invalid link | P3 | No | Clear card, one neutral "Back home". OK. Uses a mono-caps eyebrow "INVITE LINK" (opinion: noise). | Drop the eyebrow. | `join-event-bad__m/md/d` |
| `/join/[eventId]` (+ request form) | main buttons, RSVP chips (code) | P2 | Yes | `.button-primary`. The RSVP is a row of 3+ hand-rolled radio chips ("any set of choices is a dropdown"). | ActionButton; PickMenu or the shared segmented control. | code |
| `/join/[eventId]/connect/confirm` | page + `HeldElsewhereDoor` (code) | P2 | Yes | `.button-primary`, a hand-made `rounded-lg bg-ink/[0.04]` frame, an inline `<style>`. HeldElsewhere is a dead end with text only. | `.sn-frame` + ActionButton; add "Back to the invitation". | code |
| `/join/[eventId]/set-password` | Save / Skip (code) | P2 | Yes | `.button-primary` + `.button-secondary`. | ActionButton main + neutral. | code |
| `/join/[eventId]/success` | page (code) | P2 | Yes | A refused membership read is treated as "not a member" and bounces to /join (a failed read shown as empty: Law 7). `loadRoleNames` runs before the Promise.all. Hand-made frame. | Check `error`; one Promise.all; `.sn-frame`. | code |
| `/join/crew/[token]` | bad token | P2 | Yes | On desktop it is a white phone strip centred in grey (Law 2: "no centred phone strip on desktop"). Copy has an em dash. | Use the shared door card full width. | `join-crew-bad__m/md/d` |
| `/join/crew/[token]` | crew hub + name form (code) | P2 | Yes | Inline `rgba(251,251,250,0.62)` ×2, `text-[11.5px]…[22px]`, input `rounded-xl bg-white text-[16px]` (not `.input-field`). `eventRes.error` is never checked, so a refused read shows "This event". | Tokens, `.input-field`, ReadFailed. | code |
| `/samahan/join/[token]` | bad token | P3 | No | Clear, specific, one neutral "Go home". OK. | – | `samahan-join-bad__m/md/d` |
| `/samahan/join/[token]` | Join / No thanks (code) | P2 | partly | Join is `.button-primary`. "No thanks" sends a non-host to `/dashboard`. | ActionButton; "No thanks" → `/`. | code |
| `/papic/join/[token]` | bad token | P2 | Yes | "This link isn't active." has NO action: a dead end. Load 2.3 s cold (0.6–0.9 s warm). | Add "Back home" like the other doors. | `papic-join-bad__m/md/d` |
| `/papic/join/[token]` | Continue + install banner (code) | P2 | Yes | `.button-primary`. The page says "no app to install" while `AppInstallBanner` says "Shoot from the Setnayan app", and `JoinForwarder` leaves after 1200 ms, before the banner can be tapped. | Drop the banner here; ActionButton. | code |
| `/vendor-invite/[slug]` → `/[slug]/invite` | unknown shop | P2 | Yes | A different 404 again: serif italic, a 4-sentence wall, square buttons (not house pills), "Sign in" as the main verb. Load 1.4–2.3 s. | The one door card: "This link can't be found" + Take me home. | `vendor-invite-bad__m/md/d` |
| `/vendor-invite/[slug]` | landing (code) | P2 | No | `rounded-[var(--m-r-lg)]` hand-made frame; explainer InfoTip plus a footer caption that say the same thing; inline rgb warn colour. 5 read stages. | `.sn-frame`; cut one caption; batch the reads. | code |
| `/open-shop/invite` | page (code; live = sign-in gate) | P2 | Yes | Inline `style` colours, `max-w-[620px]`. "Later" and "Done" go to the same place. No loading.tsx. A read error throws to the root error page. | One "Done"; ReadFailed in place; loading skeleton. | `login-openshop-invite__m/md/d` |
| `/login?next=/vendor-dashboard/team` | the gate a teammate meets | P3 | No | Fine. One card, Google/Apple/email. Signed-out dark follows the phone (allowed for sign-in, owner 24 Nov). | – | `login-team-gate__m/md/d` |
| Shop team invite | accept step (code) | P1 | – | None exists (top-10 #2). | Pending invite + accept door. | code |
| Promote to coordinator / delegate (`PromoteCoordinatorCard`) | card (code) | P2 | No | Raw `ab ab-brand` / `ab-info` classes, `text-[rgb(var(--color-ok))]`. A pending invite link shows truncated with NO copy control, so it can't be re-shared. Revoke acts with no confirm. | ActionButton; a neutral "Copy link"; confirm Revoke (it is irreversible). | code |
| `ConsentModal` (invite delegate) | Sheet (code) | P3 | No | It is on the shared Sheet (good), but nests `role="alertdialog"` inside the Sheet's dialog. `waiting={!agreed}` is used to mean disabled. | Drop the inner role; use `disabled`. | code |

### Coordinator's event views

| Route | Element | P | OLD | Problem | Simpler fix | Shots |
|---|---|---|---|---|---|---|
| `/vendor-dashboard` · Events you run | rows | P2 | No | Top-10 #9. The "Dashboard" pill duplicates the row link; all 3 pills are accent-outlined. | Row opens; 2 neutral icon buttons. | `coord-run__m/d` |
| Coordinator · Budget · view only | Payments due rows | P3 | No | Clean. Each row repeats an amber "Remind the hosts" pill (a list may repeat its rank, K1.4). Amounts read via the money RPC (lab fixture). | – | `coord-budget__m/d` |
| Coordinator · Suppliers | Find / Recommend / Shortlist | P2 | No | Only "Find" shows "Open". "Recommend a partner" and "Add to the shortlist" look like plain text with no door (hidden actions). The caption "Help the hosts choose. They book and pay." and the row "The hosts keep this" both explain. | A chevron on every row that opens; fold the caption into one ⓘ. | `coord-suppliers__m/d` |
| Coordinator · Memories | "The hosts keep this" | P3 | No | A single explainer row (opinion: could be one line under the masthead). | – | `coord-memories__m/d` |
| `/vendor-dashboard/clients/[eventId]` | `OpenTheirEvent` (code) | P2 | No | A hand-rolled filled `bg-sn-accent` button competes with the page's next-move card (two mains). Stage pill hand-rolled `text-[11px]`. | ActionButton neutral; Badge. | code |
| `/vendor-dashboard/clients` | Handled by (team) | P2 | No | Six equal KPI cells on top (Booked · Schedules · Asked · To collect · Overdue · Unread), against Part I.3 "one hero metric". The "Handled by" team filter is buried in the ⇅ sheet. | One hero number plus a quiet line; "Handled by me ▾" on the pinned row for team shops (opinion). | `clients-handled-by__m` |
| `/dashboard/[eventId]` (as coordinator) | `CoordinatingLine` (code) | P2 | partly | `bg-[#2a2622] text-white text-[13px]` with `bg-white/15` pills: hex and raw white (Law 4). It is the only place the role is visible. | Ink-surface token; also a role chip in the account bar. | code |
| `/dashboard/[eventId]` menu | role-agnostic (code) | P1 | – | Top-10 #3. | – | code |
| Account switcher (every page) | "Switch to" panel (code) | P2 | partly | A hand-rolled `role="dialog" aria-modal` with its own `fixed inset-0 z-[52]` scrim. `sn-switcher-in 0.3s ease` (300 ms and `ease` are not tokens) with no reduced-motion rule. Hex gradient `#8a6b39,#5a3b28`. There is no "coordinator" place and no "acting as" line, so the role switch is not obvious. | Move it onto `Sheet`/`RiseScreen`; Move 320 Spring; list "Coordinating · N events" as its own place. | code |
| `/for-coordinators` (public door) | page | P2 | No | Brand §Claims 3 (price promises): "Be the first to bring the event — your booking is free", "No subscription needed. Your clients start free". A sample card shows ₱24,999 (check it reads the catalog). The search box is an always-open field (the shell's, not this page's). Load 1.0–2.3 s (TTFB 1.0 s). | Swap the free-promise lines for product truth; verify the sample price source. | `for-coordinators__m-light-scroll0–4`, `__d-light` |

### Day-of / run of show

| Route | Element | P | OLD | Problem | Simpler fix | Shots |
|---|---|---|---|---|---|---|
| `/dashboard/[eventId]/schedule` | Event Day rail | P2 | No | Moment cards carry coloured left edges per phase ("no coloured side-stripe cards"); `PHASE_TINT` is raw hex. The head is a cluster of unlabelled icons (💬6 · 🎤 · ↕) plus a black hand-rolled ＋ (`bg-ink`, not ActionButton). Times in mono. | Plain cards with a phase dot; ActionButton for Add; words on the icons, or move them to the ThumbRow. | `schedule-dayrail__m` |
| schedule | role + View as | P1 | No | Top-10 #5: the role sits behind ⓘ; View as is a bare 👤 until used. A view-only helper sees edit forms on the travel path (code). | Role chip; "View as · Everyone ▾"; gate the edits. | `schedule-dayrail--view-as__m` |
| schedule | View as list (PickMenu) | P2 | No | Opens in Quick 200 opacity+scale (pass) but has no dim, no blur and no lock behind (K3). | Shared backdrop. | `schedule-dayrail--view-as__m` |
| schedule | Add a moment (Sheet) | P3 | No | Good: shared Sheet, dims, blurs, page inert, reduced-motion 120 ms fade. A duplicate of `NewMomentSheet` (code). | Keep one add sheet. | `schedule-dayrail--add-moment__m` |
| schedule | ~16 pop-ups (code) | P1 | partly | Top-10 #5. The hand-rolled emcee dialog (`emcee-script-button.tsx`) has a filled `bg-terracotta-700` Download next to Copy. The Shift sheet and Approve all use hand-rolled `bg-ink`. Moment inspector: "Release to couple" `bg-terracotta-300` + brand "Done" = two filled. Request rows use `border-l-[3px] border-l-terracotta` (stripe). The travel path uses `ros-p2` `.button-primary`, `<details>`, and a pill row of 3+ lenses. | Merge to one add sheet, one moment sheet and one release; ActionButton everywhere; PickMenu for lenses. | code |
| `/dashboard/[eventId]/guests/checkin` | desk (host / coordinator / helper / supplier) | P2 | partly | Roles are honest: the helper loses the picker and ⚙, the supplier loses Team. But: a hand-made h1 (no PageMasthead); a 3-line explainer ("Scan a guest's QR … headcount keeps itself"); the "Desk · Guests ▾" picker is followed by a plain-text list of its own options "Guests · Suppliers · Team" (says it twice). | PageMasthead "Check-in desk"; cut the caption and the text list. | `desk-host/coordinator/helper/supplier__m/d` |
| checkin | Desk part (PickMenu) | P2 | No | Measured: open Quick 200 (pass). Chevron rotates 300 ms and the press ripple is 520 ms (neither is one of the 5 speeds). No backdrop or lock (K3). | Tokens; shared backdrop. | `desk-host--desk-part-pick__m` |
| checkin | Who runs the desk (SidePanel) | P2 | No | Dims and blurs, locks scroll, closes on backdrop tap (pass). But it is `SidePanel` sliding from the right, ~85 % wide on a phone. D2: "the one floating surface … opens at half on a phone". Scrim 320 ms (E3: scrim Quick 200). Hosts row shows a grey look-alike pill that can't be changed. | `Sheet` at half; Hosts as plain text "Every part". | `desk-host--who-runs-desk__m` |
| checkin | scanner (code) | P2 | No | With a guest selected, both "Scan a guest's QR" and "Mark arrived" are filled mains. The arriving card has a `border-l-2 border-terracotta` stripe. "Next" is a hand-rolled `bg-white shadow-sm` button. The "Listening" dot is `animate-pulse`. The progress bar animates `width`. | Scan goes neutral while a guest is picked; drop the stripe; scaleX; the loop token. | code (scan press not reachable in lab) |
| `/dashboard/[eventId]/live` | wall controls (code) | P2 | No | A stats row of icon+number tiles (Part I.3). FaceBlock frame `rounded-lg bg-ink/[0.04]` with an accent icon. InfoTips whose label is a full sentence. Gate is couple OR coordinator member type, so a helper holding a coordinator row may run the wall (?). | One line of words; short labels; confirm the helper gate. | code |
| `/panood/program/[eventId]` | broadcast canvas (code) | P3 | n/a | An OBS output surface, so house rules mostly don't apply. 3 settings reads in sequence. | Promise.all. | code |
| day-of broadcast | Coordinator broadcast card vs Announce sheet (code) | P2 | No | Two composers for the same `sendCoordinatorBroadcast`, with different looks. | Keep the Announce sheet only. | code |

### Team chat and private lines

| Route | Element | P | OLD | Problem | Simpler fix | Shots |
|---|---|---|---|---|---|---|
| `/dashboard/[eventId]/messages` | Chats list · Groups | P3 | No | Clean list. On the real page the title shows twice: PageMasthead "Chats" plus an aria-hidden `text-[30px]` h2 (code). The error box is a hand-made frame; `button-secondary` (code). | Drop the h2; ReadRefusedNotice. | `crew-chat-list__m` |
| messages · "Day-of crew" thread | header + composer | P2 | No | The head stacks an avatar chip row, a truncated "Grou…" label, ⓘ and search. The paperclip floats alone under the header, though "buttons live inside the text box". Private lines (sky bubble, "only you, Mark and Tita Lu") read well. | One header line "Day-of crew · 6 ▾"; paperclip inside the composer. | `crew-chat-dayof__m`, `crew-chat-as-supplier__m` |
| messages | Your groups (Sheet) | P2 | No | Measured: Sheet 320 + scrim 320 (E3: scrim Quick 200); content steps of 160/180 ms (not tokens). Close 256 ms (= 80 % mirror, pass). The page behind is NOT inert (`main.inert=false`, K3.2). | Shared backdrop sets inert; tokens. | `crew-chat-dayof--group-info__m` |
| messages (code) | typing dots, pins | P2 | No | `animate-pulse` typing dots with 120/240 ms delays; `grid-template-rows` animations in `changed-row.tsx` and `chat-pins.tsx` (E2.2, height-like); `duration-300` and `duration-1000`. | Tokens; transform-only. | code |
| messages (code) | helper entry | P3 | No | `lib/chat-groups.ts` has no helper kind, so a helper has no Day-of crew door (?). The coordinator can't make a group. | Confirm intended. | code |

### Shop team (Shop Manager · Branch Manager · Account Manager)

| Route | Element | P | OLD | Problem | Simpler fix | Shots |
|---|---|---|---|---|---|---|
| `/vendor-dashboard/team` | `HelpersView` (code) | P2 | partly | Top-10 #10. No PageMasthead (ToolPin). Many `text-[Npx]`. | – | code |
| team | Invite (`InviteHelperSheet`, code) | P3 | No | Shared Sheet (good). An explainer line ("They sign in on their own phone…"), `text-[17px]`. | Keep the seat line only. | code |
| team | Member card `<details>` (code) | P3 | No | Opens in place; the rotate uses tokens (pass). `text-[14px]/[15px]`. | Type scale. | code |
| team | Who works what (code) | P2 | Yes | A hand-rolled `SubmitButton` in `border-success-300 text-success-900` (numbered palette), a `text-[10px]` mono caption, pill rows of checkbox chips. | ActionButton neutral; FormRows. | code |
| `@rise/(.)team` | layer head (code) | P2 | No | Titled "Helpers · Who can see your schedule" over a screen titled "Team" that manages 6 roles; the skeleton title differs again. | One name: "Team". | code |
| `/vendor-dashboard/team/roles` (stub) | redirect → `?section=roles` (code) | P2 | No | Explainer paragraph plus a second caption. A Branch Manager sees the list AND a RoleLock under it. | Cut captions; one quiet line for non-owners. | code |
| `/vendor-dashboard/team/roles/inquiries` (stub) | `InquiriesSection` / `AdjustPanel` (code) | P2 | No | A row of 3+ neutral choice buttons (should be a PickMenu); an explainer paragraph plus an InfoTip; N×M count reads; sections still draw under a "read failed" note (Law 7). | PickMenu + Save; hide the sections on failure; batch. | code |
| `/vendor-dashboard/branches` | redirect (code) | P3 | – | Redirects to `/profile#where`, but its `loading.tsx` flashes a list skeleton first. | Delete that loading. | code |
| `/vendor-dashboard/lines` | private lines (code) | P3 | No | Modern (ToolPage, sn-frame, swipe with Undo). Inline `rgb(var(--color-danger))` styles; a footer explainer plus a TIP repeated on every section. | ReadFailed; cut the footer. | code |
| `/vendor-dashboard/invite` | QR codes + Booked generator (code) | P2 | Yes | `LockedQrGenerator` is fully pre-standard: raw inputs, `text-terracotta-700`, hand-made frames, a bare `transition`, an always-open search, a typed `Total ₱…` instead of `formatPhp`. The "Add a client" icon sits in a gold pastel box. About 9 sequential reads. `fetchVendorServices().catch(() => [])` shows a failed read as "no services" (Law 7). | Rebuild the form on FormRows; formatPhp; ReadFailed; batch. | code |

## Motion · measured (live + labs) and read (code)

| Thing | Measured | Standard | Verdict |
|---|---|---|---|
| Sheet open (add moment, groups) | panel 320 ms transform+**clip-path**; scrim 320; content 160/180; close 256 | Move 320 Spring; scrim Quick 200; content steps 40 ms apart; close = open at 80 % | Mostly pass. Fail: scrim 320, the 160/180 steps, and clip-path (E2.2 "transform and opacity only"). |
| Sheet with reduced motion | 120 ms opacity only | "a 120 ms fade, no travel" | Pass |
| PickMenu list | open 200 ms opacity+scale, close instant | Pop: open Quick 200, close Tap 100 | Pass (close could be 100) |
| PickMenu chevron / button colour | 300 ms transform / 300 ms background-color | 5 speeds only | Fail (300 is not a speed) |
| Press ripple span | 520 ms (`--sn-m-ripple`) | Tap 100 in, Release 280 back | Fail (off-token) |
| Press scale | 280 ms scale | Release 280 | Pass |
| SidePanel (Who runs the desk) | 320 ms in, 320 ms out, scrim 320 | close mirrored at 80 %; scrim 200 | Fail (minor) |
| Account switcher (code) | `sn-switcher-in 0.3s ease`, no reduce rule | Move 320 + Settle/Spring; reduced fallback | Fail |
| Check-in "Listening" dot, chat typing dots (code) | `animate-pulse` (2 s) | one 1400 ms loop only | Fail |
| Check-in progress bar (code) | animates `width` | transform only | Fail (E2.2) |
| Chat pins / changed rows (code) | animate `grid-template-rows` | "Never … grid rows" | Fail |
| Switch knob (code) | `--sn-m-toggle` 260 ms | 280 | Fail (minor) |
| Global easing token (code) | `--sn-ease` = `.2,.7,.2,1` | Settle `.2,.8,.2,1` | Fail (house-wide; flag to the motion owner) |
| Spinners (code) | `animate-spin` in ClaimAccessCard, planning todo, live mode-control | "No spinners" (CLAUDE.md §3 Loading) | Fail |
| `/for-coordinators` reveal | `sn-w-reveal` on `view()` timeline, transform+opacity | E4 Reveal | Pass. Note: a Playwright full-page capture shows the sections blank until scrolled. Real scrolling shows them (`__m-light-scroll*`). |
| Sign-in mark | `forming-mark` 700 ms after 700 ms delay | Rise 700 | Pass |
| Invite doors (host / crew / samahan / papic / join) | no motion | none required | Pass |
| Global reduced-motion | `globals.css` freezes all transitions | E2.7 | Pass (covers the bare `transition` uses) |

## Speed

- **Live, signed out (load event):**
  - join 0.43–0.55 s
  - samahan 0.56–0.69 s
  - login 0.53–0.70 s
  - host-accept 0.57–0.74 s
  - crew 0.64–0.92 s
  - papic 0.63–2.3 s (cold TTFB 2.1 s)
  - `/vendor-invite/*` 404 1.4–2.3 s
  - `/for-coordinators` 1.0–2.3 s

  Every one of the last three is over the 0.7 s target.
- **Signed-in, from code: every page breaks "one batched read per screen".**

  | Page | Reads |
  |---|---|
  | schedule | 1 Promise.all, then ~15 awaits, plus ~5k lines of client sheets shipped with the rail |
  | team | 6 stages |
  | invite | ~9 sequential |
  | check-in | 5 waves |
  | live | 4 |
  | messages | ~8 waves |
  | inquiries | a waterfall plus an N×M fan-out |
  | access-requests | 4 in sequence |

  These are the likeliest pages to miss 0.7 s.

## Pages counted for OLD DESIGN = Yes (11)

1. `/host/accept/[token]`
2. `/join/[eventId]`
3. `/join/[eventId]/connect/confirm`
4. `/join/[eventId]/set-password`
5. `/join/[eventId]/success`
6. `/join/crew/[token]`
7. `/papic/join/[token]`
8. `/vendor-invite/[slug]` 404
9. `/open-shop/invite`
10. `/vendor-dashboard/invite` (Booked form)
11. `/dashboard/[eventId]/access-requests`

Partly old: `/dashboard/[eventId]/schedule` (travel path, `ros-p2`) and `/samahan/join/[token]` (button only).

The 31 audited pages:

- **Invites and doors:** host/accept, join ×4, join/crew, samahan/join, papic/join, vendor-invite, open-shop/invite, for-coordinators, login gate.
- **Host side:** hosts, people, access-requests, schedule, checkin, live, panood/program, messages (list + thread), the event dashboard as coordinator.
- **Supplier side:** clients/[eventId], Events you run, team, team/roles, team/roles/inquiries, branches, lines, invite.

## /dashboard/[eventId]/access-requests (code) · detail

- P2, OLD Yes. There is no role gate, so a helper or coordinator can open it and likely sees "Nothing waiting on you."
- `RequestCard`:
  - Share/Decline are hand-rolled filled `bg-success-500` / `bg-warn-600` toggles beside the one "Send my answer" main (K1).
  - The quote uses a `border-l-2` stripe.
  - The error box is a hand-made frame.
- `ClaimAccessCard`: a filled `bg-ink` Approve, `animate-spin`, a bare `transition`.
- **Fix:** redirect non-hosts; ActionButton main + neutral; a plain quote; a waiting state, not a spinner.

## /dashboard/[eventId]/hosts and /people (code)

- **hosts** (P3, OLD No): one Promise.all and honest refusal (good). The masthead action is `button-secondary` and the back chip is hand-rolled `rounded-md bg-ink/5`. Fix: ActionButton neutral.
- **people** (P3, OLD No): honest null counts and reads gated by role (good). `text-[12.5px]/[12px]/[13px]`. Fix: type scale.
