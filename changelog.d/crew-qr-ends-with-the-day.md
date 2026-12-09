## 2026-12-09 · fix(crew): a crew QR ends when the day does (06:00 after the last day), and is never issued dead

B5 from the live walk (prod 9814061, 9 Dec), the twin of B1. A crew QR made 9 Dec 10:35 said "ends Dec 9, 12:00 AM". The trigger set `vendor_crew_codes.ends_at` to the midnight after the event's last day, Manila, so every crew phone (pass, run of show, scanner) dropped at 00:00, mid-reception.

- **Migration `20271382963784_crew_qr_ends_with_the_day.sql`** replaces only `vendor_crew_codes_derive_end()`.
  - The end is now 06:00 Manila the morning after the last day (`event_end_date`, else `event_date`). That is The Day's close on the one clock (`clockPartOpen(…, 'supplier_today')`), not a new window.
  - Making a code, or replacing its token, after that close is refused ("the event's day is over"). Any other update of an old row still passes, including an account's erasure setting `created_by` to NULL.
  - The codes already made for events still ahead are moved to the new end by a no-op UPDATE that re-fires the trigger.
- **App:**
  - `lib/crew-writes.ts` turns that refusal into plain words (`CREW_QR_DAY_OVER_WORDS`) instead of "only the owner or an admin can".
  - Hub › Crew and QR codes › Crew now draw the code's real end through one helper, `crewQrEndsWords`: "ends Dec 13, 6:00 AM" while ahead, "ended …" once passed.
- 🔒 **Tests:**
  - `tests/db/a-crew-qr-ends-with-the-day.db.test.ts` (4): a one-day event ends 06:00 the next day, with 00:30 still inside and 06:00 not; a two-day event ends 06:00 after day 2; no dead code is made or replaced; old rows still update; the migration's backfill moves an old midnight end. All 4 fail with the function change removed.
  - `lib/a-crew-qr-says-when-it-ends.test.ts` (3) holds the words and the refusal.
  - `crew-pass-sees-only-its-event.db.test.ts` now pins 06:00 instead of midnight.
- **Not covered:** the zone is Manila, as before, since the database has no venue lookup. Moving an event's date still does not re-derive an existing code until it is next written; that is unchanged.

SPEC IMPACT: None. This applies the existing one-clock rule (The Day runs 06:00 to 06:00) to the crew QR.
