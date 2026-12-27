## 2026-12-27 · fix(bookings): a payment plan counts what was paid on its package

"Mark payment cleared" now counts a payment that was logged on a line of a booked package, as the page beside it does. A payment on such a line pays the package's plan down in order; "Not received" counts nothing. Without such a payment nothing changes.

SPEC IMPACT: None
