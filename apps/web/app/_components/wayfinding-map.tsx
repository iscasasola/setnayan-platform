'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/lib/use-responsive';
import { fitFloorTransform, type EventTableRow } from '@/lib/seating';
import type { YourSeatRoomShape } from '@/lib/your-seat-room';
import {
  type EntrancePos,
  wayfindingPath,
  wayfindingPosition,
  wayfindingNamedIds,
  wayfindingShapeFor,
} from '@/lib/indoor-blueprint';
import { WAY_MAP_DEFAULT_PX, wayNameLines, wayRoutedPath, WAY_SCALE, wayScale, waySetRuns, wayShrink, type WayMarkerBox } from '@/lib/wayfinding-room';

/**
 * apps/web/app/_components/wayfinding-map.tsx
 *
 * Read-only floor-plan renderer for the Indoor Blueprint "find your table"
 * wayfinding (closes the partial INDOOR_BLUEPRINT SKU). Renders the SAME
 * canonical layout the seating editor (FloorPlan) arranges — stage banner at
 * top, tables positioned by x_pos/y_pos on a 0–100 grid, the conventional
 * table shapes — but non-interactive, with one table highlighted as the
 * guest's destination, an entrance marker, and a drawn path from the entrance
 * to the target table.
 *
 * Shared by:
 *   • the couple's preview (/dashboard/[eventId]/studio/indoor-blueprint)
 *   • the guest's find-my-table view (/[slug]/find-my-table)
 *
 * 'use client' only because it draws an interactive-free but
 * SVG/aspect-ratio-sensitive map; it carries no client state or effects, so
 * it's cheap to mount. NO DB access — the caller (a gated surface) fetches
 * tables/assignments and passes them in.
 *
 * Palette: Clean Editorial via legacy classes / CSS vars (ink · terracotta ·
 * cream · mulberry · emerald accent), html.dark-aware — never hardcoded hex.
 * The terracotta path + emerald target are the two visual anchors a guest
 * scans first.
 */

type Props = {
  tables: EventTableRow[];
  entrance: EntrancePos;
  /** table_id the guest is seated at, or null (couple preview with no target). */
  targetTableId: string | null;
  /**
   * `'theme'` — the couple's look, for `/[slug]/find-seat` (owner 2026-09-27,
   * prototype `find_your_seat_2026-09-27.html`): the target in the theme's
   * accent with a YOU pin instead of the app's emerald, a translucent card over
   * the theme's ground, the theme's radius. `'plain'` (default) is byte-for-byte
   * the map every other caller has always drawn.
   */
  look?: 'plain' | 'theme';
  /** Drawn faintly with no table lit — a guest who is not seated yet (A4). */
  faint?: boolean;
  /**
   * 🏪 The booked suppliers' booths (owner 2026-11-01, DECISION_LOG "SEATS: WHAT EACH VIEW DOES" item 5 — *"tapping a
   * booth … on the guest's 2D map opens that booked supplier's card"*). Same 0–100 grid as the tables. Absent = none
   * drawn (every caller before this one).
   */
  booths?: readonly WayBooth[];
  /** A booth tapped — its supplier card. Absent = the booths are drawn, not pressable. */
  onBooth?: (boothId: string) => void;
  /**
   * 🧊 The room in its real shape (owner-approved drawing "Your seat, 2D and 3D", 4 Dec 2026): the box takes the venue's
   * proportions and the stage sits where it really is, so the guest's 3D room — which uses the same 0–100 grid over the
   * same metres — grows out of this exact picture. Absent = the 4:3 box with the stage pinned at the top, as before.
   */
  room?: YourSeatRoomShape;
  /**
   * 🚶 The guest walks to their seat (owner, 5 Dec 2026: *"they should both animate going to the seat"*): a dot leaves
   * the entrance and follows the dotted path to their table. Any number but 0 walks it once; a new number walks it again.
   * Absent / 0 = no walker (every caller before this one). Reduced motion draws no walker — the path and the pin say it.
   */
  walk?: number;
};

/** A booth on the map: where it stands and what it is called — nothing else reaches this component. */
export type WayBooth = { id: string; label: string; x: number; y: number };

export function WayfindingMap({ tables, entrance, targetTableId, look = 'plain', faint = false, booths = [], onBooth, room, walk = 0 }: Props) {
  const themed = look === 'theme';
  const positioned = useMemo(
    () =>
      tables.map((t, i) => ({
        table: t,
        pos: wayfindingPosition(t, i, tables.length),
        shape: wayfindingShapeFor(t.table_type),
      })),
    [tables],
  );

  const target = positioned.find((p) => p.table.table_id === targetTableId) ?? null;
  // 🪑 A joined set's pieces all show its name: it is drawn once (on the guest's own piece when it is one of them).
  const named = useMemo(() => wayfindingNamedIds(tables, targetTableId), [tables, targetTableId]);
  // …and its pieces are drawn as one run, so a piece without the name reads as part of the named one (`waySetRuns`).
  const runs = useMemo(() => waySetRuns(tables), [tables]);

  // 📏 In the room's real shape the tables are drawn TO SCALE (lib/wayfinding-room.ts): their real tops, grown by one
  // factor to a readable size as far as the gaps allow — so they never pile up — at the map's measured width.
  const box = useRef<HTMLDivElement>(null);
  const [mapPx, setMapPx] = useState(WAY_MAP_DEFAULT_PX);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setMapPx(w);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = useMemo(
    () =>
      room
        ? wayScale(
            positioned.map((p) => ({ id: p.table.table_id, x: p.pos.x, y: p.pos.y, type: p.table.table_type, capacity: p.table.capacity })),
            room,
            mapPx,
            targetTableId,
            (id) => tables.find((t) => t.table_id === id)?.table_label.trim() ?? '',
          )
        : null,
    [positioned, tables, room, mapPx, targetTableId],
  );

  // Path points (0–100 grid) → an SVG polyline string. Only drawn when there's
  // a target to walk to. In the room's real shape it walks AROUND the tables as drawn (the 3D walk's own steering,
  // `wayRoutedPath`); the 4:3 picture keeps its one turn at the aisle.
  // Memoised on the numbers, so the walker's points stay the same object across a re-render (a new array would restart it).
  const pathPoints = useMemo(
    () =>
      target
        ? room && scale
          ? wayRoutedPath(
              entrance,
              { id: target.table.table_id, x: target.pos.x, y: target.pos.y },
              positioned.map((p) => ({ id: p.table.table_id, x: p.pos.x, y: p.pos.y })),
              scale.boxes,
              room,
            )
          : wayfindingPath(entrance, target.pos)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the path depends on these numbers only
    [target, entrance.x, entrance.y, room, scale],
  );

  // The free auto-grow board can save table positions beyond 0–100; fit such a
  // spread layout back into the 0–100 map box (no-op for in-bounds layouts).
  // 🧊 In the room's real shape the box IS the hall, so a booth in the foyer below it (y 120) is never fitted in — it
  // shrank every table while the stage stayed put, and the map no longer matched the 3D room it grows into. There the
  // fit reads the tables and the walk only (the identity whenever they stand in the hall), and the stage and the
  // hall's parts are drawn through the same transform; what still lies outside the hall is left off (`inHall`).
  const tf = useMemo(
    () =>
      fitFloorTransform(
        mapFitPoints(
          room ? null : booths,
          positioned.map((p) => p.pos),
          entrance,
          pathPoints,
        ),
      ),
    [positioned, booths, entrance, pathPoints, room],
  );
  // 🔴 The 4:3 picture draws every table at one size (`WAY_MARK_PX`); in a big event those lay on each other. A table that
  // would lie on its neighbour is drawn smaller (`wayShrink`); the rest — an ordinary event's all — are not touched.
  // From 15 to 30 tables they are drawn just clear of each other and keep their names (`WAY_SCALE.plainOrdinary`).
  const middle = !room && positioned.length > WAY_SCALE.plainOrdinary && positioned.length <= WAY_SCALE.ordinary;
  const smaller = useMemo(() => {
    const boxes = new Map<string, WayMarkerBox>();
    if (room) return boxes;
    const tall = mapPx * 0.75;
    const drawn = positioned.map(({ table, pos, shape }) => {
      const q = tf(pos.x, pos.y);
      const [w, d] = WAY_MARK_PX[shape];
      return { id: table.table_id, x: (q.x / 100) * mapPx, z: (q.y / 100) * tall, w, d, round: shape === 'circle' || shape === 'sweetheart', name: table.table_label.trim() };
    });
    for (const [id, k] of wayShrink(drawn, targetTableId, middle ? { ordinary: WAY_SCALE.plainOrdinary, gap: WAY_SCALE.plainGap } : undefined)) {
      // The plain look writes "You're here" inside the guest's own table: there it keeps its size and stands on top.
      if (middle && !themed && id === targetTableId) continue;
      const { w, d } = drawn.find((t) => t.id === id)!;
      if (k < 1) boxes.set(id, { w: ((w * k) / mapPx) * 100, h: ((d * k) / tall) * 100, px: Math.max(w, d) * k });
    }
    return boxes;
  }, [positioned, room, mapPx, tf, targetTableId, middle, themed]);
  const boxOf = (id: string) => scale?.boxes.get(id) ?? smaller.get(id);
  /** Its name is written inside only where it fits. */
  const fits = (id: string) => (scale ? scale.labels : true) && (boxOf(id)?.px ?? Infinity) >= (middle ? WAY_SCALE.plainLabelPx : WAY_SCALE.labelPx);
  /** Tables were drawn smaller for their neighbours and stand without their name: the reader may bring the map closer (`zoom-guard.tsx`). */
  const crowded = (scale ? scale.shrunk : smaller.size > 0) && positioned.some((p) => p.table.table_id !== targetTableId && !fits(p.table.table_id));
  const shownBooths = useMemo(() => (room ? booths.filter((b) => inHall(tf(b.x, b.y))) : booths), [booths, room, tf]);
  const stageBox = room ? hallRect(tf, room.stage.xPct, room.stage.yPct, room.stage.wPct, room.stage.hPct) : null;
  const tEntrance = tf(entrance.x, entrance.y);
  // 📍 Where the YOU pin goes: above the guest's table unless another table sits there (it covered "Sweetheart").
  const pinSide = useMemo<YouPinSide>(() => {
    if (!target) return 'top';
    const q = tf(target.pos.x, target.pos.y);
    const others = positioned.filter((p) => p !== target).map((p) => tf(p.pos.x, p.pos.y));
    return youPinSide(q, others, room ? room.w / room.d : 4 / 3);
  }, [target, positioned, tf, room]);
  const walkPts = useMemo(() => (pathPoints ? pathPoints.map((p) => tf(p.x, p.y)) : null), [pathPoints, tf]);
  const polyline = walkPts ? walkPts.map((q) => `${q.x},${q.y}`).join(' ') : null;

  return (
    <div
      ref={box}
      data-your-seat-room={room ? '' : undefined}
      data-allow-zoom={crowded ? '' : undefined}
      data-way-names={scale ? (scale.labels ? 'every-table' : 'your-table') : undefined}
      className={
        (themed
          ? 'relative w-full overflow-hidden rounded-[var(--hub-radius,1rem)] border border-ink/25 bg-cream/60'
          : 'relative w-full overflow-hidden rounded-2xl border border-ink/15 bg-cream') + (room ? '' : ' aspect-[4/3]')
      }
      style={{
        ...(room
          ? // 📐 A long hall never runs past the fold: the box narrows (keeping its shape) to at most 70% of the screen's height.
            { aspectRatio: `${room.w} / ${room.d}`, width: `min(100%, calc(70vh * ${room.w} / ${room.d}))`, marginInline: 'auto' }
          : {}),
        backgroundImage:
          'radial-gradient(circle at 1px 1px, rgba(26,26,26,0.06) 1px, transparent 0)',
        backgroundSize: '24px 24px',
      }}
    >
      {/* Stage / head — pinned at the top, matching the editor's StageBanner; or, in the room's real shape, where it is. */}
      {room && stageBox ? (
        <div
          aria-hidden
          data-your-seat-stage=""
          className="absolute flex items-center justify-center rounded-[var(--hub-radius,0.375rem)] border border-dashed border-ink/40 bg-ink/[0.06] text-xs uppercase tracking-[0.22em] text-ink/75"
          style={{
            left: `${stageBox.left}%`,
            top: `${stageBox.top}%`,
            width: `${stageBox.width}%`,
            height: `${stageBox.height}%`,
          }}
        >
          Stage
        </div>
      ) : (
      <div
        aria-hidden
        className={
          themed
            ? 'absolute left-1/2 top-3 -translate-x-1/2 rounded-[var(--hub-radius,0.375rem)] border border-dashed border-ink/40 bg-ink/[0.06] px-8 py-1 text-xs uppercase tracking-[0.22em] text-ink/75'
            : 'absolute left-1/2 top-3 -translate-x-1/2 rounded-md border border-ink/20 bg-ink/[0.04] px-6 py-1.5 font-mono text-xs uppercase tracking-[0.12em] text-ink/70'
        }
      >
        {themed ? 'Stage' : 'Stage / Head'}
      </div>
      )}

      {/* 🏛 The hall's sections (a line at each divider: dashed open, solid closed; each name over its section) and the
          truss overhead as a frame — drawing `seat_plan_venue_parts_2026-12-05`. Only in the room's real shape. */}
      {room?.parts ? (
        <>
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" data-your-seat-parts="">
            {room.parts.dividers.map((dv) => {
              const a = tf(dv.at, 0);
              const b = tf(dv.at, 100);
              return (
                <line key={`dv-${dv.at}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" className="text-ink/40" strokeWidth={0.5} strokeDasharray={dv.open ? '2 1.5' : undefined} vectorEffect="non-scaling-stroke" />
              );
            })}
            {room.parts.trusses.map((t) => {
              const a = tf(t.xPct - t.wPct / 2, t.yPct - t.hPct / 2);
              const b = tf(t.xPct + t.wPct / 2, t.yPct + t.hPct / 2);
              return (
                <rect key={`tr-${t.xPct}-${t.yPct}`} x={a.x} y={a.y} width={b.x - a.x} height={b.y - a.y} fill="none" stroke="currentColor" className="text-ink/40" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              );
            })}
          </svg>
          {room.parts.sections.map((sc) => {
            const c = tf((sc.x0 + sc.x1) / 2, 0);
            return (
              <span key={`sc-${sc.x0}`} aria-hidden className="pointer-events-none absolute top-1 -translate-x-1/2 whitespace-nowrap text-sn-2xs font-semibold uppercase tracking-wide text-ink/55" style={{ left: `${c.x}%` }}>
                {sc.name}
              </span>
            );
          })}
        </>
      ) : null}

      {/* 🪑 Each joined set (a serpentine run, a joined table) as one band under its pieces: the set's name is written
          once, so the pieces without it read as part of it — never as blank tables. */}
      {runs.length > 0 ? (
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" data-way-runs="">
          {runs.map((run) => {
            const pts = run.map((t, i) => {
              const at = positioned.find((p) => p.table === t)?.pos ?? wayfindingPosition(t, i, tables.length);
              return tf(at.x, at.y);
            });
            const thick = scale
              ? Math.max(4, Math.min(...run.map((t) => scale.boxes.get(t.table_id)?.px ?? 0)) * 0.5)
              : Math.max(4, Math.min(14, ...run.map((t) => (smaller.get(t.table_id)?.px ?? 28) * 0.5)));
            return (
              <polyline
                key={`run-${run[0]!.table_id}`}
                data-way-run={run[0]!.table_label.trim()}
                points={pts.map((q) => `${q.x},${q.y}`).join(' ')}
                fill="none"
                stroke="currentColor"
                className="text-ink/15"
                strokeWidth={thick}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={faint ? '4 4' : undefined}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
      ) : null}

      {/* Path overlay — a full-canvas SVG in the 0–100 coordinate space so the
          polyline lines up exactly with the percentage-positioned table
          markers. preserveAspectRatio="none" lets the SVG stretch to the 4:3
          box so 0–100 maps to the container edges. */}
      {polyline ? (
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <polyline
            points={polyline}
            fill="none"
            stroke="currentColor"
            className="text-terracotta"
            strokeWidth={1.1}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="2.4 2"
          />
        </svg>
      ) : null}

      {walk && walkPts && !faint ? <PathWalker key={walk} points={walkPts} /> : null}

      {/* Entrance marker. */}
      {themed ? (
        // The prototype's door: a small ring with its label BESIDE it, so a door
        // at the bottom edge (the default, y 96) is not cut off by the frame.
        // Held just inside the edge; the path's last dash hides under the ring.
        <div
          className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${tEntrance.x}%`, top: `${Math.min(tEntrance.y, 94)}%` }}
        >
          <span className="relative flex h-[26px] w-[26px] items-center justify-center rounded-full border-[1.5px] border-terracotta bg-cream text-terracotta-700">
            <DoorIcon />
            <span className={`absolute left-full top-1/2 ml-1.5 -translate-y-1/2 whitespace-nowrap text-xs text-ink/80${crowded || smaller.size > 0 ? OVER_TABLES : ''}`}>
              Entrance
            </span>
          </span>
        </div>
      ) : (
      <div
        className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
        style={{ left: `${tEntrance.x}%`, top: `${tEntrance.y}%` }}
      >
        <div className="flex flex-col items-center gap-1">
          <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-terracotta bg-cream text-terracotta-700 shadow-sm">
            <DoorIcon />
          </span>
          <span className="rounded bg-cream/90 px-1.5 py-0.5 text-xs font-semibold text-ink/75 shadow-sm">
            Entrance
          </span>
        </div>
      </div>
      )}

      {/* Tables — non-interactive. The target table glows emerald; the rest are
          muted so the guest's eye lands on their destination first. */}
      {positioned.map(({ table, pos, shape }) => {
        const isTarget = table.table_id === targetTableId;
        const q = tf(pos.x, pos.y);
        // 📏 To scale in the room's real shape: the box IS the table's drawn size (percent of the map).
        const sized = boxOf(table.table_id);
        return (
          <div
            key={table.table_id}
            data-way-table={table.table_id}
            className={`absolute -translate-x-1/2 -translate-y-1/2 ${isTarget ? 'z-20' : 'z-0'}`}
            style={{ left: `${q.x}%`, top: `${q.y}%`, ...(sized ? { width: `${sized.w}%`, height: `${sized.h}%` } : {}) }}
          >
            <TableMarker label={named.has(table.table_id) ? table.table_label : ''} shape={shape} isTarget={isTarget} themed={themed} faint={faint} pin={pinSide} sized={sized} nameFitsAll={!crowded && smaller.size === 0} namePx={middle ? (sized?.px ?? WAY_MARK_PX[shape][0] - 10) : undefined} tight={middle && Boolean(sized)} nameFits={isTarget || fits(table.table_id)} />
          </div>
        );
      })}

      {/* 🏪 The booked suppliers' booths — a small labelled stall, a 44 px tap target when it opens a card. */}
      {shownBooths.map((b) => {
        const q = tf(b.x, b.y);
        /* Near a side the stall hangs inward, so its words are never cut by the map's edge. */
        const hang = q.x < 18 ? 'translate-x-0' : q.x > 82 ? '-translate-x-full' : '-translate-x-1/2';
        const inner = (
          <span
            className={`flex max-w-[7rem] items-center gap-1 rounded-full border px-2 py-1 text-[0.6875rem] leading-tight shadow-sm ${
              themed ? 'border-ink/35 bg-cream/90 text-ink/80' : 'border-ink/20 bg-cream text-ink/75'
            } ${faint ? 'opacity-60' : ''}`}
          >
            <StallIcon />
            <span className="line-clamp-2 [overflow-wrap:anywhere]">{b.label}</span>
          </span>
        );
        return onBooth ? (
          <button
            key={b.id}
            type="button"
            onClick={() => onBooth(b.id)}
            aria-label={`${b.label} — the supplier’s card`}
            data-way-booth={b.id}
            className={`absolute z-30 flex min-h-11 min-w-11 ${hang} -translate-y-1/2 items-center justify-center`}
            style={{ left: `${Math.max(1, Math.min(99, q.x))}%`, top: `${q.y}%` }}
          >
            {inner}
          </button>
        ) : (
          <div key={b.id} data-way-booth={b.id} className={`absolute z-10 ${hang} -translate-y-1/2`} style={{ left: `${q.x}%`, top: `${q.y}%` }}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}

function StallIcon() {
  return (
    <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <path d="M3 9l1.5-5h15L21 9" />
      <path d="M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" />
      <path d="M5 13v7h14v-7" />
    </svg>
  );
}

function TableMarker({
  label,
  shape,
  isTarget,
  themed = false,
  faint = false,
  pin = 'top',
  sized,
  nameFits = true,
  nameFitsAll = true,
  tight = false,
  namePx,
}: {
  label: string;
  shape: ReturnType<typeof wayfindingShapeFor>;
  isTarget: boolean;
  themed?: boolean;
  faint?: boolean;
  /** Which side of the guest's table the YOU pin sits on (`youPinSide`). */
  pin?: YouPinSide;
  /** 📏 Drawn to scale (the room's real shape): the marker fills its box, sized by the map (`wayScale`). */
  sized?: WayMarkerBox;
  /** Its name is written inside (`wayScale`'s labels: every table, or only the guest's when the tables are small). */
  nameFits?: boolean;
  /** False where tables were drawn smaller: the guest's pin stands on paper, so the rings behind it do not run through its word. */
  nameFitsAll?: boolean;
  /** Drawn just clear of its neighbours: its name uses the whole width. */
  tight?: boolean;
  /** The width its name has, where names are laid out by `wayNameLines` (15 to 30 tables on the plain picture). */
  namePx?: number;
}) {
  const shown = nameFits ? label : '';
  const laid = namePx && shown ? wayNameLines(shown, namePx, { small: shape === 'sweetheart', bold: isTarget || !themed }) : null;
  const words = shape === 'sweetheart' || laid?.small ? 'text-[min(0.625rem,10px)]' : MARK_TEXT;
  const name = laid
    ? laid.lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 ? ' ' : null}
          {laid.tag && line.endsWith(` ${laid.tag}`) ? (
            <span className="flex w-full justify-center">
              <span className="truncate">{line.slice(0, -laid.tag.length - 1)}</span>
              <span className="shrink-0 whitespace-pre"> {laid.tag}</span>
            </span>
          ) : (
            <span className="block w-full truncate">{line}</span>
          )}
        </Fragment>
      ))
    : shown;
  // Same dimension hints as the editor's TableShape so the read-only map
  // matches the couple's arrangement visually.
  // 🔎 In px, not in the reader's text size: the map is as wide as the phone, so tables that grew with large text covered
  // each other. Their names grow a little (`MARK_TEXT`); the table's name stands large above the map.
  const dimensions = sized
    ? `h-full w-full ${SHAPE_ROUND[shape]}`
    : shape === 'circle'
      ? 'h-[64px] w-[64px] rounded-full'
      : shape === 'square'
        ? 'h-[56px] w-[56px] rounded-md'
      : shape === 'long_banquet'
        ? 'h-[40px] w-[112px] rounded-md'
        : shape === 'family_head'
          ? 'h-[48px] w-[144px] rounded-md'
          : shape === 'sweetheart'
            ? 'h-[48px] w-[48px] rounded-full'
            : 'h-[56px] w-[112px] rounded-tr-[2rem] rounded-br-[2rem] rounded-tl-md rounded-bl-md';

  if (themed) {
    // The theme's own ink for "you", never the app's emerald: the accent fill
    // with its label ink (the pair the theme measures for a button), falling
    // back to ink on paper for an event with no theme.
    const themedTone = isTarget
      ? 'border-[var(--hub-accent,rgb(var(--color-ink)))] bg-[var(--hub-accent,rgb(var(--color-ink)))] text-[var(--hub-accent-ink,rgb(var(--color-cream)))] shadow-md'
      : faint
        ? 'border-dashed border-ink/35 bg-transparent text-ink/55'
        : 'border-ink/45 bg-cream/75 text-ink/70';
    return (
      <div className={`relative flex flex-col items-center ${sized ? 'h-full w-full' : ''}`}>
        {isTarget ? (
          <span
            aria-hidden
            data-you-pin={pin}
            className={`absolute flex items-center text-[0.625rem] font-bold uppercase leading-none tracking-[0.2em] text-[var(--hub-accent,rgb(var(--color-ink)))] ${YOU_PIN_PLACE[pin]}${sized && !nameFitsAll ? OVER_TABLES : ''}`}
          >
            You
            <svg width="12" height="14" viewBox="0 0 24 28" className={`fill-current ${YOU_PIN_TURN[pin]}`}>
              <path d="M12 0C5.4 0 0 5.2 0 11.6 0 20.3 12 28 12 28s12-7.7 12-16.4C24 5.2 18.6 0 12 0z" />
              <circle cx="12" cy="11.5" r="4" className="fill-cream" />
            </svg>
          </span>
        ) : null}
        <div
          className={`flex items-center justify-center border ${tight ? 'px-px' : 'px-[6px]'} text-center ${dimensions} ${themedTone}`}
        >
          <span lang="en" className={`line-clamp-2 max-w-full leading-tight [overflow-wrap:anywhere] [hyphens:auto] ${words}${laid ? ' w-full' : ''} ${isTarget ? 'font-bold' : ''}`}>
            {name}
          </span>
          {isTarget ? <span className="sr-only">, your table</span> : null}
        </div>
      </div>
    );
  }

  const tone = isTarget
    ? 'border-success-500 bg-success-50 ring-2 ring-success-400/60'
    : 'border-ink/20 bg-cream/70';

  // 📏 A table drawn to scale is too small to hold "You're here" as well: it stands beside the table, where the YOU pin
  // would (`youPinSide`), so it never covers another table.
  const hereOutside = Boolean(sized) && (sized?.px ?? 0) < 96;
  return (
    <div className={`relative ${sized ? 'h-full w-full' : ''}`}>
      {isTarget && hereOutside ? (
        <span
          data-you-pin={pin}
          className={`absolute z-10 whitespace-nowrap rounded bg-success-50 px-1.5 py-0.5 text-xs font-bold leading-tight text-success-700 shadow-sm ${YOU_PIN_PLACE[pin]}`}
        >
          You&rsquo;re here
        </span>
      ) : null}
      <div
        className={`flex flex-col items-center justify-center gap-0.5 border-2 ${tight ? 'px-px' : 'px-[6px]'} text-center shadow-sm ${dimensions} ${tone}`}
      >
        <span
          className={`line-clamp-2 max-w-full font-semibold leading-tight [overflow-wrap:anywhere] ${laid ? `w-full ${words}` : MARK_TEXT} ${
            isTarget ? 'text-success-900' : 'text-ink/60'
          }`}
        >
          {name}
        </span>
        {isTarget && !hereOutside ? (
          <span className={`${MARK_TEXT} font-bold leading-tight text-success-700`}>
            You&rsquo;re here
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** The 4:3 picture's one size for each shape, in px: the same numbers as the classes in `TableMarker`. */
export const WAY_MARK_PX: Record<ReturnType<typeof wayfindingShapeFor>, readonly [w: number, h: number]> = {
  circle: [64, 64],
  square: [56, 56],
  long_banquet: [112, 40],
  family_head: [144, 48],
  sweetheart: [48, 48],
  serpentine: [112, 56],
};

/** Paper behind a word that stands over a crowd of small tables. */
const OVER_TABLES = ' rounded bg-cream/90 px-1';

/** A name inside a table on the map: the usual small size, a sixth larger at most. */
const MARK_TEXT = 'text-[min(0.75rem,14px)]';

/** 📏 Each shape's corners when it is drawn to scale (its size comes from the map, not a fixed class). */
const SHAPE_ROUND: Record<ReturnType<typeof wayfindingShapeFor>, string> = {
  circle: 'rounded-full',
  sweetheart: 'rounded-full',
  square: 'rounded-md',
  long_banquet: 'rounded-md',
  family_head: 'rounded-md',
  serpentine: 'rounded-full',
};

function DoorIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M13 4h3a2 2 0 0 1 2 2v14" />
      <path d="M2 20h3" />
      <path d="M13 20h9" />
      <path d="M10 12v.01" />
      <path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z" />
    </svg>
  );
}

/** The walk's pace on the map: a short pause at the door, then the path at an even speed with soft ends. */
const WALK_DELAY_MS = 450;
const WALK_MS = 2600;
const WALK_FADE_MS = 240;

/**
 * 🚶 The guest's dot, from the entrance along the dotted path to their table (`walk` above). It moves by writing its
 * own left/top each frame — no React render per frame — and fades into the YOU pin on arrival.
 */
function PathWalker({ points }: { points: { x: number; y: number }[] }) {
  const dot = useRef<HTMLSpanElement>(null);
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    const el = dot.current;
    if (!el || reduced || points.length < 2) return;
    const legs = points.slice(1).map((q, i) => Math.hypot(q.x - points[i]!.x, q.y - points[i]!.y));
    const total = legs.reduce((a, b) => a + b, 0) || 1;
    const place = (d: number) => {
      let left = d;
      for (let i = 0; i < legs.length; i++) {
        const len = legs[i]!;
        if (left <= len || i === legs.length - 1) {
          const k = len > 0 ? Math.min(1, left / len) : 1;
          const a = points[i]!;
          const b = points[i + 1]!;
          el.style.left = `${a.x + (b.x - a.x) * k}%`;
          el.style.top = `${a.y + (b.y - a.y) * k}%`;
          return;
        }
        left -= len;
      }
    };
    const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
    place(0);
    el.style.opacity = '1';
    const t0 = performance.now() + WALK_DELAY_MS;
    let raf = 0;
    const tick = (now: number) => {
      const t = (now - t0) / WALK_MS;
      if (t < 1) {
        place(total * ease(Math.max(0, t)));
        raf = requestAnimationFrame(tick);
        return;
      }
      place(total);
      const f = (now - t0 - WALK_MS) / WALK_FADE_MS;
      el.style.opacity = String(Math.max(0, 1 - f));
      if (f < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [points, reduced]);
  if (reduced) return null;
  return (
    <span
      ref={dot}
      aria-hidden
      data-way-walker=""
      className="pointer-events-none absolute z-30 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cream bg-terracotta-700 opacity-0 shadow-md"
    />
  );
}

/**
 * 🧊 WHAT THE MAP FITS INTO ITS BOX. The 4:3 picture fits everything it draws (`booths` given); the room's real shape
 * (`booths` null) fits only the tables and the guest's walk, because its box is the hall and a booth in the foyer
 * below it is not in the hall. Pure, so the guard can hold the rule without a browser.
 */
export function mapFitPoints(
  booths: readonly WayBooth[] | null,
  tables: readonly { x: number; y: number }[],
  entrance: { x: number; y: number },
  path: readonly { x: number; y: number }[] | null,
): { x: number; y: number }[] {
  return [...tables, ...(booths ?? []).map((b) => ({ x: b.x, y: b.y })), entrance, ...(path ?? [])];
}

/** Inside the hall's box (the fit's own 2 % give at each wall) — a booth outside it is left off the room's map. */
export function inHall(q: { x: number; y: number }): boolean {
  return q.x >= -2 && q.x <= 102 && q.y >= -2 && q.y <= 102;
}

/** A part given by its centre and size (percent of the hall), placed through the map's transform. */
function hallRect(tf: (x: number, y: number) => { x: number; y: number }, x: number, y: number, w: number, h: number) {
  const a = tf(x - w / 2, y - h / 2);
  const b = tf(x + w / 2, y + h / 2);
  return { left: a.x, top: a.y, width: b.x - a.x, height: b.y - a.y };
}

export type YouPinSide = 'top' | 'right' | 'left' | 'bottom';

/** Each side's place, as the pin's own box beside the table (the pin points AT the table). */
const YOU_PIN_PLACE: Record<YouPinSide, string> = {
  top: '-top-7 left-1/2 -translate-x-1/2 flex-col',
  bottom: '-bottom-7 left-1/2 -translate-x-1/2 flex-col-reverse',
  right: 'left-full top-1/2 ml-1 -translate-y-1/2 flex-row-reverse gap-0.5',
  left: 'right-full top-1/2 mr-1 -translate-y-1/2 flex-row gap-0.5',
};
const YOU_PIN_TURN: Record<YouPinSide, string> = { top: 'mt-0.5', bottom: 'mb-0.5 rotate-180', right: 'rotate-90', left: '-rotate-90' };

/**
 * 📍 THE YOU PIN NEVER SITS ON ANOTHER TABLE (owner, 5 Dec 2026, on the guest's map: the pin above Table 1 covered the
 * Sweetheart table's name). Above the table when that is clear, then the right, the left, below. Points are the map's
 * 0–100 grid; `aspect` (width / height) turns a vertical gap into the same units as a horizontal one. The boxes are a
 * table (about 9 % of the map's width from its centre) plus the pin beside it.
 */
export function youPinSide(at: { x: number; y: number }, others: { x: number; y: number }[], aspect: number): YouPinSide {
  const TABLE = 9; // a table's reach from its centre, in % of the map's width
  const boxes: Record<YouPinSide, { x0: number; x1: number; y0: number; y1: number }> = {
    // The pin is ≈ 28 px tall stood above/below, ≈ 40 px wide beside — on a ≈ 340 px map, ≈ 8 % and ≈ 12 %.
    top: { x0: -6, x1: 6, y0: -18, y1: -9 },
    right: { x0: 9, x1: 21, y0: -4, y1: 4 },
    left: { x0: -21, x1: -9, y0: -4, y1: 4 },
    bottom: { x0: -6, x1: 6, y0: 9, y1: 18 },
  };
  const clear = (side: YouPinSide) =>
    others.every((o) => {
      const dx = o.x - at.x;
      const dy = (o.y - at.y) / aspect; // the map's height in width-units
      const b = boxes[side];
      return dx + TABLE < b.x0 || dx - TABLE > b.x1 || dy + TABLE < b.y0 || dy - TABLE > b.y1;
    });
  // 📍 …and never past the map's edge (owner's walk, 8 Dec 2026: their table near the front wall had its pin cut off).
  const inside = (side: YouPinSide) => {
    const b = boxes[side];
    const y = at.y / aspect;
    return at.x + b.x0 >= 0 && at.x + b.x1 <= 100 && y + b.y0 >= 0 && y + b.y1 <= 100 / aspect;
  };
  const sides = ['top', 'right', 'left', 'bottom'] as const;
  return sides.find((sd) => clear(sd) && inside(sd)) ?? sides.find(inside) ?? 'top';
}
