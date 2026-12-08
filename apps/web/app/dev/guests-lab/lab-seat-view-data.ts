import type { EventTableRow } from '@/lib/seating';
import type { Lab3DBooth } from '@/lib/seating-3d';

/** 🧪 `?part=seatview` fake room — four tables and one booked supplier's booth (lab data only). */
export const LAB_SEAT_TABLES: EventTableRow[] = [
  ['Sponsors', 'round_10', 30, 30],
  ['Family', 'round_10', 70, 30],
  ['Barkada', 'round_8', 30, 62],
  ['Choir', 'round_8', 70, 62],
].map(([label, type, x, y], i) => ({
  table_id: `lab-t-${i}`,
  public_id: `S89T-LAB000000${i}`,
  event_id: 'lab',
  table_label: label as string,
  table_type: type as EventTableRow['table_type'],
  capacity: type === 'round_10' ? 10 : 8,
  sort_order: i,
  x_pos: x as number,
  y_pos: y as number,
}));

export const LAB_SEAT_BOOTHS: Lab3DBooth[] = [
  {
    id: 'lab-booth-0',
    kind: 'live_cooking',
    label: 'Lechon station',
    xPct: 6,
    yPct: 62,
    offerings: 'Lechon de leche, carved at the station',
    cardItems: null,
    vendor: { name: 'Lab Lechon House', category: 'catering', logoUrl: null, tier: 'pro', slug: null, bookable: false, boothAddonActive: false },
  } as Lab3DBooth,
];


/** The lab's booked suppliers: the booth's supplier, plus one booked with no booth (it is still listed). */
export const LAB_SEAT_SUPPLIERS: string[] = ['Lab Lechon House', 'Lab Films'];

/**
 * 🧪 `?part=seatview` — a big event in a long hall (owner, 8 Dec 2026: "i think this is a wrong seat plan guide"): 30
 * tables in a 43 × 15 m ballroom, the stage at the front, two serpentine runs (each piece shows the run's one name),
 * the entrance at the back right and Mara at Table 8, front left. Lab data only.
 */
export const LAB_LONG_HALL_ROOM = { w: 43, d: 15, stage: { xPct: 50, yPct: 13, wPct: 18, hPct: 22 } } as const;
const LONG_HALL_ROWS: [label: string, type: EventTableRow['table_type'], capacity: number, x: number, y: number][] = [
  ['Sweetheart', 'sweetheart_2', 2, 50, 16],
  // Left block, three by three.
  ['Table 8', 'round_12', 12, 8, 22],
  ['Relatives', 'round_12', 12, 17, 22],
  ['Table 1', 'round_12', 12, 26, 22],
  ['Table 20', 'round_12', 12, 8, 48],
  ['Relatives 2', 'round_12', 12, 17, 48],
  ['Table 4', 'round_12', 12, 26, 48],
  ['Table 5', 'round_12', 12, 8, 74],
  ['Table 6', 'round_12', 12, 17, 74],
  ['Table 7', 'round_12', 12, 26, 74],
  // Right block.
  ['Sponsors', 'round_12', 12, 74, 22],
  ['Ninongs', 'round_12', 12, 83, 22],
  ['Ninangs', 'round_12', 12, 92, 22],
  ['Table 12', 'round_12', 12, 74, 48],
  ['Table 13', 'round_12', 12, 83, 48],
  ['Table 14', 'round_12', 12, 92, 48],
  ['Table 15', 'round_12', 12, 74, 74],
  ['Table 16', 'round_12', 12, 83, 74],
  ['Table 17', 'round_12', 12, 92, 74],
  // Middle, below the stage.
  ['Table 18', 'round_10', 10, 42, 50],
  ['Table 19', 'round_10', 10, 58, 50],
  ['Table 21', 'round_10', 10, 42, 75],
  ['Table 22', 'round_10', 10, 58, 75],
  ['Table 23', 'round_10', 10, 50, 89],
  // Two serpentine runs, three pieces each: one name per run.
  ['Friends', 'serpentine', 5, 34, 45],
  ['Friends', 'serpentine', 5, 34, 62],
  ['Friends', 'serpentine', 5, 34, 79],
  ['Officemates', 'serpentine', 5, 66, 45],
  ['Officemates', 'serpentine', 5, 66, 62],
  ['Officemates', 'serpentine', 5, 66, 79],
];
export const LAB_LONG_HALL_TABLES: EventTableRow[] = LONG_HALL_ROWS.map(([label, type, capacity, x, y], i) => ({
  table_id: `lab-h-${i}`,
  public_id: `S89T-LABH${String(i).padStart(6, '0')}`,
  event_id: 'lab',
  table_label: label,
  table_type: type,
  capacity,
  sort_order: i,
  x_pos: x,
  y_pos: y,
}));
/** Mara's table (Table 8) and the door she walks in by (back right). */
export const LAB_LONG_HALL_TARGET = 'lab-h-1';
export const LAB_LONG_HALL_ENTRANCE = { x: 96, y: 94 };
