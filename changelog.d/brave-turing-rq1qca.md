## 2026-12-06 · feat(countdown video): the page, the photos and the Event Ultra gate (Event Ultra, PR 1 of 3)

The owner approved the Event Ultra countdown video on 7 Dec 2026 (planning session, every rule final): a 5-minute photo countdown the venue screen plays before the couple's entrance. This PR is the page, its schema and its gate. It sits on the renderer PR, which must merge first; the next PR makes and sends the MP4.

- **Who:** Event Ultra only, through the shipped `eventUltraActive`. No new SKU, price or flag.
  - Any other event sees the 🔒 lock: Problem → Solution → a still of its own photos → the Event Ultra price from the catalogue → one button to the plan screen.
  - A price that cannot be read says "Couldn't read the price".
- **When:** `lib/countdown-video-window.ts`, pure.
  - It opens one calendar month before the event date in Manila, clamped to the shorter month, and follows the date if it moves.
  - Before then the page says "Opens on …" and shows a still.
  - A date that is only a month or a year asks for a day first.
  - After the event's last day the page says the day has passed.
- **Photos:** `lib/countdown-video-photos.ts`, pure.
  - 60 are asked for. The grid starts with the Event Hub's photos and the Story gallery's.
  - Order is date taken, oldest first. A drag moves a photo, after which the order is the couple's own; "Sort by date taken" brings the date order back.
  - Never twice, never past 60, and only this event's photos.
  - A video can be made from 30. With fewer than 60 the photos play again, in order.
- **Adding photos:** the shipped `FileUpload`, many at once, shrunk on the device to about 1600 px. Two new opt-in props:
  - `compressMaxEdge`;
  - `handOff`, which hands each landed photo and its raw file to the host's grid, so its date taken is read before the photo is shrunk.

  Every other caller is unchanged.
- **Setup:** one screen shape per video (`PickMenu`: Wide 16:9 · Classic 4:3 · Tall 9:16) and an optional line above the clock, with no default words.
  - Every change saves itself. A refusal says why, with Try again.
- **The still:** painted by the renderer's own painter, so the page and the MP4 match. It shows the clock, the last 10 seconds or the names.
- **Schema:** `event_countdown_videos`, one row per event.
  - RLS on at create: hosts read and write their own row; admin reads.
  - Column grants limit the couple to their own columns. The finished-file columns are service-role only, for the next PR.
- **One route, no server action:** `POST /api/countdown-video/[eventId]` (op `save`).
  - Same-origin JSON only. It checks the host, Event Ultra, the open window and this event's photos.
  - The server-action budget is at its ceiling, and the next PR folds its writes into this same route.
- **Door:** a fifth button, **Countdown**, on Memories' keepsake row after Thank You. It is never dimmed, because the page answers every state itself.
- **Guards:** `lib/countdown-video-window.test.ts` holds the month, the window, the last day, the photo rules and the save's checks. Two of them were sabotaged red and restored. `the-keepsakes-are-a-row.test.ts` is updated on purpose for the fifth door.

SPEC IMPACT: New owner rule set (7 Dec 2026, the Event Ultra countdown video). The corpus has no row yet: this PR's body carries the drafted DECISION_LOG row for the controller to land in `iscasasola/Setnayan-specs`, and the Event Ultra list in `lib/event-ultra.ts` gains item 7.
