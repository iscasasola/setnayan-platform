'use client';

/**
 * The Context Dock (Seat_Plan_Controls_Council_Verdict_2026-07-17 · §1). ONE
 * docked contextual surface that replaces the four competing per-object chromes
 * the canvas used to grow — the table-anchored popover, the floating pills, the
 * always-on marker micro-control scatter, and the per-seat × chips. One place to
 * look, one glass recipe, structurally incapable of occluding the selection.
 *
 * This file holds the presentational shell (ContextDock) + two shared pieces the
 * dock and AddTablePanel both use (ShapeGlyph, ShapePicker). All seat-plan state
 * + handlers stay in the 6k-line editor, which composes the verb rows and passes
 * them in as children — extract the shell, don't fork the logic.
 *
 * Kit (Atelier-Glass, owner-locked 2026-07-12): the dock is an `sn-glass` blur
 * surface that REPLACES the popover's blur (net blur count unchanged). Gold stays
 * on Auto Arrange — the dock's "Seat people" is emphasized, never gold. Every
 * touch target ≥44px on the phone sheet. Motion respects `prefers-reduced-motion`.
 */

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { Check, X } from 'lucide-react';
import { ActionButton, EqualRow } from '@/components/action-button';
// 🪑⚙ Tables, chairs, the room box and the wall rule come from the ONE seat-plan engine the supplier's Spaces uses too
// (DECISION_LOG 2026-11-20, "ONE SEAT-PLAN ENGINE FOR THE COUPLE AND THE SUPPLIER").
import {
  CHAIR_BOX_M,
  CHAIR_M,
  CHAIR_PX,
  TABLE_TYPE_CATALOG,
  SQUARE_SEATS,
  TABLE_TYPE_LABEL,
  chairBackDeg,
  shapeHintFor,
  tableGeometry,
  type TableShapeHint,
  type TableType,
} from '@/lib/seat-plan-engine';
import { formatCount } from '@/lib/format-number';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export type DockEdge = 'bottom' | 'top';
export type DockTone = 'neutral' | 'picked-guest' | 'picked-group' | 'notice' | 'edit-chairs';

const TONE_RING: Record<DockTone, string> = {
  neutral: 'border-ink/15',
  'picked-guest': 'border-terracotta/45',
  'picked-group': 'border-mulberry/40',
  notice: 'border-warn-300',
  'edit-chairs': 'border-mulberry/50',
};

/**
 * §1.1 — the docked shell. `variant='dock'` floats bottom-center of the canvas
 * (flipping to top-center when the selection would be occluded — the edge is
 * decided by the parent from a screen-space AABB test, passed in). Attached
 * panels expand AWAY from the occupied edge with a REAL measured max-height (the
 * 380px constant dies). `variant='sheet'` is the phone bottom sheet — its own
 * fixed-bottom surface with ≥44px rows, no flip.
 */
export function ContextDock({
  variant,
  edge = 'bottom',
  tone = 'neutral',
  glyph,
  name,
  boundsRef,
  panel,
  children,
  onDismiss,
}: {
  /** `inline` — the phone sheet's content IN THE FLOW (Details' right part):
   *  never fixed over the page (the Maker's rule, `MakerPage`). */
  variant: 'dock' | 'sheet' | 'inline';
  edge?: DockEdge;
  tone?: DockTone;
  /** Type glyph — echoed so the referent is never lost (§1.1). */
  glyph?: ReactNode;
  /** Name echo (table label / marker name). */
  name?: string;
  /** The canvas cell — measured to bound the attached panel's height. */
  boundsRef?: RefObject<HTMLElement | null>;
  /** Attached panel (SeatPeoplePanel / ShapePicker / booth picker). */
  panel?: ReactNode;
  /** The verb row. */
  children: ReactNode;
  /** Optional dismiss affordance for the pill/notice states. */
  onDismiss?: () => void;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const [panelMax, setPanelMax] = useState<number | null>(null);

  // §1.1 — measure the real gap between the bar and the opposite canvas edge, so
  // the attached panel scrolls inside a true max-height instead of a magic 380.
  useIsoLayoutEffect(() => {
    if (variant !== 'dock' || !panel) return;
    const measure = () => {
      const bar = barRef.current;
      const bounds = boundsRef?.current;
      if (!bar || !bounds) return;
      const b = bar.getBoundingClientRect();
      const r = bounds.getBoundingClientRect();
      const GAP = 12;
      const avail = edge === 'bottom' ? b.top - r.top - GAP : r.bottom - b.bottom - GAP;
      const next = Math.max(120, Math.round(avail));
      setPanelMax((cur) => (cur === null || Math.abs(cur - next) > 1 ? next : cur));
    };
    measure();
    const bounds = boundsRef?.current;
    const ro = bounds ? new ResizeObserver(measure) : null;
    if (bounds && ro) ro.observe(bounds);
    window.addEventListener('resize', measure);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [variant, panel, edge, boundsRef, name]);

  if (variant === 'sheet' || variant === 'inline') {
    // Phone bottom sheet (§1.3) — the dock's sibling density. Fixed to the thumb
    // zone; the whole sheet scrolls, so no measured max-height is needed.
    // `inline`: the same rows, in the flow of the column they are drawn in.
    return (
      <div
        onPointerDown={(e) => e.stopPropagation()}
        data-context-dock={variant}
        className={
          variant === 'inline'
            ? `border-b pb-3 pt-1 ${TONE_RING[tone]}`
            : `fixed inset-x-0 bottom-0 z-50 border-t bg-cream/95 pl-[max(1rem,var(--sn-safe-l))] pr-[max(1rem,var(--sn-safe-r))] pt-3 shadow-xl backdrop-blur-sm ${TONE_RING[tone]}`
        }
        style={variant === 'inline' ? undefined : { paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto flex max-w-md flex-col gap-2.5">
          {name !== undefined ? (
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink/70">
              {glyph}
              <span className="min-w-0 flex-1 truncate">{name}</span>
              {onDismiss ? (
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="Close"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink/70 hover:bg-ink/5"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          ) : null}
          {panel}
          {children}
        </div>
      </div>
    );
  }

  /* 🧰 THE BAR HOLDS ITS OWN STEPS (owner 6 Dec 2026: *"look at the inconsistent toolbar of the item selected"*). It was
     capped at 32 rem, so a booth's shape, W, L, Remove and Done ran PAST its right edge — Remove half outside, Done
     outside, the part's name squeezed to nothing. It now grows to the plan's width, and on a plan narrower than its
     steps it scrolls sideways inside its own edge rather than spilling over it. */
  const barBlock = (
    <div
      ref={barRef}
      className={`pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full border bg-cream/95 px-1.5 py-1 shadow-lg backdrop-blur-sm [scrollbar-width:none] ${TONE_RING[tone]}`}
    >
      {glyph !== undefined || name !== undefined ? (
        <span className="ml-1 flex min-w-0 max-w-[8rem] shrink items-center gap-1 text-ink/70">
          {glyph}
          {name !== undefined ? (
            <span className="min-w-0 truncate text-xs font-medium">{name}</span>
          ) : null}
        </span>
      ) : null}
      {children}
    </div>
  );

  /* The attached panel is a CARD of its own (the bar's ground, edge and shadow). The pickers are drawn for the phone
     sheet, where the sheet is their ground — floated over the plan with none, a booth's supplier list was text lying on
     the tables. Their sheet-divider top line is dropped here, where the card's edge already draws it. */
  const panelBlock = panel ? (
    <div
      className="pointer-events-auto w-[min(92vw,22rem)] overflow-y-auto rounded-xl border border-ink/10 bg-cream/95 shadow-lg backdrop-blur-sm [&>*:first-child]:border-t-0"
      style={panelMax !== null ? { maxHeight: `${panelMax}px` } : undefined}
    >
      {panel}
    </div>
  ) : null;

  // Bottom edge → panel above the bar (stack: panel, bar). Top edge → panel below
  // the bar (stack: bar, panel). The container is anchored to the occupied edge.
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 z-30 flex flex-col items-center gap-1.5 px-4 ${
        edge === 'bottom' ? 'bottom-4' : 'top-4'
      }`}
    >
      {edge === 'bottom' ? (
        <>
          {panelBlock}
          {barBlock}
        </>
      ) : (
        <>
          {barBlock}
          {panelBlock}
        </>
      )}
    </div>
  );
}

/**
 * A tiny footprint glyph per table shape family — the dock's type echo (§1.1)
 * and the shape picker's swatch (§4). Stroke inherits `currentColor`.
 */
export function ShapeGlyph({
  shape,
  className,
}: {
  shape: TableShapeHint;
  className?: string;
}) {
  const common = {
    className,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.4,
    'aria-hidden': true,
  } as const;
  switch (shape) {
    case 'round':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="5.4" />
        </svg>
      );
    case 'square':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="10" height="10" rx="1.4" />
        </svg>
      );
    case 'long_banquet':
      return (
        <svg {...common}>
          <rect x="1.5" y="5" width="13" height="6" rx="1.4" />
        </svg>
      );
    case 'family_head':
      return (
        <svg {...common}>
          <rect x="3" y="4.5" width="10" height="7" rx="1.2" />
          <line x1="3" y1="8" x2="13" y2="8" />
        </svg>
      );
    case 'sweetheart':
      return (
        <svg {...common}>
          <rect x="4" y="4.5" width="8" height="7" rx="3" />
        </svg>
      );
    case 'serpentine':
      return (
        <svg {...common}>
          <path d="M1.5 10c2-4 4.5-4 6.5 0s4.5 4 6.5 0" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="5.4" />
        </svg>
      );
  }
}


/**
 * 🪑 ONE CHAIR, SEEN FROM ABOVE (the 2 Dec 2026 drawing): the seat (`CHAIR_M`, 0.42 × 0.38 m, 0.09 m corners) and its
 * back on the side away from the table, filled when someone sits there. Drawn in metres inside a `CHAIR_PX` box, so
 * the floor, the style pictures and the 3D room (the same 0.42 m chair) agree. `backDeg` is `chairBackDeg` plus the
 * table's turn. Used as an SVG group (`<ChairGlyph>` inside a picture) or as its own `<svg>` (`ChairMark`, the floor).
 */
export function ChairGlyph({ x = 0, y = 0, scale = 1, backDeg, taken }: { x?: number; y?: number; scale?: number; backDeg: number; taken?: string | null }) {
  const { seatW, seatD, seatR, backD, backR } = CHAIR_M;
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale}) rotate(${(backDeg + 90).toFixed(1)})`} data-chair-glyph={taken ? 'taken' : 'blank'}>
      <rect
        x={-seatW / 2}
        y={-seatD / 2 + 0.02}
        width={seatW}
        height={seatD}
        rx={seatR}
        strokeWidth={0.04}
        className={taken ? undefined : 'fill-cream stroke-current'}
        style={taken ? { fill: taken, stroke: taken } : undefined}
      />
      <rect x={-seatW / 2} y={-seatD / 2 + 0.02 - backD} width={seatW} height={backD} rx={backR} className="fill-current" style={taken ? { fill: taken } : undefined} />
    </g>
  );
}

/** 🪑 The chair as its own picture, filling its `CHAIR_PX` spot on the floor (seating-editor's chairs). */
export function ChairMark({ backDeg, taken, className }: { backDeg: number; taken?: string | null; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox={`${-CHAIR_BOX_M / 2} ${-CHAIR_BOX_M / 2} ${CHAIR_BOX_M} ${CHAIR_BOX_M}`}
      className={`pointer-events-none absolute inset-0 h-full w-full overflow-visible ${className ?? ''}`}
    >
      <ChairGlyph backDeg={backDeg} taken={taken} />
    </svg>
  );
}

/**
 * 🖼 A table as a picture (the drawing's Style tiles): its top with the cloth's inset line, and every chair facing
 * away from it — drawn from the ONE `tableGeometry`, so the picture is the table the floor will draw.
 */
export function TablePicture({ shape, seats, className }: { shape: TableShapeHint; seats: number; className?: string }) {
  const geo = tableGeometry(shape, Math.max(1, seats));
  const k = CHAIR_PX / CHAIR_BOX_M; // metres → the geometry's units
  const edge = [...geo.seats, ...(geo.outline ?? [])];
  const reachX = Math.max(geo.hub.w / 2, ...edge.map((p) => Math.abs(p.x))) + CHAIR_PX / 2;
  const reachY = Math.max(geo.hub.h / 2, ...edge.map((p) => Math.abs(p.y))) + CHAIR_PX / 2;
  const top =
    geo.outline && geo.hub.shape === 'ribbon' ? (
      <path
        d={geo.outline.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + 'Z'}
        strokeWidth={2.5}
        className="fill-cream stroke-ink/50"
      />
    ) : geo.hub.shape === 'round' ? (
      <>
        <circle r={geo.hub.w / 2} strokeWidth={2.5} className="fill-cream stroke-ink/50" />
        <circle r={Math.max(4, geo.hub.w / 2 - 9)} strokeWidth={1.8} className="fill-none stroke-ink/15" />
      </>
    ) : (
      <>
        <rect x={-geo.hub.w / 2} y={-geo.hub.h / 2} width={geo.hub.w} height={geo.hub.h} rx={7} strokeWidth={2.5} className="fill-cream stroke-ink/50" />
        <rect
          x={-geo.hub.w / 2 + 7}
          y={-geo.hub.h / 2 + 7}
          width={Math.max(4, geo.hub.w - 14)}
          height={Math.max(4, geo.hub.h - 14)}
          rx={4}
          strokeWidth={1.8}
          className="fill-none stroke-ink/15"
        />
      </>
    );
  return (
    <svg
      aria-hidden
      viewBox={`${(-reachX).toFixed(1)} ${(-reachY).toFixed(1)} ${(reachX * 2).toFixed(1)} ${(reachY * 2).toFixed(1)}`}
      preserveAspectRatio="xMidYMid meet"
      className={className}
    >
      <g className="text-ink/50">
        {geo.seats.map((p, i) => (
          <ChairGlyph key={i} x={p.x} y={p.y} scale={k} backDeg={chairBackDeg(geo, p)} />
        ))}
      </g>
      {top}
    </svg>
  );
}

/** 🖼 The six style families in the drawing's words (Round · Square · Long · Head table · Sweetheart · Serpentine). */
export const SHAPE_FAMILIES: ReadonlyArray<{ label: string; shape: TableShapeHint }> = [
  { label: 'Round', shape: 'round' },
  { label: 'Square', shape: 'square' },
  { label: 'Long', shape: 'long_banquet' },
  { label: 'Head table', shape: 'family_head' },
  { label: 'Sweetheart', shape: 'sweetheart' },
  { label: 'Serpentine', shape: 'serpentine' },
];

/** The drawing's word for a table's style family. */
export const styleWord = (t: TableType): string => SHAPE_FAMILIES.find((f) => f.shape === shapeHintFor(t))?.label ?? 'Table';

const capacityOf = (t: TableType): number =>
  TABLE_TYPE_CATALOG.find((c) => c.type === t)?.defaultCapacity ?? 10;

/**
 * §4 — the visual style picker. 🖼 2 Dec 2026 drawing: six family PICTURES (each table drawn with its chairs,
 * `TablePicture`) and the seat count; the 13 stored types sit inside the families, picked by the seat count row.
 * The current style is ringed. Selecting a type previews it (`onPreview`) and shows a
 * one-line impact readout. Commit gate: a single tap applies when the table is
 * empty; an explicit Apply / Cancel appears when anyone is seated — `onApply`
 * fires only on Apply, never on select. Reused at create time via `mode='create'`.
 */
export function ShapePicker({
  value,
  seatedCount = 0,
  mode = 'change',
  onApply,
  onPreview,
  onCancel,
}: {
  value: TableType;
  seatedCount?: number;
  mode?: 'change' | 'create';
  onApply: (t: TableType) => void;
  onPreview?: (t: TableType | null) => void;
  onCancel?: () => void;
}) {
  // In change mode with seated guests, a pick is staged until Apply. Empty tables
  // (and create mode) apply on the single tap.
  const [pending, setPending] = useState<TableType | null>(null);
  const gated = mode === 'change' && seatedCount > 0;

  const choose = (t: TableType) => {
    if (t === value && !pending) return;
    if (gated) {
      setPending(t);
      onPreview?.(t);
    } else {
      onApply(t);
    }
  };

  const shown = pending ?? value;
  const newCap = capacityOf(shown);
  const impact =
    pending && seatedCount > newCap
      ? `${formatCount(seatedCount - newCap)} guest${seatedCount - newCap === 1 ? '' : 's'} will need reseating`
      : pending
        ? `keeps all ${formatCount(seatedCount)} seated`
        : null;

  const shownFamily = shapeHintFor(shown);
  return (
    <div className="w-full border-t border-ink/10 pt-2" data-seat-style-picker="">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
          {mode === 'create' ? 'Table style' : 'Style'}
        </span>
        {onCancel ? (
          <button
            type="button"
            onClick={() => {
              onPreview?.(null);
              onCancel();
            }}
            aria-label="Close table style"
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink/70 hover:bg-ink/5"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      {/* 🖼 The drawing's Style (2 Dec 2026): six pictures, the table drawn with its chairs, and its seat count. The 13
          stored types sit inside the families; the seat count under the pictures picks between them. */}
      <div className="grid grid-cols-3 gap-2">
        {SHAPE_FAMILIES.map((fam) => {
          const types = TABLE_TYPE_CATALOG.filter((t) => t.shapeHint === fam.shape);
          if (types.length === 0) return null;
          const active = shownFamily === fam.shape;
          // the family's picture: the current table's own size when it is this family, else the family's middle size
          const pictured = active ? shown : types[Math.floor((types.length - 1) / 2)]!.type;
          const caps = types.map((t) => t.defaultCapacity);
          const range =
            fam.shape === 'square'
              ? `${formatCount(SQUARE_SEATS.min)}–${formatCount(SQUARE_SEATS.max)} seats`
              : caps.length > 1
                ? `${formatCount(Math.min(...caps))}–${formatCount(Math.max(...caps))} seats`
                : fam.shape === 'serpentine'
                  ? `1–${formatCount(caps[0]!)} seats`
                  : `${formatCount(caps[0]!)} seats`;
          return (
            <button
              key={fam.shape}
              type="button"
              data-seat-style={fam.shape}
              onClick={() => choose(active ? shown : pictured)}
              aria-pressed={active}
              aria-label={`${fam.label}, ${range}`}
              className={`flex min-h-11 flex-col items-center gap-1 rounded-xl px-1.5 pb-2 pt-1.5 text-center transition ${
                active ? 'bg-terracotta/[0.06] ring-2 ring-inset ring-terracotta' : 'ring-1 ring-inset ring-ink/15 hover:bg-ink/[0.03]'
              }`}
            >
              <TablePicture shape={fam.shape} seats={capacityOf(pictured)} className="h-14 w-full max-w-24" />
              <span className="text-sn-md font-semibold leading-tight text-ink">{fam.label}</span>
              <span className="text-sn-xs leading-tight text-ink/70">{range}</span>
            </button>
          );
        })}
      </div>
      {(() => {
        // the seat count inside the picked family: one choice per stored type (Round 8 · 10 · 12)
        const types = TABLE_TYPE_CATALOG.filter((t) => t.shapeHint === shownFamily);
        if (types.length < 2) return null;
        return (
          <div className="mt-2 flex items-center gap-2 px-1" role="group" aria-label="Seats">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">Seats</span>
            <div className="flex flex-1 flex-wrap gap-1.5">
              {types.map((t) => {
                const on = shown === t.type;
                return (
                  <button
                    key={t.type}
                    type="button"
                    data-seat-style-count={t.type}
                    onClick={() => choose(t.type)}
                    aria-pressed={on}
                    aria-label={t.label}
                    className={`min-h-11 min-w-11 rounded-full px-3 text-sn-base font-semibold tabular-nums transition ${
                      on ? 'bg-ink text-cream' : 'bg-ink/[0.05] text-ink hover:bg-ink/[0.09]'
                    }`}
                  >
                    {formatCount(t.defaultCapacity)}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}
      {gated && pending ? (
        <div className="mt-2 border-t border-ink/10 pt-2">
          <p
            className={`mb-2 px-1 text-xs leading-snug ${
              seatedCount > newCap ? 'text-warn-800' : 'text-ink/70'
            }`}
          >
            {value === pending
              ? `Already a ${TABLE_TYPE_LABEL[pending].toLowerCase()}.`
              : `Change to ${TABLE_TYPE_LABEL[pending].toLowerCase()} — ${impact}.`}
          </p>
          <EqualRow>
            <ActionButton
              tone="neutral"
              icon={X}
              label="Cancel"
              onClick={() => {
                setPending(null);
                onPreview?.(null);
              }}
            />
            <ActionButton
              tone="brand"
              main
              icon={Check}
              label="Apply"
              onClick={() => {
                onPreview?.(null);
                if (pending !== value) onApply(pending);
                setPending(null);
              }}
              disabled={pending === value}
            />
          </EqualRow>
        </div>
      ) : null}
    </div>
  );
}

/** Re-export for callers that want the shape family of a live table type. */
export { shapeHintFor };
