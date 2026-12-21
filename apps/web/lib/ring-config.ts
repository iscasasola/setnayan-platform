/**
 * 💍 THE RING MAKER'S DESIGN — what a couple designs in "Design a ring" (specs RING_MAKER_PLAN_2026-12-12 §4 · §5;
 * owner 21 Dec 2026: *"make ring maker and other makers live"*). The catalogue numbers are the approved prototype's
 * (`ring-maker-r0`, the R4 version), so the 3D (`lib/ring-3d/engine.ts`) and these words always describe one ring.
 *
 *   · `RingConfig` — the set: one to three pieces (an engagement ring, bands, an enhancer), each with its band, and the
 *     engagement ring with its setting and centre stone; one metal, finish and stone kind for the set (a piece may
 *     change its metal or finish on purpose); a size per hand in mm round the inside, or "Not sure yet"; the engraving.
 *   · `sanitizeRingConfig(input, offer)` — the server's check against the jeweller's own library (`RingOffer`). It
 *     refuses, never repairs: a design names only what the jeweller offers.
 *   · `ringChecks(config)` — the set rules that need no 3D (§5): the blocks (one size unless Expert; a stone bigger than
 *     its setting allows) and the plain warnings. The 3D adds how each band fits its setting.
 *
 * 📏 The size is stored as the INSIDE CIRCUMFERENCE IN MM. The size NUMBER is the jeweller's own label on it, from the
 * scale their shop uses (`lib/ring-maker.ts`); no conversion table is invented here (plan §6).
 *
 * Pure: no React, no database, no prices.
 */

export const RING_CONFIG_VERSION = 1;

type Opt<K extends string> = { id: K; label: string };

/** The stone shapes: r = length ÷ width, f = facets round the girdle, c·d = the carat estimate's factors (est.). */
export const RING_SHAPES = [
  { id: 'round', label: 'Round', r: 1, f: 16, c: 0.0061, d: 0.61 },
  { id: 'oval', label: 'Oval', r: 1.4, f: 16, c: 0.0062, d: 0.61 },
  { id: 'princess', label: 'Princess', r: 1, f: 16, c: 0.0083, d: 0.7 },
  { id: 'cushion', label: 'Cushion', r: 1.1, f: 16, c: 0.00815, d: 0.64 },
  { id: 'emerald', label: 'Emerald', r: 1.4, f: 8, c: 0.0092, d: 0.64 },
  { id: 'pear', label: 'Pear', r: 1.5, f: 18, c: 0.00615, d: 0.61 },
  { id: 'marquise', label: 'Marquise', r: 2, f: 16, c: 0.0058, d: 0.61 },
  { id: 'radiant', label: 'Radiant', r: 1.25, f: 16, c: 0.0081, d: 0.64 },
  { id: 'heart', label: 'Heart', r: 0.95, f: 20, c: 0.0059, d: 0.6 },
] as const;
export type RingShape = (typeof RING_SHAPES)[number]['id'];

export const RING_SETTINGS = [
  { id: 'prong', label: 'Prongs' },
  { id: 'bezel', label: 'Bezel' },
  { id: 'halo', label: 'Halo' },
  { id: 'cathedral', label: 'Cathedral' },
  { id: 'basket', label: 'Basket' },
  { id: 'three', label: 'Three-stone' },
] as const satisfies readonly Opt<string>[];
export type RingSetting = (typeof RING_SETTINGS)[number]['id'];

export const RING_PROFILES = [
  { id: 'flat', label: 'Flat' },
  { id: 'comfort', label: 'Comfort-fit' },
  { id: 'dshape', label: 'D-shape' },
  { id: 'knife', label: 'Knife-edge' },
] as const satisfies readonly Opt<string>[];
export type RingProfile = (typeof RING_PROFILES)[number]['id'];

export const RING_ROWS = [
  { id: 'none', label: 'None' },
  { id: 'pave', label: 'Pavé' },
  { id: 'channel', label: 'Channel' },
  { id: 'half', label: 'Half-eternity' },
  { id: 'full', label: 'Eternity' },
] as const satisfies readonly Opt<string>[];
export type RingRow = (typeof RING_ROWS)[number]['id'];

/** The setting's height: mm the stone sits above the band (the prototype's numbers). */
export const RING_HEIGHTS = [
  { id: 'low', label: 'Low', mm: 0.3 },
  { id: 'medium', label: 'Medium', mm: 1.5 },
  { id: 'high', label: 'High', mm: 2.7 },
] as const;
export type RingHeight = (typeof RING_HEIGHTS)[number]['id'];

/** The metal colours (f0 = how much of each colour the polished alloy reflects; the 3D's numbers). */
export const RING_METALS = [
  { id: 'yellow', label: 'Yellow gold', hex: '#e6bd68' },
  { id: 'white', label: 'White gold', hex: '#e4e3df' },
  { id: 'rose', label: 'Rose gold', hex: '#e2a78f' },
  { id: 'two', label: 'Two-tone', hex: '#e6bd68' },
] as const;
export type RingMetal = (typeof RING_METALS)[number]['id'];

export const RING_FINISHES = [
  { id: 'polished', label: 'Polished' },
  { id: 'brushed', label: 'Brushed' },
  { id: 'hammered', label: 'Hammered' },
  { id: 'milgrain', label: 'Milgrain edge' },
] as const satisfies readonly Opt<string>[];
export type RingFinish = (typeof RING_FINISHES)[number]['id'];

export const RING_GEMS = [
  { id: 'diamond', label: 'Diamond', hex: '#ffffff' },
  { id: 'sapphire', label: 'Sapphire', hex: '#3d63d8' },
  { id: 'emerald', label: 'Emerald', hex: '#2fae72' },
  { id: 'ruby', label: 'Ruby', hex: '#e0364f' },
] as const;
export type RingGem = (typeof RING_GEMS)[number]['id'];

export const RING_TIPS = [
  { id: 'none', label: 'None' },
  { id: 'round', label: 'Round' },
  { id: 'marquise', label: 'Marquise' },
] as const satisfies readonly Opt<string>[];
export type RingTip = (typeof RING_TIPS)[number]['id'];

export const RING_LEVELS = [
  { id: 'basic', label: 'Basic' },
  { id: 'complete', label: 'Complete' },
  { id: 'expert', label: 'Expert' },
] as const satisfies readonly Opt<string>[];
export type RingLevel = (typeof RING_LEVELS)[number]['id'];

/** The plain hands' skin tones (the couple picks; a picture, not a person). */
export const RING_TONES = ['#f6dcc8', '#edc7a6', '#d9a77f', '#c08a62', '#96633f', '#5f3d28'] as const;

export const RING_SIZE_WAYS = [
  { id: 'measured', label: 'My jeweller measured it', line: 'Type the number in' },
  { id: 'sizer', label: 'Print a paper sizer', line: 'A strip at true size' },
  { id: 'worn', label: 'A ring already worn', line: 'Match it on this screen' },
  { id: 'unsure', label: 'Not sure yet', line: 'Design now, size later' },
] as const;
export type RingSizeWay = (typeof RING_SIZE_WAYS)[number]['id'];

/** The prototype's sample limits for "a stone bigger than its setting allows" (mm). */
export const RING_STONE_LIMIT = { W: 11, L: 13, W3: 8 } as const;
/** mm round the inside, used ONLY to draw a hand whose size is "Not sure yet" — never stored, never a size. */
export const RING_DRAWN_MM = { a: 54, b: 62 } as const;
/** The sizes a person can have, in mm round the inside (the prototype's bounds). */
export const RING_SIZE_MM = { min: 40, max: 76 } as const;
export const RING_BAND = { width: { min: 1.2, max: 6 }, thick: { min: 1.2, max: 2.6 } } as const;
export const RING_STONE_MM = { min: 4, max: 14 } as const;
export const RING_DSIZE_MM = { min: -3, max: 3 } as const;
export const RING_ENGRAVE_MAX = 28;
export const RING_NOTES_MAX = 500;
export const RING_MAX_PIECES = 3;

export type RingRole = 'eng' | 'band' | 'enhancer';
export type RingHand = 'a' | 'b';
export type RingPos = 'centre' | 'above' | 'below' | 'both';

export type RingPiece = {
  /** "p1" … — stable within one design (the engraving names its piece by it). */
  id: string;
  role: RingRole;
  /** Whose hand: Partner 1 (a) or Partner 2 (b). */
  w: RingHand;
  /** On a hand with an engagement ring: above or below it (an enhancer: both); on its own: centre. */
  pos: RingPos;
  profile: RingProfile;
  /** mm */
  width: number;
  /** mm */
  thick: number;
  row: RingRow;
  // The engagement ring's head (kept on every piece so the 3D reads one shape; only `eng` uses them).
  setting: RingSetting;
  prongs: 4 | 6;
  height: RingHeight;
  shape: RingShape;
  /** The centre stone's length, mm. */
  stone: number;
  // A band beside the engagement ring.
  fit: 'contour' | 'straight';
  tip: RingTip;
  /** null = the set's metal / finish. */
  metal: RingMetal | null;
  finish: RingFinish | null;
  /** Expert only: this piece's size differs from its hand's, mm round the inside. */
  dsize: number;
};

export type RingWearer = { size: number | null; how: RingSizeWay; tone: number; build: 'slender' | 'broad' };

export type RingConfig = {
  v: typeof RING_CONFIG_VERSION;
  level: RingLevel;
  preset: RingPresetKey | 'custom';
  pieces: RingPiece[];
  metal: RingMetal;
  finish: RingFinish;
  gem: RingGem;
  who: { a: RingWearer; b: RingWearer };
  engrave: { text: string; pid: string | null };
  notes: string;
};

const ENG_BASE: Omit<RingPiece, 'id'> = { role: 'eng', w: 'a', pos: 'centre', profile: 'comfort', width: 2, thick: 1.7, row: 'none', setting: 'prong', prongs: 4, height: 'low', shape: 'round', stone: 6.5, fit: 'contour', tip: 'none', metal: null, finish: null, dsize: 0 };
const BAND_BASE: Omit<RingPiece, 'id'> = { ...ENG_BASE, role: 'band', pos: 'below', thick: 1.6 };
const eng = (id: string, o: Partial<RingPiece> = {}): RingPiece => ({ ...ENG_BASE, ...o, id });
const band = (id: string, o: Partial<RingPiece> = {}): RingPiece => ({ ...BAND_BASE, ...o, id });

/** The prototype's six starting sets (plan §4.1). */
export const RING_PRESETS = {
  one: { label: 'One ring', line: 'An engagement ring on its own', count: 1, make: () => [eng('p1', { prongs: 6 })] },
  two: { label: 'Ring + band', line: 'A band that tucks under the ring', count: 2, make: () => [eng('p1', { shape: 'oval', stone: 8, setting: 'basket' }), band('p2', { row: 'half' })] },
  three: {
    label: 'Ring + a band each side',
    line: 'Three pieces that read as one',
    count: 3,
    make: () => [eng('p1', { shape: 'pear', stone: 8.4, setting: 'halo', row: 'pave' }), band('p2', { pos: 'above', tip: 'marquise', width: 1.7 }), band('p3', { pos: 'below', row: 'half', width: 1.8 })],
  },
  wrap: { label: 'Ring + enhancer', line: 'One wrap that frames the ring', count: 2, make: () => [eng('p1', { setting: 'basket', stone: 6.8 }), band('p2', { role: 'enhancer', pos: 'both', row: 'pave', tip: 'marquise', width: 1.6 })] },
  bridal: {
    label: 'Bridal set + partner’s band',
    line: 'Two for one hand, one for the other',
    count: 3,
    make: () => [eng('p1', { shape: 'cushion', stone: 6.6, setting: 'halo' }), band('p2', { row: 'half' }), band('p3', { w: 'b', pos: 'centre', profile: 'flat', width: 5, thick: 1.8, finish: 'brushed' })],
  },
  bands: { label: 'Two matching bands', line: 'One for each partner', count: 2, make: () => [band('p1', { pos: 'centre', profile: 'dshape', width: 3 }), band('p2', { w: 'b', pos: 'centre', profile: 'dshape', width: 5, thick: 1.8 })] },
} as const satisfies Record<string, { label: string; line: string; count: number; make: () => RingPiece[] }>;
export type RingPresetKey = keyof typeof RING_PRESETS;
export const RING_PRESET_KEYS = Object.keys(RING_PRESETS) as RingPresetKey[];

export function startingRingConfig(preset: RingPresetKey = 'three'): RingConfig {
  return {
    v: RING_CONFIG_VERSION,
    level: 'complete',
    preset,
    pieces: RING_PRESETS[preset].make(),
    metal: 'white',
    finish: 'polished',
    gem: 'diamond',
    who: { a: { size: null, how: 'unsure', tone: 1, build: 'slender' }, b: { size: null, how: 'unsure', tone: 3, build: 'broad' } },
    engrave: { text: '', pid: null },
    notes: '',
  };
}

/** A fresh band for "Add a band above / below", with an id no other piece has. */
export function newRingBand(config: RingConfig, pos: 'above' | 'below'): RingPiece {
  let n = 1;
  while (config.pieces.some((p) => p.id === `p${n}`)) n++;
  return band(`p${n}`, { pos });
}

// ─────────────────────────────────────────────────────────────────────────────
// Words
// ─────────────────────────────────────────────────────────────────────────────

const labelIn = (list: readonly { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;
export const shapeOf = (id: RingShape) => RING_SHAPES.find((s) => s.id === id) ?? RING_SHAPES[0];
export const heightMm = (id: RingHeight) => RING_HEIGHTS.find((h) => h.id === id)?.mm ?? 0.3;
export const metalLabel = (id: RingMetal) => labelIn(RING_METALS, id);
export const finishLabel = (id: RingFinish) => labelIn(RING_FINISHES, id);
export const gemLabel = (id: RingGem) => labelIn(RING_GEMS, id);
export const settingLabel = (id: RingSetting) => labelIn(RING_SETTINGS, id);
export const profileLabel = (id: RingProfile) => labelIn(RING_PROFILES, id);
export const rowLabel = (id: RingRow) => labelIn(RING_ROWS, id);
export const heightLabel = (id: RingHeight) => labelIn(RING_HEIGHTS, id);
export const f1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

export const pieceName = (p: Pick<RingPiece, 'role' | 'pos' | 'w'>): string =>
  p.role === 'eng' ? 'Engagement ring' : p.role === 'enhancer' ? 'Enhancer' : p.pos === 'above' ? 'Band above' : p.pos === 'below' ? 'Band below' : p.w === 'b' ? 'Partner 2’s band' : 'Partner 1’s band';
export const handName = (w: RingHand) => (w === 'a' ? 'Partner 1' : 'Partner 2');
export const metalOf = (c: RingConfig, p: RingPiece): RingMetal => p.metal ?? c.metal;
export const finishOf = (c: RingConfig, p: RingPiece): RingFinish => p.finish ?? c.finish;
export const stackOf = (c: RingConfig, w: RingHand) => c.pieces.filter((p) => p.w === w);
export const wearersOf = (c: RingConfig): RingHand[] => (['a', 'b'] as const).filter((w) => c.pieces.some((p) => p.w === w));

/** The centre stone's length, width and estimated carat (the prototype's estimate; always shown as "est."). */
export function stoneDims(p: Pick<RingPiece, 'stone' | 'shape'>): { L: number; W: number; ct: number } {
  const s = shapeOf(p.shape);
  const L = p.stone;
  const W = L / s.r;
  return { L, W, ct: L * W * W * s.d * s.c };
}

export const stoneWords = (p: Pick<RingPiece, 'stone' | 'shape'>) => {
  const d = stoneDims(p);
  return `${f1(d.L)} × ${f1(d.W)} mm · ${d.ct.toFixed(2)} ct est.`;
};

/** One piece in words — the card's line and the build sheet's head (the prototype's `describe`). */
export function describeRingPiece(c: RingConfig, p: RingPiece): string {
  const b = `${profileLabel(p.profile).toLowerCase().replace('d-shape', 'D-shape')} band ${f1(p.width)} × ${f1(p.thick)} mm${p.row !== 'none' ? `, ${rowLabel(p.row).toLowerCase()} stones` : ''}`;
  const own = [p.metal ? metalLabel(p.metal).toLowerCase() : null, p.finish ? finishLabel(p.finish).toLowerCase() : null].filter(Boolean).join(', ');
  const mixed = own ? ` (${own}, on purpose)` : '';
  if (p.role !== 'eng') {
    return `${pieceName(p)}: ${b}${p.tip !== 'none' ? `, ${p.tip} tip stone` : ''}${p.role === 'band' && p.pos !== 'centre' ? (p.fit === 'straight' ? ', straight' : ', curved to fit') : ''}${mixed}`;
  }
  const d = stoneDims(p);
  return `${pieceName(p)}: ${shapeOf(p.shape).label.toLowerCase()} ${gemLabel(c.gem).toLowerCase()} ${f1(d.L)} × ${f1(d.W)} mm (${d.ct.toFixed(2)} ct est.), ${settingLabel(p.setting).toLowerCase()}${p.setting !== 'bezel' ? ` · ${p.prongs} prongs` : ''} setting, ${heightLabel(p.height).toLowerCase()}. ${b[0]!.toUpperCase()}${b.slice(1)}${mixed}`;
}

/** The order on the finger, fingertip first (plan §5 "Order on the finger"). */
export function fingerOrder(c: RingConfig, w: RingHand): string[] {
  const st = stackOf(c, w);
  const e = st.find((p) => p.role === 'eng');
  if (!e) return st.map(pieceName);
  const above = st.filter((p) => p !== e && (p.pos === 'above' || p.pos === 'both'));
  const below = st.filter((p) => p !== e && (p.pos === 'below' || p.pos === 'both'));
  return [...above.map(pieceName), pieceName(e), ...below.map(pieceName)];
}

// ─────────────────────────────────────────────────────────────────────────────
// The set rules that need no 3D (plan §5) — the server asks the blocks again
// ─────────────────────────────────────────────────────────────────────────────

export type RingChecks = { blocks: string[]; warns: string[]; oks: string[] };

export function ringChecks(c: RingConfig): RingChecks {
  const blocks: string[] = [];
  const warns: string[] = [];
  const oks: string[] = [];
  const ws = wearersOf(c);
  for (const w of ws) {
    const st = stackOf(c, w);
    const nm = ws.length > 1 ? `${handName(w)}: ` : '';
    const odd = st.filter((p) => p.dsize !== 0);
    if (odd.length && c.level !== 'expert') blocks.push(`${nm}the pieces do not share one size. Set them back to one size, or choose a different size on purpose in Expert.`);
    else if (odd.length) warns.push(`${nm}${odd.map(pieceName).join(', ')} has a different size, chosen on purpose.`);
    else if (st.length > 1) oks.push(`${nm}one inner size for every piece.`);
    const e = st.find((p) => p.role === 'eng');
    if (e) {
      const d = stoneDims(e);
      if (d.W > (e.setting === 'three' ? RING_STONE_LIMIT.W3 : RING_STONE_LIMIT.W) || d.L > RING_STONE_LIMIT.L) blocks.push(`${nm}the centre stone (${f1(d.L)} × ${f1(d.W)} mm) is bigger than this setting allows.`);
      if (e.height === 'high') warns.push(`${nm}a high setting can catch on clothes.`);
      if (d.W > 7 && e.width < 1.8) warns.push(`${nm}a thin band under a large stone can turn on the finger.`);
    }
    for (const p of st) if (p.row === 'full') warns.push(`${nm}${pieceName(p)} has stones all the way round, so it is hard to resize later.`);
    const size = c.who[w].size;
    if (!size) warns.push(`${nm}size not set yet. Your jeweller confirms it before making the ring.`);
    else oks.push(`${nm}size: ${f1(size)} mm round the inside.`);
  }
  const mixed = c.pieces.filter((p) => (p.metal && p.metal !== c.metal) || (p.finish && p.finish !== c.finish));
  if (mixed.length) warns.push(`Mixed on purpose: ${mixed.map((p) => `${pieceName(p)} in ${metalLabel(metalOf(c, p)).toLowerCase()}, ${finishLabel(finishOf(c, p)).toLowerCase()}`).join('; ')}.`);
  else if (c.pieces.length > 1) oks.push('One metal and one finish across the set.');
  return { blocks, warns, oks };
}

// ─────────────────────────────────────────────────────────────────────────────
// What the jeweller offers, and the server's check
// ─────────────────────────────────────────────────────────────────────────────

/** The jeweller's library as the ids a couple may pick (`lib/ring-maker.ts` `ringOfferOf`). */
export type RingOffer = {
  metals: readonly RingMetal[];
  finishes: readonly RingFinish[];
  gems: readonly RingGem[];
  shapes: readonly RingShape[];
  settings: readonly RingSetting[];
  profiles: readonly RingProfile[];
  rows: readonly RingRow[];
  engraving: boolean;
};

export const fullRingOffer = (): RingOffer => ({
  metals: RING_METALS.map((m) => m.id),
  finishes: RING_FINISHES.map((m) => m.id),
  gems: RING_GEMS.map((m) => m.id),
  shapes: RING_SHAPES.map((m) => m.id),
  settings: RING_SETTINGS.map((m) => m.id),
  profiles: RING_PROFILES.map((m) => m.id),
  rows: RING_ROWS.map((m) => m.id),
  engraving: true,
});

export type RingConfigRefusal = 'shape' | 'not_offered' | 'set' | 'blocked';
export const RING_CONFIG_REFUSAL_WORDS: Record<RingConfigRefusal | 'unread', string> = {
  shape: 'Your design could not be read. Start it again.',
  not_offered: 'Your design picks something this jeweller no longer offers. Open the maker again and pick from their list.',
  set: 'The pieces of your set do not fit together as a set. Open the maker again.',
  blocked: 'Your design has something marked ✕ in Check. Fix it, then send.',
  unread: "We couldn't check your design against the jeweller's Ring Maker, so nothing was sent. Try again.",
};

const isNum = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isIn = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const ids = <T extends { id: string }>(list: readonly T[]) => list.map((x) => x.id) as T['id'][];
/** Strip what would break the message's lines: line breaks, the "·" divider. */
export const cleanRingText = (raw: string, max: number) => raw.replace(/[\r\n]+/g, ' ').replace(/·/g, '-').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * The server's check of a design against the jeweller's offer — refuses, never repairs. The engagement ring is on
 * Partner 1's hand in the centre; a band beside it is above or below (an enhancer both); a hand without one wears its
 * bands centred; at most three pieces. Ranges are the prototype's sliders.
 */
export function sanitizeRingConfig(input: unknown, offer: RingOffer): { ok: true; config: RingConfig } | { ok: false; reason: RingConfigRefusal } {
  const no = (reason: RingConfigRefusal) => ({ ok: false as const, reason });
  if (!input || typeof input !== 'object' || Array.isArray(input)) return no('shape');
  const r = input as Record<string, unknown>;
  if (r.v !== RING_CONFIG_VERSION) return no('shape');
  if (!isIn(ids(RING_LEVELS), r.level)) return no('shape');
  if (r.preset !== 'custom' && !isIn(RING_PRESET_KEYS, r.preset)) return no('shape');
  if (!isIn(offer.metals, r.metal) || !isIn(offer.finishes, r.finish) || !isIn(offer.gems, r.gem)) return no('not_offered');
  if (!Array.isArray(r.pieces) || r.pieces.length < 1 || r.pieces.length > RING_MAX_PIECES) return no('shape');
  const pieces: RingPiece[] = [];
  for (const x of r.pieces as unknown[]) {
    const p = (x ?? {}) as Record<string, unknown>;
    if (typeof p.id !== 'string' || !/^p\d{1,2}$/.test(p.id) || pieces.some((q) => q.id === p.id)) return no('shape');
    if (!isIn(['eng', 'band', 'enhancer'] as const, p.role) || !isIn(['a', 'b'] as const, p.w) || !isIn(['centre', 'above', 'below', 'both'] as const, p.pos)) return no('shape');
    if (!isIn(ids(RING_PROFILES), p.profile) || !isIn(ids(RING_ROWS), p.row) || !isIn(ids(RING_SETTINGS), p.setting) || !isIn(ids(RING_HEIGHTS), p.height) || !isIn(ids(RING_SHAPES), p.shape)) return no('shape');
    if (!isIn(['contour', 'straight'] as const, p.fit) || !isIn(ids(RING_TIPS), p.tip) || (p.prongs !== 4 && p.prongs !== 6)) return no('shape');
    if (!isNum(p.width, RING_BAND.width.min, RING_BAND.width.max) || !isNum(p.thick, RING_BAND.thick.min, RING_BAND.thick.max) || !isNum(p.stone, RING_STONE_MM.min, RING_STONE_MM.max)) return no('shape');
    if (!isNum(p.dsize, RING_DSIZE_MM.min, RING_DSIZE_MM.max)) return no('shape');
    if (p.metal !== null && !isIn(ids(RING_METALS), p.metal)) return no('shape');
    if (p.finish !== null && !isIn(ids(RING_FINISHES), p.finish)) return no('shape');
    if ((p.metal !== null && !isIn(offer.metals, p.metal)) || (p.finish !== null && !isIn(offer.finishes, p.finish))) return no('not_offered');
    if (!isIn(offer.profiles, p.profile) || !isIn(offer.rows, p.row)) return no('not_offered');
    if (p.role === 'eng' && (!isIn(offer.settings, p.setting) || !isIn(offer.shapes, p.shape))) return no('not_offered');
    pieces.push({
      id: p.id,
      role: p.role,
      w: p.w,
      pos: p.pos,
      profile: p.profile,
      width: p.width,
      thick: p.thick,
      row: p.row,
      setting: p.setting,
      prongs: p.prongs,
      height: p.height,
      shape: p.shape,
      stone: p.stone,
      fit: p.fit,
      tip: p.tip,
      metal: (p.metal ?? null) as RingMetal | null,
      finish: (p.finish ?? null) as RingFinish | null,
      dsize: p.dsize,
    });
  }
  // The set's shape (plan §5): one engagement ring at most, on Partner 1's hand, centred; its bands beside it.
  const engs = pieces.filter((p) => p.role === 'eng');
  if (engs.length > 1) return no('set');
  for (const p of pieces) {
    const hasEng = pieces.some((q) => q.role === 'eng' && q.w === p.w);
    if (p.role === 'eng' && (p.w !== 'a' || p.pos !== 'centre')) return no('set');
    if (p.role === 'enhancer' && (!hasEng || p.pos !== 'both')) return no('set');
    if (p.role === 'band' && (hasEng ? p.pos !== 'above' && p.pos !== 'below' : p.pos !== 'centre')) return no('set');
  }
  for (const w of ['a', 'b'] as const) {
    const st = pieces.filter((p) => p.w === w && p.role !== 'eng');
    const sides = st.flatMap((p) => (p.pos === 'both' ? ['above', 'below'] : p.pos === 'centre' ? [] : [p.pos]));
    if (new Set(sides).size !== sides.length) return no('set');
    if (pieces.filter((p) => p.w === w && p.pos === 'centre').length > 1) return no('set');
  }
  const who = (v: unknown): RingWearer | null => {
    const x = (v ?? {}) as Record<string, unknown>;
    if (x.size !== null && !isNum(x.size, RING_SIZE_MM.min, RING_SIZE_MM.max)) return null;
    if (!isIn(ids(RING_SIZE_WAYS), x.how) || !Number.isInteger(x.tone) || (x.tone as number) < 0 || (x.tone as number) >= RING_TONES.length) return null;
    if (x.build !== 'slender' && x.build !== 'broad') return null;
    return { size: x.size === null ? null : Math.round((x.size as number) * 10) / 10, how: x.how, tone: x.tone as number, build: x.build };
  };
  const w0 = (r.who ?? {}) as Record<string, unknown>;
  const a = who(w0.a);
  const b = who(w0.b);
  if (!a || !b) return no('shape');
  const e = (r.engrave ?? {}) as Record<string, unknown>;
  if (typeof e.text !== 'string' || (e.pid !== null && typeof e.pid !== 'string')) return no('shape');
  const text = cleanRingText(e.text, RING_ENGRAVE_MAX);
  if (text && !offer.engraving) return no('not_offered');
  if (e.pid !== null && !pieces.some((p) => p.id === e.pid)) return no('shape');
  if (typeof r.notes !== 'string') return no('shape');
  const config: RingConfig = {
    v: RING_CONFIG_VERSION,
    level: r.level,
    preset: r.preset as RingConfig['preset'],
    pieces,
    metal: r.metal,
    finish: r.finish,
    gem: r.gem,
    who: { a, b },
    engrave: { text, pid: text ? ((e.pid as string | null) ?? null) : null },
    notes: r.notes.replace(/\r/g, '').trim().slice(0, RING_NOTES_MAX),
  };
  if (ringChecks(config).blocks.length) return no('blocked');
  return { ok: true, config };
}

/**
 * Keep a design inside the jeweller's offer while it is being made: a pick the jeweller does not offer moves to their
 * first offered one, so the designer never shows a ring that cannot be sent. Never used on the server (it refuses).
 */
export function fitRingConfig(c: RingConfig, offer: RingOffer): RingConfig {
  const pick = <T extends string>(list: readonly T[], v: T): T => (list.includes(v) ? v : (list[0] ?? v));
  return {
    ...c,
    metal: pick(offer.metals, c.metal),
    finish: pick(offer.finishes, c.finish),
    gem: pick(offer.gems, c.gem),
    pieces: c.pieces.map((p) => ({
      ...p,
      profile: pick(offer.profiles, p.profile),
      row: pick(offer.rows, p.row),
      setting: pick(offer.settings, p.setting),
      shape: pick(offer.shapes, p.shape),
      metal: p.metal && !offer.metals.includes(p.metal) ? null : p.metal,
      finish: p.finish && !offer.finishes.includes(p.finish) ? null : p.finish,
    })),
    engrave: offer.engraving ? c.engrave : { text: '', pid: null },
  };
}
