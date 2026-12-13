## 2026-12-08 · feat(countdown video): new countdown photos cost 1 Papic credit and land in the Papic library (Event Ultra)

The owner, on 7 Dec 2026: *"so these are 60 photos. which will be like 60 credits with render feature. since event ultra has papic credits, they can upload their photos safely."* Asked "1 credit or 3", the owner answered on 8 Dec: *"1 credit"*. That is a named exception to the 2026-10-26 ×3 upload rule, for the countdown only.

- **The price, in one place.** `PAPIC_COUNTDOWN_PHOTO_COST` (1) sits next to `PAPIC_UPLOAD_MULTIPLIER` in `lib/papic-cameras-pure.ts`, with the owner's words and the date.
  - The record prices a hand-added photo whose key is in the seat's `countdown/` folder at the countdown price, through `papicCountdownPrice`. The step comes after the shipped host split, which stays word for word, and it never raises a price (`Math.min`).
  - The presign prices that photo by the same source, only after it checked that the split is `'upload'`. Every other hand upload (Memories' Add photos) keeps ×3. A camera shot and a clip are never discounted.
- **The same atomic spend-and-row path.** No new meter.
  - The presign (`/api/upload`, `papicFor: 'countdown'`) takes only a host camera's hand-added photo. It checks Event Ultra and the open countdown window (`countdownUploadsOpen`), refuses with a code when the countdown is closed or unreadable, and puts the file in `papic/event-<id>/seat-<id>/countdown/`.
  - The record (`recordSeatCapture` → `papic_record_seat_capture`) spends the credit and writes the photo row together, or neither.
- **Uploads land in the event's Papic library** and are kept like any Papic photo; the countdown-only folder `events/<id>/countdown-photos` is retired.
  - The countdown list references library photos: `countdownRefAllowed` takes `papic/event-<id>/`.
  - Removing a photo from the countdown refunds nothing; the photo stays in the library. Making the video costs nothing.
- **The spend is said before anything is sent** (`countdown-upload.tsx`, `lib/countdown-video-credits.ts`). Example: "Adding 12 photos uses 12 of your 940 Papic credits."
  - If the balance is short, nothing is uploaded, and the page offers Memories' Get more credits door (Apple's sheet in the app, Event services on the web).
  - A balance that could not be read says "We couldn't check", never 0 and never free. The server still decides each photo.
  - The balance is the presign gate's own read (`papic_capture_points_available`, `readCountdownUploadSeat`), which never mints a camera.
- **Guards:** `lib/countdown-video-credits.test.ts` (6 tests), each sabotaged red once and restored.
  - A countdown upload spends exactly 1, and a library hand upload still spends 3. Only a hand-added countdown-folder photo is discounted.
  - The record uses the one countdown step, which never raises a price, and the presign checks the countdown.
  - The countdown door is the fourth capture recorder in `the-uploads-switch-is-real`. It goes through the same seat gate (`papicManualUploadsClosed`) on the presign and on the record.
  - The countdown door records only through `recordSeatCapture`, and a photo joins the list only after its record succeeds.
  - Free picks stay free, and the honest unread line.
  - `a-hosts-live-shot-costs-the-camera-price.test.ts` and `the-meter-is-the-only-door.test.ts` are unchanged and green.

SPEC IMPACT: the owner's price, 1 credit per countdown photo (not 3), 8 Dec 2026. The controller lands the DECISION_LOG row "COUNTDOWN VIDEO" → "1 credit, not 3 (8 Dec)".
