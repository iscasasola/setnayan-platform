# Design + motion audit · GUEST area · 6 Dec 2026 (read-only)

Owner, 6 Dec: *"check all the pages and popup needs a simpler and easier design plus checking all animations."*
Live site checked: `setnayan.com` serving `6a3d507` (= `origin/main` at audit time, from `/api/health`).
Standards used (specs corpus `main` @ `397f058`): `HOUSE_DESIGN_STANDARD_2026-11-20.md` (HDS, Parts A–K), `DARK_MODE_STANDARD_2026-11-20.md`,
`MOTION_STANDARD_2026-11-18.md` (MS), `BUILD_RULES.md`. Screenshots: `guest/` beside this file (375 px phone, touch, unless the name says `d-light` = 1280 px).
Anything marked *(opinion)* is my judgement, not a written rule.

## The 10 worst items

| # | Route · element | P | Problem | Simpler fix |
|---|---|---|---|---|
| 1 | `/[slug]` keyed hub, first screen | P1 | Two accent buttons for the same act, "Confirm attendance" and "Reply", one swipe apart (HDS K1.1 "at most ONE main button"). | One "Reply" button on the cover; drop the second. |
| 2 | Every Event Hub page (`/[slug]`, `/find-seat`, `/everyone`, `/pabuya`, `/seat`, `/venue`) | P1 | Loads take 2.1–3.7 s (median `load`), TTFB 0.6–1.9 s, against "every load under 0.7 s" (HDS A8, G1). `find-seat` is the slowest (3.7 s). | Cache the anonymous hub shell (HDS G2 "Public pages are cached / static"); one batched read for the keyed part. |
| 3 | `/[slug]/find-seat` "FIND MY TABLE" button | P1 | The one main button is painted grey with a drop shadow, so it looks disabled before and after typing. | Accent fill (theme accent), no shadow, as `ActionButton tone="brand"`. |
| 4 | Anonymous doors that end in a wall: `/papic/guest`, `/papic/pool`, `/papic/decorate`, `/papic/demo/*`, `/[slug]/find-my-table`, `/[slug]/seat`, `/venue` "Make your avatar" | P1 | A guest who lands here gets "Open your invitation first" and no button, or is bounced to the hub cover. A 60-year-old guest has no next step. | One button on every such card: "Open my invitation" → the hub's Scan QR / Lost QR sheet. |
| 5 | `/sample/hub/[guestKey]` | P1 | 404 on live for both persona keys although `screens.generated.json` marks it `connected`. | Fix the route or mark it as not live in the map; then audit it. |
| 6 | Dead-link and error cards (`/claim/*`, `/papic/{join,me,claim,seat}/*`, `/panood/cam/*`, `/samahan/join/*`, `/join/crew/*`, `/papic/demo/*`, `/papic/order/*` → 404) | P2 | One state drawn five ways: shadow card + mono kicker + "Back home", unframed "Go to Setnayan", "Go home", no button at all, and the site 404 with "Browse suppliers" (wrong next step for a guest). HDS A5 "Same piece, same place, same words", F4 `ErrorState`. | One `ErrorState`: what broke → what survived → "Open my invitation" (guest) as the one button. |
| 7 | Hub dress code "Do / Don't" boxes | P2 | Coloured left border stripe on the Do box (HDS H3 "🚫 Never a coloured side stripe"). Wish list, GCash and Bank rows use icons in pastel tiles (HDS Part I.2 "No icon tiles"). | Plain hairline rows; colour only on the word; drop the icon tiles. |
| 8 | Hub cover "SWIPE UP" hint | P2 | `cover-hint-nod` runs 2.4 s ease-in-out, infinite, on every hub. MS §2 allows ONE loop (Sheen). (MS §1 puts the couple's own Hub motion out of scope; this hint is app chrome, not a couple's choice, *opinion*.) | Nod twice, then stop; reduced motion: none. |
| 9 | `/[slug]/venue` 3D room (live + lab) | P2 | Signed-out guest sees a dark app chrome page (HDS K2.4: signed-out pages are light), a 4-instruction caption under the room ("Tap the floor to walk · tap your gold seat… · drag to look", the no-explainer-captions rule), "Loading the 3D room…" plain text instead of the Ghost skeleton (HDS F1), and 20 px-tall "Make your avatar" / "Back" text links (HDS D1, 44 px). | Light page, one short line ("Tap the floor to walk"), the rest behind ⓘ; Ghost frame of the room; 44 px controls. |
| 10 | Papic guest camera (`PapicGuestCapture`, lab) | P2 | ⓘ buttons are 16×16, Grid 36×36, 1×/2× 44×36, Photo/Snippet 57×32 (HDS D1 "Every press ≥ 44 × 44"). The 0-credit state still draws a dead shutter, Photo/Snippet and My shots. | 44 px halos (`.sn-hit`); a closed camera hides the controls it cannot use. |

**Pages still in old (pre-standard) design: 16 of the 24 distinct guest screens reached** (find-seat, find-my-table, seat, everyone, pabuya, venue, papic guest/pool/decorate, the invalid-link card, join/crew, papic demo, Challenges rows, closed camera, Me, live) (see the OLD column below). The couple-themed hub itself is exempt from the app look (HDS B3 "Guest Event Hub = the couple's own 5-colour theme"), so it is not counted, but its app-drawn parts are.

## Reach and method

- **Inventory**: the 42 `area: guest` routes in `apps/web/lib/ugat/screens.generated.json` (origin/main) plus the guest-facing `/login`.
- **Live, signed-out** (a guest never logs in): event `ana-ben-2` on `www.setnayan.com`. It is **invitation-only**, so every keyed sub-page (`/invite`, `/invite/enter`, `/invite/reply`, `/welcome`, `/avatar`, `/print`, `/request`, `/recap`, `/hub`) redirects an anonymous visitor to the hub cover. Their own screens were not reachable live.
- **Keyed views** (what a guest with a link sees) were walked in the shipped dev labs on a local `next dev` (fixtures, no database, nothing written): `/dev/maker-lab/guest` (keyed hub), `/dev/guests-lab?part=seatview` (Your seat 2D + walk), `/dev/guest-venue-lab` (3D room), `/dev/papic-camera-lab` (camera, 0-credit, closed, Challenges rows), `/dev/hub-exit-lab?frame=me` (Me). Lab load times are dev-compile times and are **not** reported.
- **Not reached, and why**: Gerald's own key on `ana-ben-2` (no DB access, his full name is not in the repo, and the name search is exact; a search for a made-up name returned the honest no-match state). Token routes (`/claim`, `/papic/join|me|seat|order|claim|demo`, `/join/crew`, `/samahan/join`, `/panood/cam`, `/pay`, `/receipts/*`, `/join/[eventId]/*`, `/wall/[eventId]`) were only seen in their invalid-token state. `/live/screen` redirects to `/live`. `/[slug]/cached/[key]`, `/[slug]/print` (keyed) not reached. The 3D **ChaseCam** from the door to the chair did not start in `/dev/guest-venue-lab` (camera stayed at the overview for 10 s), so it is **unverified**. The Challenges board as a guest sees it (seat camera with `challenges=1`) drew no prompts in the lab; only the couple-side rows were seen.
- **Dark**: guests are signed out, and `lib/appearance.ts` `darkApplies` paints dark for signed-out visitors only on `/login`, `/signup`, `/open-shop`. Every guest page was shot with `sn-theme=dark` + `prefers-color-scheme: dark` and stays light, as ruled (DARK_MODE §1 "Guest Event Hub … never the app's glow"). `/login` turns dark correctly (body `rgb(18,17,16)`). Exceptions that paint dark anyway: `/[slug]/venue`, `/live`, the camera.
- **Motion** was read with `document.getAnimations()` (name · duration · easing · iterations) at load and right after each tap, and re-shot with `reducedMotion: 'reduce'`. Press feel (`waapi 280ms cubic-bezier(.34,1.56,.64,1)`, the Spring fallback) shows on every tap and matches MS Release 280.
- Pop-ups were opened by tapping every non-submitting button; RSVP, Submit report, I sent it, uploads and payments were never pressed.

## Load times (live, median of 3 loads; ms)

| Route (as reached) | TTFB | FCP | load | ≤ 0.7 s? |
|---|---|---|---|---|
| `/ana-ben-2` hub cover | 987 | 1404 | 2404 | ✗ |
| `/ana-ben-2/find-seat` | 1924 | 2516 | 3723 | ✗ |
| `/ana-ben-2/everyone` | 1312 | 1536 | 2446 | ✗ |
| `/ana-ben-2/pabuya` | 653 | 1128 | 2449 | ✗ |
| `/ana-ben-2/find-my-table` | 793 | 1036 | 2306 | ✗ |
| `/ana-ben-2/seat` | 854 | 1076 | 2099 | ✗ |
| `/ana-ben-2/venue` | 595 | 912 | 2242 | ✗ |
| `/ana-ben-2/recap` → `?story=later` | 1203 | 1520 | 3100 | ✗ |
| `/papic/guest` · `/papic/pool` | 377–629 | 656–892 | 1297–1301 | ✗ |
| `/papic/try` | 364 | 712 | 1312 | ✗ |
| `/login` | 347 | 700 | 794 | ✗ (close) |
| `/live` | 354 | 620 | 799 | ✗ (close) |
| token error cards | 340–520 | 550–930 | 800–1120 | ✗ |
| find-seat name search (tap → answer) | — | — | 584 | ✓ |

## Motion found

| Where | What moves | Duration · easing | Standard | Verdict |
|---|---|---|---|---|
| Hub cover | `cover-hint-nod` (swipe-up chevron) | 2400 ms ease-in-out, ∞ | MS §2: one loop only (Sheen) | FAIL (*see #8*) |
| Hub cover | `stdBloom` save-the-date bloom | 900 ms Settle, once | not one of 5 speeds; couple Hub motion is out of scope (MS §1) | n/a (exempt) |
| Hub "the day, the details ↓" | page reveal: opacity + translate + visibility | 350 ms `ease` | Move 320 · Settle | FAIL (off-token) |
| Hub Report sheet | `sn-hub-fade` scrim | 200 ms | Scrim Quick 200 | PASS |
| Keyed hub wish sheet ("Send for the Rice cooker") | sheet + scrim + parts | 320 Settle, 320 linear, 180, 160 | Stack 320 Spring open; 180/160 not tokens | FAIL (mixed) |
| Every tap | press spring-back | 280 ms `cubic-bezier(.34,1.56,.64,1)` | Release 280 · Spring fallback | PASS |
| `/papic/try` filter pills, camera Photo/Snippet, login inputs | colour/border transitions | 150 ms `cubic-bezier(.4,0,.2,1)` / `ease` (Tailwind default) | not one of the 5 speeds / 2 easings | FAIL |
| `/papic/try` menu drawer | `fd-scrim-in`, `fd-drawer-in` | 200 ms | Scrim 200 ✓; drawer should be Move 320 | FAIL (drawer) |
| `/papic/try` Sign in dialog | `hr-ov-fade`, `hr-si-rise` | 220 ms, 320 ms | scrim should be 200 | FAIL (220) |
| Your seat 2D (`PathWalker`) | dot walks entrance → seat, fades into YOU | ~3 s observed (code: 450 + 2600 ease-in-out + 240) | MS §2 named exception | PASS; reduced motion: no dot ✓ |
| 3D room | ChaseCam door → chair | not observed in lab | MS §2 named exception | UNVERIFIED |
| `/find-seat`, `/everyone`, `/pabuya`, error cards | nothing moves | — | MS #4 Enter (320, 8 px) wanted on content arrival | FAIL (missing, P3) |
| Loading states | 3D "Loading the 3D room…" text; find-seat "LOOKING…" label | — | HDS F1 Ghost; MS #35 Busy | FAIL (P3) |

## Every page and pop-up

Columns: SIMPLER / EASIER / STANDARD notes are folded into "Problem"; MOTION and OLD are their own columns.

| Route | Element | P | Problem | Simpler fix | MOTION | OLD | Screenshots |
|---|---|---|---|---|---|---|---|
| `/[slug]` (anon, invite-only) | cover | P2 | Cover shows only "Add to calendar" + "See our page ↓"; "Open your invitation" is hidden one swipe down, under "the day, the details ↓". The way in for a guest is not on the first screen. | Put "Open your invitation" on the cover as the one main button. | FAIL (#8, 350 ms reveal) | No (theme) | `guest/hub__1-cover.jpg`, `guest/hub__m-light.jpg`, `guest/hub__d-light.jpg`, `guest/hub__m-dark.jpg` |
| `/[slug]` (anon) | "Open your invitation" → Scan QR · Upload QR · Lost QR? Login | P2 | Two outlined buttons of equal weight plus a link, and a second line "by invitation only — ask the hosts" repeated. A 60-year-old must choose between Scan and Upload. | One "Scan my QR" button; "Upload a photo of it" and "Lost it? Sign in" as text links. | — | No | `guest/hub__2-after-details.jpg`, `guest/hub__3-open-invite.jpg` |
| `/[slug]` (anon) | countdown card | P3 | Static card with a drop shadow and 4 equal boxed numbers (HDS B6 "Static cards … get none"; Part I.3 one hero metric). Couple theme may own this *(opinion: the shadow is app chrome)*. | Hairline card, days large, the rest quiet. | — | Yes | `guest/hub__2-after-details.jpg` |
| `/[slug]` (anon) | bottom nav with ONE cell "Home" | P2 | A one-cell bottom bar that goes nowhere new. | Hide the bar when there is one destination. | — | — | `guest/hub__2-after-details.jpg` |
| `/[slug]` | **Report sheet** | P3 | Good: dims + 6 px blur, page `inert`, scroll locked, closes on outside tap (HDS K3 ✓). But "Submit report" is gold-700 (`rgb(140,105,50)`) while the hub's other main button is terracotta, and 6 radio cards (HDS D2 "3+ choices → PickMenu"). | Terracotta (or theme accent) main button; reasons in one PickMenu. | PASS (200 scrim) | No | `guest/hub__report-sheet.jpg` |
| `/[slug]` keyed (lab) | first screen | **P1** | "Confirm attendance" AND "Reply", both accent-filled (HDS K1.1). | One "Reply". | FAIL (#8) | No | `guest/lab-keyhub__full375.jpg`, `guest/lab-keyhubtap__tap-Reply.jpg` |
| `/[slug]` keyed (lab) | one long scroll (~7,800 px at 375) | P2 | E-Gifts, countdown, note, program, venues, dress code, entourage, all on one page; no way to jump. A guest who wants "where and when" scrolls past gifts first. | Order: When & where → Reply → Your seat → Dress code → Gifts → Entourage (`docs/brand.md` Page order, *opinion* that it applies inside the hub); a sticky 3-tab PillSelector (Welcome · Details · Me) the tabbed body named in `app/sample/hub/[guestKey]/page.tsx` (S3). | — | — | `guest/lab-keyhub__full375.jpg` |
| `/[slug]` keyed (lab) | E-Gifts wish list + GCash/Bank cards | P2 | Icon in a pastel tile on every row (HDS I.2); dashed "Sent a gift?" card + green "never touches your money" box + explainer "Tap a wish to send toward it — or give any amount below" (no-explainer-captions rule). | Plain hairline rows; one line of trust copy behind ⓘ. | — | Yes | `guest/lab-keyhub__full375.jpg` |
| `/[slug]` keyed (lab) | **Wish sheet** "Send for the Rice cooker" | P3 | Good K3 behaviour (scrim, `inert`, scroll lock). Both a ✕ and a "Close" button (two ways to do one thing, HDS A3). Off-token 180/160 ms parts. | Keep ✕ only; "I sent it" stays the one main button. | FAIL (mixed) | No | `guest/lab-keyhubtap__tap-Rice_cooker.jpg` |
| `/[slug]` keyed (lab) | dress code Do / Don't | P2 | Gold left border stripe on "Do" (HDS H3 🚫). | Two hairline lists; colour on the word "Do" only. | — | Yes | `guest/lab-keyhub__full375.jpg` |
| `/[slug]` keyed (lab) | program times | P3 | Every time shows twice ("2:30 PM / 6:30 AM your time") plus a caption "your phone is on GMT+00:00". For a PH guest it is noise *(opinion; it is right for overseas guests)*. | Show "your time" only when the phone's zone differs, and once at the top. | — | — | `guest/lab-keyhub__full375.jpg` |
| `/[slug]` Me (lab `hub-exit-lab?frame=me`) | Me stage | P2 | "Your seat · Table 5 →" is white text on a bright photo (HDS B6 "Text over a photo: a gradient into a readable band"); two filled buttons (black "Send their invite" + terracotta "Yes, save to my account", HDS K1.2); a 3-line privacy paragraph. | Readable band behind the seat line; "Send their invite" neutral; privacy line behind ⓘ. | — | Yes | `guest/lab-me__t2000.jpg` |
| `/[slug]/find-seat` (anon) | page | **P1** | Grey shadowed main button (#3); two headings ("which table?" + "Type your full name"), a sub-line and a dashed explainer box before the guest acts; back is a heavy black circle. | One heading "Find your table", the field with its button inside it (BUILD_RULES "Buttons live inside the text box"), the invite link as one text link. | FAIL (no Enter; "LOOKING…" label swap, no Busy) | Yes | `guest/find-seat__m-light.jpg`, `guest/find-seat__1-focus.jpg`, `guest/find-seat__2-typed.jpg`, `guest/find-seat__d-light.jpg`, `guest/find-seat__m-dark.jpg` |
| `/[slug]/find-seat` | no-match state | P2 | Lower-case "hmm" heading + 3 paragraphs + "TRY AGAIN". Honest, but a wall for an older guest. | One line "We couldn't find that name." + "Try again" + "Ask the host at the door". | — | Yes | `guest/find-seat__4-nomatch.jpg` |
| `/[slug]/find-seat` | "Open your invitation" link | P2 | 118×17 px target (HDS D1). | 44 px row. | — | — | `guest/find-seat__m-light.jpg` |
| `/[slug]/find-seat` keyed — Your seat 2D (lab `guests-lab?part=seatview`) | map | P2 | The dotted path runs straight through the Choir table; "Sponsors" breaks as "Sponsor / s"; the "Lab Lechon House" supplier chip sits over a table; the YOU pin collides with the Stage label; "Walk the room in 3D" is a 122×17 text link. | Route the path around tables; never break a table name mid-word; chips off tables; 44 px "Walk the room in 3D" button. | PASS (walk; reduced = no dot) | No | `guest/lab-seatview__t300.jpg`, `guest/lab-seatview__t1500.jpg`, `guest/lab-seatview__t3500.jpg`, `guest/lab-seatview-reduce__t1500.jpg` |
| `/[slug]/find-my-table`, `/[slug]/seat` (anon) | "Open this from your invitation" | **P1** | Dead end: a shadow card, no button; the next step is in words only. | "Open my invitation" button (#4). | FAIL (no Enter) | Yes | `guest/find-my-table__m-light.jpg`, `guest/seat__m-light.jpg`, `guest/find-my-table__m-dark.jpg` |
| `/[slug]/everyone` (anon) | page | P2 | Two explainer paragraphs and an empty "entourage hasn't been shared" note; the only control is "Back to the invitation". | One empty state line + the one button "Open my invitation". | FAIL (no Enter) | Yes | `guest/everyone__m-light.jpg`, `guest/everyone__d-light.jpg` |
| `/[slug]/pabuya` (anon, not set up) | E-Gifts page | P2 | Dashed empty box + green info box + kicker "E-GIFTS · DIGITAL MONEY DANCE"; empty state has no button; the "Event Hub" back pill top-left plus "In this event" chips duplicate the way back. | `EmptyState` with one action "Back to the invitation"; drop the footer chips. | FAIL (no Enter) | Yes | `guest/pabuya__m-light.jpg`, `guest/pabuya__d-light.jpg` |
| `/[slug]/venue` (anon + lab) | 3D room | P2 | See #9: dark chrome on a signed-out page; 4-instruction caption; plain-text loader; 20 px links; ~130 px empty band above the room in the lab; "Make your avatar" sends an anonymous guest back to the hub cover. | Light page, one-line hint, Ghost loader, 44 px controls; hide "Make your avatar" without a key. | UNVERIFIED (ChaseCam) | Yes | `guest/venue__m-light.jpg`, `guest/venue__1-tap-floor.jpg`, `guest/venue__2-avatar.jpg`, `guest/lab-venue3d__t1000.jpg`, `guest/lab-venue3d__t6000.jpg` |
| `/[slug]/recap` (anon) | redirect | P3 | Lands on the hub with `?story=later`; nothing tells the guest the recap is not ready. | A one-line state on the cover ("The story arrives after the day"). | — | — | `guest/recap__m-light.jpg` |
| `/[slug]/invite`, `/invite/enter`, `/invite/reply`, `/welcome`, `/avatar`, `/print`, `/request`, `/hub` (anon) | redirect to cover | — | Not reachable without a key; not judged. | — | — | — | `guest/hub__m-light.jpg` |
| `/papic/guest`, `/papic/pool`, `/papic/decorate` (anon) | "Open your invitation first." | **P1** | Dead end, no button (#4); shadowed card; mono caps kicker "GUEST CAMERA". | One button "Open my invitation". | FAIL (no Enter) | Yes | `guest/papic-guest__m-light.jpg`, `guest/papic-pool__m-light.jpg`, `guest/papic-decorate__m-light.jpg` |
| Papic guest camera (lab) | camera | P2 | Small targets (#10); "150 credits left" + "Ready ⓘ" pills; a "Feature my clips ⓘ / Add an 8 s 1440p clip" upsell row on the live camera. | 44 px halos; one status pill; move the upsell to My shots. | FAIL (150 ms Tailwind on Photo/Snippet) | No | `guest/lab-cam__t2500.jpg`, `guest/lab-camtap__tap-Snippet.jpg` |
| Papic guest camera, 0 credits (lab) | "The host hasn't opened your camera yet" | P2 | The message sits over a live viewfinder with a dimmed shutter, Photo/Snippet and My shots still drawn. | Draw the closed door (as the seat-closed state does) instead of a dead camera. | — | No | `guest/lab-camzero__t1500.jpg` |
| Papic seat camera, closed (lab) | "This camera isn't open yet" | P3 | Clear. Shadowed card; "Open the Event Hub" is a grey chip, not a button. | Hairline card; neutral `ActionButton`. | — | Yes | `guest/lab-camclosed__t1500.jpg` |
| Challenges rows (lab `lane=challenges`, couple side of the guest board) | rows | **P1** | Titles squeezed to 2–3 words a line ("Catch the / lola / dancing"); the "RECOMMENDED" tag is clipped under "30 min"; two 34 px hide/show buttons. Broken-looking. | Title full width on its own line; tags + time + "Ask now" on one row below; 44 px controls. | — | Yes | `guest/lab-challenges__t2000.jpg` |
| `/papic/try` | page | P2 | Public shell with an always-open search box (BUILD_RULES "Search is a round icon until tapped"); filter pill row ORIG/RETRO/MONO/CINE/… (HDS D2 "Any set of choices is a dropdown, never a pill row"); three paragraphs of explainer. | Search icon; one PickMenu "Look: Original ▾"; one line + ⓘ. | FAIL (150 ms) | Partly | `guest/papic-try__m-light.jpg`, `guest/papic-try__d-light.jpg` |
| `/papic/try` | **menu drawer** | P2 | Scrim + 6 px blur + `inert` + closes on outside tap ✓. The drawer's "Sign in" is a gold filled pill (HDS "gold main buttons … superseded, now terracotta everywhere"). | Terracotta, or neutral since the page's main act is the camera. | FAIL (drawer 200, not Move 320) | No | `guest/papic-try__menu-drawer.jpg` |
| `/papic/try`, `/login` | **Sign in dialog** | P3 | K3 ✓ (scrim, blur, `inert`, body locked). Tapping outside on `/login` goes to `next` (the hub) ✓; with no `next` it goes to `/?discover=1`, not back where the guest was. | Outside tap = history back when there is one. | FAIL (220 ms scrim) | No | `guest/papic-try__signin-dialog.jpg`, `guest/login__m-light.jpg`, `guest/login__1-email.jpg`, `guest/login__2-tap-outside.jpg` |
| `/login` | dark | P3 | Dark paints (signed-out follows the phone ✓); no top-block glow on the card (DARK_MODE §3) *(opinion: the photo is the top block)*. "Create account" link is 88×17. | 44 px link. | — | No | `guest/login__m-dark.jpg`, `guest/login__d-light.jpg` |
| `/claim/*`, `/papic/{join,me,claim}/*`, `/papic/seat/*` (→ claim), `/panood/cam/*`, `/samahan/join/*` | invalid link card | P2 | #6: shadow card, mono caps kicker ("LOVED ONES", "GROUP"), small grey "Back home"/"Go home" chip; "SETNAYAN" wordmark link 171×30. | One `ErrorState`, one 44 px button. | FAIL (no Enter) | Yes | `guest/claim-bad__m-light.jpg`, `guest/papic-join-bad__m-light.jpg`, `guest/samahan-bad__m-light.jpg`, `guest/panood-cam-bad__m-light.jpg` |
| `/join/crew/*` | invalid QR | P2 | Different look again: no frame, shield icon, "Go to Setnayan" 145×40. | Same `ErrorState`. | — | Yes | `guest/join-crew-bad__m-light.jpg` |
| `/papic/demo/*` | expired demo | **P1** | No button at all: "open a new one from the Papic tile on the Setnayan homepage" in words. | Button "Try it again" → `/papic/try`. | — | Yes | `guest/papic-demo-bad__m-light.jpg` |
| `/papic/order/*` (bad) · `/i/[slug]` · `/sample/hub/*` | site 404 | P2 | Accent "Take me home" + outlined "Browse suppliers": wrong second step for a guest *(opinion)*; K1 ✓. `/sample/hub/*` should not 404 (#5). | Second action "Open my invitation" on guest routes. | — | No | `guest/papic-order-bad__m-light.jpg`, `guest/sample-hub-moh__m-light.jpg` |
| `/live` (venue screen connect) | page | P3 | Own dark look, accent-outlined input + accent button (two accent edges in one scope, K1.2 *(borderline)*); fine for a TV. | Neutral input outline. | — | Yes | `guest/live__m-light.jpg` |
| `/pay/*` (signed out) | redirect to `/login?next=` | — | Correct gate; not judged further. | — | — | — | — |

## What a builder needs to know

- Nothing in app code was changed. No guest was RSVP'd, nothing was uploaded, no report or gift was sent.
- The guest Event Hub wears the couple's theme by rule (HDS B3, DARK_MODE §1); items above flag only app-drawn parts (buttons, cards, captions, motion) or owner-absolute rules (side stripe, one main button, 44 px, no-explainer captions).
- Load times are live, signed-out, from a cloud container in a different region from `sin1`. Treat them as relative; the gap to 0.7 s is real either way.
