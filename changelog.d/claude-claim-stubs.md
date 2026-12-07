## 2026-12-07 · feat(event hub): every scanner gives the guest a claim stub

Owner, 7 Dec: *"Whichever scanner they choose, [each guest] gets virtual claim stubs."* Then "OK all" on Fable's drawing `qr_ticket_and_event_day_2026-12-07_fable.html` (frame B) and its eight recommendations.

- The guest's "Your number" card on Live and Me grew into **Your stubs**: one stub per booked service with its scanner on, one shape for every scanner. Only the status changes:
  - Once (souvenirs; "1 claim gives 2" food is Once too): **To claim** → **Claimed #0089**.
  - Ordered → Received (prints): To claim → **Being made** → **Ready** (lifted to the top) → **Received**.
  - Unlimited, Group session, Roaming: **Unlimited**, counted ("Claimed 3 times · last 8:12 pm").
  - With the supplier's moment in the couple's schedule: **Later** → **Open until 11:00 pm** → **Ends soon** (the last 15 min, on the stub only) → **Closed**. No moment, no time. The scanner still counts after Closed.
- A timed stub turns on its own: the phone asks again every minute from the copy it has, so it works with no signal.
- A failed read says "Couldn't read your stubs" with Try again, never an empty list.
- Migration `20271381536499`: the scanner's booked-service rule moves, unchanged, into `supplier_scan_service_booked` (written once); `supplier_scan_shop_for` asks it after its caller check; the new `event_claim_stub_services(event)` (service role only) asks it too. No table, no column.
- 🔒 `lib/every-scanner-gives-the-guest-a-stub.test.ts` · `tests/db/a-guest-sees-the-stubs-they-can-claim.db.test.ts`.
- Lab: `/dev/supplier-lab?s=scan-guest` (`&stubs=all|arrival|unread`).

Not in this change: the ticket strip on Live and the "Details" tab on the day, and the stubs under the ticket with the door and seat stubs (the next two PRs in the plan).

SPEC IMPACT: New guest-facing piece. DECISION_LOG row 2026-12-08 (ruled 7 Dec) "EVERY SCANNER GIVES THE GUEST A CLAIM STUB" records the eight rulings.
