## 2026-12-27 · fix(accounts): an address is compared whole

- Every lookup by email address now asks one helper, which compares the whole address in any capitals. More than one match no longer picks for itself.
- The payments page names an order only when the reference typed is exactly its own.

SPEC IMPACT: None.
