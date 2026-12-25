## 2026-12-25 · refactor(event page): the guests' live schedule reads the place on the server

- The guests' "Now · Up next" refresh was the last signed-out read that asked for a part's typed place. The lines are still read as a guest reads them; the place is now read apart, on the server, behind the same guests' fence.
- Nothing changes on screen: the same parts, the same times, and the place only when the venue is open.

SPEC IMPACT: None.
