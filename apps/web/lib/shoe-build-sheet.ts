/**
 * 👟 THE SHOE BUILD SHEET — the shoemaker's printable pages for one sent pair (owner, 21 Dec 2026: *"make ring maker and
 * other makers live"*; specs SHOE_MAKER_PLAN_2026-12-12 S5: *"the build sheet and side drawing on the 1:1 pages"*). It
 * reuses the Gown Maker's page engine (`lib/gown-pattern/export.ts`: the same drawing model, the same true-size SVG and
 * PDF, a 5 cm test square on every page), so a printed shoe sheet behaves exactly like a printed gown pattern.
 *
 *   · Page 1, the sheet: the design in words, both feet side by side (each number marked with where it came from: the
 *     shoemaker's, the client's, or "est."), the foot conditions, the heel, the last, the warnings (the three that block
 *     an order first), the materials list and the shoemaker's notes.
 *   · (v2) The entourage pairs, when the design has them: one row per pair — its name, role, size, width and the
 *     estimated foot length and width from that size ("est."), with a tick box for the fitting.
 *   · Then one page per foot at TRUE SIZE: an outline from its length and width (a guide to start the last from — the
 *     shoemaker traces the real foot at the fitting).
 *   · Then the side drawing at TRUE SIZE: the sole line, the heel at its height and the toe spring.
 * A foot too long for the paper is drawn smaller and SAYS so; a page never pretends to be 1:1 when it is not.
 * No price on any page. Pure: no React, no database.
 */
import { GOWN_PAPERS, GOWN_PAT_INK as I, GOWN_PAT_MARGIN, GOWN_TEST_SQUARE_MM, type GownDraw, type GownPaper, type GownPatternBook, type GownPatternPage } from '@/lib/gown-pattern/export';
import type { ShoeConfig } from '@/lib/shoe-config';
import { pairRoleLabel, shoeDesignRows, shoeDesignTitle, shoePairCount, shoePairSizeWords, widthLabel } from '@/lib/shoe-maker';
import { SHOE_FOOT_CONDITIONS, SHOE_FOOT_MEASURES, SHOE_SIDES, shoeFeetForSheet, shoePairFeetEstimate, shoeHeelMm, shoeHeelWords, shoeSheetWords, type ShoeFeet, type ShoeFit, type ShoeSide, type ShoeWarning } from '@/lib/shoe-fit';

type Pt = [number, number];

/** Wraps words into lines of at most `max` characters (the sheet's text is plain, never a field). */
export function shoeWrap(text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      if (line && (line + ' ' + w).length > max) {
        out.push(line);
        line = w;
      } else line = line ? `${line} ${w}` : w;
    }
    out.push(line);
  }
  return out;
}

/**
 * One foot's outline, mm, the heel at the top (y = 0) and the toe at y = length: a guide shape from length and width
 * (the heel about 64% of the width, the widest point at the ball, about 72% of the length from the heel).
 */
export function shoeFootOutline(lengthMm: number, widthMm: number, side: ShoeSide): Pt[] {
  const half = (t: number): number => {
    // half-width along the foot, 0..1 → share of the full width
    if (t <= 0.72) return 0.32 + (0.5 - 0.32) * Math.sin((t / 0.72) * (Math.PI / 2));
    const u = (t - 0.72) / 0.28;
    return 0.5 * Math.sqrt(Math.max(0, 1 - u * u));
  };
  const n = 36;
  const inner: Pt[] = [];
  const outer: Pt[] = [];
  // the big-toe side runs a little longer and straighter than the little-toe side
  const sign = side === 'left' ? 1 : -1;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = t * lengthMm;
    const w = half(t) * widthMm;
    const lean = t > 0.6 ? (t - 0.6) * 0.18 * widthMm : 0;
    inner.push([widthMm / 2 + sign * (w + lean * 0.2), y]);
    outer.push([widthMm / 2 - sign * Math.max(0, w - lean), y]);
  }
  // a rounded heel: close the top with a small arc between the two sides
  const heel: Pt[] = [];
  for (let i = 1; i < 8; i++) {
    const a = Math.PI * (i / 8);
    heel.push([widthMm / 2 - sign * 0.32 * widthMm * Math.cos(a), -0.32 * widthMm * 0.35 * Math.sin(a)]);
  }
  return [...inner, ...outer.reverse(), ...heel];
}

/** The side drawing, mm, the heel at the top: x = height above the floor, y = along the foot. */
export function shoeSideProfile(lengthMm: number, heelMm: number): { sole: Pt[]; heel: Pt[]; upper: Pt[] } {
  const spring = Math.min(12, 4 + heelMm * 0.06);
  const seatEnd = lengthMm * 0.22;
  const ball = lengthMm * 0.72;
  const sole: Pt[] = [];
  for (let i = 0; i <= 30; i++) {
    const y = (i / 30) * lengthMm;
    let x: number;
    if (y <= seatEnd) x = heelMm;
    else if (y <= ball) {
      const u = (y - seatEnd) / (ball - seatEnd);
      x = heelMm * (1 - (3 * u * u - 2 * u * u * u));
    } else {
      const u = (y - ball) / (lengthMm - ball);
      x = spring * u * u;
    }
    sole.push([x, y]);
  }
  const heelW = Math.min(seatEnd, 28);
  const heel: Pt[] = [
    [0, 4],
    [heelMm, 0],
    [heelMm, heelW],
    [0, heelW * 0.55],
  ];
  const top = heelMm + 55;
  const upper: Pt[] = [
    [heelMm, 0],
    [top, 2],
    [top - 6, seatEnd],
    [heelMm * 0.4 + 45, ball - 10],
    [spring + 30, lengthMm * 0.9],
    [spring + 6, lengthMm],
  ];
  return { sole, heel, upper };
}

export type ShoeSheetInput = {
  /** Whose pair: the client's name as the shop sees it in the chat. */
  who: string;
  config: ShoeConfig;
  client: ShoeFeet | null;
  fit: ShoeFit | null;
  warnings: readonly ShoeWarning[];
  paper: GownPaper;
};

const MM = 10;

/** The build sheet as pages in the Gown Maker's drawing model: the screen previews them, the PDF prints them. */
export function shoeBuildSheetBook(input: ShoeSheetInput): GownPatternBook {
  const pp = GOWN_PAPERS[input.paper];
  const aw = pp.w - 2 * GOWN_PAT_MARGIN;
  const ah = pp.h - 2 * GOWN_PAT_MARGIN;
  const who = (input.who || 'Client').slice(0, 40);
  const feet = shoeFeetForSheet(input.client, input.fit);
  const pages: GownPatternPage[] = [];
  const sq = (x: number, y: number): GownDraw => ({ k: 'rect', x, y, w: GOWN_TEST_SQUARE_MM, h: GOWN_TEST_SQUARE_MM, stroke: I.ink, width: 0.3, testSquare: true });
  const sqWords = (x: number, y: number): GownDraw => ({ k: 'text', x: x + GOWN_TEST_SQUARE_MM / 2, y: y + GOWN_TEST_SQUARE_MM / 2 + 1.2, size: 3, anchor: 'middle', color: I.ink, text: '5 cm test square' });
  const head = (t: string): GownDraw[] => [{ k: 'text', x: 2, y: 6, size: 4, bold: true, color: I.ink, text: t }];

  // ── Page 1: the sheet ──
  {
    const ops: GownDraw[] = head(`Build sheet · ${who}`);
    let y = 14;
    const line = (text: string, o: { bold?: boolean; size?: number; color?: (typeof I)[keyof typeof I]; x?: number } = {}) => {
      const size = o.size ?? 3.2;
      for (const l of shoeWrap(text, Math.floor((aw - (o.x ?? 2)) / (size * 0.52)))) {
        ops.push({ k: 'text', x: o.x ?? 2, y, size, bold: o.bold, color: o.color ?? I.ink, text: l });
        y += size * 1.45;
      }
    };
    line(shoeDesignTitle(input.config), { bold: true, size: 3.8 });
    y += 1;
    for (const r of shoeDesignRows(input.config)) line(`${r.label}: ${r.words}`);
    y += 3;
    line('Feet', { bold: true, size: 3.6 });
    const colX = [2, 52, 112];
    ops.push({ k: 'text', x: colX[1]!, y, size: 3.2, bold: true, color: I.ink, text: 'Left' }, { k: 'text', x: colX[2]!, y, size: 3.2, bold: true, color: I.ink, text: 'Right' });
    y += 4.8;
    for (const m of SHOE_FOOT_MEASURES) {
      ops.push(
        { k: 'text', x: colX[0]!, y, size: 3.2, color: I.ink, text: m.label },
        { k: 'text', x: colX[1]!, y, size: 3.2, color: I.ink, text: shoeSheetWords(feet.left[m.key]) },
        { k: 'text', x: colX[2]!, y, size: 3.2, color: I.ink, text: shoeSheetWords(feet.right[m.key]) },
      );
      y += 4.8;
    }
    line('Measured by you outranks theirs; theirs outranks the size chart (est.).', { size: 2.8, color: I.grey });
    const conds = (input.client?.conditions ?? []).map((c) => SHOE_FOOT_CONDITIONS.find((x) => x.id === c)?.label ?? c);
    line(`Foot conditions: ${conds.length ? conds.join(', ') : 'none ticked'}`);
    line(`Heel: ${shoeHeelWords(input.config, input.fit)}`);
    line(`Last: ${input.fit?.last || 'not set yet'}`);
    y += 3;
    const blocks = input.warnings.filter((w) => w.blocks);
    const advice = input.warnings.filter((w) => !w.blocks);
    line(blocks.length ? 'Not ready to build' : 'Ready to build', { bold: true, size: 3.6, color: blocks.length ? I.rust : I.ink });
    for (const w of blocks) line(`STOP: ${w.words}`, { color: I.rust });
    for (const w of advice) line(`- ${w.words}`);
    if (!input.warnings.length) line('No warnings.');
    y += 3;
    line('Materials', { bold: true, size: 3.6 });
    for (const r of shoeDesignRows(input.config).filter((r) => ['Material', 'Embellishment', 'Lace', 'Matches', 'Strap', 'Sole'].includes(r.label))) line(`- ${r.label}: ${r.words}`);
    if (input.fit?.notes) {
      y += 3;
      line('Your notes', { bold: true, size: 3.6 });
      line(input.fit.notes);
    }
    const sy = Math.max(y + 4, ah - GOWN_TEST_SQUARE_MM - 4);
    ops.push(sq(aw - GOWN_TEST_SQUARE_MM - 2, Math.min(sy, ah - GOWN_TEST_SQUARE_MM - 2)), sqWords(aw - GOWN_TEST_SQUARE_MM - 2, Math.min(sy, ah - GOWN_TEST_SQUARE_MM - 2)));
    pages.push({ kind: 'diagram', label: 'Build sheet', head: `Build sheet · ${who}`, ops, square: [aw - GOWN_TEST_SQUARE_MM - 2, Math.min(sy, ah - GOWN_TEST_SQUARE_MM - 2)] });
  }

  // ── 👯 The entourage pairs: one row each ──
  if (input.config.pairs.length) {
    const c = input.config;
    const ops: GownDraw[] = head(`Entourage pairs · ${who}`);
    let y = 14;
    ops.push({ k: 'text', x: 2, y, size: 3.2, color: I.ink, text: `${shoePairCount(c)} pairs of this design: ${who}'s own and ${c.pairs.length} for the entourage.` });
    y += 5;
    ops.push({ k: 'text', x: 2, y, size: 2.8, color: I.grey, text: 'Sizes are from the guide chart (est.). Measure each person and tick them off at the fitting.' });
    y += 7;
    const col = [2, 9, 56, 90, 112, 134, 156];
    const headWords = ['#', 'Name', 'Role', 'Size', 'Width', 'Length', 'Width cm'];
    headWords.forEach((t, i) => ops.push({ k: 'text', x: col[i]!, y, size: 3, bold: true, color: I.ink, text: t }));
    y += 1.5;
    ops.push({ k: 'path', pts: [[2, y], [aw - 2, y]], closed: false, stroke: I.grey, width: 0.25 });
    y += 4.5;
    c.pairs.forEach((p, i) => {
      const est = shoePairFeetEstimate(c, p);
      const cells = [String(i + 2), p.name, pairRoleLabel(p.role), shoePairSizeWords(c, p), widthLabel(p.width), est ? `${est.lengthCm.toFixed(1)} est.` : '—', est ? `${est.widthCm.toFixed(1)} est.` : '—'];
      cells.forEach((t, k) => ops.push({ k: 'text', x: col[k]!, y, size: 3, color: I.ink, text: t.slice(0, k === 1 ? 26 : 18) }));
      ops.push({ k: 'rect', x: aw - 7, y: y - 3, w: 3.5, h: 3.5, stroke: I.ink, width: 0.25 });
      y += 5.2;
    });
    const qx = aw - GOWN_TEST_SQUARE_MM - 2;
    const qy = Math.max(y + 4, ah - GOWN_TEST_SQUARE_MM - 2);
    const sqY = Math.min(qy, ah - GOWN_TEST_SQUARE_MM - 2);
    ops.push(sq(qx, sqY), sqWords(qx, sqY));
    pages.push({ kind: 'diagram', label: 'Entourage pairs', head: `Entourage pairs · ${who}`, ops, square: [qx, sqY] });
  }

  // ── One page per foot, true size ──
  for (const s of SHOE_SIDES) {
    const len = feet[s.id].lengthCm.cm;
    if (len === null) continue;
    const wid = feet[s.id].widthCm.cm ?? Math.round(len * 0.38 * 10) / 10;
    const L = len * MM;
    const W = wid * MM;
    const room = ah - 20;
    const scale = L > room ? room / L : 1;
    const ox = 12;
    const oy = 14;
    const pts = shoeFootOutline(L, W, s.id).map(([x, y]) => [ox + x * scale, oy + y * scale] as Pt);
    const ops: GownDraw[] = [
      ...head(`${s.label} foot · ${scale === 1 ? 'true size (1:1)' : `shown at ${Math.round(scale * 100)}%, NOT true size`}`),
      { k: 'path', pts, closed: true, stroke: I.ink, width: 0.5, fill: I.paper },
      { k: 'path', pts: [[ox + (W / 2) * scale, oy], [ox + (W / 2) * scale, oy + L * scale]], closed: false, stroke: I.grey, width: 0.25, dash: [2, 1.5] },
      { k: 'text', x: ox + W * scale + 6, y: oy + 6, size: 3.2, color: I.ink, text: `Length ${shoeSheetWords(feet[s.id].lengthCm)}` },
      { k: 'text', x: ox + W * scale + 6, y: oy + 11, size: 3.2, color: I.ink, text: `Width ${feet[s.id].widthCm.cm === null ? `${wid.toFixed(1)} cm est.` : shoeSheetWords(feet[s.id].widthCm)}` },
      { k: 'text', x: ox + W * scale + 6, y: oy + 16, size: 2.8, color: I.grey, text: 'Heel at the top, toe at the bottom.' },
      { k: 'text', x: ox + W * scale + 6, y: oy + 20.5, size: 2.8, color: I.grey, text: 'An outline from length and width: a guide.' },
      { k: 'text', x: ox + W * scale + 6, y: oy + 25, size: 2.8, color: I.grey, text: 'Trace the real foot at the fitting.' },
    ];
    const qx = aw - GOWN_TEST_SQUARE_MM - 2;
    const qy = ah - GOWN_TEST_SQUARE_MM - 2;
    ops.push(sq(qx, qy), sqWords(qx, qy));
    pages.push({ kind: 'diagram', label: `${s.label} foot`, head: `${s.label} foot`, ops, square: [qx, qy] });
  }

  // ── The side drawing, true size, of the longer foot ──
  {
    const len = Math.max(feet.left.lengthCm.cm ?? 0, feet.right.lengthCm.cm ?? 0);
    if (len > 0) {
      const L = len * MM;
      const heel = shoeHeelMm(input.config, input.fit);
      const room = ah - 20;
      const scale = L > room ? room / L : 1;
      const ox = 14;
      const oy = 14;
      const at = (p: Pt): Pt => [ox + p[0] * scale, oy + p[1] * scale];
      const prof = shoeSideProfile(L, heel.mm);
      const ops: GownDraw[] = [
        ...head(`Side drawing · ${scale === 1 ? 'true size (1:1)' : `shown at ${Math.round(scale * 100)}%, NOT true size`}`),
        { k: 'path', pts: [at([0, 0]), at([0, L])], closed: false, stroke: I.grey, width: 0.3, dash: [2, 1.5] },
        { k: 'path', pts: prof.heel.map(at), closed: true, stroke: I.ink, width: 0.5, fill: I.paper },
        { k: 'path', pts: prof.sole.map(at), closed: false, stroke: I.ink, width: 0.6 },
        { k: 'path', pts: prof.upper.map(at), closed: false, stroke: I.blue, width: 0.4 },
        { k: 'text', x: ox + (heel.mm + 70) * scale, y: oy + 6, size: 3.2, color: I.ink, text: `Heel ${heel.guide ? `about ${heel.mm} mm (a guide)` : `${heel.mm} mm`}` },
        { k: 'text', x: ox + (heel.mm + 70) * scale, y: oy + 11, size: 2.8, color: I.grey, text: 'Floor on the left (dashed). Heel at the top.' },
        { k: 'text', x: ox + (heel.mm + 70) * scale, y: oy + 15.5, size: 2.8, color: I.grey, text: 'Blue: the upper, a guide. The last is yours.' },
      ];
      const qx = aw - GOWN_TEST_SQUARE_MM - 2;
      const qy = ah - GOWN_TEST_SQUARE_MM - 2;
      ops.push(sq(qx, qy), sqWords(qx, qy));
      pages.push({ kind: 'diagram', label: 'Side drawing', head: 'Side drawing', ops, square: [qx, qy] });
    }
  }

  return { paper: input.paper, aw, ah, pages, total: pages.length, tiles: 0, diagrams: [], perPiece: [], plot: { w: aw, h: ah, ops: [] } };
}
