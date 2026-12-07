# Papic: shots keep sending after the guest leaves the app (next app version, after 1.0.1)

> Owner, 7 Dec 2026: "For the next". It is planned, not built. It waits on the master plan's "plan finalized, then build" rule.
> Re-measure every line before building: a plan is not evidence.

## Why

Papic saves each shot on the phone first, then sends it. Since #8832 (live 7 Dec, `ef49658`), sending also runs on the Event Hub and the couple dashboard, not just the camera. But it stops the moment the guest leaves the app, locks the phone or closes Safari, because iOS freezes the web page. The shots are safe and send the next time a Setnayan event page is open, so at a wedding they can sit unsent for hours.

- **Website / PWA:** this cannot be fixed. iOS gives websites no background upload. Out of scope.
- **The iPhone app** (Capacitor 8, `apps/mobile`, `com.setnayan.app`) can, through native code. Android (`@capacitor/android`) gets the same interface.

## What exists (RULE 0)

- Queue and sender: `apps/web/lib/papic-upload/*` (IndexedDB queue, `replayer.ts`, `papicUploader()`), and `app/papic/_components/papic-sender.tsx` since #8832.
- Lanes:
  - seat lane: sign → presigned R2 PUT → record (`/api/papic/seat-capture`);
  - guest lane: `/api/papic/guest-capture`.
- The native plugin pattern to copy: `apps/mobile/ios/App/App/SetnayanAuthPlugin.swift` and `SetnayanStorePlugin.swift`, registered in `SetnayanBridgeViewController.swift`.
- The app shell loads the live site (`server.url`), so the web half ships with a normal web release; only the native half needs Apple review.

## The plan: two levels, one app version

### Level 1 · finish what is in flight (small)
When the app goes to the background, the native side asks iOS for extra time (`beginBackgroundTask`, about 30 s) and keeps the web view's current sends alive. On Android, a short foreground-safe job.
- Covers the common case: the guest takes shots, then switches to Messenger at once.

### Level 2 · hand finished shots to the phone's own uploader
A new native plugin, `SetnayanBackgroundSend`:
- **iOS:** a background `URLSession` (`URLSessionConfiguration.background`). iOS uploads the file even while the app is suspended, and retries on its own.
- **Android:** WorkManager.

The web side changes like this:
1. Once a shot is fully PREPARED (pieces, poster and face vectors done), the replayer asks its lane for the signed upload URL as today, then gives the plugin the file plus that URL, instead of PUTting it itself. Only when running inside the app; the website keeps today's path.
2. The plugin writes the file to the app's own storage, starts the background upload, and reports back on success or failure.
3. **The record step.** After the PUT, the server must still record the shot. There are two options; pick one in the plan review:
   - **(a)** Record on the next app open: the sender sees "uploaded, not recorded" and calls `record`. Simple, but the shot isn't in the gallery until the app is opened.
   - **(b)** The server records when the file lands: an R2 event notification or a short sweep of signed-but-unrecorded intents (`papic_upload_intents`). The shot appears without the app. More work, and it needs a server change. **This is the recommendation**, since "send in the background" means little if the wall doesn't see the shot.

### Limits (say these plainly in the build)
- A shot that isn't prepared yet (the face pass runs on the phone, in the web page) cannot go in the background. It waits for the app to open. Level 1 usually gives it time to finish.
- The guest lane today posts to `/api/papic/guest-capture`, not a presigned PUT. Level 2 needs that lane to sign a PUT too, or Level 2 covers seat holders only at first. Check which in the plan review.
- iOS decides when background uploads run (sooner on Wi-Fi and power). It does not happen instantly.
- No new copy unless needed: the existing chip and hub line already say "Sending" and "All saved".

## Order and gates

1. A plan review (an Opus session, read-only) confirms the guest-lane question and the record-step choice (a)/(b), against the code.
2. The owner OKs the plan, including any server change for (b).
3. Build: one native plus web PR, shipped alone.
   - The web half is safe to release before the app update: it does nothing without the plugin.
   - The native half goes into the next app version after 1.0.1, with Android in the same release where the Play Store lane allows.
4. Test on a real iPhone: take 5 shots, switch apps at once, lock the phone for 2 minutes, then check that the shots are on the wall (b) or arrive on the next open (a).
