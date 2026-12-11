'use client';

import { useRef, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { useRevealOnOpen } from '@/app/_components/reveal-on-open';
import { formatCount } from '@/lib/format-number';
import { VipMark } from './vip-mark';

/**
 * 🪑 THE TABLE PICKER (seat plan part 2b, owner approved 10 Dec 2026 — spec PR #8979, renders `phone-tables`,
 * `phone-table-open`, `phone-table-open-2`).
 *
 * The dark table bar's title opens it: every table, one line each — name · VIP · its fill dots in the group colours ·
 * seated/chairs · ▾. A tap on a line seats there (the bar moves to that table). ▾ opens ONE table under its line (the
 * open table: its chairs, the Guests' map, See it in 3D, and the guest's Find your seat card); opening another closes
 * it (owner, 11 Dec 2026: *"we must not allow multiple rows expanded. Just keep 1 so it will not be graphic
 * intensive."*). A closed line draws only its fill dots — never a map, never a room.
 *
 * With a guest picked (the card's "Not seated", or the bar's "Pick another table"): the head says "Seat Lorna + 1 at…",
 * a table with room says which chair they get ("Seat 8", in ink), one without room enough says how many are free, and
 * a full one is dimmed and can't be pressed.
 *
 * Presentational: the editor hands in the rows and every handler; it holds the one `openKey`.
 */

export type PickerRow = {
  key: string;
  label: string;
  vip: boolean;
  /** One per chair in order — the guest's group colour, or null for an empty chair. */
  dots: readonly (string | null)[];
  seated: number;
  capacity: number;
  /** The bar's table ("here"). */
  here: boolean;
  /** Only with a guest picked: what this table can do for them. */
  fit?: { kind: 'seat'; chair: number } | { kind: 'some'; free: number } | { kind: 'full' };
};

export function SeatTablePicker({
  open,
  onClose,
  head,
  seated,
  base,
  rows,
  openKey,
  onToggle,
  onChoose,
  renderOpen,
}: {
  open: boolean;
  onClose: () => void;
  /** "Tables", or "Seat Lorna + 1 at…" with a guest picked. */
  head: string;
  /** "102 of 119 seated" — the editor's own counts (`countSeated`, `countStillToSeat`). */
  seated: number;
  base: number;
  rows: readonly PickerRow[];
  /** The ONE open table (null = none). */
  openKey: string | null;
  onToggle: (key: string) => void;
  onChoose: (key: string) => void;
  /** The open table's body, drawn only under the one open line. */
  renderOpen: (key: string) => ReactNode;
}) {
  return (
    <Sheet open={open} onClose={onClose} labelledById="seat-table-picker-title">
      <div className="flex min-w-0 flex-col pb-[max(1rem,env(safe-area-inset-bottom))]" data-seat-picker="">
        <div className="flex min-h-14 items-center gap-2 border-b border-ink/10 pl-4 pr-14">
          <h2 id="seat-table-picker-title" className="min-w-0 flex-1 truncate text-sn-lg font-semibold text-ink">
            {head}
          </h2>
          <span className="shrink-0 text-sn-md tabular-nums text-ink/70" data-seat-picker-count="">
            {formatCount(seated)} of {formatCount(base)} seated
          </span>
        </div>
        <ul className="flex min-w-0 flex-col">
          {rows.map((r) => (
            <PickerLine key={r.key} r={r} isOpen={openKey === r.key} onChoose={onChoose} onToggle={onToggle} renderOpen={renderOpen} />
          ))}
        </ul>
      </div>
    </Sheet>
  );
}

/** One table's line. Its open table reveals through the ONE shared reveal (`useRevealOnOpen`, owner 2026-11-04). */
function PickerLine({
  r,
  isOpen,
  onChoose,
  onToggle,
  renderOpen,
}: {
  r: PickerRow;
  isOpen: boolean;
  onChoose: (key: string) => void;
  onToggle: (key: string) => void;
  renderOpen: (key: string) => ReactNode;
}) {
  const line = useRef<HTMLLIElement | null>(null);
  const intend = useRevealOnOpen(isOpen, () => ({ head: line.current }));
  const fit = r.fit;
  const full = fit?.kind === 'full';
  const right =
    fit?.kind === 'seat' ? `Seat ${formatCount(fit.chair)}` : fit?.kind === 'some' ? `${formatCount(fit.free)} free` : full ? 'Full' : `${formatCount(r.seated)}/${formatCount(r.capacity)}`;
  return (
    <li ref={line} className="border-b border-ink/10" data-seat-picker-row={r.key} data-open={isOpen ? '' : undefined}>
      <div className={`flex min-w-0 items-center gap-1 pr-2 ${r.here && !fit ? 'bg-ink/5' : ''}`}>
        <button
          type="button"
          disabled={full}
          onClick={() => onChoose(r.key)}
          aria-label={`${fit ? 'Seat them at' : 'Seat at'} ${r.label}, ${formatCount(r.seated)} of ${formatCount(r.capacity)} seats`}
          className={`grid min-h-14 min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 pl-4 text-left ${full ? 'opacity-40' : ''}`}
          data-seat-picker-choose={r.key}
        >
          <span className="flex min-w-0 items-baseline gap-1.5">
            <b className="truncate text-sn-base font-semibold text-ink">{r.label}</b>
            {r.vip ? <VipMark /> : null}
            {r.here && !fit ? <span className="shrink-0 text-sn-sm text-ink/70">here</span> : null}
          </span>
          <span aria-hidden className="grid h-1.5 min-w-0 auto-cols-fr grid-flow-col gap-0.5" data-seat-picker-dots="">
            {r.dots.map((c, i) =>
              c ? (
                <i key={i} className="block rounded-sm" style={{ backgroundColor: c }} />
              ) : (
                <i key={i} className="block rounded-sm ring-1 ring-inset ring-ink/25" />
              ),
            )}
          </span>
          <span
            className={`shrink-0 text-sn-md tabular-nums ${fit?.kind === 'seat' ? 'font-semibold text-ink' : 'text-ink/70'}`}
            data-seat-picker-fit={fit?.kind ?? undefined}
          >
            {right}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (!isOpen) intend();
            onToggle(r.key);
          }}
          aria-expanded={isOpen}
          aria-label={`${isOpen ? 'Close' : 'Look at'} ${r.label}`}
          className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink/70 before:absolute before:inset-1 before:rounded-full before:bg-ink/5 before:content-[''] [&>svg]:relative"
          data-seat-picker-more={r.key}
        >
          {isOpen ? <ChevronUp aria-hidden className="h-4 w-4" strokeWidth={2} /> : <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={2} />}
        </button>
      </div>
      {/* 🔒 ONE open table: only the open line draws its body (lib/one-open-table-one-3d.test.ts). */}
      {isOpen ? renderOpen(r.key) : null}
    </li>
  );
}
