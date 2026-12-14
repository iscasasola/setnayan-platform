'use client';

import type { ReactNode } from 'react';
import { ArrowLeftRight, Box, Footprints, MapPin, Smartphone, Utensils, X } from 'lucide-react';

/**
 * 🪑 THE OPEN TABLE (seat plan part 2b, owner approved 10 Dec 2026 — spec PR #8979, renders `phone-table-open`,
 * `phone-table-open-2`, `desktop-light`). The ONE table opened from the picker (phone) or held by the bar (desktop):
 *
 *   · its chairs, 1–10 down two columns — a face in the group colour, the name, a +1 tag, a meal mark; an empty chair is
 *     a dashed circle, "Empty";
 *   · two pictures side by side: the Guests' map (the room from above with this table lit and the way in from the door —
 *     drawn from what the plan already holds, no read) and See it in 3D (the room from this table: `room`, the ONE live
 *     3D preview, or a still picture while it is closed);
 *   · "Guests find their table on your Event Hub" and the guest's own card, in the words of `/[slug]/find-seat`
 *     ("Find your seat · For Carlo", "At your table", "Walk to your seat").
 *
 * It never mounts a canvas of its own (🔒 lib/one-open-table-one-3d.test.ts): the room is the seat plan's one room,
 * lent to `roomSlot` while this table is the open one.
 */

export type OpenChair = {
  n: number;
  guest: { id: string; name: string; initials: string; photo: string | null; color: string; plusOne: boolean; diet: boolean } | null;
};

/** The room from above, in percent of the room (centres), plus its shape. */
export type OpenTableMap = {
  aspect: number;
  tables: ReadonlyArray<{ id: string; x: number; y: number; round: boolean }>;
  /** The open table's own pieces (a joined table has several). */
  lit: ReadonlyArray<string>;
  stage: { x: number; y: number; w: number; h: number } | null;
  dance: { x: number; y: number; w: number; h: number } | null;
  door: { x: number; y: number } | null;
};

/** The picture's box (the 3D picture beside it has the same one). */
const W = 300;
const H = 156;

/** The room drawn as large as fits the box, centred: percent → the picture's units. */
function fitRoom(aspect: number) {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1.6;
  const rw = Math.min(W - 6, (H - 6) * a);
  const rh = rw / a;
  const ox = (W - rw) / 2;
  const oy = (H - rh) / 2;
  return { rw, rh, ox, oy, px: (x: number) => ox + (x / 100) * rw, py: (y: number) => oy + (y / 100) * rh };
}

/** The way in, door → table, round the dance floor (an aisle beside it), never through it. */
export function wayInPath(map: OpenTableMap, to: { x: number; y: number }): string {
  if (!map.door) return '';
  const { px, py } = fitRoom(map.aspect);
  const d = map.door;
  const pts: [number, number][] = [[px(d.x), py(d.y)]];
  const stepIn = d.y > 50 ? d.y - 4 : d.y + 4;
  pts.push([px(d.x), py(stepIn)]);
  let aisle = d.x;
  if (map.dance) {
    const left = map.dance.x - map.dance.w / 2 - 3;
    const right = map.dance.x + map.dance.w / 2 + 3;
    if (d.x > left && d.x < right) aisle = to.x < map.dance.x ? left : right;
  }
  if (aisle !== d.x) pts.push([px(aisle), py(stepIn)]);
  pts.push([px(aisle), py(to.y)]);
  pts.push([px(to.x), py(to.y)]);
  return 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
}

export function OpenTableMapPicture({ map, label }: { map: OpenTableMap; label: string }) {
  const { rw, rh, ox, oy, px, py } = fitRoom(map.aspect);
  const sx = (w: number) => (w / 100) * rw;
  const sy = (h: number) => (h / 100) * rh;
  const at = map.tables.find((t) => map.lit.includes(t.id)) ?? null;
  const r = Math.max(4, Math.min(9, rw / 26));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`The room from above, ${label} lit, the way in from the door`} className="block aspect-[300/156] h-auto w-full rounded-lg bg-page">
      <rect x={ox} y={oy} width={rw} height={rh} rx={6} fill="none" stroke="currentColor" strokeWidth={1} className="text-ink/30" />
      {map.stage ? (
        <rect x={px(map.stage.x - map.stage.w / 2)} y={py(map.stage.y - map.stage.h / 2)} width={sx(map.stage.w)} height={sy(map.stage.h)} rx={2} fill="currentColor" className="text-ink/10" />
      ) : null}
      {map.dance ? (
        <rect
          x={px(map.dance.x - map.dance.w / 2)}
          y={py(map.dance.y - map.dance.h / 2)}
          width={sx(map.dance.w)}
          height={sy(map.dance.h)}
          rx={2}
          fill="none"
          stroke="currentColor"
          strokeDasharray="3 3"
          className="text-ink/25"
        />
      ) : null}
      {map.tables.map((t) => {
        const on = map.lit.includes(t.id);
        const cls = on ? 'text-terracotta' : 'text-ink/50';
        return t.round ? (
          <circle key={t.id} cx={px(t.x)} cy={py(t.y)} r={r} fill={on ? 'currentColor' : 'none'} fillOpacity={on ? 0.12 : undefined} stroke="currentColor" strokeWidth={on ? 2 : 1} className={cls} />
        ) : (
          <rect key={t.id} x={px(t.x) - r * 1.8} y={py(t.y) - r * 0.6} width={r * 3.6} height={r * 1.2} rx={2} fill={on ? 'currentColor' : 'none'} fillOpacity={on ? 0.12 : undefined} stroke="currentColor" strokeWidth={on ? 2 : 1} className={cls} />
        );
      })}
      {at && map.door ? (
        <>
          <path d={wayInPath(map, at)} fill="none" stroke="currentColor" strokeWidth={1.5} strokeDasharray="2 3" className="text-terracotta" data-seat-open-way="" />
          <circle cx={px(map.door.x)} cy={py(map.door.y)} r={2.6} fill="currentColor" className="text-ink" />
        </>
      ) : null}
    </svg>
  );
}

export function SeatOpenTable({
  label,
  chairs,
  map,
  roomSlot,
  roomStill,
  onSee3d,
  hub,
  showHub = true,
  onMap,
  mapOn = false,
  side = false,
  head = null,
  onUnseat = null,
  onMove = null,
  seatChair = null,
}: {
  label: string;
  chairs: readonly OpenChair[];
  map: OpenTableMap;
  /** Where the seat plan's ONE room is lent while this table is open (a ref callback) — null = the still picture. */
  roomSlot?: ((el: HTMLDivElement | null) => void) | null;
  /** What shows in the 3D picture until (or instead of) the room. */
  roomStill: ReactNode;
  onSee3d: () => void;
  /** The guest's Find your seat card — the first guest at the table (null = no one seated yet). */
  hub: { first: string; others: readonly string[] } | null;
  showHub?: boolean;
  /** Desktop: the map picture is a switch that shows the card (as drawn). */
  onMap?: () => void;
  mapOn?: boolean;
  /** Desktop (drawing `desktop-light`): the chairs on the left, the pictures and the card on the right, under `head`. */
  side?: boolean;
  head?: ReactNode;
  /** Desktop: ✕ on a seated name takes them off (null = view only). */
  onUnseat?: ((guestId: string) => void) | null;
  /** 🪑 Guests › Plan (14 Dec 2026): ⇄ on a seated name picks them up to move — the next chair or table is theirs. */
  onMove?: ((guestId: string) => void) | null;
  /** 📐 F frame 7: an empty chair's "＋ Seat a guest" — the picker the seat plan hands in for chair `n` (null = "Empty"). */
  seatChair?: ((n: number) => ReactNode) | null;
}) {
  /* 🪑 With ⇄ and ✕ on every name (Guests › Plan) two columns left a name one letter wide on a phone: one column then. */
  const half = onMove ? chairs.length : Math.ceil(chairs.length / 2);
  const mapFace = (
    <>
      <OpenTableMapPicture map={map} label={label} />
      <span className="flex min-h-9 items-center gap-1.5 px-1 text-sn-md font-medium text-ink">
        <MapPin aria-hidden className="h-3.5 w-3.5" strokeWidth={1.9} />
        Guests’ map
      </span>
    </>
  );
  const seats = (
      <ol
        className={`grid min-w-0 grid-flow-col ${onMove ? 'grid-cols-1' : 'grid-cols-2'} gap-x-2`}
        style={{ gridTemplateRows: `repeat(${Math.max(1, half)}, auto)` }}
        aria-label={`Who sits at ${label}`}
      >
        {chairs.map((c) => (
          <li key={c.n} className="flex min-h-11 min-w-0 items-center gap-1.5 pr-1.5 text-sn-base" data-seat-open-chair={c.guest ? c.guest.id : 'empty'}>
            <span className="w-5 shrink-0 text-right text-sn-sm tabular-nums text-ink/60">{c.n}</span>
            {c.guest ? (
              <>
                {c.guest.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- avatar hosts vary (R2 / Google), as `ChairAvatar`
                  <img src={c.guest.photo} alt="" width={26} height={26} className="h-[26px] w-[26px] shrink-0 rounded-full object-cover" style={{ boxShadow: `0 0 0 2px ${c.guest.color}` }} />
                ) : (
                  <span aria-hidden className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full text-sn-2xs font-bold text-cream" style={{ backgroundColor: c.guest.color }}>
                    {c.guest.initials}
                  </span>
                )}
                <span className="min-w-0 truncate text-ink">{c.guest.name}</span>
                {c.guest.plusOne ? <span className="shrink-0 rounded-full px-1.5 text-sn-xs font-semibold text-ink/70 ring-1 ring-inset ring-ink/20">+1</span> : null}
                {c.guest.diet ? <Utensils aria-label="Has a meal note" className="h-3.5 w-3.5 shrink-0 text-ink/60" strokeWidth={1.9} /> : null}
                {onMove ? (
                  <button
                    type="button"
                    onClick={() => onMove(c.guest!.id)}
                    aria-label={`Move ${c.guest.name}`}
                    title={`Move ${c.guest.name}`}
                    className="ml-auto grid h-11 w-9 shrink-0 place-items-center text-ink/60 hover:text-ink"
                    data-seat-open-move={c.guest.id}
                  >
                    <ArrowLeftRight aria-hidden className="h-4 w-4" strokeWidth={2} />
                  </button>
                ) : null}
                {onUnseat ? (
                  <button
                    type="button"
                    onClick={() => onUnseat(c.guest!.id)}
                    aria-label={`Take ${c.guest.name} off ${label}`}
                    title={`Take ${c.guest.name} off ${label}`}
                    className={`${onMove ? '' : 'ml-auto '}grid h-11 w-9 shrink-0 place-items-center text-ink/60 hover:text-ink`}
                    data-seat-open-unseat={c.guest.id}
                  >
                    <X aria-hidden className="h-4 w-4" strokeWidth={2} />
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <span aria-hidden className="h-[26px] w-[26px] shrink-0 rounded-full border border-dashed border-ink/30" />
                {seatChair ? seatChair(c.n) : <span className="text-ink/60">Empty</span>}
              </>
            )}
          </li>
        ))}
      </ol>
  );
  const pictures = (
      <div className="grid min-w-0 grid-cols-2 gap-2">
        {onMap ? (
          <button
            type="button"
            onClick={onMap}
            aria-pressed={mapOn}
            className={`flex min-w-0 flex-col rounded-[var(--sn-frame-radius)] bg-frame shadow-sn-frame px-1.5 pt-1.5 text-left ${mapOn ? 'ring-[1.5px] ring-inset ring-ink' : ''}`}
            data-seat-open-map=""
          >
            {mapFace}
          </button>
        ) : (
          <div className="flex min-w-0 flex-col rounded-[var(--sn-frame-radius)] bg-frame shadow-sn-frame px-1.5 pt-1.5" data-seat-open-map="">
            {mapFace}
          </div>
        )}
        <div className="flex min-w-0 flex-col rounded-[var(--sn-frame-radius)] bg-frame shadow-sn-frame px-1.5 pt-1.5" data-seat-open-3d="">
          <div className="relative aspect-[300/156] w-full overflow-hidden rounded-lg bg-page">
            <div className="absolute inset-0">{roomStill}</div>
            {roomSlot ? <div ref={roomSlot} className="absolute inset-0" data-seat-open-room="" /> : null}
          </div>
          <button type="button" onClick={onSee3d} className="flex min-h-9 items-center gap-1.5 px-1 text-left text-sn-md font-medium text-ink" data-seat-open-see3d="">
            <Box aria-hidden className="h-3.5 w-3.5" strokeWidth={1.9} />
            See it in 3D
          </button>
        </div>
      </div>
  );
  const card = showHub ? (
        <div className="flex min-w-0 flex-col gap-2" data-seat-open-hub="">
          <p className="flex items-center gap-1.5 text-sn-md text-ink/70">
            <Smartphone aria-hidden className="h-3.5 w-3.5" strokeWidth={1.9} />
            Guests find their table on your Event Hub
          </p>
          <div className="sn-frame flex min-w-0 flex-col gap-0.5">
            {hub ? (
              <>
                <span className="text-sn-sm text-ink/60">Find your seat · For {hub.first}</span>
                <b className="mb-1.5 text-sn-3xl font-semibold leading-tight text-ink">{label}</b>
                <span className="text-sn-sm text-ink/60">At your table</span>
                <span className="text-sn-base text-ink">{hub.others.length ? hub.others.join(' · ') : '—'}</span>
                <span className="mt-2 inline-flex items-center gap-1.5 text-sn-md font-semibold text-ink/70">
                  <Footprints aria-hidden className="h-3.5 w-3.5" strokeWidth={1.9} />
                  Walk to your seat
                </span>
              </>
            ) : (
              <span className="text-sn-base text-ink">Your table will show here once you’re seated.</span>
            )}
          </div>
        </div>
      ) : null;
  if (side) {
    return (
      <div className="sn-frame flex min-w-0 flex-col gap-3" data-seat-open-table={label} data-seat-open-side="">
        {head}
        <div className="grid min-w-0 grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-4">
          {seats}
          <div className="flex min-w-0 flex-col gap-3">
            {pictures}
            {card}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-3 bg-page px-3 pb-3 pt-1" data-seat-open-table={label}>
      {seats}
      {pictures}
      {card}
    </div>
  );
}
