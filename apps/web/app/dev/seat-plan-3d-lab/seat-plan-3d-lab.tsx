'use client';

/**
 * The seat plan 3D lab (see page.lab.tsx): the drawing's room through the shipped room, and the look sheet. Sample data
 * only (labs may: design-and-wiring D17) — names from the drawing, looks seeded so the shots are the same every run.
 */
import { useEffect, useMemo, useState } from 'react';
import { Shirt } from 'lucide-react';
import { SeatingLabLoader } from '@/app/dashboard/[eventId]/seating/lab/_components/seating-lab-loader';
import { SeatLookSheet } from '@/app/[slug]/_components/seat-look-sheet';
import { ActionButton } from '@/components/action-button';
import { defaultPriorityOrder } from '@/lib/seating';
import type { Lab3DGuest, Lab3DTable, ShapeHint } from '@/lib/seating-3d';
import {
  SEAT_HAIRS,
  SEAT_ROLES,
  SEAT_SKIN_UNDERTONES,
  allowedOutfits,
  bangsOf,
  coloursFor,
  defaultSeatLook,
  hairSetOf,
  seatLookWords,
  type SeatDressCode,
  type SeatLook,
  type SeatLookRole,
} from '@/lib/seat-plan-look';
import { rng } from '@/lib/seat-plan-carmina/materials';

const ROOM_M = 16;
/** The drawing's `ROOM` (metres from the room centre) in the shipped shapes (a square table has no 3D shape yet: round 8). */
const ROOM: Array<{ shape: ShapeHint; cap: number; x: number; z: number; yaw?: number; roles: SeatLookRole[] }> = [
  { shape: 'family_head', cap: 6, x: 0, z: -6.3, roles: ['ninong', 'ninang', 'bride', 'groom', 'ninong', 'ninang'] },
  { shape: 'round', cap: 10, x: -4.4, z: -3.2, roles: ['ninang', 'ninong'] },
  { shape: 'round', cap: 10, x: 0, z: -3.2, roles: ['bridesmaid', 'groomsman'] },
  { shape: 'round', cap: 10, x: 4.4, z: -3.2, roles: ['ninang', 'ninong'] },
  { shape: 'round', cap: 10, x: -4.4, z: 1.0, roles: ['guestw', 'guestm'] },
  { shape: 'round', cap: 8, x: 0, z: 1.1, roles: ['flowergirl', 'ringbearer'] },
  { shape: 'round', cap: 10, x: 4.4, z: 1.0, roles: ['guestw', 'guestm'] },
  { shape: 'long_banquet', cap: 8, x: -5.6, z: 5.2, yaw: 90, roles: ['guestw', 'guestm'] },
  { shape: 'serpentine', cap: 5, x: -0.4, z: 5.4, roles: ['guestw', 'guestm'] },
  { shape: 'round', cap: 10, x: 5.4, z: 5.6, roles: ['guestw', 'guestm'] },
];
/** The couple's dress code in the drawing: guests in formal wear. */
const CODE: Partial<Record<SeatLookRole, SeatDressCode & { label: string }>> = {
  guestw: { style: 'long_gown', colours: null, label: 'Long gown' },
  guestm: { style: 'barong_tagalog', colours: null, label: 'Barong' },
};
const NAMES = ['Ana', 'Miguel', 'Linda', 'Ramon', 'Bea', 'Paolo', 'Sofia', 'Lucas', 'Carla', 'Jun', 'Ela', 'Gino', 'Hana', 'Ivo', 'Kat', 'Lito', 'Mia', 'Nico'];

/** A seeded look (70 % have picked), as the drawing's `randomLook`. */
function seededLook(role: SeatLookRole, seed: number): SeatLook {
  const r = rng(seed), code = CODE[role] ?? null;
  if (r() >= 0.7) return defaultSeatLook(role, code);
  const outs = allowedOutfits(role, code), o = outs[(r() * outs.length) | 0]!, cs = coloursFor(o, code);
  const hairs: readonly string[] = SEAT_HAIRS[hairSetOf(role)];
  const b = bangsOf(role);
  return {
    role,
    outfit: o.key,
    colour: cs[(r() * cs.length) | 0]!,
    skin: { u: SEAT_SKIN_UNDERTONES[(r() * 4) | 0]!, d: (r() * 10) | 0 },
    hair: hairs[(r() * hairs.length) | 0]!,
    bangs: r() < 0.35 ? b[1 + ((r() * 2) | 0)]![0] : b[0]![0],
    picked: true,
  };
}

function labRoom(big: boolean) {
  const room = big
    ? Array.from({ length: 25 }, (_, i) => ({ shape: 'round' as ShapeHint, cap: 10, x: -12 + (i % 5) * 6, z: -11 + Math.floor(i / 5) * 5.4, roles: ['guestw', 'guestm'] as SeatLookRole[] }))
    : ROOM;
  const size = big ? 30 : ROOM_M;
  const tables: Lab3DTable[] = room.map((t, i) => ({
    id: `lab-c-t${i}`,
    label: i === 0 && !big ? 'Head table' : `Table ${i}`,
    type: t.shape === 'round' ? 'round_10' : t.shape,
    shape: t.shape,
    capacity: t.cap,
    removedSeats: [],
    xPct: (t.x / size + 0.5) * 100,
    yPct: (t.z / size + 0.5) * 100,
    rotationDeg: Number(('yaw' in t ? t.yaw : 0) ?? 0),
    linkGroupId: null,
  }));
  const guests: Lab3DGuest[] = [];
  const looks: Record<string, SeatLook> = {};
  room.forEach((t, ti) => {
    for (let s = 0; s < t.cap; s++) {
      const role = t.roles[s % t.roles.length]!, id = `lab-c-g${ti}-${s}`, n = guests.length;
      guests.push({
        id,
        name: NAMES[n % NAMES.length]!,
        seatedTableId: tables[ti]!.id,
        seatNumber: s,
        tier: 4,
        seatingPriority: null,
        groupId: null,
        rsvp: 'attending',
        side: (['bride', 'groom', 'both'] as const)[n % 3]!,
        plusOneAllowed: false,
        plusOneOfGuestId: null,
        photoUrl: null,
        attire: SEAT_ROLES[role].fig === 'female' ? 'gown' : 'suit',
        outfit: null,
        attireColor: null,
        mealChosen: false,
      });
      looks[id] = seededLook(role, 1000 + ti * 37 + s * 7);
    }
  });
  return { tables, guests, looks, size };
}

/** Carla (a guest at Table 4) hasn't picked yet: the drawing's own "Choose your look" guest. */
const YOU = 'lab-c-g4-0';

export function SeatPlan3dLab({ big, dark }: { big: boolean; dark: boolean }) {
  useEffect(() => {
    if (!dark) return;
    // the theme provider repaints after this page mounts (a /dev route is never dark by its rule): keep it on
    const el = document.documentElement, on = () => { if (!el.classList.contains('dark')) el.classList.add('dark'); };
    on();
    const mo = new MutationObserver(on);
    mo.observe(el, { attributes: true, attributeFilter: ['class'] });
    return () => { mo.disconnect(); el.classList.remove('dark'); };
  }, [dark]);
  const base = useMemo(() => labRoom(big), [big]);
  const [looks, setLooks] = useState<Record<string, SeatLook>>(() => ({ ...base.looks, [YOU]: defaultSeatLook('guestw', CODE.guestw) }));
  const [open, setOpen] = useState(false);
  const you = looks[YOU]!;
  return (
    <main className="flex h-dvh flex-col bg-page">
      <div className="flex items-center gap-3 border-b border-ink/10 px-4 py-2">
        <div className="min-w-0 flex-1">
          <p className="text-sn-15 font-bold text-ink">Carla · Guest</p>
          <p className="truncate text-sn-13 text-ink/70" data-seat-look-words>{seatLookWords(you)}</p>
        </div>
        <ActionButton tone="brand" main icon={Shirt} label={you.picked ? 'Change your look' : 'Choose your look'} onClick={() => setOpen(true)} />
      </div>
      <section className="relative min-h-0 flex-1">
        <SeatingLabLoader
          eventId="S89E-LABSEAT3D1"
          inMaker
          ghostBooths={[]}
          ghostBoothsEnabled={false}
          tables={base.tables}
          floor={{
            venueWidthM: base.size,
            venueLengthM: base.size,
            stage: { xPct: 50, yPct: 3, wPct: 30, hPct: 6 },
            entrance: { enabled: true, xPct: 50, yPct: 98, kind: 'door', depthM: 3 },
            dance: { enabled: false, xPct: 50, yPct: 55, wPct: 22, hPct: 18 },
            published: false,
          }}
          guests={base.guests}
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
          seatLooks={looks}
        />
      </section>
      <SeatLookSheet
        open={open}
        look={you}
        code={CODE.guestw ?? null}
        codeLabel={CODE.guestw?.label ?? null}
        dark={dark}
        onCancel={() => setOpen(false)}
        onSave={(l) => {
          setLooks((m) => ({ ...m, [YOU]: l }));
          setOpen(false);
        }}
      />
    </main>
  );
}
