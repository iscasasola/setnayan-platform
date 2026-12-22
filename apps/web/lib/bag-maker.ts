/**
 * 👜 THE BAG MAKER — the shop's library and price list (set ONCE per shop on Shop › Your widgets › Bag Maker), the
 * design's words, the quote the shop opens prefilled, and the chat's words.
 *
 * Owner, 21 Dec 2026: *"make ring maker and other makers live"*. Plan: specs BAG_MAKER_PLAN_2026-12-12 (§3 who uses
 * it, §6 the copies, §7 the quote, §9 price and access). It is built as the Cake and Gown makers are:
 *
 *   · `BAG_KINDS` — the shops it is for: the `bridal_bags_clutches` service (owner 2026-12-01, specs DECISION_LOG
 *     "WHICH SUPPLIER SERVICES EACH MAKER IS FOR"). It shows in the Toolkit only to them (§9).
 *   · `BagShopOptions` — ONE jsonb row per shop (`vendor_bag_makers.options`), checked by `sanitizeBagShopOptions`,
 *     which refuses and never repairs. Only what the shop puts in its library shows to the bride (§4.1).
 *   · Prices (§7): every amount is the shop's own typed figure, ≥ ₱0. A fresh library has NO price at all (null = "not
 *     priced"); a quote line with no price says so and is never guessed. There is never a peso amount in this code.
 *   · The bride never sees a cost (§3, as the Gown Maker): her card says the shop prices it in the chat. The shop's
 *     quote is figured on the server at read time (`bagQuoteOf`) and never stored where she can read it.
 *
 * Pure: no React, no database.
 */
import { formatCentavosPhp } from '@/lib/vendor-packages';
import {
  BAG_BEADS,
  BAG_CLOSURES,
  BAG_COPIES_HARD_MAX,
  BAG_DIM_BOUNDS,
  BAG_FABRICS,
  BAG_METALS,
  BAG_SHAPES,
  BAG_STRAPS,
  bagBeadsLabel,
  bagClosureLabel,
  bagDesignRows,
  bagFabricLabel,
  bagShapeOf,
  bagStrapLabel,
  bagStructureOf,
  cleanBagLabel,
  type BagBeads,
  type BagClosure,
  type BagConfig,
  type BagFabric,
  type BagMetal,
  type BagOffer,
  type BagShapeId,
  type BagStrap,
} from '@/lib/bag-config';
import { bagYardage } from '@/lib/bag-pattern';

/** The Bag Maker's shops: the "Bridal bags & clutches" service (migration 20271372671238). */
export const BAG_KINDS: ReadonlySet<string> = new Set(['bridal_bags_clutches']);
export function isBagKind(kind: string | null | undefined): boolean {
  return !!kind && BAG_KINDS.has(kind);
}

export const BAG_OPTIONS_VERSION = 1;
export const BAG_OPTIONS_MAX_BYTES = 16_384;
export const BAG_SHOP_COLOURS_MAX = 12;
/** Bounds a typo only — it prices nothing. */
const PRICE_MAX_CENTAVOS = 100_000_000;

/** A pick with the shop's own price; `null` = in the library but not priced yet (the quote says "not priced"). */
export type BagPriced<T extends string> = { id: T; centavos: number | null };
export type BagPrice = { centavos: number | null };

export type BagShopOptions = {
  v: typeof BAG_OPTIONS_VERSION;
  /** The shapes the shop makes — each with its making price per bag. */
  shapes: BagPriced<BagShapeId>[];
  /** The sizes it makes, outside, cm. */
  limits: { w: [number, number]; h: [number, number]; d: [number, number] };
  /** The outer materials — each priced by the metre. */
  fabrics: BagPriced<BagFabric>[];
  /** Lining and stiffening, by the metre. */
  lining: BagPrice;
  stiffening: BagPrice;
  /** The closures — each a piece of hardware, per bag. */
  closures: BagPriced<BagClosure>[];
  metals: BagMetal[];
  /** The straps besides None — each per bag. */
  straps: BagPriced<Exclude<BagStrap, 'none'>>[];
  /** Details, per bag; null = not offered. */
  lace: BagPrice | null;
  beads: BagPriced<Exclude<BagBeads, 'none'>>[];
  flowers: BagPrice | null;
  /** Embroidered initials (or the event monogram), per bag that carries them; null = not offered. */
  initials: BagPrice | null;
  monogram: boolean;
  /** The shop's label inside. */
  label: boolean;
  /** The entourage copies (§6): how many bags in one order, a name on each, a colour per copy. */
  copies: { max: number; nameRequired: boolean; colourPerCopy: boolean };
  /** The shop's own colours, shown after the couple's Mood Board. */
  colours: { name: string; hex: string }[];
  /** The maker branding's floor logo (lib/maker-brand.ts `makerFloorLogoOn`): absent = on; only `false` is stored. */
  floorLogo?: boolean;
};

const isPrice = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= PRICE_MAX_CENTAVOS);
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * A fresh library: every shape, material, closure and detail in the catalog, the usual sizes, NO price on anything
 * (the shop types its own — no figure is chosen here), copies up to 8 with a name on each.
 */
export function bagShopTemplate(): BagShopOptions {
  const unpriced = <T extends string>(ids: readonly T[]) => ids.map((id) => ({ id, centavos: null }));
  return {
    v: BAG_OPTIONS_VERSION,
    shapes: unpriced(BAG_SHAPES.map((s) => s.id)),
    limits: { w: [12, 34], h: [8, 28], d: [2, 18] },
    fabrics: unpriced(BAG_FABRICS.map((f) => f.id)),
    lining: { centavos: null },
    stiffening: { centavos: null },
    closures: unpriced(BAG_CLOSURES.map((c) => c.id)),
    metals: BAG_METALS.map((m) => m.id),
    straps: unpriced(BAG_STRAPS.filter((s) => s.id !== 'none').map((s) => s.id as Exclude<BagStrap, 'none'>)),
    lace: { centavos: null },
    beads: unpriced(BAG_BEADS.filter((b) => b.id !== 'none').map((b) => b.id as Exclude<BagBeads, 'none'>)),
    flowers: { centavos: null },
    initials: { centavos: null },
    monogram: true,
    label: true,
    copies: { max: 8, nameRequired: true, colourPerCopy: true },
    colours: [],
  };
}

export type BagOptionsRefusal = { ok: false; problem: string };

/** The server's check on a shop's library — every refusal is a sentence the shop reads. Refuses, never repairs. */
export function sanitizeBagShopOptions(input: unknown): { ok: true; options: BagShopOptions } | BagOptionsRefusal {
  const no = (problem: string): BagOptionsRefusal => ({ ok: false, problem });
  try {
    if (JSON.stringify(input ?? null).length > BAG_OPTIONS_MAX_BYTES) return no('This library is too large to save.');
  } catch {
    return no('This library could not be read.');
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return no('This library could not be read.');
  const r = input as Record<string, unknown>;
  if (r.v !== BAG_OPTIONS_VERSION) return no('This library is from an older Bag Maker — reload the page.');
  if (r.floorLogo !== undefined && typeof r.floorLogo !== 'boolean') return no('Logo on the floor: choose on or off.');

  const priced = <T extends string>(name: string, v: unknown, catalog: readonly T[], min = 0): BagPriced<T>[] | string => {
    if (!Array.isArray(v)) return `${name} could not be read.`;
    const out: BagPriced<T>[] = [];
    for (const x of v as unknown[]) {
      const xx = (x ?? {}) as Record<string, unknown>;
      if (typeof xx.id !== 'string' || !(catalog as readonly string[]).includes(xx.id)) return `${name} has a choice this maker does not know.`;
      if (!isPrice(xx.centavos)) return `A ${name.toLowerCase()} price can’t go below ₱0.`;
      if (out.some((o) => o.id === xx.id)) return `${name} has the same choice twice.`;
      out.push({ id: xx.id as T, centavos: xx.centavos });
    }
    if (out.length < min) return `Keep at least ${min === 1 ? 'one' : min} in ${name.toLowerCase()}.`;
    return out;
  };
  const price = (name: string, v: unknown, optional: boolean): BagPrice | null | string => {
    if (v == null) return optional ? null : `${name} could not be read.`;
    const p = (v as Record<string, unknown>).centavos;
    if (!isPrice(p)) return `The ${name.toLowerCase()} price can’t go below ₱0.`;
    return { centavos: p };
  };

  const shapes = priced('Shapes', r.shapes, BAG_SHAPES.map((s) => s.id), 1);
  if (typeof shapes === 'string') return no(shapes);
  const lim = (r.limits ?? {}) as Record<string, unknown>;
  const limits = {} as BagShopOptions['limits'];
  for (const [k, word] of [['w', 'width'], ['h', 'height'], ['d', 'depth']] as const) {
    const v = lim[k];
    const [lo, hi] = BAG_DIM_BOUNDS[k];
    if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => typeof x === 'number' && Number.isFinite(x))) return no(`The ${word} you make could not be read.`);
    const a = Math.round((v[0] as number) * 10) / 10;
    const b = Math.round((v[1] as number) * 10) / 10;
    if (a < lo || b > hi || a > b) return no(`The ${word} you make is ${lo} to ${hi} cm, smallest first.`);
    limits[k] = [a, b];
  }
  const fabrics = priced('Materials', r.fabrics, BAG_FABRICS.map((f) => f.id), 1);
  if (typeof fabrics === 'string') return no(fabrics);
  const lining = price('Lining', r.lining, false);
  if (typeof lining === 'string' || !lining) return no(typeof lining === 'string' ? lining : 'Lining could not be read.');
  const stiffening = price('Stiffening', r.stiffening, false);
  if (typeof stiffening === 'string' || !stiffening) return no(typeof stiffening === 'string' ? stiffening : 'Stiffening could not be read.');
  const closures = priced('Closures', r.closures, BAG_CLOSURES.map((c) => c.id), 1);
  if (typeof closures === 'string') return no(closures);
  if (!Array.isArray(r.metals) || r.metals.length < 1) return no('Keep at least one hardware colour.');
  const metals: BagMetal[] = [];
  for (const m of r.metals as unknown[]) {
    if (typeof m !== 'string' || !BAG_METALS.some((x) => x.id === m) || metals.includes(m as BagMetal)) return no('Hardware colours could not be read.');
    metals.push(m as BagMetal);
  }
  const straps = priced('Straps', r.straps, BAG_STRAPS.filter((s) => s.id !== 'none').map((s) => s.id as Exclude<BagStrap, 'none'>));
  if (typeof straps === 'string') return no(straps);
  const lace = price('Lace', r.lace, true);
  if (typeof lace === 'string') return no(lace);
  const beads = priced('Beads', r.beads, BAG_BEADS.filter((b) => b.id !== 'none').map((b) => b.id as Exclude<BagBeads, 'none'>));
  if (typeof beads === 'string') return no(beads);
  const flowers = price('Fabric flowers', r.flowers, true);
  if (typeof flowers === 'string') return no(flowers);
  const initials = price('Initials', r.initials, true);
  if (typeof initials === 'string') return no(initials);
  if (typeof r.monogram !== 'boolean' || typeof r.label !== 'boolean') return no('This library could not be read.');
  if (r.monogram && !initials) return no('The event monogram is embroidered like initials — switch initials on to offer it.');
  const cp = (r.copies ?? {}) as Record<string, unknown>;
  if (typeof cp.max !== 'number' || !Number.isInteger(cp.max) || cp.max < 1 || cp.max > BAG_COPIES_HARD_MAX) return no(`Bags in one order: 1 to ${BAG_COPIES_HARD_MAX}.`);
  if (typeof cp.nameRequired !== 'boolean' || typeof cp.colourPerCopy !== 'boolean') return no('The copies’ rules could not be read.');
  if (!Array.isArray(r.colours) || r.colours.length > BAG_SHOP_COLOURS_MAX) return no(`Up to ${BAG_SHOP_COLOURS_MAX} colours of your own.`);
  const colours: BagShopOptions['colours'] = [];
  for (const c of r.colours as unknown[]) {
    const cc = (c ?? {}) as Record<string, unknown>;
    if (typeof cc.name !== 'string' || typeof cc.hex !== 'string' || !HEX.test(cc.hex)) return no('A colour could not be read.');
    const name = cleanBagLabel(cc.name);
    if (!name || colours.some((x) => x.name.toLowerCase() === name.toLowerCase())) return no('Name every colour once.');
    colours.push({ name, hex: cc.hex.toUpperCase() });
  }
  // Every shape keeps at least one of its own closures, or it could never be ordered.
  for (const s of shapes) {
    const sh = bagShapeOf(s.id);
    if (!sh.closures.some((c) => closures.some((x) => x.id === c))) return no(`A ${sh.label.toLowerCase()} needs one of its closures (${sh.closures.map(bagClosureLabel).join(', ').toLowerCase()}).`);
  }
  return {
    ok: true,
    options: {
      v: BAG_OPTIONS_VERSION,
      shapes,
      limits,
      fabrics,
      lining,
      stiffening,
      closures,
      metals,
      straps,
      lace,
      beads,
      flowers,
      initials,
      monogram: r.monogram,
      label: r.label,
      copies: { max: cp.max, nameRequired: cp.nameRequired, colourPerCopy: cp.colourPerCopy },
      colours,
      ...(r.floorLogo === false ? { floorLogo: false } : {}),
    },
  };
}

/** The library as the catalog ids a bride may pick — what `sanitizeBagConfig` checks a design against. No price. */
export function bagOfferOf(o: BagShopOptions): BagOffer {
  return {
    shapes: o.shapes.map((s) => s.id),
    limits: o.limits,
    fabrics: o.fabrics.map((f) => f.id),
    closures: o.closures.map((c) => c.id),
    metals: o.metals,
    straps: ['none', ...o.straps.map((s) => s.id)],
    lace: !!o.lace,
    beads: ['none', ...o.beads.map((b) => b.id)],
    flowers: !!o.flowers,
    initials: !!o.initials,
    monogram: o.monogram,
    label: o.label,
    copies: o.copies,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// The quote — the shop's side only, figured from its own list at read time
// ─────────────────────────────────────────────────────────────────────────────

export type BagQuoteLine = { label: string; centavos: number };
export type BagQuote = {
  /** One line per priced part, for every bag in the order. */
  lines: BagQuoteLine[];
  /** The parts the shop's list has no price for — said on the quote's note, never guessed. */
  notPriced: string[];
  totalCentavos: number;
  bags: number;
};

const peso = (c: number) => formatCentavosPhp(c);
const times = (n: number) => (n > 1 ? ` × ${n}` : '');

/**
 * The design priced from the shop's own list (§7): a making line per bag, the materials by the metre (outer, lining,
 * stiffening), hardware per piece, details and personalisation per bag. A part with no price goes to `notPriced`.
 */
export function bagQuoteOf(o: BagShopOptions, c: BagConfig): BagQuote {
  const bags = c.copies.length + 1;
  const lines: BagQuoteLine[] = [];
  const notPriced: string[] = [];
  const add = (label: string, unit: number | null | undefined, qty: number) => {
    if (unit == null) {
      notPriced.push(label);
      return;
    }
    if (unit > 0 && qty > 0) lines.push({ label: `${label}${times(qty)}`, centavos: Math.round(unit * qty) });
  };
  const sh = bagShapeOf(c.shape);
  add(`${sh.label} · making`, o.shapes.find((s) => s.id === c.shape)?.centavos, bags);
  const y = bagYardage(c, bags);
  for (const f of y.outer) {
    const unit = o.fabrics.find((x) => x.id === f.fabric)?.centavos;
    if (unit == null) notPriced.push(`${bagFabricLabel(f.fabric)} · ${f.metres} m`);
    else if (unit > 0) lines.push({ label: `${bagFabricLabel(f.fabric)} · ${f.metres} m`, centavos: Math.round(unit * f.metres) });
  }
  if (o.lining.centavos == null) notPriced.push(`Lining · ${y.lining} m`);
  else if (o.lining.centavos > 0) lines.push({ label: `Lining · ${y.lining} m`, centavos: Math.round(o.lining.centavos * y.lining) });
  if (bagStructureOf(c) !== 'soft') {
    if (o.stiffening.centavos == null) notPriced.push(`Stiffening · ${y.stiffening} m`);
    else if (o.stiffening.centavos > 0) lines.push({ label: `Stiffening · ${y.stiffening} m`, centavos: Math.round(o.stiffening.centavos * y.stiffening) });
  }
  add(`${bagClosureLabel(c.closure)}`, o.closures.find((x) => x.id === c.closure)?.centavos, bags);
  if (c.strap !== 'none') add(`${bagStrapLabel(c.strap)}, ${c.strapCm} cm`, o.straps.find((x) => x.id === c.strap)?.centavos, bags);
  if (c.lace !== 'none') add('Lace', o.lace?.centavos, bags);
  if (c.beads !== 'none') add(bagBeadsLabel(c.beads), o.beads.find((x) => x.id === c.beads)?.centavos, bags);
  if (c.flowers) add('Fabric flowers', o.flowers?.centavos, bags);
  const personal = (c.monogram || c.initials ? 1 : 0) + c.copies.filter((x) => x.initials).length;
  if (personal > 0) add(c.monogram ? 'Monogram and initials · embroidered' : 'Initials · embroidered', o.initials?.centavos, personal);
  return { lines, notPriced, totalCentavos: lines.reduce((a, l) => a + l.centavos, 0), bags };
}

/** What Make a quote opens with: the total as the offer, the priced lines, and the design (and what is not priced) as the note. */
export function bagQuotePrefill(q: BagQuote, rows: readonly { label: string; words: string }[]): { offerCentavos: number; note: string; lines: BagQuoteLine[] } {
  const words = rows.map((r) => `${r.label}: ${r.words}`);
  const head = q.notPriced.length ? [`Not priced on your list: ${q.notPriced.join(' · ')}`] : [];
  return { offerCentavos: q.totalCentavos, note: [...head, ...words].join('\n').slice(0, 500), lines: q.lines };
}

/** A price as the shop list shows it: "Not priced", or its peso amount. */
export const bagPriceWords = (centavos: number | null) => (centavos == null ? 'Not priced' : peso(centavos));

// ─────────────────────────────────────────────────────────────────────────────
// The chat messages — plain words anywhere; a design names its stored row last
// ─────────────────────────────────────────────────────────────────────────────

/** The head of a design message — the SAME words as `BAG_DESIGN_HEAD_WORDS` (lib/chat-card-lines.ts, pinned by test). */
export const BAG_DESIGN_HEAD = '👜 Bag design · ';
/** The shop's invite — begins with `BAG_INVITE_WORDS` (lib/chat-card-lines.ts, pinned by test). */
export const BAG_INVITE_BODY = '👜 Design your bag with us — pick the shape, the material, the closure and the details in 3D. We’ll quote from your design.';
export const BAG_DESIGN_REF = 'Design ref: ';
export const BAG_DESIGN_UNREADABLE = "We couldn't check your design against the shop's Bag Maker, so nothing was sent. Try again.";
export const BAG_DESIGN_NOT_SENT = 'Your design didn’t go into the chat. It is kept here — send it again.';
export const BAG_PRICED_IN_CHAT = 'Your bag maker prices this design in the chat.';

export const BAG_CARD_WORDS = {
  shopTitle: 'Bag design',
  brideTitle: 'Your bag design',
  sent: 'Sent',
  fresh: 'New',
  replaced: 'Replaced',
  brideReplaced: 'You sent a newer design below. This one is kept for the record.',
  shopReplaced: 'They sent a newer design below. Quote from that one.',
  brideAsk: BAG_PRICED_IN_CHAT,
  shopAsk: 'Quote from her design. Make a quote opens with your list’s prices.',
  // Owner, 22 Dec 2026 (maker walkthrough): every maker reopens the couple's own design with the same words.
  open: 'Change my design',
  sheet: 'Build sheet',
  unread: 'Couldn’t load this bag design',
  unreadWhy: 'The design is saved; only this read failed. It is never shown as empty.',
} as const;

/** The design message: its head, its rows, its ref. The rows are the bride's words; no cost is in it. */
export function formatBagDesignBlock(c: BagConfig, designId: string, monogramText: string | null = null): string {
  return [`${BAG_DESIGN_HEAD}${bagShapeOf(c.shape).label}`, ...bagDesignRows(c, monogramText).map((r) => `${r.label}: ${r.words}`), BAG_PRICED_IN_CHAT, `${BAG_DESIGN_REF}${designId}`].join('\n');
}

/** The stored row a design message names, or null. */
export function bagDesignRefOf(body: string | null | undefined): string | null {
  const text = body ?? '';
  if (!text.startsWith(BAG_DESIGN_HEAD)) return null;
  const at = text.lastIndexOf(BAG_DESIGN_REF);
  if (at < 0) return null;
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*$/i.exec(text.slice(at + BAG_DESIGN_REF.length));
  return m ? m[1]!.toLowerCase() : null;
}
