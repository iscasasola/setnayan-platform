## 2026-12-12 · test(booking-fee): a supplier the couple brought, walked through the fee gate with the gate ON

A PGlite walk, `apps/web/tests/db/a-couple-brought-supplier-and-the-fee-gate.db.test.ts`. The couple adds a supplier by hand and shares the link. The supplier claims it, the couple records a payment and approves, and the fee is made exactly as Approve makes it (`booking_fee_open_lock_charge`). Then, with `booking_fee_minting_live` and `fee_unlocks_event_enforced` on, it reads the rule (`vendor_event_fee_gate_stage_for_shop`), the RLS door (`caller_shop_fee_open`) and a real scan (`supplier_scan_claim`):

- **For you, priced, account made from the couple's link:** `waived_import`, open, scans.
- **For you, priced, the shop already existed:** billed (DECISION_LOG 1abf35b (2)); shut until paid.
- **For someone else, sponsored at ₱0:** a ₱0 settled charge, open, scans.
- **For someone else, priced:** billed (DECISION_LOG 2026-11-23); shut until paid, open the moment it is paid.

**The owner's own way out, no build:** the shipped booking-fee dispute. A shop's FIRST dispute of a bill is accepted at once (`booking_fee_open_dispute` → `waived_import`), and the day opens. A later one waits at /admin/disputes, where an admin's Accept (`booking_fee_decide_dispute`) opens it the same way. Both are walked here.

No code change: the gate behaves as the rulings say. Sabotaged once (case A made "for someone else" → red), restored.

SPEC IMPACT: None. It pins the shipped rulings (1abf35b, 2026-11-23, 99b6ab50) in a test.
