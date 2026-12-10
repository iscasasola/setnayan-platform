/**
 * 🎟 EVERY SCANNER GIVES THE GUEST A STUB — owner 2026-12-07 ("whichever scanner they choose, [each guest] gets
 * virtual claim stubs"; "OK all" on `qr_ticket_and_event_day_2026-12-07_fable.html`, frame B).
 *
 *   1 · one stub per service, every state in the drawing: To claim · Claimed · Being made · Ready · Received ·
 *       Unlimited (not yet, counted) · timed (Later · Open · Ends soon · Closed).
 *       "1 claim gives 2" food is Once (owner, 7 Dec): the same words as a souvenir.
 *   2 · "Ends soon" is the last 15 minutes, said on the stub only; Closed still shows the number (owner Q4, Q5).
 *   3 · Ready lifts to the top, then what ends soon, then what is open, then what is done.
 *   4 · the stubs are built from the event's list + the guest's own numbers: grouped per service, newest first, a
 *       received print timed when it was handed over, and a number whose service is no longer listed still shown.
 *   5 · a read that failed says so ("Couldn't read your stubs" + Try again) — never an empty list.
 *   6 · the timed end comes ONLY through the guests' schedule fence; a task's words are never read.
 *
 * 🎫 THE STUB AS A TICKET (owner 2026-12-08, `claim_stub_tickets_2026-12-08_fable.html`; owner "Yes, all six"):
 *   7 · torn and count, for every mode: claim-once and ordered stubs tear at their first scan; a pass (Unlimited ·
 *       Group session · Roaming) is NEVER torn, it is stamped and counted.
 *   8 · the logo: the shop's own logo and its crop ride on the stub; none (or a number with no service) → null, and
 *       the ticket draws the service's icon in the same slot (owner answer 5); a logo that will not load does too.
 *   9 · the ticket book: used stubs fold into one pile ONLY past six stubs (owner answer 3), and only two or more.
 *  10 · the tear plays only for news: a stub already used when the page opens does not move; one that tore since the
 *       page last showed it, or a pass whose count rose, does; a stub turning Ready lifts.
 *  11 · the strip on the guest's own ticket: "N stubs", "1 ready now" / "All used", five logos then "+N", Ready first;
 *       no stubs → no strip.
 *  12 · the event day's ask: ONE timer in the list, the ask only on the event day and only while visible, the route
 *       takes no guest id from the browser and is never cached.
 *  (The ticket as drawn — logo or icon, torn, the stamp, the strip on the guest's ticket — is rendered and held by
 *  `app/[slug]/_components/the-stub-is-a-ticket.test.ts`.)
 *
 * Sabotage (recorded in the PR): make Closed say Open → 1 red; make "Ends soon" 30 min → 2 red; drop the RANK sort
 * → 3 red; return [] instead of null on a failed read → 5 red; tear a pass → 7 red; drop the logo in buildClaimStubs
 * → 8 red; pile at six → 9 red; treat an unseen stub as news → 10 red; Ready not first on the strip → 11 red; ask on
 * every day → 12 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildClaimStubs,
  claimStubView,
  sortedStubViews,
  stubBook,
  stubNews,
  stubSeen,
  stubStrip,
  STUB_ENDS_SOON_MS,
  STUB_PILE_AFTER,
  type ClaimStub,
} from './claim-stubs';

import { stripComments } from './strip-comments';
import type { GuestScanNumber } from './supplier-scan.server';

const NOW = Date.parse('2026-12-18T12:30:00Z');
const MIN = 60_000;
const base = { key: 'k', service: 'Photo booth', tile: 'photo_booth', shop: 'Sample Booth', logo: null, logoFrame: null, claims: [], window: null } as const;
const stub = (s: Partial<ClaimStub>): ClaimStub => ({ ...base, mode: 'once', ...s }) as ClaimStub;
const said = (s: Partial<ClaimStub>, now = NOW) => {
  const v = claimStubView(stub(s), now);
  return `${v.badge} | ${v.number ?? '-'} | ${v.line}`;
};
const timed = (startMin: number, endMin: number) => ({
  mode: 'unlimited' as const,
  window: { startMs: NOW + startMin * MIN, endMs: NOW + endMin * MIN, start: '9:00 pm', end: '11:00 pm' },
});
const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

test('1 · every state of the stub, in the drawing’s words', () => {
  assert.equal(said({ mode: 'once' }), 'To claim | - | Show your QR at the booth.');
  assert.equal(said({ mode: 'once', claims: [{ number: 89, state: 'received', at: '6:05 pm' }] }), 'Claimed | #0089 | Claimed 6:05 pm');
  assert.equal(said({ mode: 'ordered_received' }), 'To claim | - | Show your QR at the booth.');
  assert.equal(said({ mode: 'ordered_received', claims: [{ number: 42, state: 'ordered', at: '7:41 pm' }] }), 'Being made | #0042 | Being prepared');
  assert.equal(said({ mode: 'ordered_received', claims: [{ number: 42, state: 'ready', at: '7:41 pm' }] }), 'Ready | #0042 | Ready — claim it now');
  assert.equal(said({ mode: 'ordered_received', claims: [{ number: 42, state: 'received', at: '8:20 pm' }] }), 'Received | #0042 | Received 8:20 pm');
  assert.equal(said({ mode: 'unlimited' }), 'Unlimited | - | Claim as often as you like.');
  assert.equal(claimStubView(stub({ mode: 'unlimited' }), NOW).tone, 'todo', 'not used yet: the hollow dot, as To claim');
  assert.equal(claimStubView(stub({ mode: 'unlimited', claims: [{ number: 1, state: 'received', at: '7:00 pm' }] }), NOW).tone, 'live');
  assert.equal(said({ mode: 'unlimited', claims: [{ number: 97, state: 'received', at: '7:20 pm' }] }), 'Unlimited | #0097 | Claimed once · 7:20 pm');
  assert.equal(
    said({
      mode: 'group_session',
      claims: [
        { number: 131, state: 'received', at: '8:12 pm' },
        { number: 97, state: 'received', at: '7:20 pm' },
        { number: 54, state: 'received', at: '6:48 pm' },
      ],
    }),
    'Unlimited | #0131 | Claimed 3 times · last 8:12 pm',
    'a donut wall counts, so the guest (and the supplier) know it was claimed',
  );
  assert.equal(said(timed(30, 150)), 'Later | - | Open 9:00 pm to 11:00 pm');
  assert.equal(said(timed(-60, 90)), 'Open | - | Open until 11:00 pm');
  assert.equal(said({ ...timed(-60, -1), claims: [{ number: 40, state: 'received', at: '7:10 pm' }] }), 'Closed | #0040 | Closed · ended 11:00 pm');
});

test('2 · "Ends soon" is the last fifteen minutes; a moment past the end is Closed', () => {
  assert.equal(STUB_ENDS_SOON_MS, 15 * MIN);
  assert.equal(said(timed(-60, 16)), 'Open | - | Open until 11:00 pm', 'sixteen minutes left is still Open');
  assert.equal(said(timed(-60, 15)), 'Ends soon | - | Ends in 15 min');
  assert.equal(said({ ...timed(-60, 0) }, NOW - 30_000), 'Ends soon | - | Ends in 1 min', 'never "Ends in 0 min"');
  assert.equal(said(timed(-60, 0)), 'Closed | - | Closed · ended 11:00 pm', 'the end itself is Closed');
  assert.equal(claimStubView(stub(timed(-60, 10)), NOW).tone, 'soon');
  assert.equal(claimStubView(stub(timed(-60, 10)), NOW + 10 * MIN).tone, 'done', 'the same stub turns on its own: the phone asks again');
});

test('3 · Ready first, then what ends soon, then open, then done — each group in its order', () => {
  const rows = sortedStubViews(
    [
      stub({ key: 'claimed', claims: [{ number: 1, state: 'received', at: '6:00 pm' }] }),
      stub({ key: 'todo' }),
      stub({ key: 'soon', ...timed(-60, 5) }),
      stub({ key: 'ready', mode: 'ordered_received', claims: [{ number: 2, state: 'ready', at: '7:00 pm' }] }),
      stub({ key: 'open', ...timed(-60, 90) }),
    ],
    NOW,
  ).map((r) => r.stub.key);
  assert.deepEqual(rows, ['ready', 'soon', 'todo', 'open', 'claimed']);
});

test('4 · the stubs: one per listed service, newest number first, and a held number never disappears', () => {
  const n = (number: number, coverageId: string | null, at: string, state: GuestScanNumber['state'] = 'received', receivedAt: string | null = null): GuestScanNumber => ({
    number,
    service: 'Old desk',
    shop: 'Old shop',
    at,
    state,
    coverageId,
    mode: 'once',
    receivedAt,
  });
  const stubs = buildClaimStubs({
    services: [
      { key: '1', service: 'Donut wall', tile: 'dessert', shop: 'Sample Donuts', logo: null, logoFrame: null, mode: 'unlimited', window: null },
      { key: '2', service: 'Photo prints', tile: 'prints', shop: 'Sample Prints', logo: null, logoFrame: null, mode: 'ordered_received', window: null },
      { key: '3', service: 'Souvenir', tile: null, shop: 'Sample Gifts', logo: null, logoFrame: null, mode: 'once', window: null },
      { key: '4', service: 'Odd', tile: null, shop: null, logo: null, logoFrame: null, mode: 'not_a_mode', window: null },
    ],
    numbers: [
      n(5, '1', '2026-12-18T10:00:00Z'),
      n(9, '1', '2026-12-18T11:00:00Z'),
      n(7, '2', '2026-12-18T10:30:00Z', 'received', '2026-12-18T12:20:00Z'),
      n(3, null, '2026-12-18T09:00:00Z'),
    ],
    clock: (iso) => iso.slice(11, 16),
  });
  assert.deepEqual(
    stubs.map((s) => [s.key, s.claims.map((c) => `${c.number}@${c.at}`)]),
    [
      ['1', ['9@11:00', '5@10:00']],
      ['2', ['7@12:20']],
      ['3', []],
      ['4', []],
      ['n3', ['3@09:00']],
    ],
    'grouped per service, newest first; a print is timed when handed over; an old desk number keeps its own stub',
  );
  assert.equal(stubs[3]!.mode, null, 'an unknown mode is not trusted');
  assert.equal(stubs[4]!.service, 'Old desk');
});

test('5 · a failed read says so, with Try again — never an empty list', () => {
  const file = src('lib/guest-claim-stubs.server.ts');
  const reader = file.slice(file.indexOf('async function readGuestClaimStubsOnce'), file.indexOf('async function logoOf'));
  assert.ok(reader.length > 200, 'precondition: the reader’s body was found');
  assert.equal((reader.match(/return null;/g) ?? []).length, 2, 'both failure paths return null (an error, a throw)');
  assert.doesNotMatch(reader, /return \[\];/, 'a failed read never becomes "nothing to claim"');
  const card = src('app/[slug]/_components/your-number-card.tsx');
  assert.match(card, /stubs === null \?/);
  assert.match(card, /className="st-ghost"/, 'the failed read is the dashed ghost ticket (drawing frame B)');
  assert.match(card, /Couldn&rsquo;t read your stubs/);
  assert.match(card, /<SeatReloadButton label="Try again" \/>/);
});

test('6 · the end time comes only through the guests’ schedule fence; a task’s words are never read', () => {
  const reader = src('lib/guest-claim-stubs.server.ts');
  assert.match(reader, /fetchPublicScheduleBlocks\(admin, eventId, staged\)/);
  assert.doesNotMatch(reader, /from\('event_schedule_blocks'\)/, 'never the blocks table directly');
  assert.match(reader, /from\('event_schedule_tasks'\)\.select\('block_id, vendor_id'\)/, 'only which booking a moment is for');
  assert.match(reader, /admin\.rpc\('event_claim_stub_services'/);
});

const claim = (number: number, state: 'ordered' | 'ready' | 'received' = 'received') => ({ number, state, at: '8:00 pm' });

test('7 · torn and count: claim-once and ordered stubs tear at their first scan; a pass never tears, it is counted', () => {
  const tc = (s: Partial<ClaimStub>) => {
    const v = claimStubView(stub(s), NOW);
    return `${v.torn ? 'torn' : 'whole'} ×${v.count}`;
  };
  assert.equal(tc({ mode: 'once' }), 'whole ×0', 'To claim is whole');
  assert.equal(tc({ mode: 'once', claims: [claim(89)] }), 'torn ×0', 'Claimed is torn');
  assert.equal(tc({ mode: 'ordered_received' }), 'whole ×0');
  assert.equal(tc({ mode: 'ordered_received', claims: [claim(42, 'ordered')] }), 'torn ×0', 'torn at the order (Being made)');
  assert.equal(tc({ mode: 'ordered_received', claims: [claim(42, 'ready')] }), 'torn ×0', 'the torn end carries Ready');
  assert.equal(tc({ mode: 'ordered_received', claims: [claim(42)] }), 'torn ×0', '…and Received');
  for (const mode of ['unlimited', 'group_session', 'roaming'] as const) {
    assert.equal(tc({ mode }), 'whole ×0', `${mode}: not used yet`);
    assert.equal(tc({ mode, claims: [claim(3), claim(2), claim(1)] }), 'whole ×3', `${mode}: a pass is stamped and counted, never torn`);
  }
  assert.equal(tc({ mode: null, claims: [claim(7)] }), 'torn ×0', 'an old desk number with no service is a used stub');
});

test('8 · the shop’s logo rides on the stub; none → the service’s own icon in the same slot', () => {
  const frame = { x: 40, y: 60, zoom: 120 };
  const stubs = buildClaimStubs({
    services: [
      { key: '1', service: 'Souvenir', tile: 'souvenir_giveaways', shop: 'Sample Gifts', logo: 'https://media.example/logo.png', logoFrame: frame, mode: 'once', window: null },
      { key: '2', service: 'Coffee cart', tile: 'coffee_espresso', shop: 'Sample Kape', logo: null, logoFrame: null, mode: 'unlimited', window: null },
    ],
    numbers: [{ number: 3, service: 'Old desk', shop: 'Old shop', at: '2026-12-18T09:00:00Z', state: 'received', coverageId: null, mode: 'once', receivedAt: null }],
    clock: (iso) => iso.slice(11, 16),
  });
  assert.deepEqual(
    stubs.map((s) => [s.key, s.logo, s.logoFrame]),
    [
      ['1', 'https://media.example/logo.png', frame],
      ['2', null, null],
      ['n3', null, null],
    ],
  );
  // The drawing of the logo (img with its crop, or the icon) is held by app/[slug]/_components/the-stub-is-a-ticket.test.ts.
  const reader = src('lib/guest-claim-stubs.server.ts');
  assert.match(reader, /displayUrlForStoredAsset\(ref\)/, 'the stored logo becomes a display URL');
  assert.match(reader, /catch \{\s*return null;\s*\}/, 'a logo that cannot be read is null — it never fails the stubs');
});

test('9 · the ticket book: used stubs fold into one pile only past six stubs', () => {
  const used = (k: string) => stub({ key: k, mode: 'once', claims: [claim(1)] });
  const open = (k: string) => stub({ key: k, mode: 'once' });
  const book = (list: ClaimStub[]) => {
    const b = stubBook(sortedStubViews(list, NOW));
    return `${b.inUse.map((r) => r.stub.key).join(',')} | ${b.pile.map((r) => r.stub.key).join(',')}`;
  };
  assert.equal(STUB_PILE_AFTER, 6);
  assert.equal(book([used('u1'), used('u2'), open('a'), open('b'), open('c'), open('d')]), 'a,b,c,d,u1,u2 | ', 'six stubs: every stub stays in view');
  assert.equal(book([used('u1'), used('u2'), used('u3'), open('a'), open('b'), open('c'), open('d')]), 'a,b,c,d | u1,u2,u3', 'seven: the used fold away');
  assert.equal(book([used('u1'), open('a'), open('b'), open('c'), open('d'), open('e'), open('f')]), 'a,b,c,d,e,f,u1 | ', 'a pile of one is not a pile');
});

test('10 · the tear plays only for news — never for a stub already used when the page opened', () => {
  const before = [stub({ key: 'souv', mode: 'once' }), stub({ key: 'donut', mode: 'unlimited', claims: [claim(1)] }), stub({ key: 'print', mode: 'ordered_received', claims: [claim(2, 'ordered')] })];
  const after = [
    stub({ key: 'souv', mode: 'once', claims: [claim(9)] }),
    stub({ key: 'donut', mode: 'unlimited', claims: [claim(5), claim(1)] }),
    stub({ key: 'print', mode: 'ordered_received', claims: [claim(2, 'ready')] }),
    stub({ key: 'new', mode: 'once', claims: [claim(4)] }),
  ];
  const seen = stubSeen(sortedStubViews(before, NOW));
  assert.deepEqual(stubNews(seen, sortedStubViews(after, NOW)), { tear: ['donut', 'souv'], lift: ['print'] }, 'the pass stamped again and the souvenir torn; the print turned Ready lifts (it was already torn at the order); a stub never shown is not news');
  assert.deepEqual(stubNews(new Map(), sortedStubViews(after, NOW)), { tear: [], lift: [] }, 'first paint: everything already used is drawn torn, nothing moves');
  assert.deepEqual(stubNews(stubSeen(sortedStubViews(after, NOW)), sortedStubViews(after, NOW)), { tear: [], lift: [] }, 'the same copy again: nothing replays');
});

test('11 · the strip on the guest’s own ticket', () => {
  const rows = (list: ClaimStub[]) => sortedStubViews(list, NOW);
  assert.equal(stubStrip(rows([])), null, 'no stubs: no strip — the ticket as it is today');
  const many = [
    ...Array.from({ length: 9 }, (_, i) => stub({ key: `s${i}`, mode: 'once' })),
    stub({ key: 'used', mode: 'once', claims: [claim(1)] }),
    stub({ key: 'ready', mode: 'ordered_received', claims: [claim(43, 'ready')] }),
  ];
  const s = stubStrip(rows(many))!;
  assert.equal(s.words, '11 stubs');
  assert.equal(s.note, '1 ready now');
  assert.equal(s.ready, true);
  assert.equal(s.logos.length, 5);
  assert.equal(s.logos[0]!.stub.key, 'ready', 'the Ready one first (ringed)');
  assert.equal(s.more, 6);
  const allUsed = stubStrip(rows([stub({ key: 'a', claims: [claim(1)] }), stub({ key: 'b', claims: [claim(2)] })]))!;
  assert.equal(`${allUsed.words} · ${allUsed.note}`, '2 stubs · All used');
  assert.equal(stubStrip(rows([stub({ key: 'a' })]))!.note, null, 'nothing ready, not all used: only the count');
  assert.equal(stubStrip(rows([stub({ key: 'a' })]))!.words, '1 stub');
});

test('12 · the event day’s ask: one timer, the event day only, visible only; the route speaks only for the caller', () => {
  const list = src('app/[slug]/_components/claim-stub-list.tsx');
  assert.equal((list.match(/setInterval\(/g) ?? []).length, 1, 'one timer in the list');
  assert.match(list, /if \(!askUrl && !timed\) return;/, 'no timer when nothing is timed and it is not the event day');
  assert.match(list, /document\.visibilityState !== 'visible'/, 'asks only while the page is visible');
  assert.match(list, /addEventListener\('visibilitychange'/, '…and at once on coming back to it');
  const card = src('app/[slug]/_components/your-number-card.tsx');
  assert.match(card, /askUrl=\{dayOf \? passRouteForEvent\(GUEST_STUBS_ROUTE, eventId\) : null\}/, 'the ask is given on the event day only');
  // Live carries the stubs' strip under the day ticket's tear line (the day template, #8907) and does not draw the
  // list a second time; the strip presses through to Your stubs on Me, where the event day's ask runs.
  const body = src('app/[slug]/_components/site-body.tsx');
  assert.doesNotMatch(body, /<YourNumberCard\b/, 'Live: the list is not drawn a second time under the ticket');
  assert.match(body, /const stubsHref = stubsMe \? `\$\{stubsMe\}#\$\{STUB_YOUR_STUBS_ID\}` : null;/, 'Live: the strip lands on Your stubs on Me');
  assert.match(body, /stubs=\{ticketStubs\}/, 'Live: the strip hangs under the ticket');
  const page = src('app/[slug]/page.tsx');
  assert.match(page, /const meDayOf = pageStageFor\(\{ phasesEnabled, lifecyclePhase, dayOfPhase \}\) === 'event';/, 'Me: the event stage');
  const route = src('app/api/guest/stubs/route.ts');
  assert.match(route, /readGuestSessionForPassRoute\(eventParam\)/, 'the guest is the session’s, never an id from the browser');
  assert.doesNotMatch(route, /searchParams\.get\('guest/, 'no guest id is read from the URL');
  assert.match(route, /session\.event_id !== eventParam/, 'only the event the session is for');
  assert.match(route, /'Cache-Control': 'private, no-store'/);
  assert.match(route, /readGuestClaimStubs\(/, 'the same ONE reader the page uses');
});
