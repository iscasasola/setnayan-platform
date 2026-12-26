## 2026-12-26 · fix(event hub): on The Day the host gets the Details tab whenever their guest does

Follow-up to 15 Dec ("the host's bottom bar is never shorter than their guest's"). On The Day the Details tab is drawn when that reader's Welcome has something in it. The host's page used the stranger's rule for that: public reminders only, no walking order, no venue. So a Day whose Details held a "guests only" reminder, the walking order or the venue gave the guest a Details tab and the host none.

- The host reading their own page (`viewerIsHost && !isEditorCanvas`) now gets, on The Day's Welcome, their own reminders even when set to "guests only", the walking order and the one venue with directions, as a guest does. A stranger keeps the anonymous rule.
- What makes the tab is drawn on it: the walk and the venue are drawn in the host's Welcome, and the walk is drawn once (it leaves its place under Details when it is on Welcome, as it does for a guest).
- The guest's own look stays a guest's: the host has no role to dress by on this page.
- Guard: `app/[slug]/_lib/the-host-sees-every-tab-a-guest-sees.test.ts` (sabotaged once: red).

SPEC IMPACT: None. Applies the owner's 15 Dec ruling "the couple is never shown less than their guest" to the day's Details tab.
