import { sortTables, spreadForDisplay } from '@/lib/table-order';
import { labLaidOutTables, labVenuePartsFloor, type LabVenueParts } from './lab-venue-parts';
import { LabVenuePartsEditor } from './lab-venue-parts-editor';
import { DEFAULT_FLOOR_PLAN, computeAutoSeat, groupColorFor, type AutoSeatGuest, type EventTableRow, type FloorBoothRow, type VipPlusOneSeating } from '@/lib/seating';
import type { SeatingGuest } from '@/app/dashboard/[eventId]/seating/_components/seating-editor';
import { SeatingEditor } from '@/app/dashboard/[eventId]/seating/_components/seating-lazy';
import { LabSeatingWithDryRun } from './lab-dry-run';
import { arrangeView, type ArrangeView, type DryRunView } from '@/lib/seat-plan-api';
import { buildArrangePreview } from '@/lib/seat-plan-preview';
import { SeatPlanInGuests } from '@/app/dashboard/[eventId]/seating/_components/seat-plan-in-guests';
import { MarchMaker } from '@/app/dashboard/[eventId]/launch/_components/details-lazy';
import { labMarchSections } from '@/app/dev/details-lab/march-fixture';
import { parseSeatView } from '@/lib/guests-views';
import { LabRoom3D } from './lab-room-3d';
import { LabSeatFloor } from './lab-seat-floor';
import { LabSeatDone } from './lab-seat-done';
import { LabSeatJoins } from './lab-seat-joins';
import { labJoinsRoom } from './lab-seat-joins-room';
import type { ComponentProps } from 'react';

/**
 * 🗂 R4 · THE LAB'S GUESTS › SEATS AND GUESTS › MARCH — the SHIPPED makers, drawn the way `guests/page.tsx` draws them
 * (the seat plan's Guests shell, `SeatPlanInGuests` + `host: 'guests'`; the march maker over its tray slot), on fixture
 * data with no sign-in and no database. Saves go nowhere real: the seat plan's lock and writes are refused for the
 * fixture event (it says so), and the march is the maker's own `lab` mode (drawn, never sent).
 */

/* 🏪 One booth a (fake) booked supplier runs — a 2D tap on it opens the supplier card (owner 2026-11-01). Lab data only. */
const LAB_BOOTHS: FloorBoothRow[] = [
  {
    booth_id: 'lab-booth-0',
    event_id: 'lab',
    booth_type: 'live_cooking',
    label: 'Lechon station',
    x_pos: 6,
    y_pos: 62,
    sort_order: 0,
    zone: 'reception',
    event_vendor_id: 'lab-vendor-0',
    offerings: 'Lechon de leche, carved at the station',
    vendor: { vendor_name: 'Lab Lechon House', category: 'catering', logo_url: null, tier: 'pro', slug: null, bookable: false, boothAddonActive: false },
  },
];

const LAB_TABLES_SMALL: EventTableRow[] = [
  ['Sponsors', 'round_10', 30, 30],
  ['Family', 'round_10', 70, 30],
  ['Barkada', 'round_8', 30, 62],
  ['Choir', 'square', 70, 62], // ⬛ a Square (4–12, chairs on four sides) — seat plan Tables step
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
  rotation_deg: 0,
  removed_seats: [],
}));

/**
 * 🪑 `&cale=before|after` — a room shaped like the owner's own event (measured read-only 2026-11-01): Table 1…25, Tables
 * 1–3 tied at sort_order 0 and the rest out of label order, Tables 17 and 18 stored on one spot (100, 100), 13 and 14 on
 * the bottom edge. `before` = the rows as the database orders them (sort_order, then made); `after` = as the page now
 * hands them to the plan (`sortTables` + `spreadForDisplay`). Lab data only.
 */
function caleShapedTables(after: boolean): EventTableRow[] {
  const order = [0, 0, 0, ...Array.from({ length: 22 }, (_, i) => ((i * 7) % 22) + 1)];
  const rows: EventTableRow[] = Array.from({ length: 25 }, (_, i) => ({
    table_id: `lab-c-${String(i + 1).padStart(2, '0')}`,
    public_id: `S89T-LABC0000${i}`,
    event_id: 'lab',
    table_label: `Table ${i + 1}`,
    table_type: 'round_10' as EventTableRow['table_type'],
    capacity: 10,
    sort_order: order[i]!,
    x_pos: i === 16 || i === 17 ? 100 : i === 12 || i === 13 ? 30 + (i - 12) * 40 : 12 + (i % 5) * 19,
    y_pos: i === 16 || i === 17 ? 100 : i === 12 || i === 13 ? 100 : 18 + Math.floor(i / 5) * 17,
    rotation_deg: 0,
    removed_seats: [],
  }));
  // The database's order: sort_order, then when made (here: Tables 3, 2, 1 were made last-first).
  const db = [...rows].sort((a, b) => a.sort_order - b.sort_order || b.table_label.localeCompare(a.table_label));
  return after ? spreadForDisplay(sortTables(db)) : db;
}

/**
 * 🪑 `&cale=after&vip=none|beside|nearest` — seating slice B on the same cale-shaped room, SEATED BY THE SHIPPED
 * `computeAutoSeat`: ~230 synthetic guests in groups, with families, crews, sponsors (+ their spouses as +1s), and
 * Tables 2 and 3 marked VIP (`none` = no VIP table — the seater as it ran before VIP tables). Lab data only.
 */
type VipLab = 'none' | VipPlusOneSeating;
function vipLabRoom(mode: VipLab) {
  const tables = caleShapedTables(true).map((t) => ({ ...t, is_vip: mode !== 'none' && (t.table_label === 'Table 2' || t.table_label === 'Table 3') }));
  const people: AutoSeatGuest[] = [];
  const LAST = ['Reyes', 'Santos', 'Cruz', 'Bautista', 'Garcia', 'Mendoza', 'Torres', 'Flores', 'Ramos', 'Aquino'];
  const FIRST = ['Ana', 'Ben', 'Carla', 'Dino', 'Ella', 'Fe', 'Gino', 'Hana', 'Ivo', 'Jen', 'Kiko', 'Lia', 'Mon', 'Nina', 'Oscar', 'Pia'];
  let n = 0;
  const add = (over: Partial<AutoSeatGuest>): AutoSeatGuest => {
    const g = { guest_id: `lab-v-${String(n).padStart(3, '0')}`, role: 'guest', group_category: 'friends', rsvp_status: 'attending', plus_one_of_guest_id: null, last_name: LAST[n % LAST.length]!, first_name: FIRST[(n * 7) % FIRST.length]!, group_id: null, ...over } as AutoSeatGuest;
    n++;
    people.push(g);
    return g;
  };
  ['bride_parents', 'bride_parents', 'groom_parents', 'groom_parents', 'bride_immediate_family', 'groom_immediate_family'].forEach((role, i) =>
    add({ role, group_category: 'family', group_id: i % 2 ? 'lab-g-groomfam' : 'lab-g-bridefam' }),
  );
  ['maid_of_honor', 'best_man', 'bridesmaid', 'bridesmaid', 'groomsman', 'best_woman'].forEach((role, i) => add({ role, group_id: i % 2 ? 'lab-g-work' : 'lab-g-college' }));
  const sponsors = Array.from({ length: 8 }, (_, i) => add({ role: i % 2 ? 'principal_sponsor_ninang' : 'principal_sponsor_ninong', group_id: `lab-g-${i % 4}` }));
  sponsors.forEach((sp) => add({ group_id: sp.group_id, plus_one_of_guest_id: sp.guest_id, last_name: sp.last_name }));
  for (let grp = 0; grp < 20; grp++) {
    for (let k = 0; k < 8; k++) {
      const host = add({ group_id: `lab-g-${grp}` });
      if (k % 4 === 0) add({ group_id: `lab-g-${grp}`, plus_one_of_guest_id: host.guest_id, last_name: host.last_name });
    }
  }
  const rows = computeAutoSeat(tables, people, [], undefined, null, undefined, true, null, { vipPlusOnes: mode === 'nearest' ? 'nearest' : 'beside' });
  const at = new Map(rows.map((r) => [r.guest_id, r]));
  const groupIds = [...new Set(people.map((g) => g.group_id).filter((x): x is string => Boolean(x)))];
  const groups = groupIds.map((id, i) => ({ group_id: id, label: id.replace('lab-g-', 'Group '), color: groupColorFor(i), member_count: people.filter((g) => g.group_id === id).length }));
  const guests: SeatingGuest[] = people.map((g) => {
    const name = `${g.first_name} ${g.last_name}`;
    const r = at.get(g.guest_id);
    return {
      guest_id: g.guest_id,
      name,
      plus_one_of: g.plus_one_of_guest_id,
      initials: `${g.first_name[0]}${g.last_name[0]}`,
      photo_url: null,
      side: 'both',
      group_id: g.group_id,
      rsvp_status: g.rsvp_status,
      seated_table_id: r?.table_id ?? null,
      seat_number: r?.seat_number ?? null,
      seat_locked: false,
      seat_placed_by: r ? 'auto' : null,
      seat_placed_at: null,
      role: g.role,
      group_category: g.group_category,
      meal_preference: null,
      dietary_restrictions: null,
      seating_priority: null,
    };
  });
  return { tables, guests, groups };
}

export function LabSeats({ guests, seat, big = false, cale = null, vip = null, floor = null, check = null, kinds = false, arrange = null, couple = false, joins = null, parts = null, done = null }: { /** 🪑 `&seatdone=1|fail` — seat changes wait for Done, sent to the lab's own state (`lab-seat-done.tsx`); `fail` refuses a seat at Choir. */ done?: 'ok' | 'fail' | null; /** 🏛 `&parts=now|proposed` — the six venue parts on a Cale-Ice-like room (`lab-venue-parts.ts`). */ parts?: LabVenueParts | null; /** 🪑 `&joins=1` — a joined set of three tables and a serpentine (`&serpseats=` · `&bend=s` · `&sides=both`), written locally by the engine's own plan (`lab-seat-joins.tsx`). */ joins?: { serpSeats: number; bend: 'curve' | 's'; sides: 'one' | 'both'; room?: { w: number; d: number }; savedIn?: { w: number; d: number }; more?: number; few?: boolean } | null; /** 💍 `&couple=1` (with `&check=1&arrange=1`) — a Sweetheart Table with the couple seated at it, and the preview from the REAL builder (`buildArrangePreview`), so Auto arrange's handling of the couple is seen (walkthrough 29 Nov, N2). */ couple?: boolean; /** 🪑 `&arrange=1|slow|fail` (with `&check=1`) — seat plan D's preview on the sample. */ arrange?: 'ok' | 'slow' | 'fail' | null; /** 🪑 `&kinds=1` — table kinds (seat plan § 4.7 · E): the last table Spare, the one before it Elders, and Speakers beside the stage. */ kinds?: boolean; /** ✦ `&check=1` — a sample dry run (seat plan S); `&check=fail` — a dry run that fails. */ check?: 'ok' | 'fail' | null; floor?: 'empty' | null; guests: readonly { guest_id: string; first_name: string | null; last_name: string | null; role: string; side: string; rsvp_status: string | null; plus_one_of_guest_id?: string | null }[]; seat: string | undefined; /** `&big=1` — the 3D room on the 25-table / 230-guest synthetic plan. */ big?: boolean; cale?: 'before' | 'after' | null; vip?: VipLab | null }) {
  const vipRoom = vip ? vipLabRoom(vip) : null;
  const joinsRoom = joins ? labJoinsRoom(joins) : null;
  /* 🧪 `&floor=empty` — no tables, eight people coming with no seat, an unsized (20 × 30 m) room: the owner's test event
     of 20 Nov, on which the floor's first steps are walked with the lab's stand-in writes (`lab-seat-floor.tsx`). */
  const LAB_TABLES_BASE = floor === 'empty' ? [] : joinsRoom ? joinsRoom.tables : vipRoom ? vipRoom.tables : cale ? (parts ? labLaidOutTables(caleShapedTables(cale === 'after'), labVenuePartsFloor(parts)) : caleShapedTables(cale === 'after')) : LAB_TABLES_SMALL;
  const LAB_TABLES_KINDS = kinds
    ? LAB_TABLES_BASE.map((t, i, all) => (i === all.length - 1 ? { ...t, table_kind: 'spare' as const } : i === all.length - 2 ? { ...t, table_kind: 'elders' as const } : t))
    : LAB_TABLES_BASE;
  const SWEETHEART: EventTableRow | null =
    couple && LAB_TABLES_KINDS[0]
      ? { ...LAB_TABLES_KINDS[0], table_id: 'lab-sw', public_id: 'S89T-LABSWEET01', table_label: 'Sweetheart Table', table_type: 'sweetheart_2', capacity: 2, sort_order: -1, x_pos: 50, y_pos: 12 }
      : null;
  const LAB_TABLES = SWEETHEART ? [SWEETHEART, ...LAB_TABLES_KINDS] : LAB_TABLES_KINDS;
  async function labPolicy(formData: FormData) {
    'use server';
    void formData;
  }
  const emptyFloorGuests: SeatingGuest[] = ['Ana', 'Ben', 'Cora', 'Dan', 'Ela', 'Fel', 'Gina', 'Hugo'].map((n, i) => ({
    guest_id: `lab-test-${i}`,
    name: `Test ${n}`,
    initials: `T${n[0]}`,
    photo_url: null,
    side: 'both',
    group_id: null,
    rsvp_status: 'attending',
    seated_table_id: null,
    seat_number: null,
    seat_locked: false,
    seat_placed_by: null,
    seat_placed_at: null,
    role: 'guest',
    group_category: 'friend',
    meal_preference: null,
    dietary_restrictions: null,
    seating_priority: null,
  }));
  const seatingGuests: SeatingGuest[] = floor === 'empty' ? emptyFloorGuests : joinsRoom ? joinsRoom.guests : vipRoom ? vipRoom.guests : guests.map((g, i) => {
    const name = [g.first_name, g.last_name].filter(Boolean).join(' ') || 'Guest';
    // `&couple=1`: the Sweetheart Table holds only the couple (added below), never the roster.
    // 🤝 A +1 sits where the guest who brought them sits (none when they have no seat) — a party is seated together.
    const seatIndex = (id: string) => guests.findIndex((x) => x.guest_id === id);
    const by = g.plus_one_of_guest_id ? seatIndex(g.plus_one_of_guest_id) : -1;
    const k = by >= 0 ? by : i;
    const at = k % 3 !== 2 ? LAB_TABLES_KINDS[k % LAB_TABLES_KINDS.length]! : null;
    // `&kinds=1`: a Spare table is kept free, so nobody sits there in the sample.
    const seated = at && at.table_kind === 'spare' ? null : at;
    return {
      guest_id: g.guest_id,
      plus_one_of: g.plus_one_of_guest_id ?? null,
      name,
      initials: name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase(),
      photo_url: null,
      side: (g.side === 'bride' || g.side === 'groom' ? g.side : 'both') as SeatingGuest['side'],
      group_id: null,
      rsvp_status: g.rsvp_status ?? 'pending',
      seated_table_id: seated?.table_id ?? null,
      seat_number: null,
      seat_locked: false,
      // 🪑 Who placed each seat (lib/seat-why.ts) — the lab's seats alternate "you" and Auto arrange, a few days apart.
      seat_placed_by: seated ? (i % 2 === 0 ? 'couple' : 'auto') : null,
      seat_placed_at: seated ? new Date(Date.UTC(2026, 9, 29 - (i % 4), 9)).toISOString() : null,
      role: g.role,
      group_category: 'friend',
      meal_preference: null,
      dietary_restrictions: null,
      seating_priority: null,
    };
  });
  if (SWEETHEART) {
    const atSweetheart = (id: string, name: string, role: string, side: SeatingGuest['side']): SeatingGuest => ({
      ...seatingGuests[0]!,
      guest_id: id,
      name,
      initials: name.slice(0, 2).toUpperCase(),
      side,
      rsvp_status: 'attending',
      seated_table_id: SWEETHEART.table_id,
      seat_placed_by: 'couple',
      role,
    });
    seatingGuests.unshift(atSweetheart('lab-bride', 'Maria Santos', 'bride', 'bride'), atSweetheart('lab-groom', 'Jose Reyes', 'groom', 'groom'));
  }
  const totalSeats = LAB_TABLES.reduce((n, t) => n + t.capacity, 0);
  const nonDeclined = seatingGuests.filter((g) => g.rsvp_status !== 'declined').length;
  const reserved = seatingGuests.filter((g) => g.rsvp_status === 'attending');
  const view = parseSeatView(seat);
  /* ✦ Seat plan S on synthetic data: the engine's dry run (L11) stood in for — a suggestion for the first table with room,
     from the people still to seat, and two problems (one Fix, one Review). Plain data; the client wrapper asks it. */
  const labRun: DryRunView = (() => {
    const unseated = seatingGuests.filter((g) => !g.seated_table_id && g.rsvp_status !== 'declined');
    const roomy = LAB_TABLES.find((t) => seatingGuests.filter((g) => g.seated_table_id === t.table_id).length + 2 <= t.capacity) ?? LAB_TABLES[0];
    if (!roomy) return { status: 'ok', suggestions: [], problems: [], line: null, fixAllPlanId: null };
    const pair = unseated.slice(0, 2).map((g) => g.guest_id);
    const other = LAB_TABLES.find((t) => t.table_id !== roomy.table_id) ?? roomy;
    const problems: Extract<DryRunView, { status: 'ok' }>['problems'] = [
      ...(unseated[2] ? [{ kind: 'rsvp_alone' as const, guestIds: [unseated[2].guest_id], tableId: '', reason: `${unseated[2].name} said yes and has no seat yet`, fix: { kind: 'move' as const, planId: 'lab', tableId: roomy.table_id, guestIds: [unseated[2].guest_id] } }] : []),
      { kind: 'table_over' as const, guestIds: [], tableId: other.table_id, reason: `${other.table_label} has more guests than chairs`, fix: { kind: 'review' as const } },
    ];
    return {
      status: 'ok',
      suggestions: pair.length ? [{ tableId: roomy.table_id, guestIds: pair, units: [pair], reason: 'Barkada · bride’s side', planId: 'lab' }] : [],
      problems,
      line: `${problems.length} to look at`,
      fixAllPlanId: problems.some((p) => p.fix.kind === 'move') ? 'lab' : null, // Fix all is one engine plan (seat plan D)
    };
  })();
  const editorProps: ComponentProps<typeof SeatingEditor> = {
    eventId: "S89E-LABGUESTS1",
    roleSetKey: "wedding",
    tables: LAB_TABLES,
    guests: seatingGuests,
    groups: vipRoom ? vipRoom.groups : [{ group_id: 'grp-b', label: 'Barkada', color: groupColorFor(0), member_count: 4 }],
    floorPlan: { ...DEFAULT_FLOOR_PLAN, venue_width_m: floor === 'empty' ? null : joinsRoom ? joinsRoom.room.w : 24, venue_length_m: floor === 'empty' ? null : joinsRoom ? joinsRoom.room.d : 18, vip_plus_ones: vip === 'nearest' ? 'nearest' : 'beside', ...(kinds ? { speakers_enabled: true, speakers_x: 80, speakers_y: 9 } : {}), ...(parts ? labVenuePartsFloor(parts) : {}) },
    booths: LAB_BOOTHS,
    signs: [],
    /* 🏪 Pick a supplier lists the BOOKED suppliers only (owner 9 Dec 2026, decision 4): the lechon house the booth shows,
       and a booked florist on no booth yet. Lab data only. */
    bookedVendors: [
      { vendor_id: 'lab-vendor-0', vendor_name: 'Lab Lechon House', category: 'catering' },
      { vendor_id: 'lab-vendor-1', vendor_name: 'Lab Flower Studio', category: 'florist' },
    ],
    constraints: [],
    eventDate: "2026-12-12",
    seatDayHasCome: false,
    genderSeparationNote: null,
    seatShortfall: Math.max(0, nonDeclined - totalSeats),
    nonDeclinedCount: nonDeclined,
    totalSeats: totalSeats,
    autoplaceEnabled: true,
    adjacencyEnabled: true,
    reservedCount: reserved.length,
    toSeatReserved: reserved.filter((g) => !g.seated_table_id).length,
    setSeatingAutoplace: labPolicy,
    setSeatingGroupAdjacency: labPolicy,
    initialView: view === 'list' ? 'list' : 'plan',
    details: {
          /* 🧊 The SHIPPED 3D room on synthetic data (`lab-room-3d.tsx`), opened in place like Guests › Seats — it replaces
             #7055's stand-in box, so the lab walks Seats › 3D's full screen, the auto-pin and the glide on the real room. */
          lab: <LabRoom3D big={big} plan={{ tables: LAB_TABLES, guests: seatingGuests }} />,
          open3d: view === '3d',
          sides: [
            { side: 'groom', label: "Jose's side" },
            { side: 'bride', label: "Maria's side" },
            { side: 'both', label: 'Both sides' },
          ],
          part: view === 'map' ? 'map' : null,
          seat: view,
          host: 'guests',
        },
    me: { id: 'lab-user', name: 'Maria' },
    seatChapter: 'Reception', // 🪜 the steps strip's "For the Reception"
  };
  /* 💍 `&couple=1`: the preview the shipped builder makes of this sample, for both scopes. */
  const realArrange = (() => {
    if (!couple) return null;
    const perTable = new Map<string, number>();
    const assignments = seatingGuests
      .filter((g) => g.seated_table_id)
      .map((g) => {
        const n = perTable.get(g.seated_table_id!) ?? 0;
        perTable.set(g.seated_table_id!, n + 1);
        return { assignment_id: `lab-a-${g.guest_id}`, guest_id: g.guest_id, table_id: g.seated_table_id!, seat_number: n, locked: false };
      });
    const names = new Map(seatingGuests.map((g) => [g.guest_id, g.name] as const));
    const tableNames = new Map(LAB_TABLES.map((t) => [t.table_id, t.table_label] as const));
    const one = (scope: 'unseated' | 'all'): ArrangeView | null => {
      const p = buildArrangePreview({
        tables: LAB_TABLES,
        newTables: [],
        positions: {},
        guests: seatingGuests.map((g) => ({ guest_id: g.guest_id, role: g.role, group_category: g.group_category, rsvp_status: g.rsvp_status, plus_one_of_guest_id: null, last_name: g.name, first_name: g.name, group_id: null })),
        assignments,
        scope,
        keep: new Set(),
        constraints: [],
        memberships: new Map(),
        groupLabels: new Map(),
        floor: editorProps.floorPlan,
      });
      return p.ok ? arrangeView(p, { nameOf: (id) => names.get(id) ?? '', tableName: (id) => tableNames.get(id) ?? id }) : null;
    };
    return { unseated: one('unseated'), everyone: one('all') };
  })();
  return (
    <SeatPlanInGuests seat={view}>
      {done ? <LabSeatDone editorProps={editorProps} fail={done === 'fail'} /> : floor === 'empty' ? <LabSeatFloor editorProps={editorProps} /> : joinsRoom ? <LabSeatJoins editorProps={editorProps} room={joinsRoom.room} /> : check ? <LabSeatingWithDryRun editorProps={editorProps} check={check} run={labRun} arrange={arrange} real={realArrange} /> : parts ? <LabVenuePartsEditor editorProps={editorProps} /> : <SeatingEditor {...editorProps} />}
    </SeatPlanInGuests>
  );
}

export function LabMarch({ shape, nicks = false }: { shape?: string | null; nicks?: boolean }) {
  const m = labMarchSections(shape, { nicks });
  /* The same frame as `guests/_components/guests-march.tsx` (a server component that reads the event, so the lab
     draws its body here on the fixture): the maker with its summary row, the tray’s slot. */
  return (
    <div data-guests-march="" className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 pb-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <MarchMaker eventId="S89E-LABGUESTS1" sections={m.sections} printed={m.printed} out={m.out} lab guests />
      <div data-march-tray-slot="" className="flex min-h-0 flex-col lg:sticky lg:top-4" />
    </div>
  );
}
