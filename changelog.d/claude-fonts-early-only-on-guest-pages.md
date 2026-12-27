## 2026-12-28 · perf(fonts): a page loads early only the fonts it opens in

- Cormorant Garamond and the slanted Fraunces were downloaded early on every page, because the root layout declares them. /pricing and the other public pages now skip them (about 85 KB); guest event pages, public profiles and the hosts' home still ask for what they open in.
- `app/_fonts/early-faces.ts` holds the list. `lib/fonts-preload-only-the-first-paint.test.ts` checks who asks, that they ask before waiting on a read, and that each address is the same file the styles use.

SPEC IMPACT: None
