## 2026-12-15 · fix(pop-ups): the phone's Back closes the pop-up, not the page — every pop-up (HOLD until after Dec 18)

QA of the shared parts (PR #9106) found that Back left the page from under hand-built pop-ups. Only `Sheet`, `RiseScreen`, the gallery lightbox and the inspector column held Back. Reproduced on the date sheet, the account switcher, SidePanel and the confirm box.

- **`useModalA11y` holds Back.** It calls `useBackCloses(open && back, onClose, { over: true })`. This covers every pop-up built on it: date sheet, account switcher, SidePanel, notices, gift moment, calendar, report-a-page, unread bell, ticker, decision panel, `usePopupBehind`, the guests `Drawer`/`Popover`, and the rest. Layers that already hold Back themselves pass `back: false`. So do routes, the timed chat blocker and the payment/checkout layers, which are left unchanged.
- **`ConfirmDialog` holds Back.** Back answers "Not now". Every answer steps back first and is given only once the step has landed. A ConfirmForm submit or a `useConfirm` follow-up is therefore never dropped by the step back's popstate.
- **The award kit's `useModalDialog` and the seal plaque hold Back.** Before, only Android's back reached a `<dialog>`'s `cancel`.
- **These call `useBackCloses` themselves:**
  - the chat menus (message options, file to a decision)
  - the chat ⋮ menu
  - the big QR
  - the name-correction sheet
  - Life-Flash
  - the Guests map peek
  - the march tray's full list
  - the draft box
  - the spotlight tour
- **Onboarding:** the supplier sheet closes on Back before the steps walk back.
- **Nested pop-ups:** a layer opened over one that is still up now stacks its own entry (`layerStacks`), so Back closes only the top one. A swap, where the old layer is already closing, still takes the entry over (RW-146).
- **Closing without Back:** ✕, Escape or a tap outside steps back through the entry, with no stray entry left. The page's scroll is kept through that step.
- **Rows that close and then `router.push`** (admin palette, a gift's Redeem, signing in, the card-badge congrats) call `markLeaving()` first. The layer then drops its entry instead of stepping back over the navigation.
- **Guard:** `lib/back-closes-every-pop-up.test.ts`. It fails on main (7 of 8).
- **Walk:** `build-sessions/2026-12-15-back-closes-popups/` (390×844 touch).

SPEC IMPACT: None. This applies the existing Back rule (`useBackCloses`, owner 2026-10-24) to every pop-up. There is no new behaviour beyond Back.

- **16 Dec 2026 (still held):** merged main. The hook now keeps ONE list of the layers that are up (the one the Shop's
  full-screen tiles added), read by both the stack check and the step-inside mark.
- **Fixed before it ever went live:** closing a Sheet with ✕ on a scrolled page jumped the page to the top. The scroll
  kept through the hook's own step back was read while the page was locked (it reads 0 then). Under a lock the lock
  restores the place; the hook now leaves it alone. Guard: `scrollToKeep` in `lib/back-closes-every-pop-up.test.ts`;
  walk: three scrolled-page checks and one self-opening pop-up (11 of 11).
