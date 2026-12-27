/**
 * AN AMOUNT ROW KEEPS THE AMOUNT IT HAS. Opened and left, it writes nothing and refuses nothing, whatever it holds. Typed
 * in, it takes the amount as written, or says why not and keeps the one it had.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { keepAmountOutcome, amountWords, type FieldExit } from './form-row';
import { pesosInField, boxPesos, plainPesos, typedPesos, typedCentavos, PESOS_WHOLE_ONLY, PESOS_UNCLEAR, PESOS_BELOW_ZERO } from './read-pesos';
import { stripComments } from './strip-comments';

const EXITS: FieldExit[] = ['enter', 'tab', 'tab-back', 'tap-out', 'escape', 'x'];
/** Everything the app puts into an amount row: a number as text, a column's text, an amount as we print it, nothing. */
const STORED = ['', '0', '1', '2500', '2500.5', '2500.50', '2,500.50', '₱2,500.50', '80000.00', '0.75', '1234567.89', '9999999999.99', '833.3333', String(0.1 + 0.2)];

test('🔴 opened and left: nothing is written, whatever it holds and whether or not the row takes centavos', () => {
  for (const before of STORED)
    for (const centavos of [true, false])
      for (const exit of EXITS)
        assert.deepEqual(keepAmountOutcome({ exit, typed: pesosInField(before), before, centavos }), { kind: 'as-it-was' }, `${before} ${exit} ${centavos}`);
});

test('the same amount written another way is not a change either', () => {
  for (const typed of ['2500.50', '2,500.5', '₱2,500.50', '2 500.50']) assert.equal(keepAmountOutcome({ exit: 'enter', typed, before: '2500.5', centavos: false }).kind, 'as-it-was');
});

test('what is typed is kept as written, or refused in words', () => {
  const keep = (typed: string, centavos: boolean, before = '100') => keepAmountOutcome({ exit: 'tap-out', typed, before, centavos });
  assert.deepEqual(keep('2,500.50', true), { kind: 'send', text: '2500.50' });
  assert.deepEqual(keep('2,500.5', true), { kind: 'send', text: '2500.50' });
  assert.deepEqual(keep('2,500', false), { kind: 'send', text: '2500' });
  assert.deepEqual(keep('', false), { kind: 'send', text: '' });
  assert.deepEqual(keep('0', false), { kind: 'send', text: '0' });
  for (const [typed, centavos, words] of [
    ['2,500.50', false, PESOS_WHOLE_ONLY],
    ['2.500', true, PESOS_UNCLEAR],
    ['2,50', true, PESOS_UNCLEAR],
    ['-500', true, PESOS_BELOW_ZERO],
  ] as const) {
    const r = keep(typed, centavos);
    assert.equal(r.kind === 'wrong' && r.words, words, typed);
  }
  assert.equal(keepAmountOutcome({ exit: 'enter', typed: ' ', before: '5', required: true }).kind, 'still-needed');
});

test('what is shown is what is held, and what is held reads back the same', () => {
  assert.equal(amountWords('2500.5'), '₱2,500.50');
  assert.equal(amountWords('2500'), '₱2,500');
  for (const php of [0.05, 0.75, 2500, 2500.5, 1234567.89]) {
    assert.equal(boxPesos(plainPesos(php)), php);
    assert.equal(boxPesos(String(php)), php);
    assert.equal(typedPesos(pesosInField(String(php))), php);
    assert.equal(typedCentavos(String(php)), Math.round(php * 100));
  }
  assert.equal(typedPesos('2,500.'), 2500, 'on the way to 2,500.50');
  assert.equal(typedPesos('2.500'), 0, 'an unclear amount is no amount');
});

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : []));

test('both rows refuse through that one rule, and a refused amount is never held or told', () => {
  const row = stripComments(readFileSync('app/_components/form-row.tsx', 'utf8'));
  assert.match(row, /keepAmountOutcome\(\{ exit, typed, before: shown, centavos, required \}\)/);
  assert.match(row, /onType\?\.\(out\.kind === 'send' \|\| \(out\.kind === 'wrong' && !amount\) \? out\.text : shown\)/);
  assert.match(row, /if \(!amount\) setShown\(out\.text\);/);
  const line = stripComments(readFileSync('app/_components/form-row-line.tsx', 'utf8'));
  assert.match(line, /keepAmountOutcome\(\{ exit, typed, before: amount\.value \}\)/);
  assert.match(line, /setWrong\(out\.kind === 'wrong' \? out\.words : null\)/);
});

test('a chat card that reads centavos has rows that take them', () => {
  for (const f of files('app/_components/chat/cards')) {
    const src = stripComments(readFileSync(f, 'utf8'));
    for (const m of src.matchAll(/<TypedRow\b[\s\S]*?\/>/g))
      if (/\samount\s/.test(m[0])) assert.match(m[0], /\samount\s+centavos\s/, `${f}\n${m[0]}`);
  }
});
