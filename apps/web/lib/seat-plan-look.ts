/**
 * lib/seat-plan-look.ts — 🪑👗 WHAT ONE GUEST LOOKS LIKE IN THE CARMINA 3D ROOM (seat plan step E).
 *
 * Approved drawing v8 (owner "Approved", 3 Dec; specs PR #41, DECISION_LOG 2026-12-03 "CARMINA 3D SEAT PLAN DRAWING v8
 * APPROVED"; `prototypes/carmina_seat_plan_3d_2026-12-02/index.html`). Every guest is the gown maker's mannequin, seated,
 * in a prebuilt outfit with shoes. This file is the drawing's data, 1:1, as pure functions:
 *
 *   · the ten SEAT ROLES the bake dresses (bride · groom · ninang · ninong · bridesmaid · groomsman · flower girl ·
 *     ring bearer · guest woman · guest man), and how a guest's dress-code reading (`guestOutfitOf` → `ReadPick`) lands
 *     on one (`seatLookRoleOf`);
 *   · each role's OUTFITS, in the app's order (`ROLE_DESIGNS`, then `DESIGN_LIBRARY` for the guests), each one baked mesh
 *     in `public/seat-plan/carmina-figs.json` (key = the bake's key);
 *   · the couple's DRESS CODE narrows them (`allowedOutfits`): the role's Wear picks the kind, the Wear's designs the
 *     exact ones; the first allowed is the DEFAULT a guest wears until they pick (`defaultSeatLook`);
 *   · COLOUR: the couple's colours for the role when they set them, else the outfit's own palette;
 *   · SKIN: the gown maker's 40 tones (`GOWN_SKIN_HEX`, lib/gown/body/carmina.ts) or the plain mannequin;
 *   · HAIR per figure and a separate BANGS pick (owner 3 Dec, "we want bang").
 *
 * A stored look (once the owner gives the storage GO) is read through `sanitizeSeatLook`: anything it does not know
 * falls back to the role default, never to an empty figure. Colours here are product data (the outfits' fabric
 * palettes and the bake's fixed pieces), the way the gown and cake makers keep theirs in lib/. Pure, client-safe, no I/O.
 */
import type { FigureRole } from './attire-designs';
import type { FigureWho } from './attire-figures';
import type { AttireStyle } from './role-dress-code';
import { GOWN_SKIN_DEPTHS, GOWN_SKIN_HEX, GOWN_SKIN_UNDERTONES, gownSkinClean, type GownSkin } from './gown/body/skin-tones';

/* ── the ten seat roles ─────────────────────────────────────────────────── */

/**
 * ⏸ THE MANNEQUIN IS NOT READY YET (owner, 2026-12-03: "the mannequin is not yet ready. we use the old avatar until
 * mannequin is fixed"). While this is false:
 *   · the 3D room keeps the Carmina tables, cloths, chairs and place settings, and seats the OLD avatars on them
 *     (`CarminaRoom` with `figures` off builds no mannequin crowd and never fetches the baked figures);
 *   · the guest's "Choose your look" door on Invitation › Me is not drawn (its sheet previews the mannequin).
 * The looks, the save and the stored column all stay built; flipping this to true is the whole switch back.
 */
export const SEAT_MANNEQUIN_READY = false;

export const SEAT_LOOK_ROLES = ['bride', 'groom', 'ninang', 'ninong', 'bridesmaid', 'groomsman', 'flowergirl', 'ringbearer', 'guestw', 'guestm'] as const;
export type SeatLookRole = (typeof SEAT_LOOK_ROLES)[number];

/** Which baked body a role sits as: the woman's or the man's; a child is the same body, smaller. */
export type SeatFigure = 'female' | 'male';

/** One outfit: the bake's mesh key, its name (the app's own word), its kind (for the dress code) and its colours. */
export type SeatOutfit = { readonly key: string; readonly name: string; readonly kind: SeatOutfitKind; readonly colours: readonly string[]; readonly veil?: true; readonly guestTie?: true };
export type SeatOutfitKind = 'gown' | 'filipiniana' | 'cocktail' | 'suit' | 'barong' | 'casual' | 'kids';

/* The fabric palettes (drawing `PAL`): product data, named in `SEAT_COLOUR_NAME`. */
const PAL = {
  bridal: ['#F3EDE1', '#FBFAF7', '#E9D8BC', '#EBCFC6', '#E2E0DB', '#D8C08F'],
  pina: ['#EFE7D6', '#F6F2E8', '#E4D6BC', '#D9C3A0', '#E8E3DA'],
  suit: ['#2B3A55', '#3B3A3A', '#1D1D1F', '#8A7F72', '#4A5A48', '#5A2E36'],
  tux: ['#1D1D1F', '#1E2638', '#F3EDE1'],
  sponsor: ['#E9D8BC', '#C9A46A', '#C98E8A', '#9AAA8C', '#2B3A55', '#7A2E3A', '#A98BA6'],
  entourage: ['#C98E8A', '#9AAA8C', '#9DB2C6', '#B9A6C9', '#D9C3A0', '#C2673F', '#2F6B57', '#A98BA6'],
  guest: ['#2B3A55', '#2F6B57', '#7A2E3A', '#C98E8A', '#9AAA8C', '#1D1D1F', '#C9A46A', '#C2673F'],
  shirt: ['#F4F2EE', '#9DB2C6', '#E9D8BC', '#9AAA8C', '#EBCFC6'],
  kids: ['#F3EDE1', '#FBFAF7', '#EBCFC6', '#E9D8BC', '#B9A6C9', '#9DB2C6'],
} as const;

export const SEAT_COLOUR_NAME: Readonly<Record<string, string>> = {
  '#F3EDE1': 'Ivory', '#FBFAF7': 'White', '#E9D8BC': 'Champagne', '#EBCFC6': 'Blush', '#E2E0DB': 'Pearl', '#D8C08F': 'Soft gold',
  '#EFE7D6': 'Piña ivory', '#F6F2E8': 'Cream', '#E4D6BC': 'Ecru', '#D9C3A0': 'Sand', '#E8E3DA': 'Pearl grey',
  '#2B3A55': 'Navy', '#3B3A3A': 'Charcoal', '#1D1D1F': 'Black', '#8A7F72': 'Taupe', '#4A5A48': 'Olive', '#5A2E36': 'Wine', '#1E2638': 'Midnight',
  '#C9A46A': 'Gold', '#C98E8A': 'Dusty rose', '#9AAA8C': 'Sage', '#7A2E3A': 'Burgundy', '#A98BA6': 'Mauve', '#9DB2C6': 'Dusty blue',
  '#B9A6C9': 'Lilac', '#C2673F': 'Terracotta', '#2F6B57': 'Emerald', '#F4F2EE': 'White',
};

const KIND: Readonly<Record<string, SeatOutfitKind>> = {
  ball_gown: 'gown', mermaid: 'gown', a_line: 'gown', sheath_gown: 'gown', cowl: 'gown', aline_flutter: 'gown', off_shoulder: 'gown', halter: 'gown',
  terno: 'filipiniana', terno_top_skirt: 'filipiniana', butterfly_midi: 'filipiniana', flutter_midi: 'cocktail', sheath_knee: 'cocktail', fit_flare: 'cocktail',
  suit: 'suit', three_piece: 'suit', double_breasted: 'suit', slim: 'suit', tuxedo: 'suit', vest_tie: 'suit', vest_bow: 'suit',
  barong: 'barong', polo_barong: 'barong', jusi: 'barong', mandarin: 'barong', shirt_chinos: 'casual', polo_slacks: 'casual', shirt_slacks: 'casual',
};

const O = (key: string, name: string, colours: readonly string[], o: { veil?: true; guestTie?: true } = {}): SeatOutfit => ({ key, name, kind: KIND[key] ?? 'kids', colours, ...o });
const VEIL = { veil: true } as const;
const TIE = { guestTie: true } as const;

export type SeatRoleDef = { readonly name: string; readonly fig: SeatFigure; readonly child?: true; readonly outfits: readonly SeatOutfit[] };

/** The drawing's `ROLES`, in its order: names and order are the app's (ROLE_DESIGNS, then DESIGN_LIBRARY). */
export const SEAT_ROLES: Readonly<Record<SeatLookRole, SeatRoleDef>> = {
  bride: { name: 'Bride', fig: 'female', outfits: [
    O('ball_gown', 'Ball gown', PAL.bridal, VEIL), O('mermaid', 'Mermaid', PAL.bridal, VEIL), O('a_line', 'A-line', PAL.bridal, VEIL),
    O('terno', 'Filipiniana (terno)', PAL.bridal, VEIL), O('sheath_gown', 'Sheath gown', PAL.bridal, VEIL),
  ] },
  groom: { name: 'Groom', fig: 'male', outfits: [
    O('suit', 'Suit and tie', PAL.suit), O('three_piece', '3-piece suit', PAL.suit), O('barong', 'Barong Tagalog', PAL.pina),
    O('tuxedo', 'Tuxedo', PAL.tux), O('polo_barong', 'Polo barong', PAL.pina),
  ] },
  ninang: { name: 'Ninang', fig: 'female', outfits: [
    O('terno', 'Filipiniana', PAL.sponsor), O('sheath_gown', 'Long gown', PAL.sponsor), O('terno_top_skirt', 'Terno top and skirt', PAL.sponsor),
    O('butterfly_midi', 'Butterfly-sleeve midi', PAL.sponsor), O('aline_flutter', 'A-line flutter sleeve', PAL.sponsor),
  ] },
  ninong: { name: 'Ninong', fig: 'male', outfits: [
    O('barong', 'Barong Tagalog', PAL.pina), O('suit', 'Suit and tie', PAL.suit), O('polo_barong', 'Polo barong short sleeve', PAL.pina),
    O('jusi', 'Jusi full pechera', PAL.pina), O('three_piece', 'Three-piece', PAL.suit),
  ] },
  bridesmaid: { name: 'Bridesmaid', fig: 'female', outfits: [
    O('cowl', 'Long gown', PAL.entourage), O('sheath_knee', 'Cocktail dress', PAL.entourage), O('terno', 'Filipiniana', PAL.entourage),
    O('off_shoulder', 'Off-shoulder', PAL.entourage), O('halter', 'Halter chiffon', PAL.entourage),
  ] },
  groomsman: { name: 'Groomsman', fig: 'male', outfits: [
    O('suit', 'Suit and tie', PAL.suit), O('vest_tie', 'Vest and tie', PAL.suit), O('barong', 'Barong Tagalog', PAL.pina),
    O('polo_barong', 'Polo barong short sleeve', PAL.pina), O('slim', 'Slim skinny tie', PAL.suit),
  ] },
  flowergirl: { name: 'Flower girl', fig: 'female', child: true, outfits: [
    O('girl_tulle', 'Tulle dress', PAL.kids), O('girl_filipiniana', 'Filipiniana dress', PAL.kids),
    O('girl_ball', 'Little ball gown', PAL.kids), O('girl_aline', 'A-line party dress', PAL.kids), O('girl_flutter', 'Flutter-sleeve dress', PAL.kids),
  ] },
  ringbearer: { name: 'Ring bearer', fig: 'male', child: true, outfits: [
    O('vest_bow', 'Vest and bow tie', PAL.suit), O('barong', 'Barong Tagalog', PAL.pina),
    O('suit', 'Suit and tie', PAL.suit), O('polo_barong', 'Polo barong', PAL.pina), O('shirt_slacks', 'Shirt and slacks', PAL.shirt),
  ] },
  guestw: { name: 'Guest', fig: 'female', outfits: [
    O('cowl', 'Cowl neck column', PAL.guest), O('sheath_knee', 'Sheath knee-length', PAL.guest), O('terno', 'Terno gown', PAL.guest),
    O('aline_flutter', 'A-line flutter sleeve', PAL.guest), O('off_shoulder', 'Off-shoulder', PAL.guest), O('halter', 'Halter chiffon', PAL.guest),
    O('flutter_midi', 'Flutter-sleeve midi', PAL.guest), O('fit_flare', 'Fit and flare', PAL.guest), O('terno_top_skirt', 'Terno top and skirt', PAL.guest),
    O('butterfly_midi', 'Butterfly-sleeve midi', PAL.guest),
  ] },
  guestm: { name: 'Guest', fig: 'male', outfits: [
    O('barong', 'Classic piña long sleeve', PAL.pina), O('suit', 'Classic two-button', PAL.guest, TIE), O('shirt_chinos', 'Shirt and chinos', PAL.shirt),
    O('double_breasted', 'Double-breasted', PAL.guest, TIE), O('three_piece', 'Three-piece', PAL.guest, TIE), O('slim', 'Slim skinny tie', PAL.guest, TIE),
    O('polo_barong', 'Polo barong short sleeve', PAL.pina), O('jusi', 'Jusi full pechera', PAL.pina), O('mandarin', 'Modern slim Mandarin collar', PAL.pina),
    O('polo_slacks', 'Polo and slacks', PAL.guest),
  ] },
};

/** The fixed pieces of the bake (drawing `SHIRT`, `GUEST_SUIT_BLACK`, the mannequin `NEUTRAL`, `HAIR_DARK`, the unpicked hair). */
export const SEAT_SHIRT = '#F4F2EE';
export const SEAT_GUEST_SUIT_BLACK = '#1A1A1A';
export const SEAT_MANNEQUIN = '#DEDBD6';
export const SEAT_HAIR_DARK = '#2A211C';
export const SEAT_HAIR_MANNEQUIN = '#CFCAC2';
export const SEAT_VEIL = '#FBFAF7';

/* ── hair and bangs (drawing `HAIRS`, `BANGS`) ─────────────────────────── */

export const SEAT_HAIRS = {
  w: ['Low bun', 'Sleek low bun', 'High bun', 'Ponytail', 'Long straight', 'Long layers', 'Long waves', 'Wolf cut', 'Bob', 'Braided crown', 'Pixie', 'Half-up'],
  m: ['Short crop', 'Textured crop', 'Side part', 'Undercut fade', 'Slick back', 'Buzz', 'Curly top', 'Waves', 'Man bun', 'Curtain flow', 'Layered curtains', 'French crop', 'Soft lifted fringe'],
  wc: ['Bob', 'Ponytail', 'Pigtails', 'Long straight', 'Long waves', 'Braided crown', 'Half-up'],
  mc: ['Short crop', 'Side part', 'Buzz', 'Curly top', 'Slick back'],
} as const;
export type SeatHairSet = keyof typeof SEAT_HAIRS;

/** Bangs: their own pick, over any style. [what it is called, the baked cap it wears (null = none)]. */
export const SEAT_BANGS: Readonly<Record<'w' | 'm', ReadonlyArray<readonly [string, string | null]>>> = {
  w: [['None', null], ['Curtain bangs', 'curtain'], ['Blunt bangs', 'blunt']],
  m: [['None', null], ['Textured fringe', 'fringe'], ['Curtain fringe', 'curtain']],
};

/**
 * The men's modern cuts that carry their own fringe (owner's references, 3 Dec: textured curtain flow, layered curtains,
 * French crop, soft lifted fringe). Worn with one of these, the bangs pick is "None": the cut's fringe is part of it.
 */
export const SEAT_HAIR_OWN_FRINGE: readonly string[] = ['Curtain flow', 'Layered curtains', 'French crop', 'Soft lifted fringe'];

/**
 * Each role's hair until the guest picks (Philippine wedding guides, Dec 2026): the entourage steps down from the bride —
 * the bride's low bun under the veil, the ninang's sleek low bun, the bridesmaids' and flower girl's half-up, a guest's
 * long waves; the groom and ninong a classic side part, the groomsmen a French crop, a man guest the curtain flow.
 */
export const SEAT_ROLE_HAIR: Readonly<Record<SeatLookRole, string>> = {
  bride: 'Low bun', ninang: 'Sleek low bun', bridesmaid: 'Half-up', flowergirl: 'Half-up', guestw: 'Long waves',
  groom: 'Side part', ninong: 'Side part', groomsman: 'French crop', ringbearer: 'Side part', guestm: 'Curtain flow',
};

export const hairSetOf = (role: SeatLookRole): SeatHairSet => {
  const r = SEAT_ROLES[role];
  return `${r.fig === 'female' ? 'w' : 'm'}${r.child ? 'c' : ''}` as SeatHairSet;
};
export const bangsOf = (role: SeatLookRole) => SEAT_BANGS[SEAT_ROLES[role].fig === 'female' ? 'w' : 'm'];

/* ── a look ────────────────────────────────────────────────────────────── */

export type SeatLook = {
  role: SeatLookRole;
  /** The outfit's bake key (stable across reorders). */
  outfit: string;
  /** The picked colour, a `#RRGGBB` from the allowed list. */
  colour: string;
  /** A gown-maker tone, or null for the plain mannequin. */
  skin: GownSkin;
  /** The hair style's name, from the role's hair set. */
  hair: string;
  /** The bangs' name, from the role's bangs list. */
  bangs: string;
  /** Did the guest pick it (false = the role's default). */
  picked: boolean;
};

/** The couple's say for this guest: their dress-code pick (`guestOutfitOf(...).picks` when it is one person). */
export type SeatDressCode = { style: AttireStyle | null; colours: readonly string[] | null; designs?: readonly string[] | null };

/** The Wear's kind (a style the couple picked → the outfit kinds it allows). Unknown → no narrowing. */
const STYLE_KINDS: Readonly<Partial<Record<AttireStyle, readonly SeatOutfitKind[]>>> = {
  barong_tagalog: ['barong'],
  suit: ['suit'],
  three_piece_suit: ['suit'],
  tuxedo: ['suit'],
  vest_and_tie: ['suit'],
  vest_and_bow_tie: ['suit'],
  smart_casual: ['casual'],
  long_gown: ['gown'],
  cocktail_dress: ['cocktail'],
  filipiniana: ['filipiniana'],
};
/** A bride's Wear names one exact design: it is her default, the others stay open to her. */
const STYLE_OUTFIT: Readonly<Partial<Record<AttireStyle, string>>> = { ball_gown: 'ball_gown', mermaid: 'mermaid', a_line: 'a_line', tuxedo: 'tuxedo', three_piece_suit: 'three_piece', vest_and_tie: 'vest_tie', vest_and_bow_tie: 'vest_bow' };
/** DESIGN_LIBRARY's variant keys (lib/attire-library.ts) → the bake's outfit keys, for the guests' narrowed designs. */
const VARIANT_OUTFIT: Readonly<Record<string, string>> = {
  classic: 'suit', double_breasted: 'double_breasted', three_piece: 'three_piece', slim: 'slim',
  pina: 'barong', polo: 'polo_barong', jusi: 'jusi', modern: 'mandarin', shirt_chinos: 'shirt_chinos', polo_slacks: 'polo_slacks',
  cowl: 'cowl', aline: 'aline_flutter', off_shoulder: 'off_shoulder', halter: 'halter',
  flutter_midi: 'flutter_midi', sheath: 'sheath_knee', fit_flare: 'fit_flare', terno_top: 'terno_top_skirt', terno_gown: 'terno', butterfly_midi: 'butterfly_midi',
};

/**
 * The outfits this guest may wear, in the role's order, the default first. The dress code's Wear picks the kind (a
 * "Barong" code allows only barongs); its designs (the guests' DESIGN_LIBRARY picks) narrow to exactly those. A
 * child's list is never narrowed by an adult's Wear. Never empty: a code that allows nothing the bake has keeps them all.
 */
export function allowedOutfits(role: SeatLookRole, code?: SeatDressCode | null): SeatOutfit[] {
  const all = [...SEAT_ROLES[role].outfits];
  if (!code?.style || SEAT_ROLES[role].child) return all;
  const exact = STYLE_OUTFIT[code.style];
  if (exact && (role === 'bride' || role === 'groom' || role === 'groomsman' || role === 'ringbearer')) {
    const i = all.findIndex((o) => o.key === exact);
    if (i > 0) all.unshift(...all.splice(i, 1));
    return all;
  }
  const kinds = STYLE_KINDS[code.style];
  let out = kinds ? all.filter((o) => kinds.includes(o.kind)) : all;
  const designs = (code.designs ?? []).map((v) => VARIANT_OUTFIT[v]).filter((k): k is string => Boolean(k));
  if (designs.length) {
    const narrowed = out.filter((o) => designs.includes(o.key)).sort((a, b) => designs.indexOf(a.key) - designs.indexOf(b.key));
    if (narrowed.length) out = narrowed;
  }
  return out.length ? out : all;
}

const HEX = /^#[0-9A-Fa-f]{6}$/;
/** The colours a guest may pick for an outfit: the couple's for the role when they set them, else the outfit's own. */
export function coloursFor(outfit: SeatOutfit, code?: SeatDressCode | null): string[] {
  const theirs = (code?.colours ?? []).filter((c) => HEX.test(c)).map((c) => c.toUpperCase());
  return theirs.length && outfit.kind !== 'barong' ? theirs : [...outfit.colours];
}

/** What a guest wears until they pick: the role's first allowed outfit, its first colour, the plain mannequin, the role's hair. */
export function defaultSeatLook(role: SeatLookRole, code?: SeatDressCode | null): SeatLook {
  const o = allowedOutfits(role, code)[0]!;
  return { role, outfit: o.key, colour: startingColour(role, coloursFor(o, code)), skin: null, hair: SEAT_ROLE_HAIR[role], bangs: bangsOf(role)[0]![0], picked: false };
}

/** The guest roles: the palette a guest picks from at RSVP. */
const GUEST_ROLES: readonly SeatLookRole[] = ['guestw', 'guestm'];

/** Black cloth: every channel at or under 0x2A (Black `#1D1D1F`, a couple's own `#000000`); Charcoal and Midnight are not. */
export const isBlackCloth = (hex: string): boolean => {
  const n = parseInt(hex.slice(1), 16);
  return HEX.test(hex) && ((n >> 16) & 255) <= 0x2a && ((n >> 8) & 255) <= 0x2a && (n & 255) <= 0x2a;
};

/**
 * The colour a figure starts in (owner, 4 Dec 2026: black reads as mourning — "Keep it, not the default"). A guest still
 * may PICK black, but is never pre-picked in it: their start is the first colour that is not black, unless black is the
 * only one. Other roles keep the outfit's first colour (a groom whose dress code is black tie still starts in his tuxedo).
 */
export function startingColour(role: SeatLookRole, colours: readonly string[]): string {
  if (!GUEST_ROLES.includes(role)) return colours[0]!;
  return colours.find((c) => !isBlackCloth(c)) ?? colours[0]!;
}

/**
 * Read a stored look (any shape) for this role and dress code. Each part it does not know falls back to the default's
 * part, so a renamed outfit or a colour the couple dropped never draws an empty or a wrong figure.
 */
export function sanitizeSeatLook(raw: unknown, role: SeatLookRole, code?: SeatDressCode | null): SeatLook {
  const base = defaultSeatLook(role, code);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const r = raw as Record<string, unknown>;
  const outfits = allowedOutfits(role, code);
  const o = outfits.find((x) => x.key === r.outfit) ?? outfits[0]!;
  const colours = coloursFor(o, code);
  const colour = typeof r.colour === 'string' && colours.includes(r.colour.toUpperCase()) ? r.colour.toUpperCase() : startingColour(role, colours);
  const hairs: readonly string[] = SEAT_HAIRS[hairSetOf(role)];
  const hair = typeof r.hair === 'string' && hairs.includes(r.hair) ? r.hair : base.hair;
  const bangs = SEAT_HAIR_OWN_FRINGE.includes(hair) ? 'None' : typeof r.bangs === 'string' && bangsOf(role).some(([n]) => n === r.bangs) ? r.bangs : base.bangs;
  return { role, outfit: o.key, colour, skin: gownSkinClean(r.skin), hair, bangs, picked: r.picked === true };
}

/** What is stored: the picks only (the role and dress code come from the guest row each time). */
export function seatLookToStored(look: SeatLook): { outfit: string; colour: string; skin: GownSkin; hair: string; bangs: string; picked: true } {
  return { outfit: look.outfit, colour: look.colour, skin: look.skin, hair: look.hair, bangs: look.bangs, picked: true };
}

/** The look's one line ("Ball gown · Ivory"), or "Not chosen yet". */
export function seatLookWords(look: SeatLook): string {
  if (!look.picked) return 'Not chosen yet';
  const o = SEAT_ROLES[look.role].outfits.find((x) => x.key === look.outfit);
  return [o?.name, SEAT_COLOUR_NAME[look.colour]].filter(Boolean).join(' · ');
}

export const seatSkinHex = (skin: GownSkin): string => (skin ? GOWN_SKIN_HEX[skin.u][skin.d]! : SEAT_MANNEQUIN);
export { GOWN_SKIN_DEPTHS as SEAT_SKIN_DEPTHS, GOWN_SKIN_UNDERTONES as SEAT_SKIN_UNDERTONES, GOWN_SKIN_HEX as SEAT_SKIN_HEX };

/**
 * A guest the room knows only by class (`Lab3DGuest.attire` + the kit garment its Wear names) — the demo, the dev labs,
 * a page that did not resolve the dress code: the plain guest of that class, in the garment said, or the role default.
 */
export function seatLookFromAttire(attire: 'gown' | 'suit' | 'neutral', said?: 'gown' | 'suit' | 'barong' | 'filipiniana' | null): SeatLook {
  const role: SeatLookRole = attire === 'suit' || (attire === 'neutral' && (said === 'suit' || said === 'barong')) ? 'guestm' : 'guestw';
  const style: AttireStyle | null = said === 'barong' ? 'barong_tagalog' : said === 'filipiniana' ? 'filipiniana' : said === 'suit' ? 'suit' : said === 'gown' ? 'long_gown' : null;
  return defaultSeatLook(role, { style, colours: null });
}

/* ── which seat role a guest sits as ───────────────────────────────────── */

/**
 * The app's drawn people (FIGURE_ROLES) → the ten the bake dresses. A `best_woman` guest is drawn as the `best_man`
 * figure with `who: 'f'`; `seatLookRoleOf` below then refuses the groomsman look for her and dresses her as a woman.
 */
const FROM_FIGURE: Readonly<Record<FigureRole, SeatLookRole>> = {
  groom: 'groom', best_man: 'groomsman', groomsman: 'groomsman', ninong: 'ninong', father: 'ninong', sponsor_m: 'ninong',
  bride: 'bride', maid_of_honor: 'bridesmaid', bridesmaid: 'bridesmaid', ninang: 'ninang', mother: 'ninang', sponsor_w: 'ninang',
  ring_bearer: 'ringbearer', bible_bearer: 'ringbearer', flower_girl: 'flowergirl',
  guest_m: 'guestm', guest_w: 'guestw', celebrant_w: 'guestw', celebrant_m: 'guestm', celebrant_girl: 'flowergirl', officiant: 'guestm',
};
const FROM_WHO: Readonly<Record<FigureWho, SeatLookRole>> = { f: 'guestw', m: 'guestm', girl: 'flowergirl', boy: 'ringbearer' };

/**
 * The seat role for one dress-code pick (`ReadPick`'s `role` and `who`): the drawn person it names, else by who they
 * are. A man standing in a woman's role is dressed as a man (owner 2026-10-17): the role only counts when it is theirs.
 * No pick (the page cannot tell who they are) → null: the room still draws them, as the plain guest of their class.
 */
export function seatLookRoleOf(pick: { role?: FigureRole | null; who: FigureWho } | null | undefined, fallback: 'gown' | 'suit' | 'neutral' = 'neutral'): SeatLookRole {
  if (pick) {
    const r = pick.role ? FROM_FIGURE[pick.role] : null;
    if (r && (SEAT_ROLES[r].fig === 'female') === (pick.who === 'f' || pick.who === 'girl')) return r;
    return FROM_WHO[pick.who];
  }
  return fallback === 'suit' ? 'guestm' : 'guestw';
}
