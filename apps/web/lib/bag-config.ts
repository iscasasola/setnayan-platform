/**
 * 👜 THE BAG MAKER'S CATALOG — every pick a bag can carry, which picks go together, and the check on a design.
 *
 * Owner, 21 Dec 2026: *"make ring maker and other makers live"*. Plan: specs BAG_MAKER_PLAN_2026-12-12 (§4 the steps,
 * §6 the copies, §8 the 3D). The catalog is the approved prototype's own (specs `prototypes/bag_maker` B4: nine shapes,
 * the gown's fabric cards plus abaca, banig and capiz, five closures, five hardware metals, the straps, the lace and
 * bead tools). The sister files are `lib/cake-config.ts` and `lib/shoe-config.ts`.
 *
 *   · `sanitizeBagConfig` REFUSES, never repairs: a pick outside the catalog, or outside what THIS shop offers, is a
 *     sentence the person reads.
 *   · `bagChecks` is the Check step (§4.7): warnings only advise; three things block the order — a closure that does
 *     not fit the shape, a size outside what the shop makes, a copy with no name when the shop needs one.
 *   · "What fits inside" uses real object sizes. Only the bank card is a standard size (ISO/IEC 7810 ID-1); the phone,
 *     lipstick and compact are labelled as a guide, never as a fact (plan §4.2).
 *   · No money here: a design carries no price. The shop's own list prices it (`lib/bag-maker.ts`).
 *
 * Pure: no React, no database.
 */

type Choice<T extends string> = { id: T; label: string };

export type BagShapeId = 'envelope' | 'box' | 'frame' | 'pouch' | 'wristlet' | 'halfmoon' | 'tophandle' | 'bucket' | 'crossbody';
export type BagSizeId = 's' | 'm' | 'l';
export type BagStructure = 'soft' | 'half' | 'hard';
export type BagClosure = 'snap' | 'clasp' | 'kisslock' | 'zipper' | 'drawstring';
export type BagStrap = 'none' | 'wrist' | 'chain' | 'detach';
export type BagMetal = 'gold' | 'rose' | 'silver' | 'brass' | 'gun';
export type BagLace = 'none' | 'alencon' | 'chantilly' | 'guipure';
export type BagBeads = 'none' | 'beads' | 'pearls' | 'crystals' | 'sequins';
export type BagFabric = 'duchess' | 'satin' | 'mikado' | 'crepe' | 'velvet' | 'lace' | 'sequin' | 'pina' | 'jusi' | 'abaca' | 'banig' | 'capiz';
export type BagInitialsAt = 'corner' | 'centre' | 'flap';
export type BagThread = 'metal' | 'tone' | 'white';
export type BagLevel = 'basic' | 'complete' | 'expert';

/** Outside width × height × depth, cm. */
export type BagDims = [number, number, number];

export type BagShape = Choice<BagShapeId> & {
  sub: string;
  /** Clutches (0) or small bags (1). */
  group: 0 | 1;
  /** The usual S, M and L, outside, in cm. */
  sizes: Record<BagSizeId, BagDims>;
  /** The closures that fit this shape. */
  closures: readonly BagClosure[];
  /** Has a flap when the closure is a snap or a clasp. */
  flap: boolean;
  /** Always made hard (the box). */
  hard?: true;
  /** Its usual structure, and its usual strap. */
  structure: BagStructure;
  strap?: BagStrap;
  /** The shape's small drawing (44 × 32), the prototype's own icon — also the 2D picture when 3D cannot draw. */
  icon: string;
};

export const BAG_SHAPES: readonly BagShape[] = [
  { id: 'envelope', label: 'Envelope', sub: 'flat, with a flap', group: 0, sizes: { s: [22, 12, 3.5], m: [26, 14, 4], l: [30, 16, 5] }, closures: ['snap', 'clasp', 'zipper'], flap: true, structure: 'half', icon: 'M4 8h36v20H4zM4 8l18 13L40 8' },
  { id: 'box', label: 'Box', sub: 'hard case', group: 0, sizes: { s: [16, 9, 4.5], m: [18, 10.5, 5], l: [20, 12, 5.5] }, closures: ['clasp', 'kisslock'], flap: false, hard: true, structure: 'hard', icon: 'M5 10h34v18H5zM5 14h34M20 8h4v4h-4z' },
  { id: 'frame', label: 'Frame purse', sub: 'kiss-lock', group: 0, sizes: { s: [18, 13, 6], m: [21, 15, 7], l: [24, 17, 8] }, closures: ['kisslock'], flap: false, structure: 'half', icon: 'M9 12c8-5 18-5 26 0l3 12c0 5-32 5-32 0zM9 12c8-4 18-4 26 0M20 6a1.6 1.6 0 1 0 .1 0M24 6a1.6 1.6 0 1 0 .1 0' },
  { id: 'pouch', label: 'Pouch', sub: 'drawstring (potli)', group: 0, sizes: { s: [16, 20, 13], m: [18, 23, 15], l: [21, 26, 17] }, closures: ['drawstring'], flap: false, structure: 'soft', icon: 'M14 5l3 5-7 8c-3 6 2 11 12 11s15-5 12-11l-7-8 3-5c-5 2-11 2-16 0zM16 10h12' },
  { id: 'wristlet', label: 'Wristlet', sub: 'flat, with a wrist loop', group: 0, sizes: { s: [18, 11, 2], m: [21, 13, 2.5], l: [24, 15, 3] }, closures: ['zipper', 'snap'], flap: true, structure: 'soft', strap: 'wrist', icon: 'M4 9h30v19H4zM4 12h30M34 12c7 0 7 12 0 10' },
  { id: 'halfmoon', label: 'Half-moon', sub: 'curved base', group: 0, sizes: { s: [20, 11, 4], m: [24, 13, 5], l: [28, 15, 6] }, closures: ['zipper', 'snap', 'kisslock'], flap: true, structure: 'half', icon: 'M4 9h36c0 26-36 26-36 0zM4 12h36' },
  { id: 'tophandle', label: 'Top-handle', sub: 'small bag', group: 1, sizes: { s: [17, 13, 7], m: [20, 15, 8], l: [23, 17, 9] }, closures: ['clasp', 'snap', 'kisslock'], flap: true, structure: 'hard', icon: 'M7 15h30l2 14H5zM15 15c0-12 14-12 14 0M7 21h30' },
  { id: 'bucket', label: 'Bucket', sub: 'small bag', group: 1, sizes: { s: [14, 16, 12], m: [16, 19, 14], l: [19, 22, 16] }, closures: ['drawstring', 'snap'], flap: false, structure: 'half', strap: 'detach', icon: 'M10 9h24l-3 19c-4 2-14 2-18 0zM10 9c4 3 20 3 24 0M12 13c6 2 14 2 20 0' },
  { id: 'crossbody', label: 'Mini crossbody', sub: 'small bag', group: 1, sizes: { s: [17, 11, 5], m: [19, 13, 6], l: [22, 15, 7] }, closures: ['snap', 'clasp', 'zipper'], flap: true, structure: 'half', strap: 'chain', icon: 'M8 12h28v17H8zM8 22h28M8 12C2 2 42 2 36 12' },
];

export const BAG_SIZES: readonly Choice<BagSizeId>[] = [
  { id: 's', label: 'Small' },
  { id: 'm', label: 'Medium' },
  { id: 'l', label: 'Large' },
];

export const BAG_STRUCTURES: readonly (Choice<BagStructure> & { why: string; wallCm: number })[] = [
  { id: 'soft', label: 'Soft', why: 'No stiffening: it slumps and pillows a little.', wallCm: 0.2 },
  { id: 'half', label: 'Half-structured', why: 'Light stiffening: it keeps its outline but gives to the hand.', wallCm: 0.35 },
  { id: 'hard', label: 'Hard', why: 'Fully stiffened: crisp edges and flat faces.', wallCm: 0.5 },
];

/** The gown's fabric cards (satin, duchess, mikado, crepe, velvet, lace, sequin, piña, jusi) and three new Filipino ones (§11.3). */
export const BAG_FABRICS: readonly (Choice<BagFabric> & { why: string; natural?: string; fresh?: true })[] = [
  { id: 'duchess', label: 'Duchess satin', why: 'Heavy satin with a soft, deep lustre.' },
  { id: 'satin', label: 'Satin', why: 'Smooth and glossy.' },
  { id: 'mikado', label: 'Mikado', why: 'Firm silk blend with a broad, quiet sheen.' },
  { id: 'crepe', label: 'Crepe', why: 'Matte and smooth.' },
  { id: 'velvet', label: 'Velvet', why: 'Deep pile: rich colour, glowing at the edges.' },
  { id: 'lace', label: 'Lace', why: 'Lace all over: the pattern is the fabric.' },
  { id: 'sequin', label: 'Sequin', why: 'Covered in tiny sequins.' },
  { id: 'pina', label: 'Piña', why: 'Pineapple fibre: fine and crisp, with a soft natural sheen.' },
  { id: 'jusi', label: 'Jusi', why: 'Silk blend: a little softer than piña.' },
  { id: 'abaca', label: 'Abaca', why: 'Open abaca weave, dry and stiff.', natural: '#D8C193', fresh: true },
  { id: 'banig', label: 'Banig weave', why: 'Flat strips woven over and under, like a mat.', natural: '#D9BD7C', fresh: true },
  { id: 'capiz', label: 'Capiz', why: 'Thin shell panes with a pearl lustre, for a hard body.', natural: '#F4EFE6', fresh: true },
];

export const BAG_CLOSURES: readonly Choice<BagClosure>[] = [
  { id: 'snap', label: 'Flap with a magnetic snap' },
  { id: 'clasp', label: 'Clasp' },
  { id: 'kisslock', label: 'Kiss-lock frame' },
  { id: 'zipper', label: 'Zipper' },
  { id: 'drawstring', label: 'Drawstring' },
];

/** Hardware metal colours. The hexes are product data (what the hardware looks like), not page colours. */
export const BAG_METALS: readonly (Choice<BagMetal> & { hex: string })[] = [
  { id: 'gold', label: 'Gold', hex: '#E8CB8F' },
  { id: 'rose', label: 'Rose gold', hex: '#E8B6A0' },
  { id: 'silver', label: 'Silver', hex: '#DEDFE2' },
  { id: 'brass', label: 'Antique brass', hex: '#B39463' },
  { id: 'gun', label: 'Gunmetal', hex: '#5C5D63' },
];

/** Straps, and each strap's length range and usual length (cm; a wrist loop is measured round). */
export const BAG_STRAPS: readonly (Choice<BagStrap> & { len: [number, number, number] | null })[] = [
  { id: 'none', label: 'None', len: null },
  { id: 'wrist', label: 'Wrist loop', len: [26, 40, 32] },
  { id: 'chain', label: 'Chain', len: [50, 130, 110] },
  { id: 'detach', label: 'Detachable strap', len: [50, 130, 120] },
];

export const BAG_LACES: readonly Choice<BagLace>[] = [
  { id: 'none', label: 'None' },
  { id: 'alencon', label: 'Alençon' },
  { id: 'chantilly', label: 'Chantilly' },
  { id: 'guipure', label: 'Guipure' },
];

export const BAG_BEADS: readonly Choice<BagBeads>[] = [
  { id: 'none', label: 'None' },
  { id: 'beads', label: 'Beads' },
  { id: 'pearls', label: 'Pearls' },
  { id: 'crystals', label: 'Crystals' },
  { id: 'sequins', label: 'Sequins' },
];
/** The gown's bead cap: at most this many beads are drawn and counted on one bag. */
export const BAG_BEAD_CAP = 600;

export const BAG_INITIALS_AT: readonly Choice<BagInitialsAt>[] = [
  { id: 'corner', label: 'Front corner' },
  { id: 'centre', label: 'Centre' },
  { id: 'flap', label: 'On the flap' },
];
export const BAG_THREADS: readonly Choice<BagThread>[] = [
  { id: 'metal', label: 'Metallic' },
  { id: 'tone', label: 'Tone on tone' },
  { id: 'white', label: 'White' },
];

export const BAG_LEVELS: readonly Choice<BagLevel>[] = [
  { id: 'basic', label: 'Basic' },
  { id: 'complete', label: 'Complete' },
  { id: 'expert', label: 'Expert' },
];

/** The house colours every bag offers (product data). The couple's Mood Board and the shop's own come before them. */
export const BAG_HOUSE_COLOURS: readonly { hex: string; name: string }[] = [
  { hex: '#F3ECDD', name: 'Ivory' },
  { hex: '#FAFAF7', name: 'White' },
  { hex: '#E9D8B9', name: 'Champagne' },
  { hex: '#E8C9C1', name: 'Blush' },
  { hex: '#C58F8B', name: 'Dusty rose' },
  { hex: '#AEBBA5', name: 'Sage' },
  { hex: '#27324F', name: 'Navy' },
  { hex: '#7C2D3A', name: 'Wine' },
  { hex: '#222021', name: 'Black' },
];

/** Who a copy is for — the entourage roles offered first (§6). The name is the copy's own. */
export const BAG_COPY_ROLES = ['Maid of honour', 'Bridesmaid', 'Mother of the bride', 'Mother of the groom', 'Ninang'] as const;

/**
 * "What fits inside", longest side first, cm. The card is ISO/IEC 7810 ID-1 (85.60 × 53.98 mm). The phone, lipstick and
 * compact are typical sizes, said as a guide (`BAG_FITS_GUIDE_LINE`), not a standard.
 */
export const BAG_THINGS: readonly { id: 'phone' | 'lipstick' | 'cards' | 'compact'; words: string; cm: BagDims }[] = [
  { id: 'phone', words: 'a phone', cm: [15, 7.5, 0.9] },
  { id: 'lipstick', words: 'a lipstick', cm: [7.5, 2, 2] },
  { id: 'cards', words: 'cards', cm: [8.6, 5.4, 0.5] },
  { id: 'compact', words: 'a compact', cm: [7, 7, 1.5] },
];
export const BAG_FITS_GUIDE_LINE = 'A guide: a bank card is a standard size; the phone, lipstick and compact are typical sizes. Your bag maker confirms what fits.';

/** The widest range any shop may allow, outside, cm — a shop narrows it in its own setup. */
export const BAG_DIM_BOUNDS: Readonly<{ w: [number, number]; h: [number, number]; d: [number, number] }> = { w: [8, 45], h: [6, 40], d: [1.5, 25] };
export const BAG_LABEL_MAX = 40;
export const BAG_NOTES_MAX = 400;
export const BAG_INITIALS_MAX = 3;
/** The most bags one order can hold (the bride's own and her copies) — a shop sets its own number up to this. */
export const BAG_COPIES_HARD_MAX = 30;

export type BagColour = { hex: string; name: string };
export type BagCopy = { role: string; name: string; initials: string; colour: BagColour | null };

/** The design, exactly as stored. Every id is a catalog id; the shop decides which of them it offers. */
export type BagConfig = {
  v: 1;
  level: BagLevel;
  shape: BagShapeId;
  /** A shop size, or null when the bride typed her own (Expert). */
  size: BagSizeId | null;
  dims: BagDims;
  fabric: BagFabric;
  /** Another card for the flap, or for the sides and base; null = the body's. */
  flapFabric: BagFabric | null;
  sideFabric: BagFabric | null;
  colour: BagColour;
  structure: BagStructure;
  lining: BagColour;
  pocket: boolean;
  piping: boolean;
  closure: BagClosure;
  metal: BagMetal;
  strap: BagStrap;
  strapCm: number;
  lace: BagLace;
  beads: BagBeads;
  /** How many beads, 0.05 to 1 of the most the shape takes (under the bead cap). */
  density: number;
  flowers: boolean;
  initials: string;
  /** The event monogram instead of initials. */
  monogram: boolean;
  initialsAt: BagInitialsAt;
  thread: BagThread;
  /** The shop's label inside. */
  label: boolean;
  /** Matched to her gown (colour, fabric card and lace read from it, nothing else). */
  matched: boolean;
  /** The entourage copies (the bride's own bag is not one of them). */
  copies: BagCopy[];
  notes: string;
};

const HEX = /^#[0-9a-f]{6}$/i;
const has = <T extends string>(list: readonly { id: T }[], v: unknown): v is T => typeof v === 'string' && list.some((x) => x.id === v);
export const bagShapeOf = (id: BagShapeId): BagShape => BAG_SHAPES.find((s) => s.id === id) ?? BAG_SHAPES[0]!;
const labelIn = (list: readonly { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;
export const bagFabricLabel = (id: string) => labelIn(BAG_FABRICS, id);
export const bagClosureLabel = (id: string) => labelIn(BAG_CLOSURES, id);
export const bagMetalLabel = (id: string) => labelIn(BAG_METALS, id);
export const bagStrapLabel = (id: string) => labelIn(BAG_STRAPS, id);
export const bagLaceLabel = (id: string) => labelIn(BAG_LACES, id);
export const bagBeadsLabel = (id: string) => labelIn(BAG_BEADS, id);
export const bagStructureLabel = (id: string) => labelIn(BAG_STRUCTURES, id);
export const bagStrapLen = (id: BagStrap) => BAG_STRAPS.find((s) => s.id === id)?.len ?? null;

/** Strip what would break the design's message: line breaks, the "·" divider, brackets. */
export function cleanBagLabel(raw: string, max = BAG_LABEL_MAX): string {
  return raw.replace(/[\r\n]+/g, ' ').replace(/·/g, '-').replace(/[()]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}
/** Up to three letters, capitals. */
export const cleanInitials = (raw: string) => raw.replace(/[^\p{L}]/gu, '').toUpperCase().slice(0, BAG_INITIALS_MAX);
/** "Maria Santos Reyes" → "MSR". */
export const initialsOf = (name: string) => cleanInitials(name.trim().split(/\s+/).filter(Boolean).map((w) => w[0] ?? '').join(''));

/** The design has a flap (a flap shape closed by a snap or a clasp). */
export const bagHasFlap = (c: Pick<BagConfig, 'shape' | 'closure'>) => bagShapeOf(c.shape).flap && (c.closure === 'snap' || c.closure === 'clasp');
/** The structure the bag is really made in (a box is always hard). */
export const bagStructureOf = (c: Pick<BagConfig, 'shape' | 'structure'>): BagStructure => (bagShapeOf(c.shape).hard ? 'hard' : c.structure);
/** The inside size, cm: the outside less two walls of the structure's stiffening. */
export function bagInner(c: Pick<BagConfig, 'shape' | 'structure' | 'dims'>): BagDims {
  const wall = BAG_STRUCTURES.find((s) => s.id === bagStructureOf(c))!.wallCm;
  return c.dims.map((v) => Math.max(0.5, Math.round((v - 2 * wall) * 10) / 10)) as BagDims;
}

/** What fits inside, packed in order with 70% of the inside usable (the prototype's rule). */
export function bagFits(c: Pick<BagConfig, 'shape' | 'structure' | 'dims'>): { yes: string[]; no: string[] } {
  const inner = bagInner(c).slice().sort((a, b) => b - a);
  const room = inner[0]! * inner[1]! * inner[2]! * 0.7;
  let used = 0;
  const yes: string[] = [];
  const no: string[] = [];
  for (const t of BAG_THINGS) {
    const v = t.cm[0] * t.cm[1] * t.cm[2];
    const ok = t.cm[0] <= inner[0]! && t.cm[1] <= inner[1]! && t.cm[2] <= inner[2]! && used + v <= room;
    if (ok) {
      used += v;
      yes.push(t.words);
    } else no.push(t.words);
  }
  return { yes, no };
}

export const listWords = (a: readonly string[], or = false) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${or ? 'or' : 'and'} ${a[a.length - 1]}`);
export const cmWords = (v: number) => String(Math.round(v * 10) / 10);
export const dimsWords = (d: BagDims) => d.map(cmWords).join(' × ');

/** What THIS shop offers, as the catalog ids a design may carry (`lib/bag-maker.ts` `bagOfferOf`). */
export type BagOffer = {
  shapes: readonly BagShapeId[];
  limits: { w: [number, number]; h: [number, number]; d: [number, number] };
  fabrics: readonly BagFabric[];
  closures: readonly BagClosure[];
  metals: readonly BagMetal[];
  straps: readonly BagStrap[];
  lace: boolean;
  beads: readonly BagBeads[];
  flowers: boolean;
  initials: boolean;
  monogram: boolean;
  label: boolean;
  copies: { max: number; nameRequired: boolean; colourPerCopy: boolean };
};

/** Every pick in the catalog — the admin preview's sample shop and the stored design's re-read. */
export function fullBagOffer(): BagOffer {
  return {
    shapes: BAG_SHAPES.map((s) => s.id),
    limits: { w: [...BAG_DIM_BOUNDS.w], h: [...BAG_DIM_BOUNDS.h], d: [...BAG_DIM_BOUNDS.d] },
    fabrics: BAG_FABRICS.map((f) => f.id),
    closures: BAG_CLOSURES.map((c) => c.id),
    metals: BAG_METALS.map((m) => m.id),
    straps: BAG_STRAPS.map((s) => s.id),
    lace: true,
    beads: BAG_BEADS.map((b) => b.id),
    flowers: true,
    initials: true,
    monogram: true,
    label: true,
    copies: { max: BAG_COPIES_HARD_MAX, nameRequired: false, colourPerCopy: true },
  };
}

/** A shape's starting design inside this shop's offer: its M size, its own closure, structure and strap where offered. */
export function shapeDefaults(o: BagOffer, shape: BagShapeId, base: BagConfig): BagConfig {
  const sh = bagShapeOf(shape);
  const closure = sh.closures.find((c) => o.closures.includes(c)) ?? sh.closures[0]!;
  const strap = sh.strap && o.straps.includes(sh.strap) ? sh.strap : 'none';
  const next: BagConfig = { ...base, shape, size: 'm', dims: [...sh.sizes.m] as BagDims, closure, structure: sh.structure, strap, strapCm: bagStrapLen(strap)?.[2] ?? 0 };
  if (next.initialsAt === 'flap' && !bagHasFlap(next)) next.initialsAt = 'corner';
  return next;
}

/** A fresh bag inside this shop's offer (its first shape, fabric and metal). */
export function startingBagConfig(o: BagOffer): BagConfig {
  const base: BagConfig = {
    v: 1,
    level: 'basic',
    shape: o.shapes[0] ?? 'envelope',
    size: 'm',
    dims: [26, 14, 4],
    fabric: o.fabrics[0] ?? 'duchess',
    flapFabric: null,
    sideFabric: null,
    colour: BAG_HOUSE_COLOURS[0]!,
    structure: 'half',
    lining: { hex: '#E8C9C1', name: 'Blush' },
    pocket: true,
    piping: false,
    closure: 'snap',
    metal: o.metals[0] ?? 'gold',
    strap: 'none',
    strapCm: 0,
    lace: 'none',
    beads: 'none',
    density: 0.35,
    flowers: false,
    initials: '',
    monogram: false,
    initialsAt: 'corner',
    thread: 'metal',
    label: o.label,
    matched: false,
    copies: [],
    notes: '',
  };
  return shapeDefaults(o, base.shape, base);
}

export type BagConfigRefusal = { ok: false; problem: string };

const colourOf = (v: unknown): BagColour | null => {
  const c = (v ?? {}) as Record<string, unknown>;
  if (typeof c.hex !== 'string' || !HEX.test(c.hex) || typeof c.name !== 'string') return null;
  const name = cleanBagLabel(c.name);
  return name ? { hex: c.hex.toUpperCase(), name } : null;
};
const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/**
 * The check on a design, against what the shop offers. Refuses, never repairs. The three order-blocking rules of the
 * Check step (closure fits the shape · size within the shop's · a name on every copy when the shop needs one) refuse
 * here too, so a design that the Check step blocks can never be stored.
 */
export function sanitizeBagConfig(input: unknown, o: BagOffer): { ok: true; config: BagConfig } | BagConfigRefusal {
  const no = (problem: string): BagConfigRefusal => ({ ok: false, problem });
  if (!input || typeof input !== 'object' || Array.isArray(input)) return no('This bag design could not be read.');
  const r = input as Record<string, unknown>;
  if (r.v !== 1) return no('This bag design is from an older Bag Maker — open it again.');
  if (!has(BAG_LEVELS, r.level)) return no('This bag design could not be read.');
  if (!has(BAG_SHAPES, r.shape) || !o.shapes.includes(r.shape)) return no('Pick one of the shop’s shapes.');
  const sh = bagShapeOf(r.shape);
  const size = r.size ?? null;
  if (size !== null && !has(BAG_SIZES, size)) return no('Pick a size.');
  if (!Array.isArray(r.dims) || r.dims.length !== 3 || !r.dims.every((d) => num(d, 0.5, 100))) return no('Pick a size.');
  const dims = (r.dims as number[]).map((d) => Math.round(d * 10) / 10) as BagDims;
  const [w, h, d] = dims;
  const out = (v: number, l: [number, number]) => v < l[0] - 0.01 || v > l[1] + 0.01;
  if (out(w, o.limits.w) || out(h, o.limits.h) || out(d, o.limits.d)) {
    return no(`This size is outside what the shop makes (${o.limits.w.join('–')} × ${o.limits.h.join('–')} × ${o.limits.d.join('–')} cm).`);
  }
  if (!has(BAG_FABRICS, r.fabric) || !o.fabrics.includes(r.fabric)) return no('Pick one of the shop’s materials.');
  const other = (v: unknown): BagFabric | null | 'bad' => (v == null ? null : has(BAG_FABRICS, v) && o.fabrics.includes(v) ? v : 'bad');
  const flapFabric = other(r.flapFabric);
  const sideFabric = other(r.sideFabric);
  if (flapFabric === 'bad' || sideFabric === 'bad') return no('Pick one of the shop’s materials.');
  const colour = colourOf(r.colour);
  if (!colour) return no('Pick a colour.');
  if (!has(BAG_STRUCTURES, r.structure)) return no('Pick how stiff the bag is.');
  const lining = colourOf(r.lining);
  if (!lining) return no('Pick a lining colour.');
  if (!has(BAG_CLOSURES, r.closure) || !o.closures.includes(r.closure)) return no('Pick one of the shop’s closures.');
  if (!sh.closures.includes(r.closure)) return no(`${bagClosureLabel(r.closure)} does not fit a ${sh.label.toLowerCase()}. Choose ${listWords(sh.closures.map((c) => bagClosureLabel(c).toLowerCase()), true)}.`);
  if (r.closure === 'kisslock' && r.structure === 'soft' && !sh.hard) return no('A kiss-lock frame needs a body that holds its shape. Choose half-structured or hard.');
  if (!has(BAG_METALS, r.metal) || !o.metals.includes(r.metal)) return no('Pick one of the shop’s hardware colours.');
  if (!has(BAG_STRAPS, r.strap) || (r.strap !== 'none' && !o.straps.includes(r.strap))) return no('Pick one of the shop’s straps, or None.');
  const len = bagStrapLen(r.strap);
  const strapCm = len ? r.strapCm : 0;
  if (len && (!num(strapCm, len[0], len[1]) || !Number.isInteger(strapCm))) return no(`The strap is ${len[0]} to ${len[1]} cm.`);
  if (!has(BAG_LACES, r.lace) || (r.lace !== 'none' && !o.lace)) return no('This shop does not add lace.');
  if (!has(BAG_BEADS, r.beads) || (r.beads !== 'none' && !o.beads.includes(r.beads))) return no('Pick one of the shop’s beads, or None.');
  if (!num(r.density, 0.05, 1)) return no('Pick how many beads.');
  if (typeof r.flowers !== 'boolean' || (r.flowers && !o.flowers)) return no('This shop does not add fabric flowers.');
  if (typeof r.initials !== 'string') return no('The initials could not be read.');
  const initials = cleanInitials(r.initials);
  if (initials !== r.initials.toUpperCase()) return no('Initials are up to three letters.');
  if (initials && !o.initials) return no('This shop does not embroider initials.');
  if (typeof r.monogram !== 'boolean' || (r.monogram && !o.monogram)) return no('This shop does not embroider the event monogram.');
  if (!has(BAG_INITIALS_AT, r.initialsAt)) return no('Pick where the initials go.');
  if (r.initialsAt === 'flap' && !bagHasFlap({ shape: r.shape, closure: r.closure })) return no('This bag has no flap for the initials. Pick the front corner or the centre.');
  if (!has(BAG_THREADS, r.thread)) return no('Pick a thread.');
  if (typeof r.label !== 'boolean' || (r.label && !o.label)) return no('This shop does not put its label inside.');
  for (const k of ['pocket', 'piping', 'matched'] as const) if (typeof r[k] !== 'boolean') return no('This bag design could not be read.');
  if (!Array.isArray(r.copies)) return no('The copies could not be read.');
  if (r.copies.length + 1 > o.copies.max) return no(`This shop takes up to ${o.copies.max} ${o.copies.max === 1 ? 'bag' : 'bags'} in one order.`);
  const copies: BagCopy[] = [];
  let blank = 0;
  for (const x of r.copies as unknown[]) {
    const c = (x ?? {}) as Record<string, unknown>;
    if (typeof c.role !== 'string' || typeof c.name !== 'string' || typeof c.initials !== 'string') return no('The copies could not be read.');
    const role = cleanBagLabel(c.role);
    if (!role) return no('Say who each copy is for.');
    const name = cleanBagLabel(c.name);
    if (!name) blank += 1;
    const ci = cleanInitials(c.initials);
    if (ci && !o.initials) return no('This shop does not embroider initials.');
    const cc = c.colour == null ? null : colourOf(c.colour);
    if (c.colour != null && !cc) return no('A copy’s colour could not be read.');
    if (cc && !o.copies.colourPerCopy) return no('This shop makes every copy in one colour.');
    copies.push({ role, name, initials: ci, colour: cc });
  }
  if (o.copies.nameRequired && blank > 0) return no(`${blank} ${blank > 1 ? 'copies have' : 'copy has'} no name. This shop needs a name on every copy.`);
  if (typeof r.notes !== 'string') return no('The notes could not be read.');
  if (r.notes.length > BAG_NOTES_MAX) return no(`Notes can be up to ${BAG_NOTES_MAX} letters.`);
  return {
    ok: true,
    config: {
      v: 1,
      level: r.level,
      shape: r.shape,
      size: size as BagSizeId | null,
      dims,
      fabric: r.fabric,
      flapFabric: flapFabric as BagFabric | null,
      sideFabric: sideFabric as BagFabric | null,
      colour,
      structure: sh.hard ? 'hard' : r.structure,
      lining,
      pocket: r.pocket as boolean,
      piping: r.piping as boolean,
      closure: r.closure,
      metal: r.metal,
      strap: r.strap,
      strapCm: strapCm as number,
      lace: r.lace,
      beads: r.beads,
      density: Math.round((r.density as number) * 100) / 100,
      flowers: r.flowers,
      initials: r.monogram ? '' : initials,
      monogram: r.monogram,
      initialsAt: r.initialsAt,
      thread: r.thread,
      label: r.label,
      matched: r.matched as boolean,
      copies,
      notes: r.notes.trim(),
    },
  };
}

/** The Check step's three lists (§4.7). `blocks` stop Send; `warns` only advise. */
export function bagChecks(c: BagConfig, o: BagOffer): { blocks: string[]; warns: string[]; oks: string[] } {
  const blocks: string[] = [];
  const warns: string[] = [];
  const oks: string[] = [];
  const sh = bagShapeOf(c.shape);
  const nm = sh.label.toLowerCase();
  if (!sh.closures.includes(c.closure)) blocks.push(`${bagClosureLabel(c.closure)} does not fit a ${nm}. Choose ${listWords(sh.closures.map((x) => bagClosureLabel(x).toLowerCase()), true)}.`);
  else if (c.closure === 'kisslock' && c.structure === 'soft' && !sh.hard) blocks.push('A kiss-lock frame needs a body that holds its shape. Choose half-structured or hard.');
  else oks.push(`${bagClosureLabel(c.closure)} fits this ${nm}.`);
  const [w, h, d] = c.dims;
  const outside = ([['width', w, o.limits.w], ['height', h, o.limits.h], ['depth', d, o.limits.d]] as const).filter(([, v, l]) => v < l[0] - 0.01 || v > l[1] + 0.01);
  if (outside.length) blocks.push(`The ${listWords(outside.map((x) => x[0]))} is outside what this shop makes (${o.limits.w.join('–')} × ${o.limits.h.join('–')} × ${o.limits.d.join('–')} cm).`);
  else oks.push(`Size ${dimsWords(c.dims)} cm is within what this shop makes.`);
  const blank = c.copies.filter((x) => !x.name.trim()).length;
  if (o.copies.nameRequired && blank) blocks.push(`${blank} ${blank > 1 ? 'copies have' : 'copy has'} no name. This shop needs a name on every copy.`);
  else if (c.copies.length) oks.push(`${c.copies.length + 1} bags, each with its own name.`);
  if (c.copies.length + 1 > o.copies.max) blocks.push(`This shop takes up to ${o.copies.max} bags in one order.`);
  if (c.fabric === 'capiz' && bagStructureOf(c) !== 'hard') warns.push('Capiz is shell: it needs a hard body.');
  if (c.strap === 'chain' && bagStructureOf(c) === 'soft') warns.push('A chain can pull a soft bag out of shape.');
  const f = bagFits(c);
  if (f.no.includes('a phone')) warns.push('A phone will not fit inside.');
  else if (f.yes.length) oks.push(`Fits ${listWords(f.yes)}.`);
  if (c.matched) oks.push('Matches the gown: colour, fabric and lace.');
  return { blocks, warns, oks };
}

/** The design in words, one line each — the card's rows, the chat message and the quote's note all read these. */
export function bagDesignRows(c: BagConfig, monogramText: string | null = null): { label: string; words: string }[] {
  const sh = bagShapeOf(c.shape);
  const rows: { label: string; words: string }[] = [];
  rows.push({ label: 'Shape', words: `${sh.label}, ${c.size ? (BAG_SIZES.find((s) => s.id === c.size)?.label ?? '') : 'made to size'} · ${dimsWords(c.dims)} cm outside` });
  const flap = bagHasFlap(c) && c.flapFabric && c.flapFabric !== c.fabric ? `, flap in ${bagFabricLabel(c.flapFabric).toLowerCase()}` : '';
  const side = c.sideFabric && c.sideFabric !== c.fabric ? `, sides in ${bagFabricLabel(c.sideFabric).toLowerCase()}` : '';
  rows.push({ label: 'Body', words: `${bagFabricLabel(c.fabric)}${flap}${side} · ${c.colour.name} · ${bagStructureLabel(bagStructureOf(c)).toLowerCase()}` });
  rows.push({ label: 'Lining', words: `${c.lining.name}${c.pocket ? ' · inside pocket' : ''}${c.piping ? ' · piping on the seam' : ''}` });
  rows.push({ label: 'Closure', words: `${bagClosureLabel(c.closure)} · ${bagMetalLabel(c.metal).toLowerCase()} hardware` });
  rows.push({ label: 'Strap', words: c.strap === 'none' ? 'None' : `${bagStrapLabel(c.strap)} · ${c.strapCm} cm${c.strap === 'wrist' ? ' round' : ''}` });
  const dt: string[] = [];
  if (c.lace !== 'none') dt.push(`${bagLaceLabel(c.lace)} lace`);
  if (c.beads !== 'none') dt.push(`${bagBeadsLabel(c.beads).toLowerCase()}, ${Math.round(c.density * 100)}%`);
  if (c.flowers) dt.push('fabric flowers');
  if (dt.length) rows.push({ label: 'Details', words: dt.join(' · ') });
  const where = BAG_INITIALS_AT.find((x) => x.id === c.initialsAt)?.label.toLowerCase() ?? '';
  const thread = BAG_THREADS.find((x) => x.id === c.thread)?.label.toLowerCase() ?? '';
  if (c.monogram) rows.push({ label: 'Monogram', words: `${monogramText ? `${monogramText} · ` : ''}the event monogram · ${where} · ${thread} thread` });
  else if (c.initials) rows.push({ label: 'Initials', words: `${c.initials} · ${where} · ${thread} thread` });
  if (c.label) rows.push({ label: 'Inside', words: 'The shop’s label' });
  if (c.matched) rows.push({ label: 'Matches', words: 'Her gown: colour, fabric and lace' });
  if (c.copies.length) {
    rows.push({ label: 'Bags', words: `${c.copies.length + 1}: hers and ${c.copies.length} ${c.copies.length === 1 ? 'copy' : 'copies'}` });
    c.copies.forEach((x, i) => rows.push({ label: `Copy ${i + 1}`, words: [x.role, x.name || 'no name yet', x.initials, x.colour?.name].filter(Boolean).join(' · ') }));
  }
  if (c.notes) rows.push({ label: 'Notes', words: c.notes.replace(/[\r\n]+/g, ' ') });
  return rows;
}

/** The engine's own design object (lib/bag-3d): the prototype's field names, from one config. */
export type BagFigureSpec = {
  shape: BagShapeId;
  dim: BagDims;
  mat: BagFabric;
  flapMat: string;
  gusMat: string;
  colour: string;
  structure: BagStructure;
  lining: string;
  pocket: boolean;
  piping: boolean;
  closure: BagClosure;
  metal: BagMetal;
  strap: BagStrap;
  strapLen: number;
  lace: BagLace;
  beads: BagBeads;
  density: number;
  flowers: boolean;
  initials: string;
  mono: boolean;
  monoText: string;
  initPos: BagInitialsAt;
  thread: BagThread;
  label: boolean;
};

export function bagFigureSpec(c: BagConfig, monogramText: string | null = null, copy: BagCopy | null = null): BagFigureSpec {
  return {
    shape: c.shape,
    dim: [...c.dims] as BagDims,
    mat: c.fabric,
    flapMat: c.flapFabric ?? '',
    gusMat: c.sideFabric ?? '',
    colour: (copy?.colour ?? c.colour).hex,
    structure: bagStructureOf(c),
    lining: c.lining.hex,
    pocket: c.pocket,
    piping: c.piping,
    closure: c.closure,
    metal: c.metal,
    strap: c.strap,
    strapLen: c.strapCm,
    lace: c.lace,
    beads: c.beads,
    density: c.density,
    flowers: c.flowers,
    initials: copy ? copy.initials : c.initials,
    mono: copy ? false : c.monogram,
    monoText: (monogramText ?? '').slice(0, 5),
    initPos: c.initialsAt === 'flap' && !bagHasFlap(c) ? 'corner' : c.initialsAt,
    thread: c.thread,
    label: c.label,
  };
}
