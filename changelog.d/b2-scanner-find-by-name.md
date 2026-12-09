## 2026-12-09 · feat(supplier scan): find a guest by name when their QR won't read

Fault B2. Owner, 9 Dec: "Yes, add it". Name rule: "First name + last initial". Short code: "No, name search only".

- **Scanner › Find by name**: one quiet button beside Start scanning opens the house Sheet with a search field. Type 2 or more letters of a first name ("Ana", or "Ana R"); up to 10 of this event's guests are listed. Tap one to claim. A plain supplier sees "Ana R."; a coordinator the hosts approved sees the full name they can already read.
- **The same claim as a scan.** A pick goes through the scanner's own `send` and the one `supplierScan({ op: 'claim' })`, via `manual`. It gets the same number sequence, answer line, offline queue and refusals, and writes the same claim row with method `supplier_manual`.
- **Honest states.** "Type at least 2 letters", skeleton rows while searching, "No guest of this event matches …", or, if the search failed, the reason plus Try again. A failed search is never shown as "no guests".
- **Migration `20271383235140_supplier_scan_find_by_name.sql`:**
  - new `supplier_scan_find(event, coverage, query)`, SECURITY DEFINER. It runs the claim's own shop, booking and scanner checks, searches this event's guests only, and returns guest id + first name + last initial. It never returns the last name, the QR token or any contact detail. A surname alone is not searchable.
  - `supplier_scan_claim` gains `p_method 'supplier_manual'` (p_token carries the picked guest id); every check and answer below the guest lookup is unchanged.
  - the method CHECKs on `supplier_scan_claims` and `guest_souvenir_claims` widen by one value.
  - grants mirror `supplier_scan_claim`: no anon, EXECUTE to authenticated.
- Exposure baseline: one deliberate line, `supplier_scan_find` (secdef, authenticated).
- 🔒 `tests/db/a-supplier-scan-finds-a-guest-by-name.db.test.ts` (scope, refusals, grants, name rule, same claim row, souvenirs, made-up ids) · `supplier-scan/the-scanner-finds-a-guest-by-name.test.ts` (one claim path, honest states, offline replay via manual).

Not changed: the full-screen camera (approved drawing, "no extras"). Find by name sits on the Scanner page beside Start scanning.

SPEC IMPACT: Owner decision 9 Dec 2026 (supplier scanner fallback: name search only, first name + last initial for a plain supplier). Needs a DECISION_LOG row in the specs corpus.
