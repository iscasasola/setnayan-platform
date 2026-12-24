/**
 * ✍ A press that does not land never costs the admin what they typed (phone walk, 24 Dec 2026): a help reply sent with no
 * signal opened the crash page and was gone; a send-back with no paper ticked came back with its reason wiped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { didNotSendWords, NOT_SAVED, NOT_SENT, redirectSaysNo } from '@/lib/admin/kept-form';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const to = (url: string) => ({ digest: `NEXT_REDIRECT;push;${url};307;` });

test('a lost connection is told from a failed save', () => {
  assert.equal(didNotSendWords(new TypeError('Load failed')), NOT_SENT);
  assert.equal(didNotSendWords(new TypeError('Failed to fetch')), NOT_SENT);
  assert.equal(didNotSendWords(new Error('boom')), NOT_SAVED);
});

test('where the action went says whether the words may be cleared', () => {
  assert.equal(redirectSaysNo(to('/admin/verify?error=Pick%20the%20paper')), true);
  assert.equal(redirectSaysNo(to('/admin/payments?open=1&notice=x&noticeType=warn')), true);
  assert.equal(redirectSaysNo(to('/admin/disputes?settled=needs_notes')), true);
  assert.equal(redirectSaysNo(to('/admin/disputes?settled=ok')), false);
  assert.equal(redirectSaysNo(to('/admin/reviews?rejected=1')), false);
  assert.equal(redirectSaysNo(new Error('boom')), null);
});

test('the forms an admin writes in are kept forms', () => {
  assert.match(read('app/admin/help/_components/help-messenger.tsx'), /<KeptForm action=\{action\}[^>]*data-help-composer/);
  assert.match(read('app/admin/account-deletions/page.tsx'), /<KeptForm action=\{rejectRequest\}/);
});

test('taking a founder seat away asks first', () => {
  assert.match(read('app/admin/founder-seats/page.tsx'), /<ConfirmForm\s+action=\{revokeFounderSeat\}/);
  assert.doesNotMatch(read('app/admin/founder-seats/page.tsx'), /<form action=\{revokeFounderSeat\}/);
});
