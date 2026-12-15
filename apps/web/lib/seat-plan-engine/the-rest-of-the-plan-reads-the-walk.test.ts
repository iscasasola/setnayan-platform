/**
 * the-rest-of-the-plan-reads-the-walk.test.ts — the four places #9090 left on a piece's own chair order (its PR body, "Not
 * verified"). A joined table's chairs are numbered 1 … N in walking order (`unitChairs`, lib/seat-plan-engine/chair-order.ts;
 * owner, 14 Dec 2026, on serpentine 1A: *"That is seat number 1 but it is located at the center"*). Here the rest of the plan
 * reads that same walk:
 *   1 · the 3D room: the "+1 reserved" chair it lights beside a guest is the next chair ALONG the table (`roomUnitWalks`,
 *       `nearestFreeAlong`), on the next piece when the guest's piece ends — never the piece's own next index;
 *   2 · the chair editor ("Delete seat n", "Restore seat n", "Chair n removed") says the number the open table says
 *       (`chairNumberOf`; a chair taken away says the number it takes when it comes back);
 *   3 · seating a party from the bar fills the unit's chairs in walking order, together (`partyChairs`), across pieces —
 *       never the one piece with the most free chairs, in its own order;
 *   4 · the blank seating sheet marks each serpentine's ends on the room ("1" and its last number), with the same reader its
 *       lines are read with, and its route hands the model the room so the lines run end to end.
 * A single table keeps its own numbers everywhere (no round table's chair changes number).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { M_PER_PX, type SerpentineSides } from './geometry';
import { chairNumberOf, nearestFreeAlong, partyChairs, roomUnitWalks, unitChairs } from './chair-order';
import { serpentineChainPoses, type PiecePose } from './sets';
import { blankSeatingRoom } from '@/lib/print-blank-seating';
import { seatPlanPrintModel } from '@/lib/seat-plan-print';
import { roomBoxM, tableGeometry, rotatePoint, type EventTableRow } from '@/lib/seating';
import { SAMPLE_ASSIGNMENTS, SAMPLE_FLOOR, SAMPLE_GUESTS, SAMPLE_TABLES } from '@/lib/print-blank-seating.test-helper';

const WEB = join(__dirname, '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const EDITOR = 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx';

type Piece = { table_id: string; table_type: 'serpentine'; capacity: number; removed_seats: number[]; serpentine_sides: SerpentineSides; pose: PiecePose };
const ROOM = { w: 30, d: 30 };
/** Four 5-seat pieces in one S, laid in metres, STORED in an order that is not the chain's (the owner's 1A). */
function serpentine(): { laid: Piece[]; stored: Piece[] } {
  const laid = serpentineChainPoses({ x: 12, y: 12, rot: 20, scale: M_PER_PX }, 4, 's', 1).map((pose, i) => ({
    table_id: `p${i}`,
    table_type: 'serpentine' as const,
    capacity: 5,
    removed_seats: [],
    serpentine_sides: 'one' as const,
    pose,
  }));
  return { laid, stored: [laid[2]!, laid[0]!, laid[3]!, laid[1]!] };
}
const key = (c: { tableId: string; seat: number }) => `${c.tableId}#${c.seat}`;

test('1 · the 3D room reads the same walk, and the +1 it lights is the next chair along the table', () => {
  const { stored } = serpentine();
  const rows = stored.map((p) => ({
    id: p.table_id,
    type: p.table_type,
    capacity: p.capacity,
    removedSeats: p.removed_seats,
    xPct: (p.pose.x / ROOM.w) * 100,
    yPct: (p.pose.y / ROOM.d) * 100,
    rotationDeg: p.pose.rot,
    linkGroupId: 'serp',
  }));
  const walks = roomUnitWalks([...rows, { id: 'round', type: 'round_10', capacity: 10, removedSeats: [], xPct: 80, yPct: 80, rotationDeg: 0, linkGroupId: null }], ROOM);
  const walk = walks.get('p0')!;
  assert.ok(walk, 'a serpentine piece has no walk in the 3D room');
  assert.equal(walks.get('round'), undefined, 'a table on its own changed its chair order in 3D');
  assert.deepEqual(
    walk.map(key),
    unitChairs(stored, (m) => m.pose).map((c) => `${c.table.table_id}#${c.seat}`),
    'the 3D room numbers a serpentine other than the plan does',
  );
  // A guest at the last chair of a middle piece: their +1's chair is the first chair of the NEXT piece, not a chair on their own.
  const k = walk.findIndex((c, i) => i > 0 && i < walk.length - 1 && walk[i + 1]!.tableId !== c.tableId);
  const guest = walk[k]!;
  const taken = new Set([key(guest), key(walk[k - 1]!)]);
  const plusOne = nearestFreeAlong(walk, guest, (c) => !taken.has(key(c)))!;
  assert.equal(key(plusOne), key(walk[k + 1]!), 'the +1 is not the next chair along the table');
  assert.notEqual(plusOne.tableId, guest.tableId, 'the +1 stayed on the guest’s own piece');

  const src = read('app/dashboard/[eventId]/seating/lab/_components/seating-lab-3d.tsx');
  assert.match(src, /const unitWalks = useMemo\(\(\) => roomUnitWalks\(tables, room\)/);
  assert.match(src, /nearestFreeAlong\(walk, \{ tableId: s\.tableId, seat: s\.seatNumber \}/);
});

test('2 · the chair editor names a chair by its number on the whole table — a removed chair by the number it comes back as', () => {
  const { stored } = serpentine();
  const walk = unitChairs(stored, (m) => m.pose);
  walk.forEach((c, i) => assert.equal(chairNumberOf(stored, (m) => m.pose, c.table.table_id, c.seat), i, `chair ${i + 1} is named otherwise`));
  // Take one chair away: it says the number it had (and gets back), the chairs after it step down by one.
  const gone = walk[7]!;
  const less = stored.map((p) => (p.table_id === gone.table.table_id ? { ...p, removed_seats: [gone.seat] } : p));
  assert.equal(chairNumberOf(less, (m) => m.pose, gone.table.table_id, gone.seat), 7, 'a removed chair is not named by the number it comes back as');
  assert.equal(chairNumberOf(less, (m) => m.pose, walk[8]!.table.table_id, walk[8]!.seat), 7, 'the chair after a removed one does not step down');
  assert.equal(chairNumberOf(stored, (m) => m.pose, 'p0', 99), null);

  const ed = read(EDITOR);
  assert.match(ed, /const editChairNo = \(tableId: string, seat: number\): number => \{[\s\S]{0,200}?if \(!u \|\| u\.members\.length < 2\) return seat;[\s\S]{0,80}?chairNumberOf\(u\.members, metrePoseOf, tableId, seat\)/);
  for (const words of ['Restore seat', 'Empty seat', 'Delete seat']) {
    assert.match(ed, new RegExp(`aria-label=\\{\`${words} \\$\\{formatCount\\(editChairNo\\(t\\.table_id, i\\) \\+ 1\\)\\}\`\\}`), `“${words} n” still names the piece’s own chair`);
  }
  assert.doesNotMatch(ed, /Chair \$\{formatCount\(seatNumber \+ 1\)\}/, '“Chair n taken away” still names the piece’s own chair');
  assert.doesNotMatch(ed, /seatStepWords\(seatNotice\.seat,/, '“Chair n removed” still names the piece’s own chair');
});

test('3 · a party seated from the bar fills the table in walking order, together, across its pieces', () => {
  const { stored } = serpentine();
  const walk = unitChairs(stored, (m) => m.pose);
  // Chairs 1–3 and 5 are taken: a party of three sits at 6, 7, 8 (together), not at 4 + 6 + 7.
  const taken = new Set([0, 1, 2, 4].map((i) => `${walk[i]!.table.table_id}#${walk[i]!.seat}`));
  const free = (c: (typeof walk)[number]) => !taken.has(`${c.table.table_id}#${c.seat}`);
  assert.deepEqual(partyChairs(walk, 3, free), walk.slice(5, 8));
  // A run of 6 crosses a piece's end onto the next piece (5 chairs a piece).
  const run = partyChairs(walk, 6, free);
  assert.deepEqual(run, walk.slice(5, 11));
  assert.ok(new Set(run.map((c) => c.table.table_id)).size > 1, 'a party never crosses onto the next piece');
  // No run that long: the first free chairs in walking order.
  assert.deepEqual(partyChairs(walk, 18, free).length, 16);

  const ed = read(EDITOR);
  assert.match(ed, /const roomIn = \(u: TableDisplayUnit\) => \(\{ free: freeChairsOf\(u\) \}\);/);
  assert.doesNotMatch(ed, /sort\(\(a, b\) => b\.free\.length - a\.free\.length\)/, 'the bar still picks the piece with the most free chairs');
  assert.match(ed, /const seats = partyChairs\(unitChairsSat\(barUnit\), party\.length, \(c\) => c\.guest === null\);/);
  assert.match(ed, /queuePartyAt\(barUnit, party, seats\.map/);
});

test('4 · the blank sheet marks each serpentine’s ends with "1" and its last number, read like its lines', () => {
  const room = roomBoxM(SAMPLE_FLOOR);
  const model = seatPlanPrintModel({ tables: SAMPLE_TABLES, assignments: SAMPLE_ASSIGNMENTS, guests: SAMPLE_GUESTS, coupleRoles: new Set(['bride', 'groom']), room });
  const drawn = blankSeatingRoom({ tables: SAMPLE_TABLES, floorPlan: SAMPLE_FLOOR, model });
  const ends = drawn.ends ?? [];
  const serps = model.units.filter((u) => u.shape === 'serpentine');
  assert.equal(serps.length, 2);
  assert.equal(ends.length, serps.length * 2, 'a serpentine’s ends are not both marked');
  assert.deepEqual(ends.map((e) => e.text), serps.flatMap((u) => ['1', String(u.roster.length)]));
  // Each mark stands beside the chair the reader calls 1 (or N): nearer it than any other chair of the table.
  for (const u of serps) {
    const members = u.tableIds.map((id) => SAMPLE_TABLES.find((t) => t.table_id === id)!) as EventTableRow[];
    const byId = new Map(members.map((m) => [m.table_id, m]));
    const rot = (m: EventTableRow) => m.rotation_deg || 0;
    const place = (m: EventTableRow, seat: number) => {
      const q = tableGeometry('serpentine', m.capacity, true, 'one').seats[seat]!;
      const r = rotatePoint(q, rot(m));
      return { x: (Number(m.x_pos) / 100) * room.w + r.x * M_PER_PX, y: (Number(m.y_pos) / 100) * room.d + r.y * M_PER_PX };
    };
    const walk = unitChairs(members, (m) => ({ x: (Number(m.x_pos) / 100) * room.w, y: (Number(m.y_pos) / 100) * room.d, rot: rot(m), scale: M_PER_PX }));
    const all = walk.map((c) => place(byId.get(c.table.table_id)!, c.seat));
    const mine = ends.slice(serps.indexOf(u) * 2, serps.indexOf(u) * 2 + 2);
    const nearestTo = (p: { x: number; y: number }) => all.reduce((b, q, i) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(all[b]!.x - p.x, all[b]!.y - p.y) ? i : b), 0);
    assert.equal(nearestTo(mine[0]!), 0, `${u.label}: "1" is not beside chair 1`);
    assert.equal(nearestTo(mine[1]!), walk.length - 1, `${u.label}: "${walk.length}" is not beside the last chair`);
  }
  // A plan of round tables marks nothing.
  const rounds = SAMPLE_TABLES.filter((t) => t.table_type !== 'serpentine');
  const roundModel = seatPlanPrintModel({ tables: rounds, assignments: [], guests: [], coupleRoles: new Set(), room });
  assert.deepEqual(blankSeatingRoom({ tables: rounds, floorPlan: SAMPLE_FLOOR, model: roundModel }).ends, []);

  const route = read('app/dashboard/[eventId]/seating/print/route.ts');
  assert.match(route, /seatPlanPrintModel\(\{\s*tables: bTables,[\s\S]{0,400}?room: roomBoxM\(bFloor\.plan\),\s*\}\);/, 'the blank sheet’s lines are not read in walking order');
});
