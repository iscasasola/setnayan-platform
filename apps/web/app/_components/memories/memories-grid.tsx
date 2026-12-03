'use client';

/**
 * memories-grid.tsx — 🖼 THE MEMORIES GRID, ONE PIECE (owner 3 Dec 2026: *"the portfolio should look similar to the grid
 * styles of memories. it should display the similar practices"* → "Approve all" on
 * `prototypes/long_press_select_2026-12-03/`). Moved out of `event-memories-gallery.tsx` unchanged, so the supplier
 * Portfolio draws the SAME grid instead of a second one:
 *
 *   · NO FRAME, EDGE TO EDGE: square tiles, 1.5 px gaps, no rounded corners; the house gutter only where words sit.
 *   · THE COLUMNS FOLLOW THE ZOOM, LIKE APPLE PHOTOS: phone 3 ↔ 5 ↔ 7 ↔ 1 by pinch, desktop 6 · 9 · 12 · 16 with
 *     − / + (and a trackpad pinch) — ONE step per gesture (`use-grid-pinch.ts`), remembered on this device.
 *   · STICKY HEADS "name · count" over one continuous grid (moments, challenges, albums).
 *   · THE TILE: a `<button>` with a non-draggable `<img>` — never a link (a link brings back the iOS link preview) — that
 *     takes the select machine's props (`use-photo-select.ts`) and draws its marks.
 * 🔒 `app/_components/memories/portfolio-and-memories-share-one-grid.test.ts`.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CheckSquare, Minus, Plus } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { InfoTip } from '@/app/_components/info-tip';
import {
  DESK_FROM_PX,
  WIDE_FROM_PX,
  ZOOM_KEY_DESK,
  ZOOM_KEY_PHONE,
  defaultFor,
  isDense,
  readColumns,
  stepColumns,
  stepsFor,
  type ZoomScale,
} from '@/lib/gallery-zoom';
import { useGridPinch } from './use-grid-pinch';
import { PickMarks } from './photo-select-bar';
import type { SelectTileProps } from './use-photo-select';

export function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function writeLocal(key: string, v: string) {
  try {
    window.localStorage.setItem(key, v);
  } catch {
    /* per-viewer convenience only */
  }
}

function useScale(): ZoomScale {
  const [scale, setScale] = useState<ZoomScale>('phone');
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${DESK_FROM_PX}px)`);
    const wide = window.matchMedia(`(min-width: ${WIDE_FROM_PX}px)`);
    const on = () => setScale(wide.matches ? 'wide' : mq.matches ? 'desk' : 'phone');
    on();
    mq.addEventListener('change', on);
    wide.addEventListener('change', on);
    return () => {
      mq.removeEventListener('change', on);
      wide.removeEventListener('change', on);
    };
  }, []);
  return scale;
}

/** The remembered column count for this scale — localStorage may be refused (a private window); then the default. */
function useColumns(scale: ZoomScale): [number, (next: number) => void] {
  const key = scale === 'phone' ? ZOOM_KEY_PHONE : ZOOM_KEY_DESK;
  const [cols, setCols] = useState<number>(() => defaultFor(scale));
  useEffect(() => setCols(readColumns(readLocal(key), scale)), [key, scale]);
  const setTo = useCallback(
    (next: number) => {
      setCols(next);
      writeLocal(key, String(next));
    },
    [key],
  );
  return [cols, setTo];
}

export type GridZoom = {
  scale: ZoomScale;
  cols: number;
  dense: boolean;
  steps: readonly number[];
  gridRef: RefObject<HTMLDivElement | null>;
  /** One step fewer (−1) or more (+1) columns. */
  snap: (dir: 1 | -1) => void;
};

/** The zoom the grid wears — pinch and ⌃ + wheel step it ONE step per gesture, − / + on a desktop. */
export function useGridZoom(): GridZoom {
  const scale = useScale();
  const [cols, setCols] = useColumns(scale);
  const gridRef = useRef<HTMLDivElement>(null);
  const stepFrom = useCallback((c: number, dir: 1 | -1) => stepColumns(c, dir, scale), [scale]);
  const { snap } = useGridPinch({ gridRef, cols, stepFrom, setCols });
  return { scale, cols, dense: isDense(cols), steps: stepsFor(scale), gridRef, snap };
}

/** The grid's rows: square cells, 1.5 px gaps, as many across as the zoom says (`--mem-cols`). */
export const MEMORIES_GRID_CLASS = 'grid gap-[1.5px] [grid-template-columns:repeat(var(--mem-cols),minmax(0,1fr))]';

/**
 * The edge-to-edge wrapper that carries the zoom, so every group under it — moments, challenges, albums — scales and
 * snaps as one. `bleed` = the host already runs edge to edge (Portfolio's panel); otherwise the grid cancels the event
 * layout's gutter (px-4 · sm:px-6 · lg:px-8).
 */
export function MemoriesGridFrame({
  zoom,
  bleed = false,
  tour,
  searchResults = false,
  data,
  children,
}: {
  zoom: GridZoom;
  bleed?: boolean;
  /** The spotlight's `data-tour` token for this grid (the Memories tour's grid stop). */
  tour?: string;
  /** 📌 Where a search's results draw — pinned under the chrome (`lib/search-pin.ts`). */
  searchResults?: boolean;
  data?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <div
      ref={zoom.gridRef}
      data-memories-grid=""
      data-search-results={searchResults ? '' : undefined}
      data-tour={tour}
      {...data}
      className={`touch-pan-y ${bleed ? '' : '-mx-4 sm:-mx-6 lg:-mx-8'}`}
      style={{ ['--mem-cols' as string]: String(zoom.cols) }}
    >
      {children}
    </div>
  );
}

/** − / + on a desktop (the phone pinches) — and Select beside them where the screen offers select. */
export function GridZoomButtons({ zoom, onSelect = null }: { zoom: GridZoom; onSelect?: (() => void) | null }) {
  if (zoom.scale === 'phone') return null;
  return (
    <span className="inline-flex gap-1.5" data-memories-zoom="">
      {onSelect ? <ActionButton tone="neutral" icon={CheckSquare} label="Select" onClick={onSelect} data-select-start="" /> : null}
      <ActionButton tone="neutral" iconOnly icon={Minus} label="Fewer columns" disabled={zoom.cols === zoom.steps[0]} onClick={() => zoom.snap(-1)} />
      <ActionButton tone="neutral" iconOnly icon={Plus} label="More columns" disabled={zoom.cols === zoom.steps[zoom.steps.length - 1]} onClick={() => zoom.snap(1)} />
    </span>
  );
}

/** A sticky moment / challenge / album heading over the full-width grid. `top` = where it sticks (under the top bar). */
export function MomentHead({ label, time = null, tip = null, top = 'top-14' }: { label: string; time?: string | null; tip?: string | null; top?: string }) {
  return (
    <div className={`sticky ${top} z-[3] flex items-baseline justify-between gap-3 bg-paper/90 px-4 pb-1.5 pt-2.5 backdrop-blur sm:px-6 lg:px-8`} data-memories-head="">
      {tip ? (
        <InfoTip label={label} labelClassName="text-sn-lg font-semibold text-ink" align="start">
          {tip}
        </InfoTip>
      ) : (
        <span className="min-w-0 truncate text-sn-lg font-semibold text-ink">{label}</span>
      )}
      {time ? <span className="shrink-0 font-mono text-sn-2xs tracking-[0.1em] text-ink/55">{time}</span> : null}
    </div>
  );
}

/**
 * ONE TILE — the button, its picture and the select marks. The screen draws its own marks inside (`children`: the
 * Memories "Hidden" pill, the clip ▶, who took it); they sit in `.sn-pick-ph` with the picture so a picked tile draws
 * in as one. `sel` = the select machine's props (absent: a plain open-on-tap tile).
 */
export function GridTile({
  src,
  label,
  onOpen,
  sel,
  picked = false,
  holding = false,
  dense = false,
  dim = false,
  blur = false,
  children = null,
  data,
}: {
  src: string | null;
  label: string;
  onOpen: (() => void) | null;
  sel?: SelectTileProps;
  picked?: boolean;
  holding?: boolean;
  dense?: boolean;
  /** Hidden from Memories (kept): drawn faint and grey. */
  dim?: boolean;
  /** Held back by the content screen: the picture blurred. */
  blur?: boolean;
  /** Drawn when there is no picture yet ("Processing"), and the screen's own marks. */
  children?: ReactNode;
  data?: Record<string, string>;
}) {
  return (
    <button
      type="button"
      {...(sel ?? { onClick: onOpen ?? undefined })}
      disabled={!src && !sel}
      aria-label={label}
      {...data}
      className={`relative block aspect-square w-full overflow-hidden bg-ink/[0.06] p-0 ${dim ? 'opacity-40 grayscale' : ''}`}
    >
      <span className="sn-pick-ph absolute inset-0 overflow-hidden">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" loading="lazy" decoding="async" draggable={false} className={`absolute inset-0 h-full w-full object-cover ${blur ? 'blur-[10px]' : ''}`} />
        ) : null}
        {children}
      </span>
      <PickMarks picked={picked} holding={holding} dense={dense} />
    </button>
  );
}
