//! Saving a file the web page made (bug, owner 14 Dec 2026: *"save excel is not
//! working"* in the Mac app).
//!
//! The app loads https://www.setnayan.com in WKWebView / WebView2. Every save on
//! the site (Save as Excel, every Prints PDF, QR codes …) ends in an object-URL
//! `<a download>` click, and this app had no download handling, so the click did
//! nothing and the page still said it was sent. Now the page, when it is inside
//! this app, hands the file to `save_download` instead (web side:
//! `apps/web/lib/desktop-save.ts`), and the answer tells it whether the file is
//! really on disk.
//!
//! WHY A COMMAND AND NOT `WebviewWindowBuilder::on_download`: a download handler
//! would catch plain https downloads too, but (1) the window is built from
//! `tauri.conf.json`, so a handler means rebuilding window creation in Rust, on a
//! platform this repo cannot run in CI; (2) whether WKWebView and WebView2 hand a
//! `blob:` object URL to the handler, and with what name, differs by OS version,
//! and nothing here could prove it; and (3) a download handler answers the OS,
//! not the page, so the page would still have no way to know the file landed and
//! would go on saying "sent" when it was not. The command is deterministic on
//! both platforms and returns success or a reason to the page that asked.
//!
//! WHAT IT CAN DO: write ONE new file into the user's Downloads folder (resolved
//! here; the page never names a folder) and reveal it in Finder / Explorer.
//! Everything about the name, the size cap and never overwriting lives in
//! `crates/save-file`, tested in CI. It returns only the file NAME, never the
//! full path: the page has no business learning the user's home folder.

use setnayan_save_file::{decode_file, save_into, SaveError};
use tauri::{AppHandle, Manager, Runtime};

/// `name`: the file name the page chose ("Guest-list-2026-12-14.csv"); scrubbed
/// by `sanitize_file_name`. `data_base64`: the file's bytes, base64 (a
/// `data:…;base64,` URL is accepted too). Resolves to the name actually written
/// ("Guest-list-2026-12-14 (2).csv"); rejects with one stable code:
/// `bad_data` · `empty` · `too_large` · `no_downloads_folder` · `no_free_name` ·
/// `write_failed`.
#[tauri::command]
pub async fn save_download<R: Runtime>(
    app: AppHandle<R>,
    name: String,
    data_base64: String,
) -> Result<String, String> {
    let dir = app
        .path()
        .download_dir()
        .map_err(|_| "no_downloads_folder".to_string())?;
    // Decode and write off the async runtime's worker: a 100 MB file is real work.
    let path = tauri::async_runtime::spawn_blocking(move || -> Result<_, SaveError> {
        let bytes = decode_file(&data_base64)?;
        save_into(&dir, &name, &bytes)
    })
    .await
    .map_err(|_| "write_failed".to_string())?
    .map_err(|e| {
        if let SaveError::Io(io) = &e {
            eprintln!("[save-download] write failed: {io}");
        }
        e.code().to_string()
    })?;

    let written = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    // Show it, the way a browser's download bar would. Finder / Explorer is UI,
    // so it runs on the main thread; a reveal that fails does not unsave the file.
    let reveal = path.clone();
    let _ = app.run_on_main_thread(move || {
        if let Err(e) = tauri_plugin_opener::reveal_item_in_dir(&reveal) {
            eprintln!("[save-download] saved, but could not show it: {e}");
        }
    });
    Ok(written)
}
