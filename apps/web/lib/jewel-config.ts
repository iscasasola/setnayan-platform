/**
 * 💎 THE JEWELLERY MAKER'S OTHER PIECES — what a couple designs beside the rings, under the same tool (specs
 * RING_MAKER_PLAN_2026-12-12 §11.4: *"Rings only in V1. Earrings and necklaces come later, under the same tool"*; owner
 * 22 Dec 2026: *"keep building the next versions of the makers"*).
 *
 *   · `JewelKind` — the pieces the Jewellery Maker makes. A shop ticks which ones it makes in its library
 *     (`lib/ring-maker.ts` RingShopOptions.pieces); a library saved before this file reads as rings only.
 *   · `EarringConfig` — a pair of earrings: studs, drops or hoops, from the SAME stones, shapes, metals, finishes and
 *     settings the jeweller already offers for rings (no second library to keep).
 *   · `sanitizeJewelConfig(input, offer)` — the server's check against the jeweller's own library. It refuses, never
 *     repairs, as `sanitizeRingConfig` does. `fitJewelConfig` keeps a design inside the offer while it is made.
 *   · `jewelChecks(config)` — the plain rules (a block stops the send; a warning is said).
 *
 * The rings keep their own file (`lib/ring-config.ts`) and their own shape; this file only adds pieces beside them.
 * Pure: no React, no database, no prices.
 */
import {
  RING_FINISHES,
  RING_GEMS,
  RING_METALS,
  RING_ROWS,
  RING_SETTINGS,
  RING_SHAPES,
  cleanRingText,
  f1,
  finishLabel,
  fullRingOffer,
  gemLabel,
  metalLabel,
  settingLabel,
  shapeOf,
  type RingFinish,
  type RingGem,
  type RingMetal,
  type RingOffer,
  type RingRow,
  type RingSetting,
  type RingShape,
} from '@/lib/ring-config';

export const JEWEL_CONFIG_VERSION = 1;

/** The pieces the Jewellery Maker makes. `ring` is the Ring Maker's set (lib/ring-config.ts). */
export const JEWEL_KINDS = [
  { id: 'ring', label: 'Rings', one: 'ring' },
  { id: 'earrings', label: 'Earrings', one: 'pair of earrings' },
  { id: 'necklace', label: 'Necklaces', one: 'necklace' },
  { id: 'headpiece', label: 'Headpieces', one: 'headpiece' },
] as const;
export type JewelKind = (typeof JEWEL_KINDS)[number]['id'];
/** The kinds a design other than a ring can be. */
export type OtherJewelKind = Exclude<JewelKind, 'ring'>;
export const JEWEL_KIND_IDS = JEWEL_KINDS.map((k) => k.id) as JewelKind[];
export const jewelKindLabel = (k: JewelKind) => JEWEL_KINDS.find((x) => x.id === k)?.label ?? k;

// ─────────────────────────────────────────────────────────────────────────────
// Earrings
// ─────────────────────────────────────────────────────────────────────────────

export const EAR_STYLES = [
  { id: 'stud', label: 'Studs', line: 'One stone, close to the ear' },
  { id: 'drop', label: 'Drops', line: 'A stone that hangs below the ear' },
  { id: 'hoop', label: 'Hoops', line: 'A ring of metal, stones if you like' },
] as const;
export type EarStyle = (typeof EAR_STYLES)[number]['id'];

/** How each earring is held on the ear, and the styles each one suits. */
export const EAR_BACKS = [
  { id: 'push', label: 'Push back', styles: ['stud', 'drop'] },
  { id: 'screw', label: 'Screw back', styles: ['stud'] },
  { id: 'hook', label: 'French hook', styles: ['drop'] },
  { id: 'lever', label: 'Lever back', styles: ['drop'] },
  { id: 'hinged', label: 'Hinged snap', styles: ['hoop'] },
] as const satisfies readonly { id: string; label: string; styles: readonly EarStyle[] }[];
export type EarBack = (typeof EAR_BACKS)[number]['id'];
export const earBacksFor = (style: EarStyle): EarBack[] => EAR_BACKS.filter((b) => (b.styles as readonly string[]).includes(style)).map((b) => b.id);

/** The ring settings an earring's stone can sit in (a cathedral's arches and a three-stone need a band). */
export const EAR_SETTINGS = ['prong', 'basket', 'bezel', 'halo'] as const satisfies readonly RingSetting[];
/** The ring finishes an earring takes (milgrain is a band's edge). */
export const EAR_FINISHES = ['polished', 'brushed', 'hammered'] as const satisfies readonly RingFinish[];
/** The stones on the front of a hoop. */
export const EAR_ROWS = ['none', 'pave', 'channel'] as const satisfies readonly RingRow[];
export type EarRow = (typeof EAR_ROWS)[number];

/** mm: the stone's length; the drop from the ear to the bottom of the stone; a hoop across the outside; its wire. */
export const EAR_STONE_MM = { min: 3, max: 12 } as const;
export const EAR_DROP_MM = { min: 8, max: 60 } as const;
export const EAR_HOOP_MM = { min: 10, max: 60 } as const;
export const EAR_WIRE_MM = { min: 1.2, max: 4 } as const;
/** The small stone at the top of a drop, mm across. */
export const EAR_TOP_MM = 3;
/** A hoop needs at least this much wire to hold stones on its front. */
export const EAR_ROW_WIRE_MIN = 1.8;
export const JEWEL_NOTES_MAX = 500;

export type EarringConfig = {
  v: typeof JEWEL_CONFIG_VERSION;
  kind: 'earrings';
  style: EarStyle;
  metal: RingMetal;
  finish: RingFinish;
  gem: RingGem;
  /** The stone (a stud's, or the one at the bottom of a drop). Kept on a hoop so a change of style keeps it. */
  shape: RingShape;
  /** The stone's length, mm. */
  stone: number;
  setting: RingSetting;
  prongs: 4 | 6;
  /** A drop: mm from the ear to the bottom of the stone. */
  drop: number;
  /** A drop: a small stone at the ear above it. */
  top: boolean;
  /** A hoop: mm across the outside. */
  hoop: number;
  /** A hoop: the wire's thickness, mm. */
  wire: number;
  /** A hoop: stones on its front. */
  row: EarRow;
  back: EarBack;
  notes: string;
};

// ─────────────────────────────────────────────────────────────────────────────
// Necklaces and pendants (V2, step 2)
// ─────────────────────────────────────────────────────────────────────────────

/** The chains, each with how much metal it carries for its width (mm³ per mm of chain per mm² of width; est.). */
export const NECK_CHAINS = [
  { id: 'cable', label: 'Cable', line: 'Round links, each turned to the next', k: 0.3 },
  { id: 'curb', label: 'Curb', line: 'Flat, twisted links that lie flat', k: 0.42 },
  { id: 'box', label: 'Box', line: 'Square links, crisp and strong', k: 0.4 },
  { id: 'rope', label: 'Rope', line: 'Twisted strands, bright and full', k: 0.6 },
  { id: 'snake', label: 'Snake', line: 'One smooth, supple line', k: 0.5 },
] as const;
export type NeckChain = (typeof NECK_CHAINS)[number]['id'];

/** The trade's named lengths, cm (the couple can pick any length between). */
export const NECK_LENGTHS = [
  { id: 40, label: 'Choker', line: '40 cm, round the base of the neck' },
  { id: 45, label: 'Princess', line: '45 cm, at the collarbone' },
  { id: 55, label: 'Matinee', line: '55 cm, just above the neckline' },
  { id: 75, label: 'Opera', line: '75 cm, at the breastbone' },
] as const;
export const NECK_LENGTH_CM = { min: 35, max: 90 } as const;
export const NECK_WIDTH_MM = { min: 0.8, max: 4 } as const;
export const NECK_STONE_MM = { min: 3, max: 14 } as const;

export const NECK_CLASPS = [
  { id: 'lobster', label: 'Lobster clasp' },
  { id: 'spring', label: 'Spring ring' },
  { id: 'box', label: 'Box clasp' },
] as const;
export type NeckClasp = (typeof NECK_CLASPS)[number]['id'];

export const NECK_BAILS = [
  { id: 'fixed', label: 'Fixed bail', line: 'The pendant stays centred' },
  { id: 'sliding', label: 'Sliding bail', line: 'The pendant moves on the chain' },
] as const;
export type NeckBail = (typeof NECK_BAILS)[number]['id'];
/** The bail's opening, mm: a chain wider than this cannot pass through it. */
export const NECK_BAIL_MM = 3;

export type NecklaceConfig = {
  v: typeof JEWEL_CONFIG_VERSION;
  kind: 'necklace';
  chain: NeckChain;
  /** cm, end to end with the clasp closed. */
  length: number;
  /** The chain's width, mm. */
  width: number;
  clasp: NeckClasp;
  metal: RingMetal;
  finish: RingFinish;
  gem: RingGem;
  /** A pendant on the chain: one stone in its setting, built from the ring's own parts. */
  pendant: boolean;
  shape: RingShape;
  /** The pendant stone's length, mm. */
  stone: number;
  setting: RingSetting;
  prongs: 4 | 6;
  bail: NeckBail;
  notes: string;
};

export function startingNecklace(): NecklaceConfig {
  return { v: JEWEL_CONFIG_VERSION, kind: 'necklace', chain: 'cable', length: 45, width: 1.4, clasp: 'lobster', metal: 'white', finish: 'polished', gem: 'diamond', pendant: true, shape: 'oval', stone: 8, setting: 'halo', prongs: 4, bail: 'fixed', notes: '' };
}

// ─────────────────────────────────────────────────────────────────────────────
// Bridal headpieces and flower-girl tiaras (V2, step 3)
// ─────────────────────────────────────────────────────────────────────────────

export const HEAD_BASES = [
  { id: 'tiara', label: 'Tiara', line: 'Rises to a peak at the front' },
  { id: 'band', label: 'Headband', line: 'A low band worn over the head' },
  { id: 'comb', label: 'Hair comb', line: 'A spray on a comb, slid into the hair' },
] as const;
export type HeadBase = (typeof HEAD_BASES)[number]['id'];

export const HEAD_WEARERS = [
  { id: 'bride', label: 'Bride', line: 'An adult’s head' },
  { id: 'child', label: 'Flower girl', line: 'A child’s head, smaller and lighter' },
] as const;
export type HeadWearer = (typeof HEAD_WEARERS)[number]['id'];

/** The metal shapes worked along the frame. */
export const HEAD_MOTIFS = [
  { id: 'leaf', label: 'Leaves', line: 'Small metal leaves along the top' },
  { id: 'vine', label: 'Vine', line: 'A winding vine with leaves' },
  { id: 'scroll', label: 'Scrolls', line: 'Curled scrolls, a vintage line' },
  { id: 'bars', label: 'Clean bars', line: 'Straight uprights, modern' },
] as const;
export type HeadMotif = (typeof HEAD_MOTIFS)[number]['id'];

export const HEAD_ACCENTS = [
  { id: 'stones', label: 'Stones' },
  { id: 'pearls', label: 'Pearls' },
  { id: 'both', label: 'Stones & pearls' },
  { id: 'none', label: 'Metal only' },
] as const;
export type HeadAccent = (typeof HEAD_ACCENTS)[number]['id'];

/** The span across the front, straight end to end, mm, by wearer (a comb is the comb's own width). */
export const HEAD_SPAN_MM = { bride: { min: 60, max: 150 }, child: { min: 50, max: 125 } } as const;
/** The height above the band at its highest, mm (a headband's motif stays low). */
export const HEAD_HEIGHT_MM = { min: 6, max: 60 } as const;
export const HEAD_STONE_MM = { min: 1.5, max: 5 } as const;
export const HEAD_PEARL_MM = { min: 3, max: 8 } as const;
/** A flower girl's tiara above this height is heavy and tall for a child. */
export const HEAD_CHILD_HEIGHT_MAX = 35;

export type HeadpieceConfig = {
  v: typeof JEWEL_CONFIG_VERSION;
  kind: 'headpiece';
  base: HeadBase;
  wearer: HeadWearer;
  /** mm across the front. */
  span: number;
  /** mm at the highest point. */
  height: number;
  motif: HeadMotif;
  accent: HeadAccent;
  gem: RingGem;
  /** The small stones' size, mm. */
  stone: number;
  /** The pearls' size, mm. */
  pearl: number;
  metal: RingMetal;
  finish: RingFinish;
  notes: string;
};

export function startingHeadpiece(wearer: HeadWearer = 'bride'): HeadpieceConfig {
  return wearer === 'child'
    ? { v: JEWEL_CONFIG_VERSION, kind: 'headpiece', base: 'tiara', wearer, span: 95, height: 22, motif: 'leaf', accent: 'pearls', gem: 'diamond', stone: 2, pearl: 4, metal: 'white', finish: 'polished', notes: '' }
    : { v: JEWEL_CONFIG_VERSION, kind: 'headpiece', base: 'tiara', wearer, span: 120, height: 34, motif: 'vine', accent: 'both', gem: 'diamond', stone: 2.5, pearl: 5, metal: 'white', finish: 'polished', notes: '' };
}

/** The headpiece's outline in numbers, the one source the 3D, the counts and the sheet share. */
export function headLayout(c: Pick<HeadpieceConfig, 'base' | 'wearer' | 'span' | 'height' | 'accent' | 'stone' | 'pearl'>) {
  const rx = c.wearer === 'child' ? 62 : 75;
  const rz = c.wearer === 'child' ? 80 : 95;
  const phi = Math.asin(Math.min(1, c.span / 2 / rx));
  /** The arc's length along the front, mm (the band's own length). */
  let arc = 0;
  for (let i = 0, n = 64, px = 0, pz = -rz; i <= n; i++) {
    const a = -phi + (2 * phi * i) / n, x = rx * Math.sin(a), z = -rz * Math.cos(a);
    if (i) arc += Math.hypot(x - px, z - pz);
    px = x;
    pz = z;
  }
  const H = c.base === 'band' ? Math.min(c.height, 14) : c.height;
  /** Where the accents sit along the arc (−1…1), spaced by their own size. */
  const pitch = (mm: number) => Math.max(mm * 1.9, 4);
  const along = (mm: number) => {
    const n = Math.max(1, Math.floor((c.base === 'comb' ? arc * 0.8 : arc) / pitch(mm)));
    return Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -1 + (2 * i) / (n - 1)));
  };
  const stones = c.accent === 'stones' || c.accent === 'both' ? along(c.stone * (c.accent === 'both' ? 2 : 1)) : [];
  const pearls = c.accent === 'pearls' || c.accent === 'both' ? along(c.pearl * (c.accent === 'both' ? 1.6 : 1)) : [];
  return { rx, rz, phi, arc, H, stones, pearls, tines: c.base === 'comb' ? Math.max(5, Math.floor(c.span / 3.2)) : 0, tineMm: c.wearer === 'child' ? 18 : 26 };
}

/** The height of the frame at u (−1…1 along the arc): a tiara peaks at the front, a band and a comb stay even. */
export const headHeightAt = (c: Pick<HeadpieceConfig, 'base'>, H: number, u: number) =>
  c.base === 'tiara' ? 4 + (H - 4) * Math.cos((u * Math.PI) / 2) ** 1.6 : c.base === 'comb' ? H * (0.55 + 0.45 * Math.cos((u * Math.PI) / 2)) : H;

/** Every design other than a ring. */
export type JewelConfig = EarringConfig | NecklaceConfig | HeadpieceConfig;

export const EAR_PRESETS = {
  stud: { style: 'stud', shape: 'round', stone: 5.5, setting: 'prong', prongs: 4, back: 'screw' },
  drop: { style: 'drop', shape: 'pear', stone: 9, setting: 'halo', prongs: 4, back: 'hook' },
  hoop: { style: 'hoop', shape: 'round', stone: 5, setting: 'prong', prongs: 4, back: 'hinged' },
} as const satisfies Record<EarStyle, Pick<EarringConfig, 'style' | 'shape' | 'stone' | 'setting' | 'prongs' | 'back'>>;

export function startingEarrings(style: EarStyle = 'drop'): EarringConfig {
  return { v: JEWEL_CONFIG_VERSION, kind: 'earrings', ...EAR_PRESETS[style], metal: 'white', finish: 'polished', gem: 'diamond', drop: 26, top: true, hoop: 22, wire: 2, row: style === 'hoop' ? 'pave' : 'none', notes: '' };
}

export function startingJewel(kind: OtherJewelKind): JewelConfig {
  switch (kind) {
    case 'earrings':
      return startingEarrings();
    case 'necklace':
      return startingNecklace();
    case 'headpiece':
      return startingHeadpiece();
  }
}

export const isJewelConfig = (c: unknown): c is JewelConfig => !!c && typeof c === 'object' && typeof (c as { kind?: unknown }).kind === 'string' && (c as { kind: string }).kind !== 'ring';
/** The kind of any design, ring or not (a ring's config carries no `kind`). */
export const kindOfDesign = (c: unknown): JewelKind => (isJewelConfig(c) ? c.kind : 'ring');

// ─────────────────────────────────────────────────────────────────────────────
// Words
// ─────────────────────────────────────────────────────────────────────────────

const labelIn = (list: readonly { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;
export const earStyleLabel = (id: EarStyle) => labelIn(EAR_STYLES, id);
export const earBackLabel = (id: EarBack) => labelIn(EAR_BACKS, id);
const STYLE_WORD: Record<EarStyle, string> = { stud: 'Stud earrings', drop: 'Drop earrings', hoop: 'Hoop earrings' };

/** A stone's length, width and estimated carat (the ring's own estimate; always said "est."). */
export function jewelStoneDims(shape: RingShape, L: number): { L: number; W: number; ct: number } {
  const s = shapeOf(shape);
  const W = L / s.r;
  return { L, W, ct: L * W * W * s.d * s.c };
}

/** Does this pair carry a main stone? (A hoop's stones are its row.) */
export const earHasStone = (c: Pick<EarringConfig, 'style'>) => c.style !== 'hoop';

export function earringTitle(c: EarringConfig): string {
  return `${STYLE_WORD[c.style]} · ${metalLabel(c.metal).toLowerCase()}, ${finishLabel(c.finish).toLowerCase()}`;
}

/** The stone in words: "pear diamond 9.0 × 6.0 mm (1.05 ct est. each), halo setting · 4 prongs". */
export function earStoneWords(c: EarringConfig): string {
  const d = jewelStoneDims(c.shape, c.stone);
  return `${shapeOf(c.shape).label.toLowerCase()} ${gemLabel(c.gem).toLowerCase()} ${f1(d.L)} × ${f1(d.W)} mm (${d.ct.toFixed(2)} ct est. each), ${settingLabel(c.setting).toLowerCase()} setting${c.setting !== 'bezel' ? ` · ${c.prongs} prongs` : ''}`;
}

export type JewelDesignRow = { label: string; words: string };

/** The pair in rows — the card, the message and the Send step show these (never a cost). */
export function earringRows(c: EarringConfig): JewelDesignRow[] {
  const rows: JewelDesignRow[] = [];
  if (c.style === 'stud') rows.push({ label: 'Earrings', words: 'A pair of studs' });
  if (c.style === 'drop') rows.push({ label: 'Earrings', words: `A pair of drops, ${f1(c.drop)} mm from the ear to the bottom of the stone` });
  if (c.style === 'hoop') rows.push({ label: 'Earrings', words: `A pair of hoops, ${f1(c.hoop)} mm across, ${f1(c.wire)} mm thick` });
  if (earHasStone(c)) rows.push({ label: 'Stone', words: earStoneWords(c) });
  if (c.style === 'drop' && c.top) rows.push({ label: 'At the ear', words: `a small round ${gemLabel(c.gem).toLowerCase()}, ${f1(EAR_TOP_MM)} mm` });
  if (c.style === 'hoop') rows.push({ label: 'Stones', words: c.row === 'none' ? 'None, plain metal' : `${labelIn(RING_ROWS, c.row)} ${gemLabel(c.gem).toLowerCase()}s on the front` });
  rows.push({ label: 'Back', words: earBackLabel(c.back) });
  rows.push({ label: 'Metal', words: `${metalLabel(c.metal)} · ${finishLabel(c.finish).toLowerCase()}` });
  if (c.notes) rows.push({ label: 'Notes', words: c.notes.replace(/[\r\n]+/g, ' ') });
  return rows;
}

export const neckChainLabel = (id: NeckChain) => labelIn(NECK_CHAINS, id);
export const neckClaspLabel = (id: NeckClasp) => labelIn(NECK_CLASPS, id);
export const neckBailLabel = (id: NeckBail) => labelIn(NECK_BAILS, id);
/** "Princess" for a named length, else null. */
export const neckLengthName = (cm: number) => NECK_LENGTHS.find((l) => l.id === cm)?.label ?? null;

export function necklaceTitle(c: NecklaceConfig): string {
  return `${c.pendant ? 'Pendant necklace' : 'Chain necklace'} · ${metalLabel(c.metal).toLowerCase()}, ${finishLabel(c.finish).toLowerCase()}`;
}

/** The pendant's stone in words (the ring's own words, without the "each"). */
export function pendantWords(c: NecklaceConfig): string {
  const d = jewelStoneDims(c.shape, c.stone);
  return `${shapeOf(c.shape).label.toLowerCase()} ${gemLabel(c.gem).toLowerCase()} ${f1(d.L)} × ${f1(d.W)} mm (${d.ct.toFixed(2)} ct est.), ${settingLabel(c.setting).toLowerCase()} setting${c.setting !== 'bezel' ? ` · ${c.prongs} prongs` : ''}`;
}

export function necklaceRows(c: NecklaceConfig): JewelDesignRow[] {
  const name = neckLengthName(c.length);
  const rows: JewelDesignRow[] = [
    { label: 'Chain', words: `${neckChainLabel(c.chain)} chain, ${f1(c.width)} mm wide` },
    { label: 'Length', words: `${c.length} cm${name ? ` (${name.toLowerCase()})` : ''}` },
    { label: 'Clasp', words: neckClaspLabel(c.clasp) },
  ];
  if (c.pendant) rows.push({ label: 'Pendant', words: `${pendantWords(c)}, on a ${neckBailLabel(c.bail).toLowerCase()}` });
  rows.push({ label: 'Metal', words: `${metalLabel(c.metal)} · ${finishLabel(c.finish).toLowerCase()}` });
  if (c.notes) rows.push({ label: 'Notes', words: c.notes.replace(/[\r\n]+/g, ' ') });
  return rows;
}

export const headBaseLabel = (id: HeadBase) => labelIn(HEAD_BASES, id);
export const headMotifLabel = (id: HeadMotif) => labelIn(HEAD_MOTIFS, id);

/** "Bridal tiara", "Flower-girl headband". */
export function headpieceName(c: Pick<HeadpieceConfig, 'base' | 'wearer'>): string {
  const what = c.base === 'tiara' ? 'tiara' : c.base === 'band' ? 'headband' : 'hair comb';
  return `${c.wearer === 'child' ? 'Flower-girl' : 'Bridal'} ${what}`;
}

export function headpieceTitle(c: HeadpieceConfig): string {
  return `${headpieceName(c)} · ${metalLabel(c.metal).toLowerCase()}, ${finishLabel(c.finish).toLowerCase()}`;
}

/** The accents in words, with their counts from the layout. */
export function headAccentWords(c: HeadpieceConfig): string {
  const l = headLayout(c);
  const parts = [
    l.stones.length ? `about ${l.stones.length} ${gemLabel(c.gem).toLowerCase()} stones, ${f1(c.stone)} mm` : null,
    l.pearls.length ? `about ${l.pearls.length} pearls, ${f1(c.pearl)} mm` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' and ') : 'metal only';
}

export function headpieceRows(c: HeadpieceConfig): JewelDesignRow[] {
  const rows: JewelDesignRow[] = [
    { label: 'Headpiece', words: `${headpieceName(c)}, ${f1(c.span)} mm across the front${c.base !== 'band' ? `, ${f1(c.height)} mm high` : ''}` },
    { label: 'Motif', words: headMotifLabel(c.motif) },
    { label: 'Accents', words: headAccentWords(c) },
    { label: 'Metal', words: `${metalLabel(c.metal)} · ${finishLabel(c.finish).toLowerCase()}` },
  ];
  if (c.notes) rows.push({ label: 'Notes', words: c.notes.replace(/[\r\n]+/g, ' ') });
  return rows;
}

export const jewelTitle = (c: JewelConfig): string => (c.kind === 'necklace' ? necklaceTitle(c) : c.kind === 'headpiece' ? headpieceTitle(c) : earringTitle(c));
export const jewelRows = (c: JewelConfig): JewelDesignRow[] => (c.kind === 'necklace' ? necklaceRows(c) : c.kind === 'headpiece' ? headpieceRows(c) : earringRows(c));

// ─────────────────────────────────────────────────────────────────────────────
// The rules (a block stops the send; the server asks the blocks again)
// ─────────────────────────────────────────────────────────────────────────────

export type JewelChecks = { blocks: string[]; warns: string[]; oks: string[] };

export function jewelChecks(c: JewelConfig): JewelChecks {
  return c.kind === 'necklace' ? necklaceChecks(c) : c.kind === 'headpiece' ? headpieceChecks(c) : earringChecks(c);
}

export function headpieceChecks(c: HeadpieceConfig): JewelChecks {
  const blocks: string[] = [];
  const warns: string[] = [];
  const oks: string[] = [];
  const span = HEAD_SPAN_MM[c.wearer];
  if (c.span > span.max) blocks.push(`${f1(c.span)} mm is wider than a ${c.wearer === 'child' ? 'child’s' : 'bride’s'} head (up to ${f1(span.max)} mm across the front).`);
  else oks.push(`${f1(c.span)} mm across the front, sized for ${c.wearer === 'child' ? 'a flower girl' : 'a bride'}.`);
  if (c.base === 'comb' && c.span > 100) warns.push('a comb wider than 100 mm can lift out of the hair. Two smaller combs hold better.');
  if (c.wearer === 'child' && c.base === 'tiara' && c.height > HEAD_CHILD_HEIGHT_MAX) warns.push(`a tiara over ${HEAD_CHILD_HEIGHT_MAX} mm is tall and heavy for a child. A lower one stays put.`);
  if (c.base === 'tiara' && c.height > c.span * 0.45) warns.push('a tiara much taller than it is wide can tip forward. A wider base steadies it.');
  if (c.accent === 'both' && c.pearl < c.stone + 1) warns.push('pearls this small sit lost among the stones. A size up shows them.');
  if (c.wearer === 'child' && c.metal !== 'white' && c.metal !== 'yellow' && c.metal !== 'rose') warns.push('a lighter metal is kinder for a child to wear.');
  return { blocks, warns, oks };
}

export function necklaceChecks(c: NecklaceConfig): JewelChecks {
  const blocks: string[] = [];
  const warns: string[] = [];
  const oks: string[] = [];
  const name = neckLengthName(c.length);
  oks.push(`${c.length} cm${name ? `, a ${name.toLowerCase()} length` : ''}, closed with a ${neckClaspLabel(c.clasp).toLowerCase()}.`);
  if (c.pendant) {
    const d = jewelStoneDims(c.shape, c.stone);
    if (c.width > NECK_BAIL_MM) blocks.push(`the chain (${f1(c.width)} mm) is wider than the pendant’s bail (${f1(NECK_BAIL_MM)} mm). Pick a finer chain.`);
    else oks.push('the chain passes through the pendant’s bail.');
    if (d.ct > 1.5 && c.width < 1.2) warns.push('a heavy pendant on a fine chain can twist or break. A wider chain holds it better.');
    if (c.chain === 'snake' && c.bail === 'fixed') warns.push('a fixed bail on a snake chain can kink the chain. A sliding bail is kinder to it.');
    if (c.length <= 40 && d.L > 12) warns.push('a large pendant on a choker sits high on the throat.');
  }
  if (c.chain === 'rope' && c.width < 1.2) warns.push('a fine rope chain shows its twist only up close.');
  return { blocks, warns, oks };
}

export function earringChecks(c: EarringConfig): JewelChecks {
  const blocks: string[] = [];
  const warns: string[] = [];
  const oks: string[] = [];
  const d = jewelStoneDims(c.shape, c.stone);
  if (!earBacksFor(c.style).includes(c.back)) blocks.push(`a ${earBackLabel(c.back).toLowerCase()} does not suit ${earStyleLabel(c.style).toLowerCase()}. Pick a back from the list.`);
  if (c.style === 'stud') {
    if (d.L > 9 || (c.setting === 'halo' && d.L > 7.5)) warns.push(`a stud this large (${f1(d.L)} mm${c.setting === 'halo' ? ' with its halo' : ''}) pulls the lobe forward. A screw back holds it better.`);
    else oks.push('the stud sits close to the ear.');
  }
  if (c.style === 'drop') {
    const need = d.L + (c.top ? EAR_TOP_MM + 2 : 2);
    if (c.drop < need) blocks.push(`the drop (${f1(c.drop)} mm) is shorter than what hangs on it (${f1(need)} mm). Make the drop longer or the stone smaller.`);
    else oks.push(`the stone hangs ${f1(c.drop - d.L)} mm below the ear.`);
    if (d.ct > 2.5) warns.push('a heavy stone on a drop stretches the piercing. A lever back holds it closed.');
  }
  if (c.style === 'hoop') {
    if (c.row !== 'none' && c.wire < EAR_ROW_WIRE_MIN) blocks.push(`stones need a hoop at least ${f1(EAR_ROW_WIRE_MIN)} mm thick.`);
    if (c.wire * 6 > c.hoop) warns.push('a thick wire on a small hoop is heavy and stiff to close.');
    if (c.row === 'none') oks.push('plain hoops, one metal.');
    else if (c.wire >= EAR_ROW_WIRE_MIN) oks.push('the hoop is thick enough for its stones.');
  }
  oks.push('a matching pair: both earrings are made the same.');
  return { blocks, warns, oks };
}

// ─────────────────────────────────────────────────────────────────────────────
// What the jeweller offers, and the server's check
// ─────────────────────────────────────────────────────────────────────────────

/** The jeweller's library as the ids a couple may pick, rings and the other pieces (`lib/ring-maker.ts` jewelOfferOf). */
export type JewelOffer = RingOffer & {
  pieces: readonly JewelKind[];
  earStyles: readonly EarStyle[];
  earBacks: readonly EarBack[];
  /** Necklaces (V2 step 2): the chains, the clasps, and whether the jeweller makes pendants. */
  neckChains: readonly NeckChain[];
  neckClasps: readonly NeckClasp[];
  pendants: boolean;
  /** Headpieces (V2 step 3): the bases, the motifs, pearls, and who they are made for. */
  headBases: readonly HeadBase[];
  headMotifs: readonly HeadMotif[];
  pearls: boolean;
  headWearers: readonly HeadWearer[];
};

export const fullJewelOffer = (): JewelOffer => ({
  ...fullRingOffer(),
  pieces: JEWEL_KIND_IDS,
  earStyles: EAR_STYLES.map((s) => s.id),
  earBacks: EAR_BACKS.map((b) => b.id),
  neckChains: NECK_CHAINS.map((c) => c.id),
  neckClasps: NECK_CLASPS.map((c) => c.id),
  pendants: true,
  headBases: HEAD_BASES.map((b) => b.id),
  headMotifs: HEAD_MOTIFS.map((m) => m.id),
  pearls: true,
  headWearers: HEAD_WEARERS.map((w) => w.id),
});

/** An offer read from anywhere (an older open, the admin preview) as a full JewelOffer: no pieces listed = rings only. */
export function jewelOfferFrom(o: RingOffer | JewelOffer | undefined): JewelOffer {
  if (!o) return fullJewelOffer();
  const j = o as Partial<JewelOffer>;
  return { ...o, pieces: j.pieces ?? ['ring'], earStyles: j.earStyles ?? [], earBacks: j.earBacks ?? [], neckChains: j.neckChains ?? [], neckClasps: j.neckClasps ?? [], pendants: j.pendants ?? false, headBases: j.headBases ?? [], headMotifs: j.headMotifs ?? [], pearls: j.pearls ?? false, headWearers: j.headWearers ?? [] };
}

/** What an earring may be made of, from the offer. */
export function earOffer(o: JewelOffer) {
  return {
    styles: EAR_STYLES.filter((s) => o.earStyles.includes(s.id)),
    backs: EAR_BACKS.filter((b) => o.earBacks.includes(b.id)),
    settings: RING_SETTINGS.filter((s) => (EAR_SETTINGS as readonly string[]).includes(s.id) && o.settings.includes(s.id)),
    finishes: RING_FINISHES.filter((f) => (EAR_FINISHES as readonly string[]).includes(f.id) && o.finishes.includes(f.id)),
    rows: RING_ROWS.filter((r): r is Extract<(typeof RING_ROWS)[number], { id: EarRow }> => (EAR_ROWS as readonly string[]).includes(r.id) && o.rows.includes(r.id)),
    shapes: RING_SHAPES.filter((s) => o.shapes.includes(s.id)),
    gems: RING_GEMS.filter((g) => o.gems.includes(g.id)),
    metals: RING_METALS.filter((m) => o.metals.includes(m.id)),
  };
}

/** What a necklace may be made of, from the offer (the pendant takes the earrings' settings: no band, no arches). */
export function neckOffer(o: JewelOffer) {
  return {
    chains: NECK_CHAINS.filter((c) => o.neckChains.includes(c.id)),
    clasps: NECK_CLASPS.filter((c) => o.neckClasps.includes(c.id)),
    pendants: o.pendants,
    settings: RING_SETTINGS.filter((s) => (EAR_SETTINGS as readonly string[]).includes(s.id) && o.settings.includes(s.id)),
    finishes: RING_FINISHES.filter((f) => (EAR_FINISHES as readonly string[]).includes(f.id) && o.finishes.includes(f.id)),
    shapes: RING_SHAPES.filter((s) => o.shapes.includes(s.id)),
    gems: RING_GEMS.filter((g) => o.gems.includes(g.id)),
    metals: RING_METALS.filter((m) => o.metals.includes(m.id)),
  };
}

/** What a headpiece may be made of, from the offer. */
export function headOffer(o: JewelOffer) {
  return {
    bases: HEAD_BASES.filter((b) => o.headBases.includes(b.id)),
    motifs: HEAD_MOTIFS.filter((m) => o.headMotifs.includes(m.id)),
    wearers: HEAD_WEARERS.filter((w) => o.headWearers.includes(w.id)),
    accents: HEAD_ACCENTS.filter((a) => (a.id !== 'pearls' && a.id !== 'both') || o.pearls).filter((a) => (a.id !== 'stones' && a.id !== 'both') || o.gems.length > 0),
    finishes: RING_FINISHES.filter((f) => (EAR_FINISHES as readonly string[]).includes(f.id) && o.finishes.includes(f.id)),
    gems: RING_GEMS.filter((g) => o.gems.includes(g.id)),
    metals: RING_METALS.filter((m) => o.metals.includes(m.id)),
  };
}

export type JewelConfigRefusal = 'shape' | 'not_offered' | 'blocked';

const isNum = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isIn = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const ids = <T extends { id: string }>(list: readonly T[]) => list.map((x) => x.id) as T['id'][];

/** The server's check of a non-ring design against the jeweller's offer — refuses, never repairs. */
export function sanitizeJewelConfig(input: unknown, offer: JewelOffer): { ok: true; config: JewelConfig } | { ok: false; reason: JewelConfigRefusal } {
  const no = (reason: JewelConfigRefusal) => ({ ok: false as const, reason });
  if (!input || typeof input !== 'object' || Array.isArray(input)) return no('shape');
  const r = input as Record<string, unknown>;
  if (r.v !== JEWEL_CONFIG_VERSION) return no('shape');
  if (r.kind === 'necklace') return sanitizeNecklace(r, offer);
  if (r.kind === 'headpiece') return sanitizeHeadpiece(r, offer);
  if (r.kind !== 'earrings') return no('shape');
  if (!isIn(ids(EAR_STYLES), r.style) || !isIn(ids(EAR_BACKS), r.back) || !isIn(ids(RING_METALS), r.metal) || !isIn(EAR_FINISHES, r.finish) || !isIn(ids(RING_GEMS), r.gem)) return no('shape');
  if (!isIn(ids(RING_SHAPES), r.shape) || !isIn(EAR_SETTINGS, r.setting) || (r.prongs !== 4 && r.prongs !== 6) || !isIn(EAR_ROWS, r.row) || typeof r.top !== 'boolean') return no('shape');
  if (!isNum(r.stone, EAR_STONE_MM.min, EAR_STONE_MM.max) || !isNum(r.drop, EAR_DROP_MM.min, EAR_DROP_MM.max) || !isNum(r.hoop, EAR_HOOP_MM.min, EAR_HOOP_MM.max) || !isNum(r.wire, EAR_WIRE_MM.min, EAR_WIRE_MM.max)) return no('shape');
  if (typeof r.notes !== 'string') return no('shape');
  // What the jeweller makes: the piece, its style and back, and every part the pair actually uses.
  if (!offer.pieces.includes('earrings') || !isIn(offer.earStyles, r.style) || !isIn(offer.earBacks, r.back)) return no('not_offered');
  if (!isIn(offer.metals, r.metal) || !isIn(offer.finishes, r.finish) || !isIn(offer.gems, r.gem)) return no('not_offered');
  if (r.style !== 'hoop' && (!isIn(offer.shapes, r.shape) || !isIn(offer.settings, r.setting))) return no('not_offered');
  if (r.style === 'hoop' && !isIn(offer.rows, r.row)) return no('not_offered');
  const round1 = (v: number) => Math.round(v * 10) / 10;
  const config: EarringConfig = {
    v: JEWEL_CONFIG_VERSION,
    kind: 'earrings',
    style: r.style,
    metal: r.metal,
    finish: r.finish,
    gem: r.gem,
    shape: r.shape,
    stone: round1(r.stone),
    setting: r.setting,
    prongs: r.prongs,
    drop: round1(r.drop),
    top: r.top,
    hoop: round1(r.hoop),
    wire: round1(r.wire),
    row: r.row,
    back: r.back,
    notes: r.notes.replace(/\r/g, '').trim().slice(0, JEWEL_NOTES_MAX),
  };
  if (jewelChecks(config).blocks.length) return no('blocked');
  return { ok: true, config };
}

function sanitizeNecklace(r: Record<string, unknown>, offer: JewelOffer): { ok: true; config: JewelConfig } | { ok: false; reason: JewelConfigRefusal } {
  const no = (reason: JewelConfigRefusal) => ({ ok: false as const, reason });
  if (!isIn(ids(NECK_CHAINS), r.chain) || !isIn(ids(NECK_CLASPS), r.clasp) || !isIn(ids(NECK_BAILS), r.bail) || !isIn(ids(RING_METALS), r.metal) || !isIn(EAR_FINISHES, r.finish) || !isIn(ids(RING_GEMS), r.gem)) return no('shape');
  if (!isIn(ids(RING_SHAPES), r.shape) || !isIn(EAR_SETTINGS, r.setting) || (r.prongs !== 4 && r.prongs !== 6) || typeof r.pendant !== 'boolean') return no('shape');
  if (!Number.isInteger(r.length) || !isNum(r.length, NECK_LENGTH_CM.min, NECK_LENGTH_CM.max) || !isNum(r.width, NECK_WIDTH_MM.min, NECK_WIDTH_MM.max) || !isNum(r.stone, NECK_STONE_MM.min, NECK_STONE_MM.max)) return no('shape');
  if (typeof r.notes !== 'string') return no('shape');
  if (!offer.pieces.includes('necklace') || !isIn(offer.neckChains, r.chain) || !isIn(offer.neckClasps, r.clasp)) return no('not_offered');
  if (!isIn(offer.metals, r.metal) || !isIn(offer.finishes, r.finish)) return no('not_offered');
  if (r.pendant && (!offer.pendants || !isIn(offer.gems, r.gem) || !isIn(offer.shapes, r.shape) || !isIn(offer.settings, r.setting))) return no('not_offered');
  const config: NecklaceConfig = {
    v: JEWEL_CONFIG_VERSION,
    kind: 'necklace',
    chain: r.chain,
    length: r.length,
    width: Math.round(r.width * 10) / 10,
    clasp: r.clasp,
    metal: r.metal,
    finish: r.finish,
    gem: r.gem,
    pendant: r.pendant,
    shape: r.shape,
    stone: Math.round(r.stone * 10) / 10,
    setting: r.setting,
    prongs: r.prongs,
    bail: r.bail,
    notes: r.notes.replace(/\r/g, '').trim().slice(0, JEWEL_NOTES_MAX),
  };
  if (jewelChecks(config).blocks.length) return no('blocked');
  return { ok: true, config };
}

function sanitizeHeadpiece(r: Record<string, unknown>, offer: JewelOffer): { ok: true; config: JewelConfig } | { ok: false; reason: JewelConfigRefusal } {
  const no = (reason: JewelConfigRefusal) => ({ ok: false as const, reason });
  if (!isIn(ids(HEAD_BASES), r.base) || !isIn(ids(HEAD_WEARERS), r.wearer) || !isIn(ids(HEAD_MOTIFS), r.motif) || !isIn(ids(HEAD_ACCENTS), r.accent)) return no('shape');
  if (!isIn(ids(RING_METALS), r.metal) || !isIn(EAR_FINISHES, r.finish) || !isIn(ids(RING_GEMS), r.gem) || typeof r.notes !== 'string') return no('shape');
  if (!isNum(r.span, HEAD_SPAN_MM.child.min, HEAD_SPAN_MM.bride.max) || !isNum(r.height, HEAD_HEIGHT_MM.min, HEAD_HEIGHT_MM.max)) return no('shape');
  if (!isNum(r.stone, HEAD_STONE_MM.min, HEAD_STONE_MM.max) || !isNum(r.pearl, HEAD_PEARL_MM.min, HEAD_PEARL_MM.max)) return no('shape');
  if (r.span < HEAD_SPAN_MM[r.wearer].min) return no('shape');
  if (!offer.pieces.includes('headpiece') || !isIn(offer.headBases, r.base) || !isIn(offer.headMotifs, r.motif) || !isIn(offer.headWearers, r.wearer)) return no('not_offered');
  if (!isIn(offer.metals, r.metal) || !isIn(offer.finishes, r.finish)) return no('not_offered');
  const stones = r.accent === 'stones' || r.accent === 'both';
  const pearls = r.accent === 'pearls' || r.accent === 'both';
  if ((stones && !isIn(offer.gems, r.gem)) || (pearls && !offer.pearls)) return no('not_offered');
  const config: HeadpieceConfig = {
    v: JEWEL_CONFIG_VERSION,
    kind: 'headpiece',
    base: r.base,
    wearer: r.wearer,
    span: Math.round(r.span),
    height: Math.round(r.height),
    motif: r.motif,
    accent: r.accent,
    gem: r.gem,
    stone: Math.round(r.stone * 10) / 10,
    pearl: Math.round(r.pearl * 10) / 10,
    metal: r.metal,
    finish: r.finish,
    notes: r.notes.replace(/\r/g, '').trim().slice(0, JEWEL_NOTES_MAX),
  };
  if (jewelChecks(config).blocks.length) return no('blocked');
  return { ok: true, config };
}

/**
 * Keep a design inside the jeweller's offer while it is being made: a pick the jeweller does not offer moves to their
 * first offered one, and the back follows the style. Never used on the server (it refuses).
 */
export function fitJewelConfig(c: JewelConfig, offer: JewelOffer): JewelConfig {
  const pick = <T extends string>(list: readonly T[], v: T): T => (list.includes(v) ? v : (list[0] ?? v));
  if (c.kind === 'headpiece') {
    const h = headOffer(offer);
    const wearer = pick(h.wearers.map((x) => x.id), c.wearer);
    const span = HEAD_SPAN_MM[wearer];
    return {
      ...c,
      base: pick(h.bases.map((x) => x.id), c.base),
      motif: pick(h.motifs.map((x) => x.id), c.motif),
      wearer,
      span: Math.min(span.max, Math.max(span.min, c.span)),
      accent: pick(h.accents.map((x) => x.id), c.accent),
      metal: pick(h.metals.map((m) => m.id), c.metal),
      finish: pick(h.finishes.map((f) => f.id), c.finish),
      gem: pick(h.gems.map((g) => g.id), c.gem),
    };
  }
  if (c.kind === 'necklace') {
    const n = neckOffer(offer);
    return {
      ...c,
      chain: pick(n.chains.map((x) => x.id), c.chain),
      clasp: pick(n.clasps.map((x) => x.id), c.clasp),
      metal: pick(n.metals.map((m) => m.id), c.metal),
      finish: pick(n.finishes.map((f) => f.id), c.finish),
      gem: pick(n.gems.map((g) => g.id), c.gem),
      shape: pick(n.shapes.map((s) => s.id), c.shape),
      setting: pick(n.settings.map((s) => s.id), c.setting),
      pendant: c.pendant && n.pendants,
    };
  }
  return fitEarrings(c, offer);
}

function fitEarrings(c: EarringConfig, offer: JewelOffer): JewelConfig {
  const e = earOffer(offer);
  const pick = <T extends string>(list: readonly T[], v: T): T => (list.includes(v) ? v : (list[0] ?? v));
  const style = pick(e.styles.map((s) => s.id), c.style);
  const backs = e.backs.map((b) => b.id).filter((b) => earBacksFor(style).includes(b));
  return {
    ...c,
    style,
    back: pick(backs.length ? backs : earBacksFor(style), c.back),
    metal: pick(e.metals.map((m) => m.id), c.metal),
    finish: pick(e.finishes.map((f) => f.id), c.finish),
    gem: pick(e.gems.map((g) => g.id), c.gem),
    shape: pick(e.shapes.map((s) => s.id), c.shape),
    setting: pick(e.settings.map((s) => s.id), c.setting),
    row: pick(e.rows.map((r) => r.id), c.row) as EarRow,
  };
}

export const JEWEL_CONFIG_REFUSAL_WORDS: Record<JewelConfigRefusal | 'unread', string> = {
  shape: 'Your design could not be read. Start it again.',
  not_offered: 'Your design picks something this jeweller no longer offers. Open the maker again and pick from their list.',
  blocked: 'Your design has something marked ✕ in Check. Fix it, then send.',
  unread: "We couldn't check your design against the jeweller's Jewellery Maker, so nothing was sent. Try again.",
};

export const cleanJewelText = cleanRingText;

// ─────────────────────────────────────────────────────────────────────────────
// Shared numbers the 3D, the quote and the build sheet all read (so they describe one pair)
// ─────────────────────────────────────────────────────────────────────────────

/** A hoop's stones on its front: their size (mm) and their angles round the hoop (0 = the bottom), the hinge left bare. */
export function hoopRow(c: Pick<EarringConfig, 'hoop' | 'wire' | 'row'>): { ds: number; angles: number[] } {
  if (c.row === 'none') return { ds: 0, angles: [] };
  const ds = Math.min(1.9, Math.max(1, c.wire * 0.62));
  const R = (c.hoop - c.wire) / 2;
  const span = Math.PI - (32 * Math.PI) / 180;
  const dth = (ds * (c.row === 'channel' ? 1 : 1.1)) / Math.max(R, 1);
  const n = Math.floor(span / dth);
  return { ds, angles: Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * dth) };
}

/** A halo's small stones round a stone of this outline (about; the ring's own count). */
export const haloStoneCount = (shape: RingShape, L: number): number => {
  const d = jewelStoneDims(shape, L);
  return Math.max(12, Math.round((Math.PI * (d.L + d.W)) / 2 / 1.25));
};
