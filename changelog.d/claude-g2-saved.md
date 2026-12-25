## 2026-12-25 · fix(schedule): the schedule no longer draws itself twice on a slow phone

- The "Saved for offline" line on the couple's Schedule could go into the page before React had finished it, so on a slow phone React threw a mismatch (#418) and drew the page again. The line now waits until the page is up.

Guard: `lib/the-saved-mark-waits-for-its-slot.test.ts`.

SPEC IMPACT: None.
