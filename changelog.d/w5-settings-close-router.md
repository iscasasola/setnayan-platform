## 2026-12-01 · fix: Event settings ✕ stays closed — Next's router learns the address (W5 C1, second follow-up)

- On live, after ✕ on a page opened by `?settings=1`, the address came back to `?settings=1` within about a second and the sheet re-opened. The cause: the strip called `replaceState(history.state, …)`, and `history.state` carries Next's `__NA` mark, so Next took the call as its own and never moved its router off `?settings=1`. Home's next router commit (about every 1.3 s) wrote the old address back.
- Now the strip drops Next's two internal keys (keeping a Sheet's `snLayer`), so Next syncs its router to the clean address. Checked on live by hand: after the same replace without `__NA`, six later Next commits all kept the clean address (`dropLinkWords` in `home-settings-gear.tsx`).
- Guard: `lib/walkthrough-5-mechanical-fixes.test.ts` (C1 · ✕ stays closed when the page ARRIVED by a link).

SPEC IMPACT: None.
