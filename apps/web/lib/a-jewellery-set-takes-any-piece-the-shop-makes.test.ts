/**
 * 💎 A JEWELLERY SET TAKES ANY PIECE THE SHOP MAKES — AND THE JEWELLER'S MAKE A QUOTE SHOWS THE SET — V2.1.
 *
 * Owner, 22 Dec 2026, verbatim: *"keep building the next versions of the makers"*. After PR #9193 a piece could join a
 * set only if the couple had opened its tab in that session. Now:
 *
 *   1. Send offers EVERY other piece the jeweller makes. One not designed yet reads "Add …" and joins with the maker's
 *      starting design, fitted to what the shop offers (the same check a single send runs passes on it). It says so,
 *      with an Open button; opening from Send keeps the set together (the piece left joins it).
 *   2. Unticking a piece added only for the set drops its starting design; a piece the couple designed is kept.
 *   3. The jeweller's Make a quote shows which lines came together as ONE set: a "Jewellery set" box, each line under its
 *      piece, the card's own line named. Any other quote is drawn exactly as before (no `set`).
 *   4. The set's prefill is a single design's prefill plus the set (same offer, same lines), never a new price.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { fitJewelConfig, fullJewelOffer, jewelOfferFrom, sanitizeJewelConfig, startingJewel } from './jewel-config';
import { fitRingConfig, sanitizeRingConfig, startingRingConfig } from './ring-config';
import { jewelQuoteOf } from './jewel-maker';
import { ringQuoteOf, ringQuotePrefill, ringShopTemplate } from './ring-maker';
import { jewelSetQuoteOf, jewelSetQuotePrefill } from './jewel-set';

const src = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));

test('1 · a piece not designed yet joins with a starting design the send check passes', () => {
  const offer = jewelOfferFrom(fullJewelOffer() as never);
  assert.ok(sanitizeRingConfig(fitRingConfig(startingRingConfig(), offer), offer).ok, 'rings');
  for (const k of ['earrings', 'necklace', 'headpiece'] as const) assert.ok(sanitizeJewelConfig(fitJewelConfig(startingJewel(k), offer), offer).ok, k);
  const d = src('app/_components/ring-maker/ring-designer.tsx');
  assert.match(d, /const others = offer\.pieces\.filter\(\(k\) => k !== kind\);/, 'every other piece the shop makes, not only ones opened');
  assert.match(d, /drafts\.current\.ring = fitRingConfig\(startingRingConfig\(\), offer\)/);
  assert.match(d, /drafts\.current\.other\[k\] = fitJewelConfig\(startingJewel\(k\), offer\)/);
  assert.match(d, /setPicked\(\(p\) => \(p\.includes\(kind\) \? p : \[\.\.\.p, kind\]\)\);\s*openPiece\(/, 'Open from Send keeps the set together');
  const parts = src('app/_components/ring-maker/ring-parts.tsx');
  assert.match(parts, /`Add \$\{o\.label\.toLowerCase\(\)\}`/);
  assert.match(parts, /data-ring-set-open=\{o\.kind\}/);
});

test('2 · unticking a piece added only for the set drops its starting design', () => {
  const d = src('app/_components/ring-maker/ring-designer.tsx');
  const toggle = d.slice(d.indexOf('toggle: (raw) =>'), d.indexOf('open: (k) =>'));
  assert.match(toggle, /if \(added\.includes\(k\)\) \{[\s\S]*delete drafts\.current\.other\[k\]/);
});

test('3 · Make a quote shows the set; other quotes are unchanged', () => {
  const card = src('app/_components/chat/cards/make-quote-card.tsx');
  assert.match(card, /\{set \? <SetLines set=\{set\} extras=\{extras\} \/> : null\}/);
  assert.match(card, /extras\.length > 0 && !set \?/, 'the plain extras list is kept for every other quote');
  assert.match(card, /These lines came together as one set/);
  assert.match(card, /data-make-quote-set-piece=\{r\.piece\}/);
  assert.match(card, /import type \{ JewelSetQuoteGroup \} from '@\/lib\/jewel-set'/, 'the quote card carries no jewellery code');
  assert.match(src('app/_components/chat/cards/ring-design-card.tsx'), /prefill=\{jewelSetQuotePrefill\(quote, cards, parts\.map\(\(p\) => p\.kind\)\)\}/);
});

test('4 · the set prefill is the single prefill plus the set, never a new price', () => {
  const lib = ringShopTemplate();
  const ring = startingRingConfig();
  const ear = startingJewel('earrings');
  const q = jewelSetQuoteOf([
    { kind: 'earrings', title: 'Earrings', quote: jewelQuoteOf(lib, ear) },
    { kind: 'ring', title: 'Rings', quote: ringQuoteOf(lib, ring) },
  ]);
  const p = jewelSetQuotePrefill(q, [], ['earrings', 'ring']);
  const { set, ...rest } = p;
  assert.deepEqual(rest, ringQuotePrefill(q, []));
  assert.deepEqual(set.pieces, ['Rings', 'Earrings']);
  assert.equal(set.title, 'Rings and earrings');
  assert.equal(set.cardLine, q.lines[0]?.label ?? null);
});
