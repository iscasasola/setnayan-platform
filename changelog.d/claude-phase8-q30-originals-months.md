## 2026-12-13 · feat(phase 8 · host 2 · Q30): Memories says how long THIS event's originals are kept (migration)

Owner question 30 (8 Dec): "Memories says “3 months after the event we keep the 720p copy”. The rule is 3, 6 or 12 months by plan. Read the months from the plan?" Yes. The controller gave the go for the migration on 13 Dec.

- **Migration `_papic_event_fullres_extra_keep_days`**
  - It adds `papic_event_fullres_extra_keep_days(event)`: the extra days an event's plan holds its originals, from a paid order, a line of a paid bill, or a supplier's gift. An admin comp adds nothing.
  - `papic_events_past_fullres_clock` now calls it, with the same signature, result and grants, so the term exists once.
  - Both are server-only.
- **`readOriginalsKeptMonths`** (`lib/papic-originals-kept.server.ts`) is the one reader. A failed read returns null and the screen says so.
- **Memories ⚙** ("Keep full resolution") and **Download all** now say 3, 6 or 12 months from this event's own hold, never a typed "3 months".
- **Guards:**
  - `tests/db/memories-says-how-long-originals-are-kept.db.test.ts`: the term agrees with the clock for no plan, Ultra, Pro, refunded, pending and comp, and it is server-only. Checked by breaking it on purpose.
  - `lib/papic-originals-kept.test.ts`.
- **Not changed here:** the photo viewer's tips (`lib/memories-viewer.ts`) and the reminder emails still say 3 months. Each would need the same read where it is drawn or sent.

SPEC IMPACT: None
