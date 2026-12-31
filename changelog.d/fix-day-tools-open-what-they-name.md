## 2026-12-31 · fix(supplier-hub): each event-day tool opens itself, and counts add up

- On the live event page, each tool that is switched on opens its own tool for that event. The shot list, the code guests scan to rate the shop and the issues log are drawn on the page.
- Two phones counting the same row add up; neither writes over the other. A count pressed just before leaving the page is saved.
- Everybody who works the event sees the tools the shop switched on for it.
- When no answer comes to a count, the number is read again before it is shown as saved.
- Reset on the shot list can be undone, with its ticks.
- A role without client pages gets no row that leads to one.

SPEC IMPACT: None.
