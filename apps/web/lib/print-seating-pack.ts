/**
 * lib/print-seating-pack.ts — the SEATING PACK as a PDF: table directory, one
 * table sign per table (with its QR), place cards (each guest's own QR).
 *
 * The pack has shipped since June as printable HTML (`seating/print/route.ts`)
 * that asks the browser's print dialog to "Save as PDF". On a phone that is
 * several taps through a dialog, and inside the App Store app it is nothing at
 * all — a web view has no print dialog to open. Owner 2026-09-25 ("PRINTS &
 * TICKETS HOLDS EVERY PRINT") wants every free print to SAVE a file. So the
 * same three parts are laid out here in the print op vocabulary and drawn by
 * `renderPrintPdf(…, { mode: 'plain' })` — the HTML stays for anyone who
 * prefers the dialog.
 *
 * Same content, same order, same grouping as the HTML: linked tables print as
 * ONE unit under their shared label with the lead table's QR (owner-locked
 * 2026-06-10). The look is the plain Classic one — ink, cream and the house
 * gold — so it is free for every event (`kind: 'free'`).
 *
 * 🏕 TABLE PRINTS THAT STAND (owner 5 Dec 2026, DECISION_LOG "TABLE PRINTS STAND (TENT FOLD) · VIP TABLES PRINT PREMIUM";
 * drawing corpus `prototypes/table_prints_tent_vip_2026-12-05/index.html`, "Approve, build as drawn"):
 *   · FOLD ▾ Flat · Tent (`SeatingFold`). Flat is the pack as it shipped. Tent: one table tent per A4 (fold once across the
 *     middle, 21 × 14.8 cm a side, the back printed upside down so both sides read upright) and place tents six to an A4
 *     (landscape, 9 × 10 cm flat → 9 × 5 cm standing; cut on the dashed lines, fold on the dotted one).
 *   · PREMIUM vs REGULAR by the table's own Kind (`lib/seat-table-kinds.ts` — no new switch): a VIP table prints premium (a
 *     fine gold double border and the couple's monogram; in a theme also the theme's picture and its deep colour); Regular ·
 *     Elders · Spare print regular (clean: the name, the table, the code; in a theme, no picture). A place card follows its
 *     table, and VIP place cards are sorted onto their OWN sheets, so heavier card can be loaded for them.
 *   · THE LOOK (`SeatingPackTheme`): Plain is drawn here in the house ink and gold; a theme is the event's own print look
 *     (`loadPrintSet`), its faces and inks — the wide tent face drawn from the shipped themed sign (`layoutTableSign`).
 *   · THE MARK (`brand`): the route decides it from the event's plan (`seatingPackTier`); every page carries it once, or
 *     none with Ultra.
 * Every code is the SAME image ref on both sides of a tent — the route draws `?t=<table public_id>` / `?g=<qr_token>`,
 * unchanged, so Papic tagging is unchanged.
 *
 * PURE. The route renders the QR PNGs and hands them in by ref.
 */
import {
  PRINT_MIN_BODY_PT,
  SAFE_PT,
  brandSheet,
  brandUtilityPage,
  drawMonogram,
  drawText,
  layoutTableSign,
  measure,
  scalePath,
  type LayoutInput,
  type PrintDoc,
  type PrintOp,
  type PrintSetData,
} from '@/lib/print-layout';
import { fitName } from '@/lib/print-name-fit';
import { coupleNames, printableText, type PrintBrand, type PrintFontKey, type PrintLook } from '@/lib/print-pieces';
import type { SeatingFold } from '@/lib/print-seating-pack-words';
import { layoutReport, reportPage, REPORT_INK, REPORT_MUTED } from '@/lib/print-report';
import { PT_PER_MM } from '@/lib/print-pieces';
import { formatCount } from '@/lib/format-number';
import { CARDS_WITHOUT_CODES, GUEST_NAMES_NOT_GIVEN, NAMES_NOT_SHOWN_CELL } from '@/lib/guest-names-not-given';

/**
 * The sign's line from the event's words (`EventWords`, app/[slug]/_lib/event-words):
 * a solemn event says "this <occasion>", every other one "our <event word>".
 * One home — the HTML pack and the PDF pack both print this.
 */
export function seatingSignLine(words: { solemn: boolean; occasion: string; eventWord: string } | null): string {
  return words?.solemn ? `Scan to visit this ${words.occasion}` : `Scan to visit our ${words?.eventWord ?? 'event'}`;
}

const GOLD = '#a8843f';
/** The gold that reads on a theme's deep colour (the premium face's ground). */
const GOLD_ON_DEEP = '#c9a75f';
const PAPER = '#ffffff';
const MARGIN = 14 * PT_PER_MM;

/* ── Fold ▾ ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */

export { DEFAULT_SEATING_FOLD, SEATING_FOLDS, SEATING_FOLD_WORDS, parseSeatingFold, type SeatingFold } from '@/lib/print-seating-pack-words';

/* ── The sizes (drawing "How the tent prints and folds"; proposals, said so there) ──────────────────────────────────── */

const mm = (v: number) => v * PT_PER_MM;
const A4 = { w: mm(210), h: mm(297) };
/** One table tent side: A5 on its side — the A4 folded once across the middle. */
export const TABLE_TENT_FACE_MM = { w: 210, h: 148.5 } as const;
/** One place tent, standing — and flat, before the fold, twice as tall. */
export const PLACE_TENT_FACE_MM = { w: 90, h: 50 } as const;
/** Place tents to an A4 (landscape): three across, two down. */
export const PLACE_TENTS_PER_PAGE = 6;
/** Flat place cards to an A4: two across, four down (as shipped). */
export const FLAT_CARDS_PER_PAGE = 8;

/* ── What the pack is handed ────────────────────────────────────────────────────────────────────────────────────────── */

export type SeatingPackUnit = {
  label: string;
  /** How many tables are joined into this unit (1 = a single table). */
  joined: number;
  /** Image ref of the unit's QR (the lead table's). */
  qrRef: string;
  /** 👑 The table's Kind is VIP (`isVipTable`, lib/seating.ts) — it and its guests' place cards print premium. */
  premium?: boolean;
  /** `qrRef` null: the card prints without the guest's code, and its page says so. */
  guests: Array<{ name: string; qrRef: string | null }>;
};

/**
 * 🎨 THE PACK IN THE EVENT'S THEME — the event's own print look and facts (`loadPrintSet`), handed in by the route only when
 * the event holds the theme (`seatingPackTier`). `images.still` is the theme's picture; `images.mark` the couple's logo.
 */
export type SeatingPackTheme = { look: PrintLook; data: PrintSetData; mode: LayoutInput['mode']; foil: boolean };

export type SeatingPackInput = {
  coupleName: string;
  dateLabel: string | null;
  units: SeatingPackUnit[];
  /**
   * The line under each table sign's QR, in the event's OWN words — "Scan to
   * visit our wedding", "…our birthday", "…this gathering" for a wake. Built by
   * the route from EventWords (`seatingSignLine`), the same words its HTML pack
   * prints; never a wedding's line on a birthday.
   */
  signLine: string;
  /**
   * 👤 ONE GUEST'S PLACE CARD (owner 2026-10-17, "View as ▾ … one guest's file is free"): only the card page — no directory, no
   * signs. The route hands in the one guest (`/seating/print?guest=<id>`); the card is drawn exactly as the pack draws it.
   */
  cardsOnly?: boolean;
  /** The first part of a long pack: the directory and the signs. The place cards are in the parts after it. */
  signsOnly?: boolean;
  /** Fold ▾ — absent: Flat. */
  fold?: SeatingFold;
  /** The event's theme, when it holds it — absent: Plain. */
  theme?: SeatingPackTheme | null;
  /** How the pages carry Setnayan (`seatingPackTier`) — absent: the free line, on every page. */
  brand?: PrintBrand;
  /**
   * 🙈 The person printing was NOT given the guest list (`guestNamesWithheld`, lib/guest-names-not-given.ts): the route hands
   * in no names, and the pack says why — the directory's line and each table's cell say the names are not shown, and no
   * sign prints a count of nobody ("0 seated"). The signs and their QR codes still print: the seat plan WAS given.
   */
  namesWithheld?: boolean;
};

/** The line under a sign: "8 seated · 12 December 2026" — the date alone when the names were not given (never "0 seated"). */
function signFootLine(input: SeatingPackInput, u: SeatingPackUnit): string {
  return [input.namesWithheld ? null : `${formatCount(u.guests.length)} seated`, input.dateLabel].filter(Boolean).join(' · ');
}

/** A guest's card, with the table it follows. */
type Card = { name: string; qrRef: string | null; table: string; premium: boolean };

/** Place cards in print order: VIP (premium) first, then regular — each group in table order. */
export function seatingPackCards(units: readonly SeatingPackUnit[]): Card[] {
  const all = units.flatMap((u) => u.guests.map((g) => ({ ...g, table: u.label, premium: Boolean(u.premium) })));
  return [...all.filter((c) => c.premium), ...all.filter((c) => !c.premium)];
}

/** "1 directory · 7 table tents, one a page · 4 pages of place tents, six a page" — what the pack holds (drawing "How many"). */
export function seatingPackPageCount(input: Pick<SeatingPackInput, 'units' | 'fold' | 'cardsOnly'>): number {
  const per = input.fold === 'tent' ? PLACE_TENTS_PER_PAGE : FLAT_CARDS_PER_PAGE;
  const cards = seatingPackCards(input.units);
  const vip = cards.filter((c) => c.premium).length;
  const cardPages = Math.ceil(vip / per) + Math.ceil((cards.length - vip) / per);
  return input.cardsOnly ? cardPages : 1 + input.units.length + cardPages;
}

/* ── The faces' inks ────────────────────────────────────────────────────────────────────────────────────────────────── */

/** What one face is drawn in: its ground and inks, its faces, whether it is premium and whether it carries the picture. */
type Face = {
  paper: string;
  ink: string;
  muted: string;
  heading: string;
  /** The small caps and the rule. */
  accent: string;
  /** The double border (premium only). */
  gold: string;
  headFont: PrintFontKey;
  scriptFont: PrintFontKey | null;
  bodyFont: PrintFontKey;
  labelFont: PrintFontKey;
  capsNames: boolean;
  premium: boolean;
  /** Draw the theme's picture (a themed premium face whose event has one). */
  picture: boolean;
  /** The couple's logo or initials, for the monogram. */
  monogram: Pick<PrintSetData, 'monogram' | 'initials'>;
  themed: boolean;
};

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.5;
  const v = parseInt(m[1]!, 16);
  const ch = (c: number) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch((v >> 16) & 255) + 0.7152 * ch((v >> 8) & 255) + 0.0722 * ch(v & 255);
}

/** "C & I" — the couple's initials, from the name the pack prints (Plain has no print set to read them from). */
export function seatingInitials(coupleName: string): string {
  const { first, second } = coupleNames(coupleName);
  const a = first.trim().charAt(0).toUpperCase();
  const b = (second ?? '').trim().charAt(0).toUpperCase();
  return [a, b].filter(Boolean).join(' & ') || 'S';
}

function faceFor(input: SeatingPackInput, premium: boolean): Face {
  const t = input.theme;
  if (!t) {
    return {
      paper: PAPER,
      ink: REPORT_INK,
      muted: REPORT_MUTED,
      heading: REPORT_INK,
      accent: GOLD,
      gold: GOLD,
      headFont: 'cardo',
      scriptFont: null,
      bodyFont: 'poppins',
      labelFont: 'poppinsMedium',
      capsNames: false,
      premium,
      picture: false,
      monogram: { monogram: null, initials: seatingInitials(input.coupleName) },
      themed: false,
    };
  }
  const { look, data } = t;
  const fonts = { headFont: look.headFont, scriptFont: look.scriptFont, bodyFont: look.bodyFont, labelFont: look.labelFont ?? look.bodyFont, capsNames: look.capsNames };
  if (!premium) {
    // Regular in a theme: the theme's paper, faces and inks — no picture.
    return { paper: look.paper, ink: look.ink, muted: look.muted, heading: look.heading, accent: look.accent, gold: look.accent, ...fonts, premium, picture: false, monogram: data, themed: true };
  }
  // Premium in a theme: the theme's DEEP colour (the darkest of its paper, heading and ink) as the ground, the words in its
  // lightest, the gold border — and the theme's picture when it has one.
  const deep = [look.paper, look.heading, look.ink].sort((a, b) => luminance(a) - luminance(b))[0]!;
  const light = [look.paper, PAPER].sort((a, b) => luminance(b) - luminance(a)).find((c) => luminance(c) > 0.6) ?? PAPER;
  return {
    paper: deep,
    ink: light,
    muted: light,
    heading: light,
    accent: GOLD_ON_DEEP,
    gold: GOLD_ON_DEEP,
    ...fonts,
    premium,
    picture: data.hasStill,
    monogram: data,
    themed: true,
  };
}

/* ── Placing a face on the sheet ────────────────────────────────────────────────────────────────────────────────────── */

/**
 * A face's ops, drawn at (0,0) in its own w × h, moved to (dx, dy) on the sheet — or, for a tent's back, turned half a turn
 * inside its own box first (x → w − x, y → h − y), so it reads upright once the card is folded. Glyph outlines are absolute
 * coordinate pairs (`pathData`), so the turn is `scalePath` by −1.
 */
function place(ops: readonly PrintOp[], dx: number, dy: number, w: number, h: number, flip: boolean): PrintOp[] {
  return ops.map((o): PrintOp => {
    if (o.t === 'rect') return { ...o, x: flip ? dx + w - o.x - o.w : dx + o.x, y: flip ? dy + h - o.y - o.h : dy + o.y };
    if (o.t === 'image') return { ...o, x: flip ? dx + w - o.x - o.w : dx + o.x, y: flip ? dy + h - o.y - o.h : dy + o.y, ...(flip ? { flip: true as const } : {}) };
    if (o.t === 'circle') return { ...o, cx: flip ? dx + w - o.cx : dx + o.cx, cy: flip ? dy + h - o.cy : dy + o.cy };
    const d = flip ? scalePath(o.d, -1, dx + w, dy + h) : scalePath(o.d, 1, dx, dy);
    const box = o.text?.box;
    const moved = box ? { ...o.text!, box: { ...box, x: flip ? dx + w - box.x - box.w : dx + box.x, y: flip ? dy + h - box.y - box.h : dy + box.y } } : o.text;
    return { ...o, d, ...(moved ? { text: moved } : {}) };
  });
}

/** A face as a doc of its own (so the brand can be measured on it), its ground first. */
function faceDoc(w: number, h: number, ground: string): PrintDoc {
  return { piece: 'seating-pack', w, h, bleed: 0, die: 'rect', diePath: `M0 0H${w}V${h}H0Z`, ops: [{ t: 'rect', x: 0, y: 0, w, h, fill: ground }] };
}

/** The fine gold double border (premium). */
function doubleBorder(ops: PrintOp[], f: Face, w: number, h: number, inset: number) {
  ops.push({ t: 'rect', x: inset, y: inset, w: w - 2 * inset, h: h - 2 * inset, stroke: f.gold, sw: 0.9 });
  ops.push({ t: 'rect', x: inset + 3.2, y: inset + 3.2, w: w - 2 * inset - 6.4, h: h - 2 * inset - 6.4, stroke: f.gold, sw: 0.4 });
}

/** The theme's picture across `x0..x1` of the face, faded into the deep ground (premium in a theme). */
function pictureFade(ops: PrintOp[], f: Face, w: number, h: number, side: 'left' | 'top') {
  if (!f.picture) return;
  const steps = 24;
  if (side === 'left') {
    const pw = w * 0.5;
    ops.push({ t: 'image', ref: 'still', x: 0, y: 0, w: pw, h });
    const from = pw * 0.45;
    for (let i = 0; i < steps; i += 1) {
      const x0 = from + ((pw - from) * i) / steps;
      ops.push({ t: 'rect', x: x0, y: 0, w: (pw - from) / steps + 0.5, h, fill: f.paper, opacity: Math.min(1, (i + 1) / steps) });
    }
  } else {
    const ph = h * 0.46;
    ops.push({ t: 'image', ref: 'still', x: 0, y: 0, w, h: ph });
    const from = ph * 0.35;
    for (let i = 0; i < steps; i += 1) {
      const y0 = from + ((ph - from) * i) / steps;
      ops.push({ t: 'rect', x: 0, y: y0, w, h: (ph - from) / steps + 0.5, fill: f.paper, opacity: Math.min(1, (i + 1) / steps) });
    }
  }
}

/** A QR on its white plate (a theme's paper or a deep ground is never under a code). */
function qr(ops: PrintOp[], ref: string, x: number, y: number, q: number, f: Face) {
  if (f.themed) ops.push({ t: 'rect', x: x - 4, y: y - 4, w: q + 8, h: q + 8, fill: PAPER });
  ops.push({ t: 'image', ref, x, y, w: q, h: q });
}

function smallRule(ops: PrintOp[], cx: number, y: number, half: number, color: string) {
  ops.push({ t: 'rect', x: cx - half, y, w: half - 5, h: 0.5, fill: color, opacity: 0.8 });
  ops.push({ t: 'rect', x: cx + 5, y, w: half - 5, h: 0.5, fill: color, opacity: 0.8 });
  ops.push({ t: 'circle', cx, cy: y + 0.25, r: 1.6, fill: color });
}

/* ── The table's face (a tent side, 21 × 14.8 cm) ───────────────────────────────────────────────────────────────────── */

function tableFace(input: SeatingPackInput, u: SeatingPackUnit, f: Face): PrintDoc {
  const w = mm(TABLE_TENT_FACE_MM.w);
  const h = mm(TABLE_TENT_FACE_MM.h);
  const doc = faceDoc(w, h, f.paper);
  const ops = doc.ops;
  const seatedLine = signFootLine(input, u);
  if (f.premium) doubleBorder(ops, f, w, h, mm(7));
  if (f.themed && f.premium) {
    // The theme's picture on the left, faded into its deep colour; the words in the right-hand panel (drawing "VIP 1 · premium").
    pictureFade(ops, f, w, h, 'left');
    const cx = f.picture ? w * 0.72 : w / 2;
    const room = f.picture ? w * 0.48 : w - mm(40);
    let y = h * 0.17;
    drawMonogram(ops, { paper: f.paper, accent: f.gold, headFont: f.headFont }, f.monogram, cx, y, 15, false);
    y += 66;
    drawText(ops, u.label, cx, y, { font: f.headFont, size: 46, color: f.heading, align: 'center', caps: f.capsNames, maxWidth: room });
    y += 18;
    smallRule(ops, cx, y, 26, f.gold);
    y += 22;
    drawText(ops, input.coupleName, cx, y, { font: f.scriptFont ?? f.headFont, size: f.scriptFont ? 17 : 12, color: f.ink, align: 'center', maxWidth: room });
    y += 12;
    const q = 92;
    qr(ops, u.qrRef, cx - q / 2, y, q, f);
    y += q + 18;
    drawText(ops, input.signLine, cx, y, { font: f.bodyFont, size: 7.5, color: f.muted, align: 'center', maxWidth: room });
    return doc;
  }
  if (f.themed) {
    // Regular in a theme: the shipped themed sign, wide — "TABLE", its number large, the rule, the couple's names, the code.
    const cx = w / 2;
    const numbered = /^table\s+(.+)$/i.exec(u.label.trim());
    let y = h * 0.16;
    if (numbered) {
      drawText(ops, 'Table', cx, y, { font: f.labelFont, size: 8, color: f.accent, align: 'center', caps: true, tracking: 0.22 });
      y += 72;
      drawText(ops, numbered[1]!, cx, y, { font: f.headFont, size: 76, color: f.heading, align: 'center', caps: f.capsNames, maxWidth: w - mm(40) });
    } else {
      y += 52;
      drawText(ops, u.label, cx, y, { font: f.headFont, size: 44, color: f.heading, align: 'center', caps: f.capsNames, maxWidth: w - mm(40) });
    }
    y += 18;
    smallRule(ops, cx, y, 26, f.accent);
    y += 20;
    drawText(ops, input.coupleName, cx, y, { font: f.scriptFont ?? f.headFont, size: f.scriptFont ? 16 : 12, color: f.ink, align: 'center', maxWidth: w - mm(40) });
    y += 12;
    const q = 84;
    qr(ops, u.qrRef, cx - q / 2, y, q, f);
    y += q + 16;
    drawText(ops, input.signLine, cx, y, { font: f.bodyFont, size: 7.5, color: f.muted, align: 'center', maxWidth: w - mm(40) });
    return doc;
  }
  // Plain: the shipped sign's words, on the wide face — premium adds the border and the monogram over the names.
  const cx = w / 2;
  let y = h * (f.premium ? 0.13 : 0.15);
  if (f.premium) {
    drawMonogram(ops, { paper: f.paper, accent: f.gold, headFont: f.headFont }, f.monogram, cx, y, 13, false);
    y += 28;
  }
  drawText(ops, input.coupleName, cx, y, { font: f.labelFont, size: 8, color: f.accent, align: 'center', caps: true, tracking: 0.3, maxWidth: w - mm(40) });
  y += 52;
  drawText(ops, u.label, cx, y, { font: f.headFont, size: 50, color: f.heading, align: 'center', maxWidth: w - mm(40) });
  y += 14;
  const q = f.premium ? 104 : 120;
  qr(ops, u.qrRef, cx - q / 2, y, q, f);
  y += q + 16;
  drawText(ops, input.signLine, cx, y, { font: f.bodyFont, size: 9, color: f.muted, align: 'center' });
  y += 12;
  drawText(ops, seatedLine, cx, y, { font: f.bodyFont, size: 7.5, color: f.muted, align: 'center' });
  return doc;
}

/* ── A guest's face (a place tent side, 9 × 5 cm) ───────────────────────────────────────────────────────────────────── */

function cardFace(c: Card, f: Face): PrintDoc {
  const w = mm(PLACE_TENT_FACE_MM.w);
  const h = mm(PLACE_TENT_FACE_MM.h);
  const doc = faceDoc(w, h, f.paper);
  const ops = doc.ops;
  if (f.premium) doubleBorder(ops, f, w, h, 6);
  const q = 62;
  const nameFont = f.themed ? (f.scriptFont ?? f.headFont) : f.headFont;
  if (f.themed && f.premium) {
    // Premium in a theme (drawing "Place card · premium"): the picture across the top, the monogram, the name low left, the code right.
    pictureFade(ops, f, w, h, 'top');
    drawMonogram(ops, { paper: f.paper, accent: f.gold, headFont: f.headFont }, f.monogram, 26, 30, 9, false);
    const qx = w - 18 - q;
    const qy = h - 16 - q;
    if (c.qrRef) qr(ops, c.qrRef, qx, qy, q, f);
    nameBlock(ops, c, f, nameFont, 18, h - 24, c.qrRef ? qx - 26 : w - 36, 'bottom');
    return doc;
  }
  // Regular (and Plain premium): the code left, the name and the table to its right (drawing "Place card").
  const qx = 20;
  const qy = (h - q) / 2;
  if (c.qrRef) qr(ops, c.qrRef, qx, qy, q, f);
  if (f.premium) drawMonogram(ops, { paper: f.paper, accent: f.gold, headFont: f.headFont }, f.monogram, w - 22, 22, 8, false);
  const nx = c.qrRef ? qx + q + 14 : qx;
  nameBlock(ops, c, f, nameFont, nx, h / 2, w - nx - (f.premium ? 30 : 14), 'middle');
  return doc;
}

/** ✂🚫 The name is never cut (owner 2026-10-29): it wraps, then steps down toward the print floor; the table goes under it. */
function nameBlock(ops: PrintOp[], c: Card, f: Face, font: PrintFontKey, x: number, anchor: number, maxWidth: number, at: 'middle' | 'bottom') {
  const fit = fitName(c.name, { size: 14, floor: PRINT_MIN_BODY_PT, maxWidth, wrapBelow: 10, width: (t, z) => measure(printableText(t), font, z) });
  const lead = fit.size * 1.12;
  const block = (fit.lines.length - 1) * lead + 12;
  let base = at === 'middle' ? anchor - block / 2 + fit.size * 0.3 : anchor - block;
  for (const line of fit.lines) {
    drawText(ops, line, x, base, { font, size: fit.size, color: f.heading, align: 'left', caps: f.capsNames });
    base += lead;
  }
  drawText(ops, c.table, x, base - lead + 12, { font: f.labelFont, size: 6.5, color: f.accent, align: 'left', caps: true, tracking: 0.16, maxWidth });
}

/* ── The pages ──────────────────────────────────────────────────────────────────────────────────────────────────────── */

/** A blank A4 the pack's own (portrait, or landscape for the place tents). */
function blankA4(landscape = false): PrintDoc {
  const w = landscape ? A4.h : A4.w;
  const h = landscape ? A4.w : A4.h;
  return { piece: 'seating-pack', w, h, bleed: 0, die: 'rect', diePath: `M0 0H${w}V${h}H0Z`, ops: [{ t: 'rect', x: 0, y: 0, w, h, fill: PAPER }] };
}

/** The page's mark: the line (free), the quiet mark (a theme without Ultra) or none (Ultra). */
function brandPage(doc: PrintDoc, input: SeatingPackInput): PrintDoc {
  const kind = input.brand ?? 'line';
  if (kind === 'line') return brandUtilityPage(doc);
  return brandSheet(doc, { theme: input.theme?.look.theme ?? 'house', ink: REPORT_INK }, kind);
}

/**
 * The free line where a page has no free edge (the place tents fill the landscape A4 but for its left margin): stamped on a
 * strip the size of that margin, then stood up along it — the drawing's "SETNAYAN" up the side. Glyph outlines are absolute
 * coordinate pairs, so the quarter turn is exact: (x, y) on the strip → (y, H − x) on the page.
 */
function brandUpTheSide(doc: PrintDoc, margin: number, input: SeatingPackInput): PrintDoc {
  const kind = input.brand ?? 'line';
  if (kind === 'none') return doc;
  const strip: PrintDoc = { piece: 'seating-pack', w: doc.h, h: margin, bleed: 0, die: 'rect', diePath: `M0 0H${doc.h}V${margin}H0Z`, ops: [{ t: 'rect', x: 0, y: 0, w: doc.h, h: margin, fill: PAPER }] };
  const stamped = kind === 'line' ? brandUtilityPage(strip) : brandSheet(strip, { theme: input.theme?.look.theme ?? 'house', ink: REPORT_INK }, kind);
  const turn = (d: string) => {
    const nums = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
    const out: string[] = [];
    let pair: number[] = [];
    for (const t of nums) {
      if (/^[A-Za-z]$/.test(t)) {
        out.push(t);
        continue;
      }
      pair.push(Number(t));
      if (pair.length === 2) {
        out.push(`${Math.round(pair[1]! * 100) / 100} ${Math.round((doc.h - pair[0]!) * 100) / 100}`);
        pair = [];
      }
    }
    return out.join(' ');
  };
  const added = stamped.ops.slice(strip.ops.length).map((o): PrintOp => {
    if (o.t !== 'path') return o;
    const box = o.text?.box;
    return { ...o, d: turn(o.d), ...(o.text && box ? { text: { ...o.text, box: { x: box.y, y: doc.h - box.x - box.w, w: box.h, h: box.w } } } : {}) };
  });
  return { ...doc, ops: [...doc.ops, ...added] };
}

/** Cut (dashed) and fold (dotted) — never ink on the faces. */
function cutRect(ops: PrintOp[], x: number, y: number, w: number, h: number) {
  ops.push({ t: 'rect', x, y, w, h, stroke: REPORT_INK, sw: 0.5, opacity: 0.45, dash: true });
}
function foldLine(ops: PrintOp[], x: number, y: number, w: number) {
  const n = Math.max(2, Math.floor(w / 4));
  for (let i = 0; i < n; i += 2) ops.push({ t: 'rect', x: x + (w * i) / n, y: y - 0.3, w: w / n, h: 0.6, fill: REPORT_MUTED, opacity: 0.6, dash: true });
}

/** A table tent: one A4, the back (upside down) on the top half, the front on the bottom, the dotted fold between. */
function tableTentPage(input: SeatingPackInput, u: SeatingPackUnit): PrintDoc {
  const f = faceFor(input, Boolean(u.premium));
  const face = tableFace(input, u, f);
  const kind = input.brand ?? 'line';
  // The mark is measured on the FRONT face, once per page (its own ground under it).
  const front = kind === 'none' ? face : kind === 'line' ? brandUtilityPage(face) : brandSheet(face, { theme: input.theme?.look.theme ?? 'house', ink: f.ink }, kind);
  const page = blankA4();
  page.ops.push(...place(face.ops, 0, 0, face.w, face.h, true));
  page.ops.push(...place(front.ops, 0, face.h, face.w, face.h, false));
  foldLine(page.ops, 0, face.h, page.w);
  return page;
}

/** 🔗 Cards printed for somebody who is not handed the codes say so on every sheet, above the cut lines. */
function sayWithoutCodes(page: PrintDoc, cards: readonly Card[], top: number) {
  if (cards.some((c) => !c.qrRef)) drawText(page.ops, CARDS_WITHOUT_CODES, page.w / 2, top - 4, { font: 'poppins', size: 8, color: REPORT_INK, align: 'center' });
}

/** Place tents, six to a landscape A4: each card's back (upside down) above its front, cut round, folded across. */
function placeTentPages(input: SeatingPackInput, cards: Card[]): PrintDoc[] {
  const pages: PrintDoc[] = [];
  const fw = mm(PLACE_TENT_FACE_MM.w);
  const fh = mm(PLACE_TENT_FACE_MM.h);
  const cols = 3;
  for (const group of [cards.filter((c) => c.premium), cards.filter((c) => !c.premium)]) {
    for (let start = 0; start < group.length; start += PLACE_TENTS_PER_PAGE) {
      const page = blankA4(true);
      const x0 = (page.w - cols * fw) / 2;
      const y0 = (page.h - 2 * 2 * fh) / 2;
      group.slice(start, start + PLACE_TENTS_PER_PAGE).forEach((c, i) => {
        const f = faceFor(input, c.premium);
        const face = cardFace(c, f);
        const x = x0 + (i % cols) * fw;
        const y = y0 + Math.floor(i / cols) * 2 * fh;
        page.ops.push(...place(face.ops, x, y, fw, fh, true));
        page.ops.push(...place(face.ops, x, y + fh, fw, fh, false));
        cutRect(page.ops, x, y, fw, 2 * fh);
        foldLine(page.ops, x, y + fh, fw);
      });
      sayWithoutCodes(page, group, y0);
      pages.push(brandUpTheSide(page, x0, input));
    }
  }
  return pages;
}

/** A flat table sign: Plain is the shipped A4 sign (premium adds the border and the monogram); a theme is the shipped 4 × 6 in card. */
function flatSignPage(input: SeatingPackInput, u: SeatingPackUnit): PrintDoc {
  const f = faceFor(input, Boolean(u.premium));
  if (input.theme) {
    const t = input.theme;
    // The shipped themed sign (23 Nov, unchanged): regular without the picture; premium with it, the border and the monogram.
    const data: PrintSetData = f.premium ? t.data : { ...t.data, hasStill: false };
    const card = layoutTableSign({ look: { ...t.look, brand: 'none' }, data, mode: t.mode, foil: t.foil }, { label: u.label, line: input.signLine, qrRef: u.qrRef });
    const ops = card.ops.filter((o) => !(o.t === 'rect' && o.dash && Math.abs(o.x - SAFE_PT) < 0.5));
    if (f.premium) {
      doubleBorder(ops, { ...f, gold: GOLD }, card.w, card.h, 9);
      drawMonogram(ops, { paper: t.look.paper, accent: GOLD, headFont: t.look.headFont }, t.data, card.w / 2, 34, 13, true);
    }
    const page = blankA4();
    const x = (page.w - card.w) / 2;
    const y = (page.h - card.h) / 2 - 20;
    page.ops.push(...place(ops, x, y, card.w, card.h, false));
    cutRect(page.ops, x, y, card.w, card.h);
    drawText(page.ops, '4 × 6 in · cut along the dashed line · fits a table-number holder', page.w / 2, y + card.h + 22, { font: 'poppins', size: 8, color: REPORT_MUTED, align: 'center' });
    return brandPage(page, input);
  }
  const { doc, ops } = reportPage('seating-pack');
  const cx = doc.w / 2;
  if (f.premium) {
    doubleBorder(ops, f, doc.w, doc.h, MARGIN);
    drawMonogram(ops, { paper: PAPER, accent: GOLD, headFont: 'cardo' }, f.monogram, cx, doc.h * 0.2 - 40, 16, false);
  }
  let y = doc.h * 0.2;
  drawText(ops, input.coupleName, cx, y, { font: 'poppinsMedium', size: 10, color: GOLD, align: 'center', caps: true, tracking: 0.3, maxWidth: doc.w - MARGIN * 2 });
  y += 76;
  drawText(ops, u.label, cx, y, { font: 'cardo', size: 64, color: REPORT_INK, align: 'center', maxWidth: doc.w - MARGIN * 2 });
  y += 34;
  const q = 250;
  ops.push({ t: 'image', ref: u.qrRef, x: cx - q / 2, y, w: q, h: q });
  y += q + 26;
  drawText(ops, input.signLine, cx, y, { font: 'poppins', size: 11, color: REPORT_MUTED, align: 'center' });
  y += 18;
  drawText(ops, signFootLine(input, u), cx, y, { font: 'poppins', size: 9, color: REPORT_MUTED, align: 'center' });
  return brandPage(doc, input); // 🏷 every page carries Setnayan once — on a card page, in the margin below the cut lines
}

/** Flat place cards, 2 × 4 per A4 with dashed cut lines (as shipped) — VIP on their own sheets, premium with the border and monogram. */
function flatCardPages(input: SeatingPackInput, cards: Card[]): PrintDoc[] {
  const pages: PrintDoc[] = [];
  const cols = 2;
  const rows = 4;
  for (const group of [cards.filter((c) => c.premium), cards.filter((c) => !c.premium)]) {
    for (let start = 0; start < group.length; start += cols * rows) {
      const { doc, ops } = reportPage('seating-pack');
      const cw = (doc.w - MARGIN * 2) / cols;
      const ch = (doc.h - MARGIN * 2) / rows;
      group.slice(start, start + cols * rows).forEach((c, i) => {
        const x = MARGIN + (i % cols) * cw;
        const y = MARGIN + Math.floor(i / cols) * ch;
        const f = faceFor(input, c.premium);
        if (input.theme) {
          // In a theme: the card's own face, centred in its cell, cut round.
          const face = cardFace(c, f);
          const fx = x + (cw - face.w) / 2;
          const fy = y + (ch - face.h) / 2;
          ops.push(...place(face.ops, fx, fy, face.w, face.h, false));
          cutRect(ops, fx, fy, face.w, face.h);
          return;
        }
        ops.push({ t: 'rect', x: x + 3, y: y + 3, w: cw - 6, h: ch - 6, stroke: REPORT_INK, sw: 0.5, opacity: 0.4, dash: true });
        if (f.premium) {
          ops.push({ t: 'rect', x: x + 9, y: y + 9, w: cw - 18, h: ch - 18, stroke: GOLD, sw: 0.9 });
          ops.push({ t: 'rect', x: x + 12.2, y: y + 12.2, w: cw - 24.4, h: ch - 24.4, stroke: GOLD, sw: 0.4 });
          drawMonogram(ops, { paper: PAPER, accent: GOLD, headFont: 'cardo' }, f.monogram, x + cw - 30, y + 30, 9, false);
        }
        const mid = x + cw / 2;
        // ✂🚫 The name is never cut (owner 2026-10-29, "we do not want that"): it wraps, then steps down toward the print
        // minimum, and the card makes room — the name block rises, the table line and the code move down under it.
        const fit = fitName(c.name, {
          size: 20,
          floor: PRINT_MIN_BODY_PT,
          maxWidth: cw - (f.premium ? 96 : 30),
          wrapBelow: 14,
          width: (t, z) => measure(printableText(t), 'cardo', z),
        });
        const lead = fit.size * 1.15;
        let base = Math.max(y + (f.premium ? 22 : 14) + fit.size, y + 44 - (fit.lines.length - 1) * lead);
        for (const line of fit.lines) {
          drawText(ops, line, mid, base, { font: 'cardo', size: fit.size, color: REPORT_INK, align: 'center' });
          base += lead;
        }
        const tableY = base - lead + 18;
        drawText(ops, c.table, mid, tableY, { font: 'poppinsMedium', size: 8.5, color: GOLD, align: 'center', caps: true, tracking: 0.08, maxWidth: cw - 30 });
        const qTop = tableY + 12;
        const q = Math.max(36, Math.min(84, y + ch - (f.premium ? 18 : 10) - qTop));
        if (c.qrRef) ops.push({ t: 'image', ref: c.qrRef, x: mid - q / 2, y: qTop, w: q, h: q });
      });
      sayWithoutCodes(doc, group, MARGIN);
      pages.push(brandPage(doc, input)); // 🏷 every page carries Setnayan once — on a card page, in the margin below the cut lines
    }
  }
  return pages;
}

export function layoutSeatingPack(input: SeatingPackInput): PrintDoc[] {
  const tent = input.fold === 'tent';
  const seated = input.units.reduce((a, u) => a + u.guests.length, 0);
  const vipTables = input.units.filter((u) => u.premium).length;
  const paper = tent
    ? 'Print on card, 200 gsm or heavier — 300 gsm for the VIP pages.'
    : vipTables > 0
      ? 'The VIP pages are separate sheets, so heavier card can be loaded for them.'
      : null;
  const directory = layoutReport({
    piece: 'seating-pack',
    title: input.coupleName,
    subtitle: [input.dateLabel, 'Seating pack'].filter(Boolean).join(' · '),
    // 🙈 Not given the guest list: the count of seated guests is not known to this printer — the line says why instead.
    summary: `${formatCount(input.units.length)} ${input.units.length === 1 ? 'table' : 'tables'} · ${input.namesWithheld ? GUEST_NAMES_NOT_GIVEN : `${formatCount(seated)} seated ${seated === 1 ? 'guest' : 'guests'}`}`,
    sections: [
      {
        columns: [
          { label: 'Table', width: 0.3, wrap: true },
          { label: 'Guests', width: 0.7, wrap: true },
        ],
        rows: input.units.map((u) => ({
          cells: [u.label, input.namesWithheld ? NAMES_NOT_SHOWN_CELL : u.guests.map((g) => g.name).join(', ') || '— no one seated —'],
          sub: [u.premium ? 'VIP · premium' : null, u.joined > 1 ? `${u.joined} tables joined` : null].filter(Boolean).join(' · ') || null,
        })),
        empty: 'No tables yet.',
      },
    ],
    footnote: [
      !input.namesWithheld && input.units.some((u) => u.guests.some((g) => !g.qrRef)) ? CARDS_WITHOUT_CODES : null,
      // 🙈 No names given, no place cards follow — the footnote never promises pages the file does not hold.
      input.namesWithheld || input.signsOnly
        ? `${tent ? 'One table tent per page follows: fold along the dotted line.' : 'One table sign per page follows.'}${input.signsOnly ? ' The place cards are in the other parts.' : ''}`
        : tent
          ? 'One table tent per page follows: fold along the dotted line. Then the place tents, six to a page: cut along the dashed lines, fold along the dotted line.'
          : 'One table sign per page follows, then the place cards — eight to a page, cut along the dashed lines.',
      paper,
    ]
      .filter(Boolean)
      .join(' '),
  });

  const pages: PrintDoc[] = input.cardsOnly ? [] : directory.map((d) => (input.brand && input.brand !== 'line' ? stripLine(d, input) : d));
  for (const u of input.cardsOnly ? [] : input.units) pages.push(tent ? tableTentPage(input, u) : flatSignPage(input, u));
  // 🙈 A card is a guest's name — none print for a printer who was not given the names, whatever the units carry.
  const cards = input.namesWithheld || input.signsOnly ? [] : seatingPackCards(input.units);
  pages.push(...(tent ? placeTentPages(input, cards) : flatCardPages(input, cards)));
  return pages;
}

/** The directory is a report, branded with the free line as it is drawn; with the quiet mark or none, it carries that instead. */
function stripLine(d: PrintDoc, input: SeatingPackInput): PrintDoc {
  const bare = { ...d, ops: d.ops.filter((o) => !(o.t === 'path' && o.brand)) };
  return brandPage(bare, input);
}

/* ── Who prints what (owner 5 Dec 2026, verbatim: "Plain is FREE · Themed is Plus, Pro and Ultra · no Setnayan is for Ultra
   only" — the same for the themed table sign and place cards) ───────────────────────────────────────────────────────── */

export type SeatingPackTier = {
  /** The pack prints in the event's theme. False: Plain — the premium VIP look included, free for every event. */
  themed: boolean;
  /** How every page carries Setnayan: the free line · the quiet mark (Event Plus or Pro) · none (Event Ultra). */
  brand: PrintBrand;
};

/**
 * The ONE answer, from what the event holds (read by `seatingPackTier`, lib/seating-pack-tier.server.ts):
 *   · `holdsTheme` — Event Plus, Pro or Ultra: the whole Event Hub held (`eventHubOwnership(…).full`), NOT the Pro plan;
 *   · `ultra` — the Event Ultra plan (`EVENT_ULTRA`);
 *   · `theme` — the event's saved theme; Classic (`house`) is Plain whatever is held.
 * ⚠ The Setnayan mark comes off this pack with Ultra only — for the seating pack only, until the owner says otherwise
 * (DECISION_LOG 2026-12-05, open question (b)); Event Pro keeps the quiet mark here.
 */
export function seatingPackTierFrom(p: { holdsTheme: boolean; ultra: boolean; theme: string | null | undefined }): SeatingPackTier {
  const themed = (p.holdsTheme || p.ultra) && Boolean(p.theme) && p.theme !== 'house';
  return { themed, brand: p.ultra ? 'none' : p.holdsTheme ? 'mark' : 'line' };
}
