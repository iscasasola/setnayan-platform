/**
 * 💐 THE BOUQUET MAKER — the florist's library and price list (set ONCE per shop on Shop › Your widgets › Bouquet
 * Maker), the design's words, the quote the florist opens prefilled, and the chat's words.
 *
 * Owner, 22 Dec 2026: *"keep building the next versions of the makers"*. Plan: specs BOUQUET_MAKER_PLAN_2026-12-22, phase
 * B2 (shop designs); on sale since B3 (owner 23 Dec 2026, "Put Bouquet on sale"). Built as the Bag Maker was (lib/bag-maker.ts):
 *
 *   · `BouquetShopOptions` — ONE jsonb row per shop (`vendor_bouquet_makers.options`), checked by
 *     `sanitizeBouquetShopOptions`, which refuses and never repairs. Only what the florist ticks shows to the bride:
 *     the shapes, the flowers and the colours it gets each in, the accents, greens and wraps, pearl pins, its copies rules.
 *   · Prices: every amount is the florist's own typed figure, ≥ ₱0. A fresh library has NO price at all (null = "not
 *     priced"); a quote line with no price says so and is never guessed. There is never a peso amount in this code.
 *   · The bride never sees a cost: her card says the florist prices it in the chat. The quote is figured on the server at
 *     read time (`bouquetQuoteOf`) and never stored where she can read it.
 *
 * Pure: no React, no database. 🔒 lib/bouquet-maker.test.ts
 */
import { formatCentavosPhp } from '@/lib/vendor-packages';
import { PLANNED_MAKER_SERVICES } from '@/lib/makers';
import {
  BOUQUET_COPIES_HARD_MAX,
  BQ_ACCENTS,
  BQ_FLOWERS,
  BQ_FOCAL,
  BQ_GREENS,
  BQ_PAL,
  BQ_RIBBONS,
  BQ_SETTINGS,
  BQ_SHAPES,
  BQ_SHAPE_IDS,
  BQ_TWINES,
  BQ_WRAPS,
  type BouquetConfig,
  type BouquetOffer,
  type BqAccent,
  type BqFocal,
  type BqGreen,
  type BqShape,
  type BqSize,
  type BqWrap,
} from '@/lib/bouquet-config';

/**
 * The florist kinds — the shops the Bouquet Maker is for (owner 2026-12-01, specs DECISION_LOG "WHICH SUPPLIER SERVICES
 * EACH MAKER IS FOR"; read from `PLANNED_MAKER_SERVICES.bouquet` in lib/makers.ts, the one ruled list, pinned by test).
 * Owner, 23 Dec 2026: "Put Bouquet on sale" — the Toolkit shows it to, and a card of, these services only.
 */
export const BOUQUET_KINDS: ReadonlySet<string> = new Set(PLANNED_MAKER_SERVICES.bouquet);
export function isBouquetKind(kind: string | null | undefined): boolean {
  return typeof kind === 'string' && BOUQUET_KINDS.has(kind);
}

export const BOUQUET_OPTIONS_VERSION = 1;
export const BOUQUET_OPTIONS_MAX_BYTES = 16_384;
/** Bounds a typo only — it prices nothing. */
const PRICE_MAX_CENTAVOS = 100_000_000;

/** A pick with the florist's own price; `null` = in the library but not priced yet (the quote says "not priced"). */
export type BouquetPriced<T extends string> = { id: T; centavos: number | null };
export type BouquetPrice = { centavos: number | null };
/** A shape's arranging price for each size, per piece. */
export type BouquetShapePrice = { id: BqShape; s: number | null; m: number | null; l: number | null };
/** A flower the florist offers: the colours it gets it in, and its price per stem. */
export type BouquetFlowerPrice = { id: BqFocal; cols: string[]; centavos: number | null };

export type BouquetShopOptions = {
  v: typeof BOUQUET_OPTIONS_VERSION;
  /** The shapes the florist arranges — each with its arranging price per piece, per size. */
  shapes: BouquetShapePrice[];
  /** The flowers — the colours it gets each in, and a price per stem. */
  flowers: BouquetFlowerPrice[];
  /** Baby's breath and the sampaguita garland — per piece that carries them. */
  accents: BouquetPriced<BqAccent>[];
  /** Eucalyptus and ruscus — per piece that carries them. */
  greens: BouquetPriced<BqGreen>[];
  /** The handle's wrap — per piece. */
  wraps: BouquetPriced<BqWrap>[];
  /** Pearl pins — per piece; null = not offered. */
  pearls: BouquetPrice | null;
  /** Expert's "Any colour": the florist confirms in the chat what it can do. */
  anyColour: boolean;
  /** The entourage copies: how many pieces in one order (the bride's own counted), a name on each. */
  copies: { max: number; nameRequired: boolean };
  /** The maker branding's floor logo (lib/maker-brand.ts `makerFloorLogoOn`): absent = on; only `false` is stored. */
  floorLogo?: boolean;
};

const isPrice = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= PRICE_MAX_CENTAVOS);
const ACCENT_IDS = Object.keys(BQ_ACCENTS) as BqAccent[];
const GREEN_IDS = Object.keys(BQ_GREENS) as BqGreen[];
const WRAP_IDS = Object.keys(BQ_WRAPS) as BqWrap[];
const SIZES: readonly BqSize[] = ['s', 'm', 'l'];

/**
 * A fresh library: every shape, flower (in every colour it comes in), accent, green and wrap in the catalogue, pearl
 * pins, NO price on anything (the florist types its own — no figure is chosen here), up to 12 pieces with a name on each.
 */
export function bouquetShopTemplate(): BouquetShopOptions {
  const unpriced = <T extends string>(ids: readonly T[]) => ids.map((id) => ({ id, centavos: null }));
  return {
    v: BOUQUET_OPTIONS_VERSION,
    shapes: BQ_SHAPE_IDS.map((id) => ({ id, s: null, m: null, l: null })),
    flowers: BQ_FOCAL.map((id) => ({ id, cols: [...BQ_FLOWERS[id].pal], centavos: null })),
    accents: unpriced(ACCENT_IDS),
    greens: unpriced(GREEN_IDS),
    wraps: unpriced(WRAP_IDS),
    pearls: { centavos: null },
    anyColour: true,
    copies: { max: 12, nameRequired: true },
  };
}

export type BouquetOptionsRefusal = { ok: false; problem: string };

/** The server's check on a florist's library — every refusal is a sentence the florist reads. Refuses, never repairs. */
export function sanitizeBouquetShopOptions(input: unknown): { ok: true; options: BouquetShopOptions } | BouquetOptionsRefusal {
  const no = (problem: string): BouquetOptionsRefusal => ({ ok: false, problem });
  try {
    if (JSON.stringify(input ?? null).length > BOUQUET_OPTIONS_MAX_BYTES) return no('This library is too large to save.');
  } catch {
    return no('This library could not be read.');
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return no('This library could not be read.');
  const r = input as Record<string, unknown>;
  if (r.v !== BOUQUET_OPTIONS_VERSION) return no('This library is from an older Bouquet Maker — reload the page.');
  if (r.floorLogo !== undefined && typeof r.floorLogo !== 'boolean') return no('Logo on the floor: choose on or off.');

  const priced = <T extends string>(name: string, v: unknown, catalog: readonly T[], min = 0): BouquetPriced<T>[] | string => {
    if (!Array.isArray(v)) return `${name} could not be read.`;
    const out: BouquetPriced<T>[] = [];
    for (const x of v as unknown[]) {
      const xx = (x ?? {}) as Record<string, unknown>;
      if (typeof xx.id !== 'string' || !(catalog as readonly string[]).includes(xx.id)) return `${name} has a choice this maker does not know.`;
      if (!isPrice(xx.centavos)) return `A ${name.toLowerCase()} price can’t go below ₱0.`;
      if (out.some((o) => o.id === xx.id)) return `${name} has the same choice twice.`;
      out.push({ id: xx.id as T, centavos: xx.centavos });
    }
    if (out.length < min) return `Keep at least one in ${name.toLowerCase()}.`;
    return out;
  };

  if (!Array.isArray(r.shapes)) return no('Shapes could not be read.');
  const shapes: BouquetShapePrice[] = [];
  for (const x of r.shapes as unknown[]) {
    const xx = (x ?? {}) as Record<string, unknown>;
    if (typeof xx.id !== 'string' || !(BQ_SHAPE_IDS as readonly string[]).includes(xx.id)) return no('Shapes has a choice this maker does not know.');
    if (!SIZES.every((z) => isPrice(xx[z]))) return no('A shape price can’t go below ₱0.');
    if (shapes.some((o) => o.id === xx.id)) return no('Shapes has the same choice twice.');
    shapes.push({ id: xx.id as BqShape, s: xx.s as number | null, m: xx.m as number | null, l: xx.l as number | null });
  }
  if (shapes.length < 1) return no('Keep at least one shape.');

  if (!Array.isArray(r.flowers)) return no('Flowers could not be read.');
  const flowers: BouquetFlowerPrice[] = [];
  for (const x of r.flowers as unknown[]) {
    const xx = (x ?? {}) as Record<string, unknown>;
    if (typeof xx.id !== 'string' || !(BQ_FOCAL as readonly string[]).includes(xx.id)) return no('Flowers has a choice this maker does not know.');
    const id = xx.id as BqFocal;
    if (!isPrice(xx.centavos)) return no('A flower price can’t go below ₱0.');
    if (flowers.some((o) => o.id === id)) return no('Flowers has the same choice twice.');
    const pal = BQ_FLOWERS[id].pal;
    if (!Array.isArray(xx.cols) || !(xx.cols as unknown[]).every((k) => typeof k === 'string' && pal.includes(k))) return no(`The ${BQ_FLOWERS[id].n.toLowerCase()} colours could not be read.`);
    const cols = pal.filter((k) => (xx.cols as string[]).includes(k));
    if (cols.length < 1) return no(`Keep at least one colour for the ${BQ_FLOWERS[id].n.toLowerCase()}.`);
    flowers.push({ id, cols, centavos: xx.centavos });
  }
  if (flowers.length < 1) return no('Keep at least one flower.');

  const accents = priced('Accents', r.accents, ACCENT_IDS);
  if (typeof accents === 'string') return no(accents);
  const greens = priced('Greens', r.greens, GREEN_IDS);
  if (typeof greens === 'string') return no(greens);
  const wraps = priced('Wraps', r.wraps, WRAP_IDS, 1);
  if (typeof wraps === 'string') return no(wraps);
  let pearls: BouquetPrice | null = null;
  if (r.pearls != null) {
    const p = (r.pearls as Record<string, unknown>).centavos;
    if (!isPrice(p)) return no('The pearl pins price can’t go below ₱0.');
    pearls = { centavos: p };
  }
  if (typeof r.anyColour !== 'boolean') return no('This library could not be read.');
  const cp = (r.copies ?? {}) as Record<string, unknown>;
  if (typeof cp.max !== 'number' || !Number.isInteger(cp.max) || cp.max < 1 || cp.max > BOUQUET_COPIES_HARD_MAX) return no(`Pieces in one order: 1 to ${BOUQUET_COPIES_HARD_MAX}.`);
  if (typeof cp.nameRequired !== 'boolean') return no('The copies’ rules could not be read.');
  return {
    ok: true,
    options: {
      v: BOUQUET_OPTIONS_VERSION,
      shapes: BQ_SHAPE_IDS.flatMap((id) => shapes.filter((s) => s.id === id)),
      flowers: BQ_FOCAL.flatMap((id) => flowers.filter((f) => f.id === id)),
      accents,
      greens,
      wraps,
      pearls,
      anyColour: r.anyColour,
      copies: { max: cp.max, nameRequired: cp.nameRequired },
      ...(r.floorLogo === false ? { floorLogo: false } : {}),
    },
  };
}

/** The library as the catalogue ids a bride may pick — what `sanitizeBouquetConfig` checks a design against. No price. */
export function bouquetOfferOf(o: BouquetShopOptions): BouquetOffer {
  return {
    shapes: o.shapes.map((s) => s.id),
    flowers: o.flowers.map((f) => f.id),
    colours: Object.fromEntries(o.flowers.map((f) => [f.id, [...f.cols]])) as BouquetOffer['colours'],
    accents: o.accents.map((a) => a.id),
    greens: o.greens.map((g) => g.id),
    wraps: o.wraps.map((w) => w.id),
    pearls: o.pearls !== null,
    anyColour: o.anyColour,
    copies: { ...o.copies },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// The design's words — the same on both sides of the chat (no cost in them)
// ─────────────────────────────────────────────────────────────────────────────

/** The flower counts the bride saw, kept with her design (`sanitizeBouquetCounts`). Words only. */
export type BouquetCounts = Partial<Record<BqFocal, number>>;

const listWords = (a: readonly string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const colourName = (k: string, pal?: readonly (readonly [string, string])[]) =>
  BQ_PAL[k]?.[1] ?? (pal ?? []).find((x) => x[0].toLowerCase() === k.toLowerCase())?.[1] ?? `a colour of her own (${k.toUpperCase()})`;
const SIZE_WORD: Record<BqSize, string> = { s: 'S', m: 'M', l: 'L' };

/** One piece's words: "Bridesmaid · Sample (same shape, size S)". */
function pieceWords(c: BouquetConfig, x: BouquetConfig['copies'][number]): string {
  const piece = x.piece === 'bout' ? 'boutonniere / corsage' : x.piece === 'posy' ? `posy, size ${SIZE_WORD[x.size]}` : `${BQ_SHAPES[c.shape].n.toLowerCase()}, size ${SIZE_WORD[x.size]}`;
  return `${x.role} · ${x.name || 'no name yet'} (${piece})`;
}

/** The design as rows — what both cards show and the message carries. */
export function bouquetDesignRows(c: BouquetConfig, counts: BouquetCounts = {}): { label: string; words: string }[] {
  const sh = BQ_SHAPES[c.shape];
  const d = sh.D[c.size];
  const across = c.shape === 'sheaf' || c.shape === 'bout' ? `about ${d} cm long` : c.shape === 'cascade' && sh.tail ? `about ${d} cm across, falling ${sh.tail[c.size]} cm` : `about ${d} cm across`;
  const rows: { label: string; words: string }[] = [{ label: 'Shape', words: `${sh.n}, size ${SIZE_WORD[c.size]} · ${across}` }];
  const focal = BQ_FOCAL.filter((t) => c.fl[t].on);
  rows.push({
    label: 'Flowers',
    words: focal.map((t) => `${BQ_FLOWERS[t].n} in ${colourName(c.fl[t].col).toLowerCase()}${counts[t] ? ` (about ${counts[t]})` : ''}`).join(' · '),
  });
  const extra: string[] = [];
  if (c.gyp.on) extra.push(`baby’s breath in ${colourName(c.gyp.col).toLowerCase()}`);
  if (c.samp.on && c.shape !== 'bout') extra.push('a sampaguita garland');
  for (const g of ['euc', 'rus'] as const) if (c[g].on) extra.push(`${BQ_GREENS[g].n.toLowerCase()} (${BQ_GREENS[g].pal[c[g].col]?.[1].toLowerCase() ?? ''})`);
  if (extra.length) rows.push({ label: 'Accents & greens', words: listWords(extra) });
  const tie = c.wrap === 'twine' ? `${colourName(c.twine, BQ_TWINES).toLowerCase()} twine` : `${colourName(c.ribbon, BQ_RIBBONS).toLowerCase()} satin ribbon${c.wrap === 'lace' ? ' under ivory lace' : ''}`;
  const finish = c.shape === 'bout' ? '' : c.finish === 'wrapped' ? ' · stems wrapped to the end' : ' · stems showing below the tie';
  rows.push({ label: 'Wrap', words: `${tie}${c.bow && c.shape !== 'bout' ? ', a bow' : ''}${c.pearls ? ', pearl pins' : ''}${finish}` });
  rows.push({ label: 'Setting', words: BQ_SETTINGS[c.setting] });
  if (c.copies.length) {
    rows.push({ label: 'Pieces', words: `${c.copies.length + 1}: hers and ${c.copies.length} ${c.copies.length === 1 ? 'copy' : 'copies'}` });
    c.copies.forEach((x, i) => rows.push({ label: `Copy ${i + 1}`, words: pieceWords(c, x) }));
  }
  return rows;
}

// ─────────────────────────────────────────────────────────────────────────────
// The quote — the florist's side only, figured from its own list at read time
// ─────────────────────────────────────────────────────────────────────────────

export type BouquetQuoteLine = { label: string; centavos: number };
export type BouquetQuote = {
  /** One line per priced part. */
  lines: BouquetQuoteLine[];
  /** The parts the florist's list has no price for — said on the quote's note, never guessed. */
  notPriced: string[];
  totalCentavos: number;
  pieces: number;
};

const times = (n: number) => (n > 1 ? ` × ${n}` : '');

/**
 * The design priced from the florist's own list: arranging per piece (by shape and size; a copy's posy or boutonniere
 * by that shape), the bride's flowers per stem from the counts she saw, accents, greens, wrap and pearl pins per piece
 * that carries them. The copies' own flowers are named as not counted — the florist counts them, nothing is guessed.
 */
export function bouquetQuoteOf(o: BouquetShopOptions, c: BouquetConfig, counts: BouquetCounts = {}): BouquetQuote {
  const lines: BouquetQuoteLine[] = [];
  const notPriced: string[] = [];
  const add = (label: string, unit: number | null | undefined, qty: number) => {
    if (qty <= 0) return;
    if (unit == null) {
      notPriced.push(`${label}${times(qty)}`);
      return;
    }
    if (unit > 0) lines.push({ label: `${label}${times(qty)}`, centavos: Math.round(unit * qty) });
  };
  // Arranging: the bride's own, then each copy grouped by its shape and size.
  const pieceShape = (piece: 'same' | 'posy' | 'bout'): BqShape => (piece === 'same' ? c.shape : piece);
  const groups = new Map<string, { shape: BqShape; size: BqSize; n: number }>();
  const put = (shape: BqShape, size: BqSize) => {
    const k = `${shape}|${size}`;
    const g = groups.get(k);
    if (g) g.n += 1;
    else groups.set(k, { shape, size, n: 1 });
  };
  put(c.shape, c.size);
  for (const x of c.copies) put(pieceShape(x.piece), x.size);
  for (const g of groups.values()) {
    const row = o.shapes.find((s) => s.id === g.shape);
    add(`${BQ_SHAPES[g.shape].n}, size ${SIZE_WORD[g.size]} · arranging`, row ? row[g.size] : null, g.n);
  }
  // The bride's flowers, per stem.
  for (const t of BQ_FOCAL) {
    if (!c.fl[t].on) continue;
    const unit = o.flowers.find((f) => f.id === t)?.centavos;
    const n = counts[t];
    const label = `${BQ_FLOWERS[t].n} · about ${n} ${n === 1 ? 'stem' : 'stems'}`;
    if (!n) notPriced.push(`${BQ_FLOWERS[t].n} · stems not counted`);
    else if (unit == null) notPriced.push(label);
    else if (unit > 0) lines.push({ label, centavos: Math.round(unit * n) });
  }
  if (c.copies.length) notPriced.push(`Flowers in the ${c.copies.length} ${c.copies.length === 1 ? 'copy' : 'copies'} · count them`);
  const pieces = c.copies.length + 1;
  // The garland is strung on bouquets only — never on a boutonniere or corsage.
  const bouquets = [c.shape, ...c.copies.map((x) => pieceShape(x.piece))].filter((s) => s !== 'bout').length;
  if (c.gyp.on) add('Baby’s breath', o.accents.find((a) => a.id === 'gyp')?.centavos, pieces);
  if (c.samp.on) add('Sampaguita garland', o.accents.find((a) => a.id === 'samp')?.centavos, bouquets);
  for (const g of ['euc', 'rus'] as const) if (c[g].on) add(BQ_GREENS[g].n, o.greens.find((x) => x.id === g)?.centavos, pieces);
  add(BQ_WRAPS[c.wrap], o.wraps.find((w) => w.id === c.wrap)?.centavos, pieces);
  if (c.pearls) add('Pearl pins', o.pearls?.centavos, pieces);
  return { lines, notPriced, totalCentavos: lines.reduce((a, l) => a + l.centavos, 0), pieces };
}

/** What Make a quote opens with: the total as the offer, the priced lines, and the design (and what is not priced) as the note. */
export function bouquetQuotePrefill(q: BouquetQuote, rows: readonly { label: string; words: string }[]): { offerCentavos: number; note: string; lines: BouquetQuoteLine[] } {
  const words = rows.map((r) => `${r.label}: ${r.words}`);
  const head = q.notPriced.length ? [`Not priced on your list: ${q.notPriced.join(' · ')}`] : [];
  return { offerCentavos: q.totalCentavos, note: [...head, ...words].join('\n').slice(0, 500), lines: q.lines };
}

/** A price as the florist's list shows it: "Not priced", or its peso amount. */
export const bouquetPriceWords = (centavos: number | null) => (centavos == null ? 'Not priced' : formatCentavosPhp(centavos));

// ─────────────────────────────────────────────────────────────────────────────
// The chat messages — plain words anywhere; a design names its stored row last
// ─────────────────────────────────────────────────────────────────────────────

/** The head of a design message — the SAME words as `BOUQUET_DESIGN_HEAD_WORDS` (lib/chat-card-lines.ts, pinned by test). */
export const BOUQUET_DESIGN_HEAD = '💐 Bouquet design · ';
/** The florist's invite — begins with `BOUQUET_INVITE_WORDS` (lib/chat-card-lines.ts, pinned by test). */
export const BOUQUET_INVITE_BODY = '💐 Design your bouquet with us — pick the shape, the flowers and their colours, the greens and the wrap in 3D. We’ll quote from your design.';
export const BOUQUET_DESIGN_REF = 'Design ref: ';
export const BOUQUET_DESIGN_UNREADABLE = "We couldn't check your design against the florist's Bouquet Maker, so nothing was sent. Try again.";
export const BOUQUET_DESIGN_NOT_SENT = 'Your design didn’t go into the chat. It is kept here — send it again.';
export const BOUQUET_PRICED_IN_CHAT = 'Your florist prices this design in the chat.';

export const BOUQUET_CARD_WORDS = {
  shopTitle: 'Bouquet design',
  brideTitle: 'Your bouquet design',
  sent: 'Sent',
  fresh: 'New',
  replaced: 'Replaced',
  brideReplaced: 'You sent a newer design below. This one is kept for the record.',
  shopReplaced: 'They sent a newer design below. Quote from that one.',
  brideAsk: BOUQUET_PRICED_IN_CHAT,
  shopAsk: 'Quote from her design. Make a quote opens with your list’s prices.',
  // Owner, 22 Dec 2026 (maker walkthrough): every maker reopens the couple's own design with the same words.
  open: 'Change my design',
  unread: 'Couldn’t load this bouquet design',
  unreadWhy: 'The design is saved; only this read failed. It is never shown as empty.',
} as const;

/** The design message: its head, its rows, its ref. The rows are the bride's words; no cost is in it. */
export function formatBouquetDesignBlock(c: BouquetConfig, counts: BouquetCounts, designId: string): string {
  return [`${BOUQUET_DESIGN_HEAD}${BQ_SHAPES[c.shape].n}`, ...bouquetDesignRows(c, counts).map((r) => `${r.label}: ${r.words}`), BOUQUET_PRICED_IN_CHAT, `${BOUQUET_DESIGN_REF}${designId}`].join('\n');
}

/** The stored row a design message names, or null. */
export function bouquetDesignRefOf(body: string | null | undefined): string | null {
  const text = body ?? '';
  if (!text.startsWith(BOUQUET_DESIGN_HEAD)) return null;
  const at = text.lastIndexOf(BOUQUET_DESIGN_REF);
  if (at < 0) return null;
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*$/i.exec(text.slice(at + BOUQUET_DESIGN_REF.length));
  return m ? m[1]!.toLowerCase() : null;
}
