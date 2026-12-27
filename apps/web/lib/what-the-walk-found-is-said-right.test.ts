/**
 * A month of one booking, walked on a phone (28 Dec 2026): each line here was wrong on a screen once.
 * Run: npx tsx --test lib/what-the-walk-found-is-said-right.test.ts
 */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { askGiftLine, askPriceLine } from './ask-facts';
import type { AgreeGiftBasis } from './agree-gifts';
import { dayMonth, formatLongDate, knownEventDate, monthDay } from './format-date';
import { shortDay } from './supplier-today';
import { eventChatDate } from './event-chat-title';
import { clientDateHead } from '../app/vendor-dashboard/customers/clients-show-sort';
import { isDateMove, stayedDueDates } from './plan-date-moved';
import { quotedWords } from './quoted-words';
import { QUOTE_REVISION_SELECT, seedQuoteRevision } from './quote-revision-seed';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('a date is shown only as far as it is known', () => {
  assert.equal(knownEventDate('2027-01-01', 'year'), '2027');
  assert.equal(knownEventDate('2027-08-01', 'month'), '2027-08');
  assert.equal(knownEventDate('2027-08-14', 'day'), '2027-08-14');
  assert.equal(knownEventDate('2027-08-14', undefined), '2027-08-14', 'an unread precision keeps the day');
  assert.equal(knownEventDate(null, 'year'), null);
  assert.deepEqual([formatLongDate('2027'), formatLongDate('2027-08'), formatLongDate('2027-08-14')], ['2027', 'August 2027', 'August 14, 2027']);
  assert.deepEqual([monthDay('2027'), dayMonth('2027-08'), shortDay('2027-08')], ['2027', 'Aug 2027', 'Aug 2027']);
  assert.equal(eventChatDate('2027', Date.parse('2026-12-28T00:00:00Z')), '(2027)');
});

test('a client dated only by a year is not filed under a month, nor as gone before the year is over', () => {
  assert.equal(clientDateHead('2027', '2026-12-28'), '2027');
  assert.equal(clientDateHead('2026', '2026-12-28'), '2026');
  assert.equal(clientDateHead('2025', '2026-12-28'), 'Earlier');
  assert.equal(clientDateHead('2026-12', '2026-12-28'), 'December');
});

test('no day is offered as free when only a year or a month is known', () => {
  assert.match(read('app/vendor-dashboard/messages/[threadId]/page.tsx'), /knownEventDate\(ev\.event_date, ev\.event_date_precision\)\?\.length !== 10\) return null/);
});

const plan = { planMadeAt: '2026-12-01T00:00:00Z', dateMovedAt: '2026-12-20T00:00:00Z', eventDay: '2026-12-26', todayIso: '2026-12-22' };
const steps = [
  { seq: 0, due_date: '2026-12-01', state: 'paid' },
  { seq: 1, due_date: '2026-12-21', state: 'due' },
  { seq: 2, due_date: '2026-12-24', state: 'due' },
  { seq: 3, due_date: '2027-06-04', state: 'due' },
];

test('a due date that stayed while the event moved says so, at that payment only', () => {
  assert.deepEqual(stayedDueDates({ ...plan, steps }), [1, 3], 'already past, or after the event; never a paid one');
  assert.deepEqual(stayedDueDates({ ...plan, steps, eventDay: null }), [1], 'with no known day nothing is after the event');
  assert.deepEqual(stayedDueDates({ ...plan, steps, dateMovedAt: null }), [], 'never moved, or unread: nothing is said');
  assert.deepEqual(stayedDueDates({ ...plan, steps, dateMovedAt: '2026-11-20T00:00:00Z' }), [], 'moved before the plan was made');
  assert.equal(isDateMove('2027', '2026-12-26'), true);
  assert.equal(isDateMove('2027', '2027-06-04'), false, 'picking the day inside the year they said is not a move');
  assert.equal(isDateMove(null, '2027-06-04'), false);
});

test('both sides draw that line from the same stepper', () => {
  for (const p of [
    'app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx',
    'app/vendor-dashboard/messages/[threadId]/_components/vendor-payment-live.tsx',
  ])
    assert.match(read(p), /<PaymentPlanStepper[^>]*stayedSeqs=/, p);
});

const pack = { code: 'PAPIC_SMALL', title: 'Papic Small', kind: 'papic', credits: 150, srpCentavos: 15000 };
const basis = (free: number | null) =>
  ({ packs: [pack], feeCentavos: 100000, billCentavos: 100000, limitPct: 30, free: free === null ? null : { packs: { PAPIC_SMALL: free } }, eventHas: {}, sent: {} }) as unknown as AgreeGiftBasis;

test('a short yes says the price first', () => {
  assert.equal(askPriceLine(36000), 'You agree to ₱36,000 in all.');
  assert.match(askPriceLine(null)!, /^No price to show here/);
  assert.equal(askPriceLine(undefined), null);
});

test('a short yes names the gift it gives, and never hides that it could not be read', () => {
  assert.equal(askGiftLine(basis(2)), 'Your yes also gives the couple 1 × Papic Small, from your stock.');
  assert.match(askGiftLine(basis(0)), /You have no Papic Small left to give/);
  assert.match(askGiftLine(basis(null)), /couldn’t be read/, 'an unread stock is not an empty one');
  assert.match(askGiftLine(null), /couldn’t be read/);
  const panel = read('app/vendor-dashboard/clients/[eventId]/_components/booking-ask-panel.tsx');
  assert.ok(panel.indexOf('<AskGiftLine') < panel.indexOf('<BlockerAskRow event'), 'above the chat’s Agree');
  const today = read('app/vendor-dashboard/_components/overview-sections.tsx');
  const body = today.slice(today.indexOf('export function LockRequestBody'));
  assert.ok(body.indexOf('<AskGiftLine') > 0 && body.indexOf('<AskGiftLine') < body.indexOf('action={agreeLock}'), 'above Today’s Agree');
});

test('a reason that ends with its own full stop gets no second one', () => {
  assert.equal(quotedWords('Not in our account today.').includes('.”.'), false);
});

test('an updated quote keeps the cards the old one was built from', () => {
  const row = { public_id: 'Q', title: 'T', total_centavos: 1, status: 'sent', sent_at: null, rendered_body: null, valid_until: null, line_items: [], payment_method_ids: [] };
  assert.deepEqual(seedQuoteRevision({ ...row, service_card_ids: ['a', 'b'] }).cardIds, ['a', 'b']);
  assert.deepEqual(seedQuoteRevision(row).cardIds, []);
  assert.match(QUOTE_REVISION_SELECT, /\bservice_card_ids\b/, 'the page asks for them');
  assert.match(read('app/_components/proposal-maker.tsx'), /setPickedCards\] = useState<Record<string, boolean>>\(\(\) =>\s*Object\.fromEntries\(\(revision\?\.cardIds/);
});
