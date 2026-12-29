/**
 * WORDS TYPED BEFORE THE CHAT BOX WOKE ARE STILL A DRAFT (30 Dec 2026, found by the whole-event walk).
 *
 * The server draws the box, so on a slow phone people type before React listens. The words stayed in the field, but the
 * box counted itself empty: a microphone stood where Send belongs until one more key. Measured in the lab with the
 * scripts held back: 3 of 3 early drafts were missed before, none after. `input` is the one handler that reads a draft,
 * so the box hears it once as it wakes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { stripComments } from './strip-comments';

const src = stripComments(readFileSync(path.resolve(__dirname, '../app/_components/chat-send-form.tsx'), 'utf8'));

test('as the box wakes, words already in it are read by the same handler as typed ones', () => {
  assert.match(
    src,
    /useEffect\(\(\) => \{\s*const el = textareaRef\.current;\s*if \(el && el\.value\.trim\(\)\.length > 0\) el\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\);\s*\}, \[\]\);/,
  );
  assert.match(src, /onInput=\{\(e\) => \{\s*const el = e\.currentTarget;\s*setHasDraft\(el\.value\.trim\(\)\.length > 0\);/);
});
