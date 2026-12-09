## 2026-12-06 · fix(guest): one expired-link card, a way back to the invitation, two duplicate pages forward

From the consolidation audit (6 Dec, § 0, § 2.7, § 2.10).

- **One expired-link card.** `/claim`, `/papic/claim`, `/papic/me`, `/papic/seat`, `/papic/demo`, `/panood/cam`, `/samahan/join` and `/join/crew` drew a dead link five ways. Each now draws `LinkNotActive` (`app/_components/door/link-not-active.tsx`): the door frame around the one shared `ErrorState`, saying what broke, what is unchanged and what to do. Ways on follow the owner's guest answers: "Back home" on a claim, "Go to Setnayan" on a crew QR, none on a dead Papic link, "Try it again" (the Papic demo page) on an expired demo.
- **"Open my invitation".** Guest pages that end (the guest camera's refusals, the seat pass, the guest list) offer one shared `OpenMyInvitation` ActionButton back to the guest's own Event Hub. A page that knows no event still draws none (owner, 28 Oct).
- **Two pages forward (owner, 6 Dec).** `/[slug]/find-my-table` → `/[slug]/find-seat` and `/waitlist` → `/start`, permanent and in one hop, from the one middleware list (`lib/legacy-redirects.ts`). The Event Hub's "See the venue map" now opens find-seat. `/waitlist` left the sitemap.
- **One plan name on every Event Hub lock.** The whole Event Hub is Event Plus (owner, 20 Nov), but the Maker's side pages said "It's part of Event Pro" under a "Part of Event Plus" card, and two marks wore "PLUS" beside "Pro". Every Hub lock now reads `EVENT_HUB_PLAN` from `lib/event-plans.ts` (which also holds the one copy of the plan names). The side pages are not forwarded or removed.

SPEC IMPACT: None (carries out the owner's 6 Dec rulings on find-my-table and /waitlist, already in the consolidation report).
