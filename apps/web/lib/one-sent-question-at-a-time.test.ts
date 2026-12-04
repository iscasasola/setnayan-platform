/**
 * ☝ WALKTHROUGH 4 (1 Dec 2026): ONE "DID YOU SEND IT?" ON THE PAGE AT A TIME.
 *
 * The Guest list row and the open guest card each mount an invite cell; each armed its own question, two identical
 * boxes stacked, and "Not yet" seemed to do nothing. Arming one disarms every other (`createAskRegistry`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createAskRegistry } from './ask-on-return';

test('1 · arming one asker disarms every other, never itself', () => {
  const reg = createAskRegistry();
  const off: string[] = [];
  const row = reg.join(() => off.push('row'));
  const card = reg.join(() => off.push('card'));
  card.armed();
  assert.deepEqual(off, ['row']);
  row.armed();
  assert.deepEqual(off, ['row', 'card']);
  card.leave();
  row.armed();
  assert.deepEqual(off, ['row', 'card'], 'a cell that left is not called');
});

test('2 · the hook joins the page registry and tells it on every arm', () => {
  const s = readFileSync(join(__dirname, 'ask-on-return.ts'), 'utf8');
  assert.match(s, /const me = PAGE_ASKERS\.join\(\(\) => \{\s*state\.current = RETURN_IDLE;\s*setAsking\(false\);\s*\}\);/);
  assert.match(s, /const arm = useCallback\(\(\) => \{\s*seat\.current\?\.armed\(\);\s*step\(\{ kind: 'arm' \}\);/);
});
