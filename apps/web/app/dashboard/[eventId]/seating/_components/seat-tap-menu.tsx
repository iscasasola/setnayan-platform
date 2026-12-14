'use client';

/**
 * 👆 THE SMALL MENU ON WHAT YOU TAP (owner 8 Dec 2026; drawing PR #8920 approved 9 Dec 2026, DECISION_LOG 2026-12-09
 * "SEAT PLAN TAP MENU — DRAWING APPROVED (#8920)"). It is `ContextDock`'s new face for Guests › Seats › 2D: the picked
 * table's and the picked part's controls (the editor's `tableBar` and `partBar`) are drawn HERE, as one small card
 * anchored to the piece, instead of a bar over the thumb row.
 *
 *   · One name line, then ONE row of at most three actions (`tapMenuFor`, lib/seat-plan-tap-menu.ts), then More (⋯).
 *   · It stands above the piece, below when there is no room, never on it, 8 px inside the floor (`tapMenuPlace`). It
 *     rides with the piece while the plan pans (measured each frame, written to the DOM — no re-render per frame).
 *   · NO DIM behind it (decision 1): the plan stays live. What it opens (More, a picker) is the house `Sheet`, which
 *     dims and locks as every layer on top does (K3).
 *   · A number action (Seats, Size, Slide, Width, Height) turns the same card into one line with a back arrow.
 *   · It fades while the piece is dragged (Quick) and comes back where it lands (Release). Reduced motion: no fade.
 *   · Off screen, the card becomes a chip on that edge naming the piece; a tap brings it back.
 *   · Tapping empty floor lets go (the editor's own clear) — there is no Done button.
 *   · Pieces on top of each other: the name line says "1 of 2" (`here`); its press opens "What is here", a short list
 *     in the house `Sheet`, and a row picks that piece (drawing § 3, "Pieces that overlap").
 *
 * Every press reaches the editor's shipped handler (passed in); nothing here writes. 🔒
 * app/dashboard/[eventId]/seating/_components/the-tap-menu-stands-on-the-plan.test.ts
 */
import { isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  Armchair,
  ArrowLeft,
  ArrowLeftRight,
  MoveVertical,
  ChevronRight,
  Columns2,
  Eraser,
  Eye,
  FlipHorizontal2,
  Layers,
  Maximize2,
  MoreHorizontal,
  MoveHorizontal,
  Navigation,
  Plus,
  RotateCw,
  Ruler,
  Shapes,
  Store,
  Users,
} from 'lucide-react';
import { ActionButton, type ActionButtonProps } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { formatCount } from '@/lib/format-number';
import { tapMenuPlace, type TapAction } from '@/lib/seat-plan-tap-menu';
import { TableSheetBoundary } from './table-sheet-boundary';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** 👆 Each action's word and icon (icon + word on every action, drawing § 8; More is the three dots alone). */
const TAP_LOOK: Record<TapAction, { label: string; icon: ActionButtonProps['icon'] }> = {
  turn: { label: 'Turn', icon: RotateCw },
  seats: { label: 'Seats', icon: Armchair },
  style: { label: 'Style', icon: Shapes },
  flip: { label: 'Flip', icon: FlipHorizontal2 },
  people: { label: 'People', icon: Users },
  'pick-supplier': { label: 'Pick a supplier', icon: Store },
  'change-supplier': { label: 'Change', icon: ArrowLeftRight },
  size: { label: 'Size', icon: Maximize2 },
  height: { label: 'Height', icon: MoveVertical },
  slide: { label: 'Slide', icon: MoveHorizontal },
  width: { label: 'Width', icon: Ruler },
  tunnel: { label: 'Tunnel', icon: Plus },
  'open-close': { label: 'Open it', icon: Columns2 },
  'leads-to': { label: 'Leads to', icon: Navigation },
  'one-more': { label: 'One more', icon: Plus },
  'room-size': { label: 'Room size', icon: Ruler },
  'edit-in-room': { label: 'Edit in Room', icon: ChevronRight },
  'edit-in-tables': { label: 'Edit in Tables', icon: ChevronRight },
  'take-over': { label: 'Take over', icon: Eye },
  'clear-table': { label: 'Clear this table', icon: Eraser },
};
export function tapActionLook(a: TapAction): { label: string; icon: ActionButtonProps['icon'] } {
  return TAP_LOOK[a];
}

export type TapMenuButton = {
  key: TapAction;
  label: string;
  icon: ActionButtonProps['icon'];
  /** The one filled button of the row (Pick a supplier, People, Take over). */
  main?: boolean;
  disabled?: boolean;
  /** A press that does it (Turn, Pick a supplier, Edit in Room…). */
  onClick?: () => void;
  /** A number action: the card turns into this one line, with a back arrow. */
  strip?: ReactNode;
};

/** 👆 The pieces under the tap that picked this one (drawing § 3, "1 of 2"), and how to pick another of them. */
export type TapMenuHere = {
  n: number;
  of: number;
  /** Top first, as the tap meets them. */
  rows: ReadonlyArray<{ key: string; name: string }>;
  onPick: (key: string) => void;
};

export function SeatTapMenu({
  pickKey,
  floor,
  name,
  glyph,
  fact,
  buttons,
  more,
  moreTitle,
  note,
  hidden,
  unarmed,
  insetTop = 0,
  onBringBack,
  marks,
  here,
}: {
  /** The picked piece's `data-pick` key (`table:<id>`, `vpart:door:<id>`, `booth:<id>`…) — what the card is anchored to. */
  pickKey: string;
  /** The floor the card stands in (the plan's region). */
  floor: HTMLElement | null;
  name: string;
  glyph?: ReactNode;
  /** One fact after the name ("8 of 10 seated", "2 × 1 m"). */
  fact?: string;
  buttons: readonly TapMenuButton[];
  /** Everything else this piece has (More, ⋯), drawn in the house Sheet; `close` shuts it (a step that needs the plan,
   *  such as Swap or Link, closes it first). Null: no More. */
  more: ((close: () => void) => ReactNode) | null;
  moreTitle?: string;
  /** A line the editor says about this piece (an armed swap, a seat step's Undo). */
  note?: ReactNode;
  /** While the piece is dragged: faded out, no press. */
  hidden?: boolean;
  /** Just picked: drawn, but takes no press yet (the click that follows the picking tap lands on nothing). */
  unarmed?: boolean;
  /** What covers the floor's top (the pinned row), in px: the card never tucks under it. */
  insetTop?: number;
  /** The off-screen chip's press: bring the piece back into view. */
  onBringBack: () => void;
  /** The guards' and tests' anchors (`data-seat-table-bar`, `data-seat-part-bar`), kept on the card. */
  marks: Record<`data-${string}`, string>;
  /** Several pieces under the tap: "1 of 2" on the name line, and What is here. */
  here?: TapMenuHere | null;
}) {
  const card = useRef<HTMLDivElement>(null);
  const [strip, setStrip] = useState<TapAction | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [hereOpen, setHereOpen] = useState(false);
  const [edge, setEdge] = useState<'top' | 'bottom' | 'left' | 'right' | null>(null);
  const titleId = useId();
  const hereTitleId = useId();
  // A new pick starts on the row, with More shut.
  useEffect(() => {
    setStrip(null);
    setMoreOpen(false);
    setHereOpen(false);
  }, [pickKey]);

  /* 📍 Placed every frame from the piece's box on screen: a pan or a pinch writes the plan's transform straight to the
     DOM (no re-render), so the card must look for itself to ride with the piece. One rect read a frame. */
  useIsoLayoutEffect(() => {
    if (!floor) return;
    let frame = 0;
    let lastEdge: typeof edge = null;
    const place = () => {
      frame = requestAnimationFrame(place);
      const el = card.current;
      const anchor = floor.querySelector(`[data-pick="${CSS.escape(pickKey)}"]`);
      if (!el || !anchor) return;
      const f = floor.getBoundingClientRect();
      // The piece, and the turn dot over a picked table when it shows: the card never lies on the dot (iOS walk, 9 Dec).
      let { left: l, top: t, right: r, bottom: b } = anchor.getBoundingClientRect();
      if (pickKey.startsWith('table:')) {
        for (const extra of floor.querySelectorAll('[data-seat-turn-handle], [data-seat-turn-line]')) {
          const x = extra.getBoundingClientRect();
          if (x.width + x.height === 0) continue;
          l = Math.min(l, x.left);
          t = Math.min(t, x.top);
          r = Math.max(r, x.right);
          b = Math.max(b, x.bottom);
        }
      }
      const piece = { left: l - f.left, top: t - f.top, width: r - l, height: b - t };
      // Off the floor altogether: a chip on that edge instead of a card floating over nothing.
      const off =
        piece.top + piece.height < insetTop ? 'top' : piece.top > f.height ? 'bottom' : piece.left + piece.width < 0 ? 'left' : piece.left > f.width ? 'right' : null;
      if (off !== lastEdge) {
        lastEdge = off;
        setEdge(off);
      }
      const at = tapMenuPlace({ piece, menu: { width: el.offsetWidth, height: el.offsetHeight }, floor: { width: f.width, height: f.height }, insetTop });
      const x = off === 'left' ? 8 : off === 'right' ? f.width - el.offsetWidth - 8 : at.left;
      const y = off === 'top' ? insetTop + 8 : off === 'bottom' ? f.height - el.offsetHeight - 8 : at.top;
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      el.dataset.side = off ? 'edge' : at.side;
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [floor, pickKey, insetTop]);

  const stripBtn = strip ? buttons.find((b) => b.key === strip) : null;
  return (
    <>
      <div
        ref={card}
        {...marks}
        data-seat-tap-menu={pickKey}
        role="toolbar"
        aria-label={`${name} — what you can do`}
        className={`sn-glass absolute left-0 top-0 z-sn-raised flex max-w-[calc(100%-16px)] flex-col gap-1 rounded-xl px-1.5 py-1.5 dark:shadow-none ${
          hidden ? 'pointer-events-none opacity-0' : unarmed ? 'pointer-events-none opacity-100' : 'pointer-events-auto opacity-100'
        }`}
        style={{
          // Starts out of sight until the first frame places it (never a flash at the floor's corner).
          transform: 'translate(-9999px, 0)',
          // Fades out on Quick as a drag starts, back on Release where the piece lands (drawing § 3). Opacity only; the
          // house reduced-motion rule (globals.css) makes it a cut.
          transition: `opacity ${hidden ? 'var(--sn-m-quick)' : 'var(--sn-m-release)'} var(--sn-m-settle)`,
        }}
      >
        {edge ? (
          // Off screen: the chip names the piece; a tap brings it back.
          <ActionButton tone="neutral" quiet icon={isValidElement(glyph) ? glyph : Eye} label={`${name} · Show`} onClick={onBringBack} data-seat-tap-menu-chip={edge} />
        ) : stripBtn?.strip ? (
          <div className="flex min-w-0 items-center gap-1" data-seat-tap-menu-strip={stripBtn.key}>
            <ActionButton tone="neutral" quiet iconOnly icon={ArrowLeft} label="Back" onClick={() => setStrip(null)} className="!h-11 !w-11 shrink-0" />
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">{stripBtn.strip}</div>
          </div>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-1">
              <p className="flex min-w-0 flex-1 items-center gap-1.5 px-1.5 text-sn-sm text-ink/70" data-seat-tap-menu-name="">
                {glyph ? <span aria-hidden className="inline-flex shrink-0">{glyph}</span> : null}
                <span className="min-w-0 truncate font-semibold text-ink">{name}</span>
                {fact ? <span className="shrink-0 tabular-nums">· {fact}</span> : null}
              </p>
              {here ? (
                // 👆 "1 of 2" on the name line (drawing § 3): more pieces lie under this tap. The press lists them (What is
                // here); tapping the spot again still walks to the next one.
                <ActionButton
                  tone="neutral"
                  quiet
                  icon={Layers}
                  label={`${formatCount(here.n)} of ${formatCount(here.of)}`}
                  name={`${formatCount(here.n)} of ${formatCount(here.of)} here — what is here`}
                  aria-haspopup="dialog"
                  onClick={() => setHereOpen(true)}
                  data-seat-tap-here={`${here.n}/${here.of}`}
                  className="shrink-0 tabular-nums"
                />
              ) : null}
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-1">
              {buttons.map((b) => (
                <ActionButton
                  key={b.key}
                  tone={b.main ? 'brand' : 'neutral'}
                  main={b.main}
                  quiet={!b.main}
                  icon={b.icon}
                  label={b.label}
                  disabled={b.disabled}
                  onClick={() => (b.strip ? setStrip(b.key) : b.onClick?.())}
                  data-seat-tap-action={b.key}
                  className="shrink-0"
                />
              ))}
              {more ? (
                <ActionButton
                  tone="neutral"
                  quiet
                  iconOnly
                  icon={MoreHorizontal}
                  label={`More for ${name}`}
                  aria-haspopup="dialog"
                  onClick={() => setMoreOpen(true)}
                  data-seat-tap-more=""
                  className="!h-11 !w-11 shrink-0"
                />
              ) : null}
            </div>
            {note ? <div className="min-w-0 px-1">{note}</div> : null}
          </>
        )}
      </div>
      {more && moreOpen ? (
        <Sheet open onClose={() => setMoreOpen(false)} labelledById={titleId}>
          <div className="flex min-w-0 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3" data-seat-tap-more-sheet={pickKey}>
            <h2 id={titleId} className="flex min-h-11 items-center gap-1.5 pr-10 text-sn-xl font-semibold leading-snug text-ink">
              {glyph ? <span aria-hidden className="inline-flex shrink-0">{glyph}</span> : null}
              <span className="min-w-0 truncate">{moreTitle ?? name}</span>
            </h2>
            {/* 🧯 A throw while the More draws stays in the sheet (`TableSheetBoundary`), never the whole plan. */}
            <TableSheetBoundary onClose={() => setMoreOpen(false)}>{more(() => setMoreOpen(false))}</TableSheetBoundary>
          </div>
        </Sheet>
      ) : null}
      {here && hereOpen ? (
        <Sheet open onClose={() => setHereOpen(false)} labelledById={hereTitleId}>
          <div className="flex min-w-0 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3" data-seat-tap-here-sheet={pickKey}>
            <h2 id={hereTitleId} className="flex min-h-11 items-center pr-10 text-sn-xl font-semibold leading-snug text-ink">
              What is here
            </h2>
            <div className="flex min-w-0 flex-col gap-1" role="list">
              {here.rows.map((r) => (
                <div key={r.key} role="listitem" className="min-w-0">
                  <ActionButton
                    tone="neutral"
                    quiet={r.key !== pickKey}
                    icon={r.key === pickKey ? Eye : ChevronRight}
                    label={r.name}
                    name={r.key === pickKey ? `${r.name} — picked now` : `Pick ${r.name}`}
                    data-seat-tap-here-on={r.key === pickKey ? '' : undefined}
                    onClick={() => {
                      setHereOpen(false);
                      if (r.key !== pickKey) here.onPick(r.key);
                    }}
                    data-seat-tap-here-row={r.key}
                    className="w-full min-w-0 !justify-start overflow-hidden [&>.lbl]:min-w-0 [&>.lbl]:truncate"
                  />
                </div>
              ))}
            </div>
          </div>
        </Sheet>
      ) : null}
    </>
  );
}
