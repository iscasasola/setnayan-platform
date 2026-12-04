## 2026-12-04 · fix: four faults from Admin › Problems, each at its cause

- **A refused supplier read.** `GET vendor_profiles`, "invalid input syntax for type uuid". The admin shop edit, plan and team pages now read the address through `vendorProfileKey`. A uuid, an `S89V-` public id or a slug reaches the shop. Anything else is "not found" instead of a refused query. The gifts page's `?grant_vendor`, the creator-offer notice and Save to picks check the id first too.
- **"nothing" filed as an error.** Picking a row in the admin ⌘K box teaches it. That, a forget, and an unplaced question all answered `ok: false`. They are `ok: true` with no answer now.
- **Removing a table that is already gone.** It was filed as `DB ZERO ROW · DELETE event_tables`. It is now done, with nothing to report. A table that is still visible but refused by RLS is still recorded.
- **Form validation refusals.** A form field the person must fix is marked `rule: FORM_INVALID_RULE` (`lib/form-refusal.ts`), and the problem observer no longer files it. The Papic storage move form uses it.

SPEC IMPACT: None
