/**
 * Guest walk, 25 Dec 2026: the host had locked the guest list and a guest who never replied was still told "Please reply
 * below — your ticket is ready once you do", with "Confirm attendance" on the cover. And the host's own invite page
 * handed out a group message ("reply with your full name") for a link that opens no name form on "Only my list".
 *
 * Sabotage: drop `listClosed` from either card on the page · drop `lockedBeforeReply` from the landing · return "Send my
 * reply" to a locked form · build the group message without `linkTakesNames`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { LIST_IS_FINAL, replyCardOf } from '@/lib/guest-me-parts';
import { coverRsvpOf } from '@/lib/cover-rsvp';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const ask = { kind: 'ask', href: '/x/invite/reply' } as never;

test('a locked list asks nobody to confirm; an open one still does', () => {
  const locked = replyCardOf({ action: ask, replyBy: null, seats: 1, listClosed: true });
  assert.deepEqual(locked, { kind: 'closed', line: 'Replies are closed.', replyBy: LIST_IS_FINAL, cta: null, href: null });
  assert.deepEqual(coverRsvpOf({ card: locked }), { kind: 'closed', line: 'Replies are closed' });
  assert.equal(replyCardOf({ action: ask, replyBy: null, seats: 1, listClosed: false })?.kind, 'ask');
  // A guest who said yes keeps the way to their details.
  assert.equal(replyCardOf({ action: { kind: 'going', href: '/x' } as never, replyBy: null, seats: 1, listClosed: true })?.kind, 'going');
});

test('both cards on the page are told', () => {
  assert.equal(read('../_components/site-body.tsx').split('listClosed: plan.guestListClosed').length - 1, 2);
});

test('the landing says the list is final and opens the invitation', () => {
  const page = read('./enter/page.tsx');
  assert.match(page, /const lockedBeforeReply =[\s\S]{0,120}reply === 'unreplied' &&\s*guestListIsClosed\(/);
  assert.match(page, /lockedBeforeReply \? \(\s*<div data-landing-list-final=""/);
});

test('a locked form saves details, it does not send a reply', () => {
  assert.match(read('../_components/rsvp-widget.tsx'), /\{replyLocked \? 'Save my details' : 'Send my reply'\}/);
});

test('the host gets a "reply with your name" message only for a link that takes names', () => {
  const panel = read('../../dashboard/[eventId]/guests/invite/_components/share-link-panel.tsx');
  assert.match(panel, /const linkTakesNames = whoCanRsvp === 'anyone';/);
  assert.match(panel, /const groupMessage = joinUrl && linkTakesNames\s*\?/);
  assert.doesNotMatch(read('../../dashboard/[eventId]/guests/invite/page.tsx'), /One link for everyone/);
});
