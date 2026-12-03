## 2026-12-03 · fix(front door): the free plan is named "Free Event" on the front page too

Owner, 3 Dec ("fix the Free Event label on the front page too"). The signed-out front page's Plans dropdown (`/`, `#plans`) named its first row "Free", and its single-plan label read "See the Free plan". Both now read from `FREE_EVENT_NAME` (`lib/event-plans.ts`, from #8718). The four levels now read the same here, on Today, on the plan screen and on `/pricing`: Free Event · Event Plus · Event Pro · Event Ultra.

The heading "Free to plan…", the "Free" badge on Plan it and the row's line "Free, not a trial." are kept. They describe the price, not the plan's name.

`the-plan-prices-come-from-the-list.test.ts` now pins "Free Event" in the rows and "See the Free Event plan". With the old name, it fails.

SPEC IMPACT: None. The DECISION_LOG row "OWNER — TODAY, PLANNED SIMPLY" names the levels.
