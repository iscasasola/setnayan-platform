## 2026-12-08 · test(frontdoor): the rail guard waits for every lazy row, so it no longer fails under load

`the-rail-lists-no-tools.test.ts` failed once in a full local unit run: *"only 24 rail links read across 6 renders"*.

- **Cause.** Outside a Next build, `next/dynamic` resolves to the Pages router's react-loadable. It never suspends: it paints an empty loading slot until its import resolves, and it starts that import only on its first render. So `stream.allReady` waited for nothing. The first signed-in render ("signed in · /") never had its account rows. The next render ("signed in · the board") had them only if the import had already resolved; when it was 20 ms or more late, that render lost Home · People · Memories · Discover (28 → 24).
- **Fix.** The test's module hook loads `next/dynamic` as Next's app-router build does (`createAppRouterApiAliases`: dynamic → `app-dynamic`, a `React.lazy`). Now the render suspends and `allReady` really waits. Every signed-in render reads its account rows on the first render, 32 links in all. The `>= 25` floor and every assertion are unchanged. `front-door-shell.tsx` and `account-rail-tabs.tsx` are untouched, and the tabs stay out of the Maker's first load.

SPEC IMPACT: None. Test-only: no page, word or data changes.
