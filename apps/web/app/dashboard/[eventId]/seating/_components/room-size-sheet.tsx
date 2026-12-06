'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { FORM_PICK_CLASS, FormRow, FormRows } from '@/app/_components/form-row';
import { Counter } from '@/app/_components/counter';
import { ActionButton } from '@/components/action-button';
import { ROOM_PRESETS } from '@/lib/seat-plan-details';
import { PickMenu } from '../../website/editor/_components/pick-menu';

/**
 * 📐 THE ROOM SIZE SHEET (seat plan in three steps, PR B2 — drawing `prototypes/seat_plan_simple_2026-12-02/index.html`
 * `openRoom`): pick a room, or type its width × length, and set the walkway between tables — then one button, "Use this
 * size". It replaces the floating "Room size & scale" popover, and the walkway moved IN here from ⚙ (the drawing keeps
 * the size and the walkway together: both decide what fits).
 *
 * Nothing is kept until "Use this size": the sheet edits its own draft, the editor applies it (the room to scale, the
 * walkway, a short toast). Saving the floor is unchanged — the editor's Save writes the room size as it always has; the
 * walkway stays a per-session setting, as it was in ⚙.
 *
 * The presets are the shipped `ROOM_PRESETS` in the house dropdown (`PickMenu`: a choice of several is a dropdown), wearing
 * the house form-dropdown frame (`FORM_PICK_CLASS`) — a bare PickMenu is white-on-white with no edge in light mode.
 */

/** The walkway's range and step, in metres. 🪑 The narrowest is 0.1 m (owner, 6 Dec 2026: *"gap of chairs can be
 *  minimal because the chairs go in"*, then *".1m because this is still just an estimate. chairs are usually half way in
 *  when people are seated not all the way out"*) — the plan is an estimate, so a tenth of a metre is as fine as it goes.
 *  It opens at the minimum (`WALKWAY_DEFAULT_M`). */
export const WALKWAY_MIN_M = 0.1;
/** 🪑 Where the gap starts: as small as it goes (owner, 6 Dec 2026: *"let us just set the gaps to almost 0.05m for
 *  tables"*, then *"okay 0.1m"*). Every plan opens here; the presets and − / + widen it. */
export const WALKWAY_DEFAULT_M = WALKWAY_MIN_M;
/** 🪑 The clear space between a table and a ROOM PART (stage, dance floor, cocktail area, booths, sized signs and speakers,
 *  standing tables, tunnels) — owner, 6 Dec 2026: *"for room elements to table there is 0.05m gap"*. Two parts, and a
 *  part and a wall, keep none: *"for room, no gaps are needed from wall and other room"*. */
export const PART_TABLE_GAP_M = 0.05;
export const WALKWAY_MAX_M = 2.0;
const WALKWAY_STEP_M = 0.1;
/** The room's typed range, in metres — the shipped inputs' bounds. */
const ROOM_MIN_M = 1;
const ROOM_MAX_M = 500;

/** The walkway's name and what it means, in the drawing's words. */
export function walkwayWords(m: number): { name: string; note: string } {
  if (m < 0.6) return { name: 'Chairs in', note: 'Chairs tuck under the tables — guests step around, staff go another way.' };
  if (m <= 0.6) return { name: 'Tight', note: 'Single file — staff can’t pass with trays.' };
  if (m < 0.95) return { name: 'Service', note: 'Room for staff with trays.' };
  if (m < 1.5) return { name: 'Comfortable', note: 'Easy for guests and staff.' };
  return { name: 'Roomy', note: 'Gowns pass easily.' };
}

/** One step of the walkway, kept to the range: tenths of a metre. */
export function stepWalkway(m: number, dir: -1 | 1): number {
  const next = Math.round((m + dir * WALKWAY_STEP_M) * 10) / 10;
  return Math.min(WALKWAY_MAX_M, Math.max(WALKWAY_MIN_M, next));
}

/** A walkway in metres as words show it: to a tenth, the plan's precision. */
export function walkwayMetres(m: number): string {
  return m.toFixed(1);
}

/** A typed size the room can take, or null (empty, not a number, out of range). */
export function roomMetres(text: string): number | null {
  const n = Number(text);
  if (text.trim() === '' || !Number.isFinite(n) || n < ROOM_MIN_M || n > ROOM_MAX_M) return null;
  return Math.round(n * 2) / 2;
}

export type RoomSize = { width: number; length: number; walkwayM: number };

export function RoomSizeSheet({
  open,
  onClose,
  width,
  length,
  walkwayM,
  suggested,
  parts = null,
  onUse,
}: {
  open: boolean;
  onClose: () => void;
  /** The room as it is now (the editor's `venue`). */
  width: number;
  length: number;
  /** The walkway as it is now (the editor's `aisleM`). */
  walkwayM: number;
  /** The booked venue's own stated size, when it sized this room (`suggestedRoomSize`). */
  suggested: { widthM: number; lengthM: number; vendorName: string } | null;
  /** 🎭 The stage's and the floors' sizes in metres, typed (the editor's own fields; they change the floor as typed —
   *  the room's size and the walkway wait for "Use this size"). Shown only when the room is to scale. */
  parts?: ReactNode;
  /** "Use this size": the editor applies it and closes the sheet. */
  onUse: (size: RoomSize) => void;
}) {
  const [w, setW] = useState(String(width));
  const [l, setL] = useState(String(length));
  const [walk, setWalk] = useState(walkwayM);
  // Each opening starts from the room as it is (a closed sheet's draft is dropped, never kept).
  useEffect(() => {
    if (!open) return;
    setW(String(width));
    setL(String(length));
    setWalk(walkwayM);
  }, [open, width, length, walkwayM]);

  const wM = roomMetres(w);
  const lM = roomMetres(l);
  const preset = wM !== null && lM !== null ? ROOM_PRESETS.find((p) => p.width === wM && p.length === lM) : undefined;
  const words = walkwayWords(walk);
  const bad = wM === null || lM === null;
  const fromVenue = suggested !== null && wM === suggested.widthM && lM === suggested.lengthM;

  const caption = 'pt-3 pb-1 text-sn-sm font-semibold uppercase tracking-[0.06em] text-ink/70';
  const field = (id: string, name: string, value: string, set: (v: string) => void) => (
    <label htmlFor={id} className="flex min-w-0 flex-1 flex-col gap-1.5 text-sn-md font-semibold text-ink/70">
      {name}
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={ROOM_MIN_M}
        max={ROOM_MAX_M}
        step={0.5}
        value={value}
        onChange={(e) => set(e.target.value)}
        aria-invalid={roomMetres(value) === null}
        className="input-field w-full"
        data-room-size-field={id}
      />
    </label>
  );

  return (
    <Sheet open={open} onClose={onClose} labelledById="seat-room-size-title" rise>
      <div className="flex min-w-0 flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))]" data-seat-room-size="sheet">
        <div className="flex min-h-11 items-center pr-10 pt-3">
          <h2 id="seat-room-size-title" className="text-sn-2xl font-semibold leading-snug text-ink">
            Room size
          </h2>
        </div>

        <p className={caption}>Pick a room</p>
        <PickMenu
          label="Pick a room"
          value={preset?.label ?? null}
          dataAttr="data-room-preset"
          buttonText={preset ? undefined : 'Pick a common size'}
          options={ROOM_PRESETS.map((p) => ({ key: p.label, label: `${p.label} · ${p.width} × ${p.length} m` }))}
          onPick={(key) => {
            const p = ROOM_PRESETS.find((r) => r.label === key);
            if (!p) return;
            setW(String(p.width));
            setL(String(p.length));
          }}
          className={`${FORM_PICK_CLASS} self-start`}
        />

        <p className={caption}>Or type its size</p>
        <div className="flex gap-3">
          {field('seat-room-width', 'Width (m)', w, setW)}
          {field('seat-room-length', 'Length (m)', l, setL)}
        </div>
        {bad ? (
          <p role="alert" className="pt-1.5 text-sn-md font-semibold text-danger-700" data-room-size-problem="">
            Type a size from {ROOM_MIN_M} to {ROOM_MAX_M} m.
          </p>
        ) : fromVenue ? (
          <p className="pt-1.5 text-sn-md text-ink/70" data-room-size-from="">
            Sized from <span className="font-medium text-ink">{suggested.vendorName}</span> — change it if your room is different.
          </p>
        ) : null}

        <p className={caption}>Gap between chairs</p>
        <FormRows data="seat-room-walkway">
          <FormRow name={words.name} line={words.note} data="walkway" attrs={{ 'data-walkway-m': walkwayMetres(walk) }}>
            <span className="inline-flex flex-none items-center gap-2">
              <Counter
                label="Gap between chairs, in metres"
                data="walkway"
                value={walk}
                onLess={() => setWalk((m) => stepWalkway(m, -1))}
                onMore={() => setWalk((m) => stepWalkway(m, 1))}
                lessDisabled={walk <= WALKWAY_MIN_M}
                moreDisabled={walk >= WALKWAY_MAX_M}
                lessLabel={walk <= WALKWAY_MIN_M ? `Already the smallest (${walkwayMetres(WALKWAY_MIN_M)} m)` : 'Smaller gap'}
                moreLabel={walk >= WALKWAY_MAX_M ? `Already the biggest (${WALKWAY_MAX_M.toFixed(1)} m)` : 'Bigger gap'}
              />
              <span aria-hidden className="text-sn-md font-semibold text-ink/70">m</span>
            </span>
          </FormRow>
        </FormRows>

        {parts ? (
          <>
            <p className={caption}>Stage and floors</p>
            <div className="grid grid-cols-2 gap-3" data-room-size-parts="">
              {parts}
            </div>
          </>
        ) : null}

        <div className="pt-4">
          <ActionButton
            tone="brand"
            main
            icon={Check}
            label="Use this size"
            disabled={bad}
            onClick={() => {
              if (wM === null || lM === null) return;
              onUse({ width: wM, length: lM, walkwayM: walk });
            }}
            data-room-size-use=""
          />
        </div>
        {suggested ? null : (
          <p className="pt-2 text-sn-md text-ink/70">A venue you booked can fill this in for you from its own room size.</p>
        )}
      </div>
    </Sheet>
  );
}
