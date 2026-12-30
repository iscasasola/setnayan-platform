/**
 * A month of one booking, walked on a phone (28 Dec 2026): each line here was wrong on a screen once.
 * Run: npx tsx --test lib/what-the-walk-found-is-said-right.test.ts
 */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { askGiftLine, askPriceLine } from './ask-facts';
import type { AgreeGiftBasis } from './agree-gifts';
import { knownEventDate, lastPossibleEventDay } from './event-date-words';
import { dayMonth, formatLongDate, monthDay } from './format-date';
import { shortDay } from './supplier-today';
import { eventChatDate } from './event-chat-title';
import { clientDateHead } from '../app/vendor-dashboard/customers/clients-show-sort';
import { isDateMove, stayedDueDates } from './plan-date-moved';
import { quotedWords } from './quoted-words';
import { QUOTE_REVISION_SELECT, seedQuoteRevision } from './quote-revision-seed';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('a date is shown only as far as it is known', () => {
  assert.equal(knownEventDate('2027-12-12', 'year'), '2027-12-12', "'year' is only the column's default on a day somebody picked");
  assert.equal(lastPossibleEventDay('2027-12-12', 'year'), '2027-12-12');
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

test("Today: a 'year' row reads and counts as its own day; a month waits until it is over", async () => {
  const Mod = require('node:module');
  const load = Mod._load;
  const booked = (vendor_id: string, event_id: string) => ({ vendor_id, event_id, vendor_name: 'x', status: 'contracted', service_marked_complete_at: null });
  const event = (event_id: string, event_date: string, event_date_precision: string) => ({ event_id, display_name: event_id, event_date, event_date_precision });
  const lastMonth = new Date(Date.now() - 40 * 86_400_000).toISOString().slice(0, 7);
  const thisMonth = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 7);
  const EVENTS = [event('asks', '2027-12-12', 'year'), event('picked', '2026-01-10', 'year'), event('month-over', `${lastMonth}-01`, 'month'), event('month-open', `${thisMonth}-01`, 'month')];
  const client = {
    rpc: async () => ({ data: [], error: null }),
    from: (table: string) => {
      const q: unknown = new Proxy({}, {
        get: (_t, k) =>
          k === 'then'
            ? (ok: (v: unknown) => unknown) => Promise.resolve({ data: table === 'events' ? EVENTS : [], error: null, count: 0 }).then(ok)
            : k === 'maybeSingle' || k === 'single' ? async () => ({ data: null, error: null }) : () => q,
      });
      return q;
    },
  };
  const whole = <T,>(rows: T[]) => ({ rows, complete: true, error: null });
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    const real = load.call(this, request, ...rest);
    if (/supabase\/admin$/.test(request)) return { ...real, createAdminClient: () => client };
    if (/lock-handshake-flag$/.test(request)) return { ...real, isLockHandshakeEnabled: () => true };
    if (/vendor-room-access$/.test(request))
      return { ...real, fetchVendorRoomEventsDetailed: async () => ({ complete: true, events: [{ eventId: 'other', bookedDate: '2027-12-12', poolId: 'main', createdAt: '2026-12-01T00:00:00Z' }] }) };
    if (/vendor-overview-desk-reads$/.test(request))
      return {
        ...real,
        readLockAgreementRequests: async () => whole([{ event_id: 'asks', vendor_id: 'ask-row', lock_requested_at: new Date().toISOString(), lock_request_expires_at: new Date(Date.now() + 86_400_000).toISOString() }]),
        readBookingsAwaitingCompletion: async () => whole(EVENTS.slice(1).map((e) => booked(`row-${e.event_id}`, e.event_id))),
      };
    return real;
  };
  const { error } = console;
  console.error = () => {};
  try {
    const { fetchVendorOverviewData } = await import('./vendor-overview');
    const data = await fetchVendorOverviewData(client as never, 'shop', []);
    const card = (kind: string) => data.whatsNew.filter((c) => c.kind === kind) as unknown as { eventId: string; eventDate: string; createdAt: string }[];
    assert.equal(card('lock_request')[0]!.eventDate, '2027-12-12');
    assert.deepEqual(data.askDayHolds, { 'ask-row': ['main'] }, 'what is booked that day is counted');
    const done = new Map(card('mark_complete').map((c) => [c.eventId, c]));
    assert.deepEqual([...done.keys()].sort(), ['month-over', 'picked'], 'not on 31 December, and not while the month runs');
    assert.equal(done.get('picked')!.createdAt.slice(0, 10), '2026-01-10', 'the day after, in Manila');
    assert.equal(done.get('month-over')!.eventDate, lastMonth);
  } finally {
    console.error = error;
    Mod._load = load;
  }
});

test('no day is offered as free when only a month is known', () => {
  assert.match(read('app/vendor-dashboard/messages/[threadId]/page.tsx'), /!knownEventDay\(ev\.event_date, ev\.event_date_precision\)\) return null/);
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

test('one rule says when the day is known: the pins and the due date line ask it too', () => {
  for (const p of ['app/vendor-dashboard/messages/[threadId]/page.tsx', 'app/dashboard/[eventId]/messages/[threadId]/page.tsx', 'lib/plan-date-moved.server.ts']) {
    assert.match(read(p), /eventDay(?: =|:) knownEventDay\(/, p);
    assert.doesNotMatch(read(p), /event_date_precision[^\n]*=== 'day'/, p);
  }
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
  assert.match(askGiftLine({ ...basis(0), managerBuys: true, buyers: 'Lia' }), /The shop has no Papic Small left to give\. Ask Lia to add one\./);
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
