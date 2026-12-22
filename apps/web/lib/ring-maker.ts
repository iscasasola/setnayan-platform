/**
 * 💍 THE RING MAKER — the jeweller's library (set ONCE per shop on Shop › Specialized tools › Ring Maker), the design's
 * words, and the quote it opens with (specs RING_MAKER_PLAN_2026-12-12 §3 · §6 · §7; owner 21 Dec 2026: *"make ring
 * maker and other makers live"*).
 *
 *   · `RingShopOptions` — what the jeweller offers (metals with their purity and per-gram price and the date it was
 *     set, stones per carat, side stones each, labour per setting, finishes, engraving, resizing) and the size scale
 *     their shop uses. One jsonb row per shop (`vendor_ring_makers.options`), checked by `sanitizeRingShopOptions`,
 *     which refuses and never repairs.
 *   · 💰 NO PESO AMOUNT IS WRITTEN HERE. Every price is the jeweller's own figure; a fresh library has none, and a line
 *     with no price says "not priced" (plan §7). Densities and the carat factor are physics, not prices, and every
 *     number made from them says "est.".
 *   · The couple never sees a cost (plan §3, like the gown): the design message and both faces of its card carry none.
 *     `ringQuoteOf` is built on the server for the jeweller's Make a quote only.
 *   · 📏 Size: the inside circumference in mm is stored. The size NUMBER comes from the scale the jeweller picks: ISO
 *     8653 (the size number IS the inside circumference in mm, by the standard's own definition) or the jeweller's own
 *     chart (their label beside each mm). No default and no invented table (plan §6, owner 12 Dec).
 *
 * Pure: no React, no database.
 */
import { formatCentavosPhp } from '@/lib/vendor-packages';
import { PLANNED_MAKER_SERVICES } from '@/lib/makers';
import {
  RING_FINISHES,
  RING_GEMS,
  RING_METALS,
  RING_PROFILES,
  RING_ROWS,
  RING_SETTINGS,
  RING_SHAPES,
  describeRingPiece,
  f1,
  finishLabel,
  finishOf,
  fingerOrder,
  gemLabel,
  handName,
  metalLabel,
  metalOf,
  pieceName,
  settingLabel,
  stackOf,
  stoneDims,
  wearersOf,
  type RingConfig,
  type RingFinish,
  type RingGem,
  type RingMetal,
  type RingOffer,
  type RingPiece,
  type RingProfile,
  type RingRow,
  type RingSetting,
  type RingShape,
} from '@/lib/ring-config';
import {
  EAR_BACKS,
  EAR_STYLES,
  HEAD_BASES,
  HEAD_MOTIFS,
  HEAD_WEARERS,
  JEWEL_KINDS,
  NECK_CHAINS,
  NECK_CLASPS,
  earBacksFor,
  earStyleLabel,
  type EarBack,
  type EarStyle,
  type HeadBase,
  type HeadMotif,
  type HeadWearer,
  jewelKindLabel,
  type JewelKind,
  type JewelOffer,
  type NeckChain,
  type NeckClasp,
} from '@/lib/jewel-config';

/**
 * The jewellery kinds — the shops the Ring Maker is for (owner 2026-12-01, specs DECISION_LOG "WHICH SUPPLIER SERVICES
 * EACH MAKER IS FOR"; read from `PLANNED_MAKER_SERVICES.jewellery` in lib/makers.ts, the one ruled list, pinned by test). Rings only
 * in V1 (plan §11.4); the headpiece and tiara shops are on the list because the same tool will carry them later.
 */
export const JEWELLERY_KINDS: ReadonlySet<string> = new Set(PLANNED_MAKER_SERVICES.jewellery);
export function isJewelleryKind(kind: string | null | undefined): boolean {
  return typeof kind === 'string' && JEWELLERY_KINDS.has(kind);
}

export type ShopRingCard = { id: string; name: string };
export type ShopRingCardRow = { vendor_service_id: string; title: string | null; category: string | null };
export function shopRingCardsOf(rows: readonly ShopRingCardRow[]): ShopRingCard[] {
  return rows.filter((r) => isJewelleryKind(r.category)).map((r) => ({ id: r.vendor_service_id, name: r.title?.trim() || 'Ring' }));
}

export const RING_OPTIONS_VERSION = 1;
export const RING_OPTIONS_MAX_BYTES = 16_384;
export const RING_RULES_MAX = 300;
export const RING_CHART_MAX = 60;
/** Bounds a typo only — it prices nothing. */
const PRICE_MAX_CENTAVOS = 1_000_000_000;

/**
 * The metal purities a jeweller can name, with each alloy's density (g/cm³) for the weight estimate. Published typical
 * densities; a real alloy varies a little by mix, which is why every weight says "est.".
 */
export const RING_PURITIES = [
  { id: '10k', label: '10k', density: 11.6 },
  { id: '14k', label: '14k', density: 13.4 },
  { id: '18k', label: '18k', density: 15.6 },
  { id: '22k', label: '22k', density: 17.8 },
  { id: 'pt950', label: 'Platinum 950', density: 20.7 },
  { id: 'ag925', label: 'Silver 925', density: 10.4 },
] as const;
export type RingPurity = (typeof RING_PURITIES)[number]['id'];
export const purityOf = (id: RingPurity) => RING_PURITIES.find((p) => p.id === id) ?? RING_PURITIES[2];

/** A price the jeweller typed, or null = "not priced" (never zero by default). */
export type RingPrice = number | null;

export type RingShopMetal = { id: RingMetal; purity: RingPurity; perGramCentavos: RingPrice; /** YYYY-MM-DD the per-gram price was set */ pricedOn: string | null };
export type RingSizeScale = { kind: 'iso' } | { kind: 'own'; name: string; rows: { label: string; mm: number }[] };

export type RingShopOptions = {
  v: typeof RING_OPTIONS_VERSION;
  metals: RingShopMetal[];
  finishes: { id: RingFinish; extraCentavos: RingPrice }[];
  gems: { id: RingGem; perCaratCentavos: RingPrice }[];
  /** Each small stone in a row, a halo or a tip. */
  sideStoneCentavos: RingPrice;
  shapes: RingShape[];
  settings: { id: RingSetting; labourCentavos: RingPrice }[];
  profiles: RingProfile[];
  /** The stone rows offered on a band ("None" is always there). */
  rows: Exclude<RingRow, 'none'>[];
  /** Making one band. */
  bandLabourCentavos: RingPrice;
  /** null = no engraving. */
  engraving: { centavos: RingPrice } | null;
  /** Resizing later — said on the build sheet, never added to the quote. */
  resizeCentavos: RingPrice;
  /** null = not chosen yet: sizes show in mm only. */
  sizeScale: RingSizeScale | null;
  /** The jeweller's own house rules (allowances, e.g. a wide band sized up). Words only; no number is built in. */
  houseRules: string;
  /** The maker branding's floor logo (lib/maker-brand.ts). */
  floorLogo?: boolean;
  /**
   * 💎 V2 (owner 22 Dec 2026, "keep building the next versions of the makers"): the pieces the shop makes. Absent = rings
   * only — every library saved before V2 reads exactly as before.
   */
  pieces?: JewelKind[];
  /** Earrings: the styles made, each with the jeweller's own labour for making a pair, and the backs offered. */
  earrings?: { styles: { id: EarStyle; labourCentavos: RingPrice }[]; backs: EarBack[] };
  /**
   * Necklaces (V2 step 2): the chains made, each with the jeweller's labour for making the chain (its metal is priced
   * by weight like a ring's); the clasps, each with its own price; and pendants — null = no pendants, else the labour
   * for the pendant's bail and finishing (its stone and setting are priced from the lists the rings use).
   */
  necklaces?: { chains: { id: NeckChain; labourCentavos: RingPrice }[]; clasps: { id: NeckClasp; centavos: RingPrice }[]; pendant: { labourCentavos: RingPrice } | null };
  /**
   * Headpieces (V2 step 3): the bases made (tiara, headband, comb), each with the jeweller's labour; the metal motifs,
   * each with its own labour; pearls (null = none, else a price for each pearl); and who they make them for. The small
   * stones are priced from the rings' small-stone price, the metal by weight.
   */
  headpieces?: { bases: { id: HeadBase; labourCentavos: RingPrice }[]; motifs: { id: HeadMotif; labourCentavos: RingPrice }[]; pearl: { centavos: RingPrice } | null; wearers: HeadWearer[] };
};

/** The pieces a library makes (a library saved before V2 makes rings only). */
export const piecesOf = (o: Pick<RingShopOptions, 'pieces'>): JewelKind[] => o.pieces ?? ['ring'];

/** A fresh Ring Maker: everything the 3D can make, nothing priced, no size scale (the jeweller chooses). */
export function ringShopTemplate(): RingShopOptions {
  return {
    v: RING_OPTIONS_VERSION,
    metals: RING_METALS.map((m) => ({ id: m.id, purity: '18k', perGramCentavos: null, pricedOn: null })),
    finishes: RING_FINISHES.map((f) => ({ id: f.id, extraCentavos: null })),
    gems: RING_GEMS.map((g) => ({ id: g.id, perCaratCentavos: null })),
    sideStoneCentavos: null,
    shapes: RING_SHAPES.map((s) => s.id),
    settings: RING_SETTINGS.map((s) => ({ id: s.id, labourCentavos: null })),
    profiles: RING_PROFILES.map((p) => p.id),
    rows: ['pave', 'channel', 'half', 'full'],
    bandLabourCentavos: null,
    engraving: { centavos: null },
    resizeCentavos: null,
    sizeScale: null,
    houseRules: '',
    pieces: ['ring'],
    earrings: { styles: EAR_STYLES.map((s) => ({ id: s.id, labourCentavos: null })), backs: EAR_BACKS.map((b) => b.id) },
    necklaces: { chains: NECK_CHAINS.map((c) => ({ id: c.id, labourCentavos: null })), clasps: NECK_CLASPS.map((c) => ({ id: c.id, centavos: null })), pendant: { labourCentavos: null } },
    headpieces: { bases: HEAD_BASES.map((b) => ({ id: b.id, labourCentavos: null })), motifs: HEAD_MOTIFS.map((m) => ({ id: m.id, labourCentavos: null })), pearl: { centavos: null }, wearers: HEAD_WEARERS.map((w) => w.id) },
  };
}

export type RingOptionsRefusal = { ok: false; problem: string };
const isPrice = (v: unknown): v is RingPrice => v === null || (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= PRICE_MAX_CENTAVOS);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const cleanWords = (raw: string, max: number) => raw.replace(/[\r\n]+/g, ' ').replace(/·/g, '-').replace(/\s+/g, ' ').trim().slice(0, max);

/** The server's check on a jeweller's library — every refusal is a sentence the jeweller reads. */
export function sanitizeRingShopOptions(input: unknown): { ok: true; options: RingShopOptions } | RingOptionsRefusal {
  const no = (problem: string): RingOptionsRefusal => ({ ok: false, problem });
  try {
    if (JSON.stringify(input ?? null).length > RING_OPTIONS_MAX_BYTES) return no('This library is too large to save.');
  } catch {
    return no('This library could not be read.');
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return no('This library could not be read.');
  const r = input as Record<string, unknown>;
  if (r.v !== RING_OPTIONS_VERSION) return no('This library is from an older Ring Maker. Reload the page.');
  const known = <T extends string>(list: readonly { id: string }[], v: unknown): v is T => typeof v === 'string' && list.some((x) => x.id === v);
  const uniq = (xs: string[]) => new Set(xs).size === xs.length;

  if (!Array.isArray(r.metals) || r.metals.length < 1) return no('Offer at least one metal.');
  const metals: RingShopMetal[] = [];
  for (const x of r.metals as unknown[]) {
    const m = (x ?? {}) as Record<string, unknown>;
    if (!known<RingMetal>(RING_METALS, m.id) || !known<RingPurity>(RING_PURITIES, m.purity)) return no('A metal could not be read.');
    if (!isPrice(m.perGramCentavos)) return no('A metal price can’t go below ₱0.');
    if (m.pricedOn !== null && (typeof m.pricedOn !== 'string' || !ISO_DAY.test(m.pricedOn))) return no('A metal price date could not be read.');
    if (m.perGramCentavos !== null && m.pricedOn === null) return no(`Say the date the ${metalLabel(m.id).toLowerCase()} price was set. Metal prices change often.`);
    metals.push({ id: m.id, purity: m.purity, perGramCentavos: m.perGramCentavos, pricedOn: m.perGramCentavos === null ? null : (m.pricedOn as string) });
  }
  if (!uniq(metals.map((m) => m.id))) return no('A metal is listed twice.');

  const priced = <T extends string, K extends string>(name: string, v: unknown, list: readonly { id: string }[], key: K, min = 1): ({ id: T } & Record<K, RingPrice>)[] | string => {
    if (!Array.isArray(v) || v.length < min) return `Offer at least one ${name}.`;
    const out: ({ id: T } & Record<K, RingPrice>)[] = [];
    for (const x of v as unknown[]) {
      const y = (x ?? {}) as Record<string, unknown>;
      if (!known<T>(list, y.id)) return `A ${name} could not be read.`;
      if (!isPrice(y[key])) return `A ${name} price can’t go below ₱0.`;
      out.push({ id: y.id, [key]: y[key] } as { id: T } & Record<K, RingPrice>);
    }
    if (!uniq(out.map((o) => o.id))) return `A ${name} is listed twice.`;
    return out;
  };
  const finishes = priced<RingFinish, 'extraCentavos'>('finish', r.finishes, RING_FINISHES, 'extraCentavos');
  if (typeof finishes === 'string') return no(finishes);
  const gems = priced<RingGem, 'perCaratCentavos'>('stone', r.gems, RING_GEMS, 'perCaratCentavos');
  if (typeof gems === 'string') return no(gems);
  const settings = priced<RingSetting, 'labourCentavos'>('setting', r.settings, RING_SETTINGS, 'labourCentavos');
  if (typeof settings === 'string') return no(settings);
  const plain = <T extends string>(name: string, v: unknown, list: readonly { id: string }[], min: number): T[] | string => {
    if (!Array.isArray(v) || v.length < min) return `Offer at least one ${name}.`;
    if (!(v as unknown[]).every((x) => known<T>(list, x)) || !uniq(v as string[])) return `The ${name}s could not be read.`;
    return v as T[];
  };
  const shapes = plain<RingShape>('stone shape', r.shapes, RING_SHAPES, 1);
  if (typeof shapes === 'string') return no(shapes);
  const profiles = plain<RingProfile>('band shape', r.profiles, RING_PROFILES, 1);
  if (typeof profiles === 'string') return no(profiles);
  const rows = plain<Exclude<RingRow, 'none'>>('stone row', r.rows, RING_ROWS.filter((x) => x.id !== 'none'), 0);
  if (typeof rows === 'string') return no(rows);
  for (const k of ['sideStoneCentavos', 'bandLabourCentavos', 'resizeCentavos'] as const) if (!isPrice(r[k])) return no('A price can’t go below ₱0.');
  let engraving: RingShopOptions['engraving'] = null;
  if (r.engraving != null) {
    const e = r.engraving as Record<string, unknown>;
    if (!isPrice(e.centavos)) return no('The engraving price can’t go below ₱0.');
    engraving = { centavos: e.centavos };
  }
  let sizeScale: RingSizeScale | null = null;
  if (r.sizeScale != null) {
    const s = r.sizeScale as Record<string, unknown>;
    if (s.kind === 'iso') sizeScale = { kind: 'iso' };
    else if (s.kind === 'own') {
      if (typeof s.name !== 'string' || !Array.isArray(s.rows)) return no('Your size chart could not be read.');
      const name = cleanWords(s.name, 40);
      if (!name) return no('Name your size chart (the scale your shop uses).');
      const out: { label: string; mm: number }[] = [];
      for (const x of s.rows as unknown[]) {
        const y = (x ?? {}) as Record<string, unknown>;
        if (typeof y.label !== 'string' || typeof y.mm !== 'number' || !Number.isFinite(y.mm)) return no('A size on your chart could not be read.');
        const label = cleanWords(y.label, 12);
        if (!label) return no('Every size on your chart needs its label.');
        if (y.mm < 40 || y.mm > 76) return no('Each size is 40 to 76 mm round the inside.');
        out.push({ label, mm: Math.round(y.mm * 10) / 10 });
      }
      if (out.length < 2) return no('Your size chart needs at least two sizes.');
      if (out.length > RING_CHART_MAX) return no(`Up to ${RING_CHART_MAX} sizes on a chart.`);
      out.sort((a, b) => a.mm - b.mm);
      if (!uniq(out.map((o) => o.label.toLowerCase())) || !uniq(out.map((o) => String(o.mm)))) return no('A size is on your chart twice.');
      sizeScale = { kind: 'own', name, rows: out };
    } else return no('Your size scale could not be read.');
  }
  if (typeof r.houseRules !== 'string') return no('Your house rules could not be read.');
  if (r.floorLogo !== undefined && typeof r.floorLogo !== 'boolean') return no('This library could not be read.');
  // 💎 V2: the pieces the shop makes, and the earrings' own list. Both optional: absent = rings only, as before.
  let pieces: JewelKind[] | undefined;
  if (r.pieces !== undefined) {
    const p = plain<JewelKind>('piece', r.pieces, JEWEL_KINDS, 1);
    if (typeof p === 'string') return no(p === 'Offer at least one piece.' ? 'Tick at least one piece you make.' : 'The pieces you make could not be read.');
    pieces = JEWEL_KINDS.map((k) => k.id).filter((k) => p.includes(k));
  }
  let earrings: RingShopOptions['earrings'];
  if (r.earrings !== undefined) {
    const e = (r.earrings ?? {}) as Record<string, unknown>;
    const styles = priced<EarStyle, 'labourCentavos'>('earring style', e.styles, EAR_STYLES, 'labourCentavos', 0);
    if (typeof styles === 'string') return no(styles);
    const backs = plain<EarBack>('earring back', e.backs, EAR_BACKS, 0);
    if (typeof backs === 'string') return no(backs);
    earrings = { styles, backs };
  }
  let necklaces: RingShopOptions['necklaces'];
  if (r.necklaces !== undefined) {
    const n = (r.necklaces ?? {}) as Record<string, unknown>;
    const chains = priced<NeckChain, 'labourCentavos'>('chain', n.chains, NECK_CHAINS, 'labourCentavos', 0);
    if (typeof chains === 'string') return no(chains);
    const clasps = priced<NeckClasp, 'centavos'>('clasp', n.clasps, NECK_CLASPS, 'centavos', 0);
    if (typeof clasps === 'string') return no(clasps);
    let pendant: { labourCentavos: RingPrice } | null = null;
    if (n.pendant !== null) {
      const pl = (n.pendant ?? {}) as Record<string, unknown>;
      if (!isPrice(pl.labourCentavos)) return no('Your pendant price could not be read.');
      pendant = { labourCentavos: pl.labourCentavos };
    }
    necklaces = { chains, clasps, pendant };
  }
  let headpieces: RingShopOptions['headpieces'];
  if (r.headpieces !== undefined) {
    const h = (r.headpieces ?? {}) as Record<string, unknown>;
    const bases = priced<HeadBase, 'labourCentavos'>('headpiece', h.bases, HEAD_BASES, 'labourCentavos', 0);
    if (typeof bases === 'string') return no(bases);
    const motifs = priced<HeadMotif, 'labourCentavos'>('motif', h.motifs, HEAD_MOTIFS, 'labourCentavos', 0);
    if (typeof motifs === 'string') return no(motifs);
    const wearers = plain<HeadWearer>('wearer', h.wearers, HEAD_WEARERS, 0);
    if (typeof wearers === 'string') return no(wearers);
    let pearl: { centavos: RingPrice } | null = null;
    if (h.pearl !== null) {
      const pl = (h.pearl ?? {}) as Record<string, unknown>;
      if (!isPrice(pl.centavos)) return no('Your pearl price could not be read.');
      pearl = { centavos: pl.centavos };
    }
    headpieces = { bases, motifs, pearl, wearers };
  }
  if (pieces?.includes('headpiece')) {
    if (!headpieces || headpieces.bases.length < 1) return no('Tick at least one headpiece you make.');
    if (headpieces.motifs.length < 1) return no('Offer at least one motif.');
    if (headpieces.wearers.length < 1) return no('Say who your headpieces are for.');
  }
  if (pieces?.includes('necklace')) {
    if (!necklaces || necklaces.chains.length < 1) return no('Tick at least one chain you make.');
    if (necklaces.clasps.length < 1) return no('Offer at least one clasp.');
  }
  if (pieces?.includes('earrings')) {
    const ear = earrings;
    if (!ear || ear.styles.length < 1) return no('Tick at least one earring style you make.');
    for (const s of ear.styles) if (!earBacksFor(s.id).some((b) => ear.backs.includes(b))) return no(`Offer a back for your ${earStyleLabel(s.id).toLowerCase()}.`);
  }
  return {
    ok: true,
    options: {
      v: RING_OPTIONS_VERSION,
      metals,
      finishes,
      gems,
      sideStoneCentavos: r.sideStoneCentavos as RingPrice,
      shapes,
      settings,
      profiles,
      rows,
      bandLabourCentavos: r.bandLabourCentavos as RingPrice,
      engraving,
      resizeCentavos: r.resizeCentavos as RingPrice,
      sizeScale,
      houseRules: r.houseRules.replace(/\r/g, '').trim().slice(0, RING_RULES_MAX),
      ...(r.floorLogo === false ? { floorLogo: false } : {}),
      ...(pieces ? { pieces } : {}),
      ...(earrings ? { earrings } : {}),
      ...(necklaces ? { necklaces } : {}),
      ...(headpieces ? { headpieces } : {}),
    },
  };
}

/** The library as the ids a couple may pick. */
export function ringOfferOf(o: RingShopOptions): RingOffer {
  return {
    metals: o.metals.map((m) => m.id),
    finishes: o.finishes.map((f) => f.id),
    gems: o.gems.map((g) => g.id),
    shapes: o.shapes,
    settings: o.settings.map((s) => s.id),
    profiles: o.profiles,
    rows: ['none', ...o.rows],
    engraving: o.engraving !== null,
  };
}

/** 💎 The library as the ids a couple may pick, rings and the other pieces it makes (V2). */
export function jewelOfferOf(o: RingShopOptions): JewelOffer {
  const pieces = piecesOf(o);
  const ear = pieces.includes('earrings') ? o.earrings : undefined;
  const neck = pieces.includes('necklace') ? o.necklaces : undefined;
  const head = pieces.includes('headpiece') ? o.headpieces : undefined;
  return {
    ...ringOfferOf(o),
    pieces,
    earStyles: ear?.styles.map((s) => s.id) ?? [],
    earBacks: ear?.backs ?? [],
    neckChains: neck?.chains.map((c) => c.id) ?? [],
    neckClasps: neck?.clasps.map((c) => c.id) ?? [],
    pendants: !!neck?.pendant,
    headBases: head?.bases.map((b) => b.id) ?? [],
    headMotifs: head?.motifs.map((m) => m.id) ?? [],
    pearls: !!head?.pearl,
    headWearers: head?.wearers ?? [],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Size labels (plan §6)
// ─────────────────────────────────────────────────────────────────────────────

/** The size in the jeweller's own scale, or null when they chose none (or their chart has nothing within 0.75 mm). */
export function ringSizeLabel(scale: RingSizeScale | null, mm: number | null): string | null {
  if (mm == null || !scale) return null;
  if (scale.kind === 'iso') return `ISO ${Math.round(mm)}`;
  let best: { label: string; mm: number } | null = null;
  for (const r of scale.rows) if (!best || Math.abs(r.mm - mm) < Math.abs(best.mm - mm)) best = r;
  return best && Math.abs(best.mm - mm) <= 0.75 ? `${scale.name} ${best.label}` : null;
}

export function ringSizeWords(scale: RingSizeScale | null, mm: number | null): string {
  if (mm == null) return 'to confirm';
  const label = ringSizeLabel(scale, mm);
  return `${f1(mm)} mm round the inside${label ? ` · ${label}` : ''}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Weight and stones, estimated (plan §7) — from the band's own profile, the 3D's numbers
// ─────────────────────────────────────────────────────────────────────────────

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** The band's outer height at u ∈ [-1, 1] across its width (the 3D's `outerT`). */
export function bandOuter(profile: RingProfile, thick: number, u: number): number {
  const a = Math.abs(u);
  if (profile === 'flat') return thick * (1 - 0.1 * ss(0.78, 1, a));
  if (profile === 'knife') return thick * (0.42 + 0.58 * (1 - Math.pow(a, 1.15)));
  const c = profile === 'comfort';
  return thick * ((c ? 0.5 : 0.4) + (c ? 0.5 : 0.6) * Math.sqrt(Math.max(0, 1 - 0.97 * u * u)));
}
const bandInner = (profile: RingProfile, thick: number, u: number) => (profile === 'comfort' ? 0.2 * thick * u * u : 0);

/** The band's metal, est. grams: its cross-section swept round the inside circumference (the head not counted). */
export function bandGramsEst(p: Pick<RingPiece, 'profile' | 'width' | 'thick'>, insideMm: number, density: number): number {
  const K = 64;
  let area = 0;
  let moment = 0;
  for (let k = 0; k < K; k++) {
    const u0 = -1 + (2 * k) / K;
    const u1 = u0 + 2 / K;
    const um = (u0 + u1) / 2;
    const h = bandOuter(p.profile, p.thick, um) - bandInner(p.profile, p.thick, um);
    const dx = (p.width / 2) * (u1 - u0);
    area += h * dx;
    moment += h * dx * (bandInner(p.profile, p.thick, um) + h / 2);
  }
  const R = insideMm / (2 * Math.PI);
  const ybar = area > 0 ? moment / area : 0;
  const mm3 = area * 2 * Math.PI * (R + ybar);
  return (mm3 / 1000) * density;
}

/** About how many small stones a row holds (the 3D's spacing; always shown as "about"). */
export function rowStoneCount(p: Pick<RingPiece, 'row' | 'width' | 'profile' | 'thick'>, insideMm: number): number {
  if (p.row === 'none') return 0;
  const R = insideMm / (2 * Math.PI) + bandOuter(p.profile, p.thick, 0);
  const ds = Math.min(1.9, Math.max(1, p.width * 0.62));
  const dth = (ds * (p.row === 'channel' ? 1 : 1.1)) / R;
  const span = p.row === 'full' ? Math.PI : p.row === 'half' ? Math.PI / 2 : (66 * Math.PI) / 180;
  const n = Math.floor(span / dth);
  return p.row === 'full' ? 2 * n : 2 * n + 1;
}

/** Halo and three-stone heads carry small stones of their own (about; the 3D draws them from the outline). */
function headSmallStones(p: RingPiece): number {
  if (p.role !== 'eng') return 0;
  const d = stoneDims(p);
  if (p.setting === 'halo') return Math.max(12, Math.round((Math.PI * (d.L + d.W)) / 2 / 1.25));
  return 0;
}
const tipStones = (p: RingPiece) => (p.role === 'eng' || p.tip === 'none' ? 0 : 1 + 4);

// ─────────────────────────────────────────────────────────────────────────────
// The design's words — what the card and the message show (never a cost)
// ─────────────────────────────────────────────────────────────────────────────

export type RingDesignRow = { label: string; words: string };
export type RingDesign = {
  title: string;
  rows: RingDesignRow[];
  /** "size to confirm" on the card when any hand's size is not set. */
  sizeToConfirm: boolean;
};

export function ringDesignTitle(c: RingConfig): string {
  const n = c.pieces.length;
  const what = n === 1 ? (c.pieces[0]!.role === 'eng' ? 'Engagement ring' : 'Band') : `${n}-piece set`;
  return `${what} · ${metalLabel(c.metal).toLowerCase()}, ${finishLabel(c.finish).toLowerCase()}`;
}

export function ringDesignOf(c: RingConfig, scale: RingSizeScale | null): RingDesign {
  const rows: RingDesignRow[] = [];
  for (const p of c.pieces) {
    const line = describeRingPiece(c, p);
    const at = line.indexOf(': ');
    rows.push({ label: pieceName(p), words: at >= 0 ? line.slice(at + 2) : line });
  }
  rows.push({ label: 'Metal', words: `${metalLabel(c.metal)} · ${finishLabel(c.finish).toLowerCase()}` });
  if (c.pieces.some((p) => p.role === 'eng' || p.row !== 'none' || p.tip !== 'none')) rows.push({ label: 'Stones', words: gemLabel(c.gem) });
  const ws = wearersOf(c);
  for (const w of ws) {
    if (stackOf(c, w).length > 1) rows.push({ label: ws.length > 1 ? `${handName(w)} order` : 'Order', words: `${fingerOrder(c, w).join(' → ')} (fingertip first)` });
  }
  for (const w of ws) rows.push({ label: ws.length > 1 ? `${handName(w)} size` : 'Size', words: ringSizeWords(scale, c.who[w].size) });
  if (c.engrave.text) {
    const on = c.pieces.find((p) => p.id === (c.engrave.pid ?? c.pieces[0]!.id));
    rows.push({ label: 'Engraving', words: `“${c.engrave.text}”${on && c.pieces.length > 1 ? ` inside the ${pieceName(on).toLowerCase()}` : ''}` });
  }
  if (c.notes) rows.push({ label: 'Notes', words: c.notes.replace(/[\r\n]+/g, ' ') });
  return { title: ringDesignTitle(c), rows, sizeToConfirm: ws.some((w) => c.who[w].size == null) };
}

// ─────────────────────────────────────────────────────────────────────────────
// The jeweller's quote and build sheet — from THEIR library only (plan §7)
// ─────────────────────────────────────────────────────────────────────────────

export type RingQuoteLine = { label: string; centavos: number };
export type RingSheetPiece = {
  name: string;
  hand: string;
  words: string;
  profile: string;
  widthMm: number;
  thickMm: number;
  insideMm: number | null;
  sizeLabel: string | null;
  finish: string;
  metal: string;
  setting: string | null;
  stones: string[];
  gramsEst: number;
};
export type RingQuote = {
  /** Priced lines (each > ₱0), in the jeweller's own prices. */
  lines: RingQuoteLine[];
  /** What has no price in the library: said, never guessed. */
  notPriced: string[];
  totalCentavos: number;
  /** The dates the metal prices were set, said on the quote ("Metal prices of 12 Dec 2026"). */
  metalDates: string[];
  pieces: RingSheetPiece[];
  order: string[];
  engraving: string | null;
  resize: string | null;
  houseRules: string;
  note: string;
};

export const dayWords = (iso: string) => new Intl.DateTimeFormat('en-PH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${iso}T00:00:00Z`));

export function ringQuoteOf(o: RingShopOptions, c: RingConfig): RingQuote {
  const lines: RingQuoteLine[] = [];
  const notPriced: string[] = [];
  const dates = new Set<string>();
  const price = (label: string, centavos: number | null) => {
    if (centavos == null) notPriced.push(label);
    else if (centavos > 0) lines.push({ label: label.slice(0, 160), centavos: Math.round(centavos) });
  };
  const pieces: RingSheetPiece[] = [];
  const many = c.pieces.length > 1;
  for (const p of c.pieces) {
    const name = pieceName(p);
    const tag = many ? `${name} · ` : '';
    const inside = c.who[p.w].size == null ? null : c.who[p.w].size! + p.dsize;
    const mId = metalOf(c, p);
    const m = o.metals.find((x) => x.id === mId);
    const pur = m ? purityOf(m.purity) : purityOf('18k');
    const grams = bandGramsEst(p, inside ?? (p.w === 'a' ? 54 : 62), pur.density) * (p.role === 'enhancer' ? 2 : 1);
    const metalWords = `${pur.label} ${metalLabel(mId).toLowerCase()}`;
    if (m?.pricedOn) dates.add(m.pricedOn);
    price(`${tag}Band metal · ${metalWords} · ${grams.toFixed(1)} g est.${inside == null ? ' (size to confirm)' : ''}`, m?.perGramCentavos == null ? null : m.perGramCentavos * grams);
    price(`${tag}Making the band`, o.bandLabourCentavos);
    const fin = finishOf(c, p);
    const f = o.finishes.find((x) => x.id === fin);
    if (fin !== 'polished') price(`${tag}${finishLabel(fin)} finish`, f?.extraCentavos ?? null);
    const stones: string[] = [];
    if (p.role === 'eng') {
      const d = stoneDims(p);
      const g = o.gems.find((x) => x.id === c.gem);
      stones.push(`Centre: ${gemLabel(c.gem).toLowerCase()} ${p.shape} ${f1(d.L)} × ${f1(d.W)} mm (${d.ct.toFixed(2)} ct est.)`);
      price(`${tag}Centre ${gemLabel(c.gem).toLowerCase()} · ${d.ct.toFixed(2)} ct est.`, g?.perCaratCentavos == null ? null : g.perCaratCentavos * d.ct);
      const s = o.settings.find((x) => x.id === p.setting);
      price(`${tag}${settingLabel(p.setting)} setting`, s?.labourCentavos ?? null);
      if (p.setting === 'three') stones.push('Side stones: 2 round, beside the centre');
    }
    const small = rowStoneCount(p, inside ?? 54) * (p.role === 'enhancer' ? 2 : 1) + headSmallStones(p) + tipStones(p) * (p.role === 'enhancer' ? 2 : 1);
    if (p.row !== 'none') stones.push(`Row: ${p.row}, about ${rowStoneCount(p, inside ?? 54) * (p.role === 'enhancer' ? 2 : 1)} stones`);
    if (headSmallStones(p)) stones.push(`Halo: about ${headSmallStones(p)} stones`);
    if (tipStones(p)) stones.push(`Tip: one ${p.tip} with 4 small stones${p.role === 'enhancer' ? ', each side' : ''}`);
    if (small > 0) price(`${tag}Small stones · about ${small}`, o.sideStoneCentavos == null ? null : o.sideStoneCentavos * small);
    pieces.push({
      name,
      hand: handName(p.w),
      words: describeRingPiece(c, p),
      profile: p.profile,
      widthMm: p.width,
      thickMm: p.thick,
      insideMm: inside,
      sizeLabel: ringSizeLabel(o.sizeScale, inside),
      finish: finishLabel(fin),
      metal: metalWords,
      setting: p.role === 'eng' ? `${settingLabel(p.setting)}${p.setting !== 'bezel' ? `, ${p.prongs} prongs` : ''}, ${p.height}` : null,
      stones,
      gramsEst: grams,
    });
  }
  let engraving: string | null = null;
  if (c.engrave.text) {
    const on = c.pieces.find((p) => p.id === (c.engrave.pid ?? c.pieces[0]!.id));
    engraving = `“${c.engrave.text}” inside the ${on ? pieceName(on).toLowerCase() : 'ring'}`;
    price('Engraving', o.engraving?.centavos ?? null);
  }
  const order = wearersOf(c).map((w) => `${handName(w)}: ${fingerOrder(c, w).join(' → ')} (fingertip first)`);
  const metalDates = [...dates].sort().map(dayWords);
  const resize = o.resizeCentavos == null ? null : `Resizing later: ${formatCentavosPhp(o.resizeCentavos)} a piece${c.pieces.some((p) => p.row === 'full') ? ' (an eternity row may not resize)' : ''}`;
  const totalCentavos = lines.reduce((a, l) => a + l.centavos, 0);
  const note = [
    ringDesignTitle(c),
    ...c.pieces.map((p) => describeRingPiece(c, p)),
    metalDates.length ? `Metal prices of ${metalDates.join(', ')}.` : null,
    notPriced.length ? `Not priced: ${notPriced.join('; ')}.` : null,
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 500);
  return { lines, notPriced, totalCentavos, metalDates, pieces, order, engraving, resize, houseRules: o.houseRules, note };
}

// ─────────────────────────────────────────────────────────────────────────────
// The chat messages — the whole message IS the design; it names its stored row last
// ─────────────────────────────────────────────────────────────────────────────

/** The head of a design message — the SAME words as `RING_DESIGN_HEAD_WORDS` (lib/chat-card-lines.ts, pinned by test). */
export const RING_DESIGN_HEAD = '💍 Ring design · ';
/**
 * 💎 The head of a design for any other piece (earrings, V2) — the SAME words as `JEWEL_DESIGN_HEAD_WORDS`
 * (lib/chat-card-lines.ts, pinned by test). It draws the same card; the stored row says which piece it is.
 */
export const JEWEL_DESIGN_HEAD = '💍 Jewellery design · ';
/** The jeweller's invite — starts with `RING_INVITE_WORDS` (lib/chat-card-lines.ts, pinned by test). */
export const RING_INVITE_BODY = '💍 Design your rings with us. The set, the stones, the metal and the fit, in 3D. We’ll quote from your design.';
/**
 * 💎 The invite of a jeweller who makes more than rings (V2) — starts with `JEWEL_INVITE_WORDS` (lib/chat-card-lines.ts,
 * pinned by test). A rings-only shop keeps `RING_INVITE_BODY` word for word; invites already in chats read as before.
 */
export const JEWEL_INVITE_BODY = '💍 Design your jewellery with us. The pieces, the stones, the metal and the fit, in 3D. We’ll quote from your design.';
/** The invite the shop's ＋ posts, by what it makes. */
export const ringInviteBodyFor = (pieces: readonly JewelKind[]): string => (makesMoreThanRings(pieces) ? JEWEL_INVITE_BODY : RING_INVITE_BODY);
export const RING_DESIGN_REF = 'Design ref: ';
export const RING_DESIGN_PRICED_IN_CHAT = 'The jeweller prices this design in the chat.';
export const RING_DESIGN_NOT_SENT = 'Your design didn’t go into the chat. It is kept here, so send it again.';

/** The one message a sent design posts. Never a price (plan §3: the couple sees no costs). */
export function formatRingDesignBlock(d: RingDesign, designId: string, head: typeof RING_DESIGN_HEAD | typeof JEWEL_DESIGN_HEAD = RING_DESIGN_HEAD): string {
  return [`${head}${d.title}`, ...d.rows.map((r) => `${r.label}: ${r.words}`), RING_DESIGN_PRICED_IN_CHAT, `${RING_DESIGN_REF}${designId}`].join('\n');
}

/** The stored row a design message names, or null. */
export function ringDesignRefOf(body: string | null | undefined): string | null {
  const text = body ?? '';
  if (!text.startsWith(RING_DESIGN_HEAD) && !text.startsWith(JEWEL_DESIGN_HEAD)) return null;
  const at = text.lastIndexOf(RING_DESIGN_REF);
  if (at < 0) return null;
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*$/i.exec(text.slice(at + RING_DESIGN_REF.length));
  return m ? m[1]!.toLowerCase() : null;
}

/** The card's words (pinned: the card draws these, never its own). */
/**
 * The jeweller's Make a quote prefill: the one jewellery card when the shop has exactly one, the quote's total as the
 * offer, and its priced lines after the first as the extras (the first — the lead piece — rides the card's own line,
 * so no line is ever drawn at ₱0 and the offer is never below the extras).
 */
export function ringQuotePrefill(quote: Pick<RingQuote, 'lines' | 'totalCentavos' | 'note'>, cards: readonly ShopRingCard[]): { picked: string[]; offerCentavos: number; note: string; lines: RingQuoteLine[] } {
  return {
    picked: cards.length === 1 ? [cards[0]!.id] : [],
    offerCentavos: quote.totalCentavos,
    note: quote.note,
    lines: quote.lines.slice(1),
  };
}

export const RING_CARD_WORDS = {
  shopTitle: 'Ring design',
  coupleTitle: 'Your ring design',
  sent: 'Sent',
  fresh: 'New',
  replaced: 'Replaced',
  coupleReplaced: 'You sent a newer design below. This one is kept for the record.',
  shopReplaced: 'They sent a newer design below. Quote from that one.',
  coupleAsk: RING_DESIGN_PRICED_IN_CHAT,
  shopAsk: 'Quote from their design. The build sheet has every piece.',
  sizeToConfirm: 'Size to confirm',
  // Owner, 22 Dec 2026 (maker walkthrough): every maker reopens the couple's own design with the same words.
  open: 'Change my design',
  sheet: 'Build sheet',
  unread: 'Couldn’t load this ring design',
  unreadWhy: 'The design is saved; only this read failed. It is never shown as empty.',
} as const;

export const RING_TILE_WORDS = { couple: 'Design a ring', vendor: 'Ask for a ring design' } as const;
export const RING_TILE_LINES = { couple: 'The set, stones, metal · send it to the jeweller', vendor: 'They design it in your Ring Maker · it lands here' } as const;

/**
 * 💎 The chat's ＋ tiles follow what the shop makes (Jewellery Maker V2; owner 22 Dec 2026, "keep building the next
 * versions of the makers"): a shop that makes rings only keeps "Design a ring" (the shipped words above, unchanged);
 * a shop that makes one other piece names it; a shop that makes more than one piece says "Design jewellery". The
 * maker's own screen title (`designerTitle`) is the same words.
 */
export const JEWEL_TILE_WORDS = { couple: 'Design jewellery', vendor: 'Ask for a jewellery design' } as const;

export type RingTileText = { words: { couple: string; vendor: string }; lines: { couple: string; vendor: string } };

const ONE_PIECE_TILE: Record<Exclude<JewelKind, 'ring'>, { couple: string; vendor: string; line: string }> = {
  earrings: { couple: 'Design earrings', vendor: 'Ask for an earring design', line: 'The style, stones, metal · send it to the jeweller' },
  necklace: { couple: 'Design a necklace', vendor: 'Ask for a necklace design', line: 'The chain, pendant, metal · send it to the jeweller' },
  headpiece: { couple: 'Design a headpiece', vendor: 'Ask for a headpiece design', line: 'The base, motifs, pearls · send it to the jeweller' },
};

/** The ＋ tiles' words for a shop that makes `pieces` (a library saved before V2 makes rings only). */
export function ringTileText(pieces: readonly JewelKind[]): RingTileText {
  const made = pieces.length ? pieces : (['ring'] as const);
  if (made.length === 1 && made[0] === 'ring') return { words: { ...RING_TILE_WORDS }, lines: { ...RING_TILE_LINES } };
  if (made.length === 1) {
    const one = ONE_PIECE_TILE[made[0] as Exclude<JewelKind, 'ring'>];
    return { words: { couple: one.couple, vendor: one.vendor }, lines: { couple: one.line, vendor: RING_TILE_LINES.vendor.replace('Ring Maker', 'Jewellery Maker') } };
  }
  const list = made.map((k) => jewelKindLabel(k).toLowerCase());
  const named = `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
  return {
    words: { ...JEWEL_TILE_WORDS },
    lines: { couple: `${named.charAt(0).toUpperCase()}${named.slice(1)} · send it to the jeweller`, vendor: 'They design it in your Jewellery Maker · it lands here' },
  };
}

/** True when the shop makes more than rings: its invite asks for jewellery, not rings. */
export const makesMoreThanRings = (pieces: readonly JewelKind[]): boolean => pieces.some((k) => k !== 'ring');
