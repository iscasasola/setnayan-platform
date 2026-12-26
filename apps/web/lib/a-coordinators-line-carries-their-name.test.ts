/**
 * 🗣 A COORDINATOR'S LINE IN A SUPPLIER CHAT IS THEIR OWN (25 Dec 2026).
 *
 * The database stamps it `coordinator`; the screens asked only for `couple`, so the hosts read the coordinator's words
 * under the shop's name. One question — `isHostsSideLine` — answers it for the bubble, the run's name, the pending copy,
 * the remembered copy and the list's one line.
 *
 * Run: npx tsx --test lib/a-coordinators-line-carries-their-name.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { isCoHostMessage, isHostsSideLine, ownsBubble } from './chat-bubble-owner';
import { lastKnownOf } from './chat-last-known';
import { matchesPending, type PendingSend } from './chat-optimistic';
import { previewFor } from './conversation-list';

const SHOP = 'shop-1';
const line = (sender_role: string, sender_user_id: string | null) => ({ sender_role, sender_user_id, vendor_profile_id: SHOP });
const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

test('1 · the writer reads their own line as theirs; every host reads it as that person’s, never the shop’s', () => {
  for (const role of ['couple', 'coordinator']) {
    assert.equal(ownsBubble(line(role, 'ana'), 'couple', 'ana'), true, role);
    assert.equal(isCoHostMessage(line(role, 'ana'), 'couple', 'ana'), false, role);
    assert.equal(ownsBubble(line(role, 'ana'), 'couple', 'maria'), false, role);
    assert.equal(isCoHostMessage(line(role, 'ana'), 'couple', 'maria'), true, role);
  }
  assert.equal(isCoHostMessage(line('vendor', 'jake'), 'couple', 'maria'), false, 'the shop’s line stays the shop’s');
  assert.equal(ownsBubble(line('coordinator', null), 'couple', 'maria'), false, 'a line with no writer is not claimed by a host');
  assert.equal(ownsBubble(line('couple', null), 'couple', 'maria'), true, 'an old host line with no writer stays as it was');
});

test('2 · on the shop’s side it is the hosts’ side, never the shop’s own', () => {
  assert.equal(ownsBubble(line('coordinator', 'ana'), 'vendor', 'jake'), false);
  assert.equal(isCoHostMessage(line('coordinator', 'ana'), 'vendor', 'jake'), false);
  assert.equal(ownsBubble(line('vendor', 'ana'), 'vendor', 'jake'), true);
  assert.equal(isHostsSideLine({ sender_role: 'system' }), false);
});

test('3 · the pending copy settles on the stored line, and the remembered copy keeps its side', () => {
  const at = Date.parse('2026-12-25T08:00:00Z');
  const pending = { body: 'On our way', at, fileName: null } as unknown as PendingSend;
  const row = { sender_role: 'coordinator', body: 'On our way', created_at: '2026-12-25T08:00:01Z' };
  assert.equal(matchesPending(row, pending, 'couple'), true);
  assert.equal(matchesPending({ ...row, sender_role: 'vendor' }, pending, 'couple'), false);
  assert.equal(matchesPending(row, pending, 'vendor'), false);
  const kept = (uid: string) =>
    lastKnownOf([{ ...row, message_id: 'm1', sender_user_id: 'ana' }], 'couple', uid, 'Liwanag', at).rows[0]!.mine;
  assert.equal(kept('ana'), true);
  assert.equal(kept('maria'), false);
});

test('4 · the list says who spoke last: "You" for the reader alone', () => {
  assert.equal(previewFor({ sender_role: 'coordinator', body: 'On our way' }, 'couple'), 'You: On our way');
  assert.equal(previewFor({ sender_role: 'coordinator', body: 'On our way', by: 'Ana' }, 'couple'), 'Ana: On our way');
  assert.equal(previewFor({ sender_role: 'couple', body: '', by: 'Juan' }, 'couple'), 'Juan sent an attachment');
  assert.equal(previewFor({ sender_role: 'coordinator', body: 'On our way' }, 'vendor'), 'On our way');
  for (const rel of ['app/dashboard/[eventId]/messages/page.tsx', 'app/dashboard/[eventId]/messages/[threadId]/page.tsx']) {
    assert.match(read(rel), /\.by = writerOf\(last\)/, `${rel}: the list no longer asks who wrote the last line`);
  }
});

test('5 · a name nobody typed is "The coordinator" on the bubble, the list and the notice', () => {
  assert.match(read('app/_components/chat-message-stream.tsx'), /m\.sender_role === 'coordinator' \? 'The coordinator' : 'A co-host'/);
  assert.match(read('lib/chat-thread-receipts.server.ts'), /'coordinator' \? 'The coordinator' : 'A co-host'/);
  assert.match(read('lib/chat-notify.server.ts'), /coordinators\.includes\(args\.senderUserId\) \? 'The coordinator' : 'A co-host'/);
});

test('6 · the time line under a message names the same writer as the message', () => {
  const src = read('app/_components/chat-message-stream.tsx');
  assert.match(src, /\{authorOf\(m\)\} · \{formatChatTimestamp\(m\.created_at\)\}/);
  assert.doesNotMatch(src, /(mine|currentUserId\)) \? 'You' : counterpartyLabel/, 'a line that is not yours is not therefore the shop’s');
});
