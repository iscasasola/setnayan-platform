/**
 * 👟 THE SHOE IN 3D — its shape, as numbers (v2 "See it real", owner 22 Dec 2026: *"keep building the next versions of
 * the makers"*; specs SHOE_MAKER_PLAN_2026-12-12 §2, §7, §9.2).
 *
 * The prototype's masters (the Blender `.glb` files and their bend-to-her-last code) still live only on the owner's
 * drive, so they could not be brought in. What IS ported from the prototype (`prototypes/shoe_maker_2026-11-28`,
 * v6) is its way of building a shoe — a rigid shell lofted round a last, with a real sole, a heel at its height, a
 * finished topline edge — and its studio light and material recipes (in ./engine.ts). Every number here reads
 * `ShoeFigureSpec`, the ONE spec the 2D drawing also reads, so the drawing and the 3D are always the same pair.
 *
 * Units: mm. x across the foot (+x the big-toe side of a RIGHT shoe), y up from the floor, z along the foot from the
 * back of the heel (z = 0) to the tip of the toe. The left shoe is the right one mirrored (the engine flips x).
 *
 *   · `shoeShape(spec)` — the measurements of this pair: its length, width, heel lift, toe and where the upper is cut.
 *   · `shoeParts(spec)` — the pieces as grids and lines: the upper (two half-shells, left and right of the top line,
 *     so an opening is a clean cut, never a jagged hole), the insole, the sole, the heel, the topline edge, the straps,
 *     the laces and the embellishment's anchor points. The engine turns these into meshes.
 *
 * A guide drawing of the design, not the shoemaker's last: the real fit is made at the fitting (plan §7). Pure: no
 * three.js, no DOM — so it is tested in node.
 */
import type { ShoeFigureSpec } from '@/lib/shoe-config';

export type V3 = [number, number, number];
/** A surface as rows × cols points (row-major). The engine triangulates it and works out its normals. */
export type ShoeGrid = { rows: number; cols: number; pts: Float32Array; uv: Float32Array; /** Wound the other way: its outside is the other face. */ flip?: boolean };
/** A tube along a line of points (a strap, a lace, the topline edge). */
export type ShoeLine = { pts: V3[]; r: number; closed: boolean };
export type ShoeParts = {
  /** The upper's two half-shells (outside faces out); empty for a sandal's open front (its bands are here too). */
  upper: ShoeGrid[];
  insole: ShoeGrid;
  sole: ShoeGrid[];
  heel: ShoeGrid[];
  /** The finished edge round every opening of the upper. */
  edges: ShoeLine[];
  straps: ShoeLine[];
  laces: ShoeLine[];
  /** Where an embellishment sits: a point on the upper and the way out of it. */
  deco: { at: V3; out: V3 }[];
  /** The vamp's face, for a lace overlay or embroidery laid over the upper (the same shells, a hair out). */
  overlay: ShoeGrid[];
  /** The pair's box, for the camera and the floor. */
  box: { min: V3; max: V3 };
};

const PI = Math.PI;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** How far each toe reaches past the foot (mm), and its plan shape (a superellipse: higher = squarer). */
const TOE: Record<ShoeFigureSpec['toe'], { extra: number; p: number; box: number }> = {
  pointed: { extra: 30, p: 1.15, box: 17 },
  almond: { extra: 17, p: 1.7, box: 23 },
  round: { extra: 9, p: 2.1, box: 27 },
  square: { extra: 9, p: 5, box: 27 },
  peep: { extra: 11, p: 2, box: 25 },
  open: { extra: 7, p: 2.1, box: 22 },
};

export type ShoeShape = {
  /** The foot's length the pair is drawn round, and the shoe's own length (the toe reaches past the foot). */
  foot: number;
  len: number;
  /** The widest point across the ball. */
  wid: number;
  /** How high the heel seat stands (mm, the bottom of the sole under the heel). */
  lift: number;
  /** The sole's thickness. */
  sole: number;
  spring: number;
  toe: (typeof TOE)[ShoeFigureSpec['toe']];
  /** Where the vamp closes over the foot (z); before it, the upper is cut to `cut(z)`. */
  throat: number;
};

/** A guide foot per line (mm): a women's 24 cm, a men's 27 cm, a child's 19 cm. */
const FOOT: Record<ShoeFigureSpec['line'], number> = { women: 240, men: 270, kids: 190 };

export function shoeShape(spec: ShoeFigureSpec): ShoeShape {
  const foot = FOOT[spec.line];
  const toe = { ...TOE[spec.toe], box: TOE[spec.toe].box + (spec.line === 'men' ? 6 : spec.line === 'kids' ? -3 : 0) };
  const lift = Math.round(spec.lift * 1.5);
  const sole = spec.line === 'men' ? 10 : spec.line === 'kids' ? 7 : spec.heelShape === 'low' ? 6 : 4;
  const throat = spec.build === 'laced' ? 0.3 * foot : spec.build === 'slip_on' ? 0.48 * foot : spec.type === 'mary_jane' || spec.type === 'flats' ? 0.66 * foot : 0.62 * foot;
  return { foot, len: foot + toe.extra, wid: foot * (spec.line === 'kids' ? 0.4 : 0.38), lift, sole, spring: Math.min(12, 4 + lift * 0.06), toe, throat };
}

/** Half the sole's width at z (plan view), and the centre line's lean toward the big toe. */
export function halfWidth(s: ShoeShape, z: number): number {
  const L = s.foot;
  const W = s.wid;
  const back = 0.16 * L;
  const ball = 0.7 * L;
  if (z <= 0) return 0;
  if (z < back) {
    const u = 1 - z / back;
    return 0.31 * W * Math.sqrt(Math.max(0, 1 - u * u));
  }
  if (z < ball) return lerp(0.31 * W, 0.5 * W, ss(back, ball, z)) - 0.035 * W * Math.sin((PI * (z - back)) / (ball - back));
  if (z >= s.len) return 0;
  const v = (z - ball) / (s.len - ball);
  return 0.5 * W * Math.pow(Math.max(0, 1 - Math.pow(v, s.toe.p)), 1 / s.toe.p);
}
export const centreX = (s: ShoeShape, z: number): number => 0.045 * s.wid * ss(0.45 * s.foot, s.len, z);

/** The bottom of the sole at z: the heel seat at its lift, down through the waist to the ball, then the toe spring. */
export function soleY(s: ShoeShape, z: number): number {
  const L = s.foot;
  const seat = 0.22 * L;
  const ball = 0.7 * L;
  if (z <= seat) return s.lift;
  if (z <= ball) return s.lift * (1 - ss(seat, ball, z));
  const v = clamp((z - ball) / (s.len - ball), 0, 1);
  return s.spring * v * v;
}

/** How high the last stands above the insole at z: the toe box, the vamp, the instep, the back. */
export function lastHeight(s: ShoeShape, z: number): number {
  const L = s.foot;
  const tb = s.toe.box;
  const pts: [number, number][] = [
    [0, 72],
    [0.2 * L, 72],
    [0.45 * L, 62],
    [0.7 * L, 40],
    [0.86 * L, tb + 3],
    [s.len - 14, tb],
  ];
  if (z >= s.len - 14) return tb * Math.sqrt(clamp((s.len - z) / 14, 0, 1));
  for (let i = 1; i < pts.length; i++) {
    const [z0, h0] = pts[i - 1]!;
    const [z1, h1] = pts[i]!;
    if (z <= z1) return lerp(h0, h1, ss(z0, z1, z));
  }
  return tb;
}

/**
 * The upper's cut at z: the most height above the insole it reaches (Infinity = it closes over the foot). The pump's
 * back and sides, the slingback's open back, the loafer's low throat, the peep toe's window, a sandal's bands.
 */
export function upperCut(spec: ShoeFigureSpec, s: ShoeShape, z: number): number {
  const L = s.foot;
  const full = Infinity;
  if (spec.build === 'sandal') {
    // A toe band across the front, and a heel counter unless it is a slingback.
    if (z >= 0.76 * L && z <= 0.86 * L) return full;
    if (spec.strap !== 'slingback' && z <= 0.2 * L) return lerp(40, 18, ss(0.08 * L, 0.2 * L, z));
    return 0;
  }
  if (spec.build === 'laced') return z <= 0.26 * L ? lerp(64, 58, ss(0, 0.26 * L, z)) : full;
  if (spec.build === 'slip_on') {
    if (z <= 0.3 * L) return lerp(52, 40, ss(0, 0.3 * L, z));
    if (z < s.throat) return lerp(40, lastHeight(s, s.throat) + 1, ss(0.3 * L, s.throat, z));
    return full;
  }
  // A court: pumps, flats, wedges, block heels, Mary Janes.
  if (spec.toe === 'peep' && z >= s.len - 24) return 0.42 * lastHeight(s, z);
  if (z >= s.throat) return full;
  if (spec.strap === 'slingback') {
    if (z <= 0.3 * L) return 0;
    return lerp(16, lastHeight(s, s.throat) + 1, Math.pow(ss(0.3 * L, s.throat, z), 1.4));
  }
  if (z <= 0.35 * L) return lerp(spec.line === 'kids' ? 44 : 56, 26, ss(0, 0.35 * L, z));
  return lerp(26, lastHeight(s, s.throat) + 1, Math.pow(ss(0.35 * L, s.throat, z), 1.5));
}

/** The arch of the last across at z: angle 0 is the outer sole edge (-x side), π/2 the top, π the inner edge. */
const ARCH = 2.6;
export function archPoint(s: ShoeShape, z: number, th: number, out = 0): V3 {
  const hw = halfWidth(s, z) + out;
  const hl = lastHeight(s, z) + out;
  const c = Math.cos(th);
  const sn = Math.sin(th);
  const x = centreX(s, z) - hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / ARCH);
  const y = soleY(s, z) + s.sole + hl * Math.pow(Math.abs(sn), 2 / ARCH);
  return [x, y, z];
}
/** The angle at which the arch at z reaches `cut` above the insole (π/2 = the whole arch). */
export function cutAngle(s: ShoeShape, z: number, cut: number): number {
  const hl = lastHeight(s, z);
  if (cut >= hl) return PI / 2;
  if (cut <= 0 || hl <= 0) return 0;
  return Math.asin(Math.pow(cut / hl, ARCH / 2));
}

function grid(rows: number, cols: number, at: (r: number, c: number) => V3): ShoeGrid {
  const pts = new Float32Array(rows * cols * 3);
  const uv = new Float32Array(rows * cols * 2);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const p = at(r, c);
      const k = r * cols + c;
      pts[k * 3] = p[0];
      pts[k * 3 + 1] = p[1];
      pts[k * 3 + 2] = p[2];
      uv[k * 2] = c / Math.max(1, cols - 1);
      uv[k * 2 + 1] = r / Math.max(1, rows - 1);
    }
  return { rows, cols, pts, uv };
}

/** The stations along the foot, closer together at the heel and the toe where the shape turns fastest. */
function stations(s: ShoeShape, n: number, z0 = 0, z1 = s.len): number[] {
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push(lerp(z0, z1, 0.5 - 0.5 * Math.cos(PI * t)));
  }
  return out;
}

/** Deterministic scatter (the same pair always has the same crystals). */
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

export function shoeParts(spec: ShoeFigureSpec, detail: 'phone' | 'full' = 'full'): ShoeParts {
  const s = shoeShape(spec);
  const L = s.foot;
  const NZ = detail === 'phone' ? 44 : 64;
  const NA = detail === 'phone' ? 12 : 18;
  const zs = stations(s, NZ);
  const cutAt = (z: number) => cutAngle(s, z, upperCut(spec, s, z));

  // ── The upper: two half-shells. Each row is a station; each column runs from the sole edge up to the cut. A
  //    station with nothing (a sandal between its bands, a slingback's back) still has a row, squeezed to the sole
  //    edge, so a shell is one clean surface; the engine drops rows that are all edge.
  const half = (side: -1 | 1, out: number): ShoeGrid =>
    grid(zs.length, NA + 1, (r, c) => {
      const z = zs[r]!;
      const th = (cutAt(z) * c) / NA;
      return archPoint(s, z, side < 0 ? th : PI - th, out);
    });
  const upper = [half(-1, 0), { ...half(1, 0), flip: true }];

  // ── The vamp's face for an overlay (from the throat forward), a hair outside the upper.
  const vz = stations(s, Math.round(NZ / 2), Math.max(0, s.throat - 0.06 * L), s.len - 2);
  const vamp = (side: -1 | 1): ShoeGrid =>
    grid(vz.length, NA + 1, (r, c) => {
      const z = vz[r]!;
      const th = (cutAt(z) * c) / NA;
      return archPoint(s, z, side < 0 ? th : PI - th, 0.5);
    });
  const overlay = spec.build === 'sandal' ? [] : [vamp(-1), { ...vamp(1), flip: true }];

  // ── The topline edge: along each side's cut, and over the top where the upper closes (the throat).
  const edges: ShoeLine[] = [];
  {
    let run: V3[] = [];
    const flush = (closed = false) => {
      if (run.length > 2) edges.push({ pts: run, r: 1.1, closed });
      run = [];
    };
    for (const side of [-1, 1] as const) {
      for (const z of zs) {
        const a = cutAt(z);
        if (a > 0.02 && a < PI / 2 - 0.01) run.push(archPoint(s, z, side < 0 ? a : PI - a, 0.4));
        else flush();
      }
      flush();
    }
    // Over the top at each place the cut meets the full arch (the throat, the front of a band, the peep's window).
    for (let i = 1; i < zs.length; i++) {
      const a0 = cutAt(zs[i - 1]!);
      const a1 = cutAt(zs[i]!);
      const opens = (a0 < PI / 2 - 0.01) !== (a1 < PI / 2 - 0.01);
      if (!opens) continue;
      const z = a0 >= PI / 2 - 0.01 ? zs[i - 1]! : zs[i]!;
      const arc: V3[] = [];
      for (let k = 0; k <= 14; k++) arc.push(archPoint(s, z, lerp(cutAt(z === zs[i] ? zs[i - 1]! : zs[i]!), PI - cutAt(z === zs[i] ? zs[i - 1]! : zs[i]!), k / 14), 0.4));
      edges.push({ pts: arc, r: 1.1, closed: false });
    }
  }

  // ── The insole (the top of the sole, inside the shoe) and the sole: top face, bottom face and the wall.
  const NX = 6;
  const across = (z: number, k: number, y: number): V3 => [centreX(s, z) + lerp(-1, 1, k / NX) * halfWidth(s, z), y, z];
  const insole = grid(zs.length, NX + 1, (r, c) => across(zs[r]!, c, soleY(s, zs[r]!) + s.sole + 0.2));
  const soleTop = grid(zs.length, NX + 1, (r, c) => across(zs[r]!, NX - c, soleY(s, zs[r]!) + s.sole));
  const soleBottom = grid(zs.length, NX + 1, (r, c) => across(zs[r]!, c, soleY(s, zs[r]!)));
  // The wall: round the outline (out one side, back the other), between the bottom and the top of the sole.
  const ring: number[] = [...zs.map((z) => -z - 1e-6), ...[...zs].reverse()];
  const wall = grid(2, ring.length, (r, c) => {
    const v = ring[c]!;
    const z = Math.abs(v);
    const side = v < 0 ? -1 : 1;
    return [centreX(s, z) + side * halfWidth(s, z) * 1.01, soleY(s, z) + (r === 0 ? 0 : s.sole), z];
  });
  const sole = [soleTop, soleBottom, wall];

  // ── The heel.
  const heel: ShoeGrid[] = [];
  const NR = detail === 'phone' ? 20 : 28;
  const H = s.lift;
  if (spec.heelShape === 'wedge') {
    // Filled from the floor up to the sole, heel to ball: its two sides, its back, its floor.
    const wz = stations(s, Math.round(NZ / 2), 0.001, 0.7 * L);
    for (const side of [-1, 1] as const) heel.push(grid(2, wz.length, (r, c) => [centreX(s, wz[c]!) + side * halfWidth(s, wz[c]!), r === 0 ? 0 : soleY(s, wz[c]!), wz[c]!]));
    heel.push(grid(wz.length, NX + 1, (r, c) => across(wz[r]!, NX - c, 0)));
  } else if (H > 2) {
    const block = spec.heelShape !== 'stiletto';
    const topZ = 0.1 * L;
    const top = { rx: 0.27 * s.wid, rz: 0.085 * L, z: topZ };
    const bot = spec.heelShape === 'stiletto' ? { rx: 4.5, rz: 4.5, z: 0.055 * L } : spec.heelShape === 'block' ? { rx: 0.22 * s.wid, rz: 0.07 * L, z: 0.095 * L } : { rx: 0.26 * s.wid, rz: 0.08 * L, z: 0.1 * L };
    const pw = block ? 4 : 2.2;
    const rows = 12;
    heel.push(
      grid(rows + 1, NR + 1, (r, c) => {
        const t = r / rows;
        // A stiletto narrows fast under the seat, then runs straight; a block tapers evenly.
        const f = block ? t : 1 - Math.pow(1 - t, 3);
        const rx = lerp(top.rx, bot.rx, f);
        const rz = lerp(top.rz, bot.rz, f);
        const cz = lerp(top.z, bot.z, t);
        const a = (2 * PI * c) / NR;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const x = centreX(s, cz) + rx * Math.sign(ca) * Math.pow(Math.abs(ca), 2 / pw);
        const z = cz + rz * Math.sign(sa) * Math.pow(Math.abs(sa), 2 / pw);
        const y = lerp(soleY(s, z) + 0.2, 0, t);
        return [x, y, z];
      }),
    );
    // The top lift: the heel's floor.
    heel.push(
      grid(2, NR + 1, (r, c) => {
        const a = (-2 * PI * c) / NR;
        const k = r === 0 ? 0 : 1;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        return [centreX(s, bot.z) + k * bot.rx * Math.sign(ca) * Math.pow(Math.abs(ca), 2 / pw), 0.05, bot.z + k * bot.rz * Math.sign(sa) * Math.pow(Math.abs(sa), 2 / pw)];
      }),
    );
  }

  // ── Straps (a sandal's, a pump's, a Mary Jane's) and laces.
  const straps: ShoeLine[] = [];
  // the ankle strap sits just above the back of the counter (a sandal's lower counter, a pump's higher one)
  const backTop = Math.min(lastHeight(s, 0), spec.build === 'sandal' && spec.strap === 'slingback' ? 40 : upperCut(spec, s, 0.001));
  const ankleC: V3 = [centreX(s, 0.13 * L), soleY(s, 0.001) + s.sole + (Number.isFinite(backTop) && backTop > 0 ? backTop : 56) + 5, 0.14 * L];
  const ankle = (): ShoeLine => {
    const pts: V3[] = [];
    for (let k = 0; k < 24; k++) {
      const a = (2 * PI * k) / 24;
      pts.push([ankleC[0] + Math.cos(a) * (0.3 * s.wid + 3), ankleC[1] + Math.sin(a) * 4, ankleC[2] + Math.sin(a) * (0.17 * L)]);
    }
    return { pts, r: 2.4, closed: true };
  };
  if (spec.strap === 'ankle' || spec.strap === 't_strap') straps.push(ankle());
  if (spec.strap === 't_strap') {
    const from = archPoint(s, spec.build === 'sandal' ? 0.8 * L : s.throat + 4, PI / 2, 0.8);
    const mid = archPoint(s, 0.5 * L, PI / 2, 4);
    straps.push({ pts: [from, mid, [ankleC[0], ankleC[1] + 1, ankleC[2] + 0.17 * L]], r: 2.4, closed: false });
  }
  if (spec.strap === 'slingback') {
    const pts: V3[] = [];
    const zf = 0.34 * L;
    for (let k = 0; k <= 16; k++) {
      const a = (PI * k) / 16; // round the back of the heel, side to side
      const z = lerp(zf, -2, Math.sin(a));
      const side = Math.cos(a);
      const hw = halfWidth(s, Math.max(z, 0.04 * L)) + 2.5;
      pts.push([centreX(s, z) - side * hw, soleY(s, Math.max(0, z)) + s.sole + lerp(14, 40, Math.sin(a)), z]);
    }
    straps.push({ pts, r: 2.2, closed: false });
  }
  if (spec.strap === 'across') {
    const z = 0.52 * L;
    const pts: V3[] = [];
    // from one side's topline to the other's, over the instep (where her foot is), hugging rather than standing up
    const a = cutAt(z);
    const y0 = soleY(s, z) + s.sole;
    const lo = archPoint(s, z, a, 1.5)[1] - y0;
    const top = Math.max(lo + 6, 0.7 * lastHeight(s, z));
    for (let k = 0; k <= 16; k++) {
      const th = lerp(a, PI - a, k / 16);
      const p = archPoint(s, z, th, 2.5);
      p[1] = y0 + lerp(lo, top, Math.sin(PI * (k / 16)));
      pts.push(p);
    }
    straps.push({ pts, r: 3, closed: false });
  }
  if (spec.build === 'sandal') {
    // the band from the toe band back to the ankle, over the instep
    const pts: V3[] = [];
    for (let k = 0; k <= 12; k++) pts.push(archPoint(s, 0.62 * L, lerp(0.25, PI - 0.25, k / 12), 2.5));
    straps.push({ pts, r: 2.2, closed: false });
  }
  const laces: ShoeLine[] = [];
  if (spec.build === 'laced') {
    for (let i = 0; i < 5; i++) {
      const z = lerp(0.33 * L, 0.52 * L, i / 4);
      laces.push({ pts: [archPoint(s, z, PI / 2 - 0.34, 1.2), archPoint(s, z, PI / 2, 1.8), archPoint(s, z, PI / 2 + 0.34, 1.2)], r: 0.9, closed: false });
    }
  }

  // ── Where an embellishment sits.
  const deco: ShoeParts['deco'] = [];
  const outAt = (z: number, th: number): { at: V3; out: V3 } => {
    const a = archPoint(s, z, th, 0.6);
    const b = archPoint(s, z, th, 2.6);
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d) || 1;
    return { at: a, out: [d[0] / l, d[1] / l, d[2] / l] };
  };
  const front = spec.build === 'sandal' ? 0.8 * L : Math.min(s.len - 30, s.throat + 0.05 * L);
  if (spec.embellishment === 'crystals') {
    const r = rng(7);
    const z0 = spec.build === 'sandal' ? 0.77 * L : s.throat + 2;
    const z1 = spec.build === 'sandal' ? 0.85 * L : s.len - 14;
    for (let i = 0; i < (detail === 'phone' ? 70 : 140); i++) {
      const z = lerp(z0, z1, r());
      const lim = cutAt(z);
      deco.push(outAt(z, lerp(Math.max(0.3, PI / 2 - lim + 0.25), Math.min(PI - 0.3, PI / 2 + lim - 0.25), r())));
    }
  } else if (spec.embellishment === 'pearls') {
    for (const e of edges) for (let i = 0; i < e.pts.length; i += 2) deco.push({ at: e.pts[i]!, out: [0, 1, 0] });
  } else if (spec.embellishment !== 'none') deco.push(outAt(front, PI / 2));

  // ── The box.
  const min: V3 = [Infinity, 0, -4];
  const max: V3 = [-Infinity, -Infinity, s.len];
  for (const g of [...upper, insole]) {
    for (let i = 0; i < g.pts.length; i += 3) {
      min[0] = Math.min(min[0], g.pts[i]!);
      max[0] = Math.max(max[0], g.pts[i]!);
      max[1] = Math.max(max[1], g.pts[i + 1]!);
    }
  }
  if (straps.length) for (const l of straps) for (const p of l.pts) max[1] = Math.max(max[1], p[1]);
  return { upper, insole, sole, heel, edges, straps, laces, deco, overlay, box: { min, max } };
}
