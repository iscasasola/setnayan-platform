import type { SeatingGuest } from '@/app/dashboard/[eventId]/seating/_components/seating-editor';
import { legalJoinPoseM, metricPoseM, metricScale, type EventTableRow } from '@/lib/seating';
import { evenSeats, serpentineChainPoses, serpentinePiecesFor, setMemberChairs, worldToPctM, type SerpentineBend, type SerpentineSides } from '@/lib/seat-plan-engine';

/**
 * 🧪 `&joins=1` — the room the joined-tables lab draws (`lab-seat-joins.tsx`): "Table 1", three long tables joined end
 * to end with 20 seats (7 · 7 · 6), 14 seated; "Table 2", a serpentine of `&serpseats=` seats laid as a Curve or an
 * S-curve (`&bend=s`), one side or both (`&sides=both`), full; "Table 3", a round table; and four people still to seat.
 * Plain data (the server page builds it); lab data only.
 */
export const LAB_JOINS_ROOM = { w: 24, d: 18 } as const;

const pct = (x: number, z: number) => worldToPctM(x, z, LAB_JOINS_ROOM);

function joinedSet(): EventTableRow[] {
  const shares = evenSeats(20, 3);
  const base = { table_type: 'long_banquet_8' as const, capacity: 8, rotation_deg: 0 };
  const poses: Array<{ x: number; y: number; rot: number }> = [{ x: -5.5, y: -4.2, rot: 0 }];
  for (let i = 1; i < 3; i++) {
    const prev = poses[i - 1]!;
    const anchor = { ...metricPoseM(base, 0, 0, LAB_JOINS_ROOM), ...prev };
    const mover = { ...anchor, x: prev.x + 2.6 };
    poses.push(legalJoinPoseM(anchor, mover) ?? mover);
  }
  const chairs = setMemberChairs(poses.map((_, i) => ({ table_id: `lab-j-${i}`, ...base })), shares)!;
  return poses.map((p, i) => {
    const at = pct(p.x, p.y);
    return {
      table_id: `lab-j-${i}`,
      public_id: `S89T-LABJOIN0${i}`,
      event_id: 'lab',
      table_label: 'Table 1',
      table_type: 'long_banquet_8',
      capacity: chairs[i]!.capacity,
      removed_seats: chairs[i]!.removed_seats,
      sort_order: i,
      x_pos: at.xPct,
      y_pos: at.yPct,
      rotation_deg: Math.round(p.rot),
      link_group_id: 'lab-set-1',
      link_group_label: 'Table 1',
    };
  });
}

function serpentine(seats: number, bend: SerpentineBend, sides: SerpentineSides): EventTableRow[] {
  const n = serpentinePiecesFor(seats, sides);
  const shares = evenSeats(seats, n);
  const scale = metricScale('serpentine', 5);
  const poses = serpentineChainPoses({ x: -6.5, y: 3.2, rot: 0, scale }, n, bend);
  return poses.map((p, i) => {
    const at = pct(p.x, p.y);
    return {
      table_id: `lab-s-${i}`,
      public_id: `S89T-LABSERP0${i}`,
      event_id: 'lab',
      table_label: 'Table 2',
      table_type: 'serpentine',
      capacity: shares[i]!,
      removed_seats: [],
      sort_order: 3 + i,
      x_pos: at.xPct,
      y_pos: at.yPct,
      rotation_deg: Math.round(p.rot),
      serpentine_sides: sides,
      link_group_id: n > 1 ? 'lab-serp-2' : null,
      link_group_label: n > 1 ? 'Table 2' : null,
    };
  });
}

const FIRST = ['Ana', 'Ben', 'Cora', 'Dan', 'Ela', 'Fel', 'Gina', 'Hugo', 'Ivy', 'Jon', 'Kai', 'Lea', 'Mio', 'Noel', 'Oli', 'Pia', 'Quin', 'Rae', 'Sol', 'Tess', 'Uri', 'Vic', 'Wen', 'Xia', 'Yul', 'Zed', 'Ama', 'Bea', 'Cal', 'Dee'];

export function labJoinsRoom(opts: { serpSeats: number; bend: SerpentineBend; sides: SerpentineSides }): { tables: EventTableRow[]; guests: SeatingGuest[] } {
  const set = joinedSet();
  const serp = serpentine(Math.max(1, Math.min(20, opts.serpSeats)), opts.bend, opts.sides);
  const round = pct(6.5, -1);
  const tables: EventTableRow[] = [
    ...set,
    ...serp,
    { table_id: 'lab-r-0', public_id: 'S89T-LABROUND0', event_id: 'lab', table_label: 'Table 3', table_type: 'round_10', capacity: 10, removed_seats: [], sort_order: 9, x_pos: round.xPct, y_pos: round.yPct, rotation_deg: 0 },
  ];
  // Who sits where: 14 at the joined set (its first chairs), the serpentine full, 6 at the round table, the rest to seat.
  const spots: Array<{ table_id: string; seat: number } | null> = [];
  for (const t of set) for (let s = 0; s < t.capacity - (t.removed_seats?.length ?? 0) && spots.length < 14; s++) spots.push({ table_id: t.table_id, seat: s });
  for (const t of serp) for (let s = 0; s < t.capacity; s++) spots.push({ table_id: t.table_id, seat: s });
  for (let s = 0; s < 6; s++) spots.push({ table_id: 'lab-r-0', seat: s });
  for (let k = 0; k < 4; k++) spots.push(null);
  const guests: SeatingGuest[] = spots.map((at, i) => {
    const first = FIRST[i % FIRST.length]!;
    return {
      guest_id: `lab-jg-${i}`,
      name: `${first} ${i < FIRST.length ? 'Reyes' : 'Cruz'}`,
      initials: `${first[0]}${i < FIRST.length ? 'R' : 'C'}`,
      photo_url: null,
      side: i % 2 ? 'groom' : 'bride',
      group_id: null,
      rsvp_status: 'attending',
      seated_table_id: at?.table_id ?? null,
      seat_number: at?.seat ?? null,
      seat_locked: false,
      seat_placed_by: at ? 'couple' : null,
      seat_placed_at: null,
      role: 'guest',
      group_category: 'friend',
      meal_preference: null,
      dietary_restrictions: null,
      seating_priority: null,
    };
  });
  return { tables, guests };
}

