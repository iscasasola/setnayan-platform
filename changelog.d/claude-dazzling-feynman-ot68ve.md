## 2026-12-07 · feat(supplier-scan): the claim scanner is a full-screen camera, built to the approved drawing

The supplier's claim scanner (On the day › Live › Scanner) now opens the full-screen camera from the approved
drawing `supplier_scan_camera_2026-12-07_fable.html` (owner "Approve, no extras", 8 Dec · DECISION_LOG `622e1aae`).
Start scanning opens it; Done closes it back to the Scanner page. Look and layout only: every action, read,
offline-queue path, route and anchor is the shipped one.

**What a supplier sees now:**
- The Papic camera's warm-ink stage, with the service pill on top. One service is a plain pill; two or more open the service list. ⓘ opens one sheet that holds the Scanner words and the QR and NFC words.
- The yellow scan window from the guest tag scanner (one `ScanWindow`, now shared). It turns soft warn for Already claimed, Not a guest and Couldn't read.
- The answer chip, one step larger (15 px bold in a 40 px pill), with a grey "Checking…" ghost behind the load gate. The caption sits under the window. The count sits at the bottom.
- The low row:
  - the queue line ("No signal · N scans saved on this phone" → "Back online · N sent");
  - Your numbers, with a badge when a scan needs a look;
  - Done;
  - Read a tag / Stop tags where the phone reads NFC, with the NFC line under it.
- Needs a look lives at the top of the Your numbers sheet. The list is the shipped `NumbersList`, Ready included.
- No camera: a plain reason and Try again.
- Group session keeps its ✕ and shows the shot panel under the camera. Roaming keeps Finish and lays the shot over the camera (no Prints row, as drawn).
- A short phone (320×568) shrinks the window; the chip, window, caption and count never overlap.
- No extras: no typed code, no buzz, no beep.

**Where:**
- `supplier-scan/supplier-scan-camera.tsx` (new)
- `supplier-scan/scan-lines.tsx` (new: the queue line, Needs a look and the ⓘ words, written once for the page and the camera)
- `ScanWindow` in `app/papic/guest/_components/tag-scanner-overlay.tsx`
- The camera styles in `papic-challenges.css` § "THE SUPPLIER CLAIM SCANNER WEARS THIS CAMERA". The Live route now imports it (`the-camera-stylesheet-rides-the-route.test.ts`).
- Guard: `supplier-scan/the-scanner-is-the-camera.test.ts`, checked with sabotage.
- Lab: `/dev/supplier-lab?s=event-hub&view=scanner&cam=1` (flags `checking`, `offline`, `sent`, `listening`, `iphone`, `nocam`, `page`).

SPEC IMPACT: None. This builds the approved drawing. Not built: the 7 Dec Group/Roaming words ("Added", Next group), which are a function change and not part of this drawing's look.

**Review fixes (8 Dec):**
- The camera light can no longer stay on. Closing the camera (Done, ✕, Finish or Back) while it is still opening now wins: the late camera is turned off and the scanner stays closed. Start scanning again opens one camera, never two, and the picture is live, not black. The fix is in the shared `useLiveQrScan` (`openCamera` / `closeCamera`, a generation check after each wait), so the guest door's Scan QR and Find a seat get it too. Guard: `lib/use-live-qr-scan.test.ts`, red on the old code.
- No phantom second claim. A re-render with the same answer (the queue sending, going online, a refresh) no longer replays the ✓ pulse and chip or says the answer twice to a screen reader: the words are one object per answer (`useScanWords` in `scan-lines.tsx`). Guard: test 10 in `the-scanner-is-the-camera.test.ts`, red on the old code.
- The full-screen camera is a modal dialog: focus moves onto it, Tab stays in it, Escape closes it as Done does, and focus returns to Start scanning. It uses the shared `useModalA11y`. Nothing new is drawn.

**Second review fixes (8 Dec):**
- A failed count read no longer looks like an empty camera. With one guest, the row above Done says "The count couldn't load. Scans still go through." and offers Try again. In Group session and Roaming, where New shot would be, it says "The count couldn't load, so New shot can't start yet." and offers Try again. The page offers the same Try again. Try again reads the page once more (`router.refresh`, marked `retry`). Guard: test 12.
- Switching service with the camera open now reads the guest still in frame again, for the new service, at once. The shared `useLiveQrScan` gains `forget()` (`forgetLastCode`; the frame check is now `answerCode`). The scanner runs it after each switch is drawn. The camera stays open and the generation check is untouched. Guards: `use-live-qr-scan.test.ts` 6–7 and test 13.
- Your numbers is held once (`useScanNumbers` in `your-numbers.tsx`). The page's list and the camera's sheet draw the same rows, so a Ready tapped in the camera shows on the page when the camera closes. Nothing is read twice. Guard: test 14.

**Follow-up (CI, 9 Dec):** the camera floats as the ONE full screen. `RiseScreen` gains a head-less `bare` form (a whole tool that draws its own top and leaves through `useRiseClose`). The camera mounts inside it instead of hand-building a `role="dialog"` layer (`lint:one-pop-up`, switched on 8 Dec). The screen now brings the pop layer, the bars away, the focus trap, Escape and the phone's Back. It also gives the camera the house "zoom" rise. Scans, counts, the queue, reads and offline behaviour are unchanged.
