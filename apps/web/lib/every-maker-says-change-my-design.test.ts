/**
 * 🛡 EVERY MAKER REOPENS THE COUPLE'S OWN DESIGN WITH THE SAME WORDS: "CHANGE MY DESIGN".
 *
 * Owner, 22 Dec 2026: "keep building the next versions of the makers" — the maker walkthrough's leftovers. On the
 * couple's own sent design card the Cake and Shoe said "Change my design", while the Gown said "Open in Gown Maker", the
 * Bag "Open in Bag Maker" and the Jewellery card "Open in Ring Maker" / "Open in Jewellery Maker" for the same press
 * (reopen this design, change it, send a new version). All five now say "Change my design". The Gown's shared-look card
 * (a look the SHOP shared, not hers yet) keeps "Open in Gown Maker" — there is no "my design" to change there.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { GOWN_CARD_WORDS } from '@/lib/gown-maker';
import { RING_CARD_WORDS } from '@/lib/ring-maker';
import { BAG_CARD_WORDS } from '@/lib/bag-maker';
import { SHOE_CARD_WORDS } from '@/lib/shoe-maker';
import { BOUQUET_CARD_WORDS } from '@/lib/bouquet-maker';

const WEB = join(__dirname, '..');
const src = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

test('the four card word sets say Change my design', () => {
  // 💐 The Bouquet Maker's card (B2, 22 Dec 2026) says the same from its first day.
  for (const w of [GOWN_CARD_WORDS, RING_CARD_WORDS, BAG_CARD_WORDS, SHOE_CARD_WORDS, BOUQUET_CARD_WORDS]) assert.equal(w.open, 'Change my design');
  assert.equal(GOWN_CARD_WORDS.lookOpen, 'Open in Gown Maker', 'the shop’s shared look is not her design yet');
});

test('each reopen button draws those words, and no card names its maker on the reopen press', () => {
  assert.match(src('app/_components/chat/cards/cake-design-card.tsx'), /label="Change my design" onClick=\{\(\) => setChanging\(true\)\}/);
  assert.match(src('app/_components/chat/cards/gown-design-card.tsx'), /label=\{W\.open\} onClick=\{\(\) => setReopen\(true\)\} data-gown-reopen/);
  assert.match(src('app/_components/chat/cards/gown-design-card.tsx'), /label=\{W\.lookOpen\} onClick=\{\(\) => setOpen\(true\)\} data-gown-look-open/);
  assert.match(src('app/_components/chat/cards/shoe-design-card.tsx'), /label=\{W\.open\} onClick=\{\(\) => setReopen\(true\)\} data-shoe-reopen/);
  assert.match(src('app/_components/chat/cards/bag-design-card.tsx'), /label=\{W\.open\} onClick=\{\(\) => setReopen\(true\)\} data-bag-reopen/);
  assert.match(src('app/_components/chat/cards/bouquet-design-card.tsx'), /label=\{W\.open\} onClick=\{\(\) => setReopen\(true\)\} data-bouquet-reopen/);
  const ring = src('app/_components/chat/cards/ring-design-card.tsx');
  assert.equal((ring.match(/data-ring-reopen=""/g) ?? []).length, 2, 'a ring set and a jewellery set');
  const labels = [...ring.matchAll(/label=\{?([^ ]+?)\}? onClick=\{\(\) => setReopen\(true\)\} data-ring-reopen/g)].map((m) => m[1]);
  assert.deepEqual(labels.sort(), ['W.open', 'words.open']);
  assert.match(ring, /open: W\.open \}/);
  for (const f of ['bag', 'bouquet', 'cake', 'gown', 'ring', 'shoe']) {
    assert.doesNotMatch(src(`app/_components/chat/cards/${f}-design-card.tsx`), /'Open in (Ring|Jewellery|Bag) Maker'|"Open in (Ring|Jewellery|Bag) Maker"/);
  }
});
