/**
 * guest-import-seats.test.ts — 🪑 THE HOST'S LIST IS THE TEMPLATE, TABLES INCLUDED (owner 14 Dec 2026: *"so it should be
 * upload and download excel. so that is their template"* · *"they can setup the tables there as well"*).
 *
 *   1 · round trip: the list written by the download (`guestListCsv`), read by the importer (`readGuestFile`), planned by
 *       the guest part (`planGuestImport`) and the seat part (`planSeatChanges`) → NO seat change, no problem — the same
 *       file uploaded again writes no seat;
 *   2 · an edited Table cell is a move · a cell on an unseated guest is a seat · an EMPTIED cell on a seated guest takes
 *       them off their seat, said plainly · case and spaces never matter · a bare number is "Table <n>";
 *   3 · each refusal, said for its row and left as it is: unknown table · two tables with one name · full (counted after
 *       the WHOLE file's moves, in either order) · locked seat · locked table (from and to) · can't come · in loving
 *       memory · a request · a +1's own row;
 *   4 · a guest moves with the +1s they bring (one unit, its size counted);
 *   5 · a new row with a table is seated once added; a file with no Table column moves nothing;
 *   6 · honest: an unread seat plan is `null` (never an empty world), an unread lock is "unknown" (never "free"), and the
 *       action plans an unread seat plan as `unread` — and writes seats only when there is a change, through the seat
 *       plan's own writes, under its lock.
 *
 * SABOTAGE (14 Dec 2026, each seen RED then restored): the capacity loop stops freeing the movers' seats → 3c red ·
 * `unchanged` dropped (every filled cell a change) → 1 red · `readSeatWorld` returns an empty world on a refused read → 6a
 * red · the `refreshed` refusal removed from `writeSeatPart` → 6c red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { guestListCsv, type ExportGuest } from './guest-export-file';
import { planGuestImport, readGuestFile } from './guest-import-file';
import {
  fileHasTableColumn,
  planSeatChanges,
  seatRowsFromImport,
  tableColumnTakesEverybodyOff,
  tableKey,
  type SeatHolder,
  type SeatTable,
  type SeatWorld,
} from './guest-import-seats';
import { resolveRoleSet } from './role-sets';
import { tableWords } from './table-words';
import { stripComments } from './strip-comments';

// `server-only` resolves to an empty module so the server reader can be run against a fake client.
type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const nodeRequire = createRequire(import.meta.url);
const CjsModule = (nodeRequire('node:module') as { Module: CjsModuleCtor }).Module;
const STUB = join(process.cwd(), '__server_only_stub_import_seats__.js');
{
  const stub = new CjsModule(STUB);
  stub.filename = STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[STUB] = stub;
  const original = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return STUB;
    return original.call(this, request, ...rest);
  };
}

const WEB = join(__dirname, '..');

let n = 0;
const guest = (first: string, over: Partial<ExportGuest> = {}): ExportGuest => ({
  guest_id: `g-${first.toLowerCase()}-${n++}`,
  name_prefix: null,
  first_name: first,
  middle_name: null,
  last_name: 'Reyes',
  name_suffix: null,
  side: 'bride',
  group_category: 'family',
  role: 'guest',
  plus_one_count: 0,
  mobile: null,
  rsvp_status: 'attending',
  ...over,
});

const T = (id: string, shown: string, capacity = 10, over: Partial<SeatTable> = {}): SeatTable => ({
  table_id: id,
  shown,
  label: shown,
  capacity,
  removed_seats: [],
  locked: false,
  link_group_id: null,
  ...over,
});

type Setup = { guests: ExportGuest[]; tables: SeatTable[]; seats: SeatHolder[] };

/** The list as the download writes it, with `edit` applied to the Table column (guest_id → cell; '' empties it). */
function upload(s: Setup, edit: Record<string, string> = {}, extra = '') {
  const shownOf = new Map(s.tables.map((t) => [t.table_id, tableWords(t.shown)] as const));
  const tableByGuest: Record<string, string> = {};
  for (const a of s.seats) tableByGuest[a.guest_id] = shownOf.get(a.table_id) ?? '';
  for (const [id, cell] of Object.entries(edit)) tableByGuest[id] = cell;
  const csv = guestListCsv(s.guests, { hasSides: true, tableByGuest }) + extra;
  const rows = readGuestFile(csv);
  const plan = planGuestImport(rows, {
    offeredRoles: resolveRoleSet('wedding').offeredRoles,
    singletonRoles: ['bride', 'groom'],
    hasSides: true,
    existing: s.guests.map((x) => ({ ...x, group_category: x.group_category ?? 'family' })),
  });
  const world: SeatWorld = {
    tables: s.tables,
    seats: s.seats,
    people: s.guests.map((x) => ({
      guest_id: x.guest_id,
      name: `${x.first_name} ${x.last_name}`,
      rsvp_status: x.rsvp_status,
      passed_away: x.passed_away ?? false,
      plus_one_of_guest_id: x.plus_one_of_guest_id ?? null,
      entry_source: (x as { entry_source?: string }).entry_source ?? null,
    })),
  };
  return { rows, plan, world, seat: planSeatChanges(seatRowsFromImport(rows, plan), world) };
}

const seat = (g: ExportGuest, table: string, over: Partial<SeatHolder> = {}): SeatHolder => ({
  guest_id: g.guest_id,
  table_id: table,
  seat_number: null,
  locked: false,
  ...over,
});

function base() {
  const ana = guest('Ana');
  const ben = guest('Ben');
  const cora = guest('Cora');
  const dina = guest('Dina');
  const tables = [T('t3', '3'), T('t19', '19'), T('tr', 'Reyes family', 4)];
  const seats = [seat(ana, 't3'), seat(ben, 't3')];
  return { ana, ben, cora, dina, setup: { guests: [ana, ben, cora, dina], tables, seats } as Setup };
}

test('1 · the same file uploaded again moves no seat — round trip, nothing to write', () => {
  const { setup } = base();
  const { rows, plan, seat: s } = upload(setup);
  assert.ok(fileHasTableColumn(rows), 'the download carries the Table column');
  assert.deepEqual(plan.rows.map((r) => r.status), ['same', 'same', 'same', 'same']);
  assert.deepEqual(s, { changes: [], problems: [] }, 'nothing changed → no seat change, so no seat write');
});

test('2 · move · seat · an emptied cell takes them off their seat, said plainly', () => {
  const { ana, ben, cora, setup } = base();
  const { seat: s } = upload(setup, { [ana.guest_id]: 'table 19', [cora.guest_id]: '  TABLE   3 ', [ben.guest_id]: '' });
  const by = new Map(s.changes.map((c) => [c.guestId, c] as const));
  assert.deepEqual(s.problems, []);
  assert.equal(by.get(ana.guest_id)?.kind, 'move');
  assert.equal(by.get(ana.guest_id)?.words, 'Move from Table 3 to Table 19');
  assert.equal(by.get(ana.guest_id)?.toTableId, 't19');
  assert.equal(by.get(cora.guest_id)?.words, 'Seat at Table 3', 'case and spaces never matter');
  assert.equal(by.get(ben.guest_id)?.kind, 'unseat');
  assert.match(by.get(ben.guest_id)!.words, /^Take off their seat at Table 3 — their Table cell is empty/);
  assert.equal(tableKey('19'), tableKey('Table 19'), 'a bare number is "Table <n>"');
  // A table named by the host matches by its shown name.
  const { seat: named } = upload(setup, { [cora.guest_id]: 'reyes FAMILY' });
  assert.equal(named.changes[0]?.words, 'Seat at Reyes family');
});

test('3a · an unknown table, and two tables with one name, are never guessed', () => {
  const { ana, cora, setup } = base();
  const { seat: s } = upload(setup, { [ana.guest_id]: 'Table 99', [cora.guest_id]: 'Garden' });
  assert.equal(s.changes.length, 0);
  assert.match(s.problems[0]!.reason, /No table called “Table 99”/);
  assert.match(s.problems[1]!.reason, /No table called “Garden”/);
  const twin = { ...setup, tables: [...setup.tables, T('ta', 'Garden'), T('tb', 'Garden')] };
  const { seat: t } = upload(twin, { [cora.guest_id]: 'Garden' });
  assert.equal(t.changes.length, 0);
  assert.match(t.problems[0]!.reason, /2 tables are called “Garden” — rename one/);
  // …unless they are ONE linked run, which shows one name: the first one with room takes them.
  const linked = { ...setup, tables: [...setup.tables, T('ta', 'Garden', 1, { link_group_id: 'L' }), T('tb', 'Garden', 2, { link_group_id: 'L' })], seats: [...setup.seats, seat(setup.guests[3]!, 'ta')] };
  const { seat: l } = upload(linked, { [cora.guest_id]: 'Garden' });
  assert.equal(l.changes[0]?.toTableId, 'tb');
});

test('3b · a locked seat, and a locked table (leaving or arriving), are left as they are', () => {
  const { ana, ben, cora, setup } = base();
  const locked = { ...setup, seats: [seat(ana, 't3', { locked: true }), seat(ben, 't3')] };
  const { seat: s } = upload(locked, { [ana.guest_id]: 'Table 19', [ben.guest_id]: '' });
  assert.deepEqual(s.changes.map((c) => c.guestId), [ben.guest_id], 'only the unlocked guest changes');
  assert.match(s.problems[0]!.reason, /Their seat is locked — unlock it in the seat plan to move them\. Left as it is\./);
  const lockedTables = { ...setup, tables: setup.tables.map((t) => (t.table_id === 't19' || t.table_id === 't3' ? { ...t, locked: true } : t)) };
  const { seat: t } = upload(lockedTables, { [ana.guest_id]: '', [cora.guest_id]: 'Table 19' });
  assert.equal(t.changes.length, 0);
  assert.match(t.problems[0]!.reason, /^Table 3 is locked/);
  assert.match(t.problems[1]!.reason, /^Table 19 is locked/);
});

test('3c · full is counted after the WHOLE file’s moves — whichever row comes first', () => {
  const { ana, ben, cora, dina, setup } = base();
  const tight = { ...setup, tables: [T('t3', '3', 2), T('t19', '19')] };
  // Ana leaves Table 3 (2 seats, 2 taken): one place frees. Cora fits, Dina does not.
  const { seat: s } = upload(tight, { [cora.guest_id]: 'Table 3', [dina.guest_id]: 'Table 3', [ana.guest_id]: 'Table 19' });
  assert.deepEqual(
    s.changes.map((c) => c.guestId).sort(),
    [ana.guest_id, cora.guest_id].sort(),
    'the arrival before the leaving row still fits: frees are counted first',
  );
  assert.equal(s.problems.length, 1);
  assert.equal(s.problems[0]!.name, 'Dina Reyes');
  assert.match(s.problems[0]!.reason, /^Table 3 is full — it seats 2, counting the other changes in this file\. Left as it is\./);
  // A move that is refused keeps its old seat — so the arrival counting on it no longer fits either.
  const lockedOut = { ...tight, seats: [seat(ana, 't3'), seat(ben, 't3')], tables: [T('t3', '3', 2), T('t19', '19', 0)] };
  const { seat: t } = upload(lockedOut, { [ana.guest_id]: 'Table 19', [cora.guest_id]: 'Table 3' });
  assert.equal(t.changes.length, 0, 'Ana cannot go (19 has no seat), so Table 3 never frees for Cora');
  assert.equal(t.problems.length, 2);
  // Removed chairs are not seats.
  const removed = { ...setup, tables: [T('t3', '3', 3, { removed_seats: [2] }), T('t19', '19')] };
  const { seat: r } = upload(removed, { [cora.guest_id]: 'Table 3' });
  assert.match(r.problems[0]!.reason, /Table 3 is full — it seats 2/);
});

test('3d · can’t come · in loving memory · a request — no seat, left as it is', () => {
  const { setup } = base();
  const no = guest('Nora', { rsvp_status: 'declined' });
  const lola = guest('Lola', { passed_away: true });
  const req = { ...guest('Rico'), entry_source: 'self_added_unlisted' } as ExportGuest;
  const s3 = { ...setup, guests: [...setup.guests, no, lola, req] };
  const { seat: s } = upload(s3, { [no.guest_id]: 'Table 19', [lola.guest_id]: 'Table 19', [req.guest_id]: 'Table 19' });
  assert.equal(s.changes.length, 0);
  assert.match(s.problems.find((p) => p.name.startsWith('Nora'))!.reason, /can’t come/);
  assert.match(s.problems.find((p) => p.name.startsWith('Lola'))!.reason, /^In loving memory/);
  assert.match(s.problems.find((p) => p.name.startsWith('Rico'))!.reason, /asked to join/);
});

test('4 · a guest moves with the +1s they bring; a +1’s own row never moves them alone', () => {
  const { setup } = base();
  const lead = guest('Pia', { plus_one_count: 1 });
  const plus = guest('Ben', { last_name: 'Cruz', plus_one_of_guest_id: lead.guest_id });
  const s4: Setup = {
    guests: [...setup.guests, lead, plus],
    tables: [T('t3', '3', 3), T('t19', '19', 2)],
    seats: [...setup.seats, seat(lead, 't3'), seat(plus, 't3')],
  };
  const { seat: s } = upload(s4, { [lead.guest_id]: 'Table 19' });
  assert.equal(s.changes.length, 1);
  assert.deepEqual(s.changes[0]!.along, [plus.guest_id], 'their +1 goes with them');
  assert.match(s.changes[0]!.words, /Move from Table 3 to Table 19 · 1 \+1 goes with them/);
  assert.deepEqual(s.problems, [], 'the +1’s row still says Table 3 — they follow their guest, no problem');
  // The unit's size is counted: a table with one seat left does not take a guest and their +1.
  const tight = { ...s4, tables: [T('t3', '3', 4), T('t19', '19', 1)] };
  const { seat: f } = upload(tight, { [lead.guest_id]: 'Table 19' });
  assert.match(f.problems[0]!.reason, /they need 2 seats with their guests/);
  // The +1's row changed alone: said, never moved.
  const { seat: alone } = upload(s4, { [plus.guest_id]: 'Table 19' });
  assert.equal(alone.changes.length, 0);
  assert.match(alone.problems[0]!.reason, /A \+1 sits with the guest who brings them — change Pia Reyes’s table instead/);
});

test('5 · a new row with a table is seated once added; a file with no Table column moves nothing', () => {
  const { setup } = base();
  const extra = 'Ms.,Tess,,Lim,,Bride,Family,Guest,1,,,,,Table 19\r\nMr.,Nilo,,Lim,,Bride,Family,Guest,0,,,,,Table 99\r\n';
  const { plan, seat: s } = upload(setup, {}, extra);
  assert.deepEqual(plan.rows.slice(-2).map((r) => r.status), ['new', 'new']);
  assert.equal(s.changes.length, 1);
  assert.equal(s.changes[0]!.guestId, null, 'seated once they are on the list');
  assert.equal(s.changes[0]!.words, 'Seat at Table 19');
  assert.match(s.problems[0]!.reason, /No table called “Table 99”/);
  // The blank template (no Table column) changes no seat.
  const blank = readGuestFile('First name,Last name\r\nAna,Reyes\r\n');
  assert.equal(fileHasTableColumn(blank), false);
});

test('6a · an unread seat plan is null, never an empty world; an unread lock is "unknown", never "free"', async () => {
  const { readSeatWorld, seatPlanEditorNow } = await import('./guest-import-seats.server');
  const refused = { data: null, error: { message: 'refused' }, count: null };
  const chain: unknown = new Proxy(function () {}, {
    get: (_t, k) => (k === 'then' ? (ok: (v: unknown) => void) => ok(refused) : () => chain),
    apply: () => chain,
  });
  const fake = { from: () => chain, rpc: () => chain } as never;
  assert.equal(await readSeatWorld(fake, 'e1', []), null);
  assert.deepEqual(await seatPlanEditorNow(fake, 'e1', 'u1'), { who: 'unknown' });
  const row = (holder: string, ageMs: number) => {
    const ok = { data: { holder_user_id: holder, holder_label: 'Claire', last_heartbeat_at: new Date(Date.now() - ageMs).toISOString() }, error: null };
    const c: unknown = new Proxy(function () {}, { get: (_t, k) => (k === 'then' ? (r: (v: unknown) => void) => r(ok) : () => c), apply: () => c });
    return { from: () => c } as never;
  };
  assert.deepEqual(await seatPlanEditorNow(row('u2', 5_000), 'e1', 'u1'), { who: 'other', label: 'Claire' });
  assert.deepEqual(await seatPlanEditorNow(row('u1', 5_000), 'e1', 'u1'), { who: 'me' });
  assert.deepEqual(await seatPlanEditorNow(row('u2', 120_000), 'e1', 'u1'), { who: 'free' }, 'a lock past 90 s is free');
});

test('6b · the action: an unread seat plan is "unread"; seats are written only when there is a change', () => {
  const src = stripComments(readFileSync(join(WEB, 'app', 'dashboard', '[eventId]', 'guests', 'import', 'actions.ts'), 'utf8'));
  assert.match(src, /!withTables\s*\?\s*\{ stage: 'none' \}\s*:\s*!world\s*\?\s*\{ stage: 'unread' \}/, 'an unread seat plan is planned as something');
  assert.match(src, /const seatsAsked = seats\.stage === 'ready' && seats\.changes\.length > 0;/);
  assert.match(src, /const seatResult = seatsAsked \? await writeSeatPart\(/, 'a seat write runs with no seat change');
  // No second seat writer: the import writes no seat row itself.
  assert.doesNotMatch(src, /from\('event_seat_assignments'\)/);
  assert.match(src, /import \{ assignGroup, unassignGuest \} from '@\/app\/dashboard\/\[eventId\]\/seating\/actions';/);
});

test('6c · the lock: free → held for the writes and let go; someone else, or this person’s other window → the seats wait', () => {
  const src = stripComments(readFileSync(join(WEB, 'app', 'dashboard', '[eventId]', 'guests', 'import', 'actions.ts'), 'utf8'));
  const fn = src.slice(src.indexOf('async function writeSeatPart('));
  assert.match(fn, /rpc\('acquire_seating_editor_lock'/);
  assert.match(fn, /if \(lock\.status === 'held_by_other'\) return \{ done: 0, skipped: 0, wait: 'other' \};/);
  assert.match(fn, /if \(lock\.status === 'refreshed' && before\.who !== 'free'\) return \{ done: 0, skipped: 0, wait: 'me' \};/, 'a lock this upload did not take is written under');
  assert.match(fn, /finally \{\s*await supabase\.rpc\('release_seating_editor_lock', \{ p_lock_id: lockId \}\);/);
  // The couple's own lock with no live window behind it (closed without Done, 90 s gone) is taken, as anyone else's is.
  assert.ok(fn.indexOf('const before = await seatPlanEditorNow(') < fn.indexOf("rpc('acquire_seating_editor_lock'"));
  assert.ok(fn.indexOf("wait: 'me'") < fn.indexOf('try {'), 'the lock is let go only when this upload took it');
  // Each write carries the lock, so the seat plan's own check (`assertSeatingLockHeld`) passes for this holder only.
  assert.match(fn, /fd\.set\('lock_id', lockId\);/);
  // The seat part runs after the reconcile, so an emptied cell stays empty.
  const add = src.slice(src.indexOf('export async function importGuestsCsv('));
  assert.ok(add.indexOf('await applyReconcileForEvent(supabase, eventId);') < add.indexOf('await writeSeatPart('));
});

test('7 · the file of somebody not given the seat plan, uploaded by a host, leaves every seat as it is', async () => {
  const { setup } = base();
  const { guestListWorkbook } = await import('./guest-export-workbook');
  const { readGuestWorkbook } = await import('./guest-import-workbook');
  const file = await guestListWorkbook(setup.guests, { hasSides: true, tableByGuest: null, tables: null, seatPlanNotGiven: true });
  const rows = readGuestFile(await readGuestWorkbook(file as unknown as Uint8Array));
  assert.equal(rows.length, setup.guests.length, 'the file lost its guests');
  assert.equal(fileHasTableColumn(rows), false, 'the upload finds a Table column, and reads its blanks as "take them off"');
  // …and without the column the action plans no seat at all (`planFor`).
  const action = stripComments(readFileSync(join(WEB, 'app/dashboard/[eventId]/guests/import/actions.ts'), 'utf8'));
  assert.match(action, /const seats: GuestImportSeats = !withTables\s+\? \{ stage: 'none' \}/);
  assert.match(action, /const seatRows = withTables \? seatRowsFromImport\(rows, plan\) : \[\];/);
});

test('8 · Table is the only column whose empty cell changes anything: every other one keeps what is on the list', () => {
  const full = guest('Ana', { name_prefix: 'Ms.', middle_name: 'Lim', name_suffix: 'Jr.', side: 'groom', group_category: 'friends', role: 'bride_parents', plus_one_count: 2, mobile: '+639171234567' });
  const csv = guestListCsv([full], { hasSides: true, tableByGuest: {} });
  const headers = csv.split('\r\n')[0]!.replace(/^\uFEFF/, '').split(',');
  const cells = csv.split('\r\n')[1]!.split(',');
  assert.equal(cells.length, headers.length);
  const named = new Set(['First name', 'Last name']); // who the row is
  for (const [i, header] of headers.entries()) {
    if (named.has(header)) continue;
    const rows = readGuestFile([headers.join(','), cells.map((c, j) => (j === i ? '' : c)).join(',')].join('\r\n'));
    const plan = planGuestImport(rows, { offeredRoles: resolveRoleSet('wedding').offeredRoles, singletonRoles: ['bride', 'groom'], hasSides: true, existing: [{ ...full, group_category: full.group_category ?? 'family' }] });
    // An emptied Suffix is a question (father or son?) — shown for a look, and nothing is written.
    assert.equal(plan.rows[0]?.status, header === 'Suffix' ? 'look' : 'same', `an empty "${header}" cell changes the guest`);
    assert.equal(plan.rows[0]?.patch, undefined, `an empty "${header}" cell writes to the guest`);
  }
});

test('9 · a wholly empty Table column takes nobody off, with two or more guests seated; the rest of the file still saves', () => {
  const { ana, ben, cora, setup } = base();
  const off = { [ana.guest_id]: '', [ben.guest_id]: '' };
  const all = upload(setup, off);
  assert.equal(tableColumnTakesEverybodyOff(all.rows, all.world), true, 'every cell empty');
  // All but one empty: the host's own edit, read as today.
  const one = upload(setup, { [ana.guest_id]: '' });
  assert.equal(tableColumnTakesEverybodyOff(one.rows, one.world), false);
  assert.deepEqual(one.seat.changes.map((c) => [c.kind, c.guestId]), [['unseat', ana.guest_id]]);
  // One seated guest — with the +1 beside them — can still be cleared by their own cell.
  const mate = guest('Mila', { plus_one_of_guest_id: ana.guest_id });
  const single = upload({ ...setup, guests: [...setup.guests, mate], seats: [seat(ana, 't3'), seat(mate, 't3')] }, { [ana.guest_id]: '', [mate.guest_id]: '' });
  assert.equal(tableColumnTakesEverybodyOff(single.rows, single.world), false);
  assert.deepEqual(single.seat.changes.map((c) => c.kind), ['unseat']);
  // No Table column at all is its own case, never this one.
  assert.equal(tableColumnTakesEverybodyOff(readGuestFile('First name,Last name\r\nAna,Reyes\r\n'), all.world), false);
  // A side changed in the same file is still planned, beside the seats that stay.
  const edited = upload({ ...setup, guests: setup.guests.map((g) => (g === cora ? { ...g, side: 'groom' as const } : g)) }, off);
  const plan = planGuestImport(edited.rows, { offeredRoles: resolveRoleSet('wedding').offeredRoles, singletonRoles: ['bride', 'groom'], hasSides: true, existing: setup.guests.map((x) => ({ ...x, group_category: x.group_category ?? 'family' })) });
  assert.deepEqual(plan.rows.filter((r) => r.status === 'changed').map((r) => r.patch), [{ side: 'groom' }]);
  const action = stripComments(readFileSync(join(WEB, 'app/dashboard/[eventId]/guests/import/actions.ts'), 'utf8'));
  assert.match(action, /: tableColumnTakesEverybodyOff\(rows, world\)\s+\? \{ stage: 'blank' \}\s+: \{ stage: 'ready'/);
});
