/**
 * 🪑 /dev/guest-venue-lab — the GUESTS' own 3D venue (`/[slug]/venue`, `GuestVenueLoader` → `guest-venue-3d.tsx`) on the
 * joined-tables lab's room (`lab-seat-joins-room.ts`: a set of 3 long tables, a serpentine, a round table), with NO
 * database: the scene is built here the way `public_venue_scene` answers it, then the serpentine's side is joined in
 * through the SHIPPED pure join (`joinSerpentineSides`, what `withSerpentineSides` runs on the page). `?sides=one` for
 * one side, `?serpseats=` for its seats. View-only, like the real room. 404 in production.
 */
import { notFound } from 'next/navigation';
import { GuestVenueLoader } from '@/app/[slug]/venue/_components/guest-venue-loader';
import type { VenueScene } from '@/app/[slug]/venue/_components/guest-venue-3d';
import { joinSerpentineSides } from '@/lib/seating-3d';
import { labJoinsRoom } from '../guests-lab/lab-seat-joins-room';

export default async function GuestVenueLabPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  const sides = sp.sides === 'one' ? 'one' : 'both';
  const seats = Number(typeof sp.serpseats === 'string' ? sp.serpseats : 13) || 13;
  const { tables, guests } = labJoinsRoom({ serpSeats: seats, bend: 'curve', sides });
  const byTable = new Map<string, number[]>();
  for (const g of guests) if (g.seated_table_id && g.seat_number !== null) byTable.set(g.seated_table_id, [...(byTable.get(g.seated_table_id) ?? []), g.seat_number]);
  const pub = (id: string) => tables.find((t) => t.table_id === id)!.public_id;
  const you = guests.find((g) => g.seated_table_id === 'lab-s-1') ?? null;
  const published: VenueScene = {
    published: true,
    floor: {
      venueWidthM: 24,
      venueLengthM: 18,
      stage: { xPct: 50, yPct: 6, wPct: 26, hPct: 7 },
      entrance: { enabled: true, xPct: 50, yPct: 96 },
      dance: { enabled: false, xPct: 50, yPct: 50, wPct: 0, hPct: 0 },
    },
    // What the RPC sends today: no side.
    tables: tables.map((t) => ({
      id: t.public_id,
      type: t.table_type,
      capacity: t.capacity,
      xPct: t.x_pos ?? 50,
      yPct: t.y_pos ?? 50,
      rotationDeg: t.rotation_deg ?? 0,
      removedSeats: t.removed_seats ?? [],
      linkGroupId: t.link_group_id ?? null,
    })),
    objects: [],
    occupancy: [...byTable].map(([id, s]) => ({ table: pub(id), seats: s })),
    you: you ? { table: pub(you.seated_table_id!), tableName: 'Table 2', seatNumber: you.seat_number ?? 0, tablemates: [] } : null,
  };
  const scene = joinSerpentineSides(published, tables.map((t) => ({ public_id: t.public_id, serpentine_sides: t.serpentine_sides ?? 'one' })));
  return (
    <main className="min-h-screen bg-ink p-2">
      <GuestVenueLoader scene={scene} />
    </main>
  );
}
