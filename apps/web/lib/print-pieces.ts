/**
 * lib/print-pieces.ts — PRINTS & TICKETS, the pure half.
 *
 * Event Hub Maker Phase 9 (`EVENT_HUB_MAKER_BUILD_PLAN_2026-09-25.md`), owner
 * rulings in DECISION_LOG 2026-09-24/25:
 *   · "printables that align to their event hub"  → every piece wears the theme
 *     the couple chose (`lib/invite-themes.ts`), never a print-only look;
 *   · "print outs are pro feature. but we can show them a sample. just
 *     compressed so not print ready"             → `printAccess` below, as
 *     narrowed the same day by "let's allow free for all? but if they want to
 *     print with theme is pro?": CLASSIC prints free and print-ready, the
 *     couple's THEME is Pro (`CLASSIC_PRINT_THEME`, `mayServe`);
 *   · "the free version is the PDF of QRs if they want to do it themselves" /
 *     "found on Guestlist"                        → the `qr-codes` piece is free
 *     for every event; with the rest of the free group (registry, seating
 *     pack, caterer report) it is also listed in the Maker's Prints & Tickets
 *     ("PRINTS & TICKETS HOLDS EVERY PRINT", `lib/free-prints.ts`);
 *   · media themes print the loop's FIRST frame (`<slug>-poster.jpg`, paper
 *     cannot move); Classic prints on paper alone (THEMES-2026-09-24.md).
 *
 * Sizes are the spec's: event pass CR80 3.375 × 2.125 in · invitation 3 cards
 * 5 × 7 in · welcome/QR poster A3 297 × 420 mm · event card 3 : 4. Safe area
 * 5 mm, bleed 3 mm.
 *
 * PURE. No I/O, no `server-only` — the Node test runner loads it, and so can a
 * client component that needs a piece's name.
 */
import { PARENT_NAMES_KEY, storedParentNamesOf, type ParentNames } from './parent-names';
import { formatWallClock } from '@/lib/schedule-datetime-local';
import { knownEventDay } from '@/lib/event-date-words';
import { TIME_TBA } from '@/lib/time-tba';
import { isOnTheGuestsSchedule } from '@/lib/schedule-audience';
import { INVITE_THEMES, type InviteThemeId } from '@/lib/invite-themes';
import type { ThemeColours } from '@/lib/theme-colours';
import type { HubFontKey } from '@/lib/hub-fonts';
import { sanitizeInviteTemplate } from '@/lib/guest-invite-message';
import { DEFAULT_PASS_CARD_DESIGN, passCardDesignFrom, type PassCardDesign } from '@/lib/pass-card';
import { DEFAULT_NAME_STYLE, nameStyleFrom, type NameStyle } from '@/lib/name-style';
import { parseDayPoster, serializeDayPoster, type DayPoster } from '@/lib/day-poster';

/** 72 PDF points to the inch. */
export const PT_PER_IN = 72;
export const PT_PER_MM = 72 / 25.4;

/** The print standard (THEMES-2026-09-24.md "Print"). */
export const BLEED_MM = 3;
export const SAFE_MM = 5;

export type PrintPieceKey =
  | 'invitation'
  | 'entourage'
  | 'details'
  | 'menu'
  | 'pass'
  | 'poster'
  | 'story-poster'
  | 'day-poster'
  | 'card'
  | 'passes'
  | 'qr-codes'
  | 'guest-registry'
  | 'seating-pack'
  | 'caterer-report'
  | 'blank-seating';

export type PrintPieceSpec = {
  key: PrintPieceKey;
  /** What a couple reads. */
  label: string;
  /** One line under the name: the size, as a printer asks for it. */
  size: string;
  /** Trim size in points. */
  widthPt: number;
  heightPt: number;
  /** In the themed set (samples + Pro PDF), or a utility (the per-guest batch, the free QR sheet). */
  kind: 'set' | 'batch' | 'free';
};

const inch = (n: number) => n * PT_PER_IN;
const mm = (n: number) => n * PT_PER_MM;

/**
 * The themed set, in the order the Maker shows it: the three invitation cards
 * first (the owner is at the Invitation stage), then the pass, the poster and
 * the event card.
 */
export const PRINT_PIECES: Record<PrintPieceKey, PrintPieceSpec> = {
  invitation: { key: 'invitation', label: 'The Invitation', size: '5 × 7 in', widthPt: inch(5), heightPt: inch(7), kind: 'set' },
  entourage: { key: 'entourage', label: 'The Entourage', size: '5 × 7 in', widthPt: inch(5), heightPt: inch(7), kind: 'set' },
  details: { key: 'details', label: 'The Finer Details', size: '5 × 7 in', widthPt: inch(5), heightPt: inch(7), kind: 'set' },
  // Owner 2026-09-28: "add to print out our meals for tonight" — the menu, by moment.
  menu: { key: 'menu', label: 'The Menu', size: '5 × 7 in', widthPt: inch(5), heightPt: inch(7), kind: 'set' },
  // CR80 — a real card size; a business card (3.5 × 2) is 4 % wider.
  // The pass's real size is its FORMAT (calling card by default) — see PRINT_FORMATS.
  pass: { key: 'pass', label: 'Event pass', size: 'Calling card · train · boarding pass', widthPt: 90 * (72 / 25.4), heightPt: 54 * (72 / 25.4), kind: 'set' },
  poster: { key: 'poster', label: 'Welcome poster', size: 'A3 · 297 × 420 mm', widthPt: mm(297), heightPt: mm(420), kind: 'set' },
  // Owner 2026-09-26: *"is it possible to generate a A3 printable of their
  // stories? so they can print it and frame it?"* — the couple's Love Story,
  // chapter by chapter, in their theme (`layoutStoryPoster`).
  'story-poster': { key: 'story-poster', label: 'Our Story poster', size: 'A3 · 297 × 420 mm', widthPt: mm(297), heightPt: mm(420), kind: 'set' },
  // 🖼 THE "OUR DAY" POSTER (owner 2026-11-13, DECISION_LOG "OUR DAY POSTER" rows; approved drawing v4): the keepsake that
  // sums up the day — the couple's template, photos and people. Its sizes are its own two lists (`lib/day-poster.ts`); the
  // spec's trim is the free A4. A POST-EVENT piece: kept OUT of `PRINT_SET_KEYS` (see `POST_EVENT_PRINT_KEYS`).
  'day-poster': { key: 'day-poster', label: 'Our Day poster', size: 'A4 free · wall sizes and canvas', widthPt: mm(210), heightPt: mm(297), kind: 'set' },
  // Laid out at 3 : 4 and fitted to its FORMAT (A5 by default, or an index card).
  card: { key: 'card', label: 'Event card', size: 'A5 · index card', widthPt: inch(4.5), heightPt: inch(6), kind: 'set' },
  passes: { key: 'passes', label: 'Every guest’s ticket', size: 'ganged on A4 with cut lines', widthPt: 90 * (72 / 25.4), heightPt: 54 * (72 / 25.4), kind: 'batch' },
  'qr-codes': { key: 'qr-codes', label: 'QR codes', size: 'A4 · every guest', widthPt: mm(210), heightPt: mm(297), kind: 'free' },
  // The FREE group's documents (owner 2026-09-25, "PRINTS & TICKETS HOLDS EVERY
  // PRINT"). Each is an A4 PDF laid out in the same op vocabulary
  // (lib/print-report.ts); none has a themed version, so none is ever Pro.
  'guest-registry': { key: 'guest-registry', label: 'Guest list registry', size: 'A4 · the reception desk list', widthPt: mm(210), heightPt: mm(297), kind: 'free' },
  'seating-pack': { key: 'seating-pack', label: 'Table signs & place cards', size: 'A4 · directory, signs, cards', widthPt: mm(210), heightPt: mm(297), kind: 'free' },
  'caterer-report': { key: 'caterer-report', label: 'Caterer meal counts', size: 'A4 · attending guests', widthPt: mm(210), heightPt: mm(297), kind: 'free' },
  // ✍ THE BLANK SEATING SHEET (owner 14 Dec 2026, *"is there a way to print the seatplan with blanks so i can list it?"*; drawing
  // build-sessions/2026-12-15-blank-seating-sheet): the room, then a box per table with a numbered line per chair. A4 by default;
  // Letter and Long bond are the reader's Paper ▾ (`SHARE_PDF_DOCUMENT_PAPERS`), so the trim here is the default only.
  'blank-seating': { key: 'blank-seating', label: 'Blank seating sheet', size: 'A4 · Letter · Long bond', widthPt: mm(210), heightPt: mm(297), kind: 'free' },
};

/**
 * 🚪 A SHOP'S OWN PRINTS — kept OUT of `PRINT_PIECES` on purpose: that record is the couple's Prints & Tickets
 * (`isPrintPieceKey` opens `/api/hub-print/<piece>`), and a supplier piece there would become a couple print.
 * The same `PrintDoc` and the same two backends (`renderPrintSvg`, `renderPrintPdf`) draw it.
 *
 *   · door-sticker — "We are part of Setnayan" (owner 2026-11-05, *"add them to the marketing tools"*):
 *     `lib/door-sticker-print.ts`, saved from Customers › QR codes.
 */
export type ShopPrintPieceKey = 'door-sticker';

export const SHOP_PRINT_PIECES: Record<ShopPrintPieceKey, { key: ShopPrintPieceKey; label: string; kind: 'shop' }> = {
  'door-sticker': { key: 'door-sticker', label: 'Door sticker', kind: 'shop' },
};

/** Any piece a `PrintDoc` can be: a couple's (`PRINT_PIECES`) or a shop's (`SHOP_PRINT_PIECES`). */
export type AnyPrintPieceKey = PrintPieceKey | ShopPrintPieceKey;

/**
 * Does this piece print as a PLAIN sheet (no bleed, no crop marks, no die line)? Only the couple's free utility
 * sheets do. A shop piece goes to a sign or sticker printer, so it carries bleed, crop marks and its die line.
 */
export function isPlainPrintSheet(piece: AnyPrintPieceKey): boolean {
  return piece in PRINT_PIECES ? PRINT_PIECES[piece as PrintPieceKey].kind === 'free' : false;
}

/**
 * CLASSIC IS FREE (owner 2026-09-25, DECISION_LOG "EVERY PRINT IS FREE IN THE
 * CLASSIC LOOK; THE THEMED VERSION IS PRO"): *"let's allow free for all? but if
 * they want to print with theme is pro?"* → *"oaky build it that way."* Every
 * piece prints print-ready and unwatermarked in Classic (`house`) for every
 * event; the same piece in a PRO theme is Event Pro.
 *
 * 🎨 "THEMED" IS NOT "PRO" (owner 2026-09-29, *"Okay use modern and cyber
 * FREE"*). Modern and Cyber Neon are free themes, so they print print-ready and
 * unwatermarked for every event exactly as Classic does — `isProPrint` is the
 * gate and reads the registry's `tier`; `isThemedPrint` only says "not Classic"
 * (a file that names its theme, a "· Classic" alternative beside it).
 */
export const CLASSIC_PRINT_THEME = 'house' as const satisfies InviteThemeId;

/**
 * `<event slug>-<print>.pdf` — the owner's file-naming rule for everything a
 * couple saves (the per-guest QR is `eventname-guestname.jpg`): the event
 * first, then what the file is. A missing or unsafe slug falls back to `event`.
 */
export function printFileName(slug: string | null | undefined, print: string, ext = 'pdf'): string {
  const base =
    (slug ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'event';
  return `${base}-${print}.${ext}`;
}

/** Is this print in a theme other than Classic? Naming only — NOT the Pro gate (`isProPrint`). */
export function isThemedPrint(theme: InviteThemeId): boolean {
  return theme !== CLASSIC_PRINT_THEME;
}

/**
 * Does this print's print-ready file need Event Pro? Only in a PRO theme —
 * keyed on the registry's `tier`, never on "is it Classic", so a free theme
 * (Classic, Modern, Cyber Neon) prints free and a Pro one never slips through.
 */
export function isProPrint(theme: InviteThemeId): boolean {
  return INVITE_THEMES[theme]?.tier !== 'free';
}

/** The themed pieces, in the Maker's order — the three invitation cards, the menu, then the rest. */
export const PRINT_SET_KEYS = ['invitation', 'entourage', 'details', 'menu', 'pass', 'poster', 'story-poster', 'card'] as const satisfies readonly PrintPieceKey[];
export type PrintSetKey = (typeof PRINT_SET_KEYS)[number];

/**
 * 🖼 THE PRINTS MADE AFTER THE DAY — kept out of `PRINT_SET_KEYS`, in this ONE named place (drawing v4 build notes: "decide
 * whether a post-event poster belongs in a before-the-day set; if not, exclude it in one named place"). The whole set, the
 * set's sample sheet and Everything ◆ are the invitation set a couple prints BEFORE the day; the Our Day poster is made
 * from the day's own photos, after it, in its own builder. 🔒 `lib/day-poster.test.ts`.
 */
export const POST_EVENT_PRINT_KEYS = ['day-poster'] as const satisfies readonly PrintPieceKey[];

export function isPrintSetKey(v: unknown): v is PrintSetKey {
  return typeof v === 'string' && (PRINT_SET_KEYS as readonly string[]).includes(v);
}

// ─── Formats — the couple picks one per piece ───────────────────────────────

/**
 * THE FORMAT REGISTRY. Owner 2026-09-25, verbatim: *"event pass can be a calling
 * card size or train ticket, plane ticket. Event card can be index card / a5"*.
 * Each format is a real trim size in millimetres, and each theme LAYS OUT in it
 * (the pass is parametric; the cards are laid out at their design size and
 * fitted without stretching) — never a stretched copy.
 *
 * `sheet` = how many print-ready copies gang onto one A4 for the per-guest pass
 * batch (bleeds touching, cut lines in the margins), and whether that A4 is
 * turned landscape to fit. Add a format by adding a row.
 */
export type PrintFormatId =
  | 'calling-card'
  | 'cr80'
  | 'train'
  | 'boarding'
  | 'phone-card'
  | 'inv-5x7'
  | 'inv-a5'
  | 'card-a5'
  | 'index-5x3'
  | 'index-6x4';

export type PrintFormat = {
  id: PrintFormatId;
  /** Which pieces may wear it. */
  for: 'pass' | 'invitation' | 'card';
  label: string;
  wMm: number;
  hMm: number;
  /** The pass's composition in this format. */
  style?: 'card' | 'train' | 'boarding' | 'phone';
  /** Imposition on A4 (per-guest batch). */
  sheet?: { cols: number; rows: number; landscape: boolean };
};

export const PRINT_FORMATS: Record<PrintFormatId, PrintFormat> = {
  // The PH calling card: 3.5 × 2 in.
  'calling-card': { id: 'calling-card', for: 'pass', label: 'Calling card', wMm: 90, hMm: 54, style: 'card', sheet: { cols: 2, rows: 4, landscape: false } },
  // CR80 — the ID-card size the build plan specified; kept as an option.
  cr80: { id: 'cr80', for: 'pass', label: 'ID card (CR80)', wMm: 85.725, hMm: 53.975, style: 'card', sheet: { cols: 2, rows: 4, landscape: false } },
  train: { id: 'train', for: 'pass', label: 'Train ticket', wMm: 140, hMm: 70, style: 'train', sheet: { cols: 1, rows: 3, landscape: false } },
  // Boarding pass 3.25 × 8 in — Table · Seat · Time where a gate and seat would be.
  boarding: { id: 'boarding', for: 'pass', label: 'Boarding pass', wMm: 203, hMm: 82, style: 'boarding', sheet: { cols: 1, rows: 2, landscape: true } },
  // THE PASS CARD A GUEST SAVES, on paper (owner 2026-09-29: "this should be a
  // 4:3 portrait digital image. which can also be added on the prints"). 3 : 4
  // portrait — the SAME layout the 1080 × 1440 picture is drawn from
  // (`layoutPassCard`, lib/pass-card.ts), four to an A4 with cut lines.
  'phone-card': { id: 'phone-card', for: 'pass', label: 'Phone card (3:4 portrait)', wMm: 90, hMm: 120, style: 'phone', sheet: { cols: 2, rows: 2, landscape: false } },
  'inv-5x7': { id: 'inv-5x7', for: 'invitation', label: '5 × 7 in', wMm: 127, hMm: 177.8 },
  'inv-a5': { id: 'inv-a5', for: 'invitation', label: 'A5', wMm: 148, hMm: 210 },
  'card-a5': { id: 'card-a5', for: 'card', label: 'A5', wMm: 148, hMm: 210 },
  'index-5x3': { id: 'index-5x3', for: 'card', label: 'Index card 5 × 3 in', wMm: 127, hMm: 76.2 },
  'index-6x4': { id: 'index-6x4', for: 'card', label: 'Index card 6 × 4 in', wMm: 152.4, hMm: 101.6 },
};

export const DEFAULT_FORMAT: Record<PrintFormat['for'], PrintFormatId> = {
  pass: 'calling-card',
  invitation: 'inv-5x7',
  card: 'card-a5',
};

/** Which format family a piece wears (the posters are A3, always). */
export function formatFamilyOf(piece: PrintPieceKey): PrintFormat['for'] | null {
  if (piece === 'pass' || piece === 'passes') return 'pass';
  if (piece === 'invitation' || piece === 'entourage' || piece === 'details' || piece === 'menu') return 'invitation';
  if (piece === 'card') return 'card';
  return null;
}

/** The format a piece is drawn in — the asked one when it fits the piece, else the default. */
export function formatFor(piece: PrintPieceKey, asked?: string | null): PrintFormat | null {
  const family = formatFamilyOf(piece);
  if (!family) return null;
  const hit = asked && Object.prototype.hasOwnProperty.call(PRINT_FORMATS, asked) ? PRINT_FORMATS[asked as PrintFormatId] : null;
  return hit && hit.for === family ? hit : PRINT_FORMATS[DEFAULT_FORMAT[family]];
}

export function formatsFor(family: PrintFormat['for']): PrintFormat[] {
  return Object.values(PRINT_FORMATS).filter((f) => f.for === family);
}

export function isPrintPieceKey(v: unknown): v is PrintPieceKey {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(PRINT_PIECES, v);
}

// ─── Die-cut shapes, per theme ──────────────────────────────────────────────

/**
 * ⚖ EVERY PER-THEME TABLE IN THIS FILE IS A `Record<InviteThemeId, …>` — keyed
 * by the ONE registry's type, never a second list of ids (`invite-themes.test.ts`
 * "no file outside the registry declares the theme list"). A theme added to the
 * registry fails to COMPILE here until it is given its print look.
 *
 * The sheet's outline, as the print shop cuts it (THEMES-2026-09-24.md "Print"
 * per theme): Whimsical is scalloped, Cinderella arch-cut, Great Gatsby a
 * chevron-cut top, Rustic a deckled edge, Cyber a softly rounded card. The rest
 * are straight-cut. Drawn on its own "Die cut" layer in the print-ready PDF.
 */
export type DieCut = 'rect' | 'rounded' | 'scallop' | 'arch' | 'chevron' | 'deckle';

export const DIE_CUTS: Record<InviteThemeId, DieCut> = {
  house: 'rect',
  abaca: 'deckle',
  galeriya: 'rect',
  cinderella: 'arch',
  velvet: 'rect',
  vintage: 'rounded',
  whimsical: 'scallop',
  regency: 'arch',
  gatsby: 'chevron',
  cyber: 'rounded',
  // 23 Nov redraw, batch 1 — straight-cut, but Capiz's pane and the soft Perlas card.
  perlas: 'rounded',
  waling: 'rect',
  capiz: 'rect',
  hagdan: 'rect',
  solihiya: 'rect',
};

/**
 * The die-cut applies to the invitation cards and the event card. The pass is
 * CR80 (rounded corners are the card standard) and the posters are A3 flat —
 * cutting a poster into an arch is not something a print shop quotes.
 */
export function dieCutFor(theme: InviteThemeId, piece: PrintPieceKey, format?: Pick<PrintFormat, 'wMm' | 'hMm'> | null, passCorners: PassCorners = 'rounded'): DieCut {
  if (piece === 'pass' || piece === 'passes') return passCorners === 'square' ? 'rect' : 'rounded';
  if (piece === 'poster' || piece === 'story-poster' || piece === 'day-poster' || PRINT_PIECES[piece].kind === 'free') return 'rect';
  const cut = DIE_CUTS[theme];
  // An arch or a chevron is drawn across the sheet's WIDTH; on a LANDSCAPE card
  // (an index card) an arch that wide would take away the whole top of the card
  // and every corner the QR could use (measured 2026-09-28,
  // every-print-fits.test.ts). A landscape card is cut with soft corners instead.
  if (format && format.wMm > format.hMm && (cut === 'arch' || cut === 'chevron')) return 'rounded';
  return cut;
}

// ─── Spot layers (print-ready only) ─────────────────────────────────────────

/**
 * FOIL: the metal themes print the couple's names in foil (Luxe and Gatsby —
 * the owner's foil themes, 2026-09-25 — plus Regency's gilt and Cinderella's
 * silver). WHITE INK: themes whose stock is dark or kraft need a white
 * underprint for light type (Luxe, Gatsby, Cyber, Rustic's kraft).
 *
 * A sample never carries either — "no foil/white-ink layers" (owner 09-25).
 */
const SPOT_LAYERS: Record<InviteThemeId, { foil: boolean; whiteInk: boolean }> = {
  house: { foil: false, whiteInk: false },
  abaca: { foil: false, whiteInk: true },
  galeriya: { foil: false, whiteInk: false },
  cinderella: { foil: true, whiteInk: false },
  velvet: { foil: true, whiteInk: true },
  vintage: { foil: false, whiteInk: false },
  whimsical: { foil: false, whiteInk: false },
  regency: { foil: true, whiteInk: false },
  gatsby: { foil: true, whiteInk: true },
  cyber: { foil: false, whiteInk: true },
  // 23 Nov redraw, batch 1 — white ink under the light type of the two dark sheets.
  perlas: { foil: false, whiteInk: false },
  waling: { foil: false, whiteInk: true },
  capiz: { foil: false, whiteInk: false },
  hagdan: { foil: false, whiteInk: true },
  solihiya: { foil: false, whiteInk: false },
};

export function spotLayersFor(theme: InviteThemeId): { foil: boolean; whiteInk: boolean } {
  return SPOT_LAYERS[theme];
}

// ─── The theme on paper ─────────────────────────────────────────────────────

/** Where the theme's still sits on a card (THEMES-2026-09-24.md "Print"). */
export type StillPlacement = 'none' | 'top' | 'left' | 'full';

export type PrintLook = {
  theme: InviteThemeId;
  paper: string;
  ink: string;
  muted: string;
  accent: string;
  heading: string;
  /** The still (theme poster or the couple's hero) and where it sits. */
  still: StillPlacement;
  /** A veil over a `full` still, so type reads (the theme's own scrim). */
  scrim: { color: string; opacity: number } | null;
  /** Sepia the still (Vintage's collage). */
  sepia: boolean;
  /** The rule's centre glyph. */
  ornament: string;
  /** Font keys (see `PRINT_FONT_FILES`, or a Hub face — `hubPrintFont`). */
  headFont: PrintFontKey;
  scriptFont: PrintFontKey | null;
  bodyFont: PrintFontKey;
  /**
   * 🔤 THE HUB'S HEADINGS AND LABELS FONTS (`lib/print-hub-look.ts`): a card's title ("The Entourage", "Menu") and
   * its small caps (the eyebrow, a group's head). Absent = what a print drew before — the title in `headFont`, the
   * small caps in `bodyFont` — so a look built by `printLookFor` alone prints byte for byte as it did.
   */
  headingFont?: PrintFontKey;
  labelFont?: PrintFontKey;
  /**
   * 🖼 A PICTURE BACKGROUND ON PAPER (the Hub's own, `lib/print-hub-look.ts`): the picture runs to the bleed under
   * the Hub's own scrim (`outer`), and the words sit on a paper panel `inset` points in from the trim, veiled at
   * `inner` — never less than the Hub's scrim, and as much more as the words need to read on the picture's lightest
   * and darkest parts. Absent = a full still is veiled edge to edge by `scrim`, as before.
   */
  frame?: { inset: number; feather: number; outer: number; inner: number } | null;
  /** Names print in caps (the deco and neon faces). */
  capsNames: boolean;
  /**
   * 🏷 HOW THE PRINT CARRIES SETNAYAN (owner 2026-10-21, *"i want the prints branded with setnayan"*, option A —
   * `brandPiece`, lib/print-layout.ts): `line` — the plain-white FREE print: "Made with Setnayan · setnayan.com" on the
   * front's bottom edge; `mark` — the Hub-look PRO print: a tiny Setnayan mark on the back, or at the very edge of a
   * piece with no back. Absent = read by the theme (`printBrandOf`).
   */
  brand?: PrintBrand;
};

/**
 * The ways a print carries Setnayan — see `PrintLook.brand`. 🏷 `none` (Build 6 Lane L, DECISION_LOG 2026-11-04 "PRO =
 * NONE"): an Event Pro event's prints and passes carry no Setnayan mark at all — set from the event's plan in
 * `loadPrintSet` (`printBrandForMark`), never by a look.
 */
export type PrintBrand = 'line' | 'mark' | 'none';

/**
 * 🏷 How THIS look carries Setnayan. Every look a couple's print is drawn in names it (`plainPrintLook` → line, the Pro
 * looks → mark); a look that does not is read by its theme: Classic is the free print's face, every other theme on paper
 * is Event Pro (DECISION_LOG 2026-10-21 "free = plain white").
 */
export function printBrandOf(look: Pick<PrintLook, 'brand' | 'theme'>): PrintBrand {
  return look.brand ?? (look.theme === 'house' ? 'line' : 'mark');
}

/**
 * Fonts that ship IN the repo and are traced into every lambda
 * (`next.config.ts` outputFileTracingIncludes: `assets/cipher-fonts/*.ttf`,
 * `lib/social/fonts/*.ttf`). A theme's web face that is not bundled maps to the
 * nearest bundled one — the print route can only draw what the server holds.
 */
export const PRINT_FONT_FILES = {
  cormorant: 'assets/cipher-fonts/cormorant.ttf',
  bodoni: 'assets/cipher-fonts/bodoni-moda.ttf',
  cinzel: 'assets/cipher-fonts/cinzel.ttf',
  caslon: 'assets/cipher-fonts/libre-caslon-display.ttf',
  vidaloka: 'assets/cipher-fonts/vidaloka.ttf',
  pinyon: 'assets/cipher-fonts/pinyon-script.ttf',
  tangerine: 'assets/cipher-fonts/tangerine.ttf',
  luxurious: 'assets/cipher-fonts/luxurious-script.ttf',
  haviland: 'assets/cipher-fonts/mr-de-haviland.ttf',
  greatVibes: 'lib/social/fonts/GreatVibes-Regular.ttf',
  cardo: 'lib/social/fonts/Cardo-Regular.ttf',
  cardoBold: 'lib/social/fonts/Cardo-Bold.ttf',
  poppins: 'lib/social/fonts/Poppins-Regular.ttf',
  poppinsMedium: 'lib/social/fonts/Poppins-Medium.ttf',
  poppinsBold: 'lib/social/fonts/Poppins-Bold.ttf',
} as const;
/**
 * 🔤 A FACE THE COUPLE PICKED ON THEIR EVENT HUB (`lib/hub-fonts.ts`) — every one of them has a TrueType outline file
 * already in the repo (`LOGO_FONT_OUTLINE`, lib/logo-fonts.ts — the Logo's own), which the print engine reads
 * (`printFontFile`, lib/print-layout.ts). So the paper is set in the face the page is.
 */
export type HubPrintFontKey = `hub-${HubFontKey}`;
export type PrintFontKey = keyof typeof PRINT_FONT_FILES | HubPrintFontKey;
export const hubPrintFont = (key: HubFontKey): HubPrintFontKey => `hub-${key}`;

const STILLS: Record<InviteThemeId, StillPlacement> = {
  house: 'none',
  abaca: 'top',
  galeriya: 'left',
  cinderella: 'top',
  velvet: 'full',
  vintage: 'top',
  whimsical: 'top',
  regency: 'top',
  gatsby: 'full',
  cyber: 'full',
  // 23 Nov redraw, batch 1 — the still lies under the whole card, as each sheet's invitation draws it.
  perlas: 'full',
  waling: 'full',
  capiz: 'full',
  hagdan: 'top',
  solihiya: 'full',
};

const TYPE: Record<
  InviteThemeId,
  { head: PrintFontKey; script: PrintFontKey | null; body: PrintFontKey; ornament: string; caps?: boolean }
> = {
  house: { head: 'cormorant', script: 'greatVibes', body: 'cardo', ornament: '❦' },
  abaca: { head: 'caslon', script: 'tangerine', body: 'cardo', ornament: '❧' },
  galeriya: { head: 'cormorant', script: null, body: 'poppins', ornament: '—' },
  cinderella: { head: 'cormorant', script: 'pinyon', body: 'cardo', ornament: '✧' },
  velvet: { head: 'bodoni', script: 'pinyon', body: 'cardo', ornament: '✦' },
  vintage: { head: 'caslon', script: 'haviland', body: 'cardo', ornament: '❦' },
  whimsical: { head: 'vidaloka', script: 'greatVibes', body: 'cardo', ornament: '✿' },
  regency: { head: 'bodoni', script: 'luxurious', body: 'cardo', ornament: '❦' },
  gatsby: { head: 'cinzel', script: null, body: 'cardo', ornament: '◆', caps: true },
  cyber: { head: 'poppinsBold', script: null, body: 'poppins', ornament: '◆', caps: true },
  // 23 Nov redraw, batch 1 — every face its sheet names, set on paper too (each is a Hub face with its own outline).
  perlas: { head: hubPrintFont('italiana'), script: null, body: hubPrintFont('raleway'), ornament: '•', caps: true },
  waling: { head: hubPrintFont('gloock'), script: null, body: hubPrintFont('outfit'), ornament: '✦' },
  capiz: { head: hubPrintFont('marcellus'), script: null, body: hubPrintFont('mulish'), ornament: '◇' },
  hagdan: { head: hubPrintFont('lora'), script: null, body: hubPrintFont('worksans'), ornament: '—' },
  solihiya: { head: hubPrintFont('epilogue'), script: null, body: hubPrintFont('newsreader'), ornament: '—', caps: true },
};

/**
 * 🎨 A print wears the Mood Board palette over its theme (owner 2026-10-05,
 * DECISION_LOG "THE MOOD BOARD PALETTE IS THE PRIORITY") — its colours come
 * from the ONE resolver the guest page wears (`themeColours`,
 * `lib/theme-colours.ts`); the theme gives the type, the ornament and the
 * still. The caller asks the resolver with the event's `role_palette` (drafted
 * over live on the Maker's preview — `loadPrintSet`) and hands the answer in;
 * absent = the theme's own colours. (Handed in, not imported: three client
 * components import this module for its constants, and the resolver stays
 * out of their bundles.)
 *
 * A palette-dressed print over a FULL still is veiled in the palette's paper
 * (the guest page's ground does the same: its scrim is `bg-cream`), at least
 * the 0.8 the layout's own default veil uses, so its ink reads on the photo.
 */
export function printLookFor(
  theme: InviteThemeId,
  dressed: ThemeColours = { source: 'theme', colours: INVITE_THEMES[theme].palette },
): PrintLook {
  const t = INVITE_THEMES[theme];
  const type = TYPE[theme];
  const still = STILLS[theme];
  const { source, colours } = dressed;
  const scrim =
    still !== 'full'
      ? null
      : source === 'palette'
        ? { color: colours.canvas, opacity: Math.max(0.8, t.scrim?.opacity ?? 0) }
        : t.scrim;
  return {
    theme,
    paper: colours.canvas,
    ink: colours.ink,
    muted: colours.muted,
    accent: colours.accent,
    heading: colours.heading,
    still: t.media ? still : 'none',
    scrim,
    sepia: theme === 'vintage',
    ornament: type.ornament,
    headFont: type.head,
    scriptFont: type.script,
    bodyFont: type.body,
    capsNames: type.caps === true,
  };
}

// ─── Who gets what ──────────────────────────────────────────────────────────

export type PrintMode = 'screen' | 'sample' | 'print';

/**
 * The gate, in one place. Owner 2026-09-25, in two steps — "PRINTABLES ARE
 * PRO" (the P9 split), then "EVERY PRINT IS FREE IN THE CLASSIC LOOK; THE
 * THEMED VERSION IS PRO", which supersedes it — and 2026-09-29, Modern and
 * Cyber Neon free beside Classic:
 *   · every piece in a FREE theme (Classic, Modern, Cyber Neon — `isProPrint`
 *     is false) downloads print-ready — bleed, crop marks, no watermark — for
 *     every event, store shell included; a free theme is not a purchase;
 *   · the SAME piece in a Pro theme is Event Pro. Without Pro a Pro-themed
 *     piece is a SAMPLE — compressed, screen resolution, a "Sample" mark, no
 *     bleed, no crop marks, no layers — and the per-guest pass batch in a theme
 *     is refused;
 *   · the FREE group (`kind: 'free'` — the QR sheet, the registry, the seating
 *     pack, the caterer report) has no themed version, so it is always free;
 *   · in the app-store shell the THEMED print-ready path is ABSENT, not locked
 *     (App Review 3.1.1), so `printReady` is false there whatever the unlock says.
 *
 * `printReady` therefore means "may download PRO-THEMED print-ready files".
 */
export function printAccess(input: { ownsPro: boolean; storeShell: boolean }): {
  samples: boolean;
  printReady: boolean;
  offerPro: boolean;
} {
  const printReady = input.ownsPro && !input.storeShell;
  return { samples: true, printReady, offerPro: !input.ownsPro && !input.storeShell };
}

/**
 * 🗂 EVERY "DOWNLOAD ALL" IS EVENT PRO (owner 2026-10-16, DECISION_LOG "PRINTS: ONE AT A TIME IS FREE — EVERY 'DOWNLOAD ALL'
 * IS EVENT PRO"; verbatim: *"Whole set (PDF) and Every guest's pass (PDF) become Pro. Each piece's own PDF, and each guest's
 * own pass one at a time, stay free."*). The all-in-one files — every guest's pass ganged on A4 (`passes`, every size, the phone
 * card's included) and the whole set as one PDF (`set`, anything but its watermarked sample sheet) — need the event's Event Hub
 * Pro, in EVERY theme, Classic too. The route refuses them (`app/api/hub-print/[piece]/route.ts`); the page marks them ◆.
 * Each piece's own file and ONE guest's pass stay free (a Pro theme's print-ready file still asks for Pro: `mayServe`).
 *
 * 🗂 …AND THE ALL-GUESTS FILES AND EVERYTHING (owner 2026-10-17, DECISION_LOG "PRINTS: ONE SETTINGS SHEET, ONE DOWNLOAD PER PIECE,
 * VIEW AS ▾ ON GUEST PRINTS, ALL GUESTS ◆, EVERYTHING ◆"): the Guest QR sheet (`qr-codes`, every guest's QR — its on-screen
 * picture stays free) and the place-card pack (`seating-pack`, the directory, every sign and every place card) are all-guest
 * files now; `everything` is the set, every guest's pass and place card and the day's sheets in one PDF. ONE guest's QR and ONE
 * guest's place card stay free (`/api/website/qr/guest/<id>`, `/seating/print?guest=<id>`).
 *
 * 🎟 …EXCEPT EVERY GUEST'S TICKET AND THE GUEST QR SHEET — FREE AGAIN (owner 2026-10-22, DECISION_LOG "FREE IS READY, PRO IS
 * PERSONAL — ALL TICKETS AND THE QR SHEET ARE FREE"; verbatim: *"the goal of the free is to keep everything minimum ready but no
 * personalization."* · *"they pay to customize it."*). Every guest's pass in one file (`passes`) and every guest's QR on one sheet
 * (`qr-codes`) are what a free event needs to RUN its day, so they download free — and a free event's passes are plain white, like
 * every free print (`printLookForEvent`, #6744). What stays Pro is the DESIGNED set in one file: the whole set (`set`), Everything
 * (`everything`). The Pro list's "One download of the whole designed set" is held to this function both ways
 * (`the-pro-list-names-only-real-gates.test.ts`).
 *
 * 🏕 …AND THE PLACE-CARD PACK, FREE IN PLAIN (owner 5 Dec 2026, DECISION_LOG "EVERY PLACE CARD IN ONE FILE IS FREE IN PLAIN":
 * *"3 free in Plain"*). Every place card and table tent carries the guest's QR to the Event Hub — the guest moment — so a free
 * event prints them all at once, Plain. What paid plans buy on the pack is its LOOK, decided by `seatingPackTier` (themed on
 * Plus, Pro and Ultra; no Setnayan on Ultra), never the download.
 */
export function isAllInOnePrint(piece: string, mode: PrintMode): boolean {
  return piece === 'everything' || (piece === 'set' && mode !== 'sample');
}

/**
 * May this mode of this piece, drawn in this theme, be served to this viewer?
 * The route's refusal. A free theme and the free group are always yes; a
 * Pro-themed print-ready file (or the Pro-themed pass batch) needs `printReady`.
 */
export function mayServe(
  piece: PrintPieceKey,
  mode: PrintMode,
  access: { printReady: boolean },
  theme: InviteThemeId,
): boolean {
  if (PRINT_PIECES[piece].kind === 'free') return true;
  if (!isProPrint(theme)) return true;
  if (piece === 'passes') return access.printReady;
  if (mode === 'print') return access.printReady;
  return true;
}

// ─── The facts a card prints ────────────────────────────────────────────────

export type ScheduleBlockRow = {
  label?: string | null;
  block_type?: string | null;
  start_at?: string | null;
  location?: string | null;
  sort_order?: number | null;
  parent_block_id?: string | null;
  /** ⏰ Time TBA (migration 20271300482585) — `start_at` is the day at a placeholder 00:00, never a time to print. */
  time_tba?: boolean | null;
};

/**
 * THE CEREMONY BLOCK — not the first item of the run of show. The hub leads
 * with the first public block ("Guests arrive"); paper prints when the ceremony
 * starts (THEMES-2026-09-24.md: "the hub shows 1:30 PM; the owner's print says
 * 2:30 PM"). A top-level block of type `ceremony`, earliest first; null when the
 * couple has none — never a guess.
 */
export function ceremonyBlock<T extends ScheduleBlockRow>(blocks: readonly T[]): T | null {
  const ceremonies = blocks.filter((b) => b.block_type === 'ceremony' && !b.parent_block_id && b.start_at);
  ceremonies.sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
  return ceremonies[0] ?? null;
}

/** The first top-level block of a type, earliest first. */
export function firstBlockOf<T extends ScheduleBlockRow>(blocks: readonly T[], type: string): T | null {
  const hits = blocks.filter((b) => b.block_type === type && !b.parent_block_id && b.start_at);
  hits.sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
  return hits[0] ?? null;
}

/**
 * `start_at` stores the VENUE'S WALL CLOCK in a timestamptz column (prod holds
 * `14:00+00` for a 2 pm Manila ceremony) — so it is read as a wall clock, never
 * converted (`formatWallClock`). Converting it prints 10 PM.
 */
export function blockTime(block: ScheduleBlockRow | null): string | null {
  // ⏰ A Time-TBA chapter says so — its stored 00:00 is a placeholder, never "12:00 AM" (follow-up to #7158).
  if (block?.time_tba === true) return TIME_TBA;
  const t = formatWallClock(block?.start_at ?? null);
  return t || null;
}

/**
 * 🗓 THE PROGRAMME THE DETAILS CARD PRINTS — guests are handed this card, so it
 * lists only what the guests' schedule shows (`isOnTheGuestsSchedule`: public,
 * for Everyone, released), top-level moments with a time and a name, at most
 * eight, "2:00 PM · Ceremony".
 */
export function printProgram(
  blocks: readonly (ScheduleBlockRow & { is_public?: boolean | null; audience?: string | null; visibility?: string | null })[],
): string[] {
  return blocks
    .filter((b) => isOnTheGuestsSchedule(b) && !b.parent_block_id && b.start_at && b.label)
    .slice(0, 8)
    .map((b) => `${blockTime(b) ?? ''} · ${b.label}`);
}

// ─── The words on the cards ─────────────────────────────────────────────────

/**
 * What the cards print, RESOLVED — the layout's input. Each fact has ONE home,
 * and none of them is typed twice (owner 2026-09-25):
 *   · parents      — the GUEST LIST: guests whose role (or extra role) is
 *                    `bride_parents` / `groom_parents`. *"Parent's names should be
 *                    on the guest list"*. None there → the block is simply omitted.
 *   · openingLine  — `events.print_details.opening_line`, typed or started from a
 *                    template (`OPENING_LINE_TEMPLATES`).
 *   · rsvpContact  — a HOST picked from the event's hosts (coordinator included),
 *                    or the couple's own manual line. *"will either be the host
 *                    information or coordinator they just pick and allow manual
 *                    input as well"*.
 *   · giftLines    — E-GIFTS (`event_egift_methods`, the Pabuya page). *"E-Gifts
 *                    details should already have its own place on the sidebar.
 *                    that is where you get the information"*. Masked on paper.
 */
export type PrintParent = { name: string; deceased: boolean; side: 'groom' | 'bride' };
export type PrintDetails = {
  parents: PrintParent[];
  /** 👪 A christening's parents, as typed (`lib/parent-names.ts`) — on the Invitation card, where a wedding's parents stand. */
  parentNames?: ParentNames | null;
  openingLine: string | null;
  rsvpContact: string | null;
  giftLines: string[];
  /** The E-Gifts thank-you message (`events.pabuya_message`), when ticked. */
  thankYou?: string | null;
  /** The closing words (`events.special_message`), when ticked. */
  specialMessage?: string | null;
  /** Guest-visible schedule moments ("2:00 PM · Ceremony"), when ticked. */
  program?: string[];
  /** Add a 25 mm NFC sticker spot beside the QR (the QR itself is ALWAYS printed). */
  nfc?: boolean;
  /** A short excerpt of the couple's story (`events.our_story`), when ticked. */
  storyExcerpt?: string | null;
  /** Print guests' names on their passes (the Guest list toggle). */
  guestNames?: boolean;
  /** The passes' corners — `rounded` (the card standard, the default) or `square` (cut straight with a trimmer). */
  passCorners?: PassCorners;
  /** The pass card's look (lib/pass-card.ts) — the couple's one pick, stored as `pass_design`. */
  passDesign?: PassCardDesign;
  /** A small Setnayan mark in the pass card's foot — free events only (never on Pro). */
  setnayanMark?: boolean;
  /**
   * 🏷 PAPER ONLY — the printed phone card carries the free print's "Made with Setnayan · setnayan.com" line as the lowest
   * line of its own foot, inside its frame (`cardFoot`; owner 2026-10-21). Set by the print path alone, never by the
   * picture a guest saves.
   */
  brandLine?: boolean;
  /** 🔁 PAPER ONLY — the NFC sticker is on this pass's back, so its foot says "Scan or tap" (set by the print path alone). */
  nfcBack?: boolean;
};

/**
 * The NFC sticker the owner recommends, verbatim: *"The NFC Sticker recommended
 * is the 25mm diameter stickers"*. The "Place NFC sticker here" spot is drawn
 * true to this size in the print-ready PDF, with a clear margin around it.
 */
export const NFC_STICKER_DIAMETER_MM = 25;
export const NFC_STICKER_MARGIN_MM = 2;

export const EMPTY_PRINT_DETAILS: PrintDetails = { parents: [], openingLine: null, rsvpContact: null, giftLines: [] };

/** Who guests reply to — the CHOICE is what is stored, never a copied number. */
export type RsvpChoice = { kind: 'host'; moderatorId: string } | { kind: 'manual'; text: string };

/**
 * THE INCLUDE CHECKLIST — owner 2026-09-25: *"So they will check on what they
 * want added from the sidebar menu. Guest List · 3D Plan / 2D Plan / List ·
 * EGifts · Love Story · Schedule · Event Hub Link - QR or place sticker here"*,
 * then: *"QR is automatic. NFC is optional. we need that QR code since it is
 * universal and works for all"* — so the QR is not an include item at all.
 * Each source is ticked (with its sub-options) in the Maker's Details panel and
 * READ from where it already lives; an unticked item is simply left off.
 */
export type PassCorners = 'rounded' | 'square';
export const PASS_CORNERS: readonly PassCorners[] = ['rounded', 'square'];

export type PrintInclude = {
  guestNames: boolean;
  /** Rounded or square corners on every pass (Print settings › Passes). */
  passCorners: PassCorners;
  parents: boolean;
  seatPlan: 'none' | '3d' | '2d' | 'list';
  giftDetails: boolean;
  thankYou: boolean;
  loveStory: 'none' | 'excerpt';
  schedule: boolean;
  moodBoard: boolean;
  /** An NFC sticker spot IN ADDITION to the QR (the QR is always printed). */
  nfc: boolean;
  openingLine: boolean;
  rsvp: boolean;
  specialMessage: boolean;
};

export const DEFAULT_INCLUDE: PrintInclude = {
  guestNames: true,
  passCorners: 'rounded',
  parents: true,
  seatPlan: 'none',
  giftDetails: true,
  thankYou: false,
  loveStory: 'none',
  schedule: false,
  moodBoard: true,
  nfc: false,
  openingLine: true,
  rsvp: true,
  specialMessage: false,
};

export function parseInclude(raw: unknown): PrintInclude {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const bool = (k: keyof PrintInclude) => (typeof r[k] === 'boolean' ? (r[k] as boolean) : (DEFAULT_INCLUDE[k] as boolean));
  const pick = <T extends string>(k: keyof PrintInclude, allowed: readonly T[]): T =>
    (allowed as readonly unknown[]).includes(r[k]) ? (r[k] as T) : (DEFAULT_INCLUDE[k] as T);
  return {
    guestNames: bool('guestNames'),
    passCorners: pick('passCorners', PASS_CORNERS),
    parents: bool('parents'),
    seatPlan: pick('seatPlan', ['none', '3d', '2d', 'list'] as const),
    giftDetails: bool('giftDetails'),
    thankYou: bool('thankYou'),
    loveStory: pick('loveStory', ['none', 'excerpt'] as const),
    schedule: bool('schedule'),
    moodBoard: bool('moodBoard'),
    nfc: bool('nfc'),
    openingLine: bool('openingLine'),
    rsvp: bool('rsvp'),
    specialMessage: bool('specialMessage'),
  };
}

/** `events.print_details` as stored: only what has no other home, plus the include choices. */
export type StoredPrintDetails = {
  openingLine: string | null;
  rsvp: RsvpChoice | null;
  include: PrintInclude;
  menu: MenuMoment[];
  /**
   * The couple's own wording for the per-guest invite MESSAGE (owner
   * 2026-09-29: "create a copy text" → Send invite · Copy message · Send
   * invites one by one). Placeholders {name} {event} {date} {link}; NULL = our
   * wording (`defaultInviteTemplate`). It lives in this jsonb because it is the
   * Maker's Details › Words home — event-level words with no other home, read
   * by no guest page (only copied/shared from the couple's own phone). Every
   * writer of this column read-modify-writes through parse/serialize, so each
   * one CARRIES this key: a Details or Menu save never erases the message, and
   * a message save never touches the prints.
   */
  inviteMessage: string | null;
  /** The pass card's look (owner 2026-09-29) — absent reads as the default, Classic. */
  passDesign?: PassCardDesign;
  /**
   * 🖼 THE A3 OUR STORY POSTER'S OWN PHOTO (owner 2026-09-29, DECISION_LOG
   * "OWNER ANSWERS — TEN OPEN QUESTIONS" (1): *"Poster: can add media
   * background"*). Optional: absent, the theme's picture stays the default.
   * `w`/`h` are the photo's pixels, measured by the server when it was chosen —
   * the panel warns when they are too few for A3 paper (`posterPhotoTooSmall`).
   */
  posterPhoto?: PosterPhoto | null;
  /**
   * 🔤 THE EVENT'S NAME STYLE (owner 2026-09-30, DECISION_LOG "THE COUPLE PICKS
   * A NAME STYLE") — Full · Middle initial · Surname first, stored as
   * `name_style`. Event-wide words with no other home, like the invite message:
   * the entourage, the tickets, the printed cards, the name lists and `{name}`
   * all print through it (`lib/name-style.ts`). Absent reads as Full = today.
   * Saved by the Maker's Details › Names dropdown (`POST /api/hub-print/name-style`).
   */
  nameStyle?: NameStyle;
  /**
   * 🖼 THE OUR DAY POSTER'S BUILDER RECORD (`lib/day-poster.ts`, stored as `day_poster`): template, main and supporting
   * photos, the seven switches, the couple's line, style, size and the Finalize stamp. Absent reads as the default.
   * Every writer of this column carries it through parse/serialize, so no other save erases it.
   */
  dayPoster?: DayPoster;
  /**
   * 🏕 THE SEATING PACK'S FOLD ▾ (owner 5 Dec 2026, "TABLE PRINTS STAND (TENT FOLD)"; stored as `seating_fold`): Flat · Tent,
   * remembered per event. Absent reads as Flat, the choice a new event starts on. Saved by Studio › Prints' Fold ▾
   * (`POST /api/hub-print/seating-fold`); read by the seating pack (`seating/print/route.ts`) and the Prints row.
   */
  seatingFold?: SeatingFold;
  /** 👪 The parents' names as typed (`lib/parent-names.ts`, stored as `parent_names`). Carried by every writer. */
  parentNames?: ParentNames;
};

/** Fold ▾ on the seating pack — the folds' home is `lib/print-seating-pack.ts` (`SEATING_FOLDS`), which re-exports this. */
export type SeatingFold = 'flat' | 'tent';

export type PosterPhoto = { ref: string; w: number | null; h: number | null };

/**
 * The fewest pixels an A3 poster photo may have before the panel warns: A3 at
 * 150 dpi (297 × 420 mm → 1754 × 2480). Below it the print looks soft; 300 dpi
 * (3508 × 4961) is ideal. Either orientation counts — the photo is cropped to fill.
 */
export const POSTER_PHOTO_MIN_PX = { short: 1754, long: 2480 } as const;

export function posterPhotoTooSmall(p: PosterPhoto | null | undefined): boolean {
  if (!p || !p.w || !p.h) return false;
  const short = Math.min(p.w, p.h);
  const long = Math.max(p.w, p.h);
  return short < POSTER_PHOTO_MIN_PX.short || long < POSTER_PHOTO_MIN_PX.long;
}

/** Only the couple's own uploads for THIS event may sit behind the poster. */
export function posterPhotoRefAllowed(ref: string, eventId: string): boolean {
  return /^r2:\/\/[a-z0-9-]+\/events\//.test(ref) && ref.includes(`/events/${eventId}/`) && ref.length <= 600 && !ref.includes('..');
}

function parsePosterPhoto(raw: unknown): PosterPhoto | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.ref !== 'string' || !r.ref.startsWith('r2://') || r.ref.length > 600) return null;
  const px = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 100_000 ? Math.round(v) : null);
  return { ref: r.ref, w: px(r.w), h: px(r.h) };
}

// ─── The Menu ───────────────────────────────────────────────────────────────

/**
 * THE MENU, BY THE MOMENTS OF THE NIGHT — owner 2026-09-28, verbatim: *"add to
 * print out our meals for tonight. from vendors from ceremony, to cocktail to
 * the buffet."* Each moment (after the ceremony · cocktails · the buffet ·
 * dessert) with its dishes, in the order they happen.
 *
 * Its home is `events.print_details.menu` — the jsonb whose rule is "only what
 * has no other home" (migration 20271247112792). Measured 2026-09-28: no
 * caterer on the platform authors a dish list (the food schemas count sample
 * menus and store uploads; package lines are services), so what the couple
 * types has no other home. A booked caterer's package lines are READ at print
 * time (`readCatererMenu`) and never copied in here.
 *
 * Caps keep the stored JSON well inside the column's 16 KB CHECK.
 */
export type MenuMoment = { title: string; dishes: string[] };
export const MENU_MAX_MOMENTS = 8;
export const MENU_MAX_DISHES = 16;
export const MENU_TITLE_MAX = 60;
export const MENU_DISH_MAX = 100;

/** Stored or posted menu → what prints. Unknown shapes are DROPPED, never repaired. */
export function parseMenu(raw: unknown): MenuMoment[] {
  if (!Array.isArray(raw)) return [];
  const out: MenuMoment[] = [];
  for (const m of raw.slice(0, MENU_MAX_MOMENTS)) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) continue;
    const r = m as Record<string, unknown>;
    const title = clean(r.title, MENU_TITLE_MAX) ?? '';
    const dishes = (Array.isArray(r.dishes) ? r.dishes : [])
      .map((d) => clean(d, MENU_DISH_MAX))
      .filter((d): d is string => Boolean(d))
      .slice(0, MENU_MAX_DISHES);
    if (!title && !dishes.length) continue;
    out.push({ title, dishes });
  }
  return out;
}

/**
 * THE OUR STORY POSTER'S WORDS — the couple's Love Story as it prints: its
 * chapters in reading order ("How we met", "The yes" …), each with its
 * moments (when · the line · where). READ from the one Love Story source
 * (`loveStoryScenes`, `lib/love-story-moments.ts` — hidden moments are not
 * there) by `printStoryChapters` in `lib/love-story-moments.ts`; never typed here.
 * 🗣 A moment the partners wrote in their own voices prints them in `line`, one per voice, named
 * ("Maria: … · Jose: …", owner 2026-10-17 — `momentReadLine`); a moment with none prints the line told together.
 */
export type PrintStoryMoment = { when: string; line: string; place: string | null };
export type PrintStoryChapter = { label: string; moments: PrintStoryMoment[] };

/** Does this story have anything to print? The poster is never printed blank. */
export function storyHasMoments(story: readonly PrintStoryChapter[] | null | undefined): boolean {
  return Boolean(story?.some((c) => c.moments.some((m) => m.line || m.place)));
}

/** Does this menu have anything to print? A card is never printed blank. */
export function menuHasDishes(menu: readonly MenuMoment[] | null | undefined): boolean {
  return Boolean(menu?.some((m) => m.dishes.length > 0));
}

/**
 * The schedule's FOOD moments — the rows a couple already made (a cocktail
 * hour, a reception & dinner) offered as the menu's moments, in time order, so
 * the menu is started from the night they planned rather than typed twice.
 */
export const FOOD_BLOCK_TYPES = ['cocktails', 'dinner', 'reception'] as const;
const FOOD_WORDS = /\b(cocktails?|dinner|lunch|breakfast|brunch|buffet|meal|merienda|snacks?|dessert|reception|tea)\b/i;
export function foodMoments<T extends ScheduleBlockRow>(blocks: readonly T[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const top = blocks
    .filter((b) => !b.parent_block_id && b.label && b.start_at)
    .filter((b) => (FOOD_BLOCK_TYPES as readonly string[]).includes(b.block_type ?? '') || FOOD_WORDS.test(b.label ?? ''))
    .sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
  for (const b of top) {
    const t = clean(b.label, MENU_TITLE_MAX);
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out;
}

const LINE_MAX = 160;
const clean = (v: unknown, max = LINE_MAX): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim().slice(0, max);
  return s || null;
};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `events.print_details` → what was chosen. Stored JSON is data a person typed,
 * not a promise about shape: anything unknown is DROPPED, never repaired, and an
 * absent or broken value is nothing — never an invented opening line.
 */
export function parsePrintDetails(raw: unknown): StoredPrintDetails {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { openingLine: null, rsvp: null, include: { ...DEFAULT_INCLUDE }, menu: [], inviteMessage: null, passDesign: DEFAULT_PASS_CARD_DESIGN, nameStyle: DEFAULT_NAME_STYLE };
  const r = raw as Record<string, unknown>;
  let rsvp: RsvpChoice | null = null;
  const c = r.rsvp && typeof r.rsvp === 'object' ? (r.rsvp as Record<string, unknown>) : null;
  if (c?.kind === 'host' && typeof c.moderator_id === 'string' && UUID_RE.test(c.moderator_id)) {
    rsvp = { kind: 'host', moderatorId: c.moderator_id };
  } else if (c?.kind === 'manual') {
    const text = clean(c.text);
    if (text) rsvp = { kind: 'manual', text };
  }
  const parentNames = storedParentNamesOf(r);
  return {
    openingLine: clean(r.opening_line, 240),
    rsvp,
    include: parseInclude(r.include),
    menu: parseMenu(r.menu),
    inviteMessage: sanitizeInviteTemplate(r.invite_message),
    passDesign: passCardDesignFrom(r.pass_design),
    posterPhoto: parsePosterPhoto(r.poster_photo),
    nameStyle: nameStyleFrom(r.name_style),
    ...(r.day_poster && typeof r.day_poster === 'object' ? { dayPoster: parseDayPoster(r.day_poster) } : {}),
    ...(r.seating_fold === 'tent' || r.seating_fold === 'flat' ? { seatingFold: r.seating_fold } : {}),
    ...(parentNames ? { parentNames } : {}),
  };
}

/** The stored shape — what the form writes (snake_case, like every column). */
export function serializePrintDetails(d: StoredPrintDetails): Record<string, unknown> {
  return {
    opening_line: d.openingLine,
    rsvp: d.rsvp ? (d.rsvp.kind === 'host' ? { kind: 'host', moderator_id: d.rsvp.moderatorId } : { kind: 'manual', text: d.rsvp.text }) : null,
    include: d.include,
    menu: d.menu,
    invite_message: d.inviteMessage,
    pass_design: d.passDesign ?? DEFAULT_PASS_CARD_DESIGN,
    poster_photo: d.posterPhoto ? { ref: d.posterPhoto.ref, w: d.posterPhoto.w, h: d.posterPhoto.h } : null,
    name_style: d.nameStyle ?? DEFAULT_NAME_STYLE,
    // Only once the couple has opened the builder — an untouched event's JSON stays byte for byte as it was.
    ...(d.dayPoster ? { day_poster: serializeDayPoster(d.dayPoster) } : {}),
    // Only once Fold ▾ has been picked — likewise.
    ...(d.seatingFold ? { seating_fold: d.seatingFold } : {}),
    // Only once a name was typed — likewise.
    ...(d.parentNames ? { [PARENT_NAMES_KEY]: d.parentNames } : {}),
  };
}

/* The opening-line templates live in `lib/opening-lines.ts` (tap-to-type's
   Wording ▾ offers them too, without loading this file) — re-exported here. */
export { OPENING_LINE_TEMPLATES, type OpeningLineTemplate } from './opening-lines';

/**
 * A parent's printed name. 🕯 A parent the couple marked "Passed away" on the
 * guest card prints as "the late <name>" — the owner's words (DECISION_LOG
 * 2026-09-25, "PRINT CONTENT COMES FROM WHERE IT ALREADY LIVES": listed, never
 * counted). Everyone else prints as themselves.
 */
export function parentLine(p: PrintParent): string {
  return p.deceased ? `the late ${p.name}` : p.name;
}

/**
 * A gift line with its account number MASKED: every run of 6+ digits keeps its
 * last four (`•••• 7890`). An invitation is handed to a hundred people and
 * photographed; the full number belongs on the couple's gift page, not on
 * paper (the board's placeholder is `Account number: •••• ••••` — never real).
 */
export function maskAccountLine(line: string): string {
  return line.replace(/\d[\d\s-]{4,}\d/g, (run) => {
    const digits = run.replace(/\D/g, '');
    if (digits.length < 6) return run;
    return `•••• ${digits.slice(-4)}`;
  });
}

/** "Indalecio & Claire" → the two names; one name stays one. */
export function coupleNames(displayName: string | null | undefined): { first: string; second: string | null } {
  const raw = (displayName ?? '').trim();
  const parts = raw.split(/\s+(?:&|and|\+)\s+/i).map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) return { first: parts[0]!, second: parts.slice(1).join(' & ') };
  return { first: raw || 'Our event', second: null };
}

/** `2026-12-18` → "Friday, the eighteenth of December, 2026" is the formal
 *  form; paper uses the plain one: "Friday · December 18, 2026".
 *
 *  📅 ONE DATE, TWO DOORS (owner 2026-10-21, *"most of the settings is already on the event hub"*): the print says the date AS
 *  PRECISE AS THE EVENT HUB HOLDS IT (`events.event_date_precision`, the Hub's `dateDisplayOf`). A couple who has only picked a
 *  month ("December 2026") stores the month's first day — the print used to read that stand-in day as the wedding day and
 *  print "Tuesday · December 1, 2026". A month prints "December 2026"; a year prints "2026"; only a day prints a weekday. */
export function printedDate(eventDate: string | null | undefined, precision?: string | null): string | null {
  if (!eventDate || !/^\d{4}-\d{2}-\d{2}/.test(eventDate)) return null;
  const [y, m, d] = eventDate.slice(0, 10).split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  // 📅 A paper names a day only when the hosts chose one (`knownEventDay`), as the cover does.
  const known = knownEventDay(eventDate, precision);
  if (!known && precision === 'year') return String(y);
  if (!known) return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const weekday = date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const md = date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return `${weekday} · ${md}`;
}

/**
 * 📍 ONE VENUE, TWO DOORS (owner 2026-10-21, *"most of the settings is already on the event hub. like parents and other
 * details."*; DECISION_LOG 2026-10-04 "venues follow the booking"). The print's venue lines are the Event Hub's own venues —
 * `resolveEventVenues` (lib/event-venues.ts), the pick the Hub's Venue scene and the Maker's Venues row draw — never a
 * second pick. Before, the print took a Schedule moment's typed `location` FIRST (a place the Hub's Venue scene never shows),
 * and for an unbooked reception preferred the Save-the-Date's typed name over `events.venue_name` (the Hub's order is the
 * reverse) — so a card could print a place the Event Hub did not name.
 *
 *   · one place for both ("Ceremony & Reception") → the venue line, no "Reception to follow" place;
 *   · a ceremony and a reception → each its own line;
 *   · no venue the Hub knows → no line (never a guess).
 */
export function printVenueLines(venues: ReadonlyArray<{ role: string; name: string | null }>): { ceremony: string | null; reception: string | null } {
  const named = (v: { name: string | null } | undefined) => v?.name?.trim() || null;
  const both = venues.find((v) => v.role === 'both');
  if (both) return { ceremony: named(both), reception: null };
  return { ceremony: named(venues.find((v) => v.role === 'ceremony')), reception: named(venues.find((v) => v.role === 'reception')) };
}

/**
 * Characters a bundled face can draw. The glyph pipeline turns text into
 * outlines from the TTF; a character the face lacks draws as `.notdef` (a box).
 * Emoji and pictographs are dropped rather than printed as boxes.
 */
export function printableText(s: string): string {
  return s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE0F}]/gu, (ch) =>
    ch === '†' || ch === '✦' || ch === '❦' || ch === '❧' || ch === '✧' || ch === '✿' || ch === '◆' ? ch : '',
  ).trim();
}
