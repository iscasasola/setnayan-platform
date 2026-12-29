## 2026-12-30 · fix(schedule): a chapter with no time yet is never what starts next, and never what runs late

- On the day, the host's Schedule said "Up next · 12:00 AM" for a chapter with no time, and its button started that chapter in place of the ceremony. The header now leaves it out, as the supplier's page already did.
- "Running late" counted from the same chapter, so "Shift the day" stayed grey until another was picked. It now offers only chapters with a time.
- Database: "next" could light an untimed chapter that no screen then showed. `advance_schedule_block` passes over it and the moments in it.
- The whole-event walk now keeps an untimed chapter all day, adds and deletes a chapter from both sides, and closes and opens the coordinator's access.
- A supplier's gift that opens by itself now waits until the couple has closed whatever they have open. It used to drop over Event settings while they were using it.
- A gift that is still wrapped now closes with Escape, takes the focus, and keeps the page behind it still. It did none of these until it was opened.

SPEC IMPACT: None
