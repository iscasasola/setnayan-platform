/**
 * 🟠 THE CAMERA TAB IS ORANGE ONLY WHILE IT IS THE TAB YOU ARE ON — owner 1 Dec 2026, "Build all" on the walkthrough
 * 5 drawing, section 1: *"'Camera' is orange on every tab, so it looks like the tab you're on"* → *"Only the tab you're
 * on is dark. Camera is orange only while you're on it."*
 *
 * The bar (`site-menu-bar.tsx`) drew the Camera in the action colour (`text-mulberry`) unconditionally, on the phone
 * bar and on the desktop rail. Read from the source (the bar is a client island; its look is its class list):
 *   (1) every `text-mulberry` in the bar sits behind `slot.key === activeKey` — none is drawn unconditionally;
 *   (2) the Camera at rest wears the other tabs' resting ink (`text-ink/65`).
 *
 * SABOTAGE (seen RED, then restored): the camera's link class back to `${SLOT} text-mulberry hover:text-mulberry-600`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const SRC = stripComments(readFileSync(join(process.cwd(), 'app', '[slug]', '_components', 'site-menu-bar.tsx'), 'utf8'));

test('(1) the action colour is only ever the current tab’s', () => {
  const lines = SRC.split('\n').filter((l) => /text-mulberry/.test(l));
  assert.ok(lines.length > 0, 'the bar no longer marks a current Camera at all');
  for (const line of lines) {
    const at = SRC.indexOf(line);
    const before = SRC.slice(Math.max(0, at - 400), at + line.length);
    assert.match(before, /slot\.key === activeKey/, `the Camera's colour is drawn without asking if it is current:\n${line.trim()}`);
  }
  assert.doesNotMatch(SRC, /\$\{SLOT\} text-mulberry/, 'the phone bar paints the Camera orange on every tab again');
  assert.doesNotMatch(SRC, /isCamera\s*\?\s*'text-mulberry/, 'the rail paints the Camera orange on every tab again');
});

test('(2) the Camera at rest is a tab like the others', () => {
  const camera = SRC.slice(SRC.indexOf('const renderCamera'), SRC.indexOf('const renderRailSlot'));
  assert.match(camera, /'text-ink\/65 hover:text-ink'/, 'the resting Camera does not wear the resting tabs’ ink');
});
