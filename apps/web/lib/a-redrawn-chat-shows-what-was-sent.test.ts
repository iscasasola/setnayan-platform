/**
 * 💬 WHAT THE SERVER DREW IS ON SCREEN (found by the whole-event walk, 2026-12-30).
 *
 * "Ask this shop again" posts a line from the server and the page is drawn again with it. The open chat listened only to
 * its live connection, so when that missed the line the couple saw nothing happen while the supplier had been asked.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withServerDraw, type ChatMessageRow } from './chat';
import { stripComments } from './strip-comments';

const row = (id: string, minute: number, body = id) =>
  ({ message_id: id, body, created_at: `2026-12-30T05:${String(minute).padStart(2, '0')}:00.000000+00:00` }) as unknown as ChatMessageRow;
const ids = (rows: ChatMessageRow[]) => rows.map((r) => r.message_id);

test('a message only the server has joins the chat, in its place', () => {
  assert.deepEqual(ids(withServerDraw([row('a', 1), row('c', 3)], [row('a', 1), row('b', 2), row('c', 3), row('d', 4)])), ['a', 'b', 'c', 'd']);
});

test('nothing on screen is dropped or put back to an older copy', () => {
  const shown = [row('a', 1, 'edited since'), row('live', 5)];
  const out = withServerDraw(shown, [row('a', 1, 'before the edit')]);
  assert.equal(out, shown, 'nothing new: the same list, so nothing redraws');
  assert.equal(out[0]?.body, 'edited since');
});

test('the chat hands every server draw to its list', () => {
  const src = stripComments(readFileSync(join(__dirname, '../app/_components/chat-message-stream.tsx'), 'utf8'));
  assert.match(src, /useEffect\(\(\) => \{\s*setMessages\(\(prev\) => withServerDraw\(prev, serverDraw\)\);\s*\}, \[serverDraw\]\);/);
});
