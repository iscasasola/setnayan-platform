## 2026-12-09 · fix(motion): a page arrives in one piece

The owner, 9 Dec: "when we transfer to a different page … some elements load on screen when the transition to that hasn't finished yet." The shipped page-change system was kept and fixed in place (RULE 0). No new primitive.

- **What was wrong (measured, 390 px, frame by frame):**
  - `NavSlideController` marked the push on `<html>` (`data-sn-push`) and cleared it on a timer. The mark re-timed the page that was already on screen, so the old page replayed its entrance at the tap, and the new page faded in a second time when the mark cleared.
  - After every tab slide the page's own rise started again (`html:active-view-transition` only held it while the slide ran), so each slide ended in a second fade. On iPhone Safari the page went blank with only the Filter row floating, then faded in again.
  - When a route was slow, the 600 ms valve slid the old page into itself, then the real page popped in later.
  - Layers portalled to `<body>` sat outside the page's entrance: the bottom dock and the thumb rows (`ThumbDock`, `SupplierThumbRow`, the suppliers `FaceThumbRow`, `FindThumbRow`, `MemoriesThumbRow`, the budget row, `ChapterThumbRow`) were at full opacity on the first frame or slid up while the page was still at 0. `ChatBlocker`, `GiftMoments`, `SpotlightMount` and `FloatingAsk` could open over a page still arriving.
  - Content streaming in after the page mounted (behind `loading.tsx`) popped in with no motion.
- **The one rule:** the arriving page decides its entrance once, on itself. Everything outside it waits until it has arrived, then makes its own entrance.
  - `lib/page-arrival.ts`: `notePush` / `takeEntrance` (the push note is read by the arriving page, never put on `<html>`), `holdArrival(vt.finished)`, `whenPageArrived`, `afterPageArrives`, `usePageArrived`, `fadeIn` (Quick, Settle, `backwards`; nothing under reduced motion).
  - `components/page-enter.tsx` (`PageEnter`): the four shell templates and the motion lab use it. It sets `data-enter` once on first render and fades in content that streams in after mount.
  - `components/page-layer.tsx` (`PageLayer`): a body portal that waits for arrival. The budget row uses it.
  - `globals.css`: the html-keyed push and slide rules are replaced by `.sn-page-enter[data-enter=…]`. The stylesheet stays under its ceiling.
  - Tab and bar-set slides register `holdArrival(vt.finished)`. A slide that waits past the valve is skipped (`vt.skipTransition()`) instead of sliding the old page into itself. The slide mark is dropped at that moment, so the late page takes the ordinary rise. `vt.ready` is caught so a skip is not a page error.
- **Guard:** `app/_components/nav/a-page-arrives-in-one-piece.test.ts`. It fails when a CSS rule keys `.sn-page-enter` on `html`, `:root` or an active view transition. It also fails when a template draws its own `sn-page-enter`, when a `startViewTransition` does not register its `finished`, or when a body-portalled layer renders without waiting for arrival (each layer that opens only on a press is listed by name, with no blanket pass). It also times the arrival helpers against a stub document. Five sabotages were seen red.
- **Existing guards updated:** `the-screens-move-by-the-standard.test.ts`, `the-event-bar-never-remounts.test.ts` (the template is `<PageEnter>`), and the spotlight first-run check in `first-run-screens-carry-the-brand.test.ts`.
- **Proof:** `build-sessions/proof/motion-arrival-2026-12-09/`. It has before and after frames for three page changes (back push, tab forward, tab back) on the iPhone 17 simulator in Safari, plus Chromium at 390 px and 1280 px with animations slowed to 0.1x.
- **Not verified:** signed-in couple and supplier dashboards were not walked, because no credentials may be typed. They share the same four templates and layers. The guest Event Hub `/[slug]` has no shell template, so it has no entrance to fix.
- No migration. No new server action. No email.

SPEC IMPACT: None. This brings the code in line with `MOTION_STANDARD_2026-11-18.md` (one entrance per page; layers do not move before the page) using the existing tokens only.
