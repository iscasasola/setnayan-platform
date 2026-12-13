'use client';

/**
 * 🏛 THE SIX VENUE PARTS' CONTROLS IN THE CONTEXT DOCK (owner 5 Dec 2026; drawing
 * `prototypes/seat_plan_venue_parts_2026-12-05/index.html`, each part's sheet). The editor's dock frames them (name,
 * glyph, Remove, Done); this draws the part's own steps. Every step asks the engine's rule first
 * (`lib/seat-plan-engine/venue-parts.ts`) and either commits the next state or says, in the drawing's words, why not.
 *
 * Not drawn on purpose: the truss's "Ask your stylist" — the stylist's sending side is a later build (DECISION_LOG
 * 2026-12-05), so a press would reach nothing. The dock says where the size came from instead.
 */
import { ChevronRight, Plus, RotateCw, Ruler } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Counter } from '@/app/_components/counter';
import { PillButton, PillTrack } from '@/app/_components/pill-track';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import {
  DOOR_WIDTH_M,
  PLAN_WALL_TO_SHOP,
  TUNNEL_M,
  TRUSS_STANDARD_M,
  doorIsShared,
  doorWidthM,
  doorsClash,
  floorPieceOf,
  floorPieceTurns,
  freeTunnelMaxLengthM,
  halfM,
  moveDivider,
  moveDoorAlong,
  tunnelMaxLengthM,
  tunnelSizeProblem,
  turnFloorPieceInRoom,
  wallLengthM,
  type PlanWall,
  type VenueDoor,
  type VenuePartsState,
  type VenueRooms,
} from '@/lib/seat-plan-engine';
import type { VenuePartSel } from './venue-parts-layer';
import { centreOfShape, resizePartInside } from '@/lib/room-parts-stay-inside';

const WALL_WORD: Record<'front' | 'back' | 'left' | 'right', string> = { front: 'Front', back: 'Back', left: 'Left', right: 'Right' };
const wallWord = (w: PlanWall) => WALL_WORD[PLAN_WALL_TO_SHOP[w]];
const fmtM = (v: number) => String(Math.round(v * 10) / 10);

/** The dock's name for a selected part. */
export function venuePartName(sel: VenuePartSel, parts: VenuePartsState, secondName: string): string {
  if (sel.kind === 'door') {
    const d = parts.doors.find((x) => x.id === sel.id);
    return d?.kind === 'service' ? 'Service door' : 'Main door';
  }
  if (sel.kind === 'divider') {
    const i = parts.sections.dividers.findIndex((x) => x.id === sel.id);
    const n = parts.sections.names;
    return i >= 0 ? `Between ${n[i]} and ${n[i + 1]}` : 'Section divider';
  }
  if (sel.kind === 'tunnel') return 'Tunnel';
  if (sel.kind === 'standing') {
    const s = parts.standing.find((x) => x.id === sel.id);
    return s ? floorPieceOf(s).label : 'Standing table';
  }
  void secondName;
  return 'Truss · ceiling design';
}

/** 👆 One group of a part's controls, so the tap menu can draw a slice of them (`show`). */
export type VenueDockGroup = 'kind' | 'wall' | 'slide' | 'width' | 'tunnel' | 'open-close' | 'size' | 'leads-to' | 'stands-in' | 'note' | 'turn' | 'one-more' | 'from';

export function VenuePartsDock({
  sel,
  parts,
  rooms,
  secondName,
  canEdit,
  big,
  onChange,
  onRefuse,
  onAddStanding,
  onAddTunnel,
  show,
}: {
  sel: VenuePartSel;
  parts: VenuePartsState;
  rooms: VenueRooms;
  /** The second room's own name (the couple's "Cocktail area" label — the Foyer at Cale-Ice). */
  secondName: string;
  canEdit: boolean;
  /** A phone: the dock is a sheet, controls at 44 px. */
  big: boolean;
  /** Commit the next state (the editor marks the floor changed and keeps Undo). */
  onChange: (next: VenuePartsState) => void;
  /** Say why a step was refused (the editor's refusal line). */
  onRefuse: (why: string) => void;
  /** "One more" standing table, beside the selected one. */
  onAddStanding: (besideId: string) => void;
  /** 🚇 A door's "Add tunnel": a tunnel leading to THIS door (or, when it has one, that tunnel selected). */
  onAddTunnel: (doorId: string) => void;
  /** 👆 THE TAP MENU'S SLICES (drawing #8920, 9 Dec 2026): only these groups of controls — one number line (Slide,
   *  Width, Size…) or what More holds. Unset: every control, as before (the venue supplier's Spaces). */
  show?: (group: VenueDockGroup) => boolean;
}) {
  const on = (g: VenueDockGroup) => !show || show(g);
  const seg = (opts: { key: string; label: string; active: boolean; onClick: () => void }[], label: string) => (
    <PillTrack role="group" aria-label={label} className="shrink-0">
      {opts.map((o) => (
        <PillButton key={o.key} on={o.active} onClick={o.onClick} aria-pressed={o.active} disabled={!canEdit}>
          {o.label}
        </PillButton>
      ))}
    </PillTrack>
  );
  const counter = (p: { label: string; word: string; value: number; less: () => void; more: () => void; lessLabel: string; moreLabel: string; data: string }) => (
    <span className="inline-flex shrink-0 items-center gap-1">
      <span aria-hidden className="text-sn-xs font-semibold text-ink/60">{p.word}</span>
      <Counter label={p.label} data={p.data} value={p.value} onLess={p.less} onMore={p.more} lessDisabled={!canEdit} moreDisabled={!canEdit} lessLabel={p.lessLabel} moreLabel={p.moreLabel} />
    </span>
  );

  // ── (2) a door ──
  if (sel.kind === 'door') {
    const d = parts.doors.find((x) => x.id === sel.id);
    if (!d) return null;
    const tunnel = parts.tunnels.find((t) => t.doorId === d.id);
    const put = (next: VenueDoor, why: string) => {
      const clash = doorsClash(rooms, parts.doors, next);
      if (clash) return onRefuse(why || clash);
      onChange({ ...parts, doors: parts.doors.map((x) => (x.id === d.id ? next : x)) });
    };
    const walls: Array<{ key: string; label: string }> = [];
    for (const room of rooms.second ? (['hall', 'second'] as const) : (['hall'] as const)) {
      for (const w of ['bottom', 'top', 'left', 'right'] as const) {
        walls.push({ key: `${room}:${w}`, label: `${room === 'hall' ? 'Hall' : secondName} · ${wallWord(w)} wall` });
      }
    }
    const len = wallLengthM(rooms, d);
    const alongM = (d.at / 100) * len;
    const horiz = d.wall === 'top' || d.wall === 'bottom';
    return (
      <>
        {on('kind') ? (
        <PickMenu
          label="Door"
          value={d.kind}
          options={[{ key: 'main', label: 'Main door' }, { key: 'service', label: 'Service door' }]}
          onPick={(k) => {
            if (k === 'service' && tunnel) return onRefuse('A tunnel leads to this door. Guests walk through it, so it stays a Main door.');
            onChange({ ...parts, doors: parts.doors.map((x) => (x.id === d.id ? { ...x, kind: k === 'service' ? 'service' : 'main' } : x)) });
          }}
          dataAttr="venue-door-kind"
          compact={!big}
        />
        ) : null}
        {on('wall') ? (
        <PickMenu
          label="On the wall"
          value={`${d.room}:${d.wall}`}
          options={walls}
          onPick={(k) => {
            const [room, wall] = k.split(':') as ['hall' | 'second', PlanWall];
            const base = { ...d, room, wall };
            // The same point along it, else the first free half metre from the middle.
            let next: VenueDoor | null = doorsClash(rooms, parts.doors, base) ? null : base;
            const L = wallLengthM(rooms, base);
            for (let k2 = 0; !next && k2 <= L * 2; k2++) {
              const off = (k2 % 2 === 0 ? 1 : -1) * Math.ceil(k2 / 2) * 0.5;
              const cand = { ...base, at: Math.round(((L / 2 + off) / L) * 1000) / 10 };
              if (cand.at >= 0 && cand.at <= 100 && !doorsClash(rooms, parts.doors, cand)) next = cand;
            }
            if (!next) return onRefuse('No free spot for it on that wall.');
            onChange({ ...parts, doors: parts.doors.map((x) => (x.id === d.id ? next! : x)) });
          }}
          dataAttr="venue-door-wall"
          compact={!big}
        />
        ) : null}
        {on('slide') && counter({
          label: `Where along the wall, in metres from the ${horiz ? 'left' : 'back'}`,
          word: `${fmtM(alongM)} m from the ${horiz ? 'left' : 'back'}`,
          value: halfM(alongM),
          data: 'venue-door-at',
          less: () => {
            const n = moveDoorAlong(rooms, parts.doors, d, -0.5);
            if (!n) return onRefuse('It stops at the corner or at the next door.');
            put(n, '');
          },
          more: () => {
            const n = moveDoorAlong(rooms, parts.doors, d, 0.5);
            if (!n) return onRefuse('It stops at the corner or at the next door.');
            put(n, '');
          },
          lessLabel: 'Move back along the wall',
          moreLabel: 'Move along the wall',
        })}
        {on('width') && counter({
          label: 'Door width, in metres',
          word: 'Width',
          value: doorWidthM(d),
          data: 'venue-door-w',
          less: () => {
            const w = doorWidthM(d) - 0.5;
            if (w < DOOR_WIDTH_M.min) return onRefuse(`A door is ${DOOR_WIDTH_M.min} to ${DOOR_WIDTH_M.max} m wide.`);
            put({ ...d, widthM: w }, '');
          },
          more: () => {
            const w = doorWidthM(d) + 0.5;
            if (w > DOOR_WIDTH_M.max) return onRefuse(`A door is ${DOOR_WIDTH_M.min} to ${DOOR_WIDTH_M.max} m wide.`);
            put({ ...d, widthM: w }, 'No room to make it wider there.');
          },
          lessLabel: 'Half a metre narrower',
          moreLabel: 'Half a metre wider',
        })}
        {/* 🚇 A TUNNEL FROM THIS DOOR (owner 6 Dec 2026: *"on the door they can tap to link a tunnel"*). With one already,
            the press opens it. */}
        {on('tunnel') ? (
        <ActionButton
          tone="neutral"
          quiet
          icon={tunnel ? ChevronRight : Plus}
          label={tunnel ? 'Tunnel' : 'Add tunnel'}
          disabled={!canEdit}
          onClick={() => onAddTunnel(d.id)}
          data-venue-door-tunnel={tunnel ? 'open' : 'add'}
          className="shrink-0"
        />
        ) : null}
      </>
    );
  }

  // ── (1) a section divider ──
  if (sel.kind === 'divider') {
    const dv = parts.sections.dividers.find((x) => x.id === sel.id);
    if (!dv) return null;
    const set = (open: boolean) =>
      onChange({ ...parts, sections: { ...parts.sections, dividers: parts.sections.dividers.map((x) => (x.id === dv.id ? { ...x, open } : x)) } });
    const move = (dm: number) => {
      const n = moveDivider(parts.sections, dv.id, dm, rooms.box.w);
      if (!n) return onRefuse('A section is at least 2 m wide.');
      onChange({ ...parts, sections: n });
    };
    const atM = (dv.at / 100) * rooms.box.w;
    return (
      <>
        {on('open-close') && seg(
          [
            { key: 'open', label: 'Open', active: dv.open, onClick: () => set(true) },
            { key: 'closed', label: 'Closed', active: !dv.open, onClick: () => set(false) },
          ],
          'Airwall',
        )}
        {on('slide') && counter({
          label: 'Divider, metres from the left',
          word: `${fmtM(atM)} m from the left`,
          value: halfM(atM),
          data: 'venue-divider-at',
          less: () => move(-0.5),
          more: () => move(0.5),
          lessLabel: 'Move left',
          moreLabel: 'Move right',
        })}
      </>
    );
  }

  // ── (5) a tunnel ──
  if (sel.kind === 'tunnel') {
    const t = parts.tunnels.find((x) => x.id === sel.id);
    if (!t) return null;
    const door = t.doorId === null ? undefined : parts.doors.find((x) => x.id === t.doorId);
    const put = (next: typeof t) => {
      const why = tunnelSizeProblem(rooms, next.doorId === null ? undefined : parts.doors.find((x) => x.id === next.doorId), next);
      if (why) return onRefuse(why);
      onChange({ ...parts, tunnels: parts.tunnels.map((x) => (x.id === t.id ? next : x)) });
    };
    const free = parts.doors.filter((x) => x.kind === 'main' && (x.id === t.doorId || !parts.tunnels.some((o) => o.doorId === x.id)));
    const shared = door ? doorIsShared(rooms, door) : false;
    // 🚇 A free tunnel (dragged off every door, owner 8 Dec 2026) may run to the nearer wall of its room, both ways.
    const max = door ? tunnelMaxLengthM(rooms, door, t) : t.doorId === null ? freeTunnelMaxLengthM(rooms, t) : 0;
    return (
      <>
        {on('size') && counter({
          label: 'Tunnel width, in metres',
          word: 'Width',
          value: t.widthM,
          data: 'venue-tunnel-w',
          less: () => put({ ...t, widthM: t.widthM - 0.5 }),
          more: () => put({ ...t, widthM: t.widthM + 0.5 }),
          lessLabel: `Narrower (at least ${TUNNEL_M.minWidth} m)`,
          moreLabel: `Wider (up to ${TUNNEL_M.maxWidth} m)`,
        })}
        {on('size') && counter({
          label: 'Tunnel length, in metres',
          word: 'Length',
          value: t.lengthM,
          data: 'venue-tunnel-l',
          less: () => put({ ...t, lengthM: t.lengthM - 0.5 }),
          more: () => put({ ...t, lengthM: t.lengthM + 0.5 }),
          lessLabel: `Shorter (at least ${TUNNEL_M.minLength} m)`,
          moreLabel: `Longer (up to ${fmtM(max)} m here)`,
        })}
        {on('leads-to') ? (
        <PickMenu
          label="Leads to"
          value={t.doorId ?? ''}
          buttonText={t.doorId === null ? 'Leads to: no door · stands free' : undefined}
          options={free.map((x) => ({
            key: x.id,
            label: `Leads to: ${x.room === 'hall' ? 'Hall' : secondName} ${wallWord(x.wall).toLowerCase()} wall, ${fmtM((x.at / 100) * wallLengthM(rooms, x))} m`,
          }))}
          onPick={(k) => {
            const nd = parts.doors.find((x) => x.id === k);
            if (!nd) return;
            // Picked onto a door, a free tunnel joins it as tunnels stand (its own side): it is free no more.
            put({ id: t.id, doorId: k, side: t.side, widthM: t.widthM, lengthM: Math.max(TUNNEL_M.minLength, Math.min(t.lengthM, tunnelMaxLengthM(rooms, nd, t))) });
          }}
          dataAttr="venue-tunnel-door"
          compact={!big}
        />
        ) : null}
        {shared && on('stands-in')
          ? seg(
              [
                { key: 'out', label: `In the ${secondName}`, active: t.side === 'out', onClick: () => put({ ...t, side: 'out', lengthM: Math.max(TUNNEL_M.minLength, Math.min(t.lengthM, door ? tunnelMaxLengthM(rooms, door, { side: 'out' }) : t.lengthM)) }) },
                { key: 'in', label: 'In the hall', active: t.side === 'in', onClick: () => put({ ...t, side: 'in', lengthM: Math.max(TUNNEL_M.minLength, Math.min(t.lengthM, door ? tunnelMaxLengthM(rooms, door, { side: 'in' }) : t.lengthM)) }) },
              ],
              'Stands in',
            )
          : null}
      </>
    );
  }

  // ── (3) a standing table, a coffee table or a loose chair (owner 6 Dec 2026) ──
  if (sel.kind === 'standing') {
    const s = parts.standing.find((x) => x.id === sel.id);
    const p = floorPieceOf(s ?? {});
    // Across × down the room as it stands: a turned coffee table reads 0.6 × 1.2 m.
    const size = p.shape === 'round' ? `${fmtM(p.w)} m across` : `${fmtM(p.w)} × ${fmtM(p.l)} m`;
    const what = p.kind === 'standing' ? 'no chairs' : p.kind === 'coffee' ? 'for a lounge' : 'a loose chair';
    return (
      <>
        {on('note') ? (
        <span className={big ? 'min-w-0 flex-1 text-sn-md text-ink/70' : 'px-1 text-sn-xs text-ink/70'}>
          {size} · {what} · not counted as seats · never auto-seated
        </span>
        ) : null}
        {/* 🔄 TURN A COFFEE TABLE (DECISION_LOG 2026-12-06 "Still open: turning a coffee table"): a quarter turn, again
            to turn it back. Against a wall it slides in so the turned table stays inside its room. The editor checks
            the turned floor against the tables first and says which one it would cover (`onChange` = its no-overlap
            check). */}
        {s && floorPieceTurns(s) && on('turn') ? (
          <ActionButton
            tone="neutral"
            icon={RotateCw}
            label="Turn"
            name={p.rot === 90 ? `Turn the ${p.label.toLowerCase()} back` : `Turn the ${p.label.toLowerCase()} a quarter`}
            disabled={!canEdit}
            onClick={() => onChange({ ...parts, standing: parts.standing.map((x) => (x.id === s.id ? turnFloorPieceInRoom(rooms, x) : x)) })}
            data-venue-standing-turn={String(p.rot)}
            className="shrink-0"
          />
        ) : null}
        {on('one-more') ? <ActionButton tone="neutral" icon={Plus} label="One more" onClick={() => onAddStanding(sel.id)} disabled={!canEdit} /> : null}
      </>
    );
  }

  // ── (6) the truss ──
  const tr = parts.trusses.find((x) => x.id === sel.id);
  if (!tr) return null;
  const size = (dw: number, dl: number) => {
    const w = tr.widthM + dw;
    const l = tr.lengthM + dl;
    if (w < 0.5 || l < 0.5) return onRefuse('Already the smallest (0.5 m).');
    if (w > 60 || l > 60) return onRefuse('Already the largest (60 m).');
    /* 🧱 The truss hangs overhead, so it grows over the other parts, but it stops at the walls like every room part
       (`resizePartInside`, walls only): it slides off a wall as it grows, and a step past the room is not taken. */
    const { w: W, d: D } = rooms.box;
    let at = { x: tr.x, y: tr.y };
    if (W > 0 && D > 0 && (dw > 0 || dl > 0)) {
      const shape = { kind: 'rect' as const, x: (tr.x / 100) * W - tr.widthM / 2, y: (tr.y / 100) * D - tr.lengthM / 2, w: tr.widthM, h: tr.lengthM };
      const r = resizePartInside(rooms, [], shape, { w, l });
      if (r.stop === 'wall') return onRefuse('The truss is as big as the room here. Make the room bigger or the truss smaller.');
      const c = centreOfShape(r.shape);
      at = { x: (c.x / W) * 100, y: (c.y / D) * 100 };
    }
    onChange({ ...parts, trusses: parts.trusses.map((x) => (x.id === tr.id ? { ...x, ...at, widthM: w, lengthM: l } : x)) });
  };
  return (
    <>
      {on('size') && counter({ label: 'Truss width, in metres', word: 'Width', value: tr.widthM, data: 'venue-truss-w', less: () => size(-0.5, 0), more: () => size(0.5, 0), lessLabel: 'Half a metre narrower', moreLabel: 'Half a metre wider' })}
      {on('size') && counter({ label: 'Truss length, in metres', word: 'Length', value: tr.lengthM, data: 'venue-truss-l', less: () => size(0, -0.5), more: () => size(0, 0.5), lessLabel: 'Half a metre shorter', moreLabel: 'Half a metre longer' })}
      {on('from') ? (
      <span data-venue-truss-from={tr.from} className={big ? 'min-w-0 flex-1 text-sn-md text-ink/70' : 'px-1 text-sn-xs text-ink/70'}>
        {tr.from === 'stylist' ? '✓ Sent by your stylist · their frame for the ceiling design' : 'Standard size · tables stand under it'}
      </span>
      ) : null}
      {tr.from === 'stylist' && on('from') ? (
        <ActionButton
          tone="neutral"
          icon={Ruler}
          label="Use a standard size"
          disabled={!canEdit}
          onClick={() =>
            onChange({
              ...parts,
              trusses: parts.trusses.map((x) => (x.id === tr.id ? { ...x, widthM: TRUSS_STANDARD_M.w, lengthM: TRUSS_STANDARD_M.l, from: 'standard' } : x)),
            })
          }
        />
      ) : null}
    </>
  );
}
