/**
 * 👜 THE BAG'S BUILD SHEET — what the workbench reads (specs BAG_MAKER_PLAN_2026-12-12 §7, step B5).
 *
 *   · the cutting list: every pattern piece, how many per bag and for the order, its size and what it is cut from;
 *   · the materials: outer metres per fabric card, lining, stiffening (on a `BAG_BOLT_CM` bolt, an estimate said so);
 *   · the hardware: the closure's part and its size, the strap and its length, per bag and for the order;
 *   · the details: lace (the panel it covers), beads (about how many, the 3D's own spacing), fabric flowers;
 *   · the inside label and the initials (or the event monogram), where and in which thread;
 *   · the copies table (§6): who, the name, the initials, the colour.
 * The 1:1 pattern pages are the gown's own (`lib/gown-pattern/export.ts`), fed `bagPieces`.
 *
 * Pure: no React, no database, and NO MONEY — the sheet is for making, the quote is Make a quote's.
 */
import {
  BAG_BEAD_CAP,
  BAG_INITIALS_AT,
  BAG_THREADS,
  bagBeadsLabel,
  bagClosureLabel,
  bagFabricLabel,
  bagHasFlap,
  bagLaceLabel,
  bagMetalLabel,
  bagShapeOf,
  bagStrapLabel,
  bagStructureLabel,
  bagStructureOf,
  cmWords,
  dimsWords,
  type BagConfig,
} from '@/lib/bag-config';
import { BAG_BOLT_CM, BAG_LAYOUT_WASTE, BAG_SEAM_ALLOW_DEFAULT_CM, bagPieces, bagYardage } from '@/lib/bag-pattern';
import type { GownSeamAllow } from '@/lib/gown-pattern/allowance';

export type BagSheetRow = { label: string; perBag: string; order: string; note?: string };
export type BagBuildSheet = {
  title: string;
  bags: number;
  sizeWords: string;
  cutting: BagSheetRow[];
  materials: BagSheetRow[];
  hardware: BagSheetRow[];
  details: BagSheetRow[];
  personal: BagSheetRow[];
  copies: { n: number; role: string; name: string; initials: string; colour: string }[];
  notes: string | null;
  /** Said under the materials: how the metres were figured. */
  estimateLine: string;
};

/** The gown pages' seam allowance, all round, for every bag piece (cm; bag pieces have plain seams only). */
export function bagSeamAllow(cm = BAG_SEAM_ALLOW_DEFAULT_CM): GownSeamAllow {
  return { seam: cm, hem: cm, zip: cm, neck: cm };
}

export const BAG_ESTIMATE_LINE = `Metres are an estimate: the pieces plus a ${BAG_SEAM_ALLOW_DEFAULT_CM} cm seam allowance, on a ${BAG_BOLT_CM} cm bolt, with ${Math.round(BAG_LAYOUT_WASTE * 100)}% for laying out. Check at the table.`;

const times = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
const piecesWords = (n: number) => times(n, 'piece');

/** About how many beads the front takes at this density — the 3D's own spacing (lattice step 3 → 0.8 cm). */
export function bagBeadEstimate(c: Pick<BagConfig, 'dims' | 'density' | 'beads'>): number {
  if (c.beads === 'none') return 0;
  const [w, h] = c.dims;
  const sp = 3 + (0.8 - 3) * Math.pow(Math.min(1, Math.max(0.05, c.density)), 0.7);
  const lattice = (0.75 * w * h) / (0.866 * sp * sp);
  const border = (2 * (w + h)) / Math.max(0.8, sp * 0.8);
  return Math.min(BAG_BEAD_CAP, Math.round(lattice + border));
}

/** The closure's part, said the way a maker buys it. */
function closurePart(c: BagConfig): string {
  const [w, h, d] = c.dims;
  const metal = bagMetalLabel(c.metal).toLowerCase();
  if (c.closure === 'kisslock') return `Kiss-lock frame, ${cmWords(Math.max(6, w - 1))} cm wide, ${metal}`;
  if (c.closure === 'clasp') return `Clasp, ${metal}`;
  if (c.closure === 'snap') return `Magnetic snap, ${metal}`;
  if (c.closure === 'zipper') return `Zipper, ${cmWords(Math.round(w + 2 * Math.min(d, h / 2)))} cm, ${metal} pull`;
  return `Drawstring cord, ${cmWords(Math.round(Math.PI * ((w + d) / 2) * 2 + 30))} cm, two ${metal} cord ends`;
}

export function bagBuildSheet(c: BagConfig, monogramText: string | null = null): BagBuildSheet {
  const sh = bagShapeOf(c.shape);
  const bags = c.copies.length + 1;
  const order = (n: number) => (bags > 1 ? `${n * bags}` : `${n}`);

  const cutting: BagSheetRow[] = bagPieces(c).map((p) => {
    const xs = p.outline.map((q) => q[0]);
    const ys = p.outline.map((q) => q[1]);
    const size = `${cmWords((Math.max(...xs) - Math.min(...xs)) / 10)} × ${cmWords((Math.max(...ys) - Math.min(...ys)) / 10)} cm`;
    const from = p.from.map((f) => (f.kind === 'outer' ? bagFabricLabel(f.fabric ?? c.fabric) : f.kind === 'lining' ? `lining (${c.lining.name.toLowerCase()})` : 'stiffening')).join(' · ');
    return { label: p.name, perBag: piecesWords(p.count), order: order(p.count), note: `${size}, at the stitching line · ${from}` };
  });

  const y = bagYardage(c, bags);
  const materials: BagSheetRow[] = [
    ...y.outer.map((o) => ({ label: bagFabricLabel(o.fabric), perBag: '', order: `${o.metres} m`, note: o.fabric === c.fabric ? `${c.colour.name} · the body` : 'the second material' })),
    { label: 'Lining', perBag: '', order: `${y.lining} m`, note: c.lining.name },
  ];
  if (bagStructureOf(c) !== 'soft') materials.push({ label: 'Stiffening', perBag: '', order: `${y.stiffening} m`, note: bagStructureLabel(bagStructureOf(c)) });
  if (c.piping) materials.push({ label: 'Piping cord', perBag: `${cmWords(Math.round((2 * (c.dims[0] + c.dims[1]) * 2) + 10))} cm`, order: '', note: 'Round the front and back seams' });

  const hardware: BagSheetRow[] = [{ label: bagClosureLabel(c.closure), perBag: '1', order: order(1), note: closurePart(c) }];
  if (c.strap !== 'none') hardware.push({ label: bagStrapLabel(c.strap), perBag: '1', order: order(1), note: `${c.strapCm} cm${c.strap === 'wrist' ? ' round' : ''} · ${bagMetalLabel(c.metal).toLowerCase()}${c.strap === 'wrist' ? ' · one ring' : ' · two rings'}` });
  if (sh.id === 'tophandle') hardware.push({ label: 'Top handle', perBag: '1', order: order(1), note: `${cmWords(Math.round(c.dims[0] * 0.7))} cm, in the body’s material` });

  const details: BagSheetRow[] = [];
  if (c.lace !== 'none') details.push({ label: `${bagLaceLabel(c.lace)} lace`, perBag: `${cmWords(c.dims[0])} × ${cmWords(c.dims[1])} cm`, order: '', note: bagHasFlap(c) ? 'Over the front panel and the flap' : 'Over the front panel' });
  if (c.beads !== 'none') {
    const n = bagBeadEstimate(c);
    details.push({ label: bagBeadsLabel(c.beads), perBag: `about ${n}`, order: bags > 1 ? `about ${n * bags}` : '', note: `${Math.round(c.density * 100)}% cover · at most ${BAG_BEAD_CAP} on one bag` });
  }
  if (c.flowers) details.push({ label: 'Fabric flowers', perBag: '1 cluster', order: order(1), note: `In ${bagFabricLabel(c.fabric).toLowerCase()}, ${c.colour.name.toLowerCase()}` });

  const personal: BagSheetRow[] = [];
  const where = BAG_INITIALS_AT.find((x) => x.id === c.initialsAt)?.label ?? '';
  const thread = BAG_THREADS.find((x) => x.id === c.thread)?.label.toLowerCase() ?? '';
  if (c.monogram) personal.push({ label: 'Event monogram', perBag: monogramText ?? 'the event’s', order: '', note: `${where} · ${thread} thread` });
  else if (c.initials || c.copies.some((x) => x.initials)) personal.push({ label: 'Initials', perBag: c.initials || '—', order: '', note: `${where} · ${thread} thread${c.copies.length ? ' · each copy’s own, below' : ''}` });
  if (c.label) personal.push({ label: 'Your label', perBag: '1', order: order(1), note: 'Inside, on the lining' });
  if (c.pocket) personal.push({ label: 'Inside pocket', perBag: '1', order: order(1), note: 'Lining, on the back panel' });

  return {
    title: `${sh.label}, ${c.size ? `size ${c.size.toUpperCase()}` : 'made to size'}`,
    bags,
    sizeWords: `${dimsWords(c.dims)} cm outside (width × height × depth)`,
    cutting,
    materials,
    hardware,
    details,
    personal,
    copies: [
      { n: 1, role: 'Bride', name: '', initials: c.monogram ? (monogramText ?? '') : c.initials, colour: c.colour.name },
      ...c.copies.map((x, i) => ({ n: i + 2, role: x.role, name: x.name, initials: x.initials, colour: (x.colour ?? c.colour).name })),
    ],
    notes: c.notes || null,
    estimateLine: BAG_ESTIMATE_LINE,
  };
}

/** The front and side outlines for the sheet's two views, in cm (drawn by the sheet as plain SVG). */
export function bagViewsSvg(c: BagConfig): { front: string; side: string } {
  const [w, h, d] = c.dims;
  const s = 6; // px per cm
  const pad = 18;
  const sh = bagShapeOf(c.shape);
  const front =
    sh.id === 'halfmoon'
      ? `M0 0H${w * s}A${(w * s) / 2} ${h * s} 0 0 1 0 0Z`
      : sh.id === 'pouch' || sh.id === 'bucket'
        ? `M${w * s * 0.12} 0H${w * s * 0.88}L${w * s} ${h * s}H0Z`
        : `M0 0H${w * s}V${h * s}H0Z`;
  const flap = bagHasFlap(c) && sh.id === 'envelope' ? `<path d="M0 0L${(w * s) / 2} ${h * s * 0.62}L${w * s} 0" fill="none" stroke="currentColor" stroke-width="1"/>` : '';
  const label = (x: number, y: number, t: string) => `<text x="${x}" y="${y}" font-size="11" text-anchor="middle" fill="currentColor">${t}</text>`;
  const svg = (iw: number, path: string, extra: string, wl: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${iw * s + pad * 2} ${h * s + pad * 2}" role="img" aria-label="${wl}"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.4"/>${extra}${label((iw * s) / 2, -5, `${cmWords(iw)} cm`)}${label(-9, (h * s) / 2, `${cmWords(h)}`)}</svg>`;
  return {
    front: svg(w, front, flap, 'Front view'),
    side: svg(d, `M0 0H${d * s}V${h * s}H0Z`, '', 'Side view'),
  };
}
