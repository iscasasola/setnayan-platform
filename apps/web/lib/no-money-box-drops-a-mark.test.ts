/**
 * NO MONEY BOX TAKES MARKS OUT OF WHAT IS TYPED. "2,500.50" with its point removed is 250,050. A typed amount is read by
 * `lib/read-pesos.ts`; an amount row and `PesosInput` do that for their screens.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { parseAmountInput } from './service-customization-draft';
import { parseCardPrice } from './supplier-onboarding';
import { wholePesosText } from './read-pesos';

/** Files still on their own reader, each with its reason. A new one is a new fault. */
const LEFT: Record<string, string> = {
  'app/admin/app-performance/_components/fx.tsx': 'a figure we print, counted up on screen; nobody types it',
  'lib/service-card-snapshot.ts': 'reads what the amount rows posted, for a preview',
  'lib/canvas-form-snapshot.ts': 'reads what the amount rows posted, for a preview',
};
const STRIPS = /\.replace\(\s*\/\[\^(?:\\d|0-9)\.?\]\/g/;
const MONEY = /price|amount|php\b|peso|budget|cost|\bfee\b|refund|cash|centavo/i;

function* files(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) yield p;
  }
}

test('no line about money strips the marks out of a typed amount', () => {
  const found: string[] = [];
  for (const root of ['app', 'lib', 'components'])
    for (const f of files(root)) {
      const raw = readFileSync(f, 'utf8');
      if (!STRIPS.test(raw)) continue;
      stripComments(raw)
        .split('\n')
        .forEach((line) => {
          if (STRIPS.test(line) && MONEY.test(line) && !(f in LEFT) && f !== 'lib/peso-as-you-type.ts') found.push(`${f}: ${line.trim().slice(0, 140)}`);
        });
    }
  assert.deepEqual(found, []);
});

test('the makers and the claim screens read whole pesos, and never a hundred times the amount', () => {
  assert.equal(parseAmountInput('2,500'), 250_000);
  assert.equal(parseAmountInput('2,500.50'), 0);
  assert.equal(parseCardPrice('₱12,500'), 12_500);
  assert.equal(parseCardPrice('2.500'), null);
  assert.equal(wholePesosText('2,500.50'), '');
  assert.equal(wholePesosText('₱2,500.00'), '2500');
});

test('the shared box refuses through the shared rule and gives the held amount back', () => {
  const src = stripComments(readFileSync('app/_components/pesos-input.tsx', 'utf8'));
  assert.match(src, /amountTyped\(text, start\.current, centavos\)/);
  assert.match(src, /if \(r\.kind === 'wrong'\) \{\s*setWrong\(r\.words\);\s*tell\(start\.current\);/);
  assert.match(src, /else if \(r\.kind === 'amount'\) onLeave\?\.\(r\.text\)/);
});

test('a form never goes out around a refused amount: not with Enter, not with the button', () => {
  const src = stripComments(readFileSync('app/_components/pesos-input.tsx', 'utf8'));
  // Typing: a text that does not read hands back the amount the box had, never its good beginning, and makes the box
  // not valid, which is what holds the form's own Enter and submit press.
  assert.match(src, /setCustomValidity\(r\.kind === 'wrong' \? r\.words : ''\);[\s\S]{0,80}tell\(r\.kind === 'amount' \? r\.text : start\.current\);/);
  // The reason is said in our words, under the box.
  assert.match(src, /validity\.customError\) \{\s*e\.preventDefault\(\);\s*setWrong\(e\.currentTarget\.validationMessage\);/);
  // Leaving the box by pressing the button is one press: still held, then free again.
  assert.match(src, /box\.setCustomValidity\(r\.words\);\s*over\.current = window\.setTimeout\(\(\) => box\.setCustomValidity\(''\), PRESS_MS\);/);
  assert.match(src, /onFocus=\{\(e\) => \{\s*start\.current = value;\s*window\.clearTimeout\(over\.current\);\s*e\.currentTarget\.setCustomValidity\(''\);/);
  // No form that holds such a box switches the browser's check off.
  for (const f of files('app')) {
    const code = readFileSync(f, 'utf8');
    if (code.includes('<PesosInput')) assert.doesNotMatch(code, /\bnoValidate\b/, f);
  }
});

test('the bundle maker reads its amounts through the shared box, and Save sends nothing around a refused one', () => {
  const src = stripComments(readFileSync('app/vendor-dashboard/packages/_components/package-editor.tsx', 'utf8'));
  assert.equal(src.match(/<PesosInput\b/g)?.length, 5);
  assert.doesNotMatch(src, /inputMode="(?:decimal|numeric)"/);
  const save = src.slice(src.indexOf('const save = () => {'), src.indexOf('await savePackage('));
  assert.match(save, /box\.validity\.customError\);\s*if \(unread\) \{\s*unread\.checkValidity\(\);\s*return;/);
});

test('the tour’s Done keeps the sheet open when the box refuses its amount, and closes it otherwise', () => {
  const src = readFileSync(join(process.cwd(), 'app/tour/budget/_components/tour-budget-planner.tsx'), 'utf8');
  assert.match(src, /stay\.current = box instanceof HTMLInputElement && box\.id === 'tour-tilt-amount' && !readsAsAmount\(box\.value\);/);
  assert.match(src, /if \(!stay\.current\) onClose\(\);\s*stay\.current = false;/);
  assert.doesNotMatch(src, /commitDraft/);
});
