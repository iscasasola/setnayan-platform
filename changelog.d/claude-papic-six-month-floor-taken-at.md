## 2026-12-13 · feat(papic): cameras open at most 6 months ahead; every photo dated and albumed by day

Two owner rulings, 13 Dec 2026. HOLD: merges after the 18 Dec cale-ice wedding.

- **The six-month floor (one resolver).** `papicCaptureFloor` (`lib/papic-window.ts`) is the event date minus six calendar months, at 00:00 Manila (31 Aug → 28/29 Feb). It is built on the shipped `earliestCaptureDate`.
  - The guest gate (`guestCaptureGate`) holds "On — everyone, now" until the floor, and says which day it opens (`opensDay`).
  - The guest lane's chapter path asks the floor before a chapter can open a camera (`floorRefusal`).
  - A stored window start earlier than the floor reads as the floor (`resolveStoredWindow`).
  - The host line on Memories reads "Cameras can open from {date}, 6 months before your event. Older photos? Add them in Memories." (`papicFloorLine`; the date is computed). The guest pages say the floor day (`guestGateWords`).
  - **Adding by hand is never held back by the window start** (`seatWindowRefusal`, asked by both `/api/upload` and `recordSeatCapture`). Before this, a host's Memories "Add photos" was refused (`capture_not_started`) until the window opened, because the Uploads camera carries the window start. The window end still closes it, as before.
- **Every photo carries the date it was taken.** Migration `20271386614890_taken_at_dates_every_photo.sql` adds `taken_at` + `taken_at_source` (shutter · exif · file_modified · uploaded) on `papic_photos`, `papic_guest_captures` and `vendor_papic_captures`.
  - An insert trigger fills them from `captured_at`. A second trigger keeps them as stored on any update made as `authenticated` or `anon`.
  - Existing rows are backfilled from `captured_at`: the shutter where it was known, otherwise the upload minute (= `created_at`), marked honestly.
  - No writer function changed. `captured_at` (the story minute) is untouched.
  - A host's hand-added file: the phone reads its EXIF / video creation time (`readTakenAt`), else its lastModified (`takenAtClaim`). `recordSeatCapture` judges and writes it (`judgedTakenAtClaim`, `writeHandAddedTakenAt`). With none, the server reads the stored original's EXIF before the fidelity step re-encodes it (`takenAtFromStoredOriginal`, a ranged GET). With nothing, the date is the upload minute.
  - A guest phone upload is marked `exif` in the write that marks it a phone upload.
- **The album by day.** `albumDays` (`lib/memories-days.ts`) is the one reader. Memories' default view draws day sections, earliest first, e.g. "13 Dec · Bridal shower" (the day's first top-level program item, `programDayLabels`), else the date. Undated photos wait in a last "No date" section; Event Hub files keep their own section. "Follow the moments in order" is unchanged. The setting's Off line now reads "Off · by the day each was taken".
- **Tests:** `lib/papic-six-month-floor.test.ts` (Manila boundary, month-end edges, cale-ice unchanged, route wiring; sabotage seen red), `lib/photo-taken-at.test.ts` (a real JPEG fixture with EXIF, `lib/fixtures/photo-taken-at.fixture.jpg`), `lib/memories-days.test.ts`, `tests/db/every-photo-carries-its-taken-date.db.test.ts`.
- **Lab:** `/dev/bar-lab/dashboard/ev-lab/memories` (day sections) · `?floor=1` (the host line).

SPEC IMPACT: Two DECISION_LOG rows, 2026-12-13 ("PAPIC RUNS AT MOST SIX MONTHS BEFORE THE EVENT" · "EVERY PHOTO CARRIES THE DATE IT WAS TAKEN"), in the specs corpus.
