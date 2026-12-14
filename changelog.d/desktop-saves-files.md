## 2026-12-14 · fix(desktop): Save as Excel, Prints PDFs and QR codes save in the Mac / Windows app

Owner, 14 Dec 2026, in the Mac app: *"save excel is not working"*.

- Cause: the desktop app shows the site in WKWebView / WebView2, which have no Downloads bar. Every save on the site ends in an object-URL `<a download>` click, and in the app that click did nothing, while the button still said "Sent to your downloads."
- The app now has a `save_download` command (`src-tauri/src/save_download.rs`): it writes the file as a NEW file into the Downloads folder ("name (2).csv" when the name is taken, never an overwrite), scrubs the name so it cannot leave that folder, refuses empty files and files over 100 MB, and shows the file in Finder / Explorer. Granted to setnayan.com only (`allow-save-download`). The rules live in `src-tauri/crates/save-file`, tested in CI's cargo step.
- The site (`lib/desktop-save.ts`): inside the app, `usePrintSave` (every Prints button, Save as Excel) and `saveFileToDevice` hand the file to that command and say "Saved to Downloads." only when the app says it is written. A refusal is a plain sentence; an app from before this fix says to quit and reopen it to update. Browsers and phones are unchanged.
- `isTauri` / `tauri` moved to `lib/desktop-shell.ts` (re-exported from `lib/desktop-oauth.ts`) so a save does not import the sign-in flow.
- Desktop version 0.0.1 → 0.0.2, so the app's updater installs the new build once `build-desktop` is run.
- 🔒 `lib/desktop-save.test.ts`, `src-tauri/crates/save-file` (13 tests).

SPEC IMPACT: None.
