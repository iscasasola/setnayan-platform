import { SeatingLabLoader } from '@/app/dashboard/[eventId]/seating/lab/_components/seating-lab-loader';
import { defaultPriorityOrder } from '@/lib/seating';
import { shapeHintFor, type Lab3DGuest, type Lab3DTable } from '@/lib/seating-3d';
import { defaultTablePosition } from '@/lib/seat-plan-engine/geometry';
import type { EventTableRow } from '@/lib/seating';

/** 🪑 Seat plan 2b: the room drawn from the lab PLAN's own tables and seats (`?…&gview=seats`), so "See it in 3D" at a
 *  table stands at that table. Sample data only — the same fixture the 2D plan and the list draw. */
export type LabRoomPlan = {
  tables: readonly EventTableRow[];
  guests: ReadonlyArray<{ guest_id: string; name: string; seated_table_id: string | null; seat_number: number | null; rsvp_status: string }>;
};

function planRoom(plan: LabRoomPlan): { tables: Lab3DTable[]; guests: Lab3DGuest[] } {
  const n = plan.tables.length;
  const tables: Lab3DTable[] = plan.tables.map((t, i) => {
    const d = defaultTablePosition(i, n, false);
    return {
      id: t.table_id,
      label: t.table_label,
      type: t.table_type,
      shape: shapeHintFor(t.table_type),
      capacity: t.capacity,
      removedSeats: t.removed_seats ?? [],
      xPct: t.x_pos ?? d.x,
      yPct: t.y_pos ?? d.y,
      rotationDeg: t.rotation_deg ?? 0,
      linkGroupId: t.link_group_id ?? null,
    };
  });
  const guests: Lab3DGuest[] = plan.guests.map((g, i) => ({
    id: g.guest_id,
    name: g.name,
    seatedTableId: g.seated_table_id,
    seatNumber: g.seat_number,
    tier: (((i % 4) + 1) as 1 | 2 | 3 | 4),
    seatingPriority: null,
    groupId: null,
    rsvp: g.rsvp_status === 'pending' ? 'pending' : 'attending',
    side: (['bride', 'groom', 'both'] as const)[i % 3]!,
    plusOneAllowed: false,
    plusOneOfGuestId: null,
    photoUrl: null,
    attire: i % 2 ? 'suit' : 'gown',
    outfit: null,
    attireColor: null,
    mealChosen: i % 2 === 0,
  }));
  return { tables, guests };
}

/**
 * 🧊 THE LAB'S 3D ROOM — the SHIPPED room (`SeatingLabLoader` → `seating-lab-3d.tsx`), drawn where Guests › Seats › 3D
 * draws it, on SYNTHETIC data with no database. `&big=1` is the 25-table / 230-guest plan the phone budget is measured
 * on (the size of the event that crashed the iPhone app, 2026-10-29) — never a real event's names or plan. Without it,
 * the four lab tables.
 *
 * Saves go nowhere real: the room's lock and writes are server actions, and the fixture event id fails their host fence.
 */

const FIRST = ['Ana', 'Ben', 'Carla', 'Dino', 'Ela', 'Fe', 'Gino', 'Hana', 'Ivo', 'Jo', 'Kat', 'Lito', 'Mia', 'Nico', 'Ona'];
const LAST = ['Reyes', 'Santos', 'Cruz', 'Bautista', 'Garcia', 'Lim', 'Tan', 'Ramos', 'Dizon', 'Flores', 'Aquino'];

function labRoom(big: boolean): { tables: Lab3DTable[]; guests: Lab3DGuest[] } {
  const cols = big ? 5 : 2;
  const rows = big ? 5 : 2;
  const tables: Lab3DTable[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      tables.push({
        id: `lab-3d-t${i}`,
        label: `Table ${i + 1}`,
        type: 'round_10',
        shape: 'round',
        capacity: 10,
        removedSeats: [],
        xPct: 14 + (72 * c) / Math.max(1, cols - 1),
        yPct: 24 + (60 * r) / Math.max(1, rows - 1),
        rotationDeg: 0,
        linkGroupId: null,
      });
    }
  }
  const count = big ? 230 : 30;
  const guests: Lab3DGuest[] = Array.from({ length: count }, (_, i) => {
    const t = tables[i % tables.length]!;
    const seatNumber = Math.floor(i / tables.length) + 1;
    const seated = seatNumber <= t.capacity;
    const side = (['bride', 'groom', 'both'] as const)[i % 3]!;
    return {
      id: `lab-3d-g${i}`,
      name: `${FIRST[i % FIRST.length]} ${LAST[i % LAST.length]}`,
      seatedTableId: seated ? t.id : null,
      seatNumber: seated ? seatNumber : null,
      tier: (((i % 4) + 1) as 1 | 2 | 3 | 4),
      seatingPriority: null,
      groupId: null,
      rsvp: i % 7 === 0 ? 'pending' : 'attending',
      side,
      plusOneAllowed: false,
      plusOneOfGuestId: null,
      photoUrl: null,
      attire: i % 2 ? 'suit' : 'gown',
      outfit: null,
      attireColor: null,
      mealChosen: i % 2 === 0,
    };
  });
  return { tables, guests };
}

export function LabRoom3D({ big, plan }: { big: boolean; plan?: LabRoomPlan }) {
  const { tables, guests } = plan && !big ? planRoom(plan) : labRoom(big);
  return (
    <section className="relative h-full">
      <SeatingLabLoader
        eventId="S89E-LABGUESTS1"
        inMaker
        ghostBooths={[]}
        ghostBoothsEnabled={false}
        tables={tables}
        floor={{
          venueWidthM: big ? 30 : 24,
          venueLengthM: big ? 26 : 18,
          stage: { xPct: 50, yPct: 6, wPct: 24, hPct: 7 },
          entrance: { enabled: true, xPct: 50, yPct: 96, kind: 'door', depthM: 3 },
          dance: { enabled: false, xPct: 50, yPct: 55, wPct: 22, hPct: 18 },
          published: false,
        }}
        guests={guests}
        rolePalette={{}}
        receptionDesign={{}}
        styleFamily={null}
        venueSetting="banquet_hall"
        monogram={null}
        animatedMonogram={false}
        me={{ id: 'lab-user', name: 'Maria' }}
        keepApart={[]}
        priorityOrder={defaultPriorityOrder()}
        roleSetKey="wedding"
        groups={[]}
        floorExtras={{
          serviceEntranceEnabled: false,
          serviceEntranceX: 97,
          serviceEntranceY: 50,
          cocktailEnabled: false,
          cocktailX: 50,
          cocktailY: 40,
          cocktailW: 30,
          cocktailH: 22,
          cocktailLabel: null,
          cocktailVendorEdit: true,
          cocktailLinked: true,
        }}
        sceneObjects={[]}
        booths={[]}
        signs={[]}
      />
    </section>
  );
}
