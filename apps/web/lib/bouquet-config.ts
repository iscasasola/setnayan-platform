/**
 * 💐 THE BOUQUET MAKER'S DESIGN — what a bouquet is made of, in the approved prototype's own words and field names
 * (specs BOUQUET_MAKER_PLAN_2026-12-22, prototype bouquet-maker-p0 P5). Owner, 22 Dec 2026: *"keep building the next
 * versions of the makers"*.
 *
 * Phase B1 (this file's first form): the maker is in the app for a Setnayan admin only (`lib/makers.ts`, `tool: null`
 * — nothing to buy, no shop holds it). The library here is the prototype's SAMPLE library (`fullBouquetOffer`); a
 * florist's own library (the shop ticks what it offers) is phase B2.
 *
 *   · The catalogue (`BQ_*`) is the prototype's, one source: the 3D engine (`lib/bouquet-3d/engine.ts`) reads the
 *     same objects, so a colour named here is the colour drawn there.
 *   · `BouquetConfig` is the prototype's design object `S`, field for field — the engine builds from it as it is.
 *   · `bouquetChecks`, `bouquetDescribe` and `bouquetRecipe` are the prototype's `validate`, `describe` and `recipe`:
 *     the counts come from the built bouquet (`BouquetBuiltInfo`, handed back by the engine).
 *
 * 💰 No price here, ever: a bouquet design carries no amount (the makers' rule — the florist prices it in the chat).
 * 🔒 lib/bouquet-config.test.ts
 */

export type BouquetLevel = 'basic' | 'complete' | 'expert';
export const BOUQUET_LEVELS: readonly { id: BouquetLevel; label: string }[] = [
  { id: 'basic', label: 'Basic' },
  { id: 'complete', label: 'Complete' },
  { id: 'expert', label: 'Expert' },
];

/** The colours a florist can get each flower in: key → [hex, name]. Waling-waling has its own two. */
export const BQ_PAL: Readonly<Record<string, readonly [string, string]>> = {
  white: ['#F4F2EA', 'White'],
  ivory: ['#F0E6CF', 'Ivory'],
  cream: ['#EEDDB8', 'Cream'],
  champagne: ['#E6CBA6', 'Champagne'],
  blush: ['#F2CDC4', 'Blush'],
  pink: ['#E890AA', 'Pink'],
  dusty: ['#C98A88', 'Dusty rose'],
  peach: ['#F3B48E', 'Peach'],
  coral: ['#EC7F66', 'Coral'],
  red: ['#B01E2B', 'Red'],
  wine: ['#6A1828', 'Burgundy'],
  lilac: ['#C6AED6', 'Lilac'],
  purple: ['#6F3A78', 'Purple'],
  yellow: ['#F0CF5E', 'Yellow'],
  fuchsia: ['#C42C78', 'Fuchsia'],
  natural: ['#E6A3BE', 'Natural'],
  deep: ['#CF5F93', 'Deep pink'],
};

export const BQ_FOCAL = ['rose', 'peony', 'ranunculus', 'tulip', 'calla', 'orchid', 'waling'] as const;
export type BqFocal = (typeof BQ_FOCAL)[number];

/** n: name · sub: one line · pal: the colours it comes in · st: its stem's thickness (the engine's). */
export const BQ_FLOWERS: Readonly<Record<BqFocal, { n: string; sub: string; pal: readonly string[]; st: number }>> = {
  rose: { n: 'Rose', sub: 'garden rose', pal: ['ivory', 'white', 'champagne', 'blush', 'pink', 'dusty', 'peach', 'coral', 'red', 'wine', 'yellow', 'lilac'], st: 0.27 },
  peony: { n: 'Peony', sub: 'big and ruffled', pal: ['white', 'blush', 'pink', 'coral', 'fuchsia', 'wine'], st: 0.36 },
  ranunculus: { n: 'Ranunculus', sub: 'paper-thin layers', pal: ['white', 'cream', 'blush', 'peach', 'coral', 'pink', 'yellow', 'wine'], st: 0.24 },
  tulip: { n: 'Tulip', sub: 'a smooth cup', pal: ['white', 'cream', 'pink', 'peach', 'red', 'purple', 'yellow'], st: 0.3 },
  calla: { n: 'Calla lily', sub: 'long and sculptural', pal: ['white', 'ivory', 'blush', 'yellow', 'wine', 'purple'], st: 0.42 },
  orchid: { n: 'Phalaenopsis', sub: 'moth orchid', pal: ['white', 'blush', 'pink', 'fuchsia', 'lilac'], st: 0.2 },
  waling: { n: 'Waling-waling look', sub: 'Vanda, the Philippine queen of orchids', pal: ['natural', 'deep'], st: 0.22 },
};

export type BqAccent = 'gyp' | 'samp';
export const BQ_ACCENTS: Readonly<Record<BqAccent, { n: string; sub: string; pal: readonly string[] }>> = {
  gyp: { n: 'Baby’s breath', sub: 'a cloud of tiny flowers', pal: ['white', 'blush'] },
  samp: { n: 'Sampaguita garland', sub: 'strung buds and flowers, the Philippine jasmine', pal: ['white', 'ivory'] },
};

export type BqGreen = 'euc' | 'rus';
/** A green's colour is an index into its own `pal` ([hex, name]). */
export const BQ_GREENS: Readonly<Record<BqGreen, { n: string; sub: string; pal: readonly (readonly [string, string])[] }>> = {
  euc: { n: 'Eucalyptus', sub: 'silver dollar', pal: [['#8EA5A6', 'Silver blue'], ['#A3AE93', 'Sage']] },
  rus: { n: 'Ruscus', sub: 'Italian ruscus', pal: [['#36592C', 'Deep green'], ['#64793A', 'Olive']] },
};

export type BqShape = 'round' | 'cascade' | 'garden' | 'posy' | 'sheaf' | 'bout';
export type BqSize = 's' | 'm' | 'l';
type BySize = Readonly<Record<BqSize, number>>;
/** D: the width across (cm) for S, M and L · Lh: the handle below the binding point · tail: a cascade's trail · g: a small piece. */
export const BQ_SHAPES: Readonly<Record<BqShape, { n: string; sub: string; g?: 1; D: BySize; Lh: BySize; tail?: BySize; ic: string }>> = {
  round: { n: 'Round', sub: 'a full, even dome', D: { s: 22, m: 27, l: 32 }, Lh: { s: 13, m: 15, l: 16 }, ic: 'M6 22a16 13 0 0 1 32 0M10 22c4 2 20 2 24 0M19 23l3 8 3-8' },
  cascade: { n: 'Cascade', sub: 'a waterfall of flowers', D: { s: 20, m: 24, l: 28 }, tail: { s: 24, m: 34, l: 44 }, Lh: { s: 13, m: 15, l: 16 }, ic: 'M8 12a14 9 0 0 1 28 0c0 6-5 8-9 12l-5 7-3-7c-6-3-11-6-11-12z' },
  garden: { n: 'Hand-tied', sub: 'garden style, loose and airy', D: { s: 28, m: 34, l: 40 }, Lh: { s: 14, m: 16, l: 18 }, ic: 'M5 18c3-8 8-12 12-9 2-5 8-5 10 0 4-3 10 1 12 9M20 19l2 12 2-12M9 18l-3 4M35 18l3 4' },
  posy: { n: 'Posy', sub: 'small and tight', D: { s: 15, m: 18, l: 21 }, Lh: { s: 11, m: 12, l: 13 }, ic: 'M12 20a10 9 0 0 1 20 0M14 20c3 2 13 2 16 0M20 21l2 9 2-9' },
  sheaf: { n: 'Pageant sheaf', sub: 'long stems, carried on the arm', D: { s: 48, m: 58, l: 68 }, Lh: { s: 18, m: 22, l: 26 }, ic: 'M4 26c8-2 20-9 34-20M8 22c6-6 12-10 16-11M24 11l8-4M10 25l-4 4' },
  bout: { n: 'Boutonniere / corsage', sub: 'one bloom, for a lapel or a wrist', g: 1, D: { s: 8, m: 9.5, l: 11 }, Lh: { s: 4.5, m: 5, l: 5.5 }, ic: 'M22 6a6 6 0 1 1-.1 0M22 18v12M18 16c-4 1-6 4-5 7M26 16c4 1 6 4 5 7' },
};
export const BQ_SHAPE_IDS = Object.keys(BQ_SHAPES) as BqShape[];

export type BqSetting = 'church' | 'garden' | 'beach';
export const BQ_SETTINGS: Readonly<Record<BqSetting, string>> = { church: 'Church or hall', garden: 'Garden', beach: 'Beach' };
export type BqWrap = 'satin' | 'lace' | 'twine';
export const BQ_WRAPS: Readonly<Record<BqWrap, string>> = { satin: 'Satin ribbon', lace: 'Lace over satin', twine: 'Twine' };
export const BQ_RIBBONS: readonly (readonly [string, string])[] = [
  ['#F0E6CF', 'Ivory'],
  ['#F7F4EC', 'White'],
  ['#E6CBA6', 'Champagne'],
  ['#ECC3BA', 'Blush'],
  ['#C48E8C', 'Dusty rose'],
  ['#AEBBA5', 'Sage'],
  ['#27324F', 'Navy'],
  ['#6E1B2C', 'Burgundy'],
  ['#C9A45C', 'Old gold'],
];
export const BQ_TWINES: readonly (readonly [string, string])[] = [
  ['#B99A6B', 'Natural jute'],
  ['#EEE6D6', 'White cotton'],
];
export type BqPiece = 'same' | 'posy' | 'bout';
/** Who a copy is for, and the piece they carry by default. */
export const BQ_ROLES: readonly (readonly [string, BqPiece])[] = [
  ['Maid of honour', 'same'],
  ['Bridesmaid', 'same'],
  ['Flower girl', 'posy'],
  ['Mother of the bride', 'bout'],
  ['Ninang', 'bout'],
  ['Groom', 'bout'],
  ['Best man', 'bout'],
  ['Ninong', 'bout'],
  ['Ring bearer', 'bout'],
];
export type BqAmount = 1 | 2 | 3;
export const BQ_AMOUNTS: readonly (readonly [BqAmount, string])[] = [
  [1, 'A few'],
  [2, 'Some'],
  [3, 'Lots'],
];

/** One flower in the design. `col` is a `BQ_PAL` key, or (Expert, "Any colour") a #hex. */
export type BouquetPick = { on: boolean; amt: BqAmount; col: string };
export type BouquetCopy = { role: string; name: string; piece: BqPiece; size: BqSize };

/** The prototype's design object `S`, field for field (the engine builds from it as it is). */
export type BouquetConfig = {
  level: BouquetLevel;
  shape: BqShape;
  size: BqSize;
  setting: BqSetting;
  fl: Record<BqFocal, BouquetPick>;
  gyp: BouquetPick;
  samp: { on: boolean; col: string };
  euc: { on: boolean; amt: BqAmount; col: number };
  rus: { on: boolean; amt: BqAmount; col: number };
  wrap: BqWrap;
  ribbon: string;
  twine: string;
  finish: 'wrapped' | 'exposed';
  pearls: boolean;
  bow: boolean;
  copies: BouquetCopy[];
};

/** The most pieces one order can hold (the bride's own counted) — bounds a typo in a florist's library, nothing else. */
export const BOUQUET_COPIES_HARD_MAX = 30;

/**
 * What a florist offers (B2: ticked by the shop on Shop › Your widgets › Bouquet Maker, `lib/bouquet-maker.ts`).
 * Catalog ids only — never a price.
 */
export type BouquetOffer = {
  shapes: BqShape[];
  flowers: BqFocal[];
  /** The colours the florist gets each offered flower in (`BQ_PAL` keys from that flower's own `pal`), at least one each. */
  colours: Partial<Record<BqFocal, string[]>>;
  accents: BqAccent[];
  greens: BqGreen[];
  wraps: BqWrap[];
  /** Pearl pins in the handle. */
  pearls: boolean;
  /** Expert's "Any colour" for a flower or a ribbon — the florist says yes, then confirms what it can do in the chat. */
  anyColour: boolean;
  /** Copies for the entourage: at most `max` pieces in one order (the bride's own counted), a name on each if asked. */
  copies: { max: number; nameRequired: boolean };
};

/** The prototype's sample library: everything, every colour, up to 12 pieces, a name on every copy. */
export function fullBouquetOffer(): BouquetOffer {
  return {
    shapes: [...BQ_SHAPE_IDS],
    flowers: [...BQ_FOCAL],
    colours: Object.fromEntries(BQ_FOCAL.map((t) => [t, [...BQ_FLOWERS[t].pal]])) as BouquetOffer['colours'],
    accents: ['gyp', 'samp'],
    greens: ['euc', 'rus'],
    wraps: ['satin', 'lace', 'twine'],
    pearls: true,
    anyColour: true,
    copies: { max: 12, nameRequired: true },
  };
}

/** The colours this florist gets a flower in, in the flower's own order (its whole palette when the library names none). */
export function offeredColours(offer: BouquetOffer, t: BqFocal): readonly string[] {
  const own = offer.colours[t];
  return own && own.length ? BQ_FLOWERS[t].pal.filter((k) => own.includes(k)) : BQ_FLOWERS[t].pal;
}

/** The prototype's opening design (blush roses and peonies, baby's breath, eucalyptus and ruscus, ivory satin), kept to the offer. */
export function startingBouquetConfig(offer: BouquetOffer = fullBouquetOffer()): BouquetConfig {
  const c: BouquetConfig = {
    level: 'basic',
    shape: 'round',
    size: 'm',
    setting: 'church',
    fl: {
      rose: { on: true, amt: 3, col: 'blush' },
      peony: { on: true, amt: 1, col: 'blush' },
      ranunculus: { on: false, amt: 2, col: 'cream' },
      tulip: { on: false, amt: 2, col: 'white' },
      calla: { on: false, amt: 2, col: 'white' },
      orchid: { on: false, amt: 2, col: 'white' },
      waling: { on: false, amt: 1, col: 'natural' },
    },
    gyp: { on: true, amt: 2, col: 'white' },
    samp: { on: false, col: 'white' },
    euc: { on: true, amt: 2, col: 0 },
    rus: { on: true, amt: 1, col: 0 },
    wrap: 'satin',
    ribbon: '#F0E6CF',
    twine: '#B99A6B',
    finish: 'wrapped',
    pearls: true,
    bow: true,
    copies: [],
  };
  if (!offer.shapes.includes(c.shape) && offer.shapes[0]) c.shape = offer.shapes[0];
  for (const t of BQ_FOCAL) if (!offer.flowers.includes(t)) c.fl[t].on = false;
  // Each flower starts in a colour this florist gets it in.
  for (const t of BQ_FOCAL) {
    const cols = offeredColours(offer, t);
    if (!cols.includes(c.fl[t].col) && cols[0]) c.fl[t].col = cols[0];
  }
  if (!offer.pearls) c.pearls = false;
  if (!BQ_FOCAL.some((t) => c.fl[t].on) && offer.flowers[0]) c.fl[offer.flowers[0]].on = true;
  if (!offer.accents.includes('gyp')) c.gyp.on = false;
  for (const g of ['euc', 'rus'] as const) if (!offer.greens.includes(g)) c[g].on = false;
  if (!offer.wraps.includes(c.wrap) && offer.wraps[0]) c.wrap = offer.wraps[0];
  return c;
}

/** What the engine hands back about the bride's own piece once it is built (the prototype's `built.infos[0]`). */
export type BouquetBuiltInfo = {
  /** How many heads of each flower it drew. */
  counts: Partial<Record<BqFocal, number>>;
  /** The wrapped handle's outer radius (cm). */
  rOut?: number;
  /** The handle's length below the binding point (cm). */
  Lh?: number;
  /** The layout's reach (cm); absent until something is built. */
  L?: number;
};

/** A colour key's hex (a #hex chosen in Expert passes through). */
export const bqColOf = (k: string): string => BQ_PAL[k]?.[0] ?? k;

const list = (a: readonly string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const plural = (n: number, w: string) =>
  `${n} ${n === 1 ? w : w === 'baby’s breath' ? w : w.endsWith('y') && !w.endsWith('ay') ? `${w.slice(0, -1)}ies` : w === 'calla lily' ? 'calla lilies' : `${w}s`}`;
const NAMES1: Record<BqFocal, string> = { rose: 'rose', peony: 'peony', ranunculus: 'ranunculus', tulip: 'tulip', calla: 'calla lily', orchid: 'phalaenopsis orchid', waling: 'waling-waling-look orchid' };

/** "3 roses", "1 peony" … — what the built bouquet holds, flower by flower. */
export function bouquetRecipe(info: BouquetBuiltInfo | null): string[] {
  const out: string[] = [];
  if (!info) return out;
  for (const t of BQ_FOCAL) {
    const c = info.counts[t];
    if (c) out.push(t === 'ranunculus' ? `${c} ranunculus` : plural(c, NAMES1[t]));
  }
  return out;
}

/** "27 cm across", "27 cm across, falling 34 cm", "58 cm long". Empty until built. */
export function bouquetDims(c: Pick<BouquetConfig, 'shape' | 'size'>, info: BouquetBuiltInfo | null): string {
  if (!info?.L) return '';
  const sh = BQ_SHAPES[c.shape];
  const d = sh.D[c.size];
  if (c.shape === 'sheaf' || c.shape === 'bout') return `${d} cm long`;
  if (c.shape === 'cascade' && sh.tail) return `${d} cm across, falling ${sh.tail[c.size]} cm`;
  return `${d} cm across`;
}

const f1 = (v: number) => String(Math.round(v * 10) / 10);

/** The Size step's line: how big, and how thick and long the handle is. */
export function bouquetSizeLine(c: Pick<BouquetConfig, 'shape' | 'size'>, info: BouquetBuiltInfo | null): string {
  if (!info?.rOut) return '';
  return `About ${bouquetDims(c, info)}. The handle is about ${f1(2 * info.rOut)} cm thick${c.shape === 'bout' ? '' : ` and ${info.Lh} cm long`}.`;
}

const focalOn = (c: BouquetConfig) => BQ_FOCAL.filter((t) => c.fl[t].on);
const colName = (k: string, pal?: readonly (readonly [string, string])[]) =>
  BQ_PAL[k]?.[1] ?? (pal ?? []).find((x) => x[0].toLowerCase() === String(k).toLowerCase())?.[1] ?? 'a custom colour';

/** The rules: a missing flower or a nameless copy blocks the order; the warnings only advise. */
export function bouquetChecks(c: BouquetConfig, info: BouquetBuiltInfo | null, offer: BouquetOffer): { blocks: string[]; warns: string[]; oks: string[] } {
  const blocks: string[] = [];
  const warns: string[] = [];
  const oks: string[] = [];
  const focal = focalOn(c);
  const flown = list([c.fl.peony.on ? 'Peonies' : '', c.fl.tulip.on ? 'tulips' : ''].filter(Boolean));
  if (!focal.length) blocks.push('Choose at least one flower.');
  else oks.push(`About ${list(bouquetRecipe(info))}.`);
  const blank = c.copies.filter((x) => !x.name.trim()).length;
  if (offer.copies.nameRequired && blank) blocks.push(`${blank} ${blank > 1 ? 'copies have' : 'copy has'} no name. This florist needs a name on every copy.`);
  else if (c.copies.length) oks.push(`${c.copies.length + 1} pieces, each with its own name.`);
  if (c.setting === 'beach' && (c.fl.peony.on || c.fl.tulip.on)) warns.push(`${flown} tire quickly in beach sun and wind. Your florist may suggest orchids or roses for the day.`);
  if (c.setting === 'beach' && c.wrap === 'lace') warns.push('Lace catches sand and salt spray; satin or twine travels better on a beach.');
  if (c.setting === 'garden' && c.shape === 'garden') oks.push('A hand-tied bouquet suits a garden wedding.');
  if (c.fl.peony.on || c.fl.tulip.on) warns.push(`${flown} are flown in. Your florist confirms if they are in season for your date.`);
  if (c.fl.waling.on) warns.push('Waling-waling is a protected native orchid. This is the look, made with nursery-grown Vanda hybrids; never with flowers taken from the wild.');
  if (c.samp.on) warns.push('Sampaguita is strung fresh on the day; it keeps its white for about a day.');
  if (c.shape === 'bout' && c.fl.peony.on && focal[0] === 'peony') warns.push('A whole peony is heavy on a lapel; your florist may use a small one or a single bud.');
  if (c.shape === 'bout' && focal.length > 1) warns.push(`A boutonniere carries one bloom: the ${NAMES1[focal[0]!]}. The other flowers are for the bouquets.`);
  if (c.shape === 'cascade' && c.size === 'l') warns.push('A large cascade is long and heavy to carry for a whole ceremony.');
  if (c.shape === 'sheaf' && !(c.fl.calla.on || c.fl.rose.on || c.fl.orchid.on)) warns.push('A pageant sheaf is usually long-stemmed: calla lilies, roses or orchids.');
  if (c.finish === 'exposed') oks.push('The stems show below the tie, cut fresh.');
  else oks.push(`The handle is wrapped in ${c.wrap === 'twine' ? 'twine' : `satin ribbon${c.wrap === 'lace' ? ' under lace' : ''}`}.`);
  return { blocks, warns, oks };
}

/** The design in plain lines — what the florist's card says (the prototype's Send card). */
export function bouquetDescribe(c: BouquetConfig, info: BouquetBuiltInfo | null): string[] {
  const sh = BQ_SHAPES[c.shape];
  const focal = focalOn(c);
  const L = [`${sh.n}, size ${c.size.toUpperCase()}: about ${bouquetDims(c, info)}`];
  if (focal.length) L.push(focal.map((t) => `${BQ_FLOWERS[t].n} in ${colName(c.fl[t].col).toLowerCase()}`).join(', '));
  const acc: string[] = [];
  if (c.gyp.on) acc.push(`baby’s breath${c.gyp.col === 'blush' ? ' (blush)' : ''}`);
  if (c.samp.on) acc.push('a sampaguita garland');
  if (c.euc.on) acc.push('eucalyptus');
  if (c.rus.on) acc.push('ruscus');
  if (acc.length) L.push(`With ${list(acc)}`);
  const tie = c.shape === 'bout' ? 'Stem wrapped in' : c.finish === 'wrapped' ? 'Handle wrapped in' : 'Tied with';
  const what = c.wrap === 'twine' ? `${colName(c.twine, BQ_TWINES).toLowerCase()} twine` : `${colName(c.ribbon, BQ_RIBBONS).toLowerCase()} satin ribbon${c.wrap === 'lace' ? ' under ivory lace' : ''}`;
  L.push(`${tie} ${what}${c.bow && c.shape !== 'bout' ? ', with a bow' : ''}${c.pearls ? ', pearl pins' : ''}`);
  if (c.shape !== 'bout') L.push(c.finish === 'wrapped' ? 'Stems wrapped to the end' : 'Stems showing below the tie');
  L.push(`Setting: ${BQ_SETTINGS[c.setting].toLowerCase()}`);
  return L;
}

/** One line per copy: "Sample (posy S)". */
export function bouquetCopiesLine(c: BouquetConfig): string {
  return list(c.copies.map((x) => `${x.name || 'no name'} (${x.piece === 'bout' ? 'boutonniere' : x.piece === 'posy' ? `posy ${x.size.toUpperCase()}` : `size ${x.size.toUpperCase()}`})`));
}

/** A copy for `role`: a bridesmaid's is a size smaller; a small piece's "same" is a posy; a flower girl's posy is S. */
export function newBouquetCopy(c: Pick<BouquetConfig, 'shape' | 'size'>, role: string): BouquetCopy {
  const r = BQ_ROLES.find((x) => x[0] === role) ?? BQ_ROLES[1]!;
  const smaller: BqSize = ({ l: 'm', m: 's', s: 's' } as const)[c.size];
  const piece: BqPiece = r[1] === 'same' && BQ_SHAPES[c.shape].g ? 'posy' : r[1];
  return { role: r[0], name: '', piece, size: piece === 'posy' && r[0] === 'Flower girl' ? 's' : smaller };
}

// ─────────────────────────────────────────────────────────────────────────────
// B2 · the server's check on a design the bride sends — refuses, never repairs
// ─────────────────────────────────────────────────────────────────────────────

export type BouquetConfigRefusal = { ok: false; problem: string };
const HEX6 = /^#[0-9a-f]{6}$/i;
const isKey = <T extends string>(keys: readonly T[], v: unknown): v is T => typeof v === 'string' && (keys as readonly string[]).includes(v);
const AMOUNTS: readonly BqAmount[] = [1, 2, 3];
const SIZES: readonly BqSize[] = ['s', 'm', 'l'];
const PIECES: readonly BqPiece[] = ['same', 'posy', 'bout'];
/** A copy's name or role as the florist's card shows it: one line, no doubled spaces, 40 letters at most. */
export const cleanBouquetLabel = (v: string): string => v.replace(/\s+/g, ' ').trim().slice(0, 40);

/**
 * A design the browser sent, checked against THIS florist's library (`offer`): every shape, flower, colour, accent,
 * green, wrap and copy must be one the florist offers. Every refusal is a sentence the bride reads. The stored design is
 * re-checked against `fullBouquetOffer()` when a card reads it.
 */
export function sanitizeBouquetConfig(input: unknown, o: BouquetOffer): { ok: true; config: BouquetConfig } | BouquetConfigRefusal {
  const no = (problem: string): BouquetConfigRefusal => ({ ok: false, problem });
  if (!input || typeof input !== 'object' || Array.isArray(input)) return no('This bouquet design could not be read.');
  const r = input as Record<string, unknown>;
  if (!isKey(BOUQUET_LEVELS.map((l) => l.id), r.level)) return no('This bouquet design could not be read.');
  if (!isKey(BQ_SHAPE_IDS, r.shape) || !o.shapes.includes(r.shape)) return no('Pick one of the florist’s shapes.');
  if (!isKey(SIZES, r.size)) return no('Pick a size.');
  if (!isKey(Object.keys(BQ_SETTINGS) as BqSetting[], r.setting)) return no('Say where the wedding is.');
  const colourOk = (t: BqFocal, col: unknown): col is string =>
    typeof col === 'string' && (offeredColours(o, t).includes(col) || (o.anyColour && HEX6.test(col)));
  const flIn = (r.fl ?? {}) as Record<string, unknown>;
  if (typeof r.fl !== 'object' || r.fl === null || Array.isArray(r.fl)) return no('The flowers could not be read.');
  const fl = {} as BouquetConfig['fl'];
  for (const t of BQ_FOCAL) {
    const p = (flIn[t] ?? {}) as Record<string, unknown>;
    if (typeof p.on !== 'boolean' || !AMOUNTS.includes(p.amt as BqAmount) || typeof p.col !== 'string') return no('The flowers could not be read.');
    if (p.on && !o.flowers.includes(t)) return no(`This florist does not offer ${BQ_FLOWERS[t].n.toLowerCase()}.`);
    if (p.on && !colourOk(t, p.col)) return no(`Pick one of the florist’s colours for the ${BQ_FLOWERS[t].n.toLowerCase()}.`);
    fl[t] = { on: p.on, amt: p.amt as BqAmount, col: HEX6.test(p.col) ? p.col.toUpperCase() : p.col };
  }
  if (!BQ_FOCAL.some((t) => fl[t].on)) return no('Choose at least one flower.');
  const gyp = (r.gyp ?? {}) as Record<string, unknown>;
  if (typeof gyp.on !== 'boolean' || !AMOUNTS.includes(gyp.amt as BqAmount) || !isKey(BQ_ACCENTS.gyp.pal, gyp.col)) return no('The baby’s breath could not be read.');
  if (gyp.on && !o.accents.includes('gyp')) return no('This florist does not add baby’s breath.');
  const samp = (r.samp ?? {}) as Record<string, unknown>;
  if (typeof samp.on !== 'boolean' || !isKey(BQ_ACCENTS.samp.pal, samp.col)) return no('The sampaguita could not be read.');
  if (samp.on && !o.accents.includes('samp')) return no('This florist does not string sampaguita.');
  const green = (g: BqGreen) => {
    const v = (r[g] ?? {}) as Record<string, unknown>;
    if (typeof v.on !== 'boolean' || !AMOUNTS.includes(v.amt as BqAmount) || typeof v.col !== 'number' || !Number.isInteger(v.col) || v.col < 0 || v.col >= BQ_GREENS[g].pal.length) return null;
    return { on: v.on, amt: v.amt as BqAmount, col: v.col };
  };
  const euc = green('euc');
  const rus = green('rus');
  if (!euc || !rus) return no('The greens could not be read.');
  for (const [g, v] of [['euc', euc], ['rus', rus]] as const) if (v.on && !o.greens.includes(g)) return no(`This florist does not add ${BQ_GREENS[g].n.toLowerCase()}.`);
  if (!isKey(Object.keys(BQ_WRAPS) as BqWrap[], r.wrap) || !o.wraps.includes(r.wrap)) return no('Pick one of the florist’s wraps.');
  if (typeof r.ribbon !== 'string' || !(BQ_RIBBONS.some(([h]) => h.toLowerCase() === String(r.ribbon).toLowerCase()) || (o.anyColour && HEX6.test(r.ribbon)))) return no('Pick a ribbon colour.');
  if (typeof r.twine !== 'string' || !BQ_TWINES.some(([h]) => h.toLowerCase() === String(r.twine).toLowerCase())) return no('Pick a twine.');
  if (r.finish !== 'wrapped' && r.finish !== 'exposed') return no('Say how the stems are finished.');
  if (typeof r.pearls !== 'boolean' || (r.pearls && !o.pearls)) return no('This florist does not add pearl pins.');
  if (typeof r.bow !== 'boolean') return no('This bouquet design could not be read.');
  if (!Array.isArray(r.copies)) return no('The copies could not be read.');
  if (r.copies.length + 1 > o.copies.max) return no(`This florist takes up to ${o.copies.max} ${o.copies.max === 1 ? 'piece' : 'pieces'} in one order.`);
  const copies: BouquetCopy[] = [];
  let blank = 0;
  for (const x of r.copies as unknown[]) {
    const c = (x ?? {}) as Record<string, unknown>;
    if (typeof c.role !== 'string' || typeof c.name !== 'string' || !isKey(PIECES, c.piece) || !isKey(SIZES, c.size)) return no('The copies could not be read.');
    const role = cleanBouquetLabel(c.role);
    if (!role) return no('Say who each copy is for.');
    const name = cleanBouquetLabel(c.name);
    if (!name) blank += 1;
    copies.push({ role, name, piece: c.piece, size: c.size });
  }
  if (o.copies.nameRequired && blank > 0) return no(`${blank} ${blank > 1 ? 'copies have' : 'copy has'} no name. This florist needs a name on every copy.`);
  return {
    ok: true,
    config: {
      level: r.level,
      shape: r.shape,
      size: r.size,
      setting: r.setting,
      fl,
      gyp: { on: gyp.on, amt: gyp.amt as BqAmount, col: gyp.col },
      samp: { on: samp.on, col: samp.col },
      euc,
      rus,
      wrap: r.wrap,
      ribbon: HEX6.test(r.ribbon) ? r.ribbon.toUpperCase() : r.ribbon,
      twine: r.twine.toUpperCase(),
      finish: r.finish,
      pearls: r.pearls,
      bow: r.bow,
      copies,
    },
  };
}

/** The most heads of one flower a counted bouquet can hold — bounds a bad number from the browser, nothing else. */
export const BOUQUET_COUNT_MAX = 400;

/**
 * The flower counts the bride saw ("About 9 roses and 2 peonies"), as the 3D handed them back, kept to the flowers that
 * are in her design. Words only — the florist settles the final count. Anything unreadable is left out, never guessed.
 */
export function sanitizeBouquetCounts(input: unknown, c: BouquetConfig): Partial<Record<BqFocal, number>> {
  const out: Partial<Record<BqFocal, number>> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  const r = input as Record<string, unknown>;
  for (const t of BQ_FOCAL) {
    const n = r[t];
    if (c.fl[t].on && typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= BOUQUET_COUNT_MAX) out[t] = n;
  }
  return out;
}
