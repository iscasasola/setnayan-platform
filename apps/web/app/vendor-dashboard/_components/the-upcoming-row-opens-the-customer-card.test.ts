/**
 * THE UPCOMING-SCHEDULE ROW OPENS THE CUSTOMER CARD — and the chat is still
 * one tap away beside it.
 *
 * ── THE REPORT (owner, 2026-09-20 · supplier Saysay, /vendor-dashboard) ─────
 * *"pressing the upcoming schedules doesn't open our customer card. where we
 * can see updates about our project on them."*
 *
 * Measured from the live DOM: every row was
 * `<a href="/vendor-dashboard/messages/<threadId>">`. The builder read
 * `b.threadId ? messages/<thread> : clients/<event>`, and on a booked event a
 * thread always exists — so the first arm always won and the customer card had
 * NO door on that list. The `else` arm was no better: a bare
 * `/vendor-dashboard/clients/<id>` is itself a chat landing since #5614.
 * **Both arms opened the conversation**, which is why the row could look
 * correct in source and still be wrong on screen.
 *
 * ── WHAT IS PROVED, AND HOW THE SABOTAGE WOULD LOOK ─────────────────────────
 * The decision is a pure module, so the first four tests EXECUTE it rather
 * than grepping for a string — a route assembled correctly in source and
 * chosen by the wrong branch is exactly this defect. The source counts that
 * follow face the sabotages a render can still hide: drop the `?tab=`, drop
 * the Message link, nest it inside the row's own <a>, or quietly re-point a
 * neighbouring door at the bare route again.
 *
 * ⚠ SABOTAGE-PROVEN 2026-09-20. Reverting the builder to
 * `b.threadId ? … : …` fails test 1; dropping `?tab=details` from the helper
 * fails tests 2 and 6; deleting the Message link fails test 7.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  UPCOMING_CARD_SECTION,
  customerCardHref,
  PICKED_CLIENT_PAGE_IDS,
  upcomingScheduleDoor,
} from '@/lib/upcoming-schedule-door';

const WEB = join(import.meta.dirname, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const count = (src: string, re: RegExp) => (src.match(re) ?? []).length;

const SECTIONS = 'app/vendor-dashboard/_components/overview-sections.tsx';
const BUILDER = 'lib/vendor-overview.ts';
const DOOR = 'lib/upcoming-schedule-door.ts';
const CLIENT_PAGE = 'app/vendor-dashboard/clients/[eventId]/page.tsx';
// S-PR2 (2026-10-13): the Clients page is retired — its customers are rows on Customers › People, whose page is
// read here in its place (its outside clients have no card, so it may hold no client link at all).
const CLIENTS_ROSTER = 'app/vendor-dashboard/customers/page.tsx';
const CUSTOMERS_ROSTER = 'app/vendor-dashboard/customers/_components/customers-roster.tsx';

const sections = read(SECTIONS);
const builder = read(BUILDER);
const door = read(DOOR);
const clientPage = read(CLIENT_PAGE);
const clientsRoster = read(CLIENTS_ROSTER);
const customersRoster = read(CUSTOMERS_ROSTER);

const EVENT = '2d4f1144-7816-4367-9c99-6ff0f9a6de10';
const THREAD = '9b1f0a33-0000-4000-8000-000000000001';

test('0 · the scan reads every file (an empty read is a green lie)', () => {
  for (const [rel, src] of [
    [SECTIONS, sections],
    [BUILDER, builder],
    [DOOR, door],
    [CLIENT_PAGE, clientPage],
    [CLIENTS_ROSTER, clientsRoster],
    [CUSTOMERS_ROSTER, customersRoster],
  ] as const) {
    assert.ok(src.length > 800, `${rel} read as ${src.length} chars`);
  }
});

test('1 · a booked row with a live thread opens the CARD, not the thread', () => {
  const d = upcomingScheduleDoor({
    eventId: EVENT,
    eventVendorId: 'ev-1',
    threadId: THREAD,
    briefOpensOnThread: true,
  });
  assert.equal(d.opensCard, true);
  assert.equal(d.href, `/vendor-dashboard/clients/${EVENT}?tab=details`);
  assert.ok(
    !d.href.includes('/messages/'),
    'the row opens the conversation again — this is the exact defect the owner reported',
  );
});

test('2 · the card link always names a page (the chat now lives IN the client)', () => {
  // 🗂 THE ONE BUILD (8 Nov 2026 · v111): the redirect that made a bare route a chat landing is GONE — a bare landing
  // opens Details and `?tab=chat` opens the Chat page in place. The row still names the page it means, so it can
  // never depend on what a bare landing happens to draw.
  assert.equal(
    count(clientPage, /redirect\(`\/vendor-dashboard\/messages\/\$\{threadId\}`\)/g),
    0,
    'the client page forwards a landing to the thread again — the chat is a page of the client now',
  );
  for (const page of PICKED_CLIENT_PAGE_IDS) {
    assert.equal(customerCardHref(EVENT, page), `/vendor-dashboard/clients/${EVENT}?tab=${page}`);
  }
  assert.equal(UPCOMING_CARD_SECTION, 'details');
});

test('3 · the fallback is taken ONLY when there is no card to open', () => {
  // No event_vendors row AND no thread the brief admits → no card.
  const noCard = upcomingScheduleDoor({
    eventId: EVENT,
    eventVendorId: null,
    threadId: THREAD,
    briefOpensOnThread: false,
  });
  assert.equal(noCard.opensCard, false);
  assert.equal(noCard.href, `/vendor-dashboard/messages/${THREAD}`);

  // Nothing at all — an off-platform / manual pool booking. Never a dead link.
  const bare = upcomingScheduleDoor({
    eventId: EVENT,
    eventVendorId: null,
    threadId: null,
    briefOpensOnThread: false,
  });
  assert.equal(bare.opensCard, false);
  assert.equal(bare.href, '/vendor-dashboard/calendar');
  assert.equal(bare.threadHref, null);

  // 🔑 THE SABOTAGE THIS FACES: "fall back whenever a thread exists", which is
  // the shipped bug. Either proof of a card alone is enough.
  for (const input of [
    { eventVendorId: 'ev-1', briefOpensOnThread: false },
    { eventVendorId: null, briefOpensOnThread: true },
  ]) {
    const d = upcomingScheduleDoor({ eventId: EVENT, threadId: THREAD, ...input });
    assert.equal(d.opensCard, true, `${JSON.stringify(input)} should still open the card`);
    assert.ok(d.href.includes('?tab=details'));
  }
});

test('4 · the conversation is still offered, and never offered twice', () => {
  const card = upcomingScheduleDoor({
    eventId: EVENT,
    eventVendorId: 'ev-1',
    threadId: THREAD,
    briefOpensOnThread: true,
  });
  // 🚪 The conversation beside an opening card is the client's own Chat (owner 17 Nov — every way in lands there).
  assert.equal(card.threadHref, `/vendor-dashboard/clients/${EVENT}?tab=chat`);
  assert.notEqual(card.threadHref, card.href, 'the Message link would duplicate the row');

  // In the fallback the row IS the thread, so the row must render no second
  // control — the component's condition is `threadHref !== href`.
  const fell = upcomingScheduleDoor({
    eventId: EVENT,
    eventVendorId: null,
    threadId: THREAD,
    briefOpensOnThread: false,
  });
  assert.equal(fell.threadHref, fell.href);
});

test('5 · the builder goes through the rule and keeps no route of its own', () => {
  assert.equal(
    count(builder, /upcomingScheduleDoor\(\{/g),
    1,
    'the Upcoming list no longer calls the one rule',
  );
  assert.equal(
    count(builder, /href: door\.href/g) +
      count(builder, /threadHref: door\.threadHref/g) +
      count(builder, /opensCard: door\.opensCard/g),
    3,
    'the row does not carry all three fields the rule returns',
  );
  assert.equal(
    count(builder, /href: b\.threadId/g),
    0,
    'the thread-first ternary is back in the Upcoming builder',
  );
  // `briefOpensOnThread` must be fed by a real read, not a constant.
  assert.equal(count(builder, /briefOpenEventIds = new Set\(/g), 1);
  assert.equal(count(builder, /briefOpensOnThread: briefOpenEventIds\.has\(b\.eventId\)/g), 1);
});

test('6 · no supplier-side door onto a customer card is left bare', () => {
  /*
    A bare `/vendor-dashboard/clients/${x}` in a LINK is a chat landing. These
    are the supplier's own home-page rows and rosters — the files this sweep
    walked. `revalidatePath` / `redirect` / notification `relatedUrl` are a
    different thing and are deliberately not counted: the regex requires the
    `href` token immediately before, the same shape `lint-port-no-lost-controls`
    looks for.
  */
  const bare = /href=\{?`\/vendor-dashboard\/clients\/\$\{[^}]+\}`/g;
  for (const [rel, src] of [
    [SECTIONS, sections],
    [CLIENTS_ROSTER, clientsRoster],
    [CUSTOMERS_ROSTER, customersRoster],
  ] as const) {
    assert.equal(count(src, bare), 0, `${rel} still has a bare client link, which opens the chat`);
  }
  // …and the roster's own local-`href` form, which the regex above cannot see.
  assert.equal(
    count(customersRoster, /const href = `\/vendor-dashboard\/clients\/\$\{r\.eventId\}`/g),
    0,
    'the Customers roster points every row at the chat again',
  );
  // Build 2 row #38: the roster's one door is the one open path — never a bare client link, never a hand-built one.
  assert.equal(count(customersRoster, /const href = openClientHref\(r\.eventId, rosterLandingFacts\(r, today\)\);/g), 1);
  // Each fixed door names the section its own words promise.
  /* 🔁 UPDATED ON PURPOSE 2026-11-18 (Today v2 "one task", owner "all picks"): the logged-payment row is answered ON
     the row with one main button (Confirm), so its second door "View the payment" is gone — no bare door is left
     behind it either. */
  assert.equal(count(sections, /clients\/\$\{card\.eventId\}\?tab=quote/g), 0, 'the logged-payment row grew a second door again');
  assert.equal(count(sections, /clients\/\$\{card\.eventId\}\?tab=schedule/g), 2, 'the meeting / handover doors lost their calendar');
  // The retired Clients page had two "Customer card" links of its own; on People every row's door is the roster's
  // `hrefFor` (held just above), and the page itself writes none.
  assert.equal(count(clientsRoster, /clients\/\$\{(?:eventId|t\.event_id)\}/g), 0, 'People grew a second door onto the card beside the roster rows');
});

/*
  ⚠ RE-ANCHORED 2026-10-08 (supplier redesign S-PR1). The "Upcoming schedules"
  list this test read is gone from Today — Coming up (three rows) already said
  it, and the plan removes the duplicate. Its two properties are held where
  they live now:
    · a Coming-up row is ONE link, to the row's own door (`row.href` — the
      customer card), with no second anchor nested inside it;
    · the conversation is still offered, and still conditionally: on an event
      day the Next card's grey "Chat" opens the thread — only when the thread is
      not the same place the row already goes (`nextSecond`).
*/
test('7 · a Coming-up row is one link to its own door; the conversation is the event-day card\'s grey Chat, and is conditional', async () => {
  const firstScreen = read('app/vendor-dashboard/_components/supplier-today-first-screen.tsx');
  // Coming up, and (2026-10-28) the pinned counts' two lists — the week's bookings and who owes what — each row the
  // shared one-link `TodayRow` opening its own door.
  // v13 (owner 2026-10-29, "where is the expand look of these rows?"): the week and money rows OPEN (`OpenedRow`), and
  // their one door — inside — is still the row's own (`row.href`).
  // Five tabs (owner 1 Dec 2026): Coming up (and its week / money lists) left Today for Clients — the first screen draws
  // no Coming-up row at all; each row's one-link door is still built by the shared pure module held by tests 1–6.
  assert.equal(count(firstScreen, /<TodayRow key=\{row\.id\} href=\{row\.href\}/g), 0, 'a Coming-up row is drawn on Today again');
  assert.ok(!firstScreen.includes('data-today-coming-up'), 'Coming up is drawn on Today again');
  // ⤴ THE ONE BUILD A5: the week and money lists left Today with the counts row (the stats JUMP to Clients instead).
  assert.equal(count(firstScreen, /<OpenedRow\b/g), 0, 'a week / money list that opened in place is back on Today');
  const rowFn = firstScreen.slice(firstScreen.indexOf('export function TodayRow('), firstScreen.indexOf('export function TodayNoteRow('));
  assert.equal(count(rowFn, /<Link\b/g), 1, 'a row holds more than one link — nested anchors do not work');
  assert.equal(count(sections, /row\.threadHref/g), 0, 'the old Upcoming list is back in the desk file');

  const { nextSecond, pickSupplierNext } = await import('@/lib/supplier-today');
  const base = { answer: null, answerSince: null, deskIncomplete: false, setupStep: null, findability: null, fee: null, owedPhp: null, now: Date.UTC(2026, 9, 1) };
  const row = (threadHref: string | null) =>
    ({ id: 'up', eventId: EVENT, eventName: 'E', date: '2026-10-01', place: null, category: null, inDays: 0, href: `/vendor-dashboard/clients/${EVENT}?tab=details`, threadHref, opensCard: true }) as never;
  const withThread = [row(`/vendor-dashboard/messages/${THREAD}`)];
  assert.deepEqual(nextSecond(pickSupplierNext({ ...base, upcoming: withThread }), null, withThread), {
    label: 'Chat',
    to: 'given',
    href: `/vendor-dashboard/messages/${THREAD}`,
  });
  const noThread = [row(null)];
  assert.equal(nextSecond(pickSupplierNext({ ...base, upcoming: noThread }), null, noThread), null, 'a Chat button with no conversation behind it');
  const fallback = [{ ...(row(`/vendor-dashboard/messages/${THREAD}`) as object), href: `/vendor-dashboard/messages/${THREAD}` } as never];
  assert.equal(nextSecond(pickSupplierNext({ ...base, upcoming: fallback }), null, fallback), null, 'in the fallback the grey button would duplicate where the row already goes');
});

test('8 · the open-task list has no no-op row', () => {
  assert.equal(
    count(builder, /href: '\/vendor-dashboard',/g),
    0,
    'an open task links to the page it is already on — the tap does nothing',
  );
  assert.equal(count(builder, /href: '\/vendor-dashboard#whats-new'/g), 1);
  // The anchor it names must exist on that page.
  assert.equal(count(sections, /id="whats-new"/g), 1);
  assert.equal(
    count(builder, /href: customerCardHref\(lr\.eventId, 'quote'\)/g),
    1,
    'the "Confirm the deposit" task no longer names the money section',
  );
});
