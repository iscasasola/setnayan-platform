/**
 * 💾 Saving in the desktop app (owner 14 Dec 2026, Mac app: "save excel is not working"). The app's web view ignores a blob
 * `<a download>`, so a save there goes to Rust's `save_download` — and the page says "saved" ONLY when Rust says the file is
 * written. Every refusal is a sentence, and an app from before the command says "update the app".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DESKTOP_SAVE_MAX_BYTES, SAVE_DOWNLOAD_COMMAND, desktopSaveMessage, saveInDesktopApp, savesThroughDesktopApp } from './desktop-save';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(WEB, '..', '..');

type Call = { cmd: string; args?: Record<string, unknown> };

/** A stand-in desktop app: `window.__TAURI__` with an invoke that answers as told. */
function inApp(answer: (call: Call) => Promise<unknown>): Call[] {
  const calls: Call[] = [];
  (globalThis as { window?: unknown }).window = {
    __TAURI__: {
      core: { invoke: (cmd: string, args?: Record<string, unknown>) => { calls.push({ cmd, args }); return answer({ cmd, args }); } },
      event: { listen: async () => () => {} },
    },
  };
  return calls;
}

function inBrowser() {
  (globalThis as { window?: unknown }).window = {};
}

// FileReader is a browser API; Node has File and Blob but not it.
if (typeof (globalThis as { FileReader?: unknown }).FileReader === 'undefined') {
  (globalThis as { FileReader?: unknown }).FileReader = class {
    result: string | null = null;
    error: Error | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readAsDataURL(blob: Blob) {
      blob.arrayBuffer().then(
        (buf) => {
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buf).toString('base64')}`;
          this.onload?.();
        },
        (e: Error) => {
          this.error = e;
          this.onerror?.();
        },
      );
    }
  };
}

test('outside the desktop app nothing goes to Rust', () => {
  inBrowser();
  assert.equal(savesThroughDesktopApp(), false);
});

test('inside the app the file goes to save_download — its name and its bytes, base64 — and the written name comes back', async () => {
  const calls = inApp(async () => 'Guest-list-2026-12-14 (2).csv');
  assert.equal(savesThroughDesktopApp(), true);
  const file = new File(['Name,RSVP\nAna,Yes\n'], 'Guest-list-2026-12-14.csv', { type: 'text/csv' });
  const done = await saveInDesktopApp(file);
  assert.deepEqual(done, { ok: true, name: 'Guest-list-2026-12-14 (2).csv' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.cmd, SAVE_DOWNLOAD_COMMAND);
  assert.equal(calls[0]!.args!.name, 'Guest-list-2026-12-14.csv');
  assert.equal(Buffer.from(String(calls[0]!.args!.dataBase64), 'base64').toString('utf8'), 'Name,RSVP\nAna,Yes\n');
});

test('a refusal is never success — each of Rust\'s reasons is a sentence', async () => {
  for (const code of ['too_large', 'empty', 'no_downloads_folder', 'no_free_name', 'write_failed', 'bad_data']) {
    inApp(async () => {
      throw code;
    });
    const done = await saveInDesktopApp(new File(['x'], 'a.csv'));
    assert.equal(done.ok, false, code);
    if (!done.ok) {
      assert.ok(done.message.length > 20, code);
      assert.doesNotMatch(done.message, /^(saved|sent)\b/i, code);
      assert.match(done.message, /nothing was saved|could not|cannot/i, code);
    }
  }
});

test('an app from before the command says "update the app", not "saved"', async () => {
  for (const said of ['Command save_download not found', 'save_download not allowed. Command not found']) {
    inApp(async () => {
      throw said;
    });
    const done = await saveInDesktopApp(new File(['x'], 'a.csv'));
    assert.equal(done.ok, false);
    if (!done.ok) assert.match(done.message, /update/i);
  }
  assert.match(desktopSaveMessage('save_download not allowed'), /update/i);
});

test('an odd answer from Rust is not taken as a save', async () => {
  inApp(async () => undefined);
  assert.equal((await saveInDesktopApp(new File(['x'], 'a.csv'))).ok, false);
});

test('an empty file or one over the cap never reaches Rust', async () => {
  const calls = inApp(async () => 'a.csv');
  assert.equal((await saveInDesktopApp(new File([], 'a.csv'))).ok, false);
  const big = { name: 'big.pdf', size: DESKTOP_SAVE_MAX_BYTES + 1 } as File;
  const done = await saveInDesktopApp(big);
  assert.equal(done.ok, false);
  if (!done.ok) assert.match(done.message, /too big/);
  assert.equal(calls.length, 0);
});

test('the cap is the twin of Rust\'s MAX_BYTES', () => {
  const rust = readFileSync(join(REPO, 'src-tauri/crates/save-file/src/lib.rs'), 'utf8');
  assert.match(rust, /pub const MAX_BYTES: usize = 100 \* 1024 \* 1024;/);
  assert.equal(DESKTOP_SAVE_MAX_BYTES, 100 * 1024 * 1024);
});

test('the command is registered, permitted for the site only, and every save path asks it first', () => {
  const build = readFileSync(join(REPO, 'src-tauri/build.rs'), 'utf8');
  const lib = readFileSync(join(REPO, 'src-tauri/src/lib.rs'), 'utf8');
  const cap = JSON.parse(readFileSync(join(REPO, 'src-tauri/capabilities/default.json'), 'utf8')) as { permissions: string[]; remote: { urls: string[] } };
  assert.match(build, /"save_download"/);
  // Both handler lists (debug and release) carry it — a second generate_handler! would drop the first.
  assert.equal((lib.match(/save_download::save_download,/g) ?? []).length, 2);
  assert.ok(cap.permissions.includes('allow-save-download'));
  assert.deepEqual(cap.remote.urls, ['https://setnayan.com', 'https://www.setnayan.com']);

  const printSave = readFileSync(join(WEB, 'app/dashboard/[eventId]/launch/_components/print-save-button.tsx'), 'utf8');
  const hand = printSave.slice(printSave.indexOf('const hand = async'), printSave.indexOf('if (canShare(file))'));
  assert.match(hand, /if \(savesThroughDesktopApp\(\)\) \{[\s\S]*saveInDesktopApp\(file\)[\s\S]*done\.ok \? \{ k: 'saved', via: 'desktop', file \} : \{ k: 'error', message: done\.message \}[\s\S]*return;/, 'the desktop app must answer before "saved"');

  const device = readFileSync(join(WEB, 'lib/save-to-device.ts'), 'utf8');
  const fileToDevice = device.slice(device.indexOf('export async function saveFileToDevice'));
  assert.match(fileToDevice.slice(0, 400), /savesThroughDesktopApp\(\)\) return \(await saveInDesktopApp\(file\)\)\.ok \? 'downloaded' : 'failed'/);
});
