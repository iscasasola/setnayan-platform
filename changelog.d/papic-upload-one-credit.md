## 2026-12-14 · fix(papic): a photo added from a phone costs 1 credit, the same as a camera shot

Owner ruling, 14 Dec 2026: a photo a guest adds from their own phone's gallery ("Add from your phone") costs 1 credit per photo, the same as a camera shot.

- `PAPIC_UPLOAD_MULTIPLIER` is now 1 (`lib/papic-cameras-pure.ts`). `papicCaptureCost(…, 'upload')` returns the camera price, so an added photo costs what a camera photo costs and an added clip costs what a camera snippet of the same length costs. Both charging seams (the guest-capture route, the `/api/upload` presign floor and `recordSeatCapture`) move together, because they already priced through that one function.
- Every price people see moves with it, because each is worked out from the same function: the guest's Add from your phone sheet, the host's Add photos sheet (its line and ⓘ, which now says "the same as the camera"), the "Photos from guests' phones" setting, the uploads banners and setting, and the two Help answers. The words "the same as one they add themselves" now read "the same as a shot from your camera".
- The countdown photo exception (`PAPIC_COUNTDOWN_PHOTO_COST`, `papicCountdownPrice`, the 60-photo cap) is unchanged. At ×1 both prices are 1, so the cap charges nothing extra today.
- A supplier's imported album video stays at "x3 of the video" (owner 2026-11-14, a separate ruling). It now has its own `PAPIC_SUPPLIER_IMPORT_VIDEO_MULTIPLIER` = 3 instead of borrowing the couple's upload multiplier.
- 🔒 New pin in `lib/papic-phone-uploads.test.ts`: "an uploaded photo costs the same as a camera photo". The ×3 pins were updated in `the-sheet-and-the-server-share-one-ladder.test.ts`, `countdown-video-credits.test.ts`, `a-hosts-live-shot-costs-the-camera-price.test.ts`, `the-w2-re-walk-holds.test.ts` and `album-video-cost.test.ts`.

Not changed: the event-day-only rule for phone uploads.

SPEC IMPACT: supersedes DECISION_LOG 2026-11-13 upload price ×3 → ×1 (owner 14 Dec 2026)
