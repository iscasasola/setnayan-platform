/**
 * wayfinding-room.ts — the guest's 2D seat map drawn TO SCALE in the room's real shape. Pure.
 *
 * Owner, 8 Dec 2026, on the couple's preview of a big event ("As Mara will see it", ≈ 30 tables in a 42.93 × 14.70 m
 * ballroom): *"i think this is a wrong seat plan guide."* The tables piled on each other, six pieces of two serpentine
 * runs had no name, and the dotted path ran straight through other tables. Three causes, three rules here:
 *
 *  1. SIZE. Every table was a fixed 64 px marker on a 0–100 grid squeezed into a 4:3 box. In the room's real shape the
 *     map is the hall in metres (`YourSeatRoomShape`, the same 0–100 grid over the same metres the 3D room uses), so a
 *     table is drawn from its REAL top (`tableGeometry`, the one scale `M_PER_PX`), grown by ONE factor for every table
 *     until the smallest reaches a readable size — but never so far that two tables touch. Tables that do not overlap
 *     in the room do not overlap on screen, at any width. The guest's own table never shrinks below a thumb.
 *  2. NAMES. A name is written inside a table only when it fits; the factor is one for all, so either every table wears
 *     its name or only the guest's does — never a blank circle among named ones. The pieces of one joined set share one
 *     name (`wayfindingNamedIds`) and are drawn as one run (`waySetRuns`), so an unnamed piece reads as part of it.
 *  3. PATH. The walk from the entrance goes AROUND the tables as drawn: the 3D walk's own steering (`steerPath`) when
 *     its line is clear, else the shortest way along the aisles (`wayRoutedPath`).
 *
 * Without a room the map keeps its 4:3 picture and none of this applies. 🔒 lib/the-guest-map-is-drawn-to-scale.test.ts
 */
import { M_PER_PX, pctToWorldM, shapeHintFor, tableGeometry, worldToPctM, type TableType } from '@/lib/seat-plan-engine/geometry';
import { steerPath, type ObstacleDisc, type Vec2 } from '@/lib/seating-3d';

/** The sizes the rules read, in CSS px of the drawn map. */
export const WAY_SCALE = {
  /** The smallest table is grown towards this (when the room has space for it). */
  wantPx: 60,
  /** A name is written inside a table only when every table is at least this big (two short lines of 12 px text). */
  labelPx: 44,
  /** The guest's own table: never smaller than this, so it and its name stay readable on a phone. */
  targetPx: 44,
  /** Tables keep this share of the gap between them free when grown (1 = they may touch). */
  gap: 0.86,
  /** A table drawn smaller for its neighbour keeps at least this on its short side: a dot that can still be seen. */
  leastPx: 10,
  /** Up to this many tables a hall in its real shape is drawn as it always was; `wayShrink` is for a bigger event. */
  ordinary: 30,
  /**
   * The plain 4:3 picture, whose tables are all one size: from 15 tables they start to lie on each other. Up to `ordinary`
   * they are drawn just clear of each other (`plainGap`) and keep their names, in two short lines, down to `plainLabelPx`.
   */
  plainOrdinary: 14,
  plainGap: 0.97,
  plainLabelPx: 34,
} as const;

/** Before the map is measured (the server's first paint), it is drawn for a phone. */
export const WAY_MAP_DEFAULT_PX = 340;

export type WayTableIn = { id: string; x: number; y: number; type: TableType; capacity: number };

/** One table's drawn box: percent of the map's width (`w`) and height (`h`), and its size on screen. */
export type WayMarkerBox = { w: number; h: number; px: number };

export type WayScale = {
  /** The one factor every table's real top is grown by. */
  factor: number;
  /** Every table — the guest's included — drawn big enough to wear its name. */
  labels: boolean;
  boxes: Map<string, WayMarkerBox>;
  /** Some tables would lie on their neighbour in this hall and were drawn smaller (`wayShrink`). */
  shrunk: boolean;
};

type Top = Omit<WayDrawn, 'name'>;

/** A table's real top in metres (`tableGeometry` at the one scale) — what is drawn, before the factor. */
function topOf(t: WayTableIn, room: { w: number; d: number }): Top {
  const g = tableGeometry(shapeHintFor(t.type), Math.max(1, t.capacity));
  const c = pctToWorldM(t.x, t.y, room);
  return { id: t.id, x: c.x, z: c.z, w: g.hub.w * M_PER_PX, d: g.hub.h * M_PER_PX, round: g.hub.shape === 'round' };
}

/** How far two tops can be grown (one factor for both) before they touch. Infinity when they never will. */
function roomToGrow(a: Top, b: Top): number {
  const dx = Math.abs(a.x - b.x);
  const dz = Math.abs(a.z - b.z);
  if (a.round && b.round) return Math.hypot(dx, dz) / ((a.w + b.w) / 2);
  // Two boxes stay apart while either axis keeps them apart.
  return Math.max(dx / ((a.w + b.w) / 2), dz / ((a.d + b.d) / 2));
}

/** One table as a map would draw it, in CSS px of that map. `name` joins the pieces of one set. */
export type WayDrawn = { id: string; x: number; z: number; w: number; d: number; round: boolean; name: string };

/**
 * 🔴 NO CIRCLE LIES ON ANOTHER (27 Dec 2026: 101 tables on a phone were one tangle of rings). A table that would lie on
 * its neighbour is drawn as small as the distance to the nearest one asks, never under `leastPx`; the guest's own table
 * never under `targetPx` (it stands on top). A table that lies on nobody is not in the answer, and an ordinary event (up to
 * `ordinary` tables) is drawn exactly as before. The pieces of one joined set may touch.
 */
export function wayShrink(
  tables: readonly WayDrawn[],
  targetId: string | null,
  { ordinary, gap }: { ordinary: number; gap: number } = WAY_SCALE,
): Map<string, number> {
  if (tables.length <= ordinary) return new Map();
  const nearest = new Map<string, number>();
  for (let i = 0; i < tables.length; i++) {
    for (let j = i + 1; j < tables.length; j++) {
      const a = tables[i]!;
      const b = tables[j]!;
      if (a.name !== '' && a.name === b.name) continue;
      const grow = roomToGrow(a, b);
      if (grow >= 1) continue;
      for (const t of [a, b]) nearest.set(t.id, Math.min(nearest.get(t.id) ?? 1, grow * gap));
    }
  }
  const out = new Map<string, number>();
  for (const t of tables) {
    const k = nearest.get(t.id);
    if (k === undefined) continue;
    const least = t.id === targetId ? WAY_SCALE.targetPx / Math.max(t.w, t.d) : WAY_SCALE.leastPx / Math.min(t.w, t.d);
    out.set(t.id, Math.min(1, Math.max(k, least)));
  }
  return out;
}

/** About how wide a word is, in ems of its type: the map has no ruler on the server. */
function ems(text: string): number {
  let w = 0;
  for (const c of text) w += /[iljtfrI.,'’:;| ]/.test(c) ? 0.32 : /[mwMW@%&]/.test(c) ? 0.82 : /\p{Lu}/u.test(c) ? 0.68 : 0.5;
  return w;
}

/**
 * 🏷 A TABLE'S NAME IN A SMALL TABLE `px` WIDE: at most two lines, never broken inside a word. The usual type first, then
 * the small one; a name that still does not fit is cut ("…", by the page) — and when it ends in a number or a letter of
 * its own ("Ninang 6", "Ninang 12"), that stands whole on the second line, because it is what tells the tables apart. `tag` is that
 * number: the page never cuts it, whatever letters the event wears.
 */
export function wayNameLines(label: string, px: number, { small = false, bold = false }: { small?: boolean; bold?: boolean } = {}): { lines: string[]; small: boolean; tag: string | null } {
  const words = label.trim().split(/\s+/).filter(Boolean);
  const last = words.length > 1 && /^(\d+\p{L}?|\p{L})$/u.test(words.at(-1)!) ? words.at(-1)! : null;
  const room = px - 3;
  const wide = (t: string, size: number) => ems(t) * size * (bold ? 1.08 : 1);
  for (const size of small ? [10] : [12, 10]) {
    const one = words.join(' ');
    if (wide(one, size) <= room) return { lines: [one], small: size === 10, tag: last };
    for (let i = words.length - 1; i > 0; i--) {
      const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      if (two.every((l) => wide(l, size) <= room)) return { lines: two, small: size === 10, tag: last };
    }
  }
  if (last) return { lines: [words.slice(0, -1).join(' '), last], small: true, tag: last };
  // No number: the words that fit, then the rest, cut.
  let i = words.length - 1;
  while (i > 0 && wide(words.slice(0, i).join(' '), 10) > room) i--;
  return { lines: i > 0 ? [words.slice(0, i).join(' '), words.slice(i).join(' ')] : [words.join(' ')], small: true, tag: null };
}

/**
 * 📏 THE TABLES' SIZES ON THE MAP, for a map `mapPx` wide drawing `room`. Uniform: one factor for every table but the
 * guest's own, which is only ever raised to `targetPx`. Tables sharing a name (the pieces of one joined set) may touch —
 * they are one table.
 */
export function wayScale(
  tables: readonly WayTableIn[],
  room: { w: number; d: number },
  mapPx: number,
  targetId: string | null,
  nameOf: (id: string) => string = () => '',
): WayScale {
  const pxPerM = Math.max(1, mapPx) / room.w;
  const tops = tables.map((t) => topOf(t, room));
  const others = tops.filter((t) => t.id !== targetId);
  let room2grow = Infinity;
  for (let i = 0; i < others.length; i++) {
    for (let j = i + 1; j < others.length; j++) {
      const a = others[i]!;
      const b = others[j]!;
      if (nameOf(a.id) !== '' && nameOf(a.id) === nameOf(b.id)) continue; // one joined set
      const grow = roomToGrow(a, b);
      // A pair that already overlaps in the saved plan (older plans can hold one; the editor's own mount audit expects
      // them) must not shrink every other table on the map to nothing: only those two are drawn smaller (`wayShrink`).
      if (grow < 1) continue;
      room2grow = Math.min(room2grow, grow);
    }
  }
  const smallest = others.reduce((m, t) => Math.min(m, Math.max(t.w, t.d)), Infinity);
  const want = Number.isFinite(smallest) ? WAY_SCALE.wantPx / (smallest * pxPerM) : 1;
  // Grow to the readable size, as far as the gaps allow; a layout already tighter than its real tops shrinks instead.
  const factor = Math.min(Math.max(1, want), room2grow * WAY_SCALE.gap);
  const boxes = new Map<string, WayMarkerBox>();
  for (const t of tops) {
    let k = factor;
    if (t.id === targetId) k = Math.max(factor, WAY_SCALE.targetPx / (Math.max(t.w, t.d) * pxPerM));
    boxes.set(t.id, { w: ((t.w * k) / room.w) * 100, h: ((t.d * k) / room.d) * 100, px: Math.max(t.w, t.d) * k * pxPerM });
  }
  const labels = others.every((t) => (boxes.get(t.id)?.px ?? 0) >= WAY_SCALE.labelPx);
  const drawn = tops.map((t) => ({ ...t, w: t.w * factor * pxPerM, d: t.d * factor * pxPerM, x: t.x * pxPerM, z: t.z * pxPerM, name: nameOf(t.id) }));
  const smaller = wayShrink(drawn, targetId);
  for (const [id, k] of smaller) {
    const t = drawn.find((x) => x.id === id)!;
    if (id === targetId && Math.max(t.w, t.d) <= WAY_SCALE.targetPx) continue; // already raised to a readable size
    boxes.set(id, { w: ((t.w * k) / (room.w * pxPerM)) * 100, h: ((t.d * k) / (room.d * pxPerM)) * 100, px: Math.max(t.w, t.d) * k });
  }
  return { factor, labels, boxes, shrunk: smaller.size > 0 };
}

/**
 * 🚶 THE WALK FROM THE ENTRANCE TO THEIR TABLE, AROUND THE OTHERS — over the tables as drawn and the stage, in the
 * room's metres; back on the map's 0–100 grid. The guest's own table is the goal, never an obstacle; a stage they sit
 * on is not one either.
 *
 * First the 3D walk's own line (`steerPath`, the potential field "Watch Mara walk to it in 3D" walks). That field is
 * not a full pathfinder — in a packed hall it can squeeze a point through a table (the lab's 30-table hall, owner's
 * walk 8 Dec 2026) — so when its line touches a drawn table, the walk is found on a fine grid of the hall instead
 * (`gridRoute`: the shortest way along the aisles, then pulled straight wherever it can see past the tables), keeping
 * a walker's width clear of every table when the aisles allow it. The steered line is kept whenever it is clear.
 */
export function wayRoutedPath(
  entrance: { x: number; y: number },
  target: { id: string; x: number; y: number },
  tables: readonly { id: string; x: number; y: number }[],
  boxes: ReadonlyMap<string, WayMarkerBox>,
  room: { w: number; d: number; stage?: { xPct: number; yPct: number; wPct: number; hPct: number } },
): Array<{ x: number; y: number }> {
  const drawn = wayObstacles(target, tables, boxes, room, 0);
  const a = pctToWorldM(entrance.x, entrance.y, room);
  const b = pctToWorldM(target.x, target.y, room);
  const start = { x: a.x, z: a.z };
  const end = { x: b.x, z: b.z };
  let pts: Vec2[] = steerPath(start, end, wayObstacles(target, tables, boxes, room, WALKER_HALF_M));
  if (!lineClear(pts, drawn, true)) {
    for (const clear of [WALKER_HALF_M, WALKER_HALF_M / 3, 0]) {
      const routed = gridRoute(start, end, wayObstacles(target, tables, boxes, room, clear), room);
      if (routed) {
        pts = routed;
        break;
      }
    }
  }
  const clamp = (v: number) => Math.max(1, Math.min(99, v));
  return pts.map((p, i) => {
    if (i === 0) return { x: entrance.x, y: entrance.y };
    if (i === pts.length - 1) return { x: target.x, y: target.y };
    const q = worldToPctM(p.x, p.z, room);
    return { x: clamp(q.xPct), y: clamp(q.yPct) };
  });
}

/** A walker's half-width: the room the path keeps from a table's drawn edge when the aisles allow it. */
const WALKER_HALF_M = 0.35;

/** Every table as drawn (but the guest's own) and the stage (unless they sit on it), as discs grown by `clear`. */
function wayObstacles(
  target: { id: string; x: number; y: number },
  tables: readonly { id: string; x: number; y: number }[],
  boxes: ReadonlyMap<string, WayMarkerBox>,
  room: { w: number; d: number; stage?: { xPct: number; yPct: number; wPct: number; hPct: number } },
  clear: number,
): ObstacleDisc[] {
  const discs: ObstacleDisc[] = [];
  const row = (cx: number, cz: number, w: number, d: number, extra: number) => {
    if (Math.abs(w - d) < 0.05) {
      discs.push({ c: { x: cx, z: cz }, r: Math.max(w, d) / 2 + extra });
      return;
    }
    // A long shape: a row of discs along its long side, close enough that their union covers it.
    const along = w > d;
    const r = Math.min(w, d) / 2;
    const half = (Math.max(w, d) - Math.min(w, d)) / 2;
    const n = Math.max(2, Math.ceil((2 * half) / Math.max(0.2, r)) + 1);
    for (let i = 0; i < n; i++) {
      const o = -half + (2 * half * i) / (n - 1);
      discs.push({ c: { x: cx + (along ? o : 0), z: cz + (along ? 0 : o) }, r: r * Math.SQRT2 + extra });
    }
  };
  for (const t of tables) {
    if (t.id === target.id) continue;
    const bx = boxes.get(t.id);
    if (!bx) continue;
    const c = pctToWorldM(t.x, t.y, room);
    row(c.x, c.z, (bx.w / 100) * room.w, (bx.h / 100) * room.d, clear);
  }
  const s = room.stage;
  if (s && !(Math.abs(target.x - s.xPct) <= s.wPct / 2 && Math.abs(target.y - s.yPct) <= s.hPct / 2)) {
    const c = pctToWorldM(s.xPct, s.yPct, room);
    row(c.x, c.z, (s.wPct / 100) * room.w, (s.hPct / 100) * room.d, clear / 2);
  }
  return discs;
}

/** No point of the line (sampled every 5 cm) inside a disc; the two ends may be (a door at a wall, their own table). */
function lineClear(pts: readonly Vec2[], discs: readonly ObstacleDisc[], skipEnds = false): boolean {
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1]!;
    const q = pts[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.05));
    for (let k = 0; k <= n; k++) {
      if (skipEnds && ((i === 1 && k === 0) || (i === pts.length - 1 && k === n))) continue;
      const x = p.x + ((q.x - p.x) * k) / n;
      const z = p.z + ((q.z - p.z) * k) / n;
      for (const d of discs) if (Math.hypot(x - d.c.x, z - d.c.z) < d.r - 1e-6) return false;
    }
  }
  return true;
}

/**
 * The shortest walk along the hall's free floor: a 0.2 m grid (cells inside a disc are closed), searched from the
 * door to the table (A*, 8 ways), then pulled straight between every two points that can see each other. Null when
 * the tables close every way through.
 */
function gridRoute(start: Vec2, end: Vec2, discs: readonly ObstacleDisc[], room: { w: number; d: number }): Vec2[] | null {
  const CELL = 0.2;
  const W = Math.max(2, Math.ceil(room.w / CELL));
  const H = Math.max(2, Math.ceil(room.d / CELL));
  const toCell = (p: Vec2) => {
    const cx = Math.max(0, Math.min(W - 1, Math.floor((p.x + room.w / 2) / CELL)));
    const cz = Math.max(0, Math.min(H - 1, Math.floor((p.z + room.d / 2) / CELL)));
    return cz * W + cx;
  };
  const centre = (i: number): Vec2 => ({ x: ((i % W) + 0.5) * CELL - room.w / 2, z: (Math.floor(i / W) + 0.5) * CELL - room.d / 2 });
  const blocked = new Uint8Array(W * H);
  for (const d of discs) {
    const x0 = Math.max(0, Math.floor((d.c.x - d.r + room.w / 2) / CELL));
    const x1 = Math.min(W - 1, Math.floor((d.c.x + d.r + room.w / 2) / CELL));
    const z0 = Math.max(0, Math.floor((d.c.z - d.r + room.d / 2) / CELL));
    const z1 = Math.min(H - 1, Math.floor((d.c.z + d.r + room.d / 2) / CELL));
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const c = centre(z * W + x);
        if (Math.hypot(c.x - d.c.x, c.z - d.c.z) < d.r) blocked[z * W + x] = 1;
      }
    }
  }
  const s = toCell(start);
  const e = toCell(end);
  // The door and their own table may stand in a closed cell (a wall's edge, their table's neighbours): open a way out.
  const open = (i: number) => {
    blocked[i] = 0;
    const cx = i % W;
    const cz = Math.floor(i / W);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx;
      const z = cz + dz;
      if (x >= 0 && x < W && z >= 0 && z < H) blocked[z * W + x] = 0;
    }
  };
  open(s);
  open(e);
  const g = new Float64Array(W * H).fill(Infinity);
  const from = new Int32Array(W * H).fill(-1);
  const done = new Uint8Array(W * H);
  const ex = e % W;
  const ez = Math.floor(e / W);
  const h = (i: number) => {
    const dx = Math.abs((i % W) - ex);
    const dz = Math.abs(Math.floor(i / W) - ez);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  // A binary heap of [f, cell].
  const heap: [number, number][] = [];
  const push = (f: number, i: number) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p]![0] <= heap[k]![0]) break;
      [heap[p], heap[k]] = [heap[k]!, heap[p]!];
      k = p;
    }
  };
  const pop = (): number => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
        if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k]!, heap[m]!];
        k = m;
      }
    }
    return top[1];
  };
  g[s] = 0;
  push(h(s), s);
  while (heap.length > 0) {
    const i = pop();
    if (done[i]) continue;
    done[i] = 1;
    if (i === e) break;
    const cx = i % W;
    const cz = Math.floor(i / W);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const x = cx + dx;
        const z = cz + dz;
        if (x < 0 || x >= W || z < 0 || z >= H) continue;
        const j = z * W + x;
        if (blocked[j] || done[j]) continue;
        // No cutting a corner between two closed cells.
        if (dx && dz && (blocked[cz * W + x] || blocked[z * W + cx])) continue;
        const ng = g[i]! + (dx && dz ? Math.SQRT2 : 1);
        if (ng < g[j]!) {
          g[j] = ng;
          from[j] = i;
          push(ng + h(j), j);
        }
      }
    }
  }
  if (!done[e]) return null;
  const cells: Vec2[] = [];
  for (let i = e; i !== -1; i = from[i]!) cells.push(centre(i));
  cells.reverse();
  cells[0] = start;
  cells[cells.length - 1] = end;
  // Pull the walk straight: from each point, on to the farthest point it can see past the tables.
  const out: Vec2[] = [cells[0]!];
  let at = 0;
  while (at < cells.length - 1) {
    let next = at + 1;
    for (let j = cells.length - 1; j > at + 1; j--) {
      if (lineClear([cells[at]!, cells[j]!], discs, at === 0 || j === cells.length - 1)) {
        next = j;
        break;
      }
    }
    out.push(cells[next]!);
    at = next;
  }
  return out;
}

/**
 * 🪑 THE JOINED SETS, AS RUNS: the tables that share one shown name (the pieces of a serpentine or a joined set, which
 * `wayfindingNamedIds` names once), in plan order — the map draws each run as one band under its pieces, so the
 * pieces without the name read as part of the named one, never as blank tables.
 */
export function waySetRuns<T extends { table_id: string; table_label: string }>(tables: readonly T[]): T[][] {
  const by = new Map<string, T[]>();
  for (const t of tables) {
    const k = t.table_label.trim();
    if (!k) continue;
    by.set(k, [...(by.get(k) ?? []), t]);
  }
  return [...by.values()].filter((run) => run.length > 1);
}
