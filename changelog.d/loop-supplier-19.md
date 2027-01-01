## 2026-12-30 · fix(supplier): supplier tools for every kind of booking say "event", not "wedding"

Walkthrough round 19 (a code scan). Lines that a shop reads on any booking said "wedding":
- **The Lines library:** five lines, such as "Every line you write on a wedding…" and "Blanks filled per wedding".
- **The booth poster and booth studio cards** on one booking: "for *this* wedding".
- **The website's past-work line:** "Weddings you worked on".

They say "event" now.

SPEC IMPACT: None.
