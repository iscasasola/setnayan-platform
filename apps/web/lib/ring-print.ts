/**
 * 💍 ring-print — the Ring Maker's two printed pages at TRUE SIZE (RING_MAKER_PLAN_2026-12-12 §6 and §7, step R4).
 *
 *   · `ringSizerBook` — the couple's printable sizer: a paper strip with a millimetre scale (wrap it round the finger,
 *     read where the end meets = the inside measurement in mm) and a row of circles to lay a worn ring on, each named
 *     by its inside measurement. A 5 cm test square on the page, as on the gown pattern pages. No size number from any
 *     size system is printed: the plan sets none (§6, "No conversion table is invented"), so the page reads in mm and
 *     the jeweller's own scale labels it.
 *   · `ringBuildSheetBook` — the jeweller's build sheet: each piece's profile, width, thickness, inside measurement,
 *     size label, finish, setting and height, its stones, the engraving and the order on the finger, and a metal weight
 *     estimate marked "est."; a side view and a top view of each band, drawn 1:1. A size not given says "size to confirm"
 *     on the sheet and the band is drawn at the maker's stand-in size, said in words.
 *
 * Both are the gown pattern pages' own drawing model (`GownDraw`, mm, y down), so they print and preview through the
 * same `gownPageSvg` / `gownPatternPdf` — one printing path for every maker. No price on the sizer; the build sheet is
 * the jeweller's own workshop page and carries no quote total (the quote goes through Make a quote).
 * 🔒 lib/ring-print.test.ts
 */
import { GOWN_PAPERS, GOWN_PAT_INK, GOWN_PAT_MARGIN, GOWN_TEST_SQUARE_MM, type GownDraw, type GownInk, type GownPaper, type GownPatternBook } from './gown-pattern/export';
import { RING_DRAWN_MM, RING_SIZE_MM, f1, type RingHand } from './ring-config';
import type { RingQuote } from './ring-maker';
import type { JewelDrawing, JewelSheet } from './jewel-maker';
import { formatCount } from './format-number';

const I = GOWN_PAT_INK;
type Pt = [number, number];

/** An ID-1 card (a bank card or a driver's licence): 85.60 × 53.98 mm by ISO/IEC 7810. The worn-ring screen is set with it. */
export const RING_CARD_MM = { w: 85.6, h: 53.98 } as const;

/** The worn-ring screen: the inside measurement (mm round the inside) from a circle matched on screen, once the screen is set with a card. */
export function ringCircFromScreen(circleDiaPx: number, cardWidthPx: number): number | null {
  if (!(circleDiaPx > 0) || !(cardWidthPx > 0)) return null;
  const mm = Math.PI * circleDiaPx * (RING_CARD_MM.w / cardWidthPx);
  return mm >= RING_SIZE_MM.min && mm <= RING_SIZE_MM.max ? Math.round(mm * 10) / 10 : null;
}

/** The circles on the sizer, by inside measurement (mm): every 2 mm across the maker's whole range. */
export const RING_SIZER_CIRCLES_MM: readonly number[] = Array.from({ length: Math.floor((RING_SIZE_MM.max - RING_SIZE_MM.min) / 2) + 1 }, (_, i) => RING_SIZE_MM.min + 2 * i);

const circle = (cx: number, cy: number, r: number, n = 96): Pt[] => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n)] as Pt);
const text = (x: number, y: number, size: number, t: string, o: Partial<Extract<GownDraw, { k: 'text' }>> = {}): GownDraw => ({ k: 'text', x, y, size, text: t, color: I.ink, ...o });
const line = (a: Pt, b: Pt, width = 0.25, stroke: GownInk = I.ink): GownDraw => ({ k: 'path', pts: [a, b], closed: false, stroke, width });
const wrap = (t: string, n: number) => {
  const out: string[] = [];
  let l = '';
  for (const w of t.split(' ')) {
    if (l && (l + ' ' + w).length > n) {
      out.push(l);
      l = w;
    } else l = l ? `${l} ${w}` : w;
  }
  if (l) out.push(l);
  return out;
};
function testSquare(x: number, y: number): GownDraw[] {
  return [
    { k: 'rect', x, y, w: GOWN_TEST_SQUARE_MM, h: GOWN_TEST_SQUARE_MM, stroke: I.blue, width: 0.35, testSquare: true },
    text(x + 25, y + 23, 4.2, '5 cm test square', { anchor: 'middle', color: I.blue }),
    text(x + 25, y + 30, 3.2, 'measure it first', { anchor: 'middle', color: I.blue }),
  ];
}
function book(paper: GownPaper, pages: GownPatternBook['pages']): GownPatternBook {
  const pp = GOWN_PAPERS[paper], aw = pp.w - 2 * GOWN_PAT_MARGIN, ah = pp.h - 2 * GOWN_PAT_MARGIN;
  return { paper, aw, ah, pages, total: pages.length, tiles: 0, diagrams: [], perPiece: [], plot: { w: aw, h: ah, ops: [] } };
}

/** The strip's scale: 0 to this many mm, read where the end meets. Longer than the largest finger the maker draws. */
export const RING_STRIP_MM = 90;

/** 📏 The couple's printable sizer (plan §6, way 2), on one page of the chosen paper. */
export function ringSizerBook(paper: GownPaper): GownPatternBook {
  const pp = GOWN_PAPERS[paper], aw = pp.w - 2 * GOWN_PAT_MARGIN;
  const ops: GownDraw[] = [
    text(2, 7, 5, 'Ring sizer · print at 100% (actual size)', { bold: true }),
    ...wrap('Check the 5 cm square with a ruler first. If it is not 5 cm, print again at "actual size" (not "fit to page").', 100).map((l, i) => text(2, 14 + i * 4.6, 3.3, l)),
  ];
  // 1 · the strip
  const sx = 10, sy = 32, sw = RING_STRIP_MM + 14, sh = 9;
  ops.push(text(2, sy - 4, 4, '1 · A strip for the finger', { bold: true }));
  ops.push({ k: 'rect', x: sx, y: sy, w: sw, h: sh, stroke: I.ink, width: 0.3, dash: [2, 1.2] });
  for (let mm = 0; mm <= RING_STRIP_MM; mm++) {
    const x = sx + 7 + mm, tall = mm % 10 === 0 ? 4 : mm % 5 === 0 ? 3 : 1.8;
    ops.push(line([x, sy], [x, sy + tall], mm % 5 === 0 ? 0.25 : 0.15));
    if (mm % 10 === 0) ops.push(text(x, sy + sh - 0.8, 2.4, String(mm), { anchor: 'middle' }));
  }
  ops.push(text(sx + 1, sy + sh - 0.8, 2.4, 'start', { color: I.rust }));
  ops.push(
    ...wrap('Cut it out along the dashed line. Wrap it round the base of the finger, snug but able to slide over the knuckle. The number where the start meets the strip is the inside measurement in mm: type it into the Ring Maker under "My jeweller measured it".', 100).map((l, i) =>
      text(2, sy + sh + 6 + i * 4.6, 3.3, l),
    ),
  );
  // 2 · the circles
  const cy0 = sy + sh + 32;
  ops.push(text(2, cy0, 4, '2 · Circles for a ring already worn', { bold: true }));
  ops.push(...wrap('Lay the ring on the circles. The one that just shows inside the ring’s inner edge is its inside measurement.', 100).map((l, i) => text(2, cy0 + 5 + i * 4.6, 3.3, l)));
  let x = 4, y = cy0 + 18;
  const rowH = 32;
  for (const mm of RING_SIZER_CIRCLES_MM) {
    const r = mm / (2 * Math.PI);
    if (x + 2 * r + 8 > aw) {
      x = 4;
      y += rowH;
    }
    ops.push({ k: 'path', pts: circle(x + 12, y + 12, r), closed: true, stroke: I.ink, width: 0.2 });
    ops.push(text(x + 12, y + 28, 2.8, `${mm} mm`, { anchor: 'middle' }));
    x += 27;
  }
  const ah = pp.h - 2 * GOWN_PAT_MARGIN;
  ops.push(...testSquare(aw - 54, ah - 54));
  ops.push(text(2, ah - 4, 2.8, 'Setnayan Ring Maker · the jeweller confirms the size before making', { color: I.grey }));
  return book(paper, [{ kind: 'map', label: 'Ring sizer', head: 'Page 1 of 1', ops, square: [aw - 54, ah - 54] }]);
}

/** One band's side view (the ring as you look through it) and top view, 1:1, from its own numbers. */
function bandViews(insideMm: number, thickMm: number, widthMm: number, ox: number, oy: number): { ops: GownDraw[]; w: number; h: number } {
  const ri = insideMm / (2 * Math.PI), ro = ri + thickMm, d = 2 * ro;
  const ops: GownDraw[] = [
    { k: 'path', pts: circle(ox + ro, oy + ro, ro), closed: true, stroke: I.ink, width: 0.3, fill: I.paper },
    { k: 'path', pts: circle(ox + ro, oy + ro, ri), closed: true, stroke: I.ink, width: 0.3, fill: I.white },
    text(ox + ro, oy + d + 4, 2.6, 'side', { anchor: 'middle', color: I.grey }),
    { k: 'rect', x: ox + d + 6, y: oy + ro - widthMm / 2, w: d, h: widthMm, stroke: I.ink, width: 0.3, fill: I.paper },
    text(ox + d + 6 + ro, oy + d + 4, 2.6, 'top', { anchor: 'middle', color: I.grey }),
  ];
  return { ops, w: 2 * d + 6, h: d + 5 };
}

export type RingSheetInput = {
  /** The design's title ("Ring + a band each side · 18k yellow gold"). */
  title: string;
  /** Who it is for, as the jeweller's own chat names them. */
  who: string;
  quote: Pick<RingQuote, 'pieces' | 'order' | 'engraving' | 'resize' | 'houseRules' | 'metalDates'>;
  /** The hand each piece is on, in quote.pieces order, for the stand-in size when a size is not given. */
  hands: RingHand[];
};

/** 🧾 The jeweller's build sheet (plan §7), one or more pages of the chosen paper. */
export function ringBuildSheetBook(input: RingSheetInput, paper: GownPaper): GownPatternBook {
  const pp = GOWN_PAPERS[paper], aw = pp.w - 2 * GOWN_PAT_MARGIN, ah = pp.h - 2 * GOWN_PAT_MARGIN, who = input.who.slice(0, 40) || 'Client';
  const pages: GownPatternBook['pages'] = [];
  let ops: GownDraw[] = [];
  let y = 0;
  const start = () => {
    ops = [text(2, 7, 4.6, `Build sheet · ${who}`, { bold: true }), ...wrap(input.title, 90).map((l, i) => text(2, 13 + i * 4.4, 3.4, l))];
    y = 13 + wrap(input.title, 90).length * 4.4 + 3;
  };
  const flush = () => pages.push({ kind: 'tile', label: `Build sheet ${pages.length + 1}`, head: '', ops, square: [aw - 54, ah - 54] });
  const room = (h: number) => {
    if (y + h > ah - 60) {
      flush();
      start();
    }
  };
  start();
  const anyToConfirm = input.quote.pieces.some((p) => p.insideMm == null);
  if (anyToConfirm) {
    ops.push(text(2, y + 4, 3.6, 'Size to confirm: a size is not set. Confirm it with the client before making.', { bold: true, color: I.rust }));
    y += 9;
  }
  input.quote.pieces.forEach((p, i) => {
    const inside = p.insideMm ?? RING_DRAWN_MM[input.hands[i] ?? 'a'];
    const v = bandViews(inside, p.thickMm, p.widthMm, aw - 2 - 2 * (2 * (inside / (2 * Math.PI) + p.thickMm)) - 6, 0);
    const facts = [
      `${p.hand} · ${p.words}`,
      `Profile ${p.profile} · ${f1(p.widthMm)} mm wide · ${f1(p.thickMm)} mm thick · ${p.finish} · ${p.metal}`,
      p.insideMm == null ? `Inside: size to confirm (drawn at ${f1(inside)} mm)` : `Inside: ${f1(p.insideMm)} mm round (${f1(p.insideMm / Math.PI)} mm across)${p.sizeLabel ? ` · ${p.sizeLabel}` : ''}`,
      ...(p.setting ? [`Setting: ${p.setting}`] : []),
      ...p.stones,
      `Band metal about ${p.gramsEst.toFixed(1)} g est. (from its own size and the metal; the head is not counted)`,
    ];
    const lines = facts.flatMap((t) => wrap(t, 64));
    const h = Math.max(v.h, 6 + lines.length * 4.2) + 6;
    room(h);
    ops.push(text(2, y + 5, 3.8, `${i + 1} · ${p.name}`, { bold: true }));
    lines.forEach((l, k) => ops.push(text(2, y + 10 + k * 4.2, 3, l)));
    ops.push(
      ...v.ops.map((o): GownDraw => {
        if (o.k === 'path') return { ...o, pts: o.pts.map(([px, py]) => [px, py + y + 2] as Pt) };
        if (o.k === 'text') return { ...o, y: o.y + y + 2 };
        return { ...o, y: o.y + y + 2 };
      }),
    );
    ops.push(line([0, y + h - 2], [aw, y + h - 2], 0.15, I.faint));
    y += h;
  });
  const tail = [
    ...input.quote.order.map((o) => `Order on the finger · ${o}`),
    input.quote.engraving ? `Engraving: ${input.quote.engraving}` : 'No engraving',
    ...(input.quote.resize ? [input.quote.resize] : []),
    ...(input.quote.metalDates.length ? [`Metal prices of ${input.quote.metalDates.join(', ')}`] : []),
    ...(input.quote.houseRules ? [`House rules: ${input.quote.houseRules}`] : []),
    'Views are 1:1. Weights are estimates.',
  ].flatMap((t) => wrap(t, 100));
  room(tail.length * 4.4 + 4);
  tail.forEach((l, k) => ops.push(text(2, y + 5 + k * 4.4, 3.1, l)));
  flush();
  const n = pages.length;
  return book(
    paper,
    pages.map((p, i) => ({ ...p, head: `Page ${formatCount(i + 1)} of ${formatCount(n)}`, ops: [...p.ops, text(aw - 2, 7, 3, `Page ${formatCount(i + 1)} of ${formatCount(n)}`, { anchor: 'end', color: I.grey }), ...testSquare(aw - 54, ah - 54)] })),
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 💎 The other pieces' build sheet (V2 — owner 22 Dec 2026, "keep building the next versions of the makers")
// ─────────────────────────────────────────────────────────────────────────────

export type JewelSheetInput = {
  /** The design's title ("Drop earrings · white gold, polished"). */
  title: string;
  /** Who it is for, as the jeweller's own chat names them. */
  who: string;
  sheet: JewelSheet;
  metalDates: string[];
  houseRules: string;
};

const SQUARE_SHAPES = new Set(['princess', 'emerald', 'radiant', 'cushion']);
/** A stone's outline seen from the front, 1:1: an oval, or a rounded oblong for the square cuts. */
function stoneOutline(shape: string, cx: number, cy: number, W: number, L: number): Pt[] {
  if (!SQUARE_SHAPES.has(shape)) return Array.from({ length: 72 }, (_, i) => [cx + (W / 2) * Math.cos((2 * Math.PI * i) / 72), cy + (L / 2) * Math.sin((2 * Math.PI * i) / 72)] as Pt);
  const k = shape === 'cushion' ? 3.6 : 14;
  return Array.from({ length: 96 }, (_, i) => {
    const a = (2 * Math.PI * i) / 96, c = Math.cos(a), s = Math.sin(a);
    return [cx + (W / 2) * Math.sign(c) * Math.abs(c) ** (2 / k), cy + (L / 2) * Math.sign(s) * Math.abs(s) ** (2 / k)] as Pt;
  });
}

/** One piece's front view at 1:1, from its own numbers. */
function jewelViews(d: JewelDrawing, ox: number, oy: number): { ops: GownDraw[]; h: number } {
  const ops: GownDraw[] = [];
  if (d.kind === 'headpiece') {
    // The front, as it is seen worn: the band's arc flattened to its width across, the frame's height above it.
    const xAt = (u: number) => ox + d.span / 2 + d.rx * Math.sin(u * d.phi);
    const yBase = oy + Math.max(...d.heights) + 4;
    const n = d.heights.length - 1;
    const top: Pt[] = d.heights.map((h, i) => [xAt(-1 + (2 * i) / n), yBase - h] as Pt);
    ops.push({ k: 'path', pts: [...top, [xAt(1), yBase], [xAt(-1), yBase]], closed: true, stroke: I.ink, width: 0.3, fill: I.paper });
    const hAt = (u: number) => d.heights[Math.round(((u + 1) / 2) * n)] ?? 0;
    for (const u of d.stones) ops.push({ k: 'path', pts: circle(xAt(u), yBase - hAt(u) + d.stone / 2 + 0.6, d.stone / 2), closed: true, stroke: I.ink, width: 0.2, fill: I.white });
    for (const u of d.pearls) ops.push({ k: 'path', pts: circle(xAt(u), yBase - hAt(u) - d.pearl / 2 + 0.4, d.pearl / 2), closed: true, stroke: I.ink, width: 0.25, fill: I.white });
    for (let i = 0; i < d.tines; i++) {
      const x = xAt(-0.92 + (1.84 * i) / Math.max(1, d.tines - 1));
      ops.push(line([x, yBase], [x, yBase + d.tineMm], 0.3));
    }
    const yb = yBase + (d.tines ? d.tineMm : 0) + 4;
    ops.push(line([xAt(-1), yb], [xAt(1), yb], 0.2, I.blue), text((xAt(-1) + xAt(1)) / 2, yb + 4, 2.8, `${f1(d.span)} mm across, 1:1`, { anchor: 'middle', color: I.blue }));
    return { ops, h: yb + 6 - oy };
  }
  if (d.kind === 'necklace') {
    // A 30 mm sample of the chain at 1:1 (its links drawn at their width), then the pendant hanging from its bail.
    const w = d.width, link = Math.max(w * 2.4, 2);
    if (d.chain === 'snake') ops.push({ k: 'path', pts: [[ox, oy + 2], [ox + 30, oy + 2], [ox + 30, oy + 2 + w], [ox, oy + 2 + w]], closed: true, stroke: I.ink, width: 0.25, fill: I.paper });
    else for (let x = 0; x + link <= 30; x += link * 0.82) ops.push({ k: 'path', pts: stoneOutline(d.chain === 'box' ? 'princess' : 'oval', ox + x + link / 2, oy + 2 + w / 2, link, w * 1.2), closed: true, stroke: I.ink, width: 0.25, fill: I.white });
    ops.push(text(ox, oy + 2 + w + 4, 2.6, `chain · ${f1(w)} mm, 1:1 · ${d.length} cm long`, { color: I.grey }));
    let h = w + 8;
    if (d.pendant) {
      const cx = ox + 15, top = oy + h + 2;
      ops.push({ k: 'path', pts: circle(cx, top + 2, 2), closed: true, stroke: I.ink, width: 0.25, fill: I.white });
      const st = top + 4.5;
      if (d.halo) ops.push({ k: 'path', pts: stoneOutline(d.shape, cx, st + d.L / 2 + 1.5, d.W + 3, d.L + 3), closed: true, stroke: I.ink, width: 0.25, fill: I.paper });
      ops.push({ k: 'path', pts: stoneOutline(d.shape, cx, st + d.L / 2 + 1.5, d.W, d.L), closed: true, stroke: I.ink, width: 0.3, fill: I.white });
      ops.push(text(cx, st + d.L + 8, 2.6, `pendant · ${f1(d.L)} × ${f1(d.W)} mm, 1:1`, { anchor: 'middle', color: I.grey }));
      h += d.L + 16;
    }
    return { ops, h };
  }
  if (d.style === 'hoop') {
    const r = d.hoop / 2;
    ops.push({ k: 'path', pts: circle(ox + r, oy + r, r), closed: true, stroke: I.ink, width: 0.3, fill: I.paper }, { k: 'path', pts: circle(ox + r, oy + r, r - d.wire), closed: true, stroke: I.ink, width: 0.3, fill: I.white });
    ops.push(text(ox + r, oy + d.hoop + 4, 2.6, `front · ${f1(d.hoop)} mm across`, { anchor: 'middle', color: I.grey }));
    return { ops, h: d.hoop + 6 };
  }
  const cx = ox + Math.max(d.W, 8) / 2 + 2;
  if (d.style === 'stud') {
    if (d.halo) ops.push({ k: 'path', pts: stoneOutline(d.shape, cx, oy + d.L / 2 + 2, d.W + 3, d.L + 3), closed: true, stroke: I.ink, width: 0.25, fill: I.paper });
    ops.push({ k: 'path', pts: stoneOutline(d.shape, cx, oy + d.L / 2 + 2, d.W, d.L), closed: true, stroke: I.ink, width: 0.3, fill: I.white });
    ops.push(text(cx, oy + d.L + 8, 2.6, `front · ${f1(d.L)} × ${f1(d.W)} mm`, { anchor: 'middle', color: I.grey }));
    return { ops, h: d.L + 10 };
  }
  // A drop: the ear at the top, the stone's bottom at the drop's length.
  const yEar = oy + 2;
  if (d.top) ops.push({ k: 'path', pts: circle(cx, yEar + 1.5, 1.5), closed: true, stroke: I.ink, width: 0.25, fill: I.white });
  const top = yEar + d.drop - d.L;
  ops.push(line([cx, yEar + (d.top ? 3 : 0)], [cx, top], 0.3));
  if (d.halo) ops.push({ k: 'path', pts: stoneOutline(d.shape, cx, top + d.L / 2, d.W + 3, d.L + 3), closed: true, stroke: I.ink, width: 0.25, fill: I.paper });
  ops.push({ k: 'path', pts: stoneOutline(d.shape, cx, top + d.L / 2, d.W, d.L), closed: true, stroke: I.ink, width: 0.3, fill: I.white });
  const dx = cx + Math.max(d.W, 8) / 2 + 4;
  ops.push(line([dx, yEar], [dx, yEar + d.drop], 0.2, I.blue), line([dx - 1.5, yEar], [dx + 1.5, yEar], 0.2, I.blue), line([dx - 1.5, yEar + d.drop], [dx + 1.5, yEar + d.drop], 0.2, I.blue));
  ops.push(text(dx + 2.5, yEar + d.drop / 2, 2.8, `${f1(d.drop)} mm`, { color: I.blue }));
  return { ops, h: d.drop + 6 };
}

/** 🧾 The jeweller's build sheet for a piece other than a ring: its facts and a 1:1 front view. */
export function jewelBuildSheetBook(input: JewelSheetInput, paper: GownPaper): GownPatternBook {
  const pp = GOWN_PAPERS[paper], aw = pp.w - 2 * GOWN_PAT_MARGIN, ah = pp.h - 2 * GOWN_PAT_MARGIN, who = input.who.slice(0, 40) || 'Client';
  const head = wrap(input.title, 90);
  const ops: GownDraw[] = [text(2, 7, 4.6, `Build sheet · ${who}`, { bold: true }), ...head.map((l, i) => text(2, 13 + i * 4.4, 3.4, l))];
  let y = 13 + head.length * 4.4 + 4;
  ops.push(text(2, y + 4, 3.8, input.sheet.name, { bold: true }));
  y += 8;
  const facts = input.sheet.facts.flatMap((t) => wrap(t, 64));
  facts.forEach((l, k) => ops.push(text(2, y + k * 4.2, 3, l)));
  // A headpiece is drawn under its facts, across the page (it is wider than the side column).
  const dr = input.sheet.drawing, wide = dr.kind === 'headpiece';
  const v = jewelViews(dr, dr.kind === 'headpiece' ? Math.max(2, (aw - dr.span) / 2) : aw - 60, wide ? y + facts.length * 4.2 + 2 : y - 4);
  ops.push(...v.ops);
  y += wide ? facts.length * 4.2 + 2 + v.h + 6 : Math.max(facts.length * 4.2, v.h) + 6;
  ops.push(line([0, y], [aw, y], 0.15, I.faint));
  const tail = [
    ...(input.metalDates.length ? [`Metal prices of ${input.metalDates.join(', ')}`] : []),
    ...(input.houseRules ? [`House rules: ${input.houseRules}`] : []),
    input.sheet.drawing.kind !== 'earrings' ? 'The views are 1:1. Weights are estimates.' : 'The view is 1:1, one of the pair. Weights are estimates.',
  ].flatMap((t) => wrap(t, 100));
  tail.forEach((l, k) => ops.push(text(2, y + 6 + k * 4.4, 3.1, l)));
  return book(paper, [{ kind: 'tile', label: 'Build sheet 1', head: `Page ${formatCount(1)} of ${formatCount(1)}`, ops: [...ops, text(aw - 2, 7, 3, `Page ${formatCount(1)} of ${formatCount(1)}`, { anchor: 'end', color: I.grey }), ...testSquare(aw - 54, ah - 54)], square: [aw - 54, ah - 54] }]);
}

// ─────────────────────────────────────────────────────────────────────────────
// 💎 A Jewellery set's build sheet (V2 — owner 22 Dec 2026, "keep building the next versions of the makers")
// ─────────────────────────────────────────────────────────────────────────────

/** One piece of a set, as its own sheet takes it. */
export type JewelSetSheetPart = ({ kind: 'sheet'; sheet: RingSheetInput } | { kind: 'jewel'; sheet: JewelSheetInput }) & { /** "Rings", "Earrings"… */ label: string };

const PAGE_WORDS = /^Page \d[\d,]* of \d[\d,]*$/;

/**
 * 🧾 The set's build sheet: every piece's own pages, one after another (each drawn exactly as its single sheet is),
 * numbered across the whole set, each page naming its piece ("Page 2 of 4 · Earrings").
 */
export function jewelSetBuildSheetBook(parts: readonly JewelSetSheetPart[], paper: GownPaper): GownPatternBook {
  const pages = parts.flatMap((p, at) => {
    const b = p.kind === 'sheet' ? ringBuildSheetBook(p.sheet, paper) : jewelBuildSheetBook(p.sheet, paper);
    return b.pages.map((page) => ({ page, at }));
  });
  const n = pages.length;
  return book(
    paper,
    pages.map(({ page, at }, i) => {
      const words = `Page ${formatCount(i + 1)} of ${formatCount(n)}`;
      const named = `${words} · ${parts[at]!.label.slice(0, 20)}`;
      const ops = page.ops.map((op) => (op.k === 'text' && PAGE_WORDS.test(op.text) ? { ...op, text: named } : op));
      return { ...page, label: `Build sheet ${i + 1}`, head: words, ops };
    }),
  );
}
