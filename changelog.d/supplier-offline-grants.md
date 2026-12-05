## 2026-12-05 · fix(supplier offline): the offline stamps on a schedule entry are written only by the engine

Owner, 5 Dec ("Tighten it"), a follow-up to #8284. The supplier offline engine added nine columns to the shipped schedule tables, and they inherited the tables' browser write access: `vendor_calendar_blocks` (`version`, `created_by`, `updated_by`, `made_offline`, `phone_time`, `offline_code_id`, `offline_item_id`) and `vendor_calendar_day_states` (`version`, `updated_by`).

- A browser session (anon or signed in) can no longer INSERT or UPDATE those nine columns, so a supplier cannot hand-set an entry's "made offline" stamp, phone time, offline code or queue id, author or version. The engine writes them through its own doors, the version trigger stamps edits, and the column defaults fill a new entry.
- Every other column keeps exactly the browser access it had. SELECT and DELETE are unchanged. This is a narrowing of the exposure surface.
- Migration `20271378836744_offline_stamps_are_written_only_by_the_engine.sql`; PGlite test `tests/db/a-browser-cannot-stamp-an-offline-entry.db.test.ts`.

SPEC IMPACT: None. Security hardening of a shipped engine; no product decision changed.
