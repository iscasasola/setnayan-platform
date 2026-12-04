## 2026-12-04 · fix(app): a panel closed while a save is out no longer leaves the page showing the old data

Every full-screen layer (`RiseScreen`, sheets, viewers — `useBackCloses`) closes through `history.back()`. When that Back landed while a server action was still out, Next dropped the refreshed page the action sent back, and a screen drawn with `useOptimistic` fell back to its pre-save data: saved on the server, stale on screen. First seen as the seat plan's List after Seat here (walkthrough of #8695).

One guard at the app root (`lib/back-during-a-save.ts`, mounted by `<BackDuringASave />` in `Providers`) counts the server actions out (the `next-action` header on the global `fetch`), notes a Back that lands while any is out, and asks for the page again once they have all answered. It replaces the seat plan's own copy of the rule from #8728. Measured on a no-database repro (the shipped `RiseScreen`, `useOptimistic`, a slow action): stale for the whole watch without it; correct throughout with it; a normal close unchanged.

SPEC IMPACT: None
