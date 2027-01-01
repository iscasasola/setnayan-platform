/**
 * 🔒 THE MONTH IS ONE TAP AWAY (five tabs, owner 1 Dec 2026 — drawing `supplier_five_tabs_2026-12-01` clients-month,
 * clients-filter, clients-gear; brief SUPPLIER_DASHBOARD_SIMPLER_BRIEF §4.2 and §11).
 *
 * The Clients face is one list by date. The month left it: a round calendar button in the thumb row opens the SHIPPED
 * `CustomersCalendar` in a Sheet titled "The month", and Show and sort's "See the month" opens the SAME sheet. A picked
 * day offers "Show clients from <date>" (`?from=`), the one date sheet sits in Show and sort as From date, the old
 * addresses that named the month open it on arrival, and the ⚙ keeps Money · Chat forms · Phone calendar only.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { clientDateHead, clientStatusOf, clientsChoiceOf, clientsChoiceParams, clientsChoiceApplied, CLIENTS_MONTH_EVENT } from './clients-show-sort';
import { monthOnArrival } from './segments';

const HERE = dirname(fileURLToPath(import.meta.url));
const code = (...p: string[]) => stripComments(readFileSync(join(HERE, ...p), 'utf8'));
const PAGE = code('page.tsx');
const SHEET = code('_components', 'clients-month-sheet.tsx');
const SORT = code('_components', 'clients-show-sort.tsx');
const GEAR = code('_components', 'customers-settings-body.tsx');

test('1 · one month sheet, two doors — the thumb row’s calendar button and Show and sort › See the month', () => {
  assert.match(SHEET, /<Sheet\b[\s\S]{0,200}title="The month"/, 'the month is not a Sheet titled "The month"');
  assert.match(SHEET, /<CustomersCalendar \{\.\.\.month\}[^>]*initialWholeMonth/, 'the sheet does not open the SHIPPED month');
  assert.match(SHEET, /aria-label="The month"/);
  assert.match(SHEET, /window\.addEventListener\(CLIENTS_MONTH_EVENT/, 'the sheet does not hear See the month');
  assert.match(SORT, /window\.dispatchEvent\(new Event\(CLIENTS_MONTH_EVENT\)\)/, 'See the month opens something else');
  assert.match(SORT, />See the month</);
  assert.equal(CLIENTS_MONTH_EVENT, 'customers:month');
  // One sheet on the page, in the thumb row beside Show and sort — never a second month on the face.
  assert.equal((PAGE.match(/<ClientsMonthSheet\b/g) ?? []).length, 1);
  assert.match(PAGE, /<ClientsMonthSheet\b[\s\S]{0,400}<ClientsShowSort\b/, 'the calendar button is not beside the filter');
});

test('2 · a picked day offers "Show clients from <date>", which writes ?from=; From date is the one date sheet', () => {
  assert.match(SHEET, /label=\{`Show clients from \$\{dayLongWords\(day\)\}`\}/);
  assert.match(SHEET, /q\.set\(CLIENTS_FROM_PARAM, d\)/);
  assert.match(SORT, /<DateRow\s+name="From date"[\s\S]{0,300}sheet=\{\{\}\}/, 'From date is not the one date sheet');
  const c = clientsChoiceOf({ from: '2026-12-19' });
  assert.equal(c.from, '2026-12-19');
  assert.deepEqual(clientsChoiceParams(c), [['from', '2026-12-19']]);
  assert.equal(clientsChoiceApplied(c, false), 1, 'a From date is not counted on the filter');
  assert.equal(clientsChoiceOf({ from: 'soon' }).from, null, 'a malformed ?from= narrows the list');
});

test('3 · old addresses that named the month open it on arrival; a picked day keeps its day view', () => {
  assert.equal(monthOnArrival({ seg: 'dates' }), true);
  assert.equal(monthOnArrival({ cal: 'month' }), true);
  assert.equal(monthOnArrival({ tab: 'calendar' }), true);
  assert.equal(monthOnArrival({ open: 'availability' }), true);
  assert.equal(monthOnArrival({ seg: 'dates', day: '2026-12-19' }), false);
  assert.equal(monthOnArrival({}), false);
  assert.match(PAGE, /startOpen=\{monthOnArrival\(sp\)\}/);
});

test('4 · the face: date heads (This week · <Month> · Earlier) and one status word per row', () => {
  const today = '2026-12-01';
  assert.equal(clientDateHead('2026-12-03', today), 'This week');
  assert.equal(clientDateHead('2026-12-19', today), 'December');
  assert.equal(clientDateHead('2027-01-09', today), 'January 2027');
  assert.equal(clientDateHead('2026-11-20', today), 'Earlier');
  assert.equal(clientDateHead(null, today), 'No date yet');
  const none = { overdue: false, collect: false };
  assert.equal(clientStatusOf('waiting', none), 'asked');
  assert.equal(clientStatusOf('talking', { overdue: true, collect: true }), 'asked', 'an unbooked client shows money');
  assert.equal(clientStatusOf('booked', none), 'booked');
  assert.equal(clientStatusOf('booked', { overdue: false, collect: true }), 'collect');
  assert.equal(clientStatusOf('booked', { overdue: true, collect: true }), 'overdue');
  assert.equal(clientStatusOf('finished', none), 'done');
  assert.equal(clientStatusOf('talking', none, true), 'ended', 'an ended booking reads as one that asks');
  assert.equal(clientStatusOf('booked', none, true), 'booked', 'booked again');
  // The status money is Money's own badges, never a second rule.
  assert.match(PAGE, /moneyPicture\(/);
});

test('5 · the ⚙ keeps Money · Chat forms · Phone calendar; Getting paid and Booked QRs left it', () => {
  assert.match(GEAR, /title: 'Money'[\s\S]{0,120}customers\(\{ seg: 'money' \}\)/);
  assert.match(GEAR, /title: 'Chat forms'[\s\S]{0,140}shop\.index\(\)\}\?maker=forms/, 'Chat forms does not open the shipped maker');
  assert.match(GEAR, /title: 'Phone calendar'[\s\S]{0,120}calendar\.ics/);
  assert.doesNotMatch(GEAR, /<PaymentOptionsSurface\b|Getting paid/, 'Getting paid is back in the ⚙');
  assert.doesNotMatch(GEAR, /title="Booked QRs"|>Booked QRs</, 'Booked QRs is back in the ⚙');
  assert.match(GEAR, /icsHref=\{null\}/, 'the Phone calendar is drawn twice');
  assert.match(PAGE, /qrHref=\{null\}/, 'the dates folds still draw the QR');
});
