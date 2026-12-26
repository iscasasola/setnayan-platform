## 2026-12-27 · fix(offline): a page saved for a no-signal venue opens whole, and never reloads itself

- "Saved for offline" is said only when everything the page starts with is on the phone, the files that arrive after it included. The page names the files it has loaded, the worker (`public/sw.js`) keeps each one and reads them back before it answers. A page whose files did not all arrive is not kept over the older, whole copy.
- With no signal a missing file never reloads a page. It is asked for again when a small request to `/health` really gets through (`lib/signal-back.ts`), because a venue's Wi-Fi with nothing behind it still says "connected". With signal a page reloads once per build by itself; after that it says "This page didn't load fully" with a button.
- A guest page that redraws itself (the live day, coming back after a while) first asks whether our server answers. Without an answer it stays as it is and redraws once when the signal is back; before, it was loaded again.
- A copy from an older build is saved again on the next open with signal, however fresh. A phone with no room left says so. A page from before an update asks to be loaded again.
- Small app-wide pieces (the clear button, the offline bar, the gift pop-up) no longer take a page down when their file is not on the phone. The 3D room says it needs a signal, in its own place.
- The check-in desk and the supplier's scanner keep the QR reader too, so Scan starts with no signal.
- The list of loaded files holds on a page with hundreds of pictures, a list too long to keep is never called saved, and when the phone's store is full the files a saved page needs go last.
