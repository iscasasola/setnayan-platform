/**
 * 📅 A DISCOUNT THAT DEPENDS ON THE EVENT DATE WAITS FOR THE EXACT DAY (owner 2 Jan 2027, "Yes to all 10"): a month, a
 * year or a list of options is not a day. Both sides read why, and a quote already sent keeps its price.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { knownEventDay } from './event-date-words';
import { offerDayRefusal } from './offer-day.server';
import { dropPicks, offerVersion } from './offer-drop';
import { blankOffer, type Offer } from './offers';
import { OFFER_WAITS_FOR_THE_DAY, offersForQuote, offersWaitingForTheDay, theDayAllows } from './quote-offer-door';
import { sideCardPrice } from './shop-side-card';
import { fromTheEventDay } from './quote-from-service-card';
import { stripComments } from './strip-comments';
import { pickBestDiscount } from './vendor-service-public';
import type { VendorServiceDiscount } from './vendor-services';

const NOW = new Date('2027-01-02T04:00:00Z');
const TODAY = '2027-01-02';
const MONTH = { event_date: '2027-09-01', event_date_precision: 'month' };
const DAY = { event_date: '2027-09-18', event_date_precision: 'day' };
const dayOf = (e: typeof DAY) => knownEventDay(e.event_date, e.event_date_precision);
const offer = (over: Partial<Offer>): Offer => ({ ...blankOffer(over.id ?? 'S89D-ONE'), name: 'Book early', isOn: true, ...over });
const EARLY = offer({ id: 'S89D-EARLY', pctOff: 10, who: 'early_bird', minLeadMonths: 6 });
const SEASON = offer({ id: 'S89D-RAIN', name: 'Rainy days', pctOff: 10, who: 'season', seasonFrom: '2027-09-10', seasonTo: '2027-09-30' });
const ALL = offer({ id: 'S89D-ALL', name: 'For all', pctOff: 5 });
const quote = (o: Offer, eventDate: string | null) =>
  offerVersion({ offer: o, lines: [{ label: 'Buffet', detail: null, amount_centavos: 100_000_00, card_id: 'c1' }], totalCentavos: 100_000_00, quoteCardIds: ['c1'], paymentSchedule: null, paidSeqs: new Set(), today: TODAY, eventDate, now: NOW });

test('the month alone applies nothing; the day picked after the drop makes the saving count, without a new drop', () => {
  for (const o of [EARLY, SEASON]) {
    const waits = quote(o, dayOf(MONTH));
    assert.deepEqual(waits, { ok: false, reason: OFFER_WAITS_FOR_THE_DAY, waitsForTheDay: true });
    const counts = quote(o, dayOf(DAY));
    assert.ok(counts.ok && counts.version.totalCentavos === 90_000_00);
    // The month's stand-in day would have answered: early bird yes, this season no. Neither is asked any more.
  }
  const outside = quote(SEASON, '2027-09-02');
  assert.ok(!outside.ok && !outside.waitsForTheDay, 'a picked day outside the season is a plain no');
  assert.ok(quote(ALL, null).ok, 'an offer for everybody never waits');
});

test('the supplier’s list says which offer waits, and the quote maker names it', () => {
  const input = { offers: [EARLY, ALL], today: TODAY, now: NOW };
  const picks = dropPicks({ ...input, eventDate: null, quote: { lines: [{ label: 'Buffet', detail: null, amount_centavos: 100_000_00, card_id: 'c1' }], totalCentavos: 100_000_00, cardIds: ['c1'], schedule: null } });
  assert.deepEqual(picks.map((p) => [p.offerId, p.pickable, p.waitsForTheDay ?? false]), [['S89D-EARLY', false, true], ['S89D-ALL', true, false]]);
  const lines = [{ cardId: 'c1', amountPhp: 100_000 }];
  assert.deepEqual(offersWaitingForTheDay({ ...input, lines, eventDate: null }).map((o) => o.id), ['S89D-EARLY']);
  assert.deepEqual(offersForQuote({ ...input, lines, eventDate: null }).map((o) => o.id), ['S89D-ALL']);
  assert.deepEqual(offersWaitingForTheDay({ ...input, lines, eventDate: '2027-09-18' }), []);
  assert.deepEqual(offersWaitingForTheDay({ ...input, offers: [{ ...EARLY, isOn: false }], lines, eventDate: null }), [], 'an offer that is off waits for nothing');
});

test('the day alone: the season’s own days, and the months ahead', () => {
  assert.equal(theDayAllows(SEASON, '2027-09-10', NOW), true);
  assert.equal(theDayAllows(SEASON, '2027-09-09', NOW), false);
  assert.equal(theDayAllows(EARLY, '2027-09-18', NOW), true);
  assert.equal(theDayAllows(EARLY, '2027-03-18', NOW), false);
  assert.equal(theDayAllows(EARLY, null, NOW), false);
});

const rung: VendorServiceDiscount = { vendor_service_id: 'c1', discount_type: 'early_booking', rate: 15, unit: 'pct', min_lead_months: 6, expires_at: null, conditions_md: null, sort_order: 0 };

test('the shop page: hosts without an exact day read that it waits; a stranger reads what they read before', () => {
  assert.equal(pickBestDiscount([rung], 1000, { now: NOW, dayNotPicked: true })!.label, 'Save up to 15% booking early · once you pick the day');
  assert.equal(pickBestDiscount([rung], 1000, { now: NOW })!.label, 'Save up to 15% booking early');
  assert.equal(pickBestDiscount([rung], 1000, { now: NOW, eventDate: '2027-09-18', dayNotPicked: false })!.label, 'Booked 6+ months ahead · −15%');
  assert.equal(pickBestDiscount([{ ...rung, discount_type: 'promo', min_lead_months: null }], 1000, { now: NOW, dayNotPicked: true })!.label.includes('once you'), false);
  const side = sideCardPrice([{ vendor_service_id: 'c1', starting_price_php: 1000 }], false, new Map([['c1', [rung]]]), { now: NOW, dayNotPicked: true });
  assert.match(side!.offer!, /once you pick the day$/);
});

/** The three reads the send makes, answered from plain rows. */
function db(rows: { offers?: unknown[] | 'fails'; last?: unknown; event?: unknown | 'fails' }) {
  const asked: string[] = [];
  const from = (table: string) => {
    asked.push(table);
    const answer = table === 'vendor_offers' ? rows.offers : table === 'vendor_proposals' ? rows.last : rows.event;
    const result = answer === 'fails' ? { data: null, error: { message: 'x' } } : { data: answer ?? null, error: null };
    const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok) };
    for (const m of ['select', 'eq', 'in', 'neq', 'order', 'limit', 'maybeSingle']) q[m] = () => q;
    return q;
  };
  return { client: { from } as unknown as SupabaseClient, asked };
}
const row = (o: Offer) => ({
  public_id: o.id, name: o.name, reaches_all: true, pct_off: o.pctOff, php_off: null, first_payment: null, first_payment_unit: null, gift_mode: 'none', gifts: [], who: o.who,
  min_lead_months: o.minLeadMonths, first_n_cap: null, first_n_taken: 0, season_from: o.seasonFrom, season_to: o.seasonTo, until_date: null, is_on: true, sort_order: 0, vendor_offer_cards: [],
});
const line = (id: string, key: 'offer_id' | 'from_offer_id' = 'offer_id') => [{ label: 'Offer', detail: null, amount_centavos: -1000, [key]: id }];
const send = (rows: Parameters<typeof db>[0], lineItems: ReturnType<typeof line>) => {
  const d = db(rows);
  return offerDayRefusal(d.client, { eventId: 'e', vendorProfileId: 'v', lineItems, now: NOW }, () => d.client);
};

test('the day opened or moved between the quote maker and Send: asked again on the server', async () => {
  for (const key of ['offer_id', 'from_offer_id'] as const) {
    assert.equal(await send({ offers: [row(SEASON)], event: DAY }, line(SEASON.id, key)), null);
    assert.match((await send({ offers: [row(SEASON)], event: MONTH }, line(SEASON.id, key)))!, /once they pick the exact day/);
    assert.match((await send({ offers: [row(SEASON)], event: { ...DAY, event_date: '2027-10-02' } }, line(SEASON.id, key)))!, /does not fit the day/);
    assert.match((await send({ offers: [row(SEASON)], event: { event_date: null, event_date_precision: null } }, line(SEASON.id, key)))!, /once they pick/);
  }
});

test('a quote already sent keeps its offer in the next version; a read that fails sends nothing; others are not asked', async () => {
  assert.equal(await send({ offers: [row(SEASON)], event: MONTH, last: { line_items: line(SEASON.id) } }, line(SEASON.id)), null);
  assert.match((await send({ offers: 'fails' }, line(SEASON.id)))!, /Couldn’t check/);
  assert.match((await send({ offers: [row(SEASON)], event: 'fails' }, line(SEASON.id)))!, /Couldn’t check/);
  assert.equal(await send({ offers: [row(ALL)], event: 'fails' }, line(ALL.id)), null);
  const none = db({});
  assert.equal(await offerDayRefusal(none.client, { eventId: 'e', vendorProfileId: 'v', lineItems: [{ label: 'Buffet', detail: null, amount_centavos: 1 }] }, () => none.client), null);
  assert.deepEqual(none.asked, []);
});

const code = (p: string) => stripComments(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
test('every door that hands a discount the event’s date hands it the exact day', () => {
  for (const [file, times] of [['app/_actions/offer-card-actions.ts', 1], ['app/_components/chat/cards/offer-calls.ts', 2]] as const) {
    const s = code(file);
    assert.equal(s.match(/eventDate: knownEventDay\(/g)?.length, times, file);
    assert.equal(s.match(/event_date, event_date_precision/g)?.length, times, file);
  }
  const press = code('app/_actions/offer-card-actions.ts');
  assert.ok(press.indexOf('event_date_precision') < press.indexOf("rpc('apply_dropped_offer'"), 'the day is read again before the write');
  assert.match(press, /if \(qErr \|\| evErr\) return/);
  const seed = code('lib/quote-from-service-card.ts');
  assert.equal(seed.match(/pickBestDiscount\(/g)?.length, 2);
  assert.doesNotMatch(seed, /pickBestDiscount\([^;]*input\.eventDate/);
  assert.match(code('app/vendor-dashboard/messages/[threadId]/proposal-actions.ts'), /eventDatePrecision: day\?\.event_date_precision/);
  const find = code('app/dashboard/[eventId]/vendors/_actions/category-search.ts');
  assert.match(find, /monthsToWedding\(lastPossibleEventDay\(eventDate, eventPrecision\)\)/);
  assert.match(find, /surchargePct: dayPicked && zone === 'last_minute'/);
  const shop = code('app/v/[slug]/page.tsx');
  assert.match(shop, /sideCardPrice\([^)]*\{ eventDate: coupleEventDay, dayNotPicked \}\)/);
  assert.match(shop, /coverUrlByService\.get\(row\.vendor_service_id\) \?\? null,\s*dayNotPicked,/);
  assert.match(shop, /hidePrices,\s*coupleEventDay,\s*now,/);
  const sendCode = code('lib/proposal-send.ts');
  assert.ok(sendCode.indexOf('await offerDayRefusal(') < sendCode.indexOf("source: 'proposal_maker'"));
});

test('a quote put back after a refused send keeps the name of its offer, and says what came from the day', () => {
  const quote = (label: string, discountPhp = 0, discountReason: string | null = null) => ({ lines: [{ label }], discountPhp, discountReason });
  assert.equal(fromTheEventDay(quote('Last-minute surcharge · 10%')), true);
  assert.equal(fromTheEventDay(quote('Buffet', 500, 'Booked 6+ months ahead · −10%')), true);
  assert.equal(fromTheEventDay(quote('Buffet', 500)), false);
  assert.equal(fromTheEventDay(quote('Buffet')), false);
  const maker = code('app/_components/proposal-maker.tsx');
  assert.equal(maker.match(/offerId: appliedOfferId, cardOfferId/g)?.length, 2, 'kept');
  assert.equal(maker.match(/if \(kept\?\.cardOfferId\) setCardOfferId\(kept\.cardOfferId\)/g)?.length, 2, 'put back after the draft, which clears it');
  assert.ok(maker.indexOf('if (kept?.cardOfferId)') > maker.indexOf('applySavedDraft(draft)'));
});

test('a shop cannot read the event row from the browser: the page hands both offer cards the exact day', () => {
  const card = code('app/_components/chat/cards/offer-card.tsx');
  assert.match(card, /eventDate: ctx\?\.eventDate \?\? eventDay, now/);
  assert.match(card, /const day = d\.eventDate \?\? eventDay;/);
  assert.match(code('app/_components/chat/plus-draft.tsx'), /<OfferDropCard threadId=\{threadId\} eventDay=\{eventDate\}/);
  assert.match(code('app/_components/chat-message-stream.tsx'), /<DroppedOfferCard\s+messageId=\{m\.message_id\}\s+eventDay=\{eventDate\}/);
  assert.match(code('app/vendor-dashboard/messages/[threadId]/page.tsx'), /const eventDay = knownEventDay\(event\?\.event_date, event\?\.event_date_precision\);/);
});
