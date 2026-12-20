## 2026-12-20 · fix(couple): the couple-side walk, round 2 — the hosts' clock is Manila's on the phone too

Owner, 20 Dec 2026: "yes keep going… you do not ask decisions from me." Under that word, Ship decided hosts see Manila time everywhere. Round 1 fixed the stamps a server page drew in UTC. This round read the formatters the hosts' own browser runs, and drew the couple labs at 390 and 1440.

- **One clock for an instant.** A check-in time, a souvenir claim, a day-of broadcast, "saved" and a kept draft on the seating plan, "written" on the after-the-day scenes, "Last saved" on the mood board, "Confirmed" on a handover and "Agreed … on" on the reception design were said in whatever zone the browser was in (and in UTC on the first paint). They now go through `lib/manila-clock.ts` (`manilaTime`, `manilaDay`, `manilaStamp`).
- **A date read as an instant.** The website editor's "When" and "Invitation day", the seating print pack, the caterer's sheet and the cancelled-booking notice read a bare date with `new Date(iso)` — the day before for anyone west of UTC. They name Manila.
- **"Today" in a form.** The budget sheet, the supplier fact sheets, a new schedule chapter, a new preparation item and the booking fold default to Manila's day, not the phone's.
- **Home's "Dates coming up" chip** says the Manila day of a real instant. The schedule rows beside it keep reading a chapter's stored wall clock in UTC, now by name (`shortWallDate`) — a chapter's `start_at` is the venue's clock inside a UTC column, and Manila there would move every evening chapter to the next day.
- **Left alone on purpose:** a calendar day built from its parts (the countdown card, due words, date picker) carries no zone and is right everywhere.
- **Dead code removed:** `lib/wedding-essentials.ts` (nothing drew it; one of its buttons pointed at `/dashboard/{event}/settings`, which does not exist) and the three tests that read only it.
- Guard: `lib/the-hosts-clock-is-manilas.test.ts` (new, 7) — includes a sweep: no file under `app/dashboard` formats a clock time without naming a zone.
- No migration. No new server action. No email. No money rule, price or legal text changed.

SPEC IMPACT: None
