## 2026-12-02 · feat(my-home): "N need you" is the event's own Today count, through one shared reader

Q4 of the approved My Home drawing (specs `prototypes/my_home_simpler_2026-12-02/`, DECISION_LOG 2026-12-02 "MY HOME SIMPLER DRAWING APPROVED") says each row's "N need you" is the SAME number as that event's own Today list. Part A (the Yours list) left the figure out because the Today list was built inline in the event page, with no shared reader. This adds that reader, and both pages now use it.

- **One reader:** `lib/event-today-read.server.ts`.
  - The event page's whole Today read path moved there unchanged: the event row, the needs and asks, the put-offs and the done rows, guests, money, the viewer's membership, Papic, the Setnayan AI offer, the paid services, and the Suppliers, Plan, Schedule and Event Hub widgets.
  - Pieces: `startEventTodayEarly` · `readEventTodayRow` · `startEventTodayReads` (`.all` is the one batched wait) · `composeEventToday` (pure: the picker, the control row, the asks as rows, and `buildEventToday`) · `readEventTodayCount`.
  - Every read keeps the graceful degrade it had on the page.
- **The event page calls it.** `app/dashboard/[eventId]/page.tsx` starts the reader's reads in place of its own. It awaits `todayReads.all` in its one `Promise.all` and draws what `composeEventToday` returns. `HomeFirstScreen` takes the composed list (`today`), so the page no longer builds a second one. Nothing on the event page looks different.
- **My Home calls it.** `UnihomeHome` starts `readEventTodayCount` for every event happening today or ahead that the person organises or helps with. The counts are awaited in Home's one `Promise.all` and become `needYou`.
  - A failed read is `'unread'` ("Couldn't read Today"), never 0.
  - A Today with nothing to do that could not read part of itself is also `'unread'` (`eventTodayNeedYou`, `lib/event-today.ts`).
  - Invited, past and put-away rows are not asked.
  - The count read skips the paid-service reads except on the event day: they can change the count only then (Go live, Open the video booth).
- **Guards:**
  - `unihome-is-the-drawing.test.ts` test 7 now holds that Home's figure comes from the shared reader and that the event page draws the reader's list.
  - New test 8 gives one fixture to both paths and checks they get the same count (5, then 4 after a "Do it tomorrow"; `'unread'` when nothing is countable and a read failed). Both were broken on purpose once and went red.
- **Guards re-aimed, not loosened:** 17 source checks (in 16 test files) that pinned moved code to `page.tsx` now read it from the reader, and still check the page takes the reader's answer:
  - `the-walk-couple-c1`, `every-event-wears-the-one-bar`, `home-shows-what-moved`, `the-app-store-purchase-path`
  - `one-picked-date-is-the-date`, `one-set-of-books`, `papic-home-tile`, `root-map-waves-2-3`
  - `setnayan-ai-needs-suppliers` (the reader joins `OFFER_SITES`; the page's offer is asked by it), `setnayan-ai-price-display-matches-charge`
  - `the-app-bar-has-no-more`, `the-app-never-steers-to-the-web`, `the-app-shows-a-door-to-what-apple-sells`
  - `the-date-change-reaches-the-supplier`, `to-invite-is-one-rule`, `what-the-event-left-off-is-absent`
- **Supersedes** the "Not drawn yet — Q4" line of `great-euler-bbsonr.md` (part A).
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: None. It completes Q4 of the approved drawing as drawn.
