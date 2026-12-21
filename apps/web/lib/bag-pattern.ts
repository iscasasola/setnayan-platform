/**
 * 👜 THE BAG'S PATTERN PIECES — what the workbench cuts (specs BAG_MAKER_PLAN_2026-12-12 §7: body, flap, gussets, lining,
 * stiffening, at 1:1 on the gown's tiled pages with the 5 cm test square, seam allowances on by default).
 *
 * Each piece is drawn in mm at its finished (stitching-line) size, as a `GownBlockPiece`, so the gown's own true-size
 * pages print it (`lib/gown-pattern/export.ts`: page map, 1 cm overlaps, a 5 cm test square on every page). The cut line
 * is the stitching line plus the shop's seam allowance (`BAG_SEAM_ALLOW_DEFAULT_CM`, 1 cm; on by default).
 *
 * The metres each material needs are read from the same pieces (`bagYardage`): the cut area of every piece, times how
 * many are cut, times the bags in the order, on a bolt `BAG_BOLT_CM` wide, plus 15% for laying out round the grain. A
 * figure that is an estimate says so on the sheet; the shop confirms it at the table.
 *
 * Pure: no React, no database, no money.
 */
import type { GownBlockPiece, GownPoint } from '@/lib/gown-pattern/skirt';
import { bagHasFlap, bagShapeOf, bagStructureOf, type BagConfig, type BagFabric } from '@/lib/bag-config';
import { formatCount } from '@/lib/format-number';

export const BAG_SEAM_ALLOW_DEFAULT_CM = 1;
/** The bolt width the metres are figured on (a common 112 cm / 44 in bolt). Said on the sheet. */
export const BAG_BOLT_CM = 112;
export const BAG_LAYOUT_WASTE = 0.15;

export type BagMaterialKind = 'outer' | 'lining' | 'stiffening';

export type BagPiece = GownBlockPiece & {
  /** How many of this piece one bag needs. */
  count: number;
  /** What it is cut from: the outer fabric (which card), the lining, the stiffening. */
  from: { kind: BagMaterialKind; fabric?: BagFabric }[];
};

const r1 = (v: number) => Math.round(v * 10) / 10;
const rect = (w: number, h: number): GownPoint[] => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];
/** A half ellipse hanging from a straight top edge: width w, depth h (mm). */
function halfEllipse(w: number, h: number, n = 24): GownPoint[] {
  const pts: GownPoint[] = [[0, 0], [w, 0]];
  for (let i = 1; i < n; i += 1) {
    const t = Math.PI * (i / n);
    pts.push([r1(w / 2 + (w / 2) * Math.cos(t)), r1(h * Math.sin(t))]);
  }
  return pts;
}
function ellipse(w: number, h: number, n = 32): GownPoint[] {
  const pts: GownPoint[] = [];
  for (let i = 0; i < n; i += 1) {
    const t = (2 * Math.PI * i) / n;
    pts.push([r1(w / 2 + (w / 2) * Math.cos(t)), r1(h / 2 + (h / 2) * Math.sin(t))]);
  }
  return pts;
}
/** A panel with rounded lower corners (a frame purse's body), radius r. */
function roundedBottom(w: number, h: number, r: number, n = 8): GownPoint[] {
  const pts: GownPoint[] = [[0, 0], [w, 0]];
  for (let i = 0; i <= n; i += 1) {
    const t = (Math.PI / 2) * (i / n);
    pts.push([r1(w - r + r * Math.cos(t)), r1(h - r + r * Math.sin(t))]);
  }
  for (let i = 0; i <= n; i += 1) {
    const t = Math.PI / 2 + (Math.PI / 2) * (i / n);
    pts.push([r1(r + r * Math.cos(t)), r1(h - r + r * Math.sin(t))]);
  }
  return pts;
}
/** Half the ellipse's perimeter (Ramanujan), mm. */
const halfEllipseArc = (w: number, h: number) => {
  const a = w / 2;
  const b = h;
  return (Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))) / 2;
};

function piece(name: string, cut: string, outline: GownPoint[], count: number, from: BagPiece['from']): BagPiece {
  const ys = outline.map((p) => p[1]);
  const xs = outline.map((p) => p[0]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const mid = (x0 + x1) / 2;
  return {
    name,
    cut,
    outline,
    darts: [],
    marks: [],
    points: [],
    grain: [
      [mid, y0 + (y1 - y0) * 0.2],
      [mid, y0 + (y1 - y0) * 0.8],
    ],
    vent: 0,
    edges: outline.map(() => 'seam' as const),
    count,
    from,
  };
}

const cutWords = (count: number, from: BagPiece['from']) => `Cut ${formatCount(count)} · ${from.map((f) => (f.kind === 'outer' ? 'outer' : f.kind)).join(', ')}`;

/** The pieces one bag of this design is cut from, at the stitching line, mm. */
export function bagPieces(c: BagConfig): BagPiece[] {
  const sh = bagShapeOf(c.shape);
  const [W, H, D] = c.dims.map((v) => v * 10) as [number, number, number];
  const stiff = bagStructureOf(c) !== 'soft';
  const body = c.fabric;
  const side = c.sideFabric ?? c.fabric;
  const flapF = c.flapFabric ?? c.fabric;
  const from = (fabric: BagFabric, lining = true): BagPiece['from'] => [{ kind: 'outer', fabric }, ...(lining ? [{ kind: 'lining' as const }] : []), ...(stiff ? [{ kind: 'stiffening' as const }] : [])];
  const out: BagPiece[] = [];
  const add = (name: string, outline: GownPoint[], count: number, f: BagPiece['from']) => out.push(piece(name, cutWords(count, f), outline, count, f));

  if (sh.id === 'pouch' || sh.id === 'bucket') {
    const round = Math.PI * ((W + D) / 2);
    // A pouch's top folds over into the drawstring's casing (4 cm).
    add('Body wrap', rect(r1(round), r1(H + (sh.id === 'pouch' ? 40 : 0))), 1, from(body));
    add('Base', sh.id === 'pouch' ? ellipse(r1((W + D) / 2), r1((W + D) / 2)) : ellipse(W, D), 1, from(side));
  } else {
    const panel = sh.id === 'halfmoon' ? halfEllipse(W, H) : sh.id === 'frame' ? roundedBottom(W, H, Math.min(W, H) * 0.3) : rect(W, H);
    add('Front and back', panel, 2, from(body));
    const along = sh.id === 'halfmoon' ? halfEllipseArc(W, H) : 2 * H + W;
    add('Gusset (sides and base)', rect(r1(along), D), 1, from(side));
    if (bagHasFlap(c)) {
      const k = ({ envelope: 0.62, wristlet: 0.35, halfmoon: 0.5, tophandle: 0.5, crossbody: 0.6 } as Record<string, number>)[sh.id] ?? 0.5;
      const F = r1(H * k + D);
      const flap: GownPoint[] =
        sh.id === 'envelope'
          ? [[0, 0], [W, 0], [W, r1(D)], [r1(W / 2), F], [0, r1(D)]]
          : sh.id === 'halfmoon'
            ? halfEllipse(W, F)
            : rect(W, F);
      add('Flap', flap, 1, from(flapF));
    }
  }
  if (c.pocket) add('Inside pocket', rect(r1(W * 0.6), r1(Math.min(H * 0.45, 140))), 2, [{ kind: 'lining' }]);
  return out;
}

/** A polygon's area (shoelace), mm². */
const area = (pts: readonly GownPoint[]) => Math.abs(pts.reduce((a, p, i) => a + p[0] * pts[(i + 1) % pts.length]![1] - pts[(i + 1) % pts.length]![0] * p[1], 0)) / 2;
const perimeter = (pts: readonly GownPoint[]) => pts.reduce((a, p, i) => a + Math.hypot(pts[(i + 1) % pts.length]![0] - p[0], pts[(i + 1) % pts.length]![1] - p[1]), 0);
/** The cut area: the piece grown by the allowance all round (area + perimeter × sa + the corners). */
export const bagCutArea = (p: BagPiece, saCm = BAG_SEAM_ALLOW_DEFAULT_CM) => area(p.outline) + perimeter(p.outline) * saCm * 10 + Math.PI * (saCm * 10) ** 2;

export type BagYardage = { outer: { fabric: BagFabric; metres: number }[]; lining: number; stiffening: number };

/** Metres to the nearest 0.1 above, at least 0.1. */
const metresOf = (mm2: number) => (mm2 <= 0 ? 0 : Math.max(0.1, Math.ceil(((mm2 * (1 + BAG_LAYOUT_WASTE)) / (BAG_BOLT_CM * 10) / 1000) * 10) / 10));

/** The metres each material needs for `bags` bags of this design (an estimate; the sheet says so). */
export function bagYardage(c: BagConfig, bags = 1, saCm = BAG_SEAM_ALLOW_DEFAULT_CM): BagYardage {
  const outer = new Map<BagFabric, number>();
  let lining = 0;
  let stiffening = 0;
  for (const p of bagPieces(c)) {
    const a = bagCutArea(p, saCm) * p.count * bags;
    for (const f of p.from) {
      if (f.kind === 'outer' && f.fabric) outer.set(f.fabric, (outer.get(f.fabric) ?? 0) + a);
      else if (f.kind === 'lining') lining += a;
      else if (f.kind === 'stiffening') stiffening += a;
    }
  }
  return { outer: [...outer.entries()].map(([fabric, mm2]) => ({ fabric, metres: metresOf(mm2) })), lining: metresOf(lining), stiffening: metresOf(stiffening) };
}
