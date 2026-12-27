/**
 * the-reply-card-stops-asking.test.ts — the guest's hub asks for a reply only from a guest who still owes one, and a
 * number that is too short is told so.
 *
 * A guest walk at 360 px, 24 Dec 2026 (invented data): the hub's "Your invitation · RSVP for the event" card stood
 * right under "You're coming ✓ · Change", and under "Replies are closed" and "Replies open on …", where it led to a
 * page with no form. And "0917" typed in Mobile was answered "Please add your mobile number", as if the box was empty.
 *
 * SABOTAGE: `guestSpotlight` back to `dayTemplate ? null : plan.spotlight` → 1 red · the `'short'` arm dropped → 2 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { MOBILE_TOO_SHORT, mobileDigits, mobileIsEnough } from '@/lib/mobile-number';

const read = (f: string) => stripComments(readFileSync(join(import.meta.dirname, f), 'utf8'));

test('1 · the RSVP card needs a reply that is still owed (answered, closed and not-open-yet all put it away)', () => {
  const body = read('site-body.tsx');
  assert.match(body, /const rsvpCardIsSpent = plan\.spotlight\?\.kind === 'rsvp' && !isMakerCanvas && replyCard\?\.kind !== 'ask';/);
  assert.match(body, /const guestSpotlight = dayTemplate \|\| rsvpCardIsSpent \? null : plan\.spotlight;/);
  assert.ok(body.indexOf('const replyCard =') < body.indexOf('const rsvpCardIsSpent ='), 'the reply is read after the card asks for it');
});

test('2 · a number that is there but too short is told that', () => {
  assert.equal(mobileIsEnough('0917'), false);
  assert.ok(mobileDigits('0917') > 0);
  assert.equal(mobileDigits('abc'), 0);
  const form = read('reply-form.tsx');
  // Letters count as typed too: told what a number is, never asked to add one as if the box were empty.
  assert.match(form, /setMobileNeeded\(mobile\.value\.trim\(\) \? 'short' : 'none'\)/);
  assert.match(form, /mobileNeeded === 'short' \? <>\{MOBILE_TOO_SHORT\}\. Your reply has not been saved yet\.<\/>/);
  assert.match(MOBILE_TOO_SHORT, /at least 7 digits/);
});

test('3 · the host is told a number changed, not that it was added again', () => {
  assert.match(read('../actions.ts'), /before\?\.mobile \? 'They updated their mobile number\.' : 'They added their mobile number\.'/);
});
