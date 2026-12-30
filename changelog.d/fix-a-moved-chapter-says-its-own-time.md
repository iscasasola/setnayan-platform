## 2026-12-30 · fix(schedule): a moved chapter's line in the chat says its own time

- When a chapter a supplier works on is moved, the line in the chat now says the same clock as the Schedule: Dinner from 6:15 PM to 6:30 PM reads "6:15 PM → 6:30 PM". The day is named only when the day changes. Lines already written stay as they are.
- Database: migration `20271417500450_a_moved_chapter_says_its_own_time.sql` replaces one trigger function; no table, policy or grant changes.

SPEC IMPACT: None.
