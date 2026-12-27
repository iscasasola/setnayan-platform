/**
 * 🙈 A HELPER WITHOUT THE GUEST LIST GETS AN HONEST PRINT PACK AND CATERER SHEET (seat-plan audit 2026-12-07, unit U6).
 *
 * The seating pack, the entrance chart and the caterer's sheet are reached by every accepted helper; the guest read a
 * helper makes depends on whether the host shared the guest list, and an RLS refusal is ZERO ROWS WITH NO ERROR. So a
 * helper given the seat plan alone downloaded a complete-looking, empty document: signs saying "0 seated", a directory of
 * "— no one seated —", a chart saying "No one is seated yet", a caterer's sheet of "0 confirmed · No attending guests yet".
 * The routes' own comments said so and left it ("Left as it is deliberately").
 *
 * Now (lib/guest-names-not-given.ts): the route asks the Seat plan page's own question (`isDelegateWithoutArea(viewer,
 * 'guest_list')`), and for that helper every sheet still prints — the signs and their codes, the directory, the chart, the
 * caterer's sheet — without names and with "Guest names not shown — you were not given the guest list." A file that is
 * nothing but names (one guest's card, a pick of cards, the caterer's spreadsheet) is not made, and its 403 says the same.
 *
 *   1 · the layouts, pure: the pack and the chart say why, print no count of nobody and no names, whatever they are handed;
 *       without the flag they print exactly what they always did;
 *   2 · who is "not given": only a helper the host did not share the guest list with — never the couple or a stranger;
 *   3 · the routes, CALLED over a stand-in database, as a helper granted `{ seat_plan: 'view' }` and nothing else, and as
 *       the couple: what each file carries, and that the helper's files never carry a name even if a read let one through.
 *
 * SABOTAGE (seen RED, then restored): `const withheld = false` in print/route.ts's pack (3 fails three ways: "the pack
 * PDF does not say why it has no names", the 403s, "a name printed on the helper's pack"); `const guests = guestsRead.rows`
 * in caterer/route.ts (3 fails: "a guest or their diet printed on the helper's caterer sheet"); the chart PDF's old
 * Subject, "A2 · 0 seated" (3 fails: "the table chart PDF's Subject records a count of nobody").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS_WITHOUT_CODES, GUEST_NAMES_NOT_GIVEN, NAMES_NOT_SHOWN_CELL, NOT_GIVEN_HERE, guestNamesWithheld } from '@/lib/guest-names-not-given';
import { layoutSeatingPack, type SeatingPackUnit } from '@/lib/print-seating-pack';
import { layoutEntranceChart } from '@/lib/print-entrance-chart';
import type { PrintDoc } from '@/lib/print-layout';

/** Every word a set of pages draws (each text op keeps its string beside its outline). */
function words(docs: readonly PrintDoc[]): string[] {
  return [...JSON.stringify(docs).matchAll(/"text":\{"s":"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`) as string);
}
const says = (docs: readonly PrintDoc[], s: string) => words(docs).some((w) => w.includes(s));

/* ── 1 · the layouts ── */
const UNITS: SeatingPackUnit[] = [
  { label: 'Sampaguita', joined: 1, qrRef: 't-a', guests: [] },
  { label: 'Ilang-Ilang', joined: 1, qrRef: 't-b', guests: [] },
];
const NAMED: SeatingPackUnit[] = [
  { ...UNITS[0]!, guests: [{ name: 'Ana Abad', qrRef: 'g-1' }] },
  { ...UNITS[1]!, guests: [{ name: 'Cora Cruz', qrRef: 'g-2' }] },
];

test('1 · the pack for a printer not given the names: the directory says why, the signs print, no count of nobody, no cards', () => {
  for (const fold of ['flat', 'tent'] as const) {
    const docs = layoutSeatingPack({ coupleName: 'Ana & Ben', dateLabel: '12 December 2026', units: UNITS, signLine: 'Scan to visit our wedding', fold, namesWithheld: true });
    assert.ok(says(docs, `2 tables · ${GUEST_NAMES_NOT_GIVEN}`), `${fold}: the directory does not say why it has no names`);
    assert.ok(says(docs, NAMES_NOT_SHOWN_CELL), `${fold}: a table's names cell does not say they are not shown`);
    assert.ok(!says(docs, 'seated'), `${fold}: the pack still prints a count of nobody ("0 seated" / "— no one seated —")`);
    assert.ok(!says(docs, 'place card') && !says(docs, 'place tent'), `${fold}: the footnote promises place cards the file does not hold`);
    assert.equal(docs.length, 1 + UNITS.length, `${fold}: the signs did not print, one a table (the seat plan WAS given)`);
    assert.ok(says(docs, 'Sampaguita') && says(docs, 'Ilang-Ilang'), `${fold}: a table sign lost its label`);
    assert.ok(says(docs, '12 December 2026'), `${fold}: the sign lost its date with its count`);
  }
  /* Whatever the units carry, no name prints and no card is cut. */
  const leaked = layoutSeatingPack({ coupleName: 'Ana & Ben', dateLabel: null, units: NAMED, signLine: 'x', namesWithheld: true });
  assert.ok(!says(leaked, 'Ana Abad') && !says(leaked, 'Cora Cruz'), 'a name printed for a printer not given the guest list');
  assert.equal(leaked.length, 1 + NAMED.length, 'a place card page printed for a printer not given the guest list');

  /* Without the flag: exactly as shipped. */
  const plain = layoutSeatingPack({ coupleName: 'Ana & Ben', dateLabel: null, units: UNITS, signLine: 'x' });
  assert.ok(says(plain, '2 tables · 0 seated guests') && says(plain, '— no one seated —') && says(plain, '0 seated'), 'the couple’s empty pack changed its words');
  assert.ok(!says(plain, GUEST_NAMES_NOT_GIVEN), 'the couple’s pack says they were not given their own guest list');
});

test('1 · place cards for somebody not handed the guests’ codes: every sheet of cards says so, and no code is drawn', () => {
  const bare = NAMED.map((u) => ({ ...u, guests: u.guests.map((g) => ({ ...g, qrRef: null })) }));
  for (const fold of ['flat', 'tent'] as const)
    for (const cardsOnly of [false, true]) {
      const docs = layoutSeatingPack({ coupleName: 'Ana & Ben', dateLabel: null, units: bare, signLine: 'x', fold, cardsOnly });
      assert.ok(says(docs, 'Ana Abad') && says(docs, 'Cora Cruz'), `${fold}: a card lost its name`);
      assert.ok(says([docs.at(-1)!], CARDS_WITHOUT_CODES), `${fold}: the sheet of cards does not say it has no codes`);
      if (!cardsOnly) assert.ok(says([docs[0]!], CARDS_WITHOUT_CODES), `${fold}: the first page does not say it`);
      const refs = docs.flatMap((d) => d.ops.flatMap((o) => (o.t === 'image' ? [o.ref] : [])));
      assert.ok(refs.every((r) => r.startsWith('t-')), `${fold}: a guest's code is still drawn`);
    }
  assert.ok(!says(layoutSeatingPack({ coupleName: 'Ana & Ben', dateLabel: null, units: NAMED, signLine: 'x' }), CARDS_WITHOUT_CODES), 'a pack with its codes says it has none');
});

test('1 · the entrance chart for a printer not given the names says why — never "No one is seated yet"', () => {
  const base = { coupleName: 'Ana & Ben', dateLabel: null, size: 'a2' as const };
  for (const layout of ['table', 'az'] as const) {
    const r = layoutEntranceChart({ ...base, layout, units: [], entries: [], namesWithheld: true });
    assert.ok(r.ok && says([r.doc], GUEST_NAMES_NOT_GIVEN), `${layout}: the chart does not say why it has no names`);
    assert.ok(!says([r.doc], 'No one is seated yet'), `${layout}: the chart tells a helper nobody is seated`);
  }
  const leaked = layoutEntranceChart({ ...base, layout: 'table', units: [{ label: 'Sampaguita', names: [{ guestId: 'g', name: 'Ana Abad' }] }], entries: [], namesWithheld: true });
  assert.ok(!says([leaked.doc], 'Ana Abad') && leaked.seated === 0, 'a name printed on the chart for a printer not given the guest list');
  const couples = layoutEntranceChart({ ...base, layout: 'table', units: [], entries: [] });
  assert.ok(says([couples.doc], 'No one is seated yet.') && !says([couples.doc], GUEST_NAMES_NOT_GIVEN), 'the couple’s empty chart changed its words');
});

/* ── 2 · who is "not given" ── */
const SEAT_ONLY = { edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false, areas: { seat_plan: 'view' as const } };
const WITH_LIST = { ...SEAT_ONLY, areas: { seat_plan: 'view' as const, guest_list: 'view' as const } };

test('2 · only a helper the host did not share the guest list with is "not given"', () => {
  assert.equal(guestNamesWithheld({ isCouple: true, delegatePermissions: null }), false, 'the couple');
  assert.equal(guestNamesWithheld({ isCouple: false, delegatePermissions: null }), false, 'a stranger (no relationship to name)');
  assert.equal(guestNamesWithheld({ isCouple: false, delegatePermissions: SEAT_ONLY }), true, 'a helper given the seat plan alone');
  assert.equal(guestNamesWithheld({ isCouple: false, delegatePermissions: WITH_LIST }), false, 'a helper given the guest list to view');
});

/* ── 3 · the routes, called ── */
const EVENT = '11111111-2222-4333-8444-555555555555';
const ANA = '00000000-0000-4000-8000-000000000101';
const CORA = '00000000-0000-4000-8000-000000000103';
const guest = (guest_id: string, first_name: string, last_name: string) => ({
  guest_id,
  public_id: `S89G-${guest_id.slice(-4)}`,
  first_name,
  last_name,
  middle_name: null,
  display_name: null,
  name_prefix: null,
  name_suffix: null,
  role: 'guest',
  extra_roles: [],
  march: [],
  qr_token: `tok-${guest_id.slice(-3)}`,
  event_id: EVENT,
  rsvp_status: 'attending',
  meal_preference: 'chicken',
  dietary_restrictions: 'No nuts',
  plus_one_of_guest_id: null,
  plus_one_name_confirmed_at: null,
  entry_source: 'host_seeded',
  passed_away: false,
  deleted_at: null,
  side: 'bride',
  group_category: 'family',
});
const ROWS = [guest(ANA, 'Ana', 'Abad'), guest(CORA, 'Cora', 'Cruz')];
const TABLE = (table_id: string, label: string, sort_order: number) => ({ table_id, public_id: `S89T-${table_id}`, event_id: EVENT, table_label: label, table_type: 'round', capacity: 8, sort_order, removed_seats: [], qr_token: `t-${table_id}`, link_group_id: null, link_group_label: null });
const TABLES = [TABLE('tA', 'Sampaguita', 1), TABLE('tB', 'Ilang-Ilang', 2)];
const SEATS = [
  { assignment_id: 'a1', table_id: 'tA', guest_id: ANA, seat_number: 1, locked: false },
  { assignment_id: 'a2', table_id: 'tB', guest_id: CORA, seat_number: 1, locked: false },
];

/** Who is asking, and what their guest read gives back (RLS gives a helper without the guest list zero rows). */
const state = {
  member: 'coordinator' as string,
  perms: SEAT_ONLY as unknown,
  guestRows: [] as unknown[],
  docs: [] as PrintDoc[],
  subject: null as string | null,
};
const answers = (rows: () => unknown): unknown =>
  new Proxy(function () {}, {
    get: (_t, k) => (k === 'then' ? (ok: (v: unknown) => void) => ok({ data: rows(), error: null, count: [rows()].flat().length }) : answers(rows)),
    apply: () => answers(rows),
  });
const USER_DB = {
  auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) },
  from: (table: string) =>
    answers(() =>
      table === 'events'
        ? { display_name: 'Ana & Ben', slug: 'ana-ben', event_date: '2099-12-12', event_end_date: null, event_date_precision: 'day', event_type: 'wedding', monogram_text: null }
        : table === 'event_tables'
          ? TABLES
          : table === 'event_seat_assignments'
            ? SEATS
            : table === 'guest_group_memberships'
              ? [] // nobody is in a group: an empty list, which the server counts as 0
            : table === 'guests'
              ? state.guestRows
              : table === 'event_members'
                ? { member_type: state.member }
                : table === 'event_moderators'
                  ? state.perms
                    ? { permissions_json: state.perms }
                    : null
                  : null,
    ),
};
/** The server's own read: the guests' codes, for whoever may hand them out. */
const ADMIN = { from: (table: string) => answers(() => (table === 'guests' ? ROWS : null)) };
{
  const Mod = require('node:module');
  const load = Mod._load;
  const stubs: Record<string, unknown> = {
    'server-only': {},
    'client-only': {},
    '@/lib/supabase/server': { createClient: async () => USER_DB },
    '@/lib/supabase/admin': { createAdminClient: () => ADMIN },
    '@/lib/qr': { renderStyledUrlQrPng: async () => Buffer.from('png'), renderStyledUrlQrSvg: async () => '<svg/>' },
    '@/lib/qr-look.server': { QR_LOOK_COLUMNS: 'qr_style', resolveEventQrLook: async () => ({ shape: 'square' }) },
    '@/lib/public-event-url': { publicEventUrl: () => 'https://x.test/ana-ben', resolveEventOwnerSlug: async () => null },
    '@/app/[slug]/_lib/event-words': { eventWordsForEvent: async () => null },
    '@/lib/seating-pack-tier.server': { seatingPackTier: async () => ({ themed: false, brand: 'line' }) },
    '@/lib/print-render-pdf': {
      renderPrintPdf: async (docs: PrintDoc[], _images: unknown, opts: { subject?: string }) => {
        state.docs = docs;
        state.subject = opts.subject ?? null;
        return new Uint8Array([37, 80, 68, 70]);
      },
    },
    '@/lib/print-render-svg': {
      renderPrintSvg: (doc: PrintDoc) => {
        state.docs = [doc];
        return '<svg/>';
      },
    },
  };
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request in stubs) return stubs[request];
    return load.call(this, request, ...rest);
  };
}

async function call(route: 'print' | 'caterer', query: string): Promise<{ status: number; body: string; paper: string | null }> {
  const { GET } = route === 'print' ? await import('./print/route') : await import('./caterer/route');
  state.docs = [];
  state.subject = null;
  const res = await GET(new Request(`https://x.test/dashboard/${EVENT}/seating/${route}${query}`), { params: Promise.resolve({ eventId: EVENT }) });
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, body: type.includes('pdf') ? '' : await res.text(), paper: res.headers.get('x-print-paper') };
}
const asHelper = () => Object.assign(state, { member: 'coordinator', perms: SEAT_ONLY, guestRows: [] });
const asCouple = () => Object.assign(state, { member: 'couple', perms: null, guestRows: ROWS });

test('3 · a helper given the seat plan alone downloads a pack, a chart and a caterer sheet that each say why they have no names', async () => {
  asHelper();
  const pdf = await call('print', '?format=pdf');
  assert.equal(pdf.status, 200, pdf.body);
  assert.ok(says(state.docs, GUEST_NAMES_NOT_GIVEN), 'the pack PDF does not say why it has no names');
  assert.ok(!says(state.docs, '0 seated') && !says(state.docs, 'no one seated'), 'the pack PDF still prints a count of nobody');
  assert.ok(says(state.docs, 'Sampaguita') && says(state.docs, 'Ilang-Ilang'), 'the table signs did not print — the seat plan WAS given');

  const preview = await call('print', '?format=preview');
  assert.equal(preview.status, 200, preview.body);
  assert.ok(says(state.docs, GUEST_NAMES_NOT_GIVEN), 'the pack’s picture does not say why');

  const html = await call('print', '');
  assert.equal(html.status, 200);
  assert.ok(html.body.includes(GUEST_NAMES_NOT_GIVEN), 'the HTML pack does not say why it has no names');
  assert.ok(!/\d+ seated/.test(html.body) && !html.body.includes('no one seated'), 'the HTML pack still prints a count of nobody');
  assert.ok(html.body.includes('Sampaguita'), 'the HTML pack lost its table signs');

  for (const layout of ['table', 'az']) {
    const chart = await call('print', `?chart=${layout}&format=pdf`);
    assert.equal(chart.status, 200, chart.body);
    assert.ok(says(state.docs, GUEST_NAMES_NOT_GIVEN), `the ${layout} chart does not say why`);
    assert.ok(!says(state.docs, 'No one is seated yet'), `the ${layout} chart tells a helper nobody is seated`);
    assert.equal(state.subject, `A2 · ${GUEST_NAMES_NOT_GIVEN}`, `the ${layout} chart PDF's Subject records a count of nobody`);
  }
  const chartPicture = await call('print', '?chart=table&format=preview');
  assert.equal(chartPicture.status, 200, chartPicture.body);
  assert.doesNotMatch(decodeURIComponent(chartPicture.paper ?? ''), /"empty":"seated"/, 'the chart’s paper says "Nobody is seated yet" to a helper');

  const sheet = await call('caterer', '');
  assert.equal(sheet.status, 200);
  assert.ok(sheet.body.includes(GUEST_NAMES_NOT_GIVEN), 'the caterer sheet does not say why it is empty');
  assert.ok(!sheet.body.includes('0 confirmed') && !sheet.body.includes('No attending guests yet.'), 'the caterer sheet still reads as a wedding nobody is coming to');
  assert.ok(!sheet.body.includes('format=csv'), 'the caterer sheet offers a spreadsheet that will not be made');

  const sheetPdf = await call('caterer', '?format=pdf');
  assert.equal(sheetPdf.status, 200, sheetPdf.body);
  assert.ok(says(state.docs, GUEST_NAMES_NOT_GIVEN) && says(state.docs, NOT_GIVEN_HERE), 'the caterer PDF does not say why');
  assert.ok(!says(state.docs, '0 confirmed') && !says(state.docs, 'No attending guests yet.'), 'the caterer PDF still says nobody is coming');
  const sheetPicture = await call('caterer', '?format=preview');
  assert.doesNotMatch(decodeURIComponent(sheetPicture.paper ?? ''), /"empty":"yes"/, 'the caterer’s paper says "Nobody has said yes yet" to a helper');
});

test('3 · ✍ the blank seating sheet: a helper asking for names gets Blank lines and the reason; the couple get their names', async () => {
  asHelper();
  state.guestRows = ROWS; // even if a read let the names through
  for (const format of ['pdf', 'preview']) {
    const r = await call('print', `?sheet=blank&names=1&format=${format}`);
    assert.equal(r.status, 200, r.body);
    assert.ok(says(state.docs, GUEST_NAMES_NOT_GIVEN), `the helper’s blank sheet (${format}) does not say why it has no names`);
    assert.ok(!says(state.docs, 'Ana Abad') && !says(state.docs, 'Cora Cruz'), `a name printed on the helper’s blank sheet (${format})`);
    assert.ok(format === 'preview' || (says(state.docs, 'Sampaguita') && says(state.docs, 'Ilang-Ilang')), 'the helper’s sheet lost its tables — the seat plan WAS given');
  }
  // Blank lines (the default) say nothing about names at all — it was never asked for them.
  await call('print', '?sheet=blank&format=pdf');
  assert.ok(!says(state.docs, GUEST_NAMES_NOT_GIVEN), 'a blank sheet that asked for no names tells the helper about names');
  asCouple();
  const named = await call('print', '?sheet=blank&names=1&format=pdf');
  assert.equal(named.status, 200, named.body);
  assert.ok(says(state.docs, 'Ana Abad') && says(state.docs, 'Cora Cruz'), 'the couple’s named sheet lost a seated guest');
  assert.ok(!says(state.docs, GUEST_NAMES_NOT_GIVEN), 'the couple are told they were not given their own guest list');
  await call('print', '?sheet=blank&format=pdf');
  assert.ok(!says(state.docs, 'Ana Abad'), 'Blank lines printed a name');
});

test('3 · a file that is nothing but names is not made for that helper — and its answer says why', async () => {
  asHelper();
  for (const [route, query] of [['print', `?format=pdf&guest=${ANA}`], ['print', `?format=pdf&guests=${ANA},${CORA}`], ['caterer', '?format=csv']] as const) {
    const r = await call(route, query);
    assert.equal(r.status, 403, `${route}${query} was made for a helper not given the guest list`);
    assert.equal(r.body, GUEST_NAMES_NOT_GIVEN, `${route}${query} does not say why`);
    assert.equal(state.docs.length, 0, `${route}${query} still drew a file`);
  }
});

test('3 · even if a read let the names through, the helper’s files carry none', async () => {
  asHelper();
  state.guestRows = ROWS;
  await call('print', '?format=pdf');
  assert.ok(!says(state.docs, 'Ana Abad') && !says(state.docs, 'Cora Cruz'), 'a name printed on the helper’s pack');
  await call('print', '?chart=az&format=pdf');
  assert.ok(!says(state.docs, 'Abad') && !says(state.docs, 'Cruz'), 'a name printed on the helper’s chart');
  const sheet = await call('caterer', '');
  assert.ok(!sheet.body.includes('Abad') && !sheet.body.includes('Cruz') && !sheet.body.includes('No nuts'), 'a guest or their diet printed on the helper’s caterer sheet');
  assert.ok(!/[1-9]\d* confirmed/.test(sheet.body), 'the helper’s caterer sheet counted guests it was not given');
});

test('3 · the couple’s files are unchanged: names, counts, cards and the spreadsheet', async () => {
  asCouple();
  const pdf = await call('print', '?format=pdf');
  assert.equal(pdf.status, 200, pdf.body);
  assert.ok(says(state.docs, 'Ana Abad') && says(state.docs, '2 seated guests'), 'the couple’s pack lost its names or its count');
  assert.ok(!says(state.docs, GUEST_NAMES_NOT_GIVEN), 'the couple are told they were not given their own guest list');
  const chart = await call('print', '?chart=table&format=pdf');
  assert.equal(chart.status, 200, chart.body);
  assert.equal(state.subject, 'A2 · 2 seated', 'the couple’s chart PDF lost its count from its Subject');
  const card = await call('print', `?format=pdf&guest=${ANA}`);
  assert.equal(card.status, 200, card.body);
  const csv = await call('caterer', '?format=csv');
  assert.equal(csv.status, 200);
  assert.match(csv.body, /Ana Abad,Sampaguita/, 'the couple’s spreadsheet lost a guest');
  const sheet = await call('caterer', '');
  assert.ok(sheet.body.includes('2 confirmed') && !sheet.body.includes(GUEST_NAMES_NOT_GIVEN), 'the couple’s caterer sheet changed');
});
