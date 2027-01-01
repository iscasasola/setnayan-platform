/** The shop reads a package by its name and total wherever it answers the ask, and is told before it writes a quote that
 *  a booking takes a change order. The hosts read the whole line of an ask on a phone. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { packageCalled } from './client-words';
import { moneyStep, moneyStepLine } from './accepted-quote-terms';
import { bookingCostWrite } from './booking-cost-write';
import { PACKAGE_PRICE_WORDS, packagePriceOf, pricedInPackageWords } from './package-part';
import { NO_NEW_QUOTE, noNewQuoteOf } from './no-new-quote-words';

const src = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8').replace(/\s+/g, ' ');

test('only the two refusals of the database stop a new quote, and both say the next step', () => {
  assert.equal(noNewQuoteOf('deal_locked'), 'deal_locked');
  assert.equal(noNewQuoteOf('lock_requested'), 'lock_requested');
  for (const free of ['ok', null, undefined, '']) assert.equal(noNewQuoteOf(free), null);
  assert.match(NO_NEW_QUOTE.deal_locked, /send a change order/);
  assert.match(NO_NEW_QUOTE.lock_requested, /Answer that first/);
  for (const line of Object.values(NO_NEW_QUOTE)) assert.doesNotMatch(line, /accepted quote|quote they accepted|lock/);
});

test('every door that refuses a new quote uses those words', () => {
  assert.match(src('lib', 'proposal-send.ts'), /message: NO_NEW_QUOTE\[why\]/);
  for (const page of [src('app', 'proposals', '[publicId]', 'page.tsx'), src('app', 'vendor-dashboard', 'messages', '[threadId]', 'page.tsx')]) {
    assert.match(page, /NO_NEW_QUOTE\.deal_locked/);
    assert.match(page, /NO_NEW_QUOTE\.lock_requested/);
  }
});

test('a shop whose booking has no quote, as a package has none, is told before it writes one', () => {
  assert.match(src('app', '_components', 'chat', 'cards', 'card-calls.ts'), /if \(!q\) return \{ ok: true, quote: null, refused: why \? \{ why, eventId: t\.event_id \} : null \};/);
  const card = src('app', '_components', 'chat', 'cards', 'quote-step-card.tsx');
  assert.ok(card.indexOf('if (!q && noQuote) return refused(') > 0);
  assert.ok(card.indexOf('if (!q && noQuote) return refused(') < card.indexOf('if (!q) return <MakeQuoteCard'));
});

test('the chat and the client’s page name the package that was asked for, with its total', () => {
  const chat = src('app', 'vendor-dashboard', 'messages', '[threadId]', 'page.tsx');
  assert.match(chat, /askedPackage \? wantsToBookWords\(coupleLabel, askedPackage\.name\) : 'They asked to book you'/);
  assert.equal((chat.match(/title: askTitle,/g) ?? []).length, 2);
  assert.equal((chat.match(/askedPackage=\{askedPackage\}/g) ?? []).length, 2);
  assert.match(src('app', 'vendor-dashboard', 'clients', '[eventId]', 'page.tsx'), /askedPackage=\{askedPackage\}/);
  assert.match(src('app', 'vendor-dashboard', 'clients', '[eventId]', '_components', 'booking-ask-panel.tsx'), /\{askedPackage\.name\} \{askedPackage\.totalPhp === null \? null : ` · Total \$\{formatPhp\(askedPackage\.totalPhp\)\}`\}/);
});

test('the state of a supplier on the list wraps on a phone instead of being cut', () => {
  const list = src('app', 'dashboard', '[eventId]', 'vendors', '_components', 'my-list.tsx');
  const line = list.slice(list.indexOf('TONE_CLASS[LIST_STATE_TONE[r.state]]') - 80, list.indexOf('TONE_CLASS[LIST_STATE_TONE[r.state]]'));
  assert.doesNotMatch(line, /truncate/);
});

test('a package with no payment dates says so, and says nothing of it beside its plan', () => {
  const T = '2026-12-01T00:00:00Z';
  const step = moneyStep({
    booked: true, terms: null, ofPackage: true, today: '2026-12-27',
    deposit: { recordedAt: T, acknowledgedAt: T, declinedAt: null },
    ledger: { count: 1, paidCentavos: 2300000, recordedFirstCentavos: 2000000 },
  });
  assert.equal(moneyStepLine(step, 'couple', 'Lantern Table'), 'First payment confirmed. This package has no payment dates yet. Record each payment as you make it, or ask Lantern Table when payments are due.');
  assert.equal(moneyStepLine(step, 'vendor', 'the couple'), 'First payment confirmed. This package has no payment dates yet. You can ask for a payment when one is due.');
  assert.equal(moneyStepLine(step, 'couple', 'Lantern Table', { planShown: true }), 'First payment confirmed.');
  const logged = moneyStep({ booked: true, terms: null, ofPackage: true, deposit: { recordedAt: null, acknowledgedAt: null, declinedAt: null }, ledger: { count: 1, paidCentavos: 100, recordedFirstCentavos: null } });
  assert.equal(moneyStepLine(logged, 'couple', 'Lantern Table', { planShown: true }), null);
  assert.match(src('app', 'dashboard', '[eventId]', 'vendors', '_components', 'pay-sheet.tsx'), /planShown: state\.data\.scheduleSource === 'plan'/);
  assert.match(src('app', 'dashboard', '[eventId]', 'vendors', '[vendorId]', 'workspace', 'page.tsx'), /planShown=\{scheduleSource === 'plan'\}/);
});

test('a line of a booked package asks for no price, and none is saved on it', () => {
  assert.equal(pricedInPackageWords({ packageName: 'Garden table', main: null }), 'Its price is in Garden table, on the package’s main line.');
  assert.match(src('app', 'dashboard', '[eventId]', 'vendors', '[vendorId]', 'workspace', 'page.tsx'), /paymentModeSection = left \? null : paidOnMainLine \|\| \(!showManualCosting && !packagePrice\) \? quoteCostingSection/);
  const save = src('app', 'dashboard', '[eventId]', 'vendors', 'actions.ts');
  // A package that could not be read: the function leaves, by an answer or a throw, before it writes anything.
  const costs = save.slice(save.indexOf('export async function updateVendorCosts('));
  const read = costs.indexOf('const by = await readPackagePrice(');
  const leaves = costs.search(/if \(by === null\) (?:return \{ status: 'error',|throw new Error\()[^;]*nothing was saved/);
  const writes = costs.search(/\.(?:update|insert|upsert|delete|rpc)\(/);
  assert.ok(read > 0 && writes > 0, 'the read or the write of the costs was not found');
  assert.ok(leaves > read && leaves < writes, 'an unread package no longer stops the save before the first write');
  assert.match(save, /if \(by !== 'none'\) quoteSettlesPrice = by === 'covered';/);
});

test('the package settles its main line’s price while it is booked or waits, and only when it came from a shop', () => {
  const at = (over: Partial<Parameters<typeof packagePriceOf>[0]>) =>
    packagePriceOf({ packageRole: 'anchor', fromShop: true, packageStatus: 'locked', lockRequestState: 'agreed', ...over });
  assert.equal(at({}), 'booked');
  assert.equal(at({ packageStatus: 'considering', lockRequestState: 'pending' }), 'asked');
  assert.equal(at({ packageStatus: 'considering', lockRequestState: 'declined' }), null, 'the shop said no: the price is theirs again');
  assert.equal(at({ packageStatus: 'released', lockRequestState: 'pending' }), null);
  assert.equal(at({ fromShop: false }), null, 'a shop typed in by hand has no other side');
  for (const packageRole of ['covered', null]) assert.equal(at({ packageRole }), null);
  assert.match(PACKAGE_PRICE_WORDS.booked, /“Propose a change” above/);
  assert.match(PACKAGE_PRICE_WORDS.asked, /take the package back first, or ask the shop/);
});

test('a package’s price stands and the rest of the form still saves', () => {
  const form = { priceOnly: false, quoteSettlesPrice: false, existing: { total_cost_php: 80000, money_shown: true }, newTotal: 5, transport: 1500, foodAllowance: 800, crewSize: 3, crewMealCovered: false };
  assert.deepEqual(bookingCostWrite({ ...form, packageSettlesPrice: true }), { payload: { transport_php: 1500, food_allowance_php: 800, crew_size: 3, crew_meal_covered: false }, totalChanged: false });
  assert.deepEqual(bookingCostWrite({ ...form, priceOnly: true, packageSettlesPrice: true }), { payload: {}, totalChanged: false });
  assert.deepEqual(bookingCostWrite(form).payload.total_cost_php, 5, 'with no package it is theirs to type');
  const page = src('app', 'dashboard', '[eventId]', 'vendors', '[vendorId]', 'workspace', 'page.tsx');
  assert.match(page, /packagePrice === 'asked' && isHost \? \( <WithdrawAskButton/);
  assert.ok(page.indexOf('{moneyHidden ? hostsOnlyPanel : statusSection}') < page.lastIndexOf('{moneyHidden ? null : paymentModeSection}'), '“Propose a change” stands above the price');
});

test('a package whose name ends in "package" is not called one twice', () => {
  assert.equal(packageCalled('Full Day'), 'Full Day package');
  assert.equal(packageCalled('Dinner Package '), 'Dinner Package');
  for (const f of [src('lib', 'booking-cancelled-notice.server.ts'), src('lib', 'vendor-autoreply', 'answer.ts')]) {
    assert.match(f, /\$\{packageCalled\(/);
    assert.doesNotMatch(f, /ame\} package\b/);
  }
});
