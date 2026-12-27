/**
 * 🙈 THE TWO PRINT GAPS #8854 LEFT (seat-plan audit 7 Dec 2026, U11 d · e — its changelog's own "Not done here").
 *
 * #8854 made the seating pack, the entrance chart and the caterer's sheet say why they have no names for a helper the
 * hosts did not give the guest list. Two prints still lied the same way — a refusal that renders identically to an
 * empty wedding:
 *
 *   d · THE A3 SEAT PLAN (`seating/export`, drawn by lib/seating-pdf.ts). A helper given the seat plan but not the guest
 *       list reads ZERO guest rows (RLS, no error), so the sheet printed every chair "open", "0 seated · 0 unseated" and
 *       a legend of "open seat". Now it prints the room and every table, no name and no count of nobody, and says why
 *       (`GUEST_NAMES_NOT_GIVEN`) — whatever the guest read let through. Its thumbnail in Studio › Prints
 *       (`?format=preview`) is the file it previews: every chair empty, and the line under the paper says the names
 *       are not shown instead of "N seated".
 *   e · THE CATERER'S SHEET for the reverse helper: given the guest list but NOT the seat plan. Their table and seat reads
 *       are refused the same silent way, so every guest landed under "Not seated yet". Now the meals still count (the
 *       guest list WAS given) and every part that would name a table says the seat plan was not shared
 *       (`SEAT_PLAN_NOT_GIVEN`, `SEATS_NOT_GIVEN_HERE`, `seatPlanWithheld` — lib/guest-names-not-given.ts).
 *
 * Both routes are CALLED here over a stand-in database, as each helper and as the couple.
 *
 * SABOTAGE (seen RED, then restored): `const withheld = false` in export/route.ts (d fails: "the A3 does not say why
 * it has no names"); `const seatsWithheld = false` in caterer/route.ts (e fails: "the caterer sheet does not say why it
 * has no tables"); the preview filling chairs from the assignments whoever asks (d fails: "the helper's thumbnail fills
 * a chair the A3 itself prints empty").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PDFPage } from 'pdf-lib';
import {
  GUEST_NAMES_NOT_GIVEN,
  NAMES_NOT_SHOWN_CELL,
  SEAT_PLAN_NOT_GIVEN,
  SEATS_NOT_GIVEN_HERE,
  guestNamesWithheld,
  seatPlanWithheld,
} from '@/lib/guest-names-not-given';
import type { PrintDoc } from '@/lib/print-layout';
import { PRINT_PAPER_HEADER, PAPER_EMPTY, parsePrintPaper } from '@/lib/print-paper';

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
const TABLE = (table_id: string, label: string, sort_order: number, x: number) => ({ table_id, public_id: `S89T-${table_id}`, event_id: EVENT, table_label: label, table_type: 'round_10', capacity: 8, sort_order, x_pos: x, y_pos: 50, rotation_deg: 0, removed_seats: [], qr_token: `t-${table_id}`, link_group_id: null, link_group_label: null });
const TABLES = [TABLE('tA', 'Sampaguita', 1, 30), TABLE('tB', 'Ilang-Ilang', 2, 70)];
const SEATS = [
  { assignment_id: 'a1', table_id: 'tA', guest_id: ANA, seat_number: 1, locked: false },
  { assignment_id: 'a2', table_id: 'tB', guest_id: CORA, seat_number: 1, locked: false },
];

/** The grants: the seat plan alone (d), the guest list alone (e). */
const BASE = { edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false };
const SEAT_ONLY = { ...BASE, areas: { seat_plan: 'view' as const } };
const LIST_ONLY = { ...BASE, areas: { guest_list: 'view' as const } };

/** Who is asking, and what each read gives back (RLS gives a refused area zero rows, no error). */
const state = {
  member: 'coordinator' as string,
  perms: SEAT_ONLY as unknown,
  guestRows: [] as unknown[],
  tableRows: TABLES as unknown[],
  seatRows: SEATS as unknown[],
  docs: [] as PrintDoc[],
  words: [] as string[],
};
const answers = (rows: () => unknown): unknown =>
  new Proxy(function () {}, {
    get: (_t, k) => (k === 'then' ? (ok: (v: unknown) => void) => ok({ data: rows(), error: null, count: [rows()].flat().length }) : answers(rows)),
    apply: () => answers(rows),
  });
const USER_DB = {
  auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) },
  rpc: () => answers(() => null),
  from: (table: string) =>
    answers(() =>
      table === 'events'
        ? { display_name: 'Ana & Ben', slug: 'ana-ben', event_date: '2099-12-12', event_end_date: null, event_date_precision: 'day', event_type: 'wedding', monogram_text: null, monogram_color: null, role_palette: {} }
        : table === 'event_tables'
          ? state.tableRows
          : table === 'event_seat_assignments'
            ? state.seatRows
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
const ADMIN = { from: () => answers(() => null), rpc: () => answers(() => null) };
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
    '@/lib/public-event-url': { publicEventUrl: () => 'https://x.test/ana-ben', publicEventPath: (s: string) => `/${s}`, resolveEventOwnerSlug: async () => null },
    '@/lib/print-render-pdf': {
      renderPrintPdf: async (docs: PrintDoc[]) => {
        state.docs = docs;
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
  // The A3's header asks the app for the Setnayan mark: no network in a test.
  (globalThis as { fetch: unknown }).fetch = async () => ({ ok: false });
  // Every word the A3 draws.
  const drawText = PDFPage.prototype.drawText;
  PDFPage.prototype.drawText = function (this: PDFPage, text, o) {
    state.words.push(text);
    return drawText.call(this, text, o);
  };
}

/** Every word a set of print-layout pages draws. */
function words(docs: readonly PrintDoc[]): string[] {
  return [...JSON.stringify(docs).matchAll(/"text":\{"s":"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`) as string);
}
const says = (docs: readonly PrintDoc[], s: string) => words(docs).some((w) => w.includes(s));

async function call(route: 'export' | 'caterer' | 'print', query: string): Promise<{ status: number; body: string; how: string | null; empty: string | null }> {
  const { GET } = route === 'export' ? await import('./export/route') : route === 'print' ? await import('./print/route') : await import('./caterer/route');
  state.docs = [];
  state.words = [];
  const res = await GET(new Request(`https://x.test/dashboard/${EVENT}/seating/${route}${query}`), { params: Promise.resolve({ eventId: EVENT }) });
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, body: type.includes('pdf') ? '' : await res.text(), how: parsePrintPaper(res.headers.get(PRINT_PAPER_HEADER))?.how ?? null, empty: parsePrintPaper(res.headers.get(PRINT_PAPER_HEADER))?.empty ?? null };
}
/** d's helper: the seat plan, not the guest list — their guest read is zero rows. */
const asSeatHelper = () => Object.assign(state, { member: 'coordinator', perms: SEAT_ONLY, guestRows: [], tableRows: TABLES, seatRows: SEATS });
/** e's helper: the guest list, not the seat plan — their table and seat reads are zero rows. */
const asListHelper = () => Object.assign(state, { member: 'coordinator', perms: LIST_ONLY, guestRows: ROWS, tableRows: [], seatRows: [] });
const asCouple = () => Object.assign(state, { member: 'couple', perms: null, guestRows: ROWS, tableRows: TABLES, seatRows: SEATS });

test('who is "not given" the seat plan: only a helper the host did not share it with', () => {
  assert.equal(seatPlanWithheld({ isCouple: true, delegatePermissions: null }), false, 'the couple');
  assert.equal(seatPlanWithheld({ isCouple: false, delegatePermissions: null }), false, 'a stranger');
  assert.equal(seatPlanWithheld({ isCouple: false, delegatePermissions: LIST_ONLY }), true, 'a helper given the guest list alone');
  assert.equal(seatPlanWithheld({ isCouple: false, delegatePermissions: SEAT_ONLY }), false, 'a helper given the seat plan');
  assert.equal(guestNamesWithheld({ isCouple: false, delegatePermissions: LIST_ONLY }), false);
});

test('d · the A3 seat plan for a helper not given the guest list: the room and tables print, no name, and it says why', async () => {
  asSeatHelper();
  const r = await call('export', '');
  assert.equal(r.status, 200, r.body);
  assert.ok(state.words.some((w) => w.includes(GUEST_NAMES_NOT_GIVEN)), 'the A3 does not say why it has no names');
  assert.ok(state.words.includes(NAMES_NOT_SHOWN_CELL), 'the A3’s legend does not say its names are not shown');
  assert.ok(!state.words.some((w) => w === 'open seat' || /\b0 seated\b/.test(w) || /^UNSEATED/.test(w)), 'the A3 still prints a seat plan nobody was seated at');
  assert.ok(state.words.includes('Sampaguita') && state.words.includes('Ilang-Ilang'), 'the A3 lost its tables — the seat plan WAS given');

  // Even if a read let the names through, none prints.
  state.guestRows = ROWS;
  await call('export', '?mode=blueprint');
  assert.ok(!state.words.some((w) => w.includes('Abad') || w.includes('Cruz')), 'a name printed on the helper’s A3');

  // Its thumbnail in Studio › Prints is the file it previews: every chair empty, and no "N seated" under the paper.
  const preview = await call('export', '?format=preview');
  assert.equal(preview.status, 200, preview.body);
  assert.ok(preview.how && !/\bseated\b/.test(preview.how) && preview.how.includes('names not shown'), `the A3 thumbnail’s line still counts who sits: "${preview.how}"`);
  asCouple();
  const couplePreview = await call('export', '?format=preview');
  assert.ok(couplePreview.how?.includes('2 seated'), `the couple’s A3 thumbnail lost its count: "${couplePreview.how}"`);
  const chairs = (svg: string) => [...svg.matchAll(/<circle [^>]*stroke-width="0\.5"\/>/g)].map((m) => m[0]);
  const fills = (svg: string) => new Set(chairs(svg).map((c) => /fill="([^"]+)"/.exec(c)![1]));
  assert.equal(fills(couplePreview.body).size, 2, 'the couple’s thumbnail does not fill the seated chairs');
  assert.equal(fills(preview.body).size, 1, 'the helper’s thumbnail fills a chair the A3 itself prints empty');

  asCouple();
  await call('export', '');
  assert.ok(state.words.includes('Ana Abad') && state.words.some((w) => w.includes('2 seated')), 'the couple’s A3 lost its names or its count');
  assert.ok(!state.words.some((w) => w.includes(GUEST_NAMES_NOT_GIVEN)), 'the couple are told they were not given their own guest list');
});

test('e · the caterer’s sheet for a helper not given the seat plan: meals count, no "Not seated yet", and it says why', async () => {
  asListHelper();
  const html = await call('caterer', '');
  assert.equal(html.status, 200, html.body);
  assert.ok(html.body.includes(SEAT_PLAN_NOT_GIVEN), 'the caterer sheet does not say why it has no tables');
  assert.ok(html.body.includes(SEATS_NOT_GIVEN_HERE), 'the per-table part does not say why it is empty');
  assert.ok(!html.body.includes('Not seated yet'), 'the caterer sheet puts the guests under Not seated yet');
  assert.ok(html.body.includes('2 confirmed') && html.body.includes('Ana Abad'), 'the guest list WAS given — its meals and diets went missing');

  const pdf = await call('caterer', '?format=pdf');
  assert.equal(pdf.status, 200, pdf.body);
  assert.ok(says(state.docs, SEAT_PLAN_NOT_GIVEN) && says(state.docs, SEATS_NOT_GIVEN_HERE), 'the caterer PDF does not say why it has no tables');
  assert.ok(!says(state.docs, 'Not seated yet'), 'the caterer PDF puts the guests under Not seated yet');

  const csv = await call('caterer', '?format=csv');
  assert.equal(csv.status, 200);
  assert.match(csv.body, new RegExp(`Ana Abad,${SEATS_NOT_GIVEN_HERE.replace(/[.]/g, '\\.')},`), 'the spreadsheet’s Table cell does not say why');
  assert.ok(!csv.body.includes('Not seated yet'), 'the spreadsheet puts the guests under Not seated yet');

  // Even if a read let the tables through, the sheet names none.
  Object.assign(state, { tableRows: TABLES, seatRows: SEATS });
  const leaked = await call('caterer', '');
  assert.ok(!leaked.body.includes('Sampaguita') && !leaked.body.includes('Ilang-Ilang'), 'a table printed on the helper’s caterer sheet');

  asCouple();
  const couple = await call('caterer', '');
  assert.ok(couple.body.includes('Sampaguita') && !couple.body.includes(SEAT_PLAN_NOT_GIVEN), 'the couple’s caterer sheet changed');
  const coupleCsv = await call('caterer', '?format=csv');
  assert.match(coupleCsv.body, /Ana Abad,Sampaguita/, 'the couple’s spreadsheet lost a table');
});

test('f · a sheet that is nothing but the seat plan: not made for a helper not given it, and the answer says why', async () => {
  const SHEETS = [['print', ''], ['print', '?format=pdf'], ['print', '?chart=table&format=pdf'], ['print', '?sheet=blank&format=pdf'], ['export', '']] as const;
  asListHelper();
  for (const [route, query] of SHEETS) {
    const r = await call(route, query);
    assert.deepEqual([r.status, r.body], [403, SEAT_PLAN_NOT_GIVEN], `${route}${query}`);
    // Its picture on the Prints screen: an empty paper with the same reason, and no door to a seat plan they cannot open.
    const p = await call(route, `${query ? `${query.replace('&format=pdf', '').replace('?format=pdf', '')}` : ''}`.replace(/^$/, '?') + '&format=preview');
    assert.deepEqual([p.status, p.empty], [200, 'not-given'], `${route}${query} preview`);
  }
  assert.deepEqual([PAPER_EMPTY['not-given'].title, PAPER_EMPTY['not-given'].door], [SEAT_PLAN_NOT_GIVEN, null]);
  asSeatHelper();
  for (const [route, query] of SHEETS) assert.equal((await call(route, query)).status, 200, `the seat plan WAS given: ${route}${query}`);
});

test('g · the guest list file of somebody not given the seat plan has no Table column, so uploading it moves no seat', async () => {
  const { guestListWorkbook } = await import('@/lib/guest-export-workbook');
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await guestListWorkbook(ROWS as never, { hasSides: true, roleNames: undefined, tableByGuest: null, tables: null, seatPlanNotGiven: true } as never)) as never);
  const all = JSON.stringify(wb.worksheets.map((w) => w.getSheetValues()));
  assert.ok(all.includes(SEAT_PLAN_NOT_GIVEN) && !all.includes("couldn't read your seat plan"), 'the file does not say why it has no tables');
  const headings = JSON.stringify(wb.getWorksheet('Guests')!.getRow(1).values);
  assert.ok(headings.includes('First name') && !headings.includes('"Table"'), headings);
  const route = readFileSync(new URL('../guests/export/route.ts', import.meta.url), 'utf8');
  assert.match(route, /if \(!seatPlanNotGiven && assignmentsRead\.measured && tablesRead\.measured\) \{/);
});
