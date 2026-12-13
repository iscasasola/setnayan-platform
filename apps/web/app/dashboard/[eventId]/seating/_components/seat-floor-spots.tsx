'use client';

import type { PointerEventHandler } from 'react';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import { BOOTH_CATALOG, type BoothType } from '@/lib/seating';
import { formatCount } from '@/lib/format-number';

/**
 * 🏪 SUPPLIER SPOTS ARE NUMBERED CHIPS (owner 2026-11-20, "Yes, your picks"; drawing § 5: *"Long supplier labels
 * (LIGHTS & SOUND…) → numbered chips + 'Supplier spots · 14'. Tap a chip for its name."*).
 *
 * On Guests › Seats › 2D a booth on the floor is a small numbered chip on its wall, not its long uppercase label; the
 * one-line legend under the plan gains "Supplier spots · N", whose list says who is where; a tap on a chip shows its
 * name beside its number. The chip keeps every press the booth marker had (the editor hands its own handler in), so a
 * booked supplier's spot still opens their card and a picked spot still drags. Outside Guests the floor keeps its
 * shipped labels. 🔒 the-floor-wears-its-chrome.test.ts
 */
export type SupplierSpot = {
  id: string;
  /** 1, 2, 3… where it stands on the floor (`readingNumbers`). */
  n: number;
  /** Who: the booked supplier's name, else what the spot is ("Photo Booth"). */
  name: string;
  /** One line under it in the list: what the spot is, or that nobody is booked there yet. */
  hint: string;
};

type SpotBooth = { booth_id: string; booth_type: BoothType; label: string; event_vendor_id: string | null; x_pos?: number | null; y_pos?: number | null };

/** Two spots whose middles are within this many metres up or down read as one row. */
const ROW_BAND_M = 1.5;

/**
 * 🔢 THE NUMBERS READ IN ORDER (owner 6 Dec 2026: *"numbering should auto adjust"*). They were the order the booths were
 * ADDED, so 3, 5, 13, 12, 14 ran along one wall. Now they read like a page — the top row left to right, then the next row
 * down — so moving a booth renumbers the floor. Rows are bands of `ROW_BAND_M` (from the room's depth); a booth with no
 * spot yet keeps its place at the end. Returns each booth's 1-based number, in the booths' own order.
 */
function readingNumbers(booths: readonly SpotBooth[], room?: { w: number; d: number }): number[] {
  const band = room && room.d > 0 ? (ROW_BAND_M / room.d) * 100 : 8;
  const at = booths.map((b, i) => ({ i, x: Number(b.x_pos), y: Number(b.y_pos) }));
  const placed = at.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)).sort((a, b) => a.y - b.y || a.x - b.x);
  const order: number[] = [];
  for (let k = 0; k < placed.length; ) {
    const top = placed[k]!.y;
    let e = k;
    while (e < placed.length && placed[e]!.y - top <= band) e++;
    order.push(...placed.slice(k, e).sort((a, b) => a.x - b.x || a.y - b.y).map((p) => p.i));
    k = e;
  }
  for (const p of at) if (!order.includes(p.i)) order.push(p.i);
  const n: number[] = new Array(booths.length);
  order.forEach((i, k) => (n[i] = k + 1));
  return n;
}

const typeWord = (t: BoothType) => (t === 'unassigned' ? 'New booth' : BOOTH_CATALOG.find((c) => c.type === t)?.label ?? 'Booth');

/** The floor's booths as numbered spots — one per booth, in the booths' order, each numbered where it stands. */
export function supplierSpots(booths: readonly SpotBooth[], room?: { w: number; d: number }): SupplierSpot[] {
  const nums = readingNumbers(booths, room);
  return booths.map((b, i) => {
    const booked = Boolean(b.event_vendor_id) && b.label.trim().length > 0;
    // A custom booth is named by its host ("Buffet", from the Room menu), so its own label is its name.
    const named = booked || (b.booth_type === 'custom' && b.label.trim().length > 0);
    return {
      id: b.booth_id,
      n: nums[i]!,
      name: named ? b.label.trim() : typeWord(b.booth_type),
      hint: booked ? typeWord(b.booth_type) : 'No supplier here yet',
    };
  });
}

/** One spot on the floor: its number, and its name too while it is named (a tap) or picked. A 44 px press. */
export function SpotChip({
  spot,
  named,
  picked,
  onPointerDown,
  'data-pick': pick,
}: {
  spot: SupplierSpot;
  named: boolean;
  picked: boolean;
  onPointerDown: PointerEventHandler<HTMLButtonElement>;
  /** The piece's pick key (`booth:<id>`): the tap menu stands on it and Find, tap-again and the near miss find it. */
  'data-pick'?: string;
}) {
  return (
    <button
      type="button"
      onPointerDown={onPointerDown}
      data-pick={pick}
      aria-label={`Supplier spot ${spot.n} · ${spot.name}`}
      aria-pressed={named}
      data-seat-spot={spot.n}
      className="flex h-11 min-w-11 select-none items-center justify-center"
    >
      <span
        className={`flex h-6 min-w-6 items-center justify-center gap-1 whitespace-nowrap rounded-full border bg-cream px-1.5 text-[11px] font-semibold tabular-nums text-ink shadow-sm ${
          picked ? 'border-terracotta ring-2 ring-terracotta/30' : 'border-ink/30'
        }`}
      >
        {spot.n}
        {named ? <span data-seat-spot-name="" className="font-medium">· {spot.name}</span> : null}
      </span>
    </button>
  );
}

/** "Supplier spots · N" in the legend — its list is who is where; picking one names that spot on the floor. */
export function SupplierSpotsLegend({ spots, onPick }: { spots: readonly SupplierSpot[]; onPick: (id: string) => void }) {
  return (
    <span className="pointer-events-auto inline-flex">
      <PickMenu
        label="Supplier spots"
        value={null}
        buttonText={`Supplier spots · ${formatCount(spots.length)}`}
        options={[...spots].sort((a, b) => a.n - b.n).map((s) => ({ key: s.id, label: `${s.n} · ${s.name}`, hint: s.hint }))}
        onPick={onPick}
        dataAttr="data-seat-spots"
        compact
        opensUp
        className="shrink-0 border border-ink/15"
      />
    </span>
  );
}
