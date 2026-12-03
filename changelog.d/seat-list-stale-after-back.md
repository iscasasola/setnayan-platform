## 2026-12-04 · fix(seat plan): the List no longer shows the old seating after Seat here and closing the sheet

The table sheet closes through `history.back()` (`useBackCloses`). When that Back landed while a save was still out, Next dropped the refreshed page the server action sent back, and the List fell back to the seating from before the save. The seat was saved; the screen was stale. Reproduced on a no-database repro (the shipped `RiseScreen`, `useOptimistic`, a slow server action): stale for the whole watch, and correct with a no-history sheet. The editor's `runGated`, which every seat-plan write goes through, now notes a Back during a save and reads the page again once every save has answered.

SPEC IMPACT: None
