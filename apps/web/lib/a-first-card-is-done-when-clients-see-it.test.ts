/**
 * 🃏 Today's card step is done once a card is on the shop's page, or is complete and kept off it. A card that still
 * lacks its cover, price or what's included is named with what is left, and the row opens that card.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { toFinishWords } from './service-publish-gate';
import { cardToFinish, todaySetupRows, type UnfinishedCard } from './supplier-setup';
import { pageIsHeld, type BasicSetupHold } from './basic-setup-gate';
import { buildFirstStepsRail } from './vendor-first-steps';

const row = (serviceCount: number, unfinishedCard: UnfinishedCard | null, hold: BasicSetupHold | null = null) =>
  todaySetupRows({
    rail: buildFirstStepsRail({ verified: false, profileDone: 1, profileTotal: 8, serviceCount, unfinishedCard, docsStatus: 'none', docsIn: 0, docsTotal: 4, submitMissing: [], customerCount: 0 }),
    checklist: [],
    alertsOn: null,
    pay: 'none',
    hold,
  }).find((r) => r.key === 'setup-card')!;

test('1 · a card that lacks something stays open, says what, and opens itself', () => {
  const r = row(1, { id: 'c1', unmet: ['cover', 'inclusions'] });
  assert.deepEqual([r.done, r.label, r.line, r.href], [false, 'Finish your first service card', 'Add a cover photo and what’s included', '/vendor-dashboard/services/c1']);
  assert.equal(row(1, { id: 'c1', unmet: ['cover'] }).line, 'Add a cover photo');
  assert.equal(row(1, { id: 'c1', unmet: null }).line, 'Open it to see what is left', 'a failed read named something');
  assert.equal(toFinishWords(['inclusions', 'cover', 'price']), 'Add a cover photo, a price and what’s included');
});

test('2 · no card, and a card that counts, read as before', () => {
  assert.deepEqual([row(0, null).done, row(0, null).label], [false, 'Make your first service card']);
  assert.deepEqual([row(1, null).done, row(1, null).line], [true, 'Done']);
});

test('2b · while the basic setup holds the card page, the row says so and opens the details', () => {
  const hold = { missing: ['maps_pin'], missingLabels: ['Company address'] };
  for (const r of [row(1, { id: 'c1', unmet: ['cover'] }, hold), row(0, null, hold)]) {
    assert.deepEqual([r.done, r.line], [false, 'Opens after your basic details']);
    assert.match(r.href, /^\/vendor-dashboard\/profile#/);
    assert.equal(pageIsHeld(r.href.split('#')[0]!, hold), false);
  }
  // While what the shop offers is missing, the cards are where it is set: they open.
  assert.equal(row(1, { id: 'c1', unmet: ['cover'] }, { missing: ['services'], missingLabels: ['What you offer'] }).href, '/vendor-dashboard/services/c1');
  assert.equal(row(1, null, hold).line, 'Done');
  assert.match(readFileSync(fileURLToPath(new URL('../app/vendor-dashboard/page.tsx', import.meta.url)), 'utf8'), /pay: payoutReadiness, hold: setupHold \}/);
});

test('3 · which card is the one to finish', () => {
  assert.equal(cardToFinish([]), null);
  assert.equal(cardToFinish([{ id: 'a', live: true, unmet: ['cover'] }]), null, 'a card on the page is not unfinished');
  assert.equal(cardToFinish([{ id: 'a', live: false, unmet: [] }, { id: 'b', live: false, unmet: ['cover'] }]), null, 'a complete card kept off the page still counts');
  assert.equal(cardToFinish([{ id: 'a', live: false, unmet: ['cover', 'price'] }, { id: 'b', live: false, unmet: ['cover'] }])?.id, 'b');
});

test('4 · the invited card page speaks of the event, whatever it is', () => {
  const page = readFileSync(fileURLToPath(new URL('../app/vendor-dashboard/services/new/[category]/page.tsx', import.meta.url)), 'utf8');
  assert.match(page, /Saving links it straight to their event\./);
});
