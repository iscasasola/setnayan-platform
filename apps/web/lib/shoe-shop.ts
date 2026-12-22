/**
 * 👟 THE SHOEMAKER'S OWN LIBRARY — what one shop makes, set once on Shop › Your widgets › Shoe Maker (owner, 21 Dec
 * 2026: *"make ring maker and other makers live"*; specs SHOE_MAKER_PLAN_2026-12-12 S4: *"the shoemaker curates the
 * library"*). Stored in `vendor_shoe_makers.options` (migration 20271387876315), sanitized here before every write.
 *
 *   · `types` · `materials` · `embellishments`: the catalog ids the shop makes (lib/shoe-config.ts). A client's designer
 *     offers only these, and the server refuses a design outside them (`shoeOfferProblem`).
 *   · `makingDays`: the shop's usual days to make a pair (said to the shop on the design card, never promised).
 *   · `houseRules`: the shop's own words, shown to the client before they send (deposits, fittings, what to bring).
 *   · `prices`: the shop's OWN prices, centavos, typed by the shop (never a peso amount in code). A type's starting
 *     price, and what a material or an embellishment adds. They become lines on the shop's own quote; the client sees
 *     only that quote (plan §1: *"she sees only the shoemaker's own quote"*).
 *
 *   · `pairsMax` (v2): the most pairs the shop makes on one design — the client's own and her entourage's. 1 = no
 *     entourage pairs. A library saved before v2 reads as `SHOE_PAIRS_DEFAULT`.
 *
 * `sanitizeShoeShopOptions` REFUSES, never repairs. Pure: no React, no database.
 */
import { SHOE_EMBELLISHMENTS, SHOE_MATERIALS, SHOE_PAIRS_MAX, SHOE_TYPES, SHOE_WEARERS, fitShoeConfig, shoeLinesFor, shoeTypeOf, shoeTypesFor, type ShoeConfig, type ShoeEmbellishment, type ShoeMaterial, type ShoeType, type ShoeWearer } from '@/lib/shoe-config';

export const SHOE_SHOP_OPTIONS_VERSION = 1;
export const SHOE_HOUSE_RULES_MAX = 600;
/** The same cap as `vendor_shoe_makers.options` (migration 20271387876315). */
export const SHOE_SHOP_OPTIONS_MAX_BYTES = 16384;
/** A price the shop types: whole centavos, under a sanity cap on what can be typed (not a price). */
export const SHOE_PRICE_MAX_CENTAVOS = 1_000_000_000;
/** Pairs on one design when the shop has not said (its own pair and 11 entourage pairs). */
export const SHOE_PAIRS_DEFAULT = 12;
/** The most pairs a shop can allow on one design: its own pair and the catalog's cap. */
export const SHOE_PAIRS_TOTAL_MAX = SHOE_PAIRS_MAX + 1;

export type ShoeShopPrices = {
  type: Partial<Record<ShoeType, number>>;
  material: Partial<Record<ShoeMaterial, number>>;
  embellishment: Partial<Record<ShoeEmbellishment, number>>;
};

export type ShoeShopOptions = {
  v: typeof SHOE_SHOP_OPTIONS_VERSION;
  types: ShoeType[];
  materials: ShoeMaterial[];
  /** `none` is always offered; it is not listed here. */
  embellishments: Exclude<ShoeEmbellishment, 'none'>[];
  makingDays: number | null;
  houseRules: string;
  prices: ShoeShopPrices;
  /** The most pairs on one design (the client's own and the entourage's); 1 = no entourage pairs. */
  pairsMax: number;
  /** The maker branding's floor logo (lib/maker-brand.ts `makerFloorLogoOn`): absent = on; only `false` is stored. */
  floorLogo?: boolean;
};

/** A new shop starts from everything in the catalog, unpriced: it un-ticks what it does not make. */
export function shoeShopTemplate(): ShoeShopOptions {
  return {
    v: SHOE_SHOP_OPTIONS_VERSION,
    types: SHOE_TYPES.map((t) => t.id),
    materials: SHOE_MATERIALS.map((m) => m.id),
    embellishments: SHOE_EMBELLISHMENTS.map((e) => e.id).filter((e): e is Exclude<ShoeEmbellishment, 'none'> => e !== 'none'),
    makingDays: null,
    houseRules: '',
    prices: { type: {}, material: {}, embellishment: {} },
    pairsMax: SHOE_PAIRS_DEFAULT,
  };
}

const isIn = <T extends string>(list: readonly { id: T }[], v: unknown): v is T => typeof v === 'string' && list.some((x) => x.id === v);

function cleanPrices<T extends string>(raw: unknown, list: readonly { id: T }[]): Partial<Record<T, number>> | null {
  if (raw == null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Partial<Record<T, number>> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isIn(list, k)) return null;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > SHOE_PRICE_MAX_CENTAVOS) return null;
    if (v > 0) out[k] = v;
  }
  return out;
}

/** The check on a shop's library. Every refusal is a sentence the shop reads; nothing is repaired. */
export function sanitizeShoeShopOptions(input: unknown): { ok: true; options: ShoeShopOptions } | { ok: false; problem: string } {
  const no = (problem: string) => ({ ok: false as const, problem });
  if (!input || typeof input !== 'object' || Array.isArray(input)) return no('Your Shoe Maker could not be read.');
  const r = input as Record<string, unknown>;
  const list = <T extends string>(v: unknown, of: readonly { id: T }[]): T[] | null =>
    Array.isArray(v) && v.every((x) => isIn(of, x)) ? of.map((x) => x.id).filter((id) => (v as unknown[]).includes(id)) : null;
  const types = list(r.types, SHOE_TYPES);
  if (!types || types.length === 0) return no('Tick at least one type of shoe you make.');
  const materials = list(r.materials, SHOE_MATERIALS);
  if (!materials || materials.length === 0) return no('Tick at least one material you work in.');
  const embRaw = list(r.embellishments, SHOE_EMBELLISHMENTS);
  if (!embRaw) return no('An embellishment could not be read.');
  const embellishments = embRaw.filter((e): e is Exclude<ShoeEmbellishment, 'none'> => e !== 'none');
  const days = r.makingDays ?? null;
  if (days !== null && (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > 365)) return no('Making days is a whole number from 1 to 365, or empty.');
  if (typeof r.houseRules !== 'string') return no('Your house rules could not be read.');
  if (r.houseRules.length > SHOE_HOUSE_RULES_MAX) return no(`House rules can be up to ${SHOE_HOUSE_RULES_MAX} letters.`);
  const p = (r.prices ?? {}) as Record<string, unknown>;
  if (typeof p !== 'object' || Array.isArray(p)) return no('A price could not be read.');
  const type = cleanPrices(p.type, SHOE_TYPES);
  const material = cleanPrices(p.material, SHOE_MATERIALS);
  const embellishment = cleanPrices(p.embellishment, SHOE_EMBELLISHMENTS);
  if (!type || !material || !embellishment) return no('A price could not be read. Type a whole amount, or leave it empty.');
  const pairsMax = r.pairsMax ?? SHOE_PAIRS_DEFAULT;
  if (typeof pairsMax !== 'number' || !Number.isInteger(pairsMax) || pairsMax < 1 || pairsMax > SHOE_PAIRS_TOTAL_MAX) return no(`Pairs on one design is a whole number from 1 to ${SHOE_PAIRS_TOTAL_MAX}.`);
  if (r.floorLogo !== undefined && typeof r.floorLogo !== 'boolean') return no('Logo on the floor: choose on or off.');
  const options: ShoeShopOptions = { v: SHOE_SHOP_OPTIONS_VERSION, types, materials, embellishments, makingDays: days as number | null, houseRules: r.houseRules.trim(), prices: { type, material, embellishment }, pairsMax, ...(r.floorLogo === false ? { floorLogo: false } : {}) };
  if (new TextEncoder().encode(JSON.stringify(options)).length > SHOE_SHOP_OPTIONS_MAX_BYTES) return no('Your Shoe Maker is too long to save. Shorten your house rules.');
  return { ok: true, options };
}

/** What a client may pick in this shop's designer: the shop's own lists ("none" always). */
export type ShoeOffer = { types: readonly ShoeType[]; materials: readonly ShoeMaterial[]; embellishments: readonly ShoeEmbellishment[]; pairsMax: number };
export const shoeOfferOf = (o: ShoeShopOptions): ShoeOffer => ({ types: o.types, materials: o.materials, embellishments: ['none', ...o.embellishments], pairsMax: o.pairsMax });

/** The wearers this shop can make a pair for: at least one of its types is on their lines. */
export function shoeWearersOffered(offer: ShoeOffer): ShoeWearer[] {
  return SHOE_WEARERS.filter((w) => offer.types.some((t) => shoeLinesFor(w.id).includes(shoeTypeOf(t).line))).map((w) => w.id);
}

/** Null when this shop makes this design; else the sentence the client reads (the server's check on Send). */
export function shoeOfferProblem(c: ShoeConfig, offer: ShoeOffer): string | null {
  if (!offer.types.includes(c.type)) return `This shop doesn’t make ${shoeTypeOf(c.type).label.toLowerCase()}. Pick another type.`;
  if (!offer.materials.includes(c.material)) return 'This shop doesn’t work in that material. Pick another.';
  if (!offer.embellishments.includes(c.embellishment)) return 'This shop doesn’t offer that embellishment. Pick another, or None.';
  if (1 + c.pairs.length > offer.pairsMax) return offer.pairsMax === 1 ? 'This shop makes one pair per design. Remove the entourage pairs, or ask the shop in the chat.' : `This shop makes up to ${offer.pairsMax} pairs on one design. Remove some entourage pairs.`;
  return null;
}

/** The types this wearer may pick in this shop, in catalog order. */
export const shoeTypesOffered = (wearer: ShoeWearer, offer: ShoeOffer) => shoeTypesFor(wearer).filter((t) => offer.types.includes(t.id));

/**
 * The design, snapped to what this shop makes (then to what its type allows, `fitShoeConfig`): a wearer the shop has no
 * type for becomes the first one it has; a type, material or embellishment it does not make becomes its first.
 */
export function fitShoeConfigTo(c: ShoeConfig, offer: ShoeOffer): ShoeConfig {
  const wearers = shoeWearersOffered(offer);
  const wearer = wearers.includes(c.wearer) ? c.wearer : (wearers[0] ?? c.wearer);
  const types = shoeTypesOffered(wearer, offer);
  const type = types.some((t) => t.id === c.type) ? c.type : (types[0]?.id ?? c.type);
  return fitShoeConfig({
    ...c,
    wearer,
    type,
    material: offer.materials.includes(c.material) ? c.material : (offer.materials[0] ?? c.material),
    embellishment: offer.embellishments.includes(c.embellishment) ? c.embellishment : 'none',
    pairs: c.pairs.slice(0, Math.max(0, offer.pairsMax - 1)),
  });
}
