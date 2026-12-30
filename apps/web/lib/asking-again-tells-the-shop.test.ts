/** The hosts take a waiting inquiry back and ask again: the shop is told, once for each time, in the app. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { noticeSentence } from './push-message';
import { stripComments } from './strip-comments';
import { ASKED_AGAIN_BODY, ASKED_AGAIN_TITLE } from './withdrawn-ask';

const read = (f: string) => stripComments(readFileSync(join(import.meta.dirname, '..', f), 'utf8'));

test('the owner and the client’s people are told once each, in the app only, and a muted chat stays silent', async () => {
  const sent: Array<Record<string, unknown>> = [];
  const need = createRequire(import.meta.url);
  const Mod = need('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (/supabase\/admin$/.test(request)) return { createAdminClient: () => ({}) };
    if (/notification-emit$/.test(request)) return { emitNotification: async (n: Record<string, unknown>) => void sent.push(n) };
    if (/chat-shop-people\.server$/.test(request)) return { readShopChatPeople: async () => ({ ownerUserId: 'owner', userIds: ['owner', 'holder', 'asker'], measured: true }) };
    if (/chat-mute/.test(request)) return { ...load.call(this, request, ...rest), readThreadMutes: async () => [], chatNoticeSilentFor: (_: unknown, id: string) => id === 'holder' };
    return load.call(this, request, ...rest);
  };
  try {
    const { tellShopAskedAgain } = need('./chat-notify.server') as typeof import('./chat-notify.server');
    await tellShopAskedAgain({ threadId: 't1', eventId: 'e1', vendorProfileId: 's1', senderUserId: 'asker' });
  } finally {
    Mod._load = load;
  }
  assert.deepEqual(sent.map((n) => [n.userId, n.inAppOnly, n.silent]), [['owner', true, false], ['holder', true, true]]);
  assert.ok(sent.every((n) => n.title === ASKED_AGAIN_TITLE && String(n.relatedUrl).includes('e1')));
});

test('the phone’s sentence says it once and names nobody', () => {
  const n = noticeSentence({ type: 'vendor_inquiry_received', title: ASKED_AGAIN_TITLE, body: ASKED_AGAIN_BODY, relatedUrl: '/a', eventId: null });
  assert.equal(n.sentence, 'A client asks you again. Their inquiry is open again.');
});

test('only an inquiry that was taken back and still waits counts, once per time, and a message sent with it tells the shop by itself', () => {
  const ask = read('app/v/[slug]/inquiry-actions.ts');
  const reopen = /\.update\(\{ archived_at: null \}\)\s*\.eq\('thread_id', existingThread\.thread_id\)\s*\.eq\('inquiry_status', 'pending'\)\s*\.not\('archived_at', 'is', null\)\s*\.select\('thread_id'\)/.exec(ask);
  assert.ok(reopen && reopen.index < ask.indexOf('.upsert('), 'the press that found it put away is not told apart');
  assert.match(ask, /if \(askedAgain && !posted\) after\(\(\) => tellShopAskedAgain\(/);
});

test('a waiting chat is drawn again after its one follow-up, so its line does not stay', () => {
  assert.match(read('app/dashboard/[eventId]/messages/[threadId]/page.tsx'), /redrawOnSend=\{thread\.inquiry_status === 'pending'\}/);
  const form = read('app/_components/chat-send-form.tsx');
  assert.match(form, /settle\(true\);\s*setSentHere\(\(n\) => n \+ 1\);/, 'a message that went out is not counted');
  assert.match(form, /\{redrawOnSend && sentHere > 0 \? <RedrawThePage key=\{sentHere\} \/> : null\}/);
  assert.match(form, /function RedrawThePage\(\) \{[\s\S]*?router\.refresh\(\);/);
});
