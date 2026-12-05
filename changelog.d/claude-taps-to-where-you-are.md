## 2026-12-05 · fix(nav): taps to where you are — Home on Home and the SLA pill on Work stop reloading

Owner-approved drawing "Taps to where you are" (5 Dec 2026). Two controls opened the page you were already on, so Admin › Problems logged them as rage taps.

- **Home tab (bar + desktop rail):** Home's address is `/dashboard?hub=1` and the re-tap check was an exact string, so on `/dashboard` a tap reloaded the same list. New `BottomNavItem.firstScreenAnyQuery` (Home only): any `/dashboard` address is Home's first screen. A re-tap closes an open sheet and scrolls to the top (`retapToTop`); at the top nothing loads. The tab/row you are on carries the tap watcher's existing opt-out (`data-tap-ok`), since it always answers.
- **Admin "N overdue" pill:** now opens `/admin/work#needs-attention` ("due soon" → `#also-waiting`, "Queue counts unavailable" → `#unread`). On Work it does not navigate: it scrolls to the section, focuses its heading and rings it with a 2 px ink outline that fades over one Sheen. Same words, same place, no filter.
- Guards: `app/_components/nav/a-tap-on-where-you-are-stays.test.ts`, `app/admin/the-sla-pill-lands-on-its-queues.test.ts`.

SPEC IMPACT: None (builds an approved drawing; no ruling changes).
