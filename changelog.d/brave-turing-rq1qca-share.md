## 2026-12-06 · feat(countdown video): make it, keep it until the day ends, download it, send it to the lights-and-sounds supplier (Event Ultra, PR 3 of 3)

The owner approved the Event Ultra countdown video on 7 Dec 2026 (planning session, every rule final). PR 2 is the renderer and PR 1 is the page. This PR makes the finished file real: making it, storing it, handing it over, and deleting it.

- **Make the video** (`countdown-render.tsx`, the last block of the maker at `/dashboard/[eventId]/memories/countdown`).
  - The MP4 is made in the couple's browser by the same painter as the still (`renderPaintedVideo`: WebCodecs H.264, silent, the countdown's own 5-minute cap).
  - The browser is asked first (`canPaintMp4`). One that cannot write H.264 reads "Open this on a laptop in Chrome". There is no webm fallback. A laptop is recommended on screen.
  - A progress ring (the shipped `UploadRing`) and a Stop. Every failure says why, with Try again.
- **Kept until the event day ends** (Manila; it follows the date if it moves).
  - The file sits in the PRIVATE `setnayan-thread-files` bucket under `events/<event_id>/countdown-video/<uuid>.mp4`.
  - Upload is one signed PUT (`op: presign`). The server then HEADs the object itself, checking its real size (≤ 250 MB) and that it is `video/mp4`, and only then records it (`op: finalize`, service role). Making it again replaces the old file through the pinned delete.
  - **Deletion:** a new cron-free job `countdown-video-sweep` (hourly claim through `runClaimedJob`, carried by the admin layout's and the home page's `after()`). It deletes through `cleanupDelete` + the new `countdownVideoScope` (the event's own folder only), confirms with a HEAD 404, then clears the row. The decision is the pure `planCountdownSweep`.
- **Download and send.**
  - One guarded door, `GET /api/countdown-video/[eventId]`. It lets in a host of the event, or a member (owner/admin) of a shop the couple sent it to that is still booked. It refuses once the event day has ended. It answers with a 10-minute signed link through the private signer and the new `countdownVideoPolicy` (the event's own folder only).
  - The couple's own Download is a link signed when the page is read (1 hour), opened by the shipped `OpenFileLink` (in the app: the in-app sheet with Done and Share).
  - "Send" lists only the event's BOOKED lights-and-sounds suppliers on Setnayan (`BOOKED_EVENT_VENDOR_STATUSES`; `lights_and_sound` / `lights_sound`). It posts the link into the couple's chat with that shop through the shipped `sendChatMessageCore`, which also notifies the shop. The supplier's link dies with the file.
- **Reminder:** one in-app notice, `countdown_video_expiring` ("Download your countdown video"), from the day before the last day. It is in-app only because the email allowlist is frozen. It needs a migration that adds the enum value.
- **Guards:**
  - `lib/countdown-video-file.test.ts`: the key door, the delete day, the reminder day, the lights-and-sounds match. Sabotaged red twice and restored.
  - The cron-free job lists (admin, home, registry) and the pinned-delete scope tests are extended.

- **Review fixes (controller review, 9 Dec 2026):**
  - The sweep lists R2 and judges each event's whole `countdown-video/` folder: a deleted event's files, a closed event's files, and strays (never finalized, a failed replace, over a day old) all go. It reads only the events that hold files.
  - The 1-credit countdown price is checked on the server at the presign AND at the record step: the window must be open and the event under 60 countdown-priced photos. A failed read refuses.
  - Upload, finalize, replace, send and download are the couple's (or an admin's), the same line as the table's RLS. Coordinators and delegates are refused with a plain sentence.
  - An event that no longer has a set day closes the file: the supplier door refuses and the sweep deletes it.
SPEC IMPACT: new product rule set by the owner 7 Dec 2026 (Event Ultra countdown video). PR 1 carries the drafted DECISION_LOG row. This PR adds no rule beyond it, only the builder's calls listed in its STATUS comment (250 MB cap, reminder from the day before, supplier team roles owner/admin).
