/**
 * lib/print-blank-seating.test-helper.ts — the drawing's sample plan (build-sessions/2026-12-15-blank-seating-sheet, "Isabel & Marco"):
 * two 20-seat serpentines (1A and 1B, four linked pieces each), the sweetheart table, and 25 round tables of 12, a few with guests
 * and one with a removed chair. SAMPLE DATA for the layout's tests and its rendered pictures — never read by the app.
 */
import { DEFAULT_FLOOR_PLAN, type EventTableRow, type FloorPlanRow } from '@/lib/seating';

const t = (over: Partial<EventTableRow> & Pick<EventTableRow, 'table_id' | 'table_label'>): EventTableRow => ({
  public_id: over.table_id,
  event_id: 'sample',
  table_type: 'round_12',
  capacity: 12,
  sort_order: 0,
  x_pos: 50,
  y_pos: 50,
  rotation_deg: 0,
  removed_seats: [],
  link_group_id: null,
  link_group_label: null,
  ...over,
});

const ROUNDS: Array<[string, number, number]> = [
  ['1', 10, 34], ['2', 20, 34], ['3', 80, 34], ['4', 90, 34],
  ['5', 10, 46], ['6', 20, 46], ['7', 80, 46], ['7A', 90, 46],
  ['8', 80, 58], ['9', 10, 58], ['10', 20, 58], ['11', 90, 58],
  ['12', 14, 72], ['12A', 32, 72], ['13', 50, 72], ['14', 68, 72], ['15', 86, 72],
  ['16', 14, 84], ['17', 32, 84], ['18', 50, 84], ['19', 68, 84], ['20', 86, 84],
  ['21', 32, 95], ['22', 50, 95], ['23', 68, 95],
];

const serp = (name: string, x: number): EventTableRow[] =>
  [0, 1, 2, 3].map((i) =>
    t({
      table_id: `serp-${name}-${i}`,
      table_label: `Table ${name}`,
      table_type: 'serpentine',
      capacity: 5,
      x_pos: x,
      y_pos: 36 + i * 8,
      rotation_deg: 90,
      link_group_id: `serp-${name}`,
      link_group_label: `Table ${name}`,
    }),
  );

export const SAMPLE_TABLES: EventTableRow[] = [
  ...serp('1A', 31),
  ...serp('1B', 69),
  t({ table_id: 'sw', table_label: 'Table S', table_type: 'sweetheart_2', capacity: 2, x_pos: 50, y_pos: 18 }),
  ...ROUNDS.map(([n, x, y]) => t({ table_id: `r${n}`, table_label: `Table ${n}`, x_pos: x, y_pos: y, removed_seats: n === '23' ? [11] : [] })),
].map((row, i) => ({ ...row, sort_order: i }));

export const SAMPLE_FLOOR: FloorPlanRow = {
  ...DEFAULT_FLOOR_PLAN,
  venue_width_m: 30,
  venue_length_m: 34,
  stage_x: 50,
  stage_y: 6,
  stage_w: 36,
  stage_h: 8,
  dance_enabled: true,
  dance_x: 50,
  dance_y: 48,
  dance_w: 26,
  dance_h: 30,
  entrance_enabled: true,
  entrance_x: 50,
  entrance_y: 100,
};

const FIRST = ['Maria', 'Jose', 'Carmela', 'Ramon', 'Teresita', 'Paolo', 'Angelica', 'Miguel', 'Cristina', 'Rafael', 'Lorna', 'Benjamin'];
const LAST = ['Santos', 'Reyes', 'Dizon', 'Villanueva', 'Bautista', 'Mendoza', 'Ramos', 'Aquino', 'Dela Cruz', 'Garcia', 'Pangilinan', 'Tolentino'];

/** Guests on a few tables (seat numbers left gaps), the couple at the sweetheart. */
export const SAMPLE_GUESTS: Array<{ guest_id: string; name: string; role: string; rsvp_status: string }> = [
  { guest_id: 'bride', name: 'Isabel Fernandez', role: 'bride', rsvp_status: 'attending' },
  { guest_id: 'groom', name: 'Marco Villareal', role: 'groom', rsvp_status: 'attending' },
  ...Array.from({ length: 40 }, (_, i) => ({ guest_id: `g${i}`, name: `${FIRST[i % 12]} ${LAST[(i * 5) % 12]}`, role: 'guest', rsvp_status: 'attending' })),
];

export const SAMPLE_ASSIGNMENTS: Array<{ table_id: string; guest_id: string; seat_number: number | null }> = [
  { table_id: 'sw', guest_id: 'bride', seat_number: 0 },
  { table_id: 'sw', guest_id: 'groom', seat_number: 1 },
  // 1A: seats 0–6 and 8 of the first two pieces, two on the last.
  ...[0, 1, 2, 3, 4].map((s, i) => ({ table_id: 'serp-1A-0', guest_id: `g${i}`, seat_number: s })),
  ...[0, 1, 3].map((s, i) => ({ table_id: 'serp-1A-1', guest_id: `g${5 + i}`, seat_number: s })),
  ...[2, 4].map((s, i) => ({ table_id: 'serp-1A-3', guest_id: `g${8 + i}`, seat_number: s })),
  // Table 1 full, Table 2 part full.
  ...Array.from({ length: 12 }, (_, s) => ({ table_id: 'r1', guest_id: `g${10 + s}`, seat_number: s })),
  ...[0, 1, 2, 3, 4, 5, 8, 9].map((s, i) => ({ table_id: 'r2', guest_id: `g${22 + i}`, seat_number: s })),
];
