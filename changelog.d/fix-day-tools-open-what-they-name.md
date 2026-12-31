## 2026-12-31 · fix(supplier-hub): each event-day tool opens itself, and counts add up

- On the live event page, each tool that is switched on opens its own tool for that event. "Review QR" has its row, and the issues log is drawn on the page.
- Two phones counting the same row add up; neither writes over the other. A count pressed just before leaving the page is saved.
- A role without client pages gets no row that leads to one.

SPEC IMPACT: None.
