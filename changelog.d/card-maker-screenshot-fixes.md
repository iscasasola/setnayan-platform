## 2026-12-02 · fix(supplier): card maker and Shop polish from the five-tab screenshot review

Polish inside the approved five-tab supplier dashboard (#8620/#8625). No redesign, no migration, no new server action.

- **What's included · details** no longer clips at 375 px: its answer reads "All included" and fits the pill.
- **Dropdown lists keep the 16 px side gutter and never open under the Save bar.**
  - `placePickList` clamps by the list's drawn width, keeps `PICK_LIST_SIDE` (16) from both sides and hands the list a `maxWidth`, so a list sized by its words wraps instead of touching the edge.
  - `clearBand` (`lib/reveal-above-chrome.ts`) now counts a row marked `data-bottom-bar` as a bar down to the foot. The supplier thumb row (Cancel · Save card) wears it; its CSS-module class had escaped the `fixed` scan.
- **The back link says "Service cards"** on every card maker address (`/services/new/[category]` had "Services"; `lib/page-home.ts` gained its row), and it returns in place. Cancel does the same, falling back to the Service cards tab instead of Shop. The Service cards and Shop tabs mount `ChatOriginMark`.
- **One name: "More settings"** for the card maker's fold, on a new card too (it said "More options" there).
- **The payment schedule's yes/no rows are the house `SwitchRow`**, not browser checkboxes (no-show terms and "Use on other cards").
- **Shop "Change cover"** wears the frame's solid fill and lift (`!bg-frame shadow-sn-frame`), readable over any photo in light and dark.

SPEC IMPACT: None. Fixes inside the approved five-tab drawing.
