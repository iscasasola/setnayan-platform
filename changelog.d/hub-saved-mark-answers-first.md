## 2026-12-09 · fix(event hub, offline): the guest's mark says "Saved" as soon as the Hub and Me are kept

M7 from the live walk (9 Dec, TEST Day Ana). The guest's offline mark took ~21 s to go from "Saving for offline…" to "Saved for offline". On one run it still said "Saving…" after 30 s while every page was already in `setnayan-offline-pages-v1`.

**Why it waited.** It was not a poll and not a lost message.
- The worker's `OFFLINE_SAVE` renders the guest's ten pages one after another, each a full server render, then fetches the guest's ticket, then answers once.
- The registry that the mark reads was written only at the very end. So the pages could all be in Cache Storage while the mark still waited.

**Now:**
- `public/sw.js` `saveOfflineCopies` takes the pages the asking page is on (`first`). It renders them before everything else.
- Once each of those pages is kept, the worker writes the registry and sends an early note (`{ ok, first: true, savedAt }`) on the same port. Then it renders the rest. The final answer still speaks for every page, as before.
- `use-offline-copy.ts` treats the note as a note, not the answer. Before the mark says "Saved", it checks Cache Storage itself: the registry must name those pages (of this version, `readKept`), and each page's own entry must be there (`pagesHeld`). A note that lands after the final answer never overrides it.
- `HubSavedMark` names the Hub and Me (`guestHubFirstPaths`, `lib/offline-copies.ts`). The other tabs, the rooms and the announcement finish quietly.
- If a later page fails, the final answer says so, as before: the mark turns to "not saved" with Update now.
- Every other mark (the schedule, the desk, the supplier's strip) names no `first` and is unchanged.
- 🔒 `app/sw-offline-copies.test.ts` (M7 ×3, running the real `sw.js`):
  - the note comes before any other page is rendered, and only once the cache holds both pages and the registry names them;
  - the final answer still covers every page;
  - there is no note when Me is not kept, when the seal is broken, or when no `first` is named;
  - the page moves to "Saved" only after `readKept` and `pagesHeld`.
  - The first test fails on main's `sw.js`.

SPEC IMPACT: None. The approved mark words are unchanged; only how soon they are earned changed.
