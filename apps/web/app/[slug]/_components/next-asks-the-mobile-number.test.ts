/**
 * 📱 ON THE ONE-QUESTION-AT-A-TIME CARD, "NEXT" ASKS FOR THE MOBILE NUMBER — NOT "SAVE", FIVE SCREENS LATER.
 *
 * Walk, 15 Dec 2026, the real `RsvpWidget` (one question at a time, every question on) in a browser: say yes, leave
 * Mobile "(required)" empty, press Next → the card moved on. At the last screen, Save answered "Please add your
 * mobile number so we can reach you. Your reply has not been saved yet." — with no Mobile box on the screen (its
 * screen is put away, and a put-away box cannot take the focus Send hands it). The guest had to press Back five times
 * to find it. Two ways in: a number too short to count ("abc", "0917") is not an empty box, so `required` let it by;
 * and a card that arrived by an in-app move never ran the inline script that sets `required` (rsvp-widget.tsx says
 * so), so even an empty box went by.
 *
 * HELD:
 *   (1) THE RULE, RUN — `mobileStopsNext` is Send's own two readings (`mobileNeededForPress`, `mobileIsEnough`).
 *   (2) NEXT ASKS IT before it moves on, on the screen that holds the box, and says so at the box.
 *   (3) THE LINE STAYS until the number is one Send will take — the box's own validity alone would clear it at once.
 *
 * SABOTAGE RUN 15 Dec 2026: `mobileStopsNext` made to return false → (1) red; the check taken out of `go` → (2) red;
 * `clearAnswered` put back to `b.validity.valid` alone → (3) red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { MOBILE_MIN_DIGITS, MOBILE_TOO_SHORT, mobileStopsNext } from '@/lib/mobile-number';

const SRC = stripComments(readFileSync(join(__dirname, 'rsvp-one-at-a-time.tsx'), 'utf8'));

test('(1) the rule: a yes on a card that marks Mobile required stops on no number, or one too short', () => {
  const yes = { answer: 'attending', boxRequired: false, markedRequiredForYes: true };
  assert.equal(mobileStopsNext({ ...yes, value: '' }), true, 'an empty box went by (the card arrived without its script)');
  assert.equal(mobileStopsNext({ ...yes, value: 'abc' }), true);
  assert.equal(mobileStopsNext({ ...yes, value: '0917' }), true);
  assert.equal(mobileStopsNext({ ...yes, value: '+63 917 123 4567' }), false);
  assert.equal(mobileStopsNext({ ...yes, boxRequired: true, value: '0917' }), true, 'a required box with a short number went by');
  // A no does not need one; neither does a card that does not ask.
  assert.equal(mobileStopsNext({ answer: 'declined', boxRequired: false, markedRequiredForYes: true, value: '' }), false);
  assert.equal(mobileStopsNext({ answer: 'attending', boxRequired: false, markedRequiredForYes: false, value: '' }), false);
  assert.equal(mobileStopsNext({ answer: null, boxRequired: false, markedRequiredForYes: true, value: '' }), false);
  assert.ok(MOBILE_TOO_SHORT.includes(String(MOBILE_MIN_DIGITS)));
});

test('(2) Next asks it before it moves on, and says so at the box', () => {
  const go = SRC.slice(SRC.indexOf('const go = useCallback('), SRC.indexOf('// A radio tap is the answer'));
  const asks = go.indexOf('mobileBoxStops(form, mobile)');
  const moves = go.indexOf('show(form, index + delta)');
  assert.ok(asks > 0, 'Next does not ask the Mobile box what Send will ask');
  assert.ok(moves > asks, 'Next moves on before it asks');
  assert.match(go, /input\[name="contact_mobile"\]:not\(\[type="hidden"\]\)/, 'not the box Send reads');
  assert.match(go, /if \(mobile && mobileBoxStops\(form, mobile\)\) \{[\s\S]*?markNeeded\(mobile\);[\s\S]*?mobile\.focus\(\{ preventScroll: true \}\);[\s\S]*?return;\s*\}/, 'the refusal is not said at the box, or does not stop Next');
  // The facts are read the way `ReplyForm` reads them at Send.
  const reads = SRC.slice(SRC.indexOf('export function mobileBoxStops('), SRC.indexOf('export function clearAnswered('));
  assert.match(reads, /new FormData\(form\)\.get\('rsvp_status'\)/);
  assert.match(reads, /boxRequired: box\.required/);
  assert.match(reads, /label\[for="contact_mobile"\] \.attend-mark/);
  const send = stripComments(readFileSync(join(__dirname, 'reply-form.tsx'), 'utf8'));
  assert.match(send, /label\[for="contact_mobile"\] \.attend-mark/, 'Send reads the mark another way now — keep the two level');
});

test('(3) the line at the box stays until the number is one Send will take', () => {
  const clear = SRC.slice(SRC.indexOf('export function clearAnswered('), SRC.indexOf('export const ONE_AT_A_TIME_CSS'));
  assert.match(clear, /boxes\.every\(\(b\) => b\.validity\.valid && !mobileBoxStops\(form, b\)\)/);
});
