/**
 * 💬 AN ASK SAYS IT WAS ASKED (walk 13 Nov 2026). "Ask for a quote" on a supplier card in More to compare saves the
 * supplier first (a thread needs a pick), and the card then said "Saved to Mobile Bar." over an inquiry already sent.
 * The card now names the ask, and offers no Undo (an Undo would remove the pick, not the ask).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inlineMoreAskedNote, inlineMoreSavedNote } from '@/lib/explore-info-copy';
import { stripComments } from '@/lib/strip-comments';

test('the words', () => {
  assert.equal(inlineMoreAskedNote('SetnaProd'), 'Asked SetnaProd for a quote.');
  assert.equal(inlineMoreAskedNote('  '), 'Asked for a quote.');
  assert.equal(inlineMoreSavedNote('Mobile Bar'), 'Saved to Mobile Bar.', 'a plain Save still says where it went');
});

test('My list says the ask once Ask for a quote is pressed, with no Undo; a refused ask is said, with Try again', () => {
  // Owner 3 Dec 2026: retire the old bench — the inline "More to compare" card left with it; the ask is My list's
  // checkout now, and the same rule holds there: it names the ask and never offers an Undo over it.
  const src = stripComments(readFileSync(join(import.meta.dirname, '..', 'app/dashboard/[eventId]/vendors/_components/my-list.tsx'), 'utf8'));
  const ask = src.slice(src.indexOf('const ask = () =>'), src.indexOf('if (view.count === 0)'));
  assert.ok(ask.length > 0, 'the ask handler moved');
  assert.match(ask, /setToast\(\{ tone: 'ok', words: `Asked \$\{formatCount\(sent\)\} for a quote` \}\)/, 'the ask no longer says it was asked');
  assert.ok(!/undo/.test(ask), 'an Undo over an ask would remove the pick, not the ask');
  assert.match(ask, /words: \[`Couldn't ask \$\{failed\.join\(', '\)\}\.`, \.\.\.why\]\.join\(' '\), retry: ask \}\)/, 'a refused ask must be said');
  assert.match(ask, /if \(res\.status === 'error'\) why\.add\(res\.message\);/, 'why it was refused must be said');
});
