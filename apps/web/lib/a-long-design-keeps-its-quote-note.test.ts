/**
 * 📝 A LONG DESIGN KEEPS ITS QUOTE NOTE (23 Dec 2026). The note above a quote stopped at 500 characters, so a long maker
 * design lost its end in the middle of a word and nobody was told.
 *   1 · a note that fits is whole; a longer one ends at a whole line and says it was cut;
 *   2 · the makers hand the whole design in, and only the form clips it;
 *   3 · the form says so when it was cut.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QUOTE_NOTE_MAX, openingQuoteNote } from './make-a-quote';
import { stripComments } from './strip-comments';

const read = (rel: string) => stripComments(readFileSync(join(__dirname, '..', rel), 'utf8'));

test('1 · whole when it fits, else cut at a whole line', () => {
  const fits = 'x'.repeat(QUOTE_NOTE_MAX);
  assert.deepEqual(openingQuoteNote(fits), { note: fits, cut: false });
  assert.deepEqual(openingQuoteNote('Shape: ball gown\nTrain: chapel\nVeil: cathedral', 32), { note: 'Shape: ball gown\nTrain: chapel', cut: true });
  // A line that ends exactly at the limit is kept; one long line with no break is cut at the limit.
  assert.deepEqual(openingQuoteNote('abc\ndef\nghi', 7), { note: 'abc\ndef', cut: true });
  assert.deepEqual(openingQuoteNote('abcdefghij', 4), { note: 'abcd', cut: true });
});

test('2 · no maker cuts its own note', () => {
  for (const f of ['cake-maker', 'bag-maker', 'bouquet-maker', 'gown-maker', 'shoe-maker', 'jewel-set', 'ring-maker', 'jewel-maker']) {
    assert.doesNotMatch(read(`lib/${f}.ts`), /\.join\('\\n'\)\s*\.slice\(0, \d+\)/, `${f} cuts its note before the form can say so`);
  }
  assert.doesNotMatch(read('app/_components/chat/cards/cake-design-card.tsx'), /cakeQuoteNote\(design\)\.slice/);
});

test('3 · the form uses the one limit and says when the note was cut', () => {
  const card = read('app/_components/chat/cards/make-quote-card.tsx');
  assert.match(card, /openingQuoteNote\(startNote\)/);
  assert.match(card, /maxLength=\{QUOTE_NOTE_MAX\}/);
  assert.match(card, /opening\.cut \? \(\s*<p[^>]*data-make-quote-note-cut=""/);
});
