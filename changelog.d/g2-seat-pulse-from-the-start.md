## 2026-12-27 · fix(seat): the seat pass counts changes from when the page began

- The seat pass compares later changes with the moment its page began, as Find your seat does, so an arrival recorded while the page is drawn is shown at the next check.
- Only `/seat` mounts `PulsedLiveRefresher`; the component now asks every page for that moment.
