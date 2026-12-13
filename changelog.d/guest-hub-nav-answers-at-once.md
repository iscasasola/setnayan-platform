## 2026-12-13 · fix(guest-hub): the bottom nav answers every tap at once

The owner, on an iPhone, on the `cale-ice` Event Hub: tapping the bottom nav again and again lags and jumps frames. Measured on the live page (Playwright, iPhone 13, 4× CPU, 60 taps over Home · Details · Story), each switch was one 140–270 ms task. Two thirds of it was a style recalc of the whole page (1,148 elements), forced inside the tap.

- **Cause:** one rule in `globals.css`, `.group\/seg:has(> [class~='aria-pressed:bg-sn-accent'])`. An attribute selector on `class` inside `:has()` makes every class change on any element (the bar's lit tab is one) re-check every ancestor up to `<html>`. That is 115–130 ms for one class flip, against 0–3 ms after the fix. It slowed every class change in the app, not only the Hub.
- **Fix:** the same rule names the class itself, `:has(> .aria-pressed\:bg-sn-accent)`. It matches the same Maker faces, and nothing looks different.
- **Before → after, live page with the rule swapped:** long tasks 6 → 0, worst frame 117–133 → 33–50 ms, tap → paint 152–200 → 104–136 ms (4× CPU).
- **Round trips per tab tap: 0, before and after.** The one-page Invitation's tabs are in-page jumps, and The Day's tabs are switched by `hub-shell.tsx` with the History API, never the router.
- **In the iOS app (WKWebView, where the owner saw it):** the Hub's two fixed bars (`nav[aria-label='Site sections']`, `[data-sticky-top]`) draw no `backdrop-filter` under the existing app mark `html[data-store-shell]`. The rule lives in its own Hub sheet, `app/[slug]/_components/hub-bars-in-app.css`, loaded by `app/[slug]/layout.tsx`, because `globals.css` sits at its ceiling. Both are already 95 % cream, so the look holds. The web is unchanged.
- **Checked, no change needed:** the root `touch-action: pan-x pan-y` already removes the tap delay. Hub tabs run no View Transition (the slide controller is scoped to `Primary navigation`) and call no native bridge. The press haptic's hidden switch toggle measured 0–7 ms.
- **Guard:** `lib/no-has-rule-watches-every-class.test.ts`. No `:has()` argument anywhere in the app (CSS, CSS strings, Tailwind `has-[…]`) may name the `class` attribute. A Hub tab switch never goes through the router or the network. The app's bars carry no backdrop blur. One sabotage seen red: the old rule put back.
- Two existing guards (`a-picked-pill-is-not-the-accent`, `the-accent-is-one-token`) now read the class form of the rule.

SPEC IMPACT: None. A performance fix to one selector; no change to look, words or behaviour.
