## 2026-12-10 · fix(motion): a page arrives once from its kept copy, and the tab's ink follows the pill

Owner, 10 Dec: "the transition of today to guest has the same issue. where there seems to show a text that does not follow the transition flow". Follows #8952 (a page arrives in one piece).

- **The page arrived three times.** `PageEnter` faded every streamed-in child from 0, so Today → Guests (and Suppliers, and Guests → Today) ran:
  - the entrance;
  - a fade on the kept copy ("Your last copy · updating…");
  - a blank frame;
  - a second fade on the real page.
- **Now one rule, in `lib/page-arrival.ts` (`settleStreamedSwap`):**
  - A swap while the page is still arriving rides the entrance.
  - A swap out of the page's own kept copy (`data-page-copy`, on `GuestsLastCopy` and `LastSeenView`) replaces it in place.
  - Only a skeleton → page swap after arrival keeps the house Quick fade.
- **The tab's ink followed nothing.** The active tab turned white at once while the pill was still gliding, so for a moment Guests was white on the white bar. Its colour now cross-fades over the pill's own `--bn-dur` on Settle (`TAB_INK_FOLLOWS_PILL` in `bottom-nav.tsx`; MOTION_STANDARD § 5 #36 "labels cross-fade", § 3 rule 1). Reduced motion stays instant through the global freeze.
- **Guards** (each sabotage seen red):
  - `app/_components/nav/a-swap-is-not-a-second-arrival.test.ts`
  - `app/_components/nav/the-tab-ink-follows-the-pill.test.ts`
- **Lab:** `/dev/arrival-lab`, dev only. Proof strips are in `build-sessions/proof/guests-arrival-2026-12-10/`.
- No migration, no server action, no new words.

SPEC IMPACT: None. It applies MOTION_STANDARD § 5 #36 and § 3 rule 1, and the #8952 arrival rule, as written.
