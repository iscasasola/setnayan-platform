/**
 * 🧾 THE SIMPLER TODAY KEEPS EVERY DOOR (owner APPROVE 2026-10-14 — corpus DECISION_LOG ✅ "THE SIMPLER SUPPLIER
 * DASHBOARD"; prototype `Setnayan/prototypes/supplier_easy_dashboard_2026-10-14_fable.html`, SCREENS.today;
 * checklist `controller-2026-10-12/SUPPLIER_NEEDS_CHECKLIST_2026-10-14.md` § A 9.x / 12.x and § B F2–F14).
 *
 * The redraw could lose a door without anything turning red — so each one is asserted on REAL MARKUP, drawn by the
 * ONE assembly (`assembleSupplierToday`) and the ONE drawing (`SupplierTodayScreen`) the page and the dev lab share:
 *
 *   1 · the Next card keeps LIVE's nine rules — an overdue fee never jumps ahead of a couple's ask
 *   2 · a booking ask is answered ON the card: the fee named ABOVE Agree, Agree posts the shipped form, Turn it down
 *       keeps its reason; the couple's initials; a hall already booked that day and an unapproved shop said before
 *   3 · every Also-waiting kind keeps its answer — Move / Unlock my service, Agree to remove it in the DANGER look /
 *       Keep it for now, I delivered this service, Post reply — and the doors (quote, contract, dispute) go somewhere
 *   4 · every unpaid booking fee has its Pay, the "introduced" line, and the lock said once — for EVERY unsettled
 *       bill while the lock is enforced (D2 X1), only an overdue one while it is not
 *   5 · after Agree with the couple's news held for the fee: the shipped sentence + "Pay the booking fee", under the card
 *   6 · the event day: Run the day · Chat, waiting · next moment · checked in, Also today — and NONE of the day's
 *       numbers while an unpaid fee keeps the day locked
 *   7 · Coming up carries the bookings from outside ("from outside") and, with more than one schedule, its name
 *   8 · the Shop row: Checking · Live · Not yet, "details N of M", and How is business
 *   9 · the setup card is "N of 6"
 *  10 · the read census — the page must not grow (three shop-row reads are one; earnings skipped on an event day)
 *
 * SABOTAGE (each seen red before this shipped — the PR body lists the runs).
 *
 * 🔁 RE-AIMED 1 Dec 2026 (FIVE TABS, owner "five tabs"): Today is ONE list — the date, one title, one frame. Tests 1–5 and 9 draw the
 * page's own list (`buildTodayV2`) or the screen's fallback rows; 6 holds the event-day row; 7 and 8 hold that Coming up and the
 * Shop row left Today while the assembly still carries them (Clients · the Shop tab); 10 drops the reads Today stopped making.
 *
 * 🔁 RE-AIMED 2026-11-08 (THE ONE BUILD, v103 + owner v112 *"Jump"*; A2 §3 table): the Next card is retired and every
 * Today row jumps, so each door is asserted WHERE IT LIVES NOW — the booking ask's fee-before-Agree on the client's
 * booking-ask panel; "Pay the booking fee" on the bill row; the event day on today's photo card (its chips) and the
 * Also-today rows; "every kind keeps its answer" becomes "every kind keeps a PAGE". Tests 7 and 8 are unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import type { UpcomingEventRow, WhatsNewCard } from '@/lib/vendor-overview';
import type { DueFeeBill } from '@/lib/booking-fee-disclosure';
import type { SupplierTodayInput } from '@/lib/supplier-today-view';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    // Five tabs (owner 1 Dec 2026): the page's own list draws `TodayQuickRow`, which reads the router.
    if (request === 'next/navigation') {
      return { useRouter: () => ({ push() {}, replace() {}, refresh() {} }), usePathname: () => '/vendor-dashboard', useSearchParams: () => new URLSearchParams() };
    }
    return load.call(this, request, ...rest);
  };
}

const WEB = join(import.meta.dirname, '..', '..', '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const text = (html: string) =>
  html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&rsquo;/g, '’').replace(/\s+/g, ' ');
const TODAY = '2026-10-14';
const NOW = Date.parse('2026-10-14T02:00:00Z');
const ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const ahead = (h: number) => new Date(NOW + h * 3_600_000).toISOString();
const noop = async () => {};

const INQUIRY: WhatsNewCard = {
  kind: 'inquiry', id: 'inq-am', threadId: 't-am', title: 'New inquiry — New customer', descriptor: 'Ana & Miguel',
  eventDate: '2026-12-12', place: null, category: null, paxAtInquiry: 150, messageExcerpt: 'Are you free on Dec 12?', createdAt: ago(2),
};
const ASK: WhatsNewCard = {
  kind: 'lock_request', id: 'lockreq-ev-rc', eventId: 'rc', eventVendorId: 'ev-rc', coupleName: 'Rolando & Carmen',
  eventDate: '2026-12-12', requestedAt: ago(20), expiresAt: ahead(28), threadId: 't-rc',
};
const MOVE: WhatsNewCard = {
  kind: 'date_change', id: 'dc', eventId: 'cruz', eventVendorId: 'ev-cruz', coupleName: 'Cruz', fromDate: '2026-10-18',
  fromPrecision: 'day', proposedDate: '2026-10-25', proposedPrecision: 'day', askedAt: ago(30), dueAt: ahead(46),
};
const REMOVE: WhatsNewCard = { kind: 'delete_request', id: 'del', eventId: 'dz', eventVendorId: 'ev-dz', eventDate: '2026-12-12', requestedAt: ago(40), coupleName: 'Dizon debut' };
const DONE: WhatsNewCard = { kind: 'mark_complete', id: 'done', eventVendorId: 'ev-rd', eventId: 'rd', eventName: 'Reyes debut', eventDate: '2026-10-10', createdAt: ago(50) };
const REVIEW: WhatsNewCard = { kind: 'review', id: 'rev', reviewId: 'r1', coupleName: 'Cruz', quote: 'Lovely.', rating: 5, createdAt: ago(60) };
const QUOTE: WhatsNewCard = { kind: 'quote_draft', id: 'q', proposalId: 'p', publicId: null, eventId: 'rc2', title: 'Rolando & Carmen', totalCentavos: 4_500_000, createdAt: ago(70) };
const CONTRACT: WhatsNewCard = { kind: 'contract_draft', id: 'k', contractId: 'k1', eventId: 'lt', title: 'Lim & Tan', createdAt: ago(80) };
const LAPSED: WhatsNewCard = { kind: 'lock_request_lapsed', id: 'lap', eventId: 'dp', eventVendorId: 'ev-dp', coupleName: 'Dela Peña', eventDate: '2026-11-07', requestedAt: ago(200), expiresAt: ago(150) };
const DISPUTE: WhatsNewCard = { kind: 'dispute', id: 'disp', eventId: 'pz', eventName: 'Perez', label: null, createdAt: ago(140), threadHref: '/vendor-dashboard/messages/t-pz' };

const since = (c: WhatsNewCard) =>
  new Date(
    'lastMessageAt' in c ? c.lastMessageAt
    : 'requestedAt' in c ? c.requestedAt
    : 'askedAt' in c ? c.askedAt
    : 'recordedAt' in c ? c.recordedAt
    : 'proposedAt' in c ? c.proposedAt
    : c.createdAt,
  );

const up = (id: string, name: string, date: string, poolId: string, inDays: number): UpcomingEventRow => ({
  id: `up-${id}`, eventId: id, eventName: name, date, place: 'Makati', category: null, inDays,
  href: `/vendor-dashboard/clients/${id}?tab=details`, threadHref: `/vendor-dashboard/messages/t-${id}`, opensCard: true, guests: 150, poolId,
});
const UPCOMING = [up('reyes', 'Reyes debut', '2026-10-17', 'main', 3), up('cruz', 'Cruz wedding', '2026-10-18', 'main', 4)];
const bill = (id: string, name: string, dueOn: string, introducedOn: string | null = '2026-10-12'): DueFeeBill => ({
  orderId: `S89O-${id.toUpperCase().padEnd(10, '0')}`, amountPhp: 4250, eventId: id, coupleName: name, dueOn, introducedOn,
});

type Opt = Partial<SupplierTodayInput> & {
  desk?: WhatsNewCard[];
  forecast?: boolean;
  /** Draw the page's own list (`buildTodayV2`) rather than the screen's fallback rows. */
  v2?: boolean;
  outcome?: { text: string; tone: 'ok' | 'note' | 'bad'; door?: { label: string; href: string } | null } | null;
};

async function draw(o: Opt = {}): Promise<{ html: string; view: import('@/lib/supplier-today-view').SupplierTodayView }> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SupplierTodayScreen } = await import('./supplier-today-screen');
  const { assembleSupplierToday } = await import('@/lib/supplier-today-view');
  const { splitDesk } = await import('@/lib/vendor-desk-disposition');
  const { bookingFeeForecast } = await import('@/lib/booking-fee-disclosure');
  const { BOOKING_FEE } = await import('@/lib/booking-fee');
  const { answer, news } = splitDesk(o.desk ?? []);
  const view = assembleSupplierToday({
    needsAnswer: answer,
    closed: news,
    deskIncomplete: false,
    upcoming: UPCOMING,
    schedules: { pools: [{ id: 'main', name: 'Main team' }], outside: [], complete: true },
    firstSteps: null,
    verified: true,
    findable: true,
    findability: null,
    feeBills: [],
    feeEnforced: true,
    earnings: { confirmedPhp: 0, expectedPhp: 186_000, paydayMeasured: true },
    credit: null,
    payoutReadiness: 'ready',
    payoutHref: '/vendor-dashboard/shop?open=payments#shop-folds',
    shop: { name: 'Lumina Studio', categoryWord: 'Photo & video', details: { done: 6, total: 6, complete: true }, awardWord: null, milestoneWord: null },
    views: 312,
    inquiries28: 14,
    dayFacts: null,
    todayIso: TODAY,
    now: NOW,
    since,
    ...o,
  });
  if (o.v2) {
    // Five tabs (owner 1 Dec 2026): the list the page really draws — `buildTodayV2`'s one list — not the screen's fallback.
    const { buildTodayV2 } = await import('./today-v2-assemble');
    const { readTodayAside } = await import('@/lib/today-aside');
    const built = buildTodayV2({
      view,
      needsAnswer: answer,
      closed: news,
      deskIncomplete: false,
      billsUnread: false,
      now: NOW,
      reads: null,
      aside: readTodayAside(null, TODAY),
      feeForecasts: {},
      payoutReadiness: 'ready',
      todayIso: TODAY,
      events: o.upcoming ?? UPCOMING,
    });
    const html2 = renderToStaticMarkup(React.createElement(SupplierTodayScreen, { view: built.view, v2: built.v2, outcome: o.outcome ?? null, todayIso: TODAY }));
    return { html: html2, view: built.view };
  }
  const html = renderToStaticMarkup(
    React.createElement(SupplierTodayScreen, { view, outcome: o.outcome ?? null, todayIso: TODAY }),
  );
  return { html, view };
}
/** The Needs-you list, as drawn. */
// Five tabs (owner 1 Dec 2026): the list is the whole page now — the screen without an assembled list draws `view.needs` as
// rows marked `data-today-row`, then the booking-fee bills; nothing follows it (no Coming up, no Shop row).
const needsOf = (html: string) => html.slice(html.indexOf('data-today-needs='));
/** A Needs-you row's href by its key. */
const hrefOf = (html: string, key: string) => (needsOf(html).match(new RegExp(`<a[^>]*data-today-row="${key}"[^>]*>`))?.[0].match(/href="([^"]+)"/)?.[1] ?? '').replace(/&amp;/g, '&');

/* ═══ 1 · LIVE's NINE RULES — NOW THE ROW ORDER ══════════════════════════ */

// SABOTAGE: move `if (input.fee)` above `if (input.answer)` in pickSupplierNext → RED (the order constant).
test('1 · the order is LIVE’s nine rules — a couple’s ask comes before a fee, and the fee is still on the page', async () => {
  const { SUPPLIER_NEXT_ORDER } = await import('@/lib/supplier-today');
  assert.deepEqual([...SUPPLIER_NEXT_ORDER], ['run_day', 'answer', 'unread', 'setup', 'findable', 'tomorrow', 'fee', 'payday', 'clear']);
  const { html } = await draw({ desk: [INQUIRY], feeBills: [bill('cruz', 'Cruz wedding', '2026-10-10')] });
  const needs = needsOf(html);
  const ask = needs.indexOf('data-today-row="inq-am"');
  const fee = needs.indexOf('data-fee-bill-today=""');
  assert.ok(ask > 0 && fee > ask, 'an overdue fee is drawn ahead of a couple’s ask');
});

/* ═══ 2 · THE ASK — ITS ROW JUMPS TO THE CLIENT, WHERE THE FEE IS NAMED BEFORE AGREE ═══════════════════ */

// SABOTAGE: drop `<BookingFeeNotice disclosure={feeForecast} />` from booking-ask-panel.tsx → RED (no fee above Agree).
test('2 · a booking ask jumps to the client’s Details — and there the fee is named BEFORE Agree, the shipped form, Turn it down', async () => {
  const { html } = await draw({ desk: [ASK] });
  assert.equal(hrefOf(html, 'lockreq-ev-rc'), '/vendor-dashboard/clients/rc?tab=details&from=today', 'the ask does not open the client');
  assert.doesNotMatch(needsOf(html), /<form/, 'the ask is answered on Today again');
  const panel = code('app/vendor-dashboard/clients/[eventId]/_components/booking-ask-panel.tsx');
  const fee = panel.indexOf('<BookingFeeNotice disclosure={feeForecast} />');
  const agree = panel.indexOf('<NotThroughForm action={agreeLock}>');
  assert.ok(fee > 0 && agree > fee, 'on the client page the fee is not named before Agree — a fee named after the press is a receipt');
  assert.match(panel, /label="Turn it down"/);
});

// SABOTAGE: `if (names.length > 0)` → `if (false)` → RED.
test('2b · before the tap: a hall already booked that day, and an unapproved shop, are said on the ask’s row', async () => {
  const halls = { pools: [{ id: 'A', name: 'Hall A' }, { id: 'B', name: 'Hall B' }, { id: 'C', name: 'Hall C' }], outside: [{ blockId: 'o', date: '2026-12-12', clientName: 'Rotary', poolId: 'C' }], complete: true };
  const row = (h: string) => text(needsOf(h).slice(needsOf(h).indexOf('data-today-row="lockreq-ev-rc"'), needsOf(h).indexOf('</a>', needsOf(h).indexOf('data-today-row="lockreq-ev-rc"'))));
  const { html } = await draw({ desk: [ASK], schedules: halls, askDayHolds: { 'ev-rc': ['A'] } });
  assert.match(row(html), /Hall A and Hall C are booked that day/, `the taken halls are not said: ${row(html)}`);
  // Five tabs (owner 1 Dec 2026): the screen's fallback rows draw no pill; the assembled row still carries "Taken".
  assert.equal((await draw({ desk: [ASK], schedules: halls, askDayHolds: { 'ev-rc': ['A'] } })).view.needs.find((n) => n.key === 'lockreq-ev-rc')?.pill?.word, 'Taken');
  const two = { ...halls, pools: halls.pools.map((p) => ({ ...p, cap: 2 })) };
  assert.doesNotMatch(row((await draw({ desk: [ASK], schedules: two, askDayHolds: { 'ev-rc': ['A'] } })).html), /booked that day|full that day/);
  assert.match(row((await draw({ desk: [ASK], schedules: two, askDayHolds: { 'ev-rc': ['A', 'A'] } })).html), /Hall A is full that day/);
  assert.doesNotMatch(row((await draw({ desk: [ASK], askDayHolds: { 'ev-rc': ['main'] } })).html), /booked that day/);
  assert.match(row((await draw({ desk: [ASK], verified: false })).html), /Not verified yet/);
});

/* ═══ 3 · EVERY KIND KEEPS A PAGE ═════════════════════════════════════════ */

test('3 · every kind keeps a page — each row jumps to where its answer is given', async () => {
  const { html } = await draw({ desk: [INQUIRY, MOVE, REMOVE, DONE, REVIEW, QUOTE, CONTRACT, LAPSED, DISPUTE] });
  const want: Record<string, string> = {
    [INQUIRY.id]: '/vendor-dashboard/messages/t-am',
    dc: '/vendor-dashboard/clients/cruz?tab=details&from=today',
    del: '/vendor-dashboard/clients/dz?tab=details&from=today',
    done: '/vendor-dashboard/clients/rd?tab=details&from=today',
    rev: '/vendor-dashboard/website#reply_r1',
    q: '/vendor-dashboard/customers?seg=money&open=proposals#customer-tools',
    k: '/vendor-dashboard/customers?seg=money&open=contracts#customer-tools',
    lap: '/vendor-dashboard/clients/dp?tab=details&from=today',
    disp: '/vendor-dashboard/messages/t-pz',
  };
  for (const [key, href] of Object.entries(want)) assert.equal(hrefOf(html, key), href, `${key}: the row goes to ${hrefOf(html, key) || 'nowhere'}`);
  const t = text(needsOf(html));
  assert.match(t, /Cancel request.*Dizon debut/);
  assert.match(t, /Ask lapsed.*Dela Peña/);
  assert.equal((await draw({ desk: [LAPSED] })).view.needs.find((n) => n.key === 'lap')?.pill?.word, 'Lapsed');
  assert.match(t, /Dispute open.*Setnayan is looking/);
  // Five tabs (owner 1 Dec 2026): there is no "Needs you today" heading any more — the one title says it. And of these
  // doors only the desk kinds Today keeps (a fee to confirm · a booking to agree · a date change · a review) are rows of
  // the page's own list; the rest (a reply, a quote, a contract, a delete request, a dispute…) live in Clients.
  assert.doesNotMatch(text(html), /Needs you today/);
  const { html: page } = await draw({ desk: [INQUIRY, MOVE, REMOVE, DONE, REVIEW, QUOTE, CONTRACT, LAPSED, DISPUTE], v2: true });
  for (const kept of ['dc', 'rev']) assert.ok(page.includes(`/${kept === 'dc' ? 'vendor-dashboard/clients/cruz?tab=details&amp;from=today' : 'vendor-dashboard/website#reply_r1'}`), `${kept}: Today lost a kept door`);
  for (const gone of ['/vendor-dashboard/messages/t-am', '/vendor-dashboard/clients/dz', '/vendor-dashboard/clients/rd', 'open=proposals', 'open=contracts', '/vendor-dashboard/clients/dp', '/vendor-dashboard/messages/t-pz']) {
    assert.ok(!page.includes(gone), `the page's list still has a row to ${gone}`);
  }
});

/* ═══ 4 · THE FEE ROWS AND THE LOCK ═══════════════════════════════════════ */

// SABOTAGE: `if (enforced) return feeEnforcementSentence(...)` removed from feeLockLine → RED (a due bill hides the lock).
test('4 · every unpaid fee has its Pay and its introduced line; the lock is said once, for every bill while enforced', async () => {
  const { vendorBookingFeePayPath } = await import('@/lib/vendor-booking-fees');
  const bills = [bill('lt', 'Lim & Tan wedding', '2026-10-20'), bill('cruz', 'Cruz wedding', '2026-10-10', null)];
  // Five tabs (owner 1 Dec 2026): each bill is its own row of the page's one list, its card holding the introduced line + the lock.
  const { html } = await draw({ desk: [INQUIRY], feeBills: bills, v2: true });
  const rows = html.split('data-fee-bill-today=""').slice(1);
  assert.equal(rows.length, 2, 'not every unpaid fee is a row');
  for (const b of bills) assert.ok(html.includes(`href="${vendorBookingFeePayPath(b.orderId)}"`), `${b.coupleName}: no Pay`);
  const t = text(html);
  // Five tabs (owner 1 Dec 2026): each bill is a row of the one list — its title, its level and amount on the line; the
  // card holds the introduced line and the lock's sentence (said in each open bill's card while the gate holds).
  assert.match(t, /Booking fee · Lim & Tan wedding Soon · due Tue 20 Oct ₱4,250\.00 · due Tue 20 Oct Setnayan introduced this couple to you on Oct 12, 2026\./);
  assert.match(rows[1]!, /data-fee-introduced=""/, 'the introduced line is not in the bill’s card');
  assert.match(t, /Booking fee · Cruz wedding Overdue · since Sat 10 Oct ₱4,250\.00 · overdue since Sat 10 Oct/);
  assert.doesNotMatch(rows[0]!.split('data-fee-bill-today=""')[0]!, /data-fee-introduced/, 'a bill with no introduced date said one');
  const lock = /this event’s details and day-of tools stay locked until the fee is settled/g;
  assert.equal((t.match(lock) ?? []).length, 2, 'the lock is not said in every open bill’s card while enforced');
  assert.equal(((await draw({ desk: [INQUIRY], feeBills: [bills[0]!], v2: true })).html.match(lock) ?? []).length, 1);
  assert.doesNotMatch((await draw({ desk: [INQUIRY], feeBills: [bills[0]!], feeEnforced: false, v2: true })).html, lock, 'the lock is said while it is not enforced and nothing is overdue');
  const overdueOnly = await draw({ desk: [INQUIRY], feeBills: bills, feeEnforced: false, v2: true });
  assert.ok(overdueOnly.view.lockLine, 'an overdue bill does not say the gate’s sentence');
  assert.ok(text(overdueOnly.html).includes(text(overdueOnly.view.lockLine!)), 'the gate’s sentence is not said in the bill’s card');
  // With nothing else waiting the lone fee is still a row with its Pay (the Next card that showed it is retired).
  const alone = (await draw({ feeBills: [bills[0]!], earnings: null })).html;
  assert.match(alone, new RegExp(`href="${vendorBookingFeePayPath(bills[0]!.orderId).replace(/[?/.]/g, '\\$&')}"`));
});

/* ═══ 5 · AFTER AGREE, THE FEE HELD ═══════════════════════════════════════ */

// SABOTAGE: drop `door: lockAnswer.door ?? null` from the page's outcome → RED (page anchor).
test('5 · after Agree with the news held: the shipped sentence and "Pay the booking fee", right above Needs you today', async () => {
  const { lockAgreeNotice } = await import('@/lib/lock-answer-notice');
  const said = lockAgreeNotice('ok', { feeHeld: true })!;
  // RW-38 (walk 13 Nov 2026): the couple is never hurt by the fee — the booking stands; the gate is named only when on.
  // ⏳ 9 Dec 2026, decision 4 (option B): the couple is told at the yes.
  assert.equal(said.text, 'You took the booking — it stands for the couple whatever happens. The couple has been told. Your Setnayan booking fee for it is due. It falls due 7 days after the couple’s first payment.');
  assert.equal(
    lockAgreeNotice('ok', { feeHeld: true, feeLocksEvent: true })!.text,
    'You took the booking — it stands for the couple whatever happens. The couple has been told. Your Setnayan booking fee for it is due. It falls due 7 days after the couple’s first payment. Paying it opens this event’s details and day-of tools.',
  );
  const { html } = await draw({ desk: [INQUIRY], outcome: { text: said.text, tone: 'ok', door: said.door ?? null } });
  const at = html.indexOf('role="status" data-supplier-outcome="ok"');
  assert.ok(at > 0 && at < html.indexOf('data-today-needs='), 'the status line is not above Needs you today');
  const line = html.slice(at, html.indexOf('data-today-needs='));
  assert.match(text(line), /You took the booking — it stands for the couple whatever happens\. The couple has been told\. Your Setnayan booking fee for it is due\./);
  assert.match(line, /href="\/vendor-dashboard\/booking-fees"[\s\S]*Pay the booking fee/);
  assert.match(code('app/vendor-dashboard/page.tsx'), /door: lockAnswer\.door \?\? null,/);
  assert.match(code('app/vendor-dashboard/page.tsx'), /feeHeld: lockAgreeFeeHeld\(search\.fee\)/);
});

/* ═══ 6 · THE EVENT DAY ═══════════════════════════════════════════════════ */

// SABOTAGE: `eventDayOnly` returning every booking → RED (tomorrow's and next week's events become rows).
test('6 · the event day: ONLY today’s event is a row, and it opens the live console — the old day card and Also today are gone', async () => {
  const day = [up('cruz', 'Jun & Liza Cruz', TODAY, 'main', 0), ...UPCOMING];
  const { eventHubViewHref } = await import('@/lib/event-hub-views');
  const { html } = await draw({ desk: [INQUIRY], upcoming: day, earnings: null, v2: true });
  const t = text(html);
  assert.match(t, /Jun & Liza Cruz is today Today · Makati · open the Hub/);
  assert.equal((html.match(/data-today-event-day="/g) ?? []).length, 1, 'only the event that is today is a row');
  assert.ok(html.includes(`href="${eventHubViewHref('cruz', 'day')}"`), 'the event row does not open the live console');
  assert.doesNotMatch(t, /Reyes debut|Cruz wedding/, 'a later booking is a row of Today');
  assert.doesNotMatch(html, /data-today-also-today|data-today-coming-up|data-today-next-events/, 'the old day parts are drawn on Today again');
  // Five tabs (owner 1 Dec 2026): the photo card (next moment · checked in), Also today and the day-facts read left Today —
  // the day's facts live in the live console and Clients. The page hands none of it.
  const page = code('app/vendor-dashboard/page.tsx');
  assert.doesNotMatch(page, /readEventDayFacts|assembleNextEvents|dayNext:|fetchVendorEarningsSummary/, 'the page reads the day’s facts / earnings again');
  // An unpaid fee on today's event: its bill is a row too, and says why the day is locked.
  const locked = await draw({ desk: [INQUIRY], upcoming: day, earnings: null, feeBills: [bill('cruz', 'Jun & Liza Cruz', '2026-10-16')], v2: true });
  assert.match(locked.html, /data-fee-bill-today=""/);
  assert.match(text(locked.html), /stay locked until the fee is settled/);
  assert.doesNotMatch(locked.html, /data-today-also-today/);
});

/* ═══ 7 · COMING UP ═══════════════════════════════════════════════════════ */

// SABOTAGE: drop `...schedules.outside.map(` from the Coming-up list → RED.
test('7 · Coming up left Today (it is Clients now) — the assembly still carries the outside bookings and the schedule’s name', async () => {
  const pools = { pools: [{ id: 'main', name: 'Main team' }, { id: 'second', name: 'Second team' }], outside: [{ blockId: 'o1', date: '2026-10-15', clientName: 'Tan corporate', poolId: 'second' }], complete: true };
  const { html, view } = await draw({ schedules: pools });
  // Five tabs (owner 1 Dec 2026): Next events / Coming up / All dates → Clients. Today draws none of it.
  assert.doesNotMatch(html, /data-today-coming-up|Coming up|from outside|Main team/);
  const row = (id: string) => view.comingUp.find((c) => c.id === id);
  assert.deepEqual([row('out-o1')?.label, row('out-o1')?.line, row('out-o1')?.outside], ['Thu 15 Oct · Tan corporate', 'Second team · from outside', true]);
  assert.deepEqual([row('up-reyes')?.label, row('up-reyes')?.line], ['Sat 17 Oct · Reyes debut', 'Main team · Makati']);
  assert.equal(row('out-o1')?.href, '/vendor-dashboard/customers?seg=dates&day=2026-10-15');
  assert.equal(view.numbers.thisWeek, '3', 'an outside booking this week is not counted');
  // One schedule: no name to say.
  assert.ok(!(await draw()).view.comingUp.some((c) => /Main team/.test(c.line ?? '')));
});

/* ═══ 8 · THE SHOP ROW ═════════════════════════════════════════════════════ */

test('8 · the Shop row left Today (the Shop tab) — the assembly still says Not sent · Live · Not yet, what is left of the details, and how business is doing', async () => {
  // Five tabs (owner 1 Dec 2026): the Shop row and How is business → the Shop tab. Today draws neither.
  assert.doesNotMatch((await draw({})).html, /data-today-shop|How is business|looked ·/);
  const shopOf = async (o: Opt) => (await draw(o)).view;
  const live = await shopOf({});
  assert.deepEqual([live.shop.name, live.shop.line, live.shop.pill, live.business.line], ['Lumina Studio', 'Photo & video · couples can find you', 'Live', '312 looked · 14 asked']);
  const notYet = await shopOf({ findable: false });
  assert.deepEqual([notYet.shop.line, notYet.shop.pill], ['Photo & video · not shown yet', 'Not yet']);
  const notSent = await shopOf({ verified: false, findable: false, views: null, shop: { name: 'San Agustin Parish', categoryWord: 'Church', details: { done: 4, total: 6, complete: false }, awardWord: null, milestoneWord: null } });
  assert.deepEqual([notSent.shop.line, notSent.shop.pill, notSent.business.line], ['Church · send your documents to get Verified · details 4 of 6', 'Not sent', 'Couples can open your page by its link and message you']);
  // A views read that did not come back prints no number at all — never 0.
  assert.equal((await shopOf({ views: null })).business.line, null);
});

/* ═══ 9 · SETUP ════════════════════════════════════════════════════════════ */

// ⚠ The setup Next card ("N of 7") is retired with the Next card (v103); five tabs (1 Dec 2026): a new shop's setup is ROWS of the one list.
test('9 · a new shop: setup is rows of the one list — no six-step block on top, no cover row, no "finish setting up" row repeating them', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SupplierTodayScreen } = await import('./supplier-today-screen');
  const { buildFirstStepsRail } = await import('@/lib/vendor-first-steps');
  const { assembleSupplierToday } = await import('@/lib/supplier-today-view');
  const { buildTodayV2 } = await import('./today-v2-assemble');
  const { readTodayAside } = await import('@/lib/today-aside');
  const { todaySetupRows } = await import('@/lib/supplier-setup');
  const { businessProfileChecklist } = await import('@/lib/vendor-profile');
  const rail = buildFirstStepsRail({ verified: false, profileDone: 4, profileTotal: 6, serviceCount: 0, docsStatus: 'none', docsIn: 0, docsTotal: 4, submitMissing: [], customerCount: 0 });
  const base = { needsAnswer: [], closed: [], deskIncomplete: false, upcoming: [], schedules: { pools: [], outside: [], complete: true }, firstSteps: rail, verified: false, findable: false, findability: null, feeBills: [], feeEnforced: true, earnings: null, credit: null, payoutReadiness: 'unreadable' as const, payoutHref: '/x', shop: { name: 'S', categoryWord: null, details: { done: 4, total: 6, complete: false }, awardWord: null, milestoneWord: null }, views: null, inquiries28: null, dayFacts: null, todayIso: TODAY, now: NOW, since };
  const view = assembleSupplierToday({ ...base, setupDrawn: false });
  const setup = todaySetupRows({ rail, checklist: businessProfileChecklist(null).items, alertsOn: false, pay: 'none' });
  const built = buildTodayV2({ view, needsAnswer: [], closed: [], deskIncomplete: false, billsUnread: false, now: NOW, reads: null, aside: readTodayAside(null, TODAY), feeForecasts: {}, payoutReadiness: 'unreadable', todayIso: TODAY, setup });
  const html = renderToStaticMarkup(React.createElement(SupplierTodayScreen, { view: built.view, v2: built.v2, outcome: null, todayIso: TODAY }));
  assert.ok((html.match(/data-today-extra="setup-/g) ?? []).length >= 3, 'a new shop has no setup rows');
  assert.doesNotMatch(html, /data-today-row="door-setup"/, 'a row repeats the setup rows');
  assert.doesNotMatch(html, /data-today-cover|data-today-stats|data-setup-headline|data-fold="setup-/, 'a new shop draws the cover row or the six steps again');
});

/* ═══ 10 · THE READ CENSUS ════════════════════════════════════════════════ */

// SABOTAGE: put back a `.select('subscription_credit_php, tier_expires_at')` read on the page → RED.
test('10 · the page does not grow: one shop-row read for three, the schedules and their days side by side, no read of its own', () => {
  const page = code('app/vendor-dashboard/page.tsx');
  assert.doesNotMatch(page, /\.from\(/, 'the page reads a table itself again — reads live in their modules, counted');
  assert.doesNotMatch(page, /fetchVendorBusinessStartDate|subscription_credit_php/, 'a single-column shop-row read is back');
  // The setup rows start beside the overview read (8-trips budget): the shop row lands as `row` in that chain.
  assert.match(page, /fetchVendorFirstStepsState\(supabase, profile, \{\s*verified: row \? row\.verified : undefined,/, 'first steps reads verification_state again');
  const server = code('lib/supplier-today.server.ts');
  assert.equal((server.match(/\.from\('vendor_profiles'\)/g) ?? []).length, 1);
  assert.equal((server.match(/\.from\('vendor_schedule_pools'\)/g) ?? []).length, 1);
  // The closed days are read once, beside the schedules, as everybody on the shop's team reads them (29 Dec 2026).
  assert.match(server, /const \[pools, days\] = await Promise\.all\(\[/, 'the closed days wait for the schedules');
  assert.equal((server.match(/readShopDays\(supabase, 'closed', vendorProfileId, `block_id, pool_id, block_source, blocked_at, blocked_until, client_name, \$\{NOT_AVAILABLE_COLUMNS\}`/g) ?? []).length, 1, 'the outside bookings are not read as the team reads them');
  assert.equal((server.match(/\.from\('vendor_calendar_blocks'\)/g) ?? []).length, 0, 'the blocks grew a read of their own');
  // Five tabs (owner 1 Dec 2026): the views / earnings / portfolio reads left Today with the five stats (Shop › Business).
  assert.doesNotMatch(page, /readTodayViews|fetchVendorEarningsSummary|readTodayPortfolioCount/);
  // 📸 THE ONE BUILD A3: the next event day's facts are ONE batched round — one schedule read and one Hub-setup read for
  // every event (`.in('event_id', …)`), never a read per card.
  const next = server.slice(server.indexOf('export async function readNextEventFacts('));
  assert.equal((next.match(/\.from\('event_schedule_blocks'\)/g) ?? []).length, 1);
  assert.equal((next.match(/\.from\('vendor_dayof_configs'\)/g) ?? []).length, 1);
  assert.equal((next.match(/\.in\('event_id', ids\)/g) ?? []).length, 2, 'a next-event read is per event');
  // 👥 The hosts are the brief's own list (`event_chat_hosts`, C2) — one call per card, the only per-card read beside the cover.
  assert.equal((next.match(/\.rpc\('event_chat_hosts', \{ p_event_id: id \}\)/g) ?? []).length, 1);
  // The renewal date (A9) is NOT on the table read — a session may not SELECT it there; it is its own read off the
  // shop's self view, started beside the shop row.
  assert.doesNotMatch(server, /\.from\('vendor_profiles'\)[\s\S]{0,400}next_renewal_due_at/, 'the renewal date is on the table read — Postgres refuses the whole row for a session');
  // 📄 Since the papers-renewal build the date is read by the renewal notice itself (`PapersRenewalLine` →
  // `readRenewalView`), off the same self view — the old permit row and its read are gone, so Today did not grow one.
  const renewal = readFileSync(join(WEB, 'lib', 'papers-renewal.server.ts'), 'utf8');
  assert.match(renewal, /\.from\('vendor_profiles_self'\)\s*\.select\('verification_state, next_renewal_due_at, papers_lapsed_at, last_verified_at'\)/);
  assert.doesNotMatch(renewal, /\.from\('vendor_profiles'\)[\s\S]{0,400}next_renewal_due_at/, 'the renewal date is on the table read');
  assert.match(page, /<PapersRenewalLine supabase=\{supabase\} vendorProfileId=\{vendorProfileId\} \/>/);
  assert.doesNotMatch(page, /readTodayRenewal\(/, 'the old permit row read is back beside the renewal notice — the date read twice');
});
