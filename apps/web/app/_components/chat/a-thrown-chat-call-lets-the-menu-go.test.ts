import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/* A thrown server call in the message menu (no signal) must answer like a refusal, so `busy` is let go and
   Unsend / Remind / Remove reminder press again (QA 15 Dec 2026). */
const src = readFileSync(join(process.cwd(), 'app/_components/chat/message-extras-menu.tsx'), 'utf8');

test('every awaited chat call in the message menu catches a throw', () => {
  const awaits = src.match(/await (editChatMessage|setChatReminder)\([^;]*;/g) ?? [];
  assert.equal(awaits.length, 3, 'expected the three menu calls');
  for (const a of awaits) assert.match(a, /\.catch\(noAnswer\);$/, `not caught: ${a}`);
});

test('the catch answers with a refusal line, not a silent hang', () => {
  assert.match(src, /const noAnswer = \(\): \{ ok: false; message: string \} =>/);
});
