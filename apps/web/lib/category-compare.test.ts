/**
 * S8 · COMPARE IN A CATEGORY — drawing `prototypes/suppliers_simplest_2026-12-02/` (3 Dec 2026). The quote is on top
 * (what a couple chooses on); with no quote, the card's "from" and Ask for a quote. A read that failed says
 * "Couldn't read", never a blank that looks like "none". The screen is the house full-screen view and writes nothing
 * of its own — ★ is My list's own ★, handed in.
 *
 * Sabotage (3 Dec 2026, each red once, then restored): the quote cell ignores the quote (1 red); a failed quote read
 * drawn as "—" (2 red); an asked supplier with no quote offered "See quote" (3 red); the screen imports a write
 * (5 red); the no-day door says Help me choose (6 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { categoryCanCompare, compareColumnOf, compareCountLine, COMPARE_WORDS } from './category-compare';
import type { ListRow } from './my-list';
import { formatPhp } from './php';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
const NOW = Date.UTC(2026, 11, 3);

const row = (over: Partial<ListRow> = {}): ListRow => ({
  vendorId: 'ev-1',
  name: 'Habi Photo Co.',
  photoUrl: null,
  tile: 'photo_video',
  planGroupId: 'pg-photo',
  state: 'not_asked',
  line: 'Not asked yet',
  starred: false,
  starLocked: false,
  href: '/v/habi?service=s1',
  marketplaceVendorId: 'vp-1',
  threadId: null,
  takenOn: null,
  link: null,
  ownRecord: null,
  quotePhp: null,
  ...over,
});

test('1 · the quote is on top; with none, the card’s "from"; with neither, said', () => {
  assert.deepEqual(compareColumnOf(row(), 45000, { fromPhp: 30000 }, NOW).quote, { words: formatPhp(45000), from: false });
  assert.deepEqual(compareColumnOf(row(), null, { fromPhp: 30000 }, NOW).quote, { words: `from ${formatPhp(30000)}`, from: true });
  assert.deepEqual(compareColumnOf(row(), null, {}, NOW).quote, { words: COMPARE_WORDS.noPrice, from: true });
  assert.notEqual(compareColumnOf(row(), null, {}, NOW).quote.words, formatPhp(0), 'no price is never ₱0');
});

test('2 · a failed read says "Couldn’t read" — never "—", which reads as "none"', () => {
  const c = compareColumnOf(row(), null, { validUntil: 'unread', included: 'unread', replies: 'unread' }, NOW);
  assert.equal(c.goodUntil, COMPARE_WORDS.unread);
  assert.equal(c.included, COMPARE_WORDS.unread);
  assert.equal(c.replies, COMPARE_WORDS.unread);
  const read = compareColumnOf(row(), null, { validUntil: '2026-12-10', included: ['2 shooters', '10 hours'] }, NOW);
  assert.equal(read.goodUntil, 'Dec 10');
  assert.equal(read.included, '2 shooters · 10 hours');
  assert.equal(compareColumnOf(row(), null, { reviewCount: 0 }, NOW).rating, COMPARE_WORDS.noReviews);
  assert.equal(compareColumnOf(row(), null, { rating: 4.9, reviewCount: 38 }, NOW).rating, '★4.9 · 38');
});

test('3 · one press per column: See quote only for a quote that exists', () => {
  assert.deepEqual(compareColumnOf(row(), null, {}, NOW).action, { kind: 'ask', href: '/v/habi?service=s1' });
  const asked = row({ state: 'asked', threadId: 't-1', href: '/dashboard/e/messages/t-1' });
  assert.equal(compareColumnOf(asked, null, {}, NOW).action?.kind, 'chat');
  assert.equal(compareColumnOf({ ...asked, state: 'quote_in' }, 45000, {}, NOW).action?.kind, 'quote');
  // Added by hand, never asked: no shop to ask, no chat — nothing to press.
  assert.equal(compareColumnOf(row({ marketplaceVendorId: null }), null, {}, NOW).action, null);
});

test('4 · the date row, in calendar truth’s words; the count line; two to compare', () => {
  assert.deepEqual(compareColumnOf(row(), null, { dateFit: 'free' }, NOW).date, { words: COMPARE_WORDS.free, tone: 'ok' });
  assert.deepEqual(compareColumnOf(row(), null, { dateFit: 'booked' }, NOW).date, { words: COMPARE_WORDS.taken, tone: 'bad' });
  assert.equal(compareCountLine(2, 4), '2 of 4 · swipe for more');
  assert.equal(compareCountLine(2, 2), '2 side by side');
  assert.equal(categoryCanCompare([1]), false);
  assert.equal(categoryCanCompare([1, 2]), true);
});

test('5 · the screen writes nothing of its own: ★ is handed in, every other press is a link', () => {
  const src = stripComments(readFileSync(join(WEB, 'app/dashboard/[eventId]/vendors/_components/category-compare.tsx'), 'utf8'));
  assert.doesNotMatch(src, /from '\.\.\/[a-z-]*actions'|from '@\/[^']*actions'|fetch\(|\.from\(/, 'Compare grew a write of its own');
  assert.match(src, /onClick=\{\(\) => onStar\(row\)\}/);
  assert.match(src, /<RiseScreen\b[\s\S]*?data="category-compare"/);
  assert.match(src, /compareColumnOf\(r, r\.quotePhp, facts\[r\.vendorId\], nowMs\)/, 'the quote is not My list’s own figure');
});

test('6 · Help me choose needs a day — with none, the same door sets one', () => {
  const src = stripComments(readFileSync(join(WEB, 'app/dashboard/[eventId]/vendors/_components/category-compare.tsx'), 'utf8'));
  assert.match(src, /label=\{hasDay \? COMPARE_WORDS\.help : COMPARE_WORDS\.setDate\}/);
  assert.match(src, /onClick=\{\(\) => openSuppliersFactSheet\('date', hasDay\)\}/);
});
