/**
 * 👥 WALKTHROUGH 3 (30 Nov 2026): THE COUPLE'S CHAT HEADER SAYS WHEN ITS COUNT IS THE ESTIMATE.
 *
 * Wanda & Indigo ↔ Liwanag: the header read "~150 guests" while the list had 6 and the quote said "Now 5 pax". The
 * number is deliberate — the live pax is max(estimate, list) until Finalize (`resolveLivePax`, Adaptive Pax Pricing),
 * the count a supplier prices against — so it stays; the header now names it "your estimate" when the estimate set it.
 *
 * Properties:
 *   1 · `livePaxOf` gives exactly the number `resolveLivePax` always gave, in every branch;
 *   2 · `fromEstimate` is true only when the estimate beat the list — never once Finalized, never on an unread count;
 *   3 · the header draws the estimate words from that one flag, and `resolveLivePax` reads through `livePaxOf`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { YOUR_ESTIMATE, livePaxOf } from './live-pax-source';

const open = (estimatedPax: number | null) => ({ locked: false, finalPax: null, estimatedPax });

test('1 · the number is unchanged: max(estimate, list), the frozen count, null, or unread', () => {
  assert.equal(livePaxOf(open(150), 6).pax, 150);
  assert.equal(livePaxOf(open(150), 170).pax, 170);
  assert.equal(livePaxOf(open(null), 0).pax, null);
  assert.equal(livePaxOf(open(null), 4).pax, 4);
  assert.equal(livePaxOf({ locked: true, finalPax: 120, estimatedPax: 150 }, null).pax, 120);
  assert.equal(livePaxOf({ ...open(150), unread: true }, 6).pax, 'unread');
  assert.equal(livePaxOf(open(150), null).pax, 'unread');
});

test('2 · fromEstimate only when the estimate beat the list', () => {
  assert.equal(livePaxOf(open(150), 6).fromEstimate, true, 'Wanda & Indigo: 150 estimate over a 6-guest list');
  assert.equal(livePaxOf(open(150), 150).fromEstimate, false);
  assert.equal(livePaxOf(open(150), 170).fromEstimate, false);
  assert.equal(livePaxOf({ locked: true, finalPax: 150, estimatedPax: 150 }, null).fromEstimate, false);
  assert.equal(livePaxOf({ ...open(150), unread: true }, 6).fromEstimate, false);
});

test('3 · the header names the estimate from the flag; resolveLivePax reads through livePaxOf', () => {
  assert.equal(YOUR_ESTIMATE, 'Your estimate');
  const page = readFileSync(join(__dirname, '../app/dashboard/[eventId]/messages/[threadId]/page.tsx'), 'utf8');
  assert.match(page, /resolveLivePaxWithSource\(supabase, thread\.event_id\)/);
  assert.match(page, /headerPaxIsEstimate = [^\n]*livePaxSourced\.fromEstimate/);
  assert.match(page, /\{headerPaxIsEstimate \? <span data-header-pax="estimate"> · \{YOUR_ESTIMATE\.toLowerCase\(\)\}<\/span> : null\}/);
  const pax = readFileSync(join(__dirname, 'pax.ts'), 'utf8');
  assert.match(pax, /return \(await resolveLivePaxWithSource\(supabase, eventId\)\)\.pax;/, 'resolveLivePax decides on its own again');
  assert.match(pax, /return livePaxOf\(fin, headcount\)/);
});
