## 2026-12-08 · feat(app 1.1): supplier plans in the app + Apple's rating prompt

PR 1 of app version **1.1 (build 12)**, built exactly to the plan's § 9.1 (specs DECISION_LOG `81c8fee1`; plan on branch
`claude/apple-next-version-plan-d7d274`, `build-sessions/next-app-version-plan-2026-12-08/PLAN.md` § 3, § 3A).

- **Native (iOS):**
  - `apps/mobile/capacitor.config.ts`: the iOS user-agent is now `SetnayanApp SetnayanSignIn/1 SetnayanIAP/4 SetnayanPush/1 SetnayanReview/1`.
    - `/4` means this app version carries the "Supplier plans" group, so the plan door that was already built opens.
    - `SetnayanReview/1` means the plugin has `requestReview`.
    - Android's shared user-agent is unchanged.
  - `project.pbxproj`: version 1.1, build 12. The minimum iOS stays 15.0.
  - `SetnayanStorePlugin.swift` gains `requestReview`:
    - it asks for Apple's own rating sheet on the active scene (`AppStore.requestReview(in:)` on iOS 16+, `SKStoreReviewController` on 15);
    - it asks at most once per app session;
    - with no scene it resolves `asked: false` and never rejects.
- **Web (inert until build 12 is in people's hands):**
  - `lib/native-review.ts` is the only door to `requestReview`. It works only in an iOS build with `SetnayanReview/1`.
    - It waits `RATING_ASK_DELAY_MS` after the page mounts, past the launch splash's 2 s backstop. It asks only if the page is still shown, and a page left before then never asks. This was seen in the Simulator: a sheet asked for under the splash never appears, but its key was already used up.
    - It writes the device key first, then fires and forgets.
    - It asks at most once per app open.
    - It swallows every failure.
  - My Home (`app/(hub)/dashboard`) mounts `RateAfterEvent` with the Finished shelf it already built.
    - It asks about one event per open: a host's event (`member_type = 'couple'`) whose date has passed (`isFinishedEvent`, `manilaTodayISO`), that is not archived, and that this device has not asked about yet.
    - Key: `setnayan.rate-asked.<public_id>`.
    - A refused events read mounts nothing.
  - The supplier Bookings surface mounts `RateAfterBooking`. Its existing `event_vendors` read now also selects `public_id` and `completion_disputed_at`; it is still one read.
    - It asks about one completed booking (`rowReadsCompleted`) that is not disputed.
    - Key: `setnayan.rate-asked.booking.<public_id>`.
    - A failed read mounts nothing.
  - No "has rated" field anywhere: StoreKit never says whether a person rated, and Apple suppresses the sheet itself. There is no screen or pre-prompt of ours and no "Rate us" line (App Review 5.6.1).
- **Tests:**
  - `supplier-plans-wait-for-their-version` test 2: the build on main now sells the plans (`/4`); `/1`–`/3` never do.
  - `the-app-opens-what-apple-sells`: the token is `/4`.
  - `the-android-app-matches-the-iphone`: Android never claims `SetnayanReview`.
  - `the-app-store-purchase-path`: the iOS token pin is re-aimed to `/4`.
  - `there-is-one-notice-system`: `lib/native-review.ts`'s once-per-open flag is listed as not a notice (Apple draws the sheet).
  - New guard: `lib/native-review.test.ts`.
- **Not changed:** `lib/iap/supplier-plans.ts`, `iap-gate.ts`, `iap-actions.ts`, `apple-plan-door.tsx` and the notifications route. There is no migration, no server action and no baseline.

SPEC IMPACT: None new. The DECISION_LOG row `81c8fee1` (8 Dec 2026) already decides 1.1, the supplier plans in the app and the rating prompt.
