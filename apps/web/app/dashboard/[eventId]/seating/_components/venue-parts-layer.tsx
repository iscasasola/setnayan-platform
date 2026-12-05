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
import { DoorOpen, Truck } from 'lucide-react';
import {
  doorCentreM,
  doorWidthM,
  sectionBounds,
  STANDING_TABLE_M,
  tunnelRect,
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
              className="pointer-events-none absolute z-20"
              style={{ left: `${t.x - px(t.widthM) / 2}%`, top: `${t.y - py(t.lengthM) / 2}%`, width: `${px(t.widthM)}%`, height: `${py(t.lengthM)}%` }}
            >
              {/* Two frames, an inner and an outer chord: a truss, not a floor. The inside stays see-through. */}
              <div aria-hidden className={`absolute inset-0 border-2 ${on ? 'border-terracotta' : 'border-ink/45'}`} />
              <div aria-hidden className="absolute inset-[6%] border border-ink/25" />
              <button
                type="button"
                onPointerDown={onPress({ kind: 'truss', id: t.id })}
                aria-label="Truss · ceiling design — tap to edit, drag to move"
                className="pointer-events-auto absolute left-0 top-0 flex items-start justify-start p-1"
                style={{ minWidth: PRESS, minHeight: PRESS }}
              >
                <span className={`whitespace-nowrap rounded border border-ink/25 bg-cream/90 px-1.5 text-sn-2xs font-semibold text-ink/70 ${ring(on)}`}>
                  Truss{t.from === 'stylist' ? ' · stylist' : ''}
                </span>
              </button>
            </div>
          );
        })}
      </>
    );
  }

  const bounds = sectionBounds(parts.sections);
  const doorById = new Map(parts.doors.map((d) => [d.id, d]));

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

      {/* (5) Tunnels: two side walls and a roof line, clearly not a door. */}
      {parts.tunnels.map((t) => {
        const door = doorById.get(t.doorId);
        const r = door ? tunnelRect(rooms, door, t) : null;
        if (!r) return null;
        const on = isSel('tunnel', t.id);
        const along = r.w < r.h; // the walk runs top–bottom
        return (
          <button
            key={t.id}
            type="button"
            data-venue-part="tunnel"
            onPointerDown={onPress({ kind: 'tunnel', id: t.id })}
            aria-label={`Tunnel, ${t.widthM} by ${t.lengthM} metres — tap to edit`}
            className={`absolute z-0 flex items-center justify-center bg-terracotta/[0.06] ${along ? 'border-x-2' : 'border-y-2'} ${on ? 'border-terracotta' : 'border-terracotta/50'} ${ring(on)}`}
            style={{ left: `${px(r.x)}%`, top: `${py(r.y)}%`, width: `${px(r.w)}%`, height: `${py(r.h)}%` }}
          >
            <span aria-hidden className={`absolute border-dashed border-terracotta/40 ${along ? 'inset-y-0 left-1/2 border-l' : 'inset-x-0 top-1/2 border-t'}`} />
            <span className="relative rounded bg-cream/85 px-1.5 text-sn-2xs font-semibold uppercase tracking-wide text-terracotta-700">Tunnel</span>
          </button>
        );
      })}

      {/* (3) Standing tables: round, 0.8 m, no chairs — drawn at their size, pressed through a 44 px target. */}
      {parts.standing.map((s) => {
        const on = isSel('standing', s.id);
        return (
          <div key={s.id} className="contents">
            <span
              aria-hidden
              data-venue-standing=""
              className={`absolute z-[5] block rounded-full border-2 bg-cream ${on ? 'border-terracotta ring-2 ring-terracotta/30' : 'border-mulberry/60'}`}
              style={{ left: `${s.x - px(STANDING_TABLE_M) / 2}%`, top: `${s.y - py(STANDING_TABLE_M) / 2}%`, width: `${px(STANDING_TABLE_M)}%`, height: `${py(STANDING_TABLE_M)}%` }}
            />
            <button
              type="button"
              data-venue-part="standing"
              onPointerDown={onPress({ kind: 'standing', id: s.id })}
              aria-label="Standing table — tap to edit, drag to move"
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
        // The word sits just inside the door's room.
        const inward = { top: 'translate(-50%, 4px)', bottom: 'translate(-50%, calc(-100% - 4px))', left: 'translate(4px, -50%)', right: 'translate(calc(-100% - 4px), -50%)' }[d.wall];
        const bar = horiz
          ? { left: `${px(c.x) - wPct / 2}%`, top: `${py(c.y)}%`, width: `${wPct}%`, height: 4, transform: 'translateY(-50%)' }
          : { left: `${px(c.x)}%`, top: `${py(c.y) - wPct / 2}%`, height: `${wPct}%`, width: 4, transform: 'translateX(-50%)' };
        return (
          <div key={d.id} className="contents">
            <span aria-hidden data-venue-door-bar="" className={`absolute z-10 block ${main ? 'bg-terracotta' : 'bg-ink/60'}`} style={bar} />
            <div className="absolute z-10" style={{ left: `${px(c.x)}%`, top: `${py(c.y)}%` }}>
            <button
              type="button"
              data-venue-part="door"
              data-door-kind={d.kind}
              onPointerDown={onPress({ kind: 'door', id: d.id })}
              aria-label={`${main ? 'Main door' : 'Service door'} — tap to edit, drag along the wall`}
              className={`absolute flex select-none items-center gap-0.5 whitespace-nowrap rounded border bg-cream/85 px-1 text-sn-2xs font-semibold uppercase tracking-wide text-ink/70 ${
                on ? 'border-terracotta ring-2 ring-terracotta/25' : 'border-ink/25'
              }`}
              style={{ transform: inward }}
            >
              <Icon aria-hidden className={`h-3 w-3 ${main ? 'text-terracotta-700' : 'text-ink/60'}`} />
              {main ? 'Main' : 'Service'}
            </button>
            </div>
          </div>
        );
      })}
    </>
  );
}
