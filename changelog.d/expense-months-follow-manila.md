## 2026-12-26 · fix(admin): expense months follow Manila time

On App Performance, "Expenses & Receipts" read "this month" on the UTC clock. On the 1st, until 8 AM in Manila, an expense logged that morning showed in no month and "this month" was still the month before. The six months, this month, last month and "by supplier" now follow Manila's date.

Only the reading changed: no saved expense is touched. "Due soon" on the same screen already followed Manila.

SPEC IMPACT: None
