/**
 * The booking walk, 24 Dec 2026: "Locking/booking a supplier from start to finish, both sides", with the signal cut at
 * each press. Two presses failed badly:
 *   · Send quote: the card closed BEFORE the quote had gone, so the whole quote was dropped without a word;
 *   · Agree and book: a bare `<form action={serverAction}>`, so the error page replaced the shop's screen.
 * The supplier tree already had its guard; these are the pieces both sides share, which it does not read.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { redirect } from 'next/navigation';
import { heard, heardOrLeft, NOT_SENT_KEPT } from './heard';

const ROOT = join(__dirname, '..');
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const lost = () => Promise.reject(new TypeError('Failed to fetch'));

test('a send that never arrived is answered with words; an answer passes through; a redirect goes on', async () => {
  const r = await heard<{ ok: true }>(lost());
  assert.equal(r.ok, false);
  assert.match((r as { message: string }).message, /signal/);
  assert.deepEqual(await heard(Promise.resolve({ ok: true })), { ok: true });
  assert.match((await heardOrLeft(lost())) ?? '', /signal/);
  assert.equal(await heardOrLeft(Promise.resolve(undefined)), null);
  assert.equal(await heardOrLeft(Promise.reject(Object.assign(new Error('An error occurred in the Server Components render'), { digest: '1' }))), NOT_SENT_KEPT);
  let left = 0;
  const go = async () => redirect('/vendor-dashboard');
  await assert.rejects(heardOrLeft(go(), () => (left += 1)), /NEXT_REDIRECT/);
  assert.equal(left, 1, 'the card closes when the action has gone on');
});

const walk = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap((n) => {
    const rel = `${dir}/${n}`;
    return statSync(join(ROOT, rel)).isDirectory() ? walk(rel) : /\.tsx$/.test(n) ? [rel] : [];
  });

test('no chat card closes before its send, and every one it awaits is heard', () => {
  let sends = 0;
  for (const file of [...walk('app/_components/chat/cards'), 'app/_components/chat/meeting-step-card.tsx']) {
    const src = read(file);
    assert.doesNotMatch(src, /onSent\?\.\(\);\s*await /, `${file} closes the card before the send has gone`);
    for (const m of src.matchAll(/await (heard(?:OrLeft)?\(\s*)?(\w+FromChat|saveLowest|askHostForAccess|dropOfferIntoChat|applyDroppedOffer|formsAction|saveSupplierAnswers)\(/g)) {
      sends += 1;
      assert.ok(m[1], `${file}: await ${m[2]}(…) is not heard: a lost signal takes the screen`);
    }
  }
  assert.ok(sends >= 18, `only ${sends} sends found: the scan has gone blind`);
});

/** Shared by both sides of a booking: the forms a couple or a shop answers with. */
const SHARED = [
  ...walk('app/_components/chat'),
  ...walk('app/proposals'),
  ...walk('app/dashboard/[eventId]/messages'),
  ...['amendment-builder', 'appointments-section', 'chat-amendment-card', 'chat-appointment-card', 'chat-message-stream', 'chat-thread-views', 'confirm-form', 'lock-answer-forms', 'lock-deal-button', 'negotiation-composer-menu', 'not-received-form', 'proposal-maker', 'propose-new-time-form', 'schedule-suggest-chip'].map((n) => `app/_components/${n}.tsx`),
];

test('an answer both sides share is never a bare form', () => {
  const bare: string[] = [];
  let guarded = 0;
  for (const file of SHARED) {
    const src = read(file);
    guarded += (src.match(/<(?:NotThroughForm|SafeForm)\b/g) ?? []).length;
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (n: ts.Node) => {
      if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && n.tagName.getText() === 'form') {
        const action = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === 'action') as ts.JsxAttribute | undefined;
        const init = action?.initializer;
        // An inline `async` action catches for itself (the test above); a string is a plain address.
        if (init && ts.isJsxExpression(init) && init.expression && !ts.isArrowFunction(init.expression)) bare.push(`${file} ${init.getText()}`);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  assert.ok(guarded >= 30, `only ${guarded} guarded forms found: the scan has gone blind`);
  assert.deepEqual(bare, [], `a lost request here takes the whole screen. Use NotThroughForm (or SafeForm on a host page):\n${bare.join('\n')}`);
});

test('the shop reads a region by its name, never its code', () => {
  const page = read('app/vendor-dashboard/clients/[eventId]/page.tsx');
  assert.doesNotMatch(page.replace(/regionLabel\(brief\.event\.region\)/g, ''), /brief\.event\.region/);
});

test('a yes the server refuses is said inside the full-screen ask that covers the chat', () => {
  const page = read('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(page, /\{lockAnswer\?\.tone === 'refused' \? <LockAnswerLine notice=\{lockAnswer\} \/> : null\}\s*<LockRequestAnswer\s*layout="blocker"/);
});
