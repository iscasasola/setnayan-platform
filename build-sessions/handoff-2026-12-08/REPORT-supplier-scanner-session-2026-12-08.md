# Report — "Supplier QR Scanner online/offline" session (7–8 Dec 2026)

This report is for the controller (session name: Setnayan controller setup), so the work can carry over safely to the new account. Every fact below was re-measured on 8 Dec.

## 1. Shipped and live
**PR #8839: the supplier claim scanner now works offline.**
- Merged 2026-12-06T20:19Z as merge commit `3a0c149`.
- It is live: `/api/health` reports `c2b883d`, and `3a0c149` is an ancestor of that commit.
- All 32 CI checks passed. Its worktree has been removed.

What it does:
- With no signal, a scan is saved on the phone. The scanner says "✓ Saved on this phone · N waiting".
- When the signal returns, the saved scans are sent by the shipped offline daemon, as the new service `supplier_scan`.
- A scan that comes back already claimed or refused shows up in a "Needs a look" list on the phone.
- The scanner page is now one of the supplier's saved offline pages.
- The buttons that need the server (Ready, New shot, Done) turn grey while the phone is offline.

Files and checks:
- New guard: `lib/offline/the-supplier-scanner-keeps-scans-offline.test.ts`.
- Lab frames: `/dev/supplier-lab?s=event-hub&view=scanner&scan=two&answer=kept`, and the same URL with `answer=kept-again`.

Context found while checking production: the Check-in desk already worked offline. The hand-out (claim) scanner did not, and that was the gap #8839 closed.

**Not tested:** a real phone end to end (cut the network, scan, reconnect). It needs a supplier account with an event booked today and the scanner turned on.

## 2. ⚠ A clash waiting in an open PR
**PR #8765**, "feat(supplier offline) C/3: the phone", on branch `claude/supplier-offline-phone`:
- It is still OPEN.
- It touches the same 4 files as #8839: `lib/offline/db.ts`, `sync-daemon.ts`, `types.ts` and `public/sw.js`.
- Both PRs raise `DB_VERSION` to **3**, and `main` is now at 3. When #8765 is rebased, it **must use 4**. Its new store and #8839's `supplier_scan` store must both stay in `SERVICE_CODES`, `HANDLERS` and `ON_EVICT`.
- Its `sw.js` `OFFLINE_COPY_SHAPES` must keep the scanner-page shape: `…/live/<eventId>?view=scanner`.

## 3. Build needed: a drawing first (owner's choice)
The owner said: "you have our camera page. we want the scanner to perform and show its controls and make it similar to the camera page." He chose **draw it first**, and **on the new account**: Fable hit its limit here, and the limit resets on 10 Dec at 6am.

- **Brief:** `build-sessions/DRAW-BRIEF-supplier-scanner-camera-2026-12-07.md`. It is in the main checkout and not committed.
- **Output it names:** `prototypes/supplier_scan_camera_2026-12-07_fable.html`, in the specs corpus.
- **What exists:**
  - The camera's scanner, approved 5 Dec and live as `TagScannerOverlay`, with the `.pc-scan` styles.
  - The supplier scanner, which still uses the 3 Oct layout: a small video box inside the page.
- **The delta:** the supplier scanner opens full screen in the camera's look. Every function stays.
- **The order:** Fable draws it, the owner approves it, then Opus builds it exactly as drawn.
- **Possible overlap to check before drawing:** the cloud session "Draw Group session vs Roaming scanner frames" [b3fc53].

## 4. Open questions for the owner
None, apart from approving the drawing once it exists.
