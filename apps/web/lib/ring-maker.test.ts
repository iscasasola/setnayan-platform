/**
 * 💍 THE RING MAKER'S RULES — RING_MAKER_PLAN_2026-12-12 R2/R3. Owner, 21 Dec 2026: "make ring maker and other makers
 * live".
 *
 *   1. A sent design is refused, never repaired: a bad shape, a pick the jeweller does not offer, or a blocking check.
 *   2. Every preset is a valid design against the full offer.
 *   3. Prices are the jeweller's own: an unpriced item is said ("not priced"), never drawn at ₱0 or guessed.
 *   4. The couple never sees a cost: the design message carries no peso amount and names its stored row.
 *   5. Sizes are stored in mm; the label is the jeweller's chosen scale, never an invented table.
 *   6. The chat-card words are the same words the messages start with (pinned twins).
 *   7. The Make a quote prefill never draws a line at ₱0 and never offers below its extras.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RING_PRESET_KEYS, fullRingOffer, ringChecks, sanitizeRingConfig, startingRingConfig } from './ring-config';
import {
  RING_DESIGN_HEAD,
  RING_DESIGN_PRICED_IN_CHAT,
  RING_INVITE_BODY,
  formatRingDesignBlock,
  ringDesignOf,
  ringDesignRefOf,
  ringOfferOf,
  ringQuoteOf,
  ringQuotePrefill,
  ringShopTemplate,
  ringSizeLabel,
  sanitizeRingShopOptions,
} from './ring-maker';
import { RING_DESIGN_HEAD_WORDS, RING_INVITE_WORDS, isRingDesign, isRingInvite } from './chat-card-lines';
import { makeQuoteExtrasCentavos, makeQuoteRefusal } from './make-a-quote';

const ID = '0f6c2a4e-1111-4a2b-9c3d-123456789abc';

test('1 · a design is refused, never repaired', () => {
  assert.equal(sanitizeRingConfig(null, fullRingOffer()).ok, false);
  assert.equal(sanitizeRingConfig({ v: 1 }, fullRingOffer()).ok, false);
  const c = startingRingConfig('one');
  const noPlatinum = { ...fullRingOffer(), metals: fullRingOffer().metals.filter((m) => m !== c.metal) };
  const r = sanitizeRingConfig(c, noPlatinum);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'not_offered');
  // A stone over the setting's limit is a block on the server too.
  const big = startingRingConfig('one');
  big.pieces[0]!.stone = 14;
  big.pieces[0]!.setting = 'halo';
  if (ringChecks(big).blocks.length) assert.equal(sanitizeRingConfig(big, fullRingOffer()).ok, false);
});

test('2 · every preset is a valid design', () => {
  for (const k of RING_PRESET_KEYS) {
    const c = startingRingConfig(k);
    assert.deepEqual(ringChecks(c).blocks, [], `${k} has a block`);
    const r = sanitizeRingConfig(JSON.parse(JSON.stringify(c)), fullRingOffer());
    assert.ok(r.ok, `${k} is refused`);
    if (r.ok) assert.deepEqual(r.config, c, `${k} came back changed`);
  }
});

test('3 · an empty library prices nothing and says so', () => {
  const o = ringShopTemplate();
  assert.ok(sanitizeRingShopOptions(o).ok, 'the template is a valid library');
  const q = ringQuoteOf(o, startingRingConfig('three'));
  assert.deepEqual(q.lines, [], 'no line from a null price');
  assert.equal(q.totalCentavos, 0);
  assert.ok(q.notPriced.length > 0, 'the unpriced items are said');
  assert.doesNotMatch(q.note, /not priced/i, "the couple reads the note (supplier walk 4, 23 Dec 2026)");
});

test('3b · a priced library gives only its own priced lines', () => {
  const o = ringShopTemplate();
  o.bandLabourCentavos = 100;
  const q = ringQuoteOf(o, startingRingConfig('one'));
  assert.ok(q.lines.length >= 1);
  for (const l of q.lines) assert.ok(l.centavos > 0);
  assert.equal(q.totalCentavos, q.lines.reduce((a, l) => a + l.centavos, 0));
});

test('4 · the design message has no price and names its stored row', () => {
  const c = startingRingConfig('bridal');
  const body = formatRingDesignBlock(ringDesignOf(c, null), ID);
  assert.ok(body.startsWith(RING_DESIGN_HEAD));
  assert.doesNotMatch(body, /₱|PHP|centavo/i);
  assert.ok(body.includes(RING_DESIGN_PRICED_IN_CHAT));
  assert.equal(ringDesignRefOf(body), ID);
  assert.equal(ringDesignRefOf(`hello ${body}`), null, 'only a message that IS a design');
  assert.ok(ringDesignOf(c, null).sizeToConfirm, 'no size given → size to confirm');
});

test('5 · sizes: mm stored, the jeweller’s scale labels them, no scale = mm only', () => {
  assert.equal(ringSizeLabel(null, 54), null);
  assert.equal(ringSizeLabel({ kind: 'iso' }, 54.2), 'ISO 54');
  const own = { kind: 'own' as const, name: 'Our chart', rows: [{ label: '6', mm: 51.9 }, { label: '7', mm: 54.4 }] };
  assert.equal(ringSizeLabel(own, 54.3), 'Our chart 7');
  assert.equal(ringSizeLabel(own, 60), null, 'no row near → no label, never a guess');
  assert.equal(ringSizeLabel({ kind: 'iso' }, null), null);
});

test('6 · the chat cards read the same words the messages start with', () => {
  assert.equal(RING_DESIGN_HEAD, RING_DESIGN_HEAD_WORDS);
  assert.ok(RING_INVITE_BODY.startsWith(RING_INVITE_WORDS));
  assert.ok(isRingInvite(RING_INVITE_BODY));
  const body = formatRingDesignBlock(ringDesignOf(startingRingConfig('two'), null), ID);
  assert.ok(isRingDesign(body) && !isRingInvite(body));
  assert.ok(!isRingDesign(RING_INVITE_BODY));
});

test('7 · the quote prefill never offers below its extras', () => {
  const o = ringShopTemplate();
  o.bandLabourCentavos = 5000;
  o.settings = o.settings.map((s) => ({ ...s, labourCentavos: 7000 }));
  const q = ringQuoteOf(o, startingRingConfig('two'));
  const p = ringQuotePrefill(q, [{ id: 'card-1', name: 'Engagement ring' }]);
  assert.deepEqual(p.picked, ['card-1']);
  assert.equal(p.offerCentavos, q.totalCentavos);
  assert.equal(p.lines.length, q.lines.length - 1, 'the lead line rides the card');
  assert.equal(makeQuoteRefusal({ picked: 1, offerCentavos: p.offerCentavos, validUntil: '2027-01-10', todayIso: '2026-12-21', eventDate: null, extrasCentavos: makeQuoteExtrasCentavos(p.lines) }), null);
  assert.deepEqual(ringQuotePrefill(q, [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]).picked, [], 'two cards: the jeweller picks');
});

test('8 · the jeweller’s offer narrows what the couple can pick', () => {
  const o = ringShopTemplate();
  o.metals = o.metals.slice(0, 1);
  o.engraving = null;
  const offer = ringOfferOf(o);
  assert.equal(offer.metals.length, 1);
  assert.equal(offer.engraving, false);
});
