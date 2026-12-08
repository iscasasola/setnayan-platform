# The next app version after 1.0.1: one plan for the owner's OK (8 Dec 2026)

> **DECIDED 8 Dec** (specs DECISION_LOG `81c8fee1`): Q1–Q8 and Q12 approved as recommended, Q5 answered.
> **Owner correction, 8 Dec:** *"let us not do supnayan and chatnayan for now."* So Q9 and Q11 are NO, Q10 is moot,
> and #8289 stays parked. The 1.1 build brief is § 9.
> **Owner, 8 Dec, later:** *"build them all first? let's place them all for 1.1?"* So **Q2 is reversed: one version.**
> 1.1 (build 12) carries the supplier plans, the rating prompt **and** Papic background sending. Android (Q6) still
> waits for the Play app; the screenshot retake rides 1.1 only if its gate opens before Submit.
>
> **Nothing is built until the controller assigns builders.** Owner, 8 Dec: *"we can now start creating the updates for
> the next version that were halted"*. Re-measured on 8 Dec against `origin/main` @ `9f66c3c120`; production serves
> `bd9af9d` (`/api/health`). Prices are never written here: each one is named by its catalogue row.

## 0 · The answer in six lines

1. **Supplier plans are almost done.** The web half is built and waits behind `SetnayanIAP/4`. The native change is one
   user-agent token plus the version number. The rest is owner work in App Store Connect, and the App Store Connect
   names are **out of date** (they still say the 22 Nov sizes).
2. **Papic background sending is a real native build**, but smaller than feared. The guest lane **already** uses a
   presigned PUT, so the "guest lane needs a PUT" question is closed. The code even has a socket for it
   (`setPapicTransport`). The record step should be **(b): the server records when the file lands**. That needs one
   migration, so it needs the owner's GO.
3. **One version (owner, 8 Dec: *"let's place them all for 1.1"*).** **1.1 (build 12)** = supplier plans + the
   rating prompt + Papic background sending + the re-filmed previews. One Archive, one review, one Submit. The cost,
   said plainly: the supplier plans in the app now wait for the slowest piece, which is the Papic migration GO, the
   plugin build and the real-iPhone test (Level 1 is unproven). The supplier plans stay live on the web meanwhile.
4. **Store videos are ready.** The iPhone and iPad previews were re-filmed with the new camera on 6 Dec. **Store
   screenshots should wait** for the held event dashboard (#8833) and the consolidation look fixes. Don't hold 1.1
   for them.
5. **#8289 (Supnayan): stays parked.** Owner, 8 Dec: *"let us not do supnayan and chatnayan for now."* No Supnayan
   or Chatnayan work is in this plan.
6. **Added 8 Dec (owner: *"Yes, add it"*): Apple's own rating prompt goes into 1.1** (§ 3A). The app has never asked
   anyone for a rating, and the App Store shows 0 ratings.

## 1 · Re-measured (what is true today)

| Item | State on 8 Dec | Source |
|---|---|---|
| 1.0 | LIVE since 1 Dec (id6780765007) | handoff `HANDOFF-CONTINUE-2026-12-06.md` § 8.3 |
| 1.0.1 | **Build 11**, approved 8 Dec; the owner presses Release (Manual) | `project.pbxproj` on main: `CURRENT_PROJECT_VERSION = 11`, `MARKETING_VERSION = 1.0.1` (commit `4b8f2fcb8b`) |
| ⚠ Numbering | The handoff says "build 11 (1.1)", but **build 11 is already 1.0.1**. The next version is **1.1 (build 12)** | same |
| iOS user-agent on main | `SetnayanApp SetnayanSignIn/1 SetnayanIAP/3 SetnayanPush/1` (`apps/mobile/capacitor.config.ts`) | code |
| Native plugins on main | `SetnayanAuthPlugin`, `SetnayanStorePlugin` (StoreKit 2: getProducts · purchase with quantity · finish · pendingTransactions · restore, plus a `Transaction.updates` listener), `SideSafeAreaHost`, `SceneDelegate` | `apps/mobile/ios/App/App/` |
| `.claude/worktrees/apple-build-9` | Detached at `9c3d7f605f` (25 Nov, build 9). Its only change is in `project.pbxproj`: Xcode re-sorted 5 file entries, and the minimum iOS version changed from `15.0` to `$(RECOMMENDED_IPHONEOS_DEPLOYMENT_TARGET)`. **Nothing in it is unique or needed.** Build 9 is long superseded. See Q12 | `git diff` in that worktree (inspected, not touched) |
| Web | Everything on main through `bd9af9d` is LIVE. My Home (#8648–#8666) and the simpler event dashboard (#8641, #8669) are live. **#8833** (the dashboard's 48 pages on top of the five tabs) is held for the owner's walk (consolidation plan #8867, Q1) | `/api/health`, `gh pr` |
| #8289 Supnayan | Draft, `do-not-auto-merge`, last touched 24 Nov. **2,806 commits behind main**, merges without a text conflict. #8263 (business doors) MERGED 24 Nov, and `supplier.setnayan.com` answers 200. Icon: three options drawn (specs `prototypes/supnayan_icon_2026-11-24/`: a shop · b bell · c kit), **none picked**. Preflight was never finished | `gh pr view 8289`, specs |

## 2 · Papic background sending: the plan review

The plan file asked for a review: `PAPIC-BACKGROUND-SEND-NEXT-APP-VERSION-2026-12-07.md`, "Order and gates" step 1. I
read `lib/papic-upload/{lanes,transport,replayer,schedule,tiers,sweep-plan}.ts`, `lib/papic-upload-intents.server.ts`,
`lib/papic-upload-sweep.ts`, `app/papic/_components/papic-sender.tsx`, `app/api/papic/guest-capture/route.ts`,
`app/api/papic/seat-capture/route.ts`, and the `papic_upload_intents` tests.

### 2.1 · Does the guest lane need a presigned PUT? **No. It already has one.**

The plan file's premise is out of date. Since the 23 Oct "bytes go straight to storage" work, **all three lanes**
(guest `/api/papic/guest-capture`, supplier `/api/vendor/papic-capture`, seat `/api/papic/seat-capture`) take the same
three small JSON ops:

1. `sign`: one presigned R2 PUT per tier, bound to the shot, the tier, the Content-Type and the Content-Length, for
   `CAPTURE_PUT_TTL_SECONDS`. It is written down in `papic_upload_intents`.
2. The phone PUTs the bytes (`lib/papic-upload/transport.ts`, the ONE place bytes leave the phone).
3. `record`, then `attach` for later tiers.

`no-capture-route-takes-file-bytes.test.ts` holds this rule. So Level 2 covers guests, seat holders **and**
suppliers from day one.

**The socket already exists.** `transport.ts` says: *"Strategy C — the native iPhone build's background URLSession
uploader … plugs in HERE"* (`setPapicTransport`). One caveat: that socket is per PUT, and a background send must also
finish the record step without the page. So the hand-off is **one job per shot phase** (its PUTs plus the
"landed" call below), not one PUT at a time. That is a small change in `replayer.ts` `runPut` / `runSettle`.

### 2.2 · Record step: (a) or (b)? **(b): the server records when the file lands.**

The reason is the plan file's own: a send that works in the background means little if the wall only sees the shot
when the app is opened again. What (b) must handle:

- **Today's `record` needs the phone's request:**
  - the guest's `setnayan_guest_session` cookie (guest lane) or a Supabase sign-in (seat and supplier lanes);
  - fields only the phone has: `face_vectors`, `share_publicly`, `subject_center`, `copies_marked`, `chapter_id`,
    `geo`, `device_model`, `consent`, `owner_tag`, `captured_at_ms`, `duration_ms`, `source`
    (`lanes.ts` `recordBody`);
  - and before promotion, record also screens the bytes (`screenCapture`, the UGC rule).
- **iOS's background uploader does not share the web view's cookies.** And replaying a Supabase cookie from native code
  risks refresh-token rotation signing the person out of the app. So "native code calls today's `record` with copied
  cookies" is **rejected**.
- **R2 event notifications are rejected.** They need a Cloudflare Queue and Worker, and Cloudflare is storage-only
  here (`CLAUDE.md` § 7).

**The server change (b) needs:**

1. **Migration (owner GO; `do-not-auto-merge`):** a new service-role-only table `papic_pending_records`:
   - columns: `client_capture_id`, `lane`, `event_id`, `owner_id`, `phase`, `payload jsonb` (the record fields above),
     `land_token_hash`, `staged_at`, `recorded_at`;
   - RLS on with no policy and no grant, like `papic_upload_intents`;
   - in the same PR, a `UGAT_TYPES` node or a reasoned `ugat-concept.baseline.txt` line, plus both ends (the writer
     and the reader below).

   No-migration fallback, if the owner says no: keep the payload as a small JSON object in R2 beside the staging key.
   It works, but the sweep would have to list R2 prefixes instead of reading a table, so it is clumsier.
2. **A new lane op `stage`.** The phone calls it in the foreground, where the cookie is present. It runs the **same**
   identity, pass, window and moderation checks as `record`, stores the payload, signs that phase's PUTs, and returns
   them with a one-time landing token.
3. **`POST /api/papic/landed`** with `{ client_capture_id, phase, token }` and no cookie:
   - it checks the token hash and loads the staged row;
   - it then calls **the same record function** the lane uses. Today's record code is refactored into one shared
     server function per lane, so there is never a second recorder.
   - Identity comes from the staged row. The pass and event checks run again against the database, and screening runs
     before promotion, as today.
   - It is idempotent by `client_capture_id` (the existing `duplicate` / `already` answers).
4. **A catch-all.** `runPapicUploadSweep` (already run by capture-route and admin traffic) gets a job 0: staged
   records whose staging objects exist (HEAD) are recorded. So a shot lands on the wall even if iOS never woke the
   app.
5. **(a) stays as the last fallback.** On the next open, the replayer sees "uploaded, not recorded" and calls `record`
   as today, which is idempotent. Nothing is lost if both 3 and 4 miss.
6. **Signed-URL life for app background sends:** `CAPTURE_PUT_TTL_SECONDS` is 5 minutes. iOS may start a queued
   background upload later than that, and R2 would refuse it. The `stage` op signs app-lane PUTs for longer, as a
   constant. `SETTLED_FORGET_AFTER_MS` in the sweep follows it. This is code only, not a migration.

### 2.3 · The native half (iOS): plugin `SetnayanBackgroundSend`

- **Level 1:** `beginBackgroundTask` when the app goes to the background, so the page's current sends can finish (up to
  about 30 s). ⚠ **Not proven:** whether WebKit keeps the page's JavaScript running during that time. It needs a
  device test first. If it does not, Level 1 shrinks to "Level 2 starts at once".
- **Level 2:** a background `URLSession` (`URLSessionConfiguration.background`). For each phase job, the bytes cross
  the bridge **in chunks** into the app's own files (a 12.5 MB clip must not be one base64 string). Then the uploads
  run from those files, and on success a small `landed` POST runs as a background task too.
  - `AppDelegate` gets `handleEventsForBackgroundURLSession`.
  - Results are reported to the page on the next open.
  - The `full` phase keeps today's rule (`fullAllowed`, Wi-Fi only) through `allowsCellularAccess = false`.
- A new user-agent token, `SetnayanBackgroundSend/1`, so the web hands off only to a build that has the plugin. The web
  half ships first and does nothing without it.
- **Limits, said plainly in the build:**
  - A shot that is not prepared yet (the face pass runs in the page) waits for the app to open.
  - iOS decides when background uploads run.
  - A person who swipes the app away cancels iOS's background uploads. Those shots send on the next open.
- **Android:** the same interface through WorkManager, **later** (Q6). The Play app is not live yet.
- **Test (owner's phone, TestFlight):** take 5 shots, switch apps at once, lock the phone for 2 minutes, then check the
  wall from another device.

## 3 · Supplier plans: Apple subscriptions and `SetnayanIAP/4`

### What exists (built and merged; LIVE on the web, gated off in the app)
- `lib/iap/supplier-plans.ts`: three auto-renewing products in the group "Supplier plans":
  - `com.setnayan.app.supplier_plus_monthly` (code tier `solo`, level 3);
  - `…supplier_pro_monthly` (`pro`, level 2);
  - `…supplier_ultra_monthly` (`enterprise`, level 1).

  No price lives in code: the app shows StoreKit's `displayPrice`.
- `lib/iap/supplier-subscription.server.ts`, `supplier-plan-confirm.server.ts`, and the App Store Server Notifications
  route `app/api/iap/app-store-notifications`. These handle subscribe, renew, upgrade now, downgrade at renewal,
  refund or revoke (drops at once), and Family Sharing refused.
- The in-app plan door: `app/vendor-dashboard/subscription/_components/apple-plan-door.tsx`. It shows the renewal line,
  "Cancel any time in Settings › Apple ID › Subscriptions", and Terms of Use + Privacy links (guideline 3.1.2). There
  is a dev lab at `/dev/apple-plan-door-lab`.
- **The gate:** `hasStoreSubscriptions` (`lib/iap/iap-gate.ts`) wants `SetnayanIAP/4`+. Both the door
  (`shop-settings-body.tsx`) and the server (`iap-actions.ts`) refuse on `/3`. Held by
  `supplier-plans-wait-for-their-version.test.ts`.
- The StoreKit plugin needs **no new method**. `Product.purchase` with `appAccountToken` already covers
  auto-renewables, and renewals arrive through the existing `Transaction.updates` listener.
- **Catalogue, read on 8 Dec (prod, SELECT only):** `vendor_billing_catalog` rows `solo_vendor_monthly`,
  `pro_vendor_monthly` and `enterprise_vendor_monthly` are active (updated 23 Nov). The yearly rows are retired. The
  values go to the controller in the hand-over message, not in this file (house rule: no price in a doc).

### What is missing (all small)
- **Native:** `apps/mobile/capacitor.config.ts` iOS user-agent `SetnayanIAP/3` → `SetnayanIAP/4`. Change test 2 of
  `supplier-plans-wait-for-their-version.test.ts` and `the-app-opens-what-apple-sells.test.ts` in the same PR, as that
  test says. Version **1.1, build 12**.
- **Proof never done:** the spec's "done means" (TestFlight sandbox: buy, upgrade, downgrade, cancel; the limits
  follow; the Admin row is right) was **never run**, because it needs a build carrying `/4`. It is run on TestFlight
  with a **sandbox tester and a test shop, never the owner's account**.
- **⚠ App Store Connect names are stale.** The 22 Nov listing notes say Plus 128 GB / Pro 500 GB / Ultra 1 TB, and the
  Plus description says "All tools". The sizes were fixed on **23 Nov** (DECISION_LOG "SUPPLIER SIZES FIXED (FINAL)";
  `lib/vendor-tier-caps.ts` `storageBytes`): **Plus 50 GB · Pro 256 GB · Ultra 1 TB**. Special tools are Pro and Ultra
  only (`lib/specialized-tools-access.ts`), so "All tools" on Plus is untrue. A reviewer, or a supplier, would read a
  promise the app doesn't keep (Q3).

### Owner-only steps (App Store Connect and money; never a session)
1. Rename and re-describe the 3 subscriptions to the 23 Nov sizes (Q3).
2. Confirm each subscription's Philippines price point equals its catalogue row, the 28 Oct "one price everywhere"
   rule (Q4).
3. Create a **Sandbox tester** (App Store Connect › Users and Access › Sandbox). Sessions test only with it and a
   test shop.
4. On version 1.1: add the subscription group (the first subscription must go with a new app version). Add one review
   screenshot per subscription (Apple's own purchase sheet, on a test shop), and review notes with the path to the
   door (Shop ⚙ › Plan and billing) and a sandbox-ready test account.
5. Confirm the Terms of Use (EULA) link is in the description or the EULA field. Apple requires it for subscriptions.
6. Small Business Program: enrolment was submitted 22 Nov (Q5, information only).
7. Approve the Archive upload, then Submit with Release = Manual, as for 1.0.1.

## 3A · Apple's in-app rating prompt (added 8 Dec; owner: *"Yes, add it"*)

**Why:** the controller checked Apple's public lookup (`itunes.apple.com/lookup?id=6780765007`, PH and US) and the
customer-reviews feed. Both show **0 ratings and 0 reviews**, although people were asked to review 1.0. 1.0.1 has been
live since 7 Dec 20:12 UTC. On `origin/main` there is no `requestReview`, no `SKStoreReviewController` and no rate-app
code under `apps/`, so the app has never asked anyone.

**How (it copies how the shell does every other native call):**
- **Native:** add one method, `requestReview`, to **`apps/mobile/ios/App/App/SetnayanStorePlugin.swift`**. That file is
  the right home:
  - it already imports StoreKit;
  - it is already an in-app `CAPBridgedPlugin` (`jsName = "SetnayanStore"`) registered in
    `SetnayanBridgeViewController.capacitorDidLoad`;
  - so there is no new file, no `project.pbxproj` entry and no npm plugin.

  The method:
  - asks for the review on the active `UIWindowScene`: `AppStore.requestReview(in:)` on iOS 16+, and
    `SKStoreReviewController.requestReview(in:)` on iOS 15 (the minimum stays 15.0);
  - resolves `{ asked: true }` or `{ asked: false, reason }`. It **never** says whether a prompt appeared or what was
    rated, because Apple doesn't tell us.
- **Never twice in one session:** an in-memory flag in the plugin. A second call in the same app session resolves
  `{ asked: false, reason: 'already_this_session' }` and never reaches StoreKit. Apple's own cap (at most 3 prompts per
  365 days; the person can turn prompts off) is the outer limit.
- **Web:** one small reader, `apps/web/lib/native-review.ts`. It copies `lib/iap/native-store.ts`'s
  `capacitor()` / `nativePromise` check: iOS store shell only. It also needs a new user-agent token,
  **`SetnayanReview/1`**, added to the iOS `appendUserAgent` in `apps/mobile/capacitor.config.ts`, so 1.0 and 1.0.1
  builds are never called. It is fire-and-forget: it never blocks anything the person is doing and never shows anything. A failure
  is swallowed silently, because there is nothing to tell the person.
- **Nowhere else:** the website, the PWA, the Mac and Windows desktop app, and Android get nothing (Android has no
  token and no plugin method).
- **App Review 5.6.1:** no custom "Rate us" screen, no "Do you like Setnayan?" pre-prompt, and nothing that gates,
  rewards or nudges a rating. Only Apple's own sheet, at a moment of success. Never on launch, never after an error,
  never after a refusal, a cancel or a failed save.

**The trigger (owner, 8 Dec: *"we want them to rate for every successful event. if they have not rated the app yet."*):**

- **Once per successful event.** The first time the person opens the iPhone app after their event counts as
  successful, we ask once.
- **"Successful" uses the ONE existing reader, no new column (RULE 0):** `isFinishedEvent` in `lib/event-board.ts`,
  the same reader that puts an event on My Home's Finished shelf. Its date test is
  `(events.event_end_date ?? events.event_date) < manilaTodayISO()`: the locked date, never a candidate day, and a
  Manila calendar day, not UTC.
  - **Plus `events.archived` is not true.** `isFinishedEvent` also counts an archived event as finished, but an archived
    event may be one the host gave up on, which is no moment to ask. So the prompt needs the date half true AND
    `archived` false.
  - There is **no** event status column for "finished": prod `events` has none. `date_status` and
    `photo_delivery_status` are not that, so nothing else is read.
- **Already asked for this event:** a key on the device, `localStorage['setnayan.rate-asked.<events.public_id>']`,
  written the moment the call is made. The same event never asks twice.
  - It is written even when Apple shows nothing, because we can't tell. One open asks for at most one event (the most
    recently finished one). A second finished event asks on a later open.
  - Events that finished before 1.1 count too, by the owner's words. Each asks once.
- **Who:** the event's **host**: the couple and co-hosts, `event_members.member_type = 'couple'` (`EventWithRole` in
  `lib/events.ts`). Never a guest, and never on the guest Event Hub.
- **Suppliers too (owner, 8 Dec: *"Suppliers too"*):** a supplier is asked after a **completed booking**, at most once
  per booking.
  - **"Completed" uses the ONE existing predicate, no new column (RULE 0):** `rowReadsCompleted` in
    `lib/vendor-thread-stage.ts`, which the supplier's Bookings list and the thread pill already use. It reads
    `event_vendors.completion_status` in (`confirmed`, `auto_confirmed`), or `event_vendors.customer_confirmed_received_at`
    set, or `event_vendors.status` in (`delivered`, `complete`). The couple-side auto-flip writes `delivered` 24 h after
    the event.
  - **Plus `event_vendors.completion_disputed_at` is null.** A disputed booking is no moment to ask (the same kind of
    extra clause as `archived` above).
  - **Device key:** `localStorage['setnayan.rate-asked.booking.<event_vendors.public_id>']`. That column exists in
    prod (checked 8 Dec).
  - **Who:** the signed-in supplier whose shop holds the booking, in the Setnayan iPhone app.
  - **Where:** the supplier's Bookings surface (`app/vendor-dashboard/bookings/surface.tsx`), which already reads these
    rows and asks `rowReadsCompleted` of each, so there is no new read. If the builder finds the supplier home reads
    the same rows, mount it there instead, still with no new read.
  - **One ask per app session** across both roles: a person who is a host and a supplier is still asked at most once
    per open.
- **"If they have not rated yet": the app CANNOT know this, so nobody builds a "has rated" flag.** StoreKit never tells
  the app whether a person rated, and Apple alone decides whether the sheet appears: at most 3 times in 365 days, and
  normally not again for a person who already rated this app. So we **ask** once per successful event, and **Apple
  suppresses** it for people who already rated. Any "has rated" field in our code or database would be a guess shown as
  a fact (`CLAUDE.md` § 5.4, honest states).
- **Where it runs (host):** in the app's signed-in My Home, `app/(hub)/dashboard/page.tsx`, which already reads the
  person's events (`fetchUserEventsOrReconnect`, `lib/events.ts`). A small client piece checks the events it already has. It adds **no new read** and calls
  `lib/native-review.ts` only when the token, the host role, the finished-and-not-archived test and the missing device
  key all hold. It never runs on launch before the page is shown, and never on an error page or a failed read: a
  failed events read asks nothing.

**Build:** one native + web PR, in **1.1**, with A2. It touches the same `capacitor.config.ts` line (`SetnayanIAP/4`
+ `SetnayanReview/1` together) and the same tests file family. Guard tests:
- the token is iOS-only (the Android global user-agent never claims it);
- the only call sites are the My Home check and the supplier Bookings check;
- the supplier check imports `rowReadsCompleted` and never re-computes "completed";
- the "successful" test imports `isFinishedEvent` and never re-computes the date;
- no "has rated" field exists anywhere.

**Proof:**
- On a development build, Apple shows the sheet every time (it never submits).
- On TestFlight, Apple **never** shows it, so TestFlight proves only that nothing breaks and the per-event key holds:
  one ask per finished event, none for an archived or future event, none for a guest.
- The real prompt is seen only on the App Store build.

## 4 · Store videos and screenshots

- **Ready:** specs branch `store-assets/rerender-2026-12-05` @ `2282dde3`, folder
  `0052_native_apps_delivery/store_assets_2026-12-05/out/`:
  - `preview-iphone-886x1920.mp4`, Papic frames 432–557;
  - `preview-ipad-1200x1600.mp4`, Papic frames 525–629, cover frame 00:06.5.

  Only the Papic scene changed (new Challenges camera, from main `9d07aa6`). `CHECK.md` passes the rules. **Not
  uploaded.** App previews change only with a new version, so they go with 1.1 (Q8). The owner drags them in: both
  are over the 10 MB browser-upload limit.
- **Waits:** the full screenshot retake. My Home and the simpler event dashboard are live, but #8833 (the dashboard
  change) is held for the owner's walk, and the consolidation plan's look fixes would change screens again.
  **Retake once, after those are live.** They ride 1.1 if both are live before Submit; 1.1 is **not** held for
  them (Q7). Cover: `setnayan.com/cale-ice`.

## 5 · #8289 Supnayan: stays parked

**Owner, 8 Dec:** *"let us not do supnayan and chatnayan for now."* #8289 stays a parked draft (`do-not-auto-merge`).
Nothing in this plan builds, merges, prices or submits Supnayan or Chatnayan.

The re-measure in § 1 (2,806 commits behind; icon not picked; preflight unfinished; Apple 3.1.3(b) would likely need
its own subscriptions) is kept only as a record for whenever the owner reopens it.

## 6 · Scope, order, and what ships where

| # | Piece | Web-only (ships any time) or native (needs the app version) | Version | Gate |
|---|---|---|---|---|
| A1 | App Store Connect renames, prices check, sandbox tester (§ 3) | Owner, App Store Connect | before 1.1 | Q3, Q4 |
| A2 | `SetnayanIAP/4` + version 1.1 (12) + the two tests | **Native** (one PR, `apps/mobile` + 2 tests) | **1.1** | Q2 |
| A3 | TestFlight proof: buy · upgrade · downgrade · cancel with a test shop | test | 1.1 | A1, A2 |
| A5 | Apple's rating prompt (§ 3A): `requestReview` in `SetnayanStorePlugin.swift`, `lib/native-review.ts`, token `SetnayanReview/1`, once per successful event (§ 3A) | **Native** + its web reader (inert without the token) | **1.1** | owner decided 8 Dec |
| A4 | Upload the re-filmed previews; What's New; an In-App Event "Major update" for supplier plans | Owner, App Store Connect | 1.1 | Q8 |
| B1 | Papic (b) server half: `papic_pending_records` migration, `stage` op, `/api/papic/landed`, sweep job 0, shared record function, longer app-lane TTL | **Web-only**, live once merged: the user-agent token only decides who *uses* it, it is not a lock (see § 9.1b) | any time | Q1 (migration GO) |
| B2 | Papic web half: the replayer hands one job per shot phase to the plugin when present | **Web-only** (inert without the plugin) | any time | B1 |
| B3 | `SetnayanBackgroundSend` iOS plugin (Level 1 + 2) + user-agent token | **Native** | **1.1** | B1, B2, and the A2 + A5 PR merged (same native files) |
| B4 | Real-iPhone test (5 shots, switch apps, lock 2 min, wall) | test (TestFlight) | **1.1** | B3 |
| B5 | Android WorkManager twin | Native (Android) | after the Play app is live | Q6 |
| C1 | Store screenshot retake | Owner + a session | 1.1 **if** its gate opens before Submit; never holds 1.1 | #8833 + look fixes LIVE (Q7) |

**Order (one version):** A1 (owner, now) · PR 1 = A2 + A5 and PR 2 = B1 build **in parallel** (no shared files; PR 2's
migration waits for the owner's GO and Ship) → PR 3 = B2 + B3 after **both** merge (it touches PR 1's native files) →
one Archive of build 12 → A3 + B4 on one TestFlight walk → A4 → submit **1.1**. C1 joins only if its gate opened. B5
after the Play app is live.

**One app version at a time:** each submit needs the owner's Archive approval and Submit, and no session builds an
Xcode archive while the Mac is busy with the Blender render (until about 06:25).

## 7 · The owner's decisions (decided 8 Dec; specs DECISION_LOG `81c8fee1`)

| Q | Question | Owner's answer |
|---|---|---|
| **Q1** | Papic (b): the server records a shot when it lands, with the new table `papic_pending_records` | ✅ **Yes.** **Migration GO given in advance, 8 Dec:** *"give the migration GO for PR 2"*. It covers only a migration that matches § 9.1b; the controller pins it to the blob after Ship's SHIP |
| **Q2** | Split: 1.1 = supplier plans + the new previews (+ the rating prompt); 1.2 = Papic background sending | ↩ **Reversed, 8 Dec:** *"build them all first? let's place them all for 1.1?"* One version: everything in 1.1 |
| **Q3** | Rename the 3 subscriptions to Plus 50 GB · Pro 256 GB · Ultra 1 TB; drop "All tools" from Plus | ✅ **Yes** (owner does it in App Store Connect, § 9) |
| **Q4** | The App Store Connect PH prices equal the catalogue rows; if not, match the catalogue | ✅ **Yes, match the catalogue** (owner checks, § 9) |
| **Q5** | Small Business Program email arrived? | ✅ **"Yes, it arrived"**: Apple keeps 15% |
| **Q6** | Papic background sending on Android later | ✅ **Yes (later)** |
| **Q7** | Don't hold 1.1 for screenshots; retake after #8833 + look fixes | ✅ **Yes** (they ride 1.1 only if live before Submit) |
| **Q8** | Upload the re-filmed iPhone + iPad previews with 1.1 | ✅ **Yes** (owner drags them in, § 9) |
| **Q9** | Un-park #8289 (Supnayan) | ❌ **No.** Owner, 8 Dec: *"let us not do supnayan and chatnayan for now."* #8289 stays parked |
| **Q10** | Supnayan icon | — **Moot** (no Supnayan for now) |
| **Q11** | Supnayan sells the supplier plans itself | ❌ **No.** No Supnayan subscriptions |
| **Q12** | Discard the `apple-build-9` worktree; minimum iOS stays 15.0 | ✅ **Yes** (cleanup is the controller's call; no builder touches it) |
| Rating | Ask once per successful event (hosts) **and** once per completed booking (suppliers) | ✅ **Owner, 8 Dec:** *"we want them to rate for every successful event…"* · *"Suppliers too"* (§ 3A) |

## 8 · Not verified (said plainly)

Verified after the first draft: `NEXT_PUBLIC_APPLE_IAP_ENABLED` is `true` in Vercel Production (the owner read it on
8 Dec; set 25 Nov). The plan door needs it on, and nothing in this plan changes it.

Still not verified:

- **App Store Connect itself:** no session read it. The products, names, prices, group status, sandbox testers and
  agreements come from the 22 Nov notes, not from App Store Connect.
- **Whether 1.0.1 has been Released** after approval.
- **The supplier-plan purchase path end to end with Apple:** never run, since no build has carried `/4`. Code and unit
  tests only.
- **Level 1:** whether WebKit keeps the page's JavaScript running during `beginBackgroundTask`. Unknown until a device
  spike.
- **R2 presigned PUT through a background `URLSession`** (signed Content-Type and Content-Length): expected to work, not
  run.
- **How late iOS starts a queued background upload in practice** (it sizes the longer app-lane TTL). Not measured.
- **Android:** nothing in this plan was checked on Android.
- **Rating prompt (§ 3A):**
  - The 0-ratings count is the controller's read of Apple's public lookup, not mine.
  - My Home is `app/(hub)/dashboard/page.tsx` (it calls `fetchUserEventsOrReconnect`). Whether it already holds
    `event_end_date` and `archived` for each event, or the builder must widen its select (still one read), is not
    checked.
  - Whether the supplier's landing page reads booking completion (a better mount point than Bookings) is not checked.
  - `app/vendor-dashboard/bookings/surface.tsx` does **not** name `public_id` or `completion_disputed_at` today (grep,
    8 Dec). The builder widens the select it already makes (still one read) or reads them in the batched read that
    feeds it. Where exactly is not checked.
  - That `event_members.member_type = 'couple'` covers co-hosts as well as the couple: read from the `EventWithRole`
    type, not from data.
  - That Apple's sheet shows over the Capacitor web view's scene is expected, not run.
  - Apple decides whether the sheet appears at all, and tells us nothing.
- I did not run the test suite. This PR changes no code.

## 9 · BUILD BRIEF: 1.1 (build 12), everything in one version

> Scope (owner, 8 Dec: *"let's place them all for 1.1"*): the supplier plans in the app (`SetnayanIAP/4`) + Apple's
> rating prompt + **Papic background sending** + the new store previews. **Not** Supnayan or Chatnayan, **not** the
> Android twin (Q6), screenshots only if their gate opens. **Three PRs**, all Opus 5.5:
>
> | PR | What | Where | Starts |
> |---|---|---|---|
> | **PR 1** | Supplier plans + rating prompt (§ 9.1) | one **local** session (needs this Mac's Xcode) | now; Xcode part after the Blender render (about 06:25) |
> | **PR 2** | Papic (b) server half (§ 9.1b) | cloud or local, **web only** | now, in parallel with PR 1 (no shared files); its migration has the owner's advance GO (§ 9.1b), pinned to the blob by the controller after Ship's SHIP |
> | **PR 3** | Papic web hand-off + `SetnayanBackgroundSend` plugin (§ 9.1c) | one **local** session (Xcode) | after PR 1 **and** PR 2 merge: it edits PR 1's `capacitor.config.ts`, `project.pbxproj` and the user-agent tests |
>
> Read § 2, § 3 and § 3A first; they are the spec. **No Archive until all three are merged and live.**

### 9.1 · PR 1: `feat(app 1.1): supplier plans in the app + Apple's rating prompt` (native + web)

There is **no drawing** to match: the app adds no screen of ours. The plan door is shipped (`apple-plan-door.tsx`), and
the rating sheet is Apple's own.

| # | File | Change |
|---|---|---|
| 1 | `apps/mobile/capacitor.config.ts` | iOS `appendUserAgent` → `SetnayanApp SetnayanSignIn/1 SetnayanIAP/4 SetnayanPush/1 SetnayanReview/1`. Update the comment block (`/4` = 1.1 carries the "Supplier plans" group; `SetnayanReview/1` = `requestReview`). Android's global `appendUserAgent` is **unchanged** |
| 2 | `apps/mobile/ios/App/App.xcodeproj/project.pbxproj` | Both App configurations: `CURRENT_PROJECT_VERSION = 12`, `MARKETING_VERSION = 1.1`. `IPHONEOS_DEPLOYMENT_TARGET` stays `15.0` (Q12) |
| 3 | `apps/mobile/ios/App/App/SetnayanStorePlugin.swift` | Add `CAPPluginMethod(name: "requestReview", …)`: the active foreground `UIWindowScene`, then `AppStore.requestReview(in:)` on iOS 16+ or `SKStoreReviewController.requestReview(in:)` on 15. An in-memory once-per-session flag. Resolve `{ asked }` / `{ asked: false, reason }`. Never reject on a missing scene: resolve `asked: false` |
| 4 | `apps/web/lib/native-review.ts` (**new**) | `hasNativeReview(ua)` (`SetnayanReview/1`+), the `capacitor()` / `nativePromise` check copied from `lib/iap/native-store.ts` (iOS only), and `askForRatingOnce(key)`: checks and writes `localStorage[key]`, then fire-and-forget `requestReview`. All errors are swallowed |
| 5 | `apps/web/app/(hub)/dashboard/_components/rate-after-event.tsx` (**new**, client) + mount in `app/(hub)/dashboard/page.tsx` | Gets the events My Home **already read** as props. Picks the most recently finished event where `member_type === 'couple'`, the date half of `isFinishedEvent` is true and `archived` is false, and no device key exists. Key: `setnayan.rate-asked.<public_id>`. Renders nothing. A failed events read → not mounted |
| 6 | `apps/web/app/vendor-dashboard/bookings/_components/rate-after-booking.tsx` (**new**, client) + mount in `bookings/surface.tsx` | The same, for the rows the surface already read: `rowReadsCompleted(row)` and `completion_disputed_at == null`. Key: `setnayan.rate-asked.booking.<event_vendors.public_id>`. Renders nothing |
| 7 | `apps/web/lib/iap/supplier-plans-wait-for-their-version.test.ts` | Test 2: the build on main now announces `/4`, so assert `hasStoreSubscriptions(ua) === true`. Rename the test to say 1.1 sells the plans; 1.0/1.0.1 tokens `/1`–`/3` still never do |
| 8 | `apps/web/lib/the-app-opens-what-apple-sells.test.ts` | The `appendUserAgent` regex → `SetnayanIAP\/4`. Keep the build-5 `/1` refusals |
| 9 | `apps/web/lib/the-android-app-matches-the-iphone.test.ts` | Also assert that the Android global user-agent never claims `SetnayanReview` |
| 10 | `apps/web/lib/native-review.test.ts` (**new**) | Guards: iOS-only token; the only two call sites (#5, #6); #5 imports `isFinishedEvent` / `manilaTodayISO` and #6 imports `rowReadsCompleted` (no re-computed date or "completed"); no `hasRated` / `has_rated` / `rated_at` anywhere under `apps/`; no "Rate us" copy. Sabotage each guard once (break → red → restore), and list the runs in the PR body |
| 11 | `changelog.d/app-1-1-plans-and-rating.md` | `SPEC IMPACT:` a DECISION_LOG row exists (`81c8fee1`); none new |

**Not touched:** `lib/iap/supplier-plans.ts`, `iap-gate.ts`, `iap-actions.ts`, `apple-plan-door.tsx` and the
notifications route. They are already built for `/4`, so changing them is out of scope; if one is wrong, raise it,
don't fix it in this PR. No migration, no server action, no baseline (`screens.generated.json` is Ship's).

**Preflight:** full `pnpm preflight` from `apps/web`, plus an Xcode Simulator build of scheme `App` (Debug), which
shows the rating sheet every time in a development build. Hand over to Ship with `#N @ sha · what · overlapping files`.
The web half is **inert on live** until build 12 is in people's hands (every check keys on the new tokens), so it may
merge before Apple approves.

### 9.1b · PR 2: `feat(papic): record a shot when it lands` (web only; § 2.2 is the spec)

- **Migration** (`pnpm migration:new`): table `papic_pending_records` (RLS on at create, house patterns only), one row
  per staged upload with its one-time token, lane, key and the record payload. Label `do-not-auto-merge`; a
  `UGAT_TYPES` node in the same PR.
- **Owner's GO, given in advance (8 Dec):** *"give the migration GO for PR 2"*. The controller pins it to this PR's
  migration blob once Ship says SHIP; the pipeline applies it, never a hand. **It covers only:** one new table
  `papic_pending_records`, RLS on at `CREATE TABLE` with the house patterns and helpers, its indexes and grants, and
  nothing that alters, drops or backfills any existing table, function or policy. Anything beyond that goes back to
  the owner for a fresh GO.
- A `stage` op on each lane's sign step; a cookie-less `POST /api/papic/landed` that takes the one-time token, checks
  the object exists in R2, and calls **one shared record function per lane** (the same one today's `record` uses, so
  `screenCapture` still runs before promotion).
- `runPapicUploadSweep` job 0: records staged rows whose file landed, expires the rest.
- A longer PUT TTL for the app lane only (`CAPTURE_PUT_TTL_SECONDS` unchanged for the web).
- **Not inert (corrected 8 Dec after the controller's review of #8888):** `SetnayanBackgroundSend/1` is only a
  user-agent string, which any client can send, so `stage` and `/landed` are reachable on live the day they merge.
  The server must hold on its own: one charge per shot on every lane however `record` and `/landed` race, a revoked
  guest pass never records, a phase already recorded never blocks the next one, and the sweep never starves behind
  rows that never land. Guard tests: a stage without a token never records; a token works once; the web lane is
  unchanged; plus one test per rule above.

### 9.1c · PR 3: `feat(app 1.1): Papic sends in the background` (native + web; § 2.3 is the spec)

- **Web (B2):** the replayer hands one job per shot phase to the plugin through `setPapicTransport` when
  `SetnayanBackgroundSend/1` is present, with chunked bytes over the bridge (never one base64 string per clip). Without
  the token, today's path is unchanged.
- **Native (B3):** `SetnayanBackgroundSendPlugin.swift` (new, registered in `SetnayanBridgeViewController.capacitorDidLoad`
  and added to `project.pbxproj`): Level 1 `beginBackgroundTask`, Level 2 background `URLSession`, `landed` POST,
  results reported on the next open, `allowsCellularAccess = false` for the `full` phase. `AppDelegate` gets
  `handleEventsForBackgroundURLSession`.
- `capacitor.config.ts`: iOS `appendUserAgent` gains `SetnayanBackgroundSend/1`; Android's is **unchanged**. The two
  user-agent tests from PR 1 are extended to match.
- **Before building Level 1**, a Simulator check of whether WebKit keeps the page's JavaScript running while
  backgrounded. If it does not, Level 1 shrinks to "Level 2 starts at once" (said in the PR body).

### 9.2 · Order

1. **Owner, App Store Connect, now (no build needed):**
   - **Q3:** rename and re-describe the three "Supplier plans" subscriptions to Plus 50 GB · Pro 256 GB · Ultra 1 TB,
     with "All tools" off Plus. A session drafts the exact Display Name (≤ 30) and Description (≤ 45) on request.
   - **Q4:** open each subscription's price and check the Philippines point equals its `vendor_billing_catalog` row
     (`solo_vendor_monthly`, `pro_vendor_monthly`, `enterprise_vendor_monthly`). The controller holds the values read
     on 8 Dec. If one differs, the owner sets the App Store price to match the catalogue.
   - **Sandbox tester:** Users and Access › Sandbox › ＋, a fresh email that is never the owner's Apple ID.
2. **Owner: done 8 Dec** (advance GO for PR 2's migration, § 9.1b). The controller pins it to the blob after Ship's SHIP.
3. **Builders:** PR 1 and PR 2 in parallel, then PR 3. Ship merges and deploys each; all three live before step 4.
4. **Archive build 12** on this Mac (a session prepares it; the owner approves the upload) → TestFlight.
5. **🔴 Real iPhone, TestFlight** (the owner holds the phone and does every sign-in; sessions never type passwords):
   - Settings › App Store › Sandbox Account = the sandbox tester. Sign in to Setnayan as a **test shop**, never the
     owner's own shop or account.
   - Shop ⚙ › Plan and billing: buy Plus → upgrade to Pro (lands now) → downgrade to Plus (lands at renewal) → cancel in
     Settings › Apple ID › Subscriptions. After each step, the plan limits follow within a minute and Admin's row
     shows channel App Store. This is the spec's never-run "done means".
   - Screenshot Apple's purchase sheet once per subscription: these are the **review screenshots** for step 5.
   - Rating: TestFlight **never** shows Apple's sheet, so check only that nothing breaks. A finished test event and a
     completed test booking each write their device key once, and a second open asks nothing.
   - The Simulator (not TestFlight) is where the sheet itself is seen, in a Debug build.
   - **Papic:** on a test event, take 5 shots, switch apps at once, lock the phone for 2 minutes, then check the wall
     from another device. Then swipe the app away mid-send and confirm those shots send on the next open.
6. **Owner, App Store Connect, version 1.1:**
   - Add the "Supplier plans" group to the version (the first subscription must ride a new version). Attach one
     review screenshot per subscription (from step 5).
   - **Q8:** drag in the previews from specs branch `store-assets/rerender-2026-12-05` @ `2282dde3`,
     `0052_native_apps_delivery/store_assets_2026-12-05/out/`:
     - `preview-iphone-886x1920.mp4` (6.9" and 6.3" slots);
     - `preview-ipad-1200x1600.mp4` (iPad 13", cover frame **00:06.5**).

     Both are over the 10 MB browser limit, so the owner drags them.
   - Review notes: the path to the plan door (Shop ⚙ › Plan and billing) and a test supplier account with a shop. A
     session drafts them as `build-sessions/APPLE-REVIEW-NOTES-1.1.md` (local) on request.
   - Confirm the Terms of Use (EULA) link (Apple requires it for subscriptions).
   - "What's New": supplier plans in the app, and Papic photos keep sending after you leave the app. Optionally,
     an In-App Event "Major update".
   - Pick build 12 → **Submit**, Release = **Manual**.
7. After approval, the owner presses Release. "Live" for the app = the App Store shows 1.1. Next after that: the
   Android twin (Q6) once the Play app is live.

### 9.3 · Who does what

| Step | Session | Owner |
|---|---|---|
| App Store Connect renames, price check, sandbox tester, version setup, previews, notes, Submit, Release | drafts text on request | ✅ does it |
| PR 1 · PR 2 · PR 3 (§ 9.1, 9.1b, 9.1c) | ✅ Opus builders | ✅ the migration GO for PR 2 (given 8 Dec, in advance) |
| Merge, deploy, live check | ✅ Ship | — |
| Archive build 12 | ✅ prepares it | ✅ approves the upload |
| TestFlight walk: sandbox purchases + Papic test (§ 9.2 step 5) | ✅ guides it, reads Admin + logs | ✅ holds the iPhone, signs in with the sandbox tester and the test shop |
