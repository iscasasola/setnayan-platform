## 2026-12-08 · feat(event hub): every scanner gives the guest a claim stub, drawn as a ticket

Owner, 7 Dec: *"Whichever scanner they choose, [each guest] gets virtual claim stubs."* Then "OK all" on Fable's drawing `qr_ticket_and_event_day_2026-12-07_fable.html` (frame B) and its eight recommendations. Owner, 8 Dec: the stubs are tickets with the supplier's logo that tear when used. Fable's drawing `claim_stub_tickets_2026-12-08_fable.html` was approved with "Yes, all six".

- The guest's "Your number" card on Me grew into **Your stubs**: one stub per booked service with its scanner on, one shape for every scanner. Only the status changes:
  - Once (souvenirs; "1 claim gives 2" food is Once too): **To claim** → **Claimed #0089**.
  - Ordered → Received (prints): To claim → **Being made** → **Ready** (lifted to the top) → **Received**.
  - Unlimited, Group session, Roaming: **Unlimited**, counted ("Claimed 3 times · last 8:12 pm").
  - With the supplier's moment in the couple's schedule: **Later** → **Open until 11:00 pm** → **Ends soon** (the last 15 min, on the stub only) → **Closed**. No moment, no time. The scanner still counts after Closed.
- **Each stub is a ticket.** It shows the shop's own logo with its saved crop. A shop with no logo shows the service's icon in the same circle. It has a perforation and notches, with the status and number on the tear-off end.
  - A claim-once or ordered stub tears at its first scan.
  - A pass (Unlimited) never tears. It gets a "×N" stamp instead.
  - A stub already used when the page opens is drawn torn, with no motion.
- **The tear plays while the guest looks.** On the event day only, the phone asks `/api/guest/stubs` every 8–10 s, only while the page is visible. This uses the guest's own session, answered `no-store`. The ask replaces the list's 60 s clock, so there is still one timer. On any other day the timer runs only when a stub has a time.
  - The tear is the end piece tipping 3°, the number printing, and Ready lifting to the top, all in the house motion tokens (transform and opacity).
  - With reduced motion, it is a single 120 ms fade.
- **The supplier's one line.** Owner, 8 Dec: *"add the supplier's one line under the service name"*. A supplier can write one optional line per service, shown in smaller text directly under the service name on the stub and on the opened stub. It is one line that never wraps, at most 23 characters: what fits on one line of the stub at 320 px, measured in the lab. With no line, nothing is drawn: no gap, no placeholder. The supplier writes it under "One line on the guest's stub", with a live counter, in the same row where they turn on the service's scanner. Leaving it empty clears it. It is not on the ticket PNG or the Wallet pass.
- **Pressing a stub opens it big** in the house sheet, as a tall ticket with the number large and "Show my QR" at the foot. There is no new page.
- **The ticket book.** Ready stubs come first. Past six stubs, used stubs fold into one "N used" pile.
- **The strip on the guest's ticket.** On Live, on the event day, it hangs under the day ticket's dashed tear line ("11 stubs · 1 ready now", the logos, then "+6"); it is still one main button with no second QR. On Me, it sits under the ticket picture. A press opens Your stubs on Me, where the event-day ask runs. The saved ticket PNG and the Apple Wallet pass are unchanged.
- **Merged onto the day template (#8907) and the guest-message lane (#8909).** The day template's ticket (one frame, the table as the big value, "Show my QR") wins, and the strip is drawn bare inside its tear line. Live does not draw the list a second time under Now, the day template's rule, so Your stubs is on Me. The exposure baseline gains `supplier_scan_settings.stub_line` at `authenticated=SIU`, the same as the table's other columns.
- A failed read says "Couldn't read your stubs" with Try again, never an empty list.
- Migration `20271381536499`: the scanner's booked-service rule moves, unchanged, into `supplier_scan_service_booked`, written once. `supplier_scan_shop_for` asks it after its caller check. The new `event_claim_stub_services(event)` asks it too, is service role only, and returns each shop's `logo_url` and crop. It adds one nullable column, `supplier_scan_settings.stub_line` (CHECK: NULL, or 1–23 characters after trimming), written by the shop through the scanner's own RLS and returned by `event_claim_stub_services`. No table, no policy.
- 🔒 Guard tests: `lib/every-scanner-gives-the-guest-a-stub.test.ts`, `lib/supplier-scan-stub-line.test.ts`, `app/[slug]/_components/the-stub-is-a-ticket.test.ts` and `tests/db/a-guest-sees-the-stubs-they-can-claim.db.test.ts`.
- Lab: `/dev/supplier-lab?s=scan-guest` (`&stubs=all|arrival|unread|book|me|used|tear`).

Not in this change: the door and seat stubs (next in the plan).

SPEC IMPACT: New guest-facing piece. Two DECISION_LOG rows, both dated 2026-12-08. "EVERY SCANNER GIVES THE GUEST A CLAIM STUB" (ruled 7 Dec) records the eight rulings (iscasasola/Setnayan-specs#81). "CLAIM STUBS ARE TICKETS WITH THE SUPPLIER'S LOGO, AND THEY TEAR" records the owner's "Yes, all six" on the 8 Dec tickets drawing, the look calls taken, and the migration blob change (ed8a78ee… → 44200e73…) the GO must be re-pinned to (iscasasola/Setnayan-specs#82, stacked on #81). The supplier's one line under the service name (owner, 8 Dec) adds the `stub_line` column and changes the migration blob again; it still needs its own DECISION_LOG row, and the GO must be re-pinned.
