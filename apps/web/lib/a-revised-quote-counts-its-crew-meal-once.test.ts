/**
 * 🍱 A REVISED QUOTE COUNTS ITS CREW MEAL ONCE (CHAT-31 · walk 16 Nov 2026).
 *
 * The supplier opened "Update this quote" on an accepted ₱8,750 quote and the editor said ₱10,500. Read from the live
 * row (S89J-EV66BY94V6, prod SELECT, 16 Nov): ONE sent version, no per-guest line — Ceremony Sound Kit ₱12,000 +
 * Crew meal ₱1,750 − Discount ₱5,000 = ₱8,750. The ₱1,750 gap
 * was the crew meal, counted twice: the stored line seeded as a line, and the builder's crew row started at a charge of its
 * own. Now the row that wrote the charge takes it back and the line is not seeded, so it is counted once, whatever is chosen.
 *
 * What would silently undo it: the builder's crew row opening with anything but what the replaced quote said, or the seed
 * leaving the line in beside its row.
 *
 * The figures are the walk's own row, not prices.
 * SABOTAGE (seen red, restored): `mode: revision ? 'included' : …` → `mode: coupleCrewProvider ? 'offset' : 'charge'`.
 *
 * Run: cd apps/web && npx tsx --test lib/a-revised-quote-counts-its-crew-meal-once.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { seedQuoteRevision } from './quote-revision-seed';
import { wayLineItems } from './quote-receipt';
import { stripComments } from './strip-comments';

const WALK_ROW = {
  public_id: 'S89J-EV66BY94V6',
  title: 'Ceremony Sound Kit',
  total_centavos: 875_000,
  status: 'accepted',
  sent_at: null,
  rendered_body: '',
  valid_until: null,
  payment_method_ids: [],
  merge_snapshot: null,
  line_items: [
    { basis: 'flat', label: 'Ceremony Sound Kit', detail: null, card_id: 'card-a', amount_centavos: 1_200_000 },
    { label: '2 wireless handheld mics', detail: 'Complimentary', card_id: 'card-a', amount_centavos: null },
    { label: 'Crew meal', detail: '5 crew × ₱350/head', amount_centavos: 175_000 },
    { label: 'Transportation', detail: 'Quoted after site check', amount_centavos: null },
    { label: 'Discount', detail: 'First couple · ₱5,000 off', from_offer_id: 'S89D-X', amount_centavos: -500_000 },
  ],
};

test('the charge comes back in its own row, not beside it, and the quote adds back to the accepted total', () => {
  const seed = seedQuoteRevision(WALK_ROW);
  assert.deepEqual(seed.lines.filter((l) => /crew meal/i.test(l.label)), [], 'the charge is a line AND a row');
  assert.deepEqual(seed.ways.crew, { mode: 'charge', size: 5, perHeadPhp: 350 });
  const rowsPhp = (ways: typeof seed.ways) => wayLineItems(ways).reduce((s, l) => s + (l.amount_centavos ?? 0), 0) / 100;
  const offerOff = seed.offer?.offPhp ?? 0;
  const linesPhp = seed.lines.reduce((s, l) => s + (l.free ? 0 : l.flatPhp), 0);
  assert.equal(linesPhp + rowsPhp(seed.ways) - seed.discountPhp - offerOff, 8750, 'the update must open at the accepted ₱8,750');
  // Chosen "Charge" again with one more crew: counted once.
  assert.equal(rowsPhp({ ...seed.ways, crew: { ...seed.ways.crew, size: 6 } }), 2100);
});

test('a quote that said nothing of crew meal or transport opens with neither chosen', () => {
  const seed = seedQuoteRevision({ ...WALK_ROW, line_items: WALK_ROW.line_items.slice(0, 2) });
  assert.deepEqual([seed.ways.crew.mode, seed.ways.transport.mode], [null, null]);
  const other = seedQuoteRevision({ ...WALK_ROW, line_items: [{ label: 'Crew meal', detail: 'For the team', amount_centavos: 175_000 }] });
  assert.deepEqual([other.lines.length, other.ways.crew.mode], [1, null], 'a line written by hand stays a line');
});

test('the builder opens its two rows with what the replaced quote said', () => {
  const src = stripComments(
    readFileSync(path.join(__dirname, '..', 'app', '_components', 'proposal-maker.tsx'), 'utf8'),
  );
  assert.match(src, /useState<Crew>\(revision \? revision\.ways\.crew : unsaidWays\.crew\)/);
  assert.match(src, /li\.push\(\.\.\.wayLineItems\(\{ crew, transport \}\)\);/);
});
