## 2026-12-10 · fix(my-home): a failed read says so (walk faults F1–F7)

The My Home walk of 8 Dec (`build-sessions/walk-my-home-2026-12-08/REPORT.md`, PR #8902) found seven places where a failed or refused read looked like real data or like emptiness. Each now reads ok / empty / failed. A failure is drawn as one plain sentence plus the shared Try again.

- **New shared piece:** `app/_components/states/read-failed-line.tsx` (`ReadFailedLine`): "We couldn't load {what} right now." plus `TryAgain` from the same folder.
- **F1 · account menu:** the thrown switcher read is built from the verified user (`switcherReadFailed`), never a hard-coded "not anonymous". A draft plan keeps "Secure your plan" instead of being offered Sign out. The menu says "We couldn't load your account" (`accountMeasured: false`, also set on every layout's fallback).
- **F2 · People › Loved ones:** a refused read says so instead of "No loved ones yet.". A refused godparents read is said once and never shows "No godparents added.".
- **F3 · Your chapters:** a failed chapters read says so instead of "No chapters yet". `fetchCreatorInbox` now returns `{ measured, offers }`, so a refused offers read is said rather than the inbox vanishing.
- **F4 · Profile › face profile:** an unread value disables the switch, says why, and posts nothing (it used to post `enabled=true`).
- **F5 · Billing & receipts:** a thrown shop read is no longer "no shop". The person's own purchases show with a line saying the shop's billing could not be read.
- **F6 · a group:** `fetchCommunityMeasured` tells a refusal from "no such group". A refusal keeps the page and says so, where it used to be `notFound()`. The chat home says its events were refused instead of dropping the pinned event.
- **F7 · Discover signed in:** the rail's account read now treats a verified person whose read threw as signed in with unread counts (`railAccountUnread`, `rail-account-read.ts`), never the signed-out slot. So `resolveRailAccount().signedIn` and the hub shell's `hubDrawsTheShell()` ask the same verified user and cannot disagree, and the marketing landing is never drawn inside the app chrome.
- **Guards moved with the code:** `lib/a-shop-that-exists.test.ts` reads the fallback's new home. `lib/groups-return-to-people.test.ts` counts the refused-read page's `GroupBack` as well. `app/dashboard/[eventId]/schedule-profile-groups-reads-hold-final-check.test.ts` (A2-B2) checks the throw path in `switcher-read-failed.ts`.
- **Guard:** `app/dashboard/(account)/my-home-reads-are-honest.test.ts`, 10 tests. All 10 were seen red on `origin/main` (0741c4148) and pass after the fix.
- **Server actions:** none changed (`actions.ts` failing closed is correct and out of scope). No migration. No email.

SPEC IMPACT: None. These are fixes to already-drawn pages, following the house "a failed read says so" rule.
