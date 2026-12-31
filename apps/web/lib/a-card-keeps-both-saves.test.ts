/**
 * a-card-keeps-both-saves.test.ts — two people of one shop have the same service card open; neither puts the other's
 * change back (`lib/card-merge.ts`, migration …485; the owner's "two hosts never overwrite", 18 Oct).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { CARD_BASE_FIELD, CARD_OPENED_FIELD, boxesOf } from './card-merge-fields';
import { parsePricingFields } from './card-price-fields';
import { cardStart, mergeCard, type CardState } from './card-merge';

const CARD = {
  title: 'Garden buffet', description: 'Two hours', video_url: null, primary_photo_r2_key: 'a', showcase_photo_r2_keys: ['b', 'c'],
  showcase_video_r2_key: null, pricing_basis: 'fixed', starting_price_php: 30000, base_pax: 100, added_pax_price_php: 500,
  per_pax_price_php: null, min_pax: null, hour_base_php: null, min_hours: null, extra_hour_php: null, unit_word: null, unit_base_php: null,
  initial_units: null, extra_unit_php: null, price_max: null, crew_size: 4, crew_meal_included: false, transport_included: false,
  transport_flat_fee_php: 1500, recommended_lead_time_months: 3, last_minute_end_months: null, last_minute_surcharge_pct: null,
  daily_capacity: 2, availability_style: null, order_lead_days: null, usual_prep_days: null, includes_setnayan_gift: false,
  gift_pack_code: null, coverage_id: 7, branch_id: null, pay_plan_id: null, is_active: true,
};
const pay = (label: string, pct: number, anchor: string) => ({
  label, amount_kind: 'percent', percent_bps: pct * 100, amount_centavos: null, due_anchor: anchor, due_offset_days: 0,
  cancellation_terms: null, downpayment_non_refundable: false, refund_window_days: null, no_show_forfeit: false,
});
type Change = Partial<Omit<CardState, 'card'>> & { card?: Record<string, unknown> };
const state = (c: Change = {}): CardState => ({
  inclusions: [{ label: 'Tables' }, { label: 'Waiters' }],
  discounts: [{ discount_type: 'early_booking', rate: 10, unit: 'pct', min_lead_months: 6, expires_at: null, conditions_md: null }],
  brackets: [], links: ['florist'], addons: [{ label: 'Lights', from_price_php: 2000 }],
  schedule: [pay('First payment', 20, 'on_lock'), pay('Balance', 80, 'before_event')],
  seen: 'x', updated_at: 'then', ...c, card: { ...CARD, ...c.card },
});

/** The boxes the page posts for a card: what the maker draws for this one. */
function page(c: CardState): Record<string, string[]> {
  const v = (k: string) => [c.card[k] == null ? '' : String(c.card[k])];
  const price = { fixed: ['starting_price_php', 'base_pax', 'added_pax_price_php'], per_pax: ['per_pax_price_php', 'min_pax'] }[c.card.pricing_basis as 'fixed' | 'per_pax'];
  const items = c.schedule as Record<string, unknown>[];
  return {
    ...Object.fromEntries(['title', 'description', 'video_url', 'crew_size', 'recommended_lead_time_months', 'daily_capacity', 'coverage_id', 'branch_id', 'pricing_basis', 'transport_flat_fee_php', 'gift_pack_code', ...price].map((k) => [k, v(k)])),
    includes_setnayan_gift: [c.card.includes_setnayan_gift ? 'on' : 'off'],
    gift_pack_present: ['1'],
    publish: [String(c.card.is_active)],
    primary_photo_r2_key: v('primary_photo_r2_key'),
    showcase_photo_r2_keys: c.card.showcase_photo_r2_keys as string[],
    inclusion_label: c.inclusions.map((i) => String(i.label)),
    addons_present: ['1'],
    addon_label: c.addons.map((a) => String(a.label)),
    addon_price: c.addons.map((a) => String(a.from_price_php ?? '')),
    discount_type: c.discounts.map((d) => String(d.discount_type)),
    discount_min_lead_months: c.discounts.map((d) => String(d.min_lead_months ?? '')),
    discount_rate: c.discounts.map((d) => String(d.rate)),
    discount_unit: c.discounts.map((d) => String(d.unit)),
    discount_expires_at: c.discounts.map(() => ''),
    discount_conditions_md: c.discounts.map(() => ''),
    ...(c.card.pricing_basis === 'fixed'
      ? { bracket_min_pax: c.brackets.map((b) => String(b.min_pax ?? '')), bracket_max_pax: c.brackets.map((b) => String(b.max_pax ?? '')), bracket_price: c.brackets.map((b) => String(b.price_php)) }
      : {}),
    linked: c.links,
    schedule_present: ['1'],
    pay_plan_present: ['1'],
    pay_plan_id: v('pay_plan_id'),
    item_label: items.map((i) => String(i.label)),
    item_amount_kind: items.map((i) => String(i.amount_kind)),
    item_value: items.map((i) => String(Number(i.percent_bps) / 100)),
    item_due_anchor: items.map((i) => String(i.due_anchor)),
    item_due_offset_days: items.map(() => '0'),
    item_downpayment_non_refundable: items.map(() => ''),
    item_no_show_forfeit: items.map(() => ''),
    item_refund_window_days: items.map(() => ''),
    item_cancellation_terms: items.map(() => ''),
    refinement_keys: ['cuisine,style'],
    field__cuisine: ['filipino'],
    field__style: ['buffet'],
  };
}

/** This page opened `was`, changed `mine`, and saves over `now`. */
function save(was: CardState, mine: Record<string, string[]>, now: CardState) {
  const fd = new FormData();
  for (const [k, vs] of Object.entries({ ...page(was), ...mine })) for (const v of vs) fd.append(k, v);
  fd.set(CARD_BASE_FIELD, JSON.stringify(Object.fromEntries(Object.entries(page(was)).filter(([, v]) => v.length > 0))));
  fd.set(CARD_OPENED_FIELD, JSON.stringify(was));
  const start = cardStart(fd);
  assert.ok(start);
  const r = mergeCard(start, fd, now);
  return { ...r, box: boxesOf(r.form) };
}

test('the owner raises the price; an older page then saves a photo: the price stays raised, the photo is there', () => {
  const now = state({ card: { starting_price_php: 35000 } });
  const r = save(state(), { showcase_photo_r2_keys: ['b', 'c', 'd'] }, now);
  assert.deepEqual(r.box.starting_price_php, ['35000']);
  assert.deepEqual(r.box.showcase_photo_r2_keys, ['b', 'c', 'd']);
  assert.deepEqual(r.lines, [], 'nothing was replaced, so nothing is said');
});

test('an older page saved with nothing changed on it does not bring the old price back', () => {
  const now = state({ card: { ...state().card, starting_price_php: 35000 } });
  const r = save(state(), {}, now);
  assert.deepEqual(r.box.starting_price_php, ['35000']);
  assert.deepEqual(r.lines, [], 'nothing of hers was replaced, so nothing is said');
});

test('the other way round: the photo first, the price from the older page: both stand', () => {
  const now = state({ card: { showcase_photo_r2_keys: ['b', 'c', 'd'] } });
  const r = save(state(), { starting_price_php: ['35000'] }, now);
  assert.deepEqual(r.box.starting_price_php, ['35000']);
  assert.deepEqual(r.box.primary_photo_r2_key, ['a']);
  assert.deepEqual(r.box.showcase_photo_r2_keys, ['b', 'c', 'd']);
  assert.deepEqual(r.lines, []);
});

test('both change the price: the later one stands and says the amount it replaced', () => {
  const r = save(state(), { starting_price_php: ['32000'] }, state({ card: { starting_price_php: 35000 } }));
  assert.deepEqual(r.box.starting_price_php, ['32000']);
  assert.deepEqual(r.lines, ['Price was changed to ₱35,000 on another screen a moment ago. It now says ₱32,000.']);
});

test('the price merges box by box: one changes the price, the other the extra guest', () => {
  const r = save(state(), { added_pax_price_php: ['600'] }, state({ card: { starting_price_php: 35000 } }));
  assert.deepEqual([r.box.starting_price_php, r.box.added_pax_price_php], [['35000'], ['600']]);
  assert.deepEqual(r.lines, []);
});

test('the way of pricing changed: never half one way and half the other', () => {
  const perGuest = state({ card: { pricing_basis: 'per_pax', per_pax_price_php: 700, min_pax: 60, starting_price_php: 42000, base_pax: null, added_pax_price_php: null } });
  const photo = save(state(), { showcase_photo_r2_keys: ['b'] }, perGuest);
  assert.deepEqual([photo.box.pricing_basis, photo.box.per_pax_price_php, photo.box.min_pax], [['per_pax'], ['700'], ['60']]);
  assert.deepEqual(photo.lines, []);
  const price = save(state(), { starting_price_php: ['32000'] }, perGuest);
  assert.deepEqual([price.box.pricing_basis, price.box.starting_price_php, price.box.base_pax], [['fixed'], ['32000'], ['100']]);
  assert.equal(price.box.per_pax_price_php, undefined);
  assert.deepEqual(price.lines, ['The price was changed to ₱700 per guest on another screen a moment ago. The card now has yours.']);
});

test('lists merge line by line', () => {
  const now = state({ inclusions: [{ label: 'Tables' }, { label: 'Waiters' }, { label: 'Ice' }], addons: [{ label: 'Lights', from_price_php: 2500 }, { label: 'Fog', from_price_php: 900 }], links: ['florist', 'band'] });
  const r = save(state(), { inclusion_label: ['Tables', 'Chairs'], addon_label: ['Lights', 'Stage'], addon_price: ['3000', '8000'], linked: ['florist', 'cake'] }, now);
  assert.deepEqual(r.box.inclusion_label, ['Tables', 'Chairs', 'Ice'], 'my line added, my line taken out, theirs kept');
  assert.deepEqual([r.box.addon_label, r.box.addon_price], [['Lights', 'Stage', 'Fog'], ['3000', '8000', '900']]);
  assert.deepEqual(r.box.linked, ['florist', 'cake', 'band']);
  assert.deepEqual(r.lines, ['Extra “Lights” was changed to ₱2,500 on another screen a moment ago. It now says ₱3,000.']);
});

test('the same words twice, and a line renamed on one side and taken out on the other', () => {
  const twice = state({ inclusions: [{ label: 'Tables' }, { label: 'Tables' }] });
  const added = save(twice, { inclusion_label: ['Tables', 'Tables', 'Chairs'] }, state({ inclusions: [{ label: 'Tables' }, { label: 'Tables' }, { label: 'Ice' }] }));
  assert.deepEqual(added.box.inclusion_label, ['Tables', 'Tables', 'Chairs', 'Ice']);
  const one = save(twice, { inclusion_label: ['Tables'] }, state({ inclusions: [{ label: 'Tables' }, { label: 'Tables' }, { label: 'Ice' }] }));
  assert.deepEqual(one.box.inclusion_label, ['Tables', 'Ice']);
  const renamedHere = save(state(), { inclusion_label: ['Round tables', 'Waiters'] }, state({ inclusions: [{ label: 'Waiters' }] }));
  assert.deepEqual(renamedHere.box.inclusion_label, ['Round tables', 'Waiters']);
  const renamedThere = save(state(), { inclusion_label: ['Waiters'] }, state({ inclusions: [{ label: 'Round tables' }, { label: 'Waiters' }] }));
  assert.deepEqual([...(renamedThere.box.inclusion_label ?? [])].sort(), ['Round tables', 'Waiters']);
});

test('what is worked out is worked out from the merged boxes: the “from” price and the crew meal', () => {
  const was = state({ card: { pricing_basis: 'per_pax', per_pax_price_php: 700, min_pax: 60, starting_price_php: 42000, base_pax: null, added_pax_price_php: null } });
  const now = state({ card: { ...was.card, per_pax_price_php: 800, starting_price_php: 48000, crew_meal_included: true } });
  const r = save(was, { min_pax: ['100'] }, now);
  assert.equal(parsePricingFields(r.form).starting_price_php, 80000, '800 a guest from there, 100 guests from here');
  assert.deepEqual(r.box.crew_meal_included, ['on']);
  const src = stripComments(readFileSync(join(__dirname, '../app/vendor-dashboard/services/actions.ts'), 'utf8'));
  const body = src.slice(src.indexOf('export async function commitVendorService('));
  assert.ok(body.indexOf('formData = merged.form') < body.indexOf("const crew_meal_included = formData.get('crew_meal_included') === 'on'"));
  assert.match(body, /crew_meal_required: !crew_meal_included/);
});

test('a discount is an amount AND its unit: never 10 from one and pesos from the other', () => {
  const now = state({ discounts: [{ ...state().discounts[0], rate: 500, unit: 'php' }] });
  const r = save(state(), { discount_rate: ['15'] }, now);
  assert.deepEqual([r.box.discount_rate, r.box.discount_unit], [['15'], ['pct']]);
  assert.deepEqual(r.lines, ['Discount “Early booking” was changed to ₱500 on another screen a moment ago. It now says 15%.']);
});

test('two brackets that only together cover the same guests: refused, nothing half-saved', () => {
  const was = state({ brackets: [{ min_pax: 1, max_pax: 100, price_php: 30000 }] });
  const now = state({ brackets: [...was.brackets, { min_pax: 101, max_pax: 200, price_php: 50000 }] });
  const clash = save(was, { bracket_min_pax: ['1', '150'], bracket_max_pax: ['100', '250'], bracket_price: ['30000', '60000'] }, now);
  assert.match(clash.refusal ?? '', /cover the same guests\. Nothing was saved/);
  const fine = save(was, { bracket_min_pax: ['1', '201'], bracket_max_pax: ['100', '300'], bracket_price: ['30000', '70000'] }, now);
  assert.equal(fine.refusal, null);
  assert.deepEqual(fine.box.bracket_price, ['30000', '70000', '50000']);
});

test('a photo Setnayan took off a card does not come back with the shop’s next save', () => {
  const now = state({ card: { showcase_photo_r2_keys: ['c'] } });
  assert.deepEqual(save(state(), { title: ['Garden buffet, evening'] }, now).box.showcase_photo_r2_keys, ['c']);
  const added = save(state(), { showcase_photo_r2_keys: ['b', 'c', 'd'] }, now);
  assert.deepEqual([added.box.primary_photo_r2_key, added.box.showcase_photo_r2_keys], [['a'], ['c', 'd']]);
  const cover = save(state(), {}, state({ card: { primary_photo_r2_key: null } }));
  assert.deepEqual([cover.box.primary_photo_r2_key, cover.box.showcase_photo_r2_keys], [['b'], ['c']]);
});

test('a card taken off by somebody else stays off, and one turned on here goes on', () => {
  const off = state({ card: { is_active: false } });
  assert.deepEqual(save(state(), { title: ['x'] }, off).box.publish, ['false']);
  assert.deepEqual(save(off, { publish: ['true'] }, off).box.publish, ['true']);
});

test('the payment plan goes whole, and an untouched one is written back as it stands', () => {
  const now = state({ schedule: [pay('First payment', 50, 'on_lock'), pay('Balance', 50, 'before_event')], card: { pay_plan_id: 'p1' } });
  const left = save(state(), { title: ['x'] }, now);
  assert.deepEqual(left.box.item_value, ['50', '50']);
  assert.equal(left.box.pay_plan_present, undefined, 'the plan it follows is not asked about');
  const mine = save(state(), { item_value: ['30', '70'] }, now);
  assert.deepEqual(mine.box.item_value, ['30', '70']);
  assert.deepEqual(mine.lines, ['The payment plan was changed on another screen a moment ago. The card now has yours.']);
});

test('minimum, gift, transport and bookings a day keep the other person’s change', () => {
  const now = state({ card: { daily_capacity: 5, includes_setnayan_gift: true, transport_flat_fee_php: 2000, base_pax: 120 } });
  const r = save(state(), { description: ['Three hours'] }, now);
  assert.deepEqual([r.box.daily_capacity, r.box.includes_setnayan_gift, r.box.transport_flat_fee_php, r.box.base_pax], [['5'], ['on'], ['2000'], ['120']]);
  assert.deepEqual(r.box.description, ['Three hours']);
});

test('nothing moved: the form goes on as it was posted, but for the parts nobody touched here', () => {
  const r = save(state(), { crew_size: ['6'], field__style: ['plated'] }, state());
  assert.deepEqual(r.box.crew_size, ['6']);
  assert.deepEqual(r.box.refinement_keys, ['style'], 'the shop’s details: only the one touched here');
  for (const k of ['title', 'starting_price_php', 'inclusion_label', 'addon_price', 'item_value', 'item_label']) assert.deepEqual(r.box[k], page(state())[k as 'title'], k);
  assert.deepEqual([r.lines, r.refusal], [[], null]);
  assert.equal(r.box[CARD_BASE_FIELD], undefined);
});

test('a page from before this change says nothing of where it started', () => {
  const fd = new FormData();
  fd.set('title', 'x');
  assert.equal(cardStart(fd), null);
  fd.set(CARD_BASE_FIELD, '{"title":["x"]}');
  assert.equal(cardStart(fd), null);
});

test('the save is worked out over what stands, written only if that still stands, and tried again a few times at most', () => {
  const src = stripComments(readFileSync(join(__dirname, '../app/vendor-dashboard/services/actions.ts'), 'utf8'));
  const at = src.indexOf('export async function commitVendorService(');
  const body = src.slice(at, src.indexOf('async function saveCardWordsAndPhotos('));
  assert.match(body, /if \(!start\) return back\(CARD_RELOAD\);/);
  assert.ok(body.indexOf('mergeCard(start, formData, now)') < body.indexOf("rpc('save_vendor_card'"));
  assert.ok(body.indexOf('formData = merged.form') < body.indexOf('parsePricingFields(formData)'), 'the checks must read the merged card');
  // Marketing's save is its own; only the owner and Shop Managers reach the one that writes prices and plans.
  assert.match(body, /const wordsAndPhotosOnly = !canManageVendor\(standing\?\.role\);/);
  assert.match(body, /const \{ data: savedId, error \} = wordsAndPhotosOnly\s*\? await saveCardWordsAndPhotos\([\s\S]*?\)\s*: await createAdminClient\(\)\.rpc\('save_vendor_card'/);
  assert.match(body, /p_seen: stands\?\.seen \?\? null/);
  assert.match(body, /failure\?\.message === 'card_moved' \|\| failure\?\.code === '40P01'\) return attempt < 3 \? commitVendorService\(posted, attempt \+ 1\) : back\(CARD_KEEPS_MOVING\)/);
  assert.doesNotMatch(body, /\.from\('vendor_services'\)\s*\.update\(/, 'a part of the card written outside its one save');
});

test('where the page started survives every redraw of the maker', () => {
  // Written straight into a hidden box it was emptied by the next redraw, and a page just opened was told to reload.
  const src = stripComments(readFileSync(join(__dirname, '../app/vendor-dashboard/services/_components/card-start.tsx'), 'utf8'));
  assert.match(src, /<input type="hidden" name=\{CARD_BASE_FIELD\} value=\{after\?\.base \?\? base\} readOnly \/>/);
  assert.match(src, /setBase\(JSON\.stringify\(boxesOf\(fd\)\)\);/);
  assert.doesNotMatch(src, /defaultValue=/);
});
