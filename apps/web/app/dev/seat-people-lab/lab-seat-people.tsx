'use client';

/**
 * lab-seat-people.tsx — `/dev/seat-people-lab`: the REAL `SeatList` on fixture tables, so the People step's table sheet
 * (search anyone · Move here · Group / Role · Seat all here) can be pressed and photographed without the database (the
 * editor's own lock needs it). A drop or a Seat all moves guests in memory with the same unit rule the cards draw
 * (`cardUnits`); the line it would say is shown at the foot. Nothing is written.
 */

import { useState } from 'react';
import { SeatList, type SeatListGuest, type SeatListUnit } from '@/app/dashboard/[eventId]/seating/_components/seat-list';
import { cardUnits, seatAllDoneWords, type SeatDropTarget } from '@/lib/seat-list-drop';

type LabGuest = SeatListGuest & { table: string | null };

const NAMES = [
  ['Lourdes Bautista', 'Principal sponsors', 'Principal Sponsor (Ninang)'],
  ['Ramon Aquino', 'Principal sponsors', 'Principal Sponsor (Ninong)'],
  ['Teresita Cruz', 'Principal sponsors', 'Principal Sponsor (Ninang)'],
  ['Eduardo Santos', 'Principal sponsors', 'Principal Sponsor (Ninong)'],
  ['Ana Reyes', 'Bride’s family', 'Bride’s Parents'],
  ['Carlos Reyes', 'Bride’s family', 'Guest'],
  ['Josefina Reyes', 'Bride’s family', 'Guest'],
  ['Miguel Dizon', 'Groom’s family', 'Groom’s Parents'],
  ['Patricia Dizon', 'Groom’s family', 'Guest'],
  ['Bianca Lim', 'College friends', 'Bridesmaid'],
  ['Gabriel Castillo', 'College friends', 'Groomsman'],
  ['Katrina Villanueva', 'College friends', 'Guest'],
  ['Paolo Mendoza', 'College friends', 'Guest'],
  ['Isabel Navarro', 'Office', 'Guest'],
  ['Marco Ramos', 'Office', 'Guest'],
  ['Andrea Flores', 'Office', 'Guest'],
] as const;

const initials = (n: string) => n.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const START: LabGuest[] = [
  ...NAMES.map(([name, group, role], i) => ({
    id: `g${i}`,
    name,
    initials: initials(name),
    photo: null,
    side: (i % 3 === 0 ? 'bride' : i % 3 === 1 ? 'groom' : 'both') as SeatListGuest['side'],
    short: `${name.split(' ')[0]} ${name.split(' ')[1]![0]}.`,
    group,
    role,
    // Already seated: two of the bride's family at Table 1, Bianca at Table 2.
    table: i === 4 || i === 5 ? 't1' : i === 9 ? 't2' : null,
  })),
  // +1s come along with the guest who brings them.
  { id: 'p1', name: 'Rosa Bautista', initials: 'RB', photo: null, side: 'bride', plusOneOf: 'g0', group: 'Principal sponsors', role: '+1', table: null },
  { id: 'p2', name: 'Liza Santos', initials: 'LS', photo: null, side: 'groom', plusOneOf: 'g3', group: 'Principal sponsors', role: '+1', table: null },
  { id: 'p3', name: 'Nico Navarro', initials: 'NN', photo: null, side: 'both', plusOneOf: 'g13', group: 'Office', role: '+1', table: null },
];
const TABLES = [
  { key: 't1', label: 'Table 1', capacity: 8 },
  { key: 't2', label: 'Table 2', capacity: 10 },
  { key: 't3', label: 'Table 3', capacity: 6 },
];

export function LabSeatPeople() {
  const [guests, setGuests] = useState<LabGuest[]>(START);
  const [line, setLine] = useState<string | null>(null);
  const units: SeatListUnit[] = TABLES.map((t) => {
    const here = guests.filter((g) => g.table === t.key);
    const seats = Array.from({ length: t.capacity }, (_, seat) => ({ tableId: t.key, seat, n: seat + 1, guest: here[seat] ?? null }));
    return { key: t.key, label: t.label, capacity: t.capacity, seated: here.length, seats };
  });
  const unseated = guests.filter((g) => !g.table);
  const move = (ids: readonly string[], table: string) => setGuests((all) => all.map((g) => (ids.includes(g.id) ? { ...g, table } : g)));
  const onDrop = (id: string, target: SeatDropTarget) => {
    if (target.kind !== 'seat') return;
    const me = guests.find((g) => g.id === id);
    if (!me) return;
    const people = guests.filter((g) => g.table === me.table);
    const unit = cardUnits(people).find((u) => u.some((g) => g.id === id)) ?? [me];
    const label = TABLES.find((t) => t.key === target.tableId)?.label ?? '';
    move(unit.map((g) => g.id), target.tableId);
    setLine(`${me.name}${unit.length > 1 ? ` and ${unit.length - 1} more` : ''} → ${label} · Undo`);
  };
  return (
    <main className="relative mx-auto h-[100dvh] max-w-md bg-cream" data-lab-seat-people="">
      <SeatList
        units={units}
        seatedTotal={units.reduce((n, u) => n + u.seated, 0)}
        unseated={unseated}
        pickedId={null}
        canEdit
        open={new Set()}
        onToggle={() => {}}
        onOpenGuest={() => {}}
        onPick={() => {}}
        onRemove={(id) => setGuests((all) => all.map((g) => (g.id === id ? { ...g, table: null } : g)))}
        onSeatHere={() => {}}
        addMenu={() => null}
        headTools={() => null}
        renaming={() => null}
        tableTools={() => null}
        onDrop={onDrop}
        onSeatAll={(plan, table, left) => {
          for (const b of plan.byTable) move(b.units.flat(), b.tableId);
          setLine(`${seatAllDoneWords(plan.seated, table, left)} · Undo`);
        }}
      />
      {line ? (
        <p role="status" className="fixed inset-x-4 bottom-4 z-[200] rounded-full bg-ink px-4 py-2 text-sn-md text-cream" data-lab-line="">
          {line}
        </p>
      ) : null}
    </main>
  );
}
