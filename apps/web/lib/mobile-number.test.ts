/**
 * A YES NEEDS A MOBILE NUMBER OF AT LEAST SEVEN DIGITS — IN THE BROWSER AND ON THE SERVER.
 *
 * A guest's walk, 2026-10-11 (fault N18): the reply card marks Mobile "(required)" for a yes, and "abc" went
 * through — both halves only asked whether the box was empty. Owner the same day: at least 7 digits (counted after
 * spaces, dashes, + and brackets are taken away); a no does not need one.
 *
 * WHAT IS HELD:
 *   (1) THE RULE, RUN — what counts and what does not.
 *   (2) THE SERVER refuses a yes without it — and ONLY a yes, on an open list, when the couple asks for a mobile —
 *       and sends the guest back with the sentence, before anything is written.
 *   (3) THE BROWSER does not send it either: the form's own handler stops the press on the same rule, reads the one
 *       fact the card already states (the box is `required`), and says the same sentence.
 *   (4) ONE SENTENCE — the words are the pages' own for a yes with no number.
 *
 * SABOTAGE RUN 2026-10-11 (committed first, put back by `git checkout`): `mobileIsEnough` made to accept any
 * non-empty text → (1) red; the server's check put back to `!contactMobile` → (2) red; the handler's check removed
 * from `reply-form.tsx` → (3) red. (2026-10-11, after a real browser sent a yes with "abc": the handler no longer
 * relies on the box's `required` property alone — `mobileNeededForPress`.)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { MOBILE_MIN_DIGITS, MOBILE_NEEDED, mobileDigits, mobileIsEnough, mobileNeededForPress } from './mobile-number';

const WEB = join(__dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('(1) seven digits, counted after what people type around a number is taken away', () => {
  assert.equal(MOBILE_MIN_DIGITS, 7);
  for (const ok of ['+63 917 123 4567', '(0917) 123-4567', '09171234567', '8123 4567', '812-3456', '8 1 2 3 4 5 6', '+63.917.123.4567', '[02] 8123 4567']) {
    assert.equal(mobileIsEnough(ok), true, `${JSON.stringify(ok)} is turned away`);
  }
  for (const no of ['abc', '', '   ', null, undefined, '123456', '+63', '(0917)', 'call me', '12-34-56', 'n/a']) {
    assert.equal(mobileIsEnough(no), false, `${JSON.stringify(no)} is accepted as a mobile number`);
  }
  assert.equal(mobileDigits('+63 (917) 123-4567'), 12);
  assert.equal(mobileDigits('abc'), 0);
  // The edge itself.
  assert.equal(mobileIsEnough('123456'), false);
  assert.equal(mobileIsEnough('1234567'), true);
});

test('(2) the server refuses a yes without it — only a yes, only on an open list, only when the couple asks — before any write', () => {
  const actions = code('app/[slug]/actions.ts');
  const top = actions.indexOf('export async function submitRsvp(');
  assert.ok(top > 0);
  const body = actions.slice(top);
  const at = body.indexOf("if (!replyLocked && status === 'attending' && ask.mobile && !mobileIsEnough(contactMobile)) {");
  assert.ok(at > 0, 'submitRsvp accepts a yes with fewer than seven digits (or asks one of a no, or of a closed list)');
  const refusal = body.slice(at, at + 420);
  assert.equal((refusal.match(/\?rsvp=mobile/g) ?? []).length, 2, 'the refusal does not come back to BOTH pages that send the form');
  assert.match(refusal, /redirect\(/);
  // Nothing is written before it: the first write to the guest's row comes after.
  const firstWrite = body.search(/\.from\('guests'\)\s*\.update\(/);
  assert.ok(firstWrite > at, 'the reply is written before the number is checked');
  // The number checked is the one the form posted.
  assert.match(body, /const contactMobile = clean\(formData\.get\('contact_mobile'\)\) \|\| null;/);
});

test('(3) the browser does not send it either: the form stops the press on the same rule and says why', () => {
  const form = code('app/[slug]/_components/reply-form.tsx');
  const handler = form.slice(form.indexOf('function onSubmit('), form.indexOf('return (', form.indexOf('function onSubmit(')));
  const check = handler.indexOf('const mobile = mobileRefused(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);\n    if (mobile) {');
  const rule = form.slice(form.indexOf('function mobileRefused('), form.indexOf('export function ReplyForm('));
  assert.match(rule, /if \(!mobile \|\| mobileIsEnough\(mobile\.value\)\) return null;/);
  assert.match(rule, /return needed \? mobile : null;/);
  assert.ok(check > 0, 'the form sends a yes without asking the rule');
  // Whether THIS press needs a number: a required box, or a yes on a card that marks Mobile required for a yes —
  // read off the card's own HTML, never off a property only a script sets (a client-side arrival never runs it).
  assert.equal(mobileNeededForPress({ answer: 'attending', boxRequired: false, markedRequiredForYes: true }), true, 'a yes on the full card is sent without the check when the card’s script did not run');
  assert.equal(mobileNeededForPress({ answer: 'declined', boxRequired: false, markedRequiredForYes: true }), false, 'a no is asked for a number');
  assert.equal(mobileNeededForPress({ answer: 'attending', boxRequired: false, markedRequiredForYes: false }), false, 'a number is demanded where the couple does not ask for one (or the list is closed)');
  assert.equal(mobileNeededForPress({ answer: null, boxRequired: true, markedRequiredForYes: false }), true);
  assert.match(rule, /mobileNeededForPress\(\{\s*answer: answerOf\(form, submitter\),\s*boxRequired: mobile\.required,\s*markedRequiredForYes: form\.querySelector\('label\[for="contact_mobile"\] \.attend-mark'\) !== null,/);
  // …and that mark is what the card draws for exactly that case.
  assert.match(code('app/[slug]/_components/rsvp-widget.tsx'), /mark=\{mobileRequiredOnYes \? ' \(required\)' : null\}/);
  assert.match(code('app/[slug]/_components/rsvp-widget.tsx'), /\{mark \? <span className="attend-mark">\{mark\}<\/span> : null\}/);
  assert.match(rule, /form\.querySelector<HTMLInputElement>\('input\[name="contact_mobile"\]:not\(\[type="hidden"\]\)'\)/, 'the box read is not the one the guest types in');
  // It stops BEFORE the send is started, and before the form is marked as pressed (so the next press works).
  assert.ok(check < handler.indexOf('pressed.current = true;'), 'a refused press leaves the form unable to send again');
  assert.ok(check < handler.indexOf('.press('), 'the reply is sent before the number is checked');
  assert.match(handler.slice(check, check + 700), /setMobileNeeded\(mobile\.value\.trim\(\) \? 'short' : 'none'\);[\s\S]*?return;/);
  // Said at the box, where the guest is brought; and gone the moment the number is one, whatever else holds the press.
  assert.match(handler, /setMobileAt\(drawn \? mobile\.parentElement : null\)/);
  assert.match(form, /if \(mobileNeeded && formEl\.current && !mobileRefused\(formEl\.current, null\)\) setMobileNeeded\(false\);/);
  assert.match(form, /\{MOBILE_NEEDED\}/, 'the refusal is not said');
  // The card marks the box required for a yes only (the fact the handler reads) — and never on a closed list.
  const widget = code('app/[slug]/_components/rsvp-widget.tsx');
  assert.match(widget, /m\.required=!!\(r&&r\.checked\)/, 'the box is no longer required exactly when the answer is yes');
  assert.match(widget, /const mobileRequiredOnYes = askMobile && !replyLocked && !previewEveryQuestion;/);
});

test('(4) one sentence: the form says what the pages say for the same refusal', () => {
  for (const rel of ['app/[slug]/page.tsx', 'app/[slug]/invite/reply/page.tsx']) {
    assert.ok(code(rel).includes(`text: '${MOBILE_NEEDED}'`), `${rel} says something else for a yes with no number`);
  }
});
