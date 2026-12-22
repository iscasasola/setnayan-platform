/**
 * 👟 THE SHOE MAKER'S CATALOG — every pick a pair can carry, which picks go together, and the check on a design.
 *
 * Owner, 20 Dec 2026: *"gown, cake, shoemaker, ring maker, bag maker"* (the makers to build). The third maker follows
 * the Cake Maker's shape: the catalog and the design's check live here (`lib/cake-config.ts` is the sister file), the
 * design's words in `lib/shoe-maker.ts`, the designer in `app/_components/shoe-maker/`.
 *
 *   · Who it is for decides the lines offered (women's, men's, children's); the type decides the heel heights, toe
 *     shapes and straps that can go with it. `fitShoeConfig` snaps a design to what its type allows; the designer calls
 *     it on every change of wearer or type, so a pair is never a pump with laces.
 *   · `sanitizeShoeConfig` REFUSES, never repairs: a pick outside the catalog, or one its type does not allow, is a
 *     sentence the person reads.
 *   · The size chart is a GUIDE (specs SHOE_MAKER_PLAN_2026-12-12 §7: guide numbers stay labelled as guides until a
 *     real shoemaker confirms them). The shoemaker measures the feet for the real fit.
 *   · No money here: a shoe design carries no price. The shop quotes it.
 *
 * Pure: no React, no database.
 */

type Pick<T extends string> = { id: T; label: string };

export type ShoeLine = 'women' | 'men' | 'kids';
export type ShoeWearer = 'bride' | 'groom' | 'entourage' | 'flower_girl' | 'ring_bearer';
export const SHOE_WEARERS: readonly (Pick<ShoeWearer> & { lines: readonly ShoeLine[] })[] = [
  { id: 'bride', label: 'Bride', lines: ['women'] },
  { id: 'groom', label: 'Groom', lines: ['men'] },
  { id: 'entourage', label: 'Entourage', lines: ['women', 'men'] },
  { id: 'flower_girl', label: 'Flower girl', lines: ['kids'] },
  { id: 'ring_bearer', label: 'Ring bearer', lines: ['kids'] },
];

export type ShoeHeel = 'flat' | 'low' | 'mid' | 'high' | 'very_high';
export const SHOE_HEELS: readonly (Pick<ShoeHeel> & { inches: string })[] = [
  { id: 'flat', label: 'Flat', inches: 'under 1 in' },
  { id: 'low', label: 'Low', inches: '1 to 2 in' },
  { id: 'mid', label: 'Mid', inches: '2 to 3 in' },
  { id: 'high', label: 'High', inches: '3 to 4 in' },
  { id: 'very_high', label: 'Very high', inches: 'over 4 in' },
];

export type ShoeToe = 'pointed' | 'almond' | 'round' | 'square' | 'peep' | 'open';
export const SHOE_TOES: readonly Pick<ShoeToe>[] = [
  { id: 'pointed', label: 'Pointed' },
  { id: 'almond', label: 'Almond' },
  { id: 'round', label: 'Round' },
  { id: 'square', label: 'Square' },
  { id: 'peep', label: 'Peep toe' },
  { id: 'open', label: 'Open toe' },
];

export type ShoeStrap = 'none' | 'ankle' | 'slingback' | 't_strap' | 'across';
export const SHOE_STRAPS: readonly Pick<ShoeStrap>[] = [
  { id: 'none', label: 'No strap' },
  { id: 'ankle', label: 'Ankle strap' },
  { id: 'slingback', label: 'Slingback' },
  { id: 't_strap', label: 'T-strap' },
  { id: 'across', label: 'Strap across' },
];

export type ShoeType = 'pumps' | 'sandals' | 'flats' | 'wedge' | 'block_heel' | 'oxford' | 'loafer' | 'derby' | 'monk_strap' | 'mary_jane' | 'kids_loafer';
export type ShoeTypeDef = Pick<ShoeType> & { line: ShoeLine; heels: readonly ShoeHeel[]; toes: readonly ShoeToe[]; straps: readonly ShoeStrap[] };
/** Each type, with what can go with it. The FIRST of each list is where a fresh pair of that type starts. */
export const SHOE_TYPES: readonly ShoeTypeDef[] = [
  { id: 'pumps', label: 'Heels · pumps', line: 'women', heels: ['high', 'low', 'mid', 'very_high'], toes: ['pointed', 'almond', 'round', 'square', 'peep'], straps: ['none', 'ankle', 'slingback', 't_strap'] },
  { id: 'sandals', label: 'Sandals', line: 'women', heels: ['mid', 'flat', 'low', 'high', 'very_high'], toes: ['open'], straps: ['ankle', 'slingback', 't_strap'] },
  { id: 'flats', label: 'Flats', line: 'women', heels: ['flat'], toes: ['almond', 'pointed', 'round', 'square'], straps: ['none', 'ankle', 'across'] },
  { id: 'wedge', label: 'Wedge', line: 'women', heels: ['mid', 'low', 'high'], toes: ['almond', 'round', 'peep'], straps: ['none', 'ankle', 'slingback'] },
  { id: 'block_heel', label: 'Block heel', line: 'women', heels: ['mid', 'low', 'high'], toes: ['almond', 'pointed', 'round', 'square', 'peep'], straps: ['none', 'ankle', 'slingback', 't_strap', 'across'] },
  { id: 'oxford', label: 'Oxford', line: 'men', heels: ['flat'], toes: ['almond', 'round', 'square'], straps: ['none'] },
  { id: 'loafer', label: 'Loafer', line: 'men', heels: ['flat'], toes: ['almond', 'round', 'square'], straps: ['none'] },
  { id: 'derby', label: 'Derby', line: 'men', heels: ['flat'], toes: ['round', 'almond', 'square'], straps: ['none'] },
  { id: 'monk_strap', label: 'Monk strap', line: 'men', heels: ['flat'], toes: ['almond', 'round', 'square'], straps: ['none'] },
  { id: 'mary_jane', label: 'Mary Jane', line: 'kids', heels: ['flat'], toes: ['round'], straps: ['across'] },
  { id: 'kids_loafer', label: 'Loafer', line: 'kids', heels: ['flat'], toes: ['round'], straps: ['none'] },
];

export type ShoeMaterial = 'satin' | 'lace' | 'leather' | 'suede' | 'glitter' | 'velvet';
export const SHOE_MATERIALS: readonly Pick<ShoeMaterial>[] = [
  { id: 'satin', label: 'Satin' },
  { id: 'lace', label: 'Lace' },
  { id: 'leather', label: 'Leather' },
  { id: 'suede', label: 'Suede' },
  { id: 'glitter', label: 'Glitter' },
  { id: 'velvet', label: 'Velvet' },
];

export type ShoeEmbellishment = 'none' | 'crystals' | 'pearls' | 'bow' | 'buckle' | 'lace_overlay' | 'embroidery';
export const SHOE_EMBELLISHMENTS: readonly Pick<ShoeEmbellishment>[] = [
  { id: 'none', label: 'None' },
  { id: 'crystals', label: 'Crystals' },
  { id: 'pearls', label: 'Pearls' },
  { id: 'bow', label: 'Bow' },
  { id: 'buckle', label: 'Buckle' },
  { id: 'lace_overlay', label: 'Lace overlay' },
  { id: 'embroidery', label: 'Embroidery' },
];

/**
 * 🧵 The lace a pair can carry — on a lace upper or as a lace overlay (v2, owner 22 Dec 2026: *"keep building the next
 * versions of the makers"*). The same stock motifs as the gown (`GOWN_LACES`), so "Match my gown" carries her lace
 * across by id. `none` on any pair without lace (`fitShoeConfig` clears it).
 */
export type ShoeLace = 'none' | 'floral' | 'alencon' | 'chantilly' | 'guipure' | 'leaf' | 'scallop';
export const SHOE_LACES: readonly Pick<ShoeLace>[] = [
  { id: 'none', label: 'None' },
  { id: 'floral', label: 'Floral' },
  { id: 'alencon', label: 'Alençon' },
  { id: 'chantilly', label: 'Chantilly' },
  { id: 'guipure', label: 'Guipure' },
  { id: 'leaf', label: 'Leaf' },
  { id: 'scallop', label: 'Scallop border' },
];
/** A pair carries lace when its upper is lace or it has a lace overlay. */
export const shoeTakesLace = (c: { material: ShoeMaterial; embellishment: ShoeEmbellishment }): boolean => c.material === 'lace' || c.embellishment === 'lace_overlay';
/** "Her gown: Ivory · Crepe · Alençon lace" — at most this long. */
export const SHOE_MATCHED_MAX = 100;

/** The colours a pair starts from — product data, drawn as the shoe's own colour. A Mood Board colour is also taken. */
export const SHOE_COLOURS: readonly { name: string; hex: string }[] = [
  { name: 'Ivory', hex: '#F4EDE0' },
  { name: 'White', hex: '#FAF8F5' },
  { name: 'Champagne', hex: '#E3CFA6' },
  { name: 'Blush', hex: '#EBC7C2' },
  { name: 'Nude', hex: '#D9B99B' },
  { name: 'Rose gold', hex: '#D8A39A' },
  { name: 'Gold', hex: '#C9A24B' },
  { name: 'Silver', hex: '#C4C6CA' },
  { name: 'Dusty blue', hex: '#8FA6BF' },
  { name: 'Sage', hex: '#9CAF94' },
  { name: 'Burgundy', hex: '#7A1F2B' },
  { name: 'Navy', hex: '#1F2A44' },
  { name: 'Tan', hex: '#A9744F' },
  { name: 'Dark brown', hex: '#4A2F23' },
  { name: 'Black', hex: '#1F1B1A' },
];

export type ShoeSole = 'match' | 'nude' | 'tan' | 'black' | 'white' | 'red';
/** `hex: null` = the sole takes the shoe's own colour. */
export const SHOE_SOLES: readonly (Pick<ShoeSole> & { hex: string | null })[] = [
  { id: 'match', label: 'Same as the shoe', hex: null },
  { id: 'nude', label: 'Nude', hex: '#D9B99B' },
  { id: 'tan', label: 'Tan leather', hex: '#A9744F' },
  { id: 'black', label: 'Black', hex: '#1F1B1A' },
  { id: 'white', label: 'White', hex: '#F7F3EC' },
  { id: 'red', label: 'Red', hex: '#A4161A' },
];

export type ShoeWidth = 'narrow' | 'standard' | 'wide' | 'extra_wide';
export const SHOE_WIDTHS: readonly Pick<ShoeWidth>[] = [
  { id: 'narrow', label: 'Narrow' },
  { id: 'standard', label: 'Standard' },
  { id: 'wide', label: 'Wide' },
  { id: 'extra_wide', label: 'Extra wide' },
];

export type ShoeSizeSystem = 'ph' | 'us' | 'eu';
export const SHOE_SIZE_SYSTEMS: readonly Pick<ShoeSizeSystem>[] = [
  { id: 'ph', label: 'PH' },
  { id: 'us', label: 'US' },
  { id: 'eu', label: 'EU' },
];

/** One row of the guide chart: the same foot in each system, and its length. `ref` is the US size and names the row. */
export type ShoeSizeRow = { ref: string; ph: string; us: string; eu: string; cm: string };
const rows = (list: readonly (readonly [string, string, string])[]): ShoeSizeRow[] => list.map(([us, eu, cm]) => ({ ref: us, ph: us, us, eu, cm }));
/**
 * A GUIDE, not a standard: makers differ, so the shoemaker measures the feet. Philippine sizes are shown the way most
 * local makers label them, on the US scale.
 */
export const SHOE_SIZE_CHART: Readonly<Record<ShoeLine, readonly ShoeSizeRow[]>> = {
  women: rows([
    ['5', '35', '22'],
    ['5.5', '35.5', '22.5'],
    ['6', '36', '23'],
    ['6.5', '37', '23.5'],
    ['7', '37.5', '24'],
    ['7.5', '38', '24.5'],
    ['8', '38.5', '25'],
    ['8.5', '39', '25.5'],
    ['9', '40', '26'],
    ['10', '41', '27'],
  ]),
  men: rows([
    ['6', '39', '24'],
    ['7', '40', '25'],
    ['8', '41', '26'],
    ['8.5', '42', '26.5'],
    ['9', '42.5', '27'],
    ['10', '44', '28'],
    ['11', '45', '29'],
    ['12', '46', '30'],
  ]),
  kids: rows([
    ['8', '25', '15'],
    ['9', '26', '16'],
    ['10', '27.5', '17'],
    ['11', '28.5', '17.5'],
    ['12', '30', '18.5'],
    ['13', '31', '19'],
    ['1', '32', '20'],
    ['2', '33.5', '21'],
    ['3', '35', '22'],
  ]),
};

export const SHOE_NOTES_MAX = 600;

/**
 * 👯 ENTOURAGE PAIRS (v2, specs SHOE_MAKER_PLAN_2026-12-12 §4.2, owner 12 Dec: yes): one design, a pair per person, each
 * with its own name, size and width. A pair's role is on the design's own line (a women's design is copied for the
 * maid of honour and bridesmaids; a men's one for the best man and groomsmen; a children's one for flower girls and
 * ring bearers). Feet are personal, so each pair has its own size (an estimate the shoemaker confirms at the fitting).
 */
export type ShoePairRole = 'maid_of_honour' | 'matron_of_honour' | 'bridesmaid' | 'mother' | 'best_man' | 'best_woman' | 'groomsman' | 'father' | 'flower_girl' | 'ring_bearer' | 'other';
export const SHOE_PAIR_ROLES: readonly (Pick<ShoePairRole> & { lines: readonly ShoeLine[] })[] = [
  { id: 'maid_of_honour', label: 'Maid of honour', lines: ['women'] },
  { id: 'matron_of_honour', label: 'Matron of honour', lines: ['women'] },
  { id: 'bridesmaid', label: 'Bridesmaid', lines: ['women'] },
  { id: 'mother', label: 'Mother', lines: ['women'] },
  { id: 'best_man', label: 'Best man', lines: ['men'] },
  // the best woman stands where the best man stands (owner 2026-09-30): her pair may be from either line
  { id: 'best_woman', label: 'Best woman', lines: ['women', 'men'] },
  { id: 'groomsman', label: 'Groomsman', lines: ['men'] },
  { id: 'father', label: 'Father', lines: ['men'] },
  { id: 'flower_girl', label: 'Flower girl', lines: ['kids'] },
  { id: 'ring_bearer', label: 'Ring bearer', lines: ['kids'] },
  { id: 'other', label: 'Other', lines: ['women', 'men', 'kids'] },
];
/** The most extra pairs one design can carry (the catalog's cap; a shop sets its own, up to this). */
export const SHOE_PAIRS_MAX = 24;
export type ShoePair = { role: ShoePairRole; name: string; size: string | null; width: ShoeWidth };
export const shoePairRolesFor = (line: ShoeLine) => SHOE_PAIR_ROLES.filter((r) => r.lines.includes(line));

export type ShoeConfig = {
  wearer: ShoeWearer;
  type: ShoeType;
  heel: ShoeHeel;
  toe: ShoeToe;
  material: ShoeMaterial;
  colour: { hex: string; name: string };
  embellishment: ShoeEmbellishment;
  strap: ShoeStrap;
  sole: ShoeSole;
  /** The system the person reads their size in. */
  sizeSystem: ShoeSizeSystem;
  /** The chart row (`ShoeSizeRow.ref`) on the type's line, or null = not picked: the shoemaker measures. */
  size: string | null;
  width: ShoeWidth;
  notes: string;
  /** The lace motif, on a lace upper or overlay; `none` otherwise. Older designs without it read as `none`. */
  lace: ShoeLace;
  /**
   * Matched to her gown ("Match my gown"): the words of what was taken from it — colour, fabric name, lace — or null.
   * Changing the colour, material, embellishment or lace afterwards clears it. Older designs read as null.
   */
  matched: string | null;
  /** v2 · Entourage pairs: the same design for more people, each with a name and their own size. Older designs: none. */
  pairs: ShoePair[];
};

export const shoeTypeOf = (id: ShoeType): ShoeTypeDef => SHOE_TYPES.find((t) => t.id === id) ?? SHOE_TYPES[0]!;
export const shoeLinesFor = (wearer: ShoeWearer): readonly ShoeLine[] => SHOE_WEARERS.find((w) => w.id === wearer)?.lines ?? ['women'];
/** The types this wearer may pick, in catalog order. */
export const shoeTypesFor = (wearer: ShoeWearer): ShoeTypeDef[] => SHOE_TYPES.filter((t) => shoeLinesFor(wearer).includes(t.line));
export const shoeSizeRowOf = (line: ShoeLine, ref: string | null): ShoeSizeRow | null => (ref ? (SHOE_SIZE_CHART[line].find((r) => r.ref === ref) ?? null) : null);

/**
 * The design, snapped to what its wearer and type allow: a type the wearer cannot pick becomes the wearer's first; a
 * heel, toe or strap the type does not take becomes the type's first; a size from another line's chart is dropped
 * (never guessed across charts).
 */
export function fitShoeConfig(c: ShoeConfig): ShoeConfig {
  const types = shoeTypesFor(c.wearer);
  const type = types.find((t) => t.id === c.type) ?? types[0]!;
  return {
    ...c,
    type: type.id,
    heel: type.heels.includes(c.heel) ? c.heel : type.heels[0]!,
    toe: type.toes.includes(c.toe) ? c.toe : type.toes[0]!,
    strap: type.straps.includes(c.strap) ? c.strap : type.straps[0]!,
    size: shoeSizeRowOf(type.line, c.size) ? c.size : null,
    lace: shoeTakesLace(c) ? (c.lace ?? 'none') : 'none',
    matched: c.matched ?? null,
    pairs: (c.pairs ?? []).slice(0, SHOE_PAIRS_MAX).map((p) => ({
      ...p,
      role: shoePairRolesFor(type.line).some((r) => r.id === p.role) ? p.role : shoePairRolesFor(type.line)[0]!.id,
      size: shoeSizeRowOf(type.line, p.size) ? p.size : null,
    })),
  };
}

/** A fresh pair for this wearer: the wearer's first type, in ivory satin (black leather for the men's and boys' lines). */
export function startingShoeConfig(wearer: ShoeWearer = 'bride'): ShoeConfig {
  const type = shoeTypesFor(wearer)[0]!;
  const dark = type.line === 'men' || wearer === 'ring_bearer';
  const colour = SHOE_COLOURS.find((c) => c.name === (dark ? 'Black' : 'Ivory'))!;
  return fitShoeConfig({
    wearer,
    type: wearer === 'ring_bearer' ? 'kids_loafer' : type.id,
    heel: type.heels[0]!,
    toe: type.toes[0]!,
    material: dark ? 'leather' : 'satin',
    colour: { hex: colour.hex, name: colour.name },
    embellishment: 'none',
    strap: type.straps[0]!,
    sole: dark ? 'black' : 'nude',
    sizeSystem: 'ph',
    size: null,
    width: 'standard',
    notes: '',
    lace: 'none',
    matched: null,
    pairs: [],
  });
}

export type ShoeConfigRefusal = { ok: false; problem: string };
const HEX = /^#[0-9a-f]{6}$/i;
const has = <T extends string>(list: readonly { id: T }[], v: unknown): v is T => typeof v === 'string' && list.some((x) => x.id === v);
/** Strip what would break the design message's separators (the same rule as `cleanCakeLabel`). */
export const cleanShoeLabel = (raw: string) => raw.replace(/[\r\n]+/g, ' ').replace(/·/g, '-').replace(/[()]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);

/** The check on a design. Every refusal is a sentence the person reads; nothing is repaired. */
export function sanitizeShoeConfig(input: unknown): { ok: true; config: ShoeConfig } | ShoeConfigRefusal {
  const no = (problem: string): ShoeConfigRefusal => ({ ok: false, problem });
  if (!input || typeof input !== 'object' || Array.isArray(input)) return no('This shoe design could not be read.');
  const r = input as Record<string, unknown>;
  if (!has(SHOE_WEARERS, r.wearer)) return no('Pick who the shoes are for.');
  if (!has(SHOE_TYPES, r.type)) return no('Pick a type of shoe.');
  const type = shoeTypeOf(r.type);
  if (!shoeLinesFor(r.wearer).includes(type.line)) return no(`${type.label} is not a type for this person. Pick another type.`);
  if (!has(SHOE_HEELS, r.heel) || !type.heels.includes(r.heel)) return no(`Pick a heel height that ${type.label.toLowerCase()} can take.`);
  if (!has(SHOE_TOES, r.toe) || !type.toes.includes(r.toe)) return no(`Pick a toe shape that ${type.label.toLowerCase()} can take.`);
  if (!has(SHOE_STRAPS, r.strap) || !type.straps.includes(r.strap)) return no(`Pick a strap that ${type.label.toLowerCase()} can take.`);
  if (!has(SHOE_MATERIALS, r.material)) return no('Pick a material.');
  if (!has(SHOE_EMBELLISHMENTS, r.embellishment)) return no('Pick an embellishment, or None.');
  if (!has(SHOE_SOLES, r.sole)) return no('Pick a sole colour.');
  if (!has(SHOE_WIDTHS, r.width)) return no('Pick a width.');
  if (!has(SHOE_SIZE_SYSTEMS, r.sizeSystem)) return no('Pick PH, US or EU for the size.');
  const c = (r.colour ?? {}) as Record<string, unknown>;
  if (typeof c.hex !== 'string' || !HEX.test(c.hex) || typeof c.name !== 'string') return no('Pick a colour.');
  const name = cleanShoeLabel(c.name);
  if (!name) return no('Pick a colour.');
  const size = r.size ?? null;
  if (size !== null && (typeof size !== 'string' || !shoeSizeRowOf(type.line, size))) return no('That size is not on this chart. Pick a size, or leave it for the shoemaker to measure.');
  if (typeof r.notes !== 'string') return no('The notes could not be read.');
  if (r.notes.length > SHOE_NOTES_MAX) return no(`Notes can be up to ${SHOE_NOTES_MAX} letters.`);
  // v2 fields: a design sent before them has neither, and reads as no lace and not matched.
  const lace = r.lace === undefined ? 'none' : r.lace;
  if (!has(SHOE_LACES, lace)) return no('Pick a lace, or None.');
  if (lace !== 'none' && !shoeTakesLace({ material: r.material, embellishment: r.embellishment })) return no('Lace goes on a lace upper or a lace overlay. Pick one, or set lace to None.');
  const m = r.matched ?? null;
  if (m !== null && typeof m !== 'string') return no('This shoe design could not be read.');
  const matched = m === null ? null : m.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, SHOE_MATCHED_MAX) || null;
  // v2 · entourage pairs: absent on a design sent before them.
  const rawPairs = r.pairs ?? [];
  if (!Array.isArray(rawPairs)) return no('This shoe design could not be read.');
  if (rawPairs.length > SHOE_PAIRS_MAX) return no(`A design can carry up to ${SHOE_PAIRS_MAX} entourage pairs.`);
  const pairs: ShoePair[] = [];
  for (const raw of rawPairs) {
    const p = (raw ?? {}) as Record<string, unknown>;
    if (!has(SHOE_PAIR_ROLES, p.role) || !shoePairRolesFor(type.line).some((x) => x.id === p.role)) return no(`Pick who each entourage pair is for: a role that wears ${type.label.toLowerCase()}.`);
    const pairName = typeof p.name === 'string' ? cleanShoeLabel(p.name) : '';
    if (!pairName) return no('Give each entourage pair a name, so the shoemaker knows whose it is.');
    const ps = p.size ?? null;
    if (ps !== null && (typeof ps !== 'string' || !shoeSizeRowOf(type.line, ps))) return no(`${pairName}’s size is not on this chart. Pick a size, or leave it for the shoemaker to measure.`);
    if (!has(SHOE_WIDTHS, p.width)) return no(`Pick a width for ${pairName}.`);
    pairs.push({ role: p.role, name: pairName, size: ps as string | null, width: p.width });
  }
  return {
    ok: true,
    config: {
      wearer: r.wearer,
      type: type.id,
      heel: r.heel,
      toe: r.toe,
      material: r.material,
      colour: { hex: c.hex.toUpperCase(), name },
      embellishment: r.embellishment,
      strap: r.strap,
      sole: r.sole,
      sizeSystem: r.sizeSystem,
      size: size as string | null,
      width: r.width,
      notes: r.notes.trim(),
      lace,
      matched,
      pairs,
    },
  };
}

/**
 * What the drawing needs, and nothing the drawing must decide: the build (how the upper is cut), the heel as a lift in
 * drawing units, and the two colours. ONE spec for every place a pair is drawn.
 */
export type ShoeBuild = 'court' | 'sandal' | 'laced' | 'slip_on';
export type ShoeHeelShape = 'stiletto' | 'block' | 'wedge' | 'low';
export type ShoeFigureSpec = {
  build: ShoeBuild;
  heelShape: ShoeHeelShape;
  /** How far the heel seat stands above the ground, in drawing units (the drawing is 320 wide). */
  lift: number;
  toe: ShoeToe;
  material: ShoeMaterial;
  embellishment: ShoeEmbellishment;
  strap: ShoeStrap;
  /** Men's and children's pairs sit closer and rounder. */
  line: ShoeLine;
  type: ShoeType;
  hex: string;
  soleHex: string;
};

const LIFT: Record<ShoeHeel, number> = { flat: 5, low: 22, mid: 40, high: 58, very_high: 74 };

export function shoeFigureSpec(c: ShoeConfig): ShoeFigureSpec {
  const type = shoeTypeOf(c.type);
  const build: ShoeBuild = c.type === 'sandals' ? 'sandal' : c.type === 'oxford' || c.type === 'derby' ? 'laced' : type.line === 'men' || c.type === 'kids_loafer' ? 'slip_on' : 'court';
  const heelShape: ShoeHeelShape = c.heel === 'flat' ? 'low' : c.type === 'wedge' ? 'wedge' : c.type === 'block_heel' ? 'block' : 'stiletto';
  return {
    build,
    heelShape,
    lift: type.line === 'men' ? 10 : LIFT[c.heel],
    toe: c.toe,
    material: c.material,
    embellishment: c.embellishment,
    strap: c.strap,
    line: type.line,
    type: c.type,
    hex: c.colour.hex,
    soleHex: SHOE_SOLES.find((s) => s.id === c.sole)?.hex ?? c.colour.hex,
  };
}
