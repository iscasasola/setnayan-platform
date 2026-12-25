/**
 * A CHAT LINK ENDS ON A CHAT BOX, WITH THE CLIENT-PAGE SWITCH ON OR OFF.
 * Switch on: the client page draws the chat, so the full-screen page forwards there. Switch off: that page has no chat,
 * so the full-screen page draws it and the client page's chat links come here. Never both forwarding — that is a loop.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripComments } from '@/lib/strip-comments';

const read = (p: string) => stripComments(readFileSync(p, 'utf8'));

test('the full-screen chat forwards to the client page only when that page draws a chat', () => {
  const code = read('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(code, /if \(!embedded && thread\.event_id && clientAdmits && isRelationshipWorkspaceEnabled\(\)\) \{/);
  assert.equal(code.split('redirect(forward)').length - 1, 1);
});

test('the older client page sends every chat link to the full-screen chat', () => {
  const code = read('app/vendor-dashboard/clients/[eventId]/page.tsx');
  const at = code.indexOf("if (!relationshipShellEnabled && rawTab === 'chat' && threadId)");
  assert.ok(at > 0);
  assert.match(code.slice(at, at + 320), /supplierThreadNoticeSearch\(search\)[\s\S]*redirect\(`\$\{supplierThreadPageHref\(threadId\)\}/);
});
