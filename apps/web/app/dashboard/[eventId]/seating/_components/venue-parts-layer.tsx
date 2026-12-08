'use client';

/**
 * 🏛 THE SIX VENUE PARTS, DRAWN ON THE 2D PLAN (owner 5 Dec 2026, "Yes, approve"; drawing
 * `prototypes/seat_plan_venue_parts_2026-12-05/index.html`). Sections, doors, tunnels and standing tables are drawn on
 * the floor; the truss hangs overhead as a frame, drawn last so the tables under it still show and still take taps.
 *
 * Presentational only: the editor owns the state and the gestures. Every place is percent of the hall canvas (the
 * editor's world layer), every size metres (`rooms.box` turns one into the other). The rules are the engine's
 * (`lib/seat-plan-engine/venue-parts.ts`); nothing here decides what fits.
 */
import { DoorOpen, Frame, Truck } from 'lucide-react';
import { boxSizeWords } from '@/lib/seat-plan-part-size';
import {
  doorCentreM,
  doorWidthM,
  sectionBounds,
  floorPieceOf,
  tunnelPlaceOf,
  type VenuePartsState,
  type VenueRooms,
} from '@/lib/seat-plan-engine';

export type VenuePartKindSel = 'door' | 'divider' | 'standing' | 'tunnel' | 'truss';
export type VenuePartSel = { kind: VenuePartKindSel; id: string };

/** A 44 px press, whatever the zoom (the editor publishes `--seat-zoom` on the world layer). */
const PRESS = 'calc(44px / var(--seat-zoom, 1))';

export function VenuePartsLayer({
  parts,
  rooms,
  selected,
  layer,
  onPress,
}: {
  parts: VenuePartsState;
  rooms: VenueRooms;
  selected: VenuePartSel | null;
  /** 'floor' = sections, doors, tunnels, standing tables (under the tables) · 'overhead' = the truss (over them). */
  layer: 'floor' | 'overhead';
  /** A press on a part: the editor's own tap / drag model decides what it does. */
  onPress: (sel: VenuePartSel) => (e: React.PointerEvent) => void;
}) {
  const { w: W, d: D } = rooms.box;
  const px = (m: number) => (m / W) * 100;
  const py = (m: number) => (m / D) * 100;
  const isSel = (kind: VenuePartKindSel, id: string) => selected?.kind === kind && selected.id === id;
  const ring = (on: boolean) => (on ? 'ring-2 ring-terracotta/40' : '');

  if (layer === 'overhead') {
    return (
      <>
        {parts.trusses.map((t) => {
          const on = isSel('truss', t.id);
          return (
            <div
              key={t.id}
              data-venue-part="truss"
              className="pointer-events-none absolute z-20 [container-type:size]"
              style={{ left: `${t.x - px(t.widthM) / 2}%`, top: `${t.y - py(t.lengthM) / 2}%`, width: `${px(t.widthM)}%`, height: `${py(t.lengthM)}%` }}
            >
              {/* Two frames, an inner and an outer chord: a truss, not a floor. The inside stays see-through. */}
              <div aria-hidden className={`absolute inset-0 border-2 ${on ? 'border-terracotta' : 'border-ink/45'}`} />
              <div aria-hidden className="absolute inset-[6%] border border-ink/25" />
              <button
                type="button"
                onPointerDown={onPress({ kind: 'truss', id: t.id })}
                data-pick={`vpart:truss:${t.id}`}
                aria-label="Truss · ceiling design — tap to edit, drag to move"
                className="pointer-events-auto absolute bottom-0 left-0 flex min-h-11 min-w-11 items-end justify-start p-1"
                style={{ minWidth: PRESS, minHeight: PRESS }}
              >
                {/* In its bottom-left corner, clear of the stage at the head of the room. A small frame on a phone shows only a mark; its word comes back once the frame has room. */}
                <span className={`whitespace-nowrap rounded border border-ink/25 bg-cream/90 px-1 text-sn-3xs font-semibold text-ink/70 ${ring(on)}`}>
                  <Frame aria-hidden className="inline h-3 w-3 [@container(min-width:120px)]:hidden" />
                  <span className="hidden [@container(min-width:120px)]:inline">Truss{t.from === 'stylist' ? ' · stylist' : ''}</span>
                  {/* 📐 Its size beside its word once the frame is wide enough (owner 6 Dec: "room boxed elements can have measurements"). */}
                  <span data-part-size="truss" className="hidden font-medium tabular-nums text-ink/60 [@container(min-width:180px)]:inline"> · {boxSizeWords(t.widthM, t.lengthM)}</span>
                </span>
              </button>
            </div>
          );
        })}
      </>
    );
  }

  const bounds = sectionBounds(parts.sections);

  return (
    <>
      {/* (1) Sections: each name on top of its section (just over the back wall), a line at each divider (dashed open,
          solid closed). */}
      {bounds.map((b) => (
        <span
          key={`sec-${b.name}-${b.x0}`}
          aria-hidden
          data-venue-section=""
          className="pointer-events-none absolute top-0 z-0 -translate-x-1/2 -translate-y-full whitespace-nowrap pb-1 text-sn-xs font-semibold uppercase tracking-wide text-ink/55"
          style={{ left: `${(b.x0 + b.x1) / 2}%` }}
        >
          {b.name}
        </span>
      ))}
      {parts.sections.dividers.map((dv) => {
        const on = isSel('divider', dv.id);
        return (
          <button
            key={dv.id}
            type="button"
            data-venue-part="divider"
            onPointerDown={onPress({ kind: 'divider', id: dv.id })}
            data-pick={`vpart:divider:${dv.id}`}
            aria-label={`Section divider, ${dv.open ? 'open' : 'closed'} — tap to edit, drag to move`}
            className="absolute top-0 z-0 h-full -translate-x-1/2 cursor-ew-resize"
            style={{ left: `${dv.at}%`, width: PRESS }}
          >
            <span
              aria-hidden
              className={`absolute inset-y-0 left-1/2 -translate-x-1/2 border-l-2 ${dv.open ? 'border-dashed' : 'border-solid'} ${on ? 'border-terracotta' : 'border-ink/40'}`}
            />
          </button>
        );
      })}

      {/* (5) Tunnels: two side walls and a roof line, clearly not a door. On its door or free (`tunnelPlaceOf`, the one
          reader); dragged, it snaps onto a door or stands free (owner 8 Dec 2026). */}
      {parts.tunnels.map((t) => {
        const place = tunnelPlaceOf(rooms, parts.doors, t);
        if (!place) return null;
        const r = place.rect;
        const on = isSel('tunnel', t.id);
        const along = place.along === 'y'; // the walk runs top–bottom (from its door's wall, never from its shape)
        return (
          <button
            key={t.id}
            type="button"
            data-venue-part="tunnel"
            data-tunnel-free={t.doorId === null ? '' : undefined}
            onPointerDown={onPress({ kind: 'tunnel', id: t.id })}
            data-pick={`vpart:tunnel:${t.id}`}
            aria-label={`Tunnel, ${t.widthM} by ${t.lengthM} metres${t.doorId === null ? ', standing free' : ''} — tap to edit, drag to move`}
            className={`absolute z-0 bg-terracotta/[0.1] [container-type:size] ${ring(on)}`}
            style={{ left: `${px(r.x)}%`, top: `${py(r.y)}%`, width: `${px(r.w)}%`, height: `${py(r.h)}%` }}
          >
            {/* A 44 px press at the least, centred on it, however narrow it is drawn at this zoom. */}
            <span aria-hidden data-press-floor="" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ width: `max(100%, ${PRESS})`, height: `max(100%, ${PRESS})` }} />
            {/* A long covered walk seen from above (drawing v4): two side walls, a rib every metre, the roof's dashed
                ridge down its length. Drawn in metres, so its length reads at a glance. */}
            <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox={`0 0 ${r.w} ${r.h}`} preserveAspectRatio="none">
              {Array.from({ length: Math.max(0, Math.ceil(along ? r.h : r.w) - 1) }, (_, i) => i + 1).map((m) =>
                along ? (
                  <line key={m} x1={0} y1={m} x2={r.w} y2={m} vectorEffect="non-scaling-stroke" strokeWidth={1} className="stroke-ink/25" />
                ) : (
                  <line key={m} x1={m} y1={0} x2={m} y2={r.h} vectorEffect="non-scaling-stroke" strokeWidth={1} className="stroke-ink/25" />
                ),
              )}
              {along ? (
                <>
                  <line x1={0} y1={0} x2={0} y2={r.h} vectorEffect="non-scaling-stroke" strokeWidth={3} className={on ? 'stroke-terracotta' : 'stroke-ink/70'} />
                  <line x1={r.w} y1={0} x2={r.w} y2={r.h} vectorEffect="non-scaling-stroke" strokeWidth={3} className={on ? 'stroke-terracotta' : 'stroke-ink/70'} />
                  <line x1={r.w / 2} y1={0.4} x2={r.w / 2} y2={r.h - 0.4} vectorEffect="non-scaling-stroke" strokeWidth={1} strokeDasharray="4 3" className="stroke-ink/50" />
                </>
              ) : (
                <>
                  <line x1={0} y1={0} x2={r.w} y2={0} vectorEffect="non-scaling-stroke" strokeWidth={3} className={on ? 'stroke-terracotta' : 'stroke-ink/70'} />
                  <line x1={0} y1={r.h} x2={r.w} y2={r.h} vectorEffect="non-scaling-stroke" strokeWidth={3} className={on ? 'stroke-terracotta' : 'stroke-ink/70'} />
                  <line x1={0.4} y1={r.h / 2} x2={r.w - 0.4} y2={r.h / 2} vectorEffect="non-scaling-stroke" strokeWidth={1} strokeDasharray="4 3" className="stroke-ink/50" />
                </>
              )}
            </svg>
            {/* Its name and size run along it, and show only when the drawn walk is long enough to hold them. */}
            <span className="absolute inset-0 flex items-center justify-center">
              <span className={`flex items-center gap-1 whitespace-nowrap rounded bg-cream/85 px-1 text-sn-3xs font-semibold uppercase tracking-wide text-terracotta ${along ? '-rotate-90' : ''}`}>
                <span className={along ? 'hidden [@container(min-height:48px)]:inline' : 'hidden [@container(min-width:48px)]:inline'}>Tunnel</span>
                <span className={`normal-case tabular-nums text-ink/70 ${along ? 'hidden [@container(min-height:72px)]:inline' : 'hidden [@container(min-width:72px)]:inline'}`}>
                  {t.widthM} × {t.lengthM} m
                </span>
              </span>
            </span>
          </button>
        );
      })}

      {/* (3) Standing tables (round, 0.8 m), coffee tables (1.2 × 0.6 m) and loose chairs (0.5 m) — owner 6 Dec 2026:
          drawn at their size, pressed through a 44 px target. A chair is a small square with its back drawn thicker.
          A turned coffee table (7 Dec) is drawn 0.6 × 1.2 m: `floorPieceOf` hands over the size as it stands. */}
      {parts.standing.map((s) => {
        const on = isSel('standing', s.id);
        const p = floorPieceOf(s);
        return (
          <div key={s.id} className="contents">
            <span
              aria-hidden
              data-venue-standing=""
              data-floor-piece={p.kind}
              data-floor-piece-turned={p.rot === 90 ? '' : undefined}
              className={`absolute z-[5] block border-2 bg-cream ${p.shape === 'round' ? 'rounded-full' : p.kind === 'chair' ? 'rounded-sm border-t-4' : 'rounded-sm'} ${on ? 'border-terracotta ring-2 ring-terracotta/30' : 'border-mulberry/60'}`}
              style={{ left: `${s.x - px(p.w) / 2}%`, top: `${s.y - py(p.l) / 2}%`, width: `${px(p.w)}%`, height: `${py(p.l)}%` }}
            />
            <button
              type="button"
              data-venue-part="standing"
              onPointerDown={onPress({ kind: 'standing', id: s.id })}
              data-pick={`vpart:standing:${s.id}`}
              aria-label={`${p.label} — tap to edit, drag to move`}
              className="absolute z-[5] -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: `${s.x}%`, top: `${s.y}%`, width: PRESS, height: PRESS }}
            />
          </div>
        );
      })}

      {/* (2) Doors: on their wall, at their width — Main in terracotta, Service in ink. */}
      {parts.doors.map((d) => {
        const c = doorCentreM(rooms, d);
        if (!c) return null;
        const on = isSel('door', d.id);
        const horiz = d.wall === 'top' || d.wall === 'bottom';
        const wPct = horiz ? px(doorWidthM(d)) : py(doorWidthM(d));
        const main = d.kind === 'main';
        const Icon = main ? DoorOpen : Truck;
        const bar = horiz
          ? { left: `${px(c.x) - wPct / 2}%`, top: `${py(c.y)}%`, width: `${wPct}%`, height: 4, transform: 'translateY(-50%)' }
          : { left: `${px(c.x)}%`, top: `${py(c.y) - wPct / 2}%`, height: `${wPct}%`, width: 4, transform: 'translateX(-50%)' };
        return (
          <div key={d.id} className="contents">
            <span aria-hidden data-venue-door-bar="" className={`absolute z-10 block ${main ? 'bg-terracotta' : 'bg-ink/60'}`} style={bar} />
            {/* A 44 px press centred ON the wall (half outside the room), holding only the door's icon: no word covers a
                table or a room's name at phone width. The kind is in its label and its steps. */}
            <button
              type="button"
              data-venue-part="door"
              data-door-kind={d.kind}
              onPointerDown={onPress({ kind: 'door', id: d.id })}
              data-pick={`vpart:door:${d.id}`}
              aria-label={`${main ? 'Main door' : 'Service door'} — tap to edit, drag along the wall`}
              className="absolute z-10 inline-flex min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 select-none items-center justify-center"
              style={{ left: `${px(c.x)}%`, top: `${py(c.y)}%`, minWidth: PRESS, minHeight: PRESS }}
            >
              <span
                aria-hidden
                className={`inline-flex items-center justify-center rounded-full border p-0.5 bg-cream ${
                  on ? 'border-terracotta ring-2 ring-terracotta/25' : 'border-ink/25'
                }`}
              >
                <Icon className={`h-3 w-3 ${main ? 'text-terracotta' : 'text-ink/60'}`} />
              </span>
            </button>
          </div>
        );
      })}
    </>
  );
}
