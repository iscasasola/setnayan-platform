## 2026-12-27 · fix(seat): the seat pass counts changes from when the page began

- The seat pass compares later changes with the moment its page began, as Find your seat does, so an arrival recorded while the page is drawn is shown at the next check.
- Only `/seat` mounts `PulsedLiveRefresher`; the component now asks every page for that moment.
- The generated admin lists no longer carry a commit in their header, so two branches with the same list no longer clash.
- A guest with no table yet is no longer told “You’re at your table” on the seat pass; the page says the seat is being arranged.
- “Your table” on Me no longer points to “your ticket in Me”, the page it is already on.
