/**
 * no-element-fullscreen-in-the-app.test.ts — 🛑 THE PAGE NEVER ASKS FOR ELEMENT FULLSCREEN INSIDE THE IPHONE APP.
 *
 * Measured 6 Dec 2026, on the owner's own iPhone (App Store build 1.0 (10), iOS 27.2.1): tapping ana-ben-2's
 * Save-the-Date cover CLOSED THE WHOLE APP. Crash log `App-2026-12-06-040556.ips`: SIGABRT in
 * `-[WKFullScreenWindowController _enterFullScreen:windowScene:completionHandler:]` → `-[UIView _addSubview:…]` →
 * UIKit's view-controller hierarchy check. The cover's tap called `document.documentElement.requestFullscreen()`
 * (save-the-date-film.tsx); in a browser that is harmless, inside the Capacitor web view it kills the app.
 * The event had no music and no video: an event with no details yet must run as smoothly as a full one (owner).
 *
 * ── WHAT IT CLAIMS ──────────────────────────────────────────────────────────────────────────────────────────────────
 *   1. `canRequestElementFullscreen()` is false inside the native shell and true in a browser (and on the server).
 *   2. EVERY file under `apps/web/app` and `apps/web/lib` that calls `requestFullscreen` / `webkitRequestFullscreen`
 *      also calls `canRequestElementFullscreen()`, so a NEW fullscreen call that skips the check fails here.
 *
 * ── NOT CLAIMED ─────────────────────────────────────────────────────────────────────────────────────────────────────
 *   · That the check sits on the same code path as each call. Read per file in review; the two shipped files check
 *     immediately before the call.
 *   · `webkitEnterFullscreen` (iOS's own video player) is NOT element fullscreen and is allowed in the app.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

import { canRequestElementFullscreen } from './capacitor';

const WEB = join(import.meta.dirname, '..');

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.(tsx?|jsx?)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

const ELEMENT_FULLSCREEN = /\b(requestFullscreen|webkitRequestFullscreen|webkitRequestFullScreen)\b/;

test('canRequestElementFullscreen: false inside the native shell, true in a browser and on the server', () => {
  const g = globalThis as { window?: unknown };
  const had = 'window' in g;
  const before = g.window;
  try {
    delete g.window;
    assert.equal(canRequestElementFullscreen(), true, 'server: no window, nothing to refuse');
    g.window = {};
    assert.equal(canRequestElementFullscreen(), true, 'a browser');
    g.window = { Capacitor: { isNativePlatform: () => true } };
    assert.equal(canRequestElementFullscreen(), false, 'the iPhone app');
    g.window = { Capacitor: { isNativePlatform: () => false } };
    assert.equal(canRequestElementFullscreen(), true, 'Capacitor web build in a browser');
  } finally {
    if (had) g.window = before;
    else delete g.window;
  }
});

test('every element-fullscreen call in apps/web goes through canRequestElementFullscreen()', () => {
  const callers = [...sourceFiles(join(WEB, 'app')), ...sourceFiles(join(WEB, 'lib'))].filter((f) => {
    if (f.endsWith(join('lib', 'capacitor.ts'))) return false;
    return ELEMENT_FULLSCREEN.test(readFileSync(f, 'utf8'));
  });
  // The two shipped callers. If this drops to zero the guard has nothing to guard: re-check the regex.
  assert.ok(callers.length >= 2, `expected the shipped fullscreen callers, found ${callers.length}`);
  const unguarded = callers
    .filter((f) => !/\bcanRequestElementFullscreen\(\)/.test(readFileSync(f, 'utf8')))
    .map((f) => relative(WEB, f));
  assert.deepEqual(unguarded, [], 'these ask for element fullscreen without canRequestElementFullscreen()');
});
