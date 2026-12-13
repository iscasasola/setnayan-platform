## 2026-12-07 · fix(supplier scan): the hand-out scanner keeps a scan with no signal, and its page opens offline

**What was wrong (measured on production, commit `ef49658`).** The supplier's claim scanner (Event Hub › Scanner, the one
a supplier hands a souvenir, a drink or a print to each guest with) answered a no-signal scan with "No signal · Nothing
was recorded" and dropped it. Its code said so on purpose ("Nothing is queued"). Its page, `…/live/<event>?view=scanner`,
was also not one of the pages a phone saves for a no-signal venue, so production's `sw.js` could not open it offline at
all. That broke the owner's rulings: 2026-10-28 EV3 ("scans … QUEUE offline and sync later; double claims surfaced,
never lost") and 2026-11-23 ("Scanner … must work offline: the app does not function without it"). The Check-in desk
already did this right. Only the hand-out scanner didn't.

**What changed (the Check-in desk's shape, on the same shipped daemon; no new engine, no migration):**
- `lib/offline/supplier-scan-queue.ts` plus `service-handlers/supplier-scan-handler.ts`: a new `supplier_scan` store on
  the offline daemon (`DB_VERSION` 2 → 3, which only creates the missing store). A no-signal scan becomes "✓ Saved on
  this phone · their number comes when you're back online". It is sent when the signal returns, through the shipped
  `supplierScan({ op: 'claim' })`, so the database still gives the number and still decides. "Already claimed", "Not a
  guest of this event", "not ready", "no shot open" and refusals come back under **Needs a look**. A scan the daemon
  gives up on (7 days / 50 tries) leaves a note too. Nothing is dropped silently.
- The same guest scanned twice for one service while offline is caught on the phone ("Already saved on this phone").
  Unlimited mode counts every scan.
- Only the account that scanned can send its scans. A note never keeps the guest's code.
- After a send, the page re-reads the counts.
- The queue line matches the desk's: "No signal · N scans saved on this phone" → "Back online · N sent".
- `?view=scanner` joins `OFFLINE_COPY_SHAPES` (in both copies, `lib/offline-copies.ts` and `public/sw.js`) and
  `supplierOfflinePaths`, so the Scanner page opens with no signal on the event day.
- Ready, New shot and Done need internet. They grey to "Needs internet" (R15), and the guard is now mounted on the
  Scanner view.
- Guard: `lib/offline/the-supplier-scanner-keeps-scans-offline.test.ts`. It goes red when the queue call is removed
  from the scanner, and when the Scanner shape is removed from `sw.js`.

⚠ PR #8765 (supplier offline, part C) also takes `DB_VERSION` 3 for its `supplier_queue`. Whichever merges second must
go to 4, or phones already on 3 never get the second store. The textual conflict on that line forces the choice.

SPEC IMPACT: None. This builds rulings that already exist (DECISION_LOG 2026-10-28 EV3, 2026-11-23 "Scanner stays PREBUILT
and must work offline").
