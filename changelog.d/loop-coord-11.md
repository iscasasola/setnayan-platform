## 2026-12-30 · fix(home-lab): the lab follows its typed event — a wake names its day, a coordinator's access ends after that event

Lab-only (walkthrough round 11). `/dev/home-lab?type=wake` still counted down ("59 days to go"); the real page has named the day since #9472. The lab's `homeFacts` call now passes `solemnWord`, as `composeEventToday` does, so it reads "28 Feb · the wake". With `?as=coordinator&type=…`, "Your access" read "until Dec 25, 2026", the wedding fixture's day plus 7. `labYourAccessRows` now takes the typed event's day ("until Mar 7, 2027"); without `?type=` it keeps 18 Dec.

SPEC IMPACT: None.
