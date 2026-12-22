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

/** Every design other than a ring. */
export type JewelConfig = EarringConfig;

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

export const jewelTitle = (c: JewelConfig): string => earringTitle(c);
export const jewelRows = (c: JewelConfig): JewelDesignRow[] => earringRows(c);

// ─────────────────────────────────────────────────────────────────────────────
// The rules (a block stops the send; the server asks the blocks again)
// ─────────────────────────────────────────────────────────────────────────────

export type JewelChecks = { blocks: string[]; warns: string[]; oks: string[] };

export function jewelChecks(c: JewelConfig): JewelChecks {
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
};

export const fullJewelOffer = (): JewelOffer => ({
  ...fullRingOffer(),
  pieces: JEWEL_KIND_IDS,
  earStyles: EAR_STYLES.map((s) => s.id),
  earBacks: EAR_BACKS.map((b) => b.id),
});

/** An offer read from anywhere (an older open, the admin preview) as a full JewelOffer: no pieces listed = rings only. */
export function jewelOfferFrom(o: RingOffer | JewelOffer | undefined): JewelOffer {
  if (!o) return fullJewelOffer();
  const j = o as Partial<JewelOffer>;
  return { ...o, pieces: j.pieces ?? ['ring'], earStyles: j.earStyles ?? [], earBacks: j.earBacks ?? [] };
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

/**
 * Keep a design inside the jeweller's offer while it is being made: a pick the jeweller does not offer moves to their
 * first offered one, and the back follows the style. Never used on the server (it refuses).
 */
export function fitJewelConfig(c: JewelConfig, offer: JewelOffer): JewelConfig {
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
