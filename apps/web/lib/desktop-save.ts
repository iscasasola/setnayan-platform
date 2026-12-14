'use client';

/**
 * 💾 SAVING A FILE IN THE DESKTOP APP (bug, owner 14 Dec 2026, in the Mac app: *"save excel is not working"*).
 *
 * The desktop app (src-tauri) shows this site in WKWebView / WebView2, and those have no Downloads bar: the object-URL
 * `<a download>` click every save ends in did NOTHING there — Save as Excel, every Prints PDF, every QR — while the
 * button still said "Sent to your downloads." So inside the app the file goes to the app itself: the `save_download`
 * command (src-tauri/src/save_download.rs) writes it as a NEW file into the Downloads folder ("name (2).csv" when the
 * name is taken) and shows it in Finder / Explorer. Its answer is the truth: the written name, or a reason.
 *
 * 🔑 NEVER THE LOOK OF SUCCESS. A refusal is a sentence. An app from before this command existed answers "not found /
 * not allowed": that says "update the app", because its old download path saves nothing.
 *
 * Browsers and phones never reach this: `window.__TAURI__` exists only inside the desktop app (`isTauri`, the one
 * detector, lib/desktop-shell.ts). The bytes cross as ONE base64 string, the transport the encoder already uses
 * (src-tauri/crates/save-file/Cargo.toml says why).
 */

import { isTauri, tauri } from '@/lib/desktop-shell';

/** The Rust command (src-tauri/build.rs, capabilities/default.json `allow-save-download`). */
export const SAVE_DOWNLOAD_COMMAND = 'save_download';

/** The size the app refuses above — the twin of `MAX_BYTES` in src-tauri/crates/save-file/src/lib.rs. */
export const DESKTOP_SAVE_MAX_BYTES = 100 * 1024 * 1024;

export type DesktopSaveResult = { ok: true; name: string } | { ok: false; message: string };

/** True only inside the desktop app — the one place a save must go through Rust. */
export function savesThroughDesktopApp(): boolean {
  return isTauri();
}

/** What a refusal says, in words. Rust's codes: src-tauri/src/save_download.rs. */
export function desktopSaveMessage(reason: string): string {
  const code = reason.trim();
  if (code === 'too_large') return 'That file is too big for the app to save (over 100 MB). Nothing was saved.';
  if (code === 'empty') return 'That file came back empty, so nothing was saved. Please try again.';
  if (code === 'no_downloads_folder') return 'Your Downloads folder could not be found, so nothing was saved.';
  if (code === 'no_free_name') return 'Your Downloads folder already has too many copies of this file. Nothing was saved.';
  // An app from before `save_download` existed: its own download path saves nothing, so say how to get the fix.
  if (/not found|not allowed/i.test(code)) return 'This version of the Setnayan app cannot save files. Quit the app and open it again to update, then save again.';
  return 'The file could not be saved to your Downloads folder. Please try again.';
}

/** The file as base64, without the `data:…;base64,` head — FileReader does it natively, fast for a big PDF. */
function toBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('read_failed'));
    reader.onload = () => {
      const url = String(reader.result ?? '');
      const comma = url.indexOf(',');
      resolve(comma >= 0 ? url.slice(comma + 1) : url);
    };
    reader.readAsDataURL(file);
  });
}

/** Hand the file to the desktop app's Downloads folder. Never throws; `ok` only when Rust says the file is written. */
export async function saveInDesktopApp(file: File): Promise<DesktopSaveResult> {
  const t = tauri();
  if (!t) return { ok: false, message: desktopSaveMessage('not_desktop') };
  if (file.size === 0) return { ok: false, message: desktopSaveMessage('empty') };
  if (file.size > DESKTOP_SAVE_MAX_BYTES) return { ok: false, message: desktopSaveMessage('too_large') };
  try {
    const dataBase64 = await toBase64(file);
    const written = await t.core.invoke(SAVE_DOWNLOAD_COMMAND, { name: file.name, dataBase64 });
    if (typeof written !== 'string' || !written) return { ok: false, message: desktopSaveMessage('write_failed') };
    return { ok: true, name: written };
  } catch (e) {
    return { ok: false, message: desktopSaveMessage(typeof e === 'string' ? e : e instanceof Error ? e.message : '') };
  }
}
