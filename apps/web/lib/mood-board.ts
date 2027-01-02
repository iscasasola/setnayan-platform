import type { RoleGroup } from './role-groups';
import type { GuestRole } from './guests';
import type { PaletteStyle } from './palette-styles';

/**
 * Palette keys split into three families:
 *   • Venue — ceremony / reception (overall event vibe)
 *   • Couple — bride / groom (attire palettes for the couple)
 *   • Roles — wedding_party (the shared FALLBACK) + its four split sub-keys
 *     (maid_of_honor / best_man / bridesmaids / groomsmen), parents & immediate
 *     family, sponsors, bearers, officiants, muslim_principals (Nikah cast) and
 *     plain `guest` — each shown only when a guest actually holds that role.
 *
 * Reception palette is FIVE colors, every slot named: Dominant · Supporting ·
 * Accent · Neutral · Accent 2 (see PALETTE_LIMITS.reception below).
 */
export type CouplePaletteKey = 'bride' | 'groom';

// The mood-board's 'bride' and 'groom' palette keys (attire palettes)
// stand in for the 'couple' role group from role-groups.ts — there's no
// separate 'couple' palette. Excluded here to avoid forcing a redundant
// key on every palette record.
//
// TAXONOMY v2 (owner-locked 2026-07-08): the Wedding Party palette SPLITS into
// four specific role keys (maid_of_honor / best_man / bridesmaids / groomsmen);
// `wedding_party` STAYS as the shared FALLBACK when a specific key is unfilled.
// `parents_immediate_family` supersedes the dormant `vip_family` palette key
// (which was never in PALETTE_ORDER, so no saved event ever carried it). And
// `muslim_principals` — the Nikah cast (wali/witness/imam/wakil) — is now a REAL
// attire key (the old exclusion is lifted); it surfaces ONLY for muslim weddings
// via the existing Nikah role set, so non-muslim boards are unchanged.
export type PaletteKey =
  | 'ceremony'
  | 'reception'
  | CouplePaletteKey
  // wedding_party (fallback) · principal/secondary sponsors · bearers ·
  // officiants · muslim_principals. 'couple' + 'other_roles' have no palette;
  // 'vip_family' is superseded by 'parents_immediate_family' (added below).
  // 'honoree' is excluded with the other three: a palette key is a group of
  // people who are DRESSED alike, and the celebrant is one person (or two)
  // whose colour the couple picks directly. Adding it here would have widened
  // the palette space — which the mood board, the 3D seating lab, the concept
  // PDF and the tour gallery all index by name — for a group that never wears
  // a uniform.
  // A debut's court and a christening's godparents are out too: they wear the guests' colours until the owner asks for its own.
  | Exclude<RoleGroup, 'other_roles' | 'couple' | 'vip_family' | 'honoree' | 'debut_roses' | 'debut_candles' | 'debut_treasures' | 'debut_escorts' | 'godparents'>
  // Wedding-party SPLIT — specific role keys that fall back to wedding_party.
  | 'maid_of_honor'
  | 'best_man'
  | 'bridesmaids'
  | 'groomsmen'
  // Parents + immediate family of both sides (was the dormant vip_family key).
  | 'parents_immediate_family'
  | 'guest';

/**
 * Advanced room-dressing overrides. Each field is DERIVED from the reception
 * palette by default (see `resolveRoomDressing`) and is honored ONLY when the
 * couple explicitly sets it. NOT a `PaletteKey`: its value is a single hex per
 * field (not a color list), so it never flows through the PaletteKey machinery
 * — `sanitizeRolePalette` and the editor handle it explicitly.
 */
export type RoomDressing = {
  linens?: string;
  chairs?: string;
  florals?: string;
  lighting_warmth?: string;
  /* 🎨 EVERY PALETTE PART CAN BE SET (owner 2026-10-19, DECISION_LOG "PALETTE + INSPIRATION AS ONE LIST": "yes all
     circles"). The parts Studio › Mood Board draws that had no colour of their own — each FOLLOWS its main colour
     until set (`resolveRoomDressing`). Same jsonb object, same one hex per part; no column, no migration. */
  stage?: string;
  ceiling?: string;
  walls?: string;
  tunnel?: string;
  ribbons_candles?: string;
  bridal_bouquet?: string;
  entourage_bouquets?: string;
  flower_accents?: string;
  cake?: string;
};

/**
 * A couple-authored palette role beyond the fixed taxonomy above (owner
 * directive: "Ring bearer's dog," but really anything). `key` is a stable
 * slug derived from `label` at save time so re-saving the same name is
 * idempotent — it never creates a duplicate row. Not validated against
 * `PaletteKey`: a custom role's name is free text, not a fixed vocabulary.
 */
export type CustomPaletteRole = {
  key: string;
  label: string;
  colors: string[];
};

export type RolePalette = Partial<Record<PaletteKey, string[]>> & {
  room_dressing?: RoomDressing;
  custom_roles?: CustomPaletteRole[];
  /**
   * Role keys the couple has edited directly in the Palette section (02) —
   * MB5's `touchedRoles`. A touched role's own colors are never overwritten
   * by a change to the majors or the palette style; only releasing it (the
   * "Match my main colours again" control) removes a key from this set.
   * Lives inside this same JSONB column, a sibling of `room_dressing` and
   * `custom_roles`, so no migration is needed — see `DERIVABLE_PALETTE_KEYS`.
   * `reception` (the majors themselves) and `officiants` (never derived) are
   * never valid members; `sanitizeRolePalette` enforces this.
   */
  touched_roles?: PaletteKey[];
  /**
   * The palette-style engine's mode ('simple' | 'depth' | 'complex') for
   * this board — a sibling of `room_dressing`, same JSONB column. Unknown or
   * absent values normalize to 'depth' via `sanitizePaletteStyle`, never to
   * a render-time guess.
   */
  palette_style?: PaletteStyle;
};

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

// Caps for couple-authored custom roles — mirrors the fixed taxonomy's own
// bounds rather than inventing new ones: 6 is the highest per-key `max` any
// fixed role uses (bridesmaids/groomsmen/wedding_party/guest), and 60 chars
// is a generous single-line label length for a UI chip.
export const MAX_CUSTOM_ROLES = 10;
export const MAX_CUSTOM_ROLE_COLORS = 6;
export const MAX_CUSTOM_ROLE_LABEL_LENGTH = 60;

/**
 * Derive a stable slug key from a couple-typed custom role label — lowercase,
 * non-alphanumeric runs collapsed to a single dash, trimmed. Mirrors the
 * house `slugify` pattern in `lib/slugs.ts`, reimplemented locally (rather
 * than imported) so this pure, isomorphic module doesn't pull the slug
 * module's Supabase-client typed imports into the `palette-editor.tsx`
 * client bundle. Empty/entirely-punctuation labels fall back to a stable
 * `custom-role` placeholder so a role is never silently unaddressable.
 */
export function slugifyCustomRoleKey(label: string): string {
  const slug = label
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip diacritics
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return slug || 'custom-role';
}

export type PaletteLimits = {
  min: number;
  max: number;
  label: string;
  hint: string;
  /** Per-index labels — one per slot, e.g. reception's
   *  ["Dominant", "Supporting", "Accent", "Neutral", "Accent 2"]. */
  slotLabels?: ReadonlyArray<string>;
  /** Grouping tag for UI sectioning. */
  family: 'venue' | 'couple' | 'role';
  /**
   * What several colors on this key MEAN (owner, 2026-09-21: "for everybody
   * except the guests, it is main color + accent color").
   *   • `outfit`  — ONE look: color 1 is the main piece, the rest accents.
   *   • `options` — guests wear ANY ONE of these; never combined on a figure.
   *   • `scene`   — a venue palette, not attire.
   * Required, so a new key cannot ship without deciding.
   */
  meaning: 'scene' | 'outfit' | 'options';
};

/** Slot names for every `outfit` key — sized to the largest outfit `max` (6). */
export const OUTFIT_SLOT_LABELS: ReadonlyArray<string> = [
  'Main',
  'Accent',
  'Accent 2',
  'Accent 3',
  'Accent 4',
  'Accent 5',
];

/**
 * Per-key min/max color counts.
 *   • Ceremony: 1–3 (smaller, more reverent)
 *   • Reception: 3–5 (dominant + supporting + accent + neutral + accent 2)
 *   • Wedding Party: 3–6 (matching attire, more coordination)
 *   • Guests with a role: 1–3 (sponsors, bearers, officiants)
 *   • Plain guests: 3–6 (dress-code options guests pick from)
 */
export const PALETTE_LIMITS: Record<PaletteKey, PaletteLimits> = {
  ceremony: {
    min: 1,
    max: 3,
    label: 'Ceremony palette',
    hint: 'Overall ceremony venue setting — 1 to 3 colors',
    meaning: 'scene',
    family: 'venue',
  },
  // RECEPTION IS FIVE (owner directive 2026-09-03: "themes must be 5 colors").
  // Every one of the 2,600 seeded themes now ships exactly five, in these
  // slots — see RECEPTION_PALETTE_SIZE / completeReceptionFive in
  // lib/moodboard-theme-generator.ts, which is the single implementation
  // behind both the hand-authored and the generated rows.
  //
  // 🔑 `max` IS LOAD-BEARING, NOT COSMETIC. `sanitizeRolePalette` below slices
  // every palette to `max`, and it is the ONLY writer path — so a `max` under
  // 5 would silently CLAMP every five-color theme back down on its way into
  // the event and the swatch strip would look exactly like a correct
  // three-color board. Never lower this below RECEPTION_PALETTE_SIZE.
  //
  // `min` stays 3: a couple who wants to simplify their OWN palette may, and
  // min is only a soft warning in palette-editor.tsx, never a save block.
  reception: {
    min: 3,
    max: 5,
    label: 'Reception palette',
    hint: 'Dominant + supporting + accent + two neutrals — 3 to 5 colors',
    slotLabels: ['Dominant', 'Supporting', 'Accent', 'Neutral', 'Accent 2'],
    meaning: 'scene',
    family: 'venue',
  },
  bride: {
    min: 1,
    max: 3,
    label: 'Bride',
    hint: "The bride's attire palette — 1 to 3 colors",
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'couple',
  },
  // 👔 FOUR, not three (owner 2026-10-16, "ATTIRE COLOUR ZONES" + "EACH ROLE HAS ITS OWN LIST OF DESIGNS"): the groom's
  // 3-piece suit is four zones — coat & pants · tie · shirt · vest — one fixed dot each.
  groom: {
    min: 1,
    max: 4,
    label: 'Groom',
    hint: "The groom's attire palette — 1 to 4 colors",
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'couple',
  },
  // Wedding Party — the shared FALLBACK palette (taxonomy v2). Still set-once for
  // couples who don't want per-role colors; the four specific keys below override
  // it when filled.
  wedding_party: {
    min: 3,
    max: 6,
    label: 'Wedding Party (all)',
    hint: 'Shared fallback — colors any entourage role without its own palette · 3 to 6 colors',
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'role',
  },
  // Wedding-party SPLIT keys (taxonomy v2). MoH covers maid + matron of honor.
  maid_of_honor: {
    min: 1,
    max: 3,
    // Covers the man of honor too (owner 2026-10-19: "maid/matron/man of honor").
    label: 'Maid / Matron / Man of Honor',
    hint: 'The maid, matron or man of honor — 1 to 3 colors (falls back to Wedding Party)',
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'role',
  },
  best_man: {
    min: 1,
    max: 3,
    // Key stays `best_man` (stored on live boards); the words cover both
    // (owner 2026-09-30: "either best man or best woman").
    label: 'Best Man / Best Woman',
    hint: 'The best man or best woman — 1 to 3 colors (falls back to Wedding Party)',
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'role',
  },
  bridesmaids: {
    min: 3,
    max: 6,
    label: 'Bridesmaids',
    hint: 'Coordinated bridesmaid attire — 3 to 6 colors (falls back to Wedding Party)',
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'role',
  },
  groomsmen: {
    min: 3,
    max: 6,
    label: 'Groomsmen',
    hint: 'Coordinated groomsmen attire — 3 to 6 colors (falls back to Wedding Party)',
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'role',
  },
  // Parents + immediate family of both sides (was the dormant vip_family key).
  // The 4 immediate-family roles (bride/groom parents + bride/groom immediate
  // family) share one palette since they're seated as one cluster on iteration
  // 0008's Tier-1 ring.
  parents_immediate_family: {
    min: 1,
    max: 3,
    label: 'Parents & Immediate Family',
    hint: 'Parents and immediate family of both sides — 1 to 3 colors',
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'role',
  },
  // Nikah principals (wali · witnesses · imam · wakil). Surfaces ONLY for muslim
  // weddings (those roles only appear via the ceremony-aware MUSLIM_ROLE_SET), so
  // a non-muslim board never shows this section.
  muslim_principals: {
    min: 1,
    max: 3,
    label: 'Nikah Principals',
    hint: 'Wali · witnesses · imam · wakil — 1 to 3 colors',
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'role',
  },
  principal_sponsors: {
    min: 1,
    max: 3,
    label: 'Principal Sponsors',
    hint: 'Ninongs & ninangs — 1 to 3 colors',
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'role',
  },
  secondary_sponsors: {
    min: 1,
    max: 3,
    label: 'Secondary Sponsors',
    hint: 'Candle · veil · cord · coin — 1 to 3 colors',
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'role',
  },
  bearers_flower_girl: {
    min: 1,
    max: 3,
    label: 'Bearers & Flower Girl',
    hint: 'Ring / bible / coin bearers and flower girl — 1 to 3 colors',
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'role',
  },
  officiants: {
    min: 1,
    max: 3,
    label: 'Officiants & Readers',
    hint: 'Officiant · lectors · soloists — 1 to 3 colors',
    meaning: 'outfit',
    slotLabels: OUTFIT_SLOT_LABELS,
    family: 'role',
  },
  // 👗 FIVE, not six (owner 2026-10-16: *"we most likely will have max of 5 guests palettes"*) — each option is drawn as
  // its own guest figure, side by side. `sanitizeRolePalette` slices to this, so it is the cap on every write.
  guest: {
    min: 3,
    max: 5,
    label: 'Plain guests',
    hint: 'Dress-code palette guests can choose from — 3 to 5 colors',
    meaning: 'options',
    family: 'role',
  },
};

// Importance order — mirrors ROLE_IMPORTANCE (role-groups.ts): couple → parents
// & immediate family → Nikah principals → wedding party (specific sub-keys BEFORE
// the shared `wedding_party` fallback) → sponsors → bearers → officiants → guest.
// Anything not in this list is NOT sanitized/saved, so every new color key MUST
// appear here to round-trip.
export const PALETTE_ORDER: ReadonlyArray<PaletteKey> = [
  'ceremony',
  'reception',
  'bride',
  'groom',
  'parents_immediate_family',
  'muslim_principals',
  'maid_of_honor',
  'best_man',
  'bridesmaids',
  'groomsmen',
  'wedding_party',
  'principal_sponsors',
  'secondary_sponsors',
  'bearers_flower_girl',
  'officiants',
  'guest',
];

/**
 * Every `PaletteKey` the palette-style engine (`lib/palette-styles.ts`) can
 * derive, and therefore every valid member of `RolePalette.touched_roles`.
 * `reception` is excluded — the majors are never "derived", they ARE the
 * source (see the one-directional rule, MB5). `officiants` is excluded too
 * — vestment color follows the church's own calendar and is never derived,
 * so there is nothing to release it back to.
 */
export const DERIVABLE_PALETTE_KEYS: ReadonlyArray<PaletteKey> = PALETTE_ORDER.filter(
  (k) => k !== 'reception' && k !== 'officiants',
);

const PALETTE_STYLE_KEYS: ReadonlyArray<PaletteStyle> = ['simple', 'depth', 'complex'];

/**
 * Unknown or absent values normalize to 'depth' — never to a render-time
 * guess. Matches the prototype's `sanitizePaletteStyle` / init default.
 */
export function sanitizePaletteStyle(raw: unknown): PaletteStyle {
  return PALETTE_STYLE_KEYS.includes(raw as PaletteStyle) ? (raw as PaletteStyle) : 'depth';
}

/**
 * Family membership lookup — drives conditional rendering. Venue and couple
 * palettes always show. Role-family palettes only show when the event has at
 * least one guest with a role mapping to that key, so the Mood Board doesn't
 * present empty palette slots couples will never use.
 */
export const ROLE_FAMILY_KEYS: ReadonlyArray<PaletteKey> = [
  'parents_immediate_family',
  'muslim_principals',
  'maid_of_honor',
  'best_man',
  'bridesmaids',
  'groomsmen',
  'wedding_party',
  'principal_sponsors',
  'secondary_sponsors',
  'bearers_flower_girl',
  'officiants',
];

/**
 * Accepts both the legacy shape (`{ key: "#RRGGBB" }`) and the new shape
 * (`{ key: ["#RRGGBB", …] }`). Drops invalid colors, clamps to per-key max,
 * upper-cases for consistency. Min is NOT enforced here — the UI surfaces a
 * warning but doesn't block save (couples may want to draft incrementally).
 */
export function sanitizeRolePalette(raw: unknown): RolePalette {
  if (typeof raw !== 'object' || raw === null) return {};
  const out: RolePalette = {};
  for (const key of PALETTE_ORDER) {
    const v = (raw as Record<string, unknown>)[key];
    let colors: string[] = [];
    if (typeof v === 'string') {
      if (HEX_RE.test(v)) colors = [v.toUpperCase()];
    } else if (Array.isArray(v)) {
      colors = v
        .filter((c): c is string => typeof c === 'string' && HEX_RE.test(c))
        .map((c) => c.toUpperCase());
    }
    const max = PALETTE_LIMITS[key].max;
    colors = colors.slice(0, max);
    if (colors.length > 0) out[key] = colors;
  }
  // Room-dressing overrides live OUTSIDE the PaletteKey machinery (single hex per
  // field, not a color list), so preserve/validate them explicitly rather than
  // letting the PALETTE_ORDER rebuild silently drop them. Only valid hex fields
  // are kept; the block is omitted entirely when nothing survives.
  const rd = sanitizeRoomDressing((raw as Record<string, unknown>).room_dressing);
  if (rd) out.room_dressing = rd;
  const custom = sanitizeCustomRoles((raw as Record<string, unknown>).custom_roles);
  if (custom) out.custom_roles = custom;
  const touchedRoles = sanitizeTouchedRoles((raw as Record<string, unknown>).touched_roles);
  if (touchedRoles) out.touched_roles = touchedRoles;
  const paletteStyleRaw = (raw as Record<string, unknown>).palette_style;
  if (paletteStyleRaw != null) out.palette_style = sanitizePaletteStyle(paletteStyleRaw);
  return out;
}

/** Drop anything not in `DERIVABLE_PALETTE_KEYS`, de-dupe, drop the block
 *  entirely when nothing valid remains — same contract as
 *  `sanitizeCustomRoles`/`sanitizeRoomDressing`. */
function sanitizeTouchedRoles(raw: unknown): PaletteKey[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const valid = new Set(DERIVABLE_PALETTE_KEYS);
  const out: PaletteKey[] = [];
  const seen = new Set<PaletteKey>();
  for (const entry of raw) {
    if (typeof entry !== 'string' || !valid.has(entry as PaletteKey) || seen.has(entry as PaletteKey)) continue;
    seen.add(entry as PaletteKey);
    out.push(entry as PaletteKey);
  }
  return out.length > 0 ? out : undefined;
}

/**
 * The couple's five "majors" — the reception palette — are the whole board's
 * source of truth: every other surface (attire cards, the 3D room, renders)
 * ultimately follows them or a role the couple set directly. This is the ONE
 * predicate for "have the majors been chosen by the couple" (ported from the
 * mood-board prototype's `majorsChosen`, 2026-09-03):
 *
 *   const majorsChosen = () => touchedRoles.has('reception') || majorsSetByTheme;
 *
 * The prototype tracked two separate ephemeral signals — a direct edit vs an
 * applied theme's fill — because it never persisted anything; the moment
 * EITHER happens, `role_palette.reception` stops being empty, and it's the
 * only thing that ever reaches the database. So in the real app the two
 * collapse into one durable check: reception has a color. Six separate
 * defects came from different parts of the prototype's board asking this
 * question a different way (`hasSavedPalette`-style "any key at all" checks,
 * `moodboard_theme_name` presence, `isSeeded` flags) and disagreeing with
 * each other. Every surface that needs to know "has the couple chosen their
 * theme colours" — the blank-start fork, the eventual Setnayan AI advisory
 * panel (MB4/MB5), the palette-style engine — MUST read THIS, not invent its
 * own signal.
 */
export function hasChosenMajors(palette: RolePalette): boolean {
  return (palette.reception ?? []).length > 0;
}

/**
 * Validate raw `custom_roles` input the same way fixed keys are validated —
 * drop invalid hexes, clamp colors to `MAX_CUSTOM_ROLE_COLORS`, clamp the
 * label length, re-slug the key from the (possibly re-typed) label so a
 * renamed role never carries a stale key, drop entries with no valid colors
 * or an empty label, de-dupe by key (first occurrence wins), and clamp the
 * whole array to `MAX_CUSTOM_ROLES`. Returns undefined when nothing survives
 * so callers can omit the field entirely, matching `sanitizeRoomDressing`.
 */
function sanitizeCustomRoles(raw: unknown): CustomPaletteRole[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: CustomPaletteRole[] = [];
  for (const entry of raw) {
    if (out.length >= MAX_CUSTOM_ROLES) break;
    if (typeof entry !== 'object' || entry === null) continue;
    const e = entry as Record<string, unknown>;
    const rawLabel = typeof e.label === 'string' ? e.label.trim() : '';
    if (!rawLabel) continue;
    const label = rawLabel.slice(0, MAX_CUSTOM_ROLE_LABEL_LENGTH);
    const colorsIn = Array.isArray(e.colors) ? e.colors : [];
    const colors = colorsIn
      .filter((c): c is string => typeof c === 'string' && HEX_RE.test(c))
      .map((c) => c.toUpperCase())
      .slice(0, MAX_CUSTOM_ROLE_COLORS);
    if (colors.length === 0) continue;
    // Re-derive the key from the label rather than trusting a stale/forged
    // one, so a renamed role re-saves idempotently instead of accumulating
    // duplicates under its old slug.
    let key = slugifyCustomRoleKey(label);
    if (seen.has(key)) {
      // Rare: two custom roles slug to the same key (e.g. "Ring Bearer's Dog"
      // vs "ring bearer dog"). Suffix rather than silently drop the second.
      let n = 2;
      while (seen.has(`${key}-${n}`)) n += 1;
      key = `${key}-${n}`;
    }
    seen.add(key);
    out.push({ key, label, colors });
  }
  return out.length > 0 ? out : undefined;
}

/** Validate a raw room-dressing object → keep only the #RRGGBB fields. Returns
 *  undefined when nothing valid remains (so callers can omit the key). */
function sanitizeRoomDressing(raw: unknown): RoomDressing | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const src = raw as Record<string, unknown>;
  const out: RoomDressing = {};
  for (const field of ROOM_DRESSING_FIELDS) {
    const v = src[field];
    if (typeof v === 'string' && HEX_RE.test(v)) out[field] = v.toUpperCase();
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function getPrimaryColor(
  palette: RolePalette,
  key: PaletteKey | RoleGroup | 'guest',
): string | undefined {
  // 'other_roles' is the fallback bucket from role-groups.ts (no palette).
  // 'couple' is the role group bride + groom belong to, but the palette splits
  // attire colors into separate `bride` and `groom` keys, so there's no
  // aggregate "couple" primary to surface here.
  // 'honoree' — the non-wedding celebrant (added 2026-09-20) — is out for the
  // same reason as 'couple', and deliberately has no palette key of its own:
  // a palette key is a group who DRESS alike, and the celebrant is one person
  // whose colour the couple picks directly. See the Exclude<> at PaletteKey.
  if (key === 'other_roles' || key === 'couple' || key === 'honoree')
    return undefined;
  // A debut's court and the godparents have no palette of their own (see PaletteKey).
  if (key === 'debut_roses' || key === 'debut_candles' || key === 'debut_treasures' || key === 'debut_escorts' || key === 'godparents') return undefined;
  // The guest-list role chip passes the ROLE GROUP; `vip_family` is the group
  // name for the parents/immediate-family cluster whose palette key was renamed
  // to `parents_immediate_family` in taxonomy v2 — normalize so the chip colors.
  const pk: PaletteKey = key === 'vip_family' ? 'parents_immediate_family' : key;
  const arr = palette[pk];
  return arr && arr.length > 0 ? arr[0] : undefined;
}

export const DEFAULT_PALETTE_SUGGESTIONS: Record<PaletteKey, string[]> = {
  ceremony: ['#FAF7F2', '#824A2A'],
  // Five, one per named slot — `addColor` in palette-editor.tsx picks
  // `suggestions[arr.length % suggestions.length]`, so a three-entry list
  // handed the couple a REPEAT of the Dominant color the moment they added a
  // fourth. Slots 4-5 are the terracotta family's own neutral pair (warm
  // cream, deep espresso), matching what completeReceptionFive derives.
  reception: ['#C97B4B', '#824A2A', '#D08654', '#F5EDE4', '#2B1D14'],
  bride: ['#FAF7F2'],
  groom: ['#1A1A1A'],
  // Wedding-party fallback + its four split sub-keys share the terracotta trio so
  // an unfilled specific key visually degrades to the same family as the fallback.
  wedding_party: ['#C97B4B', '#824A2A', '#D08654'],
  maid_of_honor: ['#C97B4B'],
  best_man: ['#824A2A'],
  bridesmaids: ['#C97B4B', '#824A2A', '#D08654'],
  groomsmen: ['#C97B4B', '#824A2A', '#D08654'],
  // Parents & immediate family — deep rose pairs with the rose-200 sidebar chip
  // tint locked in role-groups.ts (formerly vip_family).
  parents_immediate_family: ['#BE185D'],
  // Nikah principals — emerald, matching the muslim_principals chip tint.
  muslim_principals: ['#059669'],
  principal_sponsors: ['#7C3AED'],
  secondary_sponsors: ['#D97706'],
  bearers_flower_girl: ['#059669'],
  officiants: ['#0284C7'],
  guest: ['#FAF7F2', '#1A1A1A', '#C97B4B'],
};

// ── Role → palette-key resolver (taxonomy v2) ───────────────────────────────

/**
 * The palette key that colors a guest's 3D attire. Wedding-party roles map to
 * their SPECIFIC split key (MoH covers maid + matron); parents/immediate-family
 * roles collapse to `parents_immediate_family`; Nikah roles to `muslim_principals`.
 * Generic (non-wedding) roles + plain guests map to `guest`. Pure + total.
 */
export function paletteKeyForRole(role: GuestRole): PaletteKey {
  switch (role) {
    case 'bride':
      return 'bride';
    case 'groom':
      return 'groom';
    case 'maid_of_honor':
    case 'matron_of_honor':
    // 🤵‍♂️ Owner 2026-10-19: maid, matron OR man of honor — one honour attendant
    // on the bride's side, one colour slot (as best man / best woman share one).
    case 'man_of_honor':
      return 'maid_of_honor';
    case 'best_man':
    // ⚖ Owner 2026-09-30: best man OR best woman — one honour attendant on the
    // groom's side, one colour slot. Same family as the maid/matron pair above.
    case 'best_woman':
      return 'best_man';
    case 'bridesmaid':
      return 'bridesmaids';
    case 'groomsman':
      return 'groomsmen';
    case 'bride_parents':
    case 'groom_parents':
    case 'bride_grandparents':
    case 'groom_grandparents':
    case 'bride_immediate_family':
    case 'groom_immediate_family':
      return 'parents_immediate_family';
    case 'wali':
    case 'witness':
    case 'imam':
    case 'wakil':
      return 'muslim_principals';
    case 'principal_sponsor':
    case 'principal_sponsor_ninong':
    case 'principal_sponsor_ninang':
      return 'principal_sponsors';
    case 'candle_sponsor':
    case 'veil_sponsor':
    case 'cord_sponsor':
    case 'coin_sponsor':
      return 'secondary_sponsors';
    case 'ring_bearer':
    case 'bible_bearer':
    case 'coin_bearer':
    case 'flower_girl':
      return 'bearers_flower_girl';
    case 'officiant':
    case 'reader_lector':
    case 'soloist_musician':
      return 'officiants';
    // Plain + generic (host/vip/family/helper) roles share the guest palette.
    default:
      return 'guest';
  }
}

/** The specific split keys whose 3D attire falls back to the shared
 *  `wedding_party` palette when unset (taxonomy v2 resolution chain). */
const WEDDING_PARTY_FINE_KEYS: ReadonlySet<PaletteKey> = new Set<PaletteKey>([
  'maid_of_honor',
  'best_man',
  'bridesmaids',
  'groomsmen',
]);

/** True when a palette key is one of the four wedding-party split sub-keys. */
export function isWeddingPartyFineKey(key: PaletteKey): boolean {
  return WEDDING_PARTY_FINE_KEYS.has(key);
}

/** The bride/groom SIDE attire color for a guest — the 3rd link of the attire
 *  chain. 'both'-side guests prefer the bride color, then groom. */
export function sideAttireColor(
  palette: RolePalette,
  side: 'bride' | 'groom' | 'both',
): string | null {
  if (side === 'groom') return palette.groom?.[0] ?? null;
  if (side === 'bride') return palette.bride?.[0] ?? null;
  return palette.bride?.[0] ?? palette.groom?.[0] ?? null;
}

/**
 * The 3D attire motif color for a guest, per the owner-locked STRICT chain
 * (taxonomy v2): specific role palette key → `wedding_party` → bride/groom SIDE
 * color → kit default. Returns `null` for the terminal "kit default" so the
 * figure kit applies its own neutral cloth (#FFFFFF mannequin base) — the same
 * null-means-default contract `attireColor`/`FigureSpec.outfitColor` already use.
 *
 * BACKWARD COMPAT: a couple who set ONLY `wedding_party` (no specific key) gets
 * the wedding_party color for every entourage member — identical to what the old
 * gown bucket produced (`wedding_party ?? bride`).
 */
export function resolveAttirePaletteColor(
  role: GuestRole,
  palette: RolePalette,
  sideColor: string | null,
): string | null {
  // 🔑 THE FIRST OF THE LIST BELOW, NEVER A SECOND WALK OF THE CHAIN. The 3D
  // room dresses a figure in one colour and the Event Hub's dress-code scene
  // shows a role every colour it holds; both must stop at the SAME link, so
  // the chain is written once, in `resolveAttirePaletteColors`.
  return resolveAttirePaletteColors(role, palette, sideColor)[0] ?? null;
}

/**
 * EVERY colour a role wears, by the same STRICT chain as
 * `resolveAttirePaletteColor` (specific key → `wedding_party` → side colour →
 * kit default): the WHOLE list of the first link that holds any colour.
 *
 * Owner, 2026-09-28, on the Event Hub's Dress code scene: *"if there is an
 * account specified to this, show their palette only."* Their palette is all
 * of it — the scene used to show a role holding three colours only the first.
 *
 * `[]` is the kit default (the single resolver's `null`). A non-array value is
 * read as empty, never indexed: stored JSON is data, not a promise about shape.
 */
export function resolveAttirePaletteColors(
  role: GuestRole,
  palette: RolePalette,
  sideColor: string | null,
): string[] {
  const list = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string' && c.length > 0) : [];
  // 0. 🎂 the celebrant wears the event's MAIN colours by default (owner 2026-11-05, DECISION_LOG "…CELEBRANT DRESS
  //    CODES…" (K)) — they have no palette key of their own (`getPrimaryColor`), so without this they read the guests'.
  if (role === 'celebrant') {
    const main = list(palette.reception);
    if (main.length > 0) return main;
  }
  // 1. specific role palette key
  const specific = list(palette[paletteKeyForRole(role)]);
  if (specific.length > 0) return specific;
  // 2. shared wedding_party fallback
  const party = list(palette.wedding_party);
  if (party.length > 0) return party;
  // 3. bride/groom side color
  if (sideColor) return [sideColor];
  // 4. kit default (empty → the kit's own neutral cloth)
  return [];
}

// ── Room-dressing resolver (taxonomy v2) ────────────────────────────────────

const ROOM_DRESSING_FIELDS = [
  'linens',
  'chairs',
  'florals',
  'lighting_warmth',
  'stage',
  'ceiling',
  'walls',
  'tunnel',
  'ribbons_candles',
  'bridal_bouquet',
  'entourage_bouquets',
  'flower_accents',
  'cake',
] as const satisfies readonly (keyof RoomDressing)[];

// Warm-neutral defaults, matching `resolvePalette([])` in seating-3d.ts so a
// room with no reception palette AND no override renders byte-identically to the
// pre-taxonomy scene.
const ROOM_DRESSING_DEFAULTS: Required<RoomDressing> = {
  linens: '#F3EFE9',
  chairs: '#E7E1D8',
  florals: '#C89B6C',
  lighting_warmth: '#FBE9D8',
  /* The parts that follow a main colour (2026-10-19): each falls back to the default of the surface it is drawn
     nearest to, so a board with fewer than five colours still dresses every part. */
  stage: '#C89B6C',
  ceiling: '#C89B6C',
  walls: '#F3EFE9',
  tunnel: '#F3EFE9',
  ribbons_candles: '#E7E1D8',
  bridal_bouquet: '#C89B6C',
  entourage_bouquets: '#F3EFE9',
  flower_accents: '#E7E1D8',
  cake: '#F7F2EA',
};

/**
 * Resolve every room-dressing surface color. Each field is the couple's explicit
 * override if set, else DERIVED from the reception palette (Dominant/Supporting/
 * Accent), else a warm-neutral default. Defaults mirror the pre-taxonomy 3D scene
 * mapping (linen = Supporting, lighting = Dominant) so overriding nothing keeps
 * the room look unchanged. Pure.
 */
export function resolveRoomDressing(palette: RolePalette): Required<RoomDressing> {
  const r = (palette.reception ?? []).filter((h) => HEX_RE.test(h));
  const o = palette.room_dressing ?? {};
  return {
    // Supporting (r[1]) = the tablecloth — matches the pre-taxonomy `table` slot.
    linens: o.linens ?? r[1] ?? ROOM_DRESSING_DEFAULTS.linens,
    // Accent (r[2]) for chairs.
    chairs: o.chairs ?? r[2] ?? ROOM_DRESSING_DEFAULTS.chairs,
    // Dominant (r[0]) for the floral statement.
    florals: o.florals ?? r[0] ?? ROOM_DRESSING_DEFAULTS.florals,
    // Dominant (r[0]) = the warm ambient wash — matches the pre-taxonomy
    // `ambient` slot (NOT Accent2, so 4-color receptions keep today's ambient).
    lighting_warmth: o.lighting_warmth ?? r[0] ?? ROOM_DRESSING_DEFAULTS.lighting_warmth,
    /* 🎨 The parts that follow a main colour until set (2026-10-19) — the SAME main colour each says it follows on the
       Palette (`ROOM_LANE_PARTS` / `FLORIST_LANE_PARTS` / `CAKE_LANE_PARTS` in colour-access.ts — held equal by
       `every-palette-part-can-be-set.test.ts`): Dominant r[0] · Supporting r[1] · Neutral r[3] · Accent 2 r[4]. */
    stage: o.stage ?? r[0] ?? ROOM_DRESSING_DEFAULTS.stage,
    ceiling: o.ceiling ?? r[0] ?? ROOM_DRESSING_DEFAULTS.ceiling,
    walls: o.walls ?? r[3] ?? ROOM_DRESSING_DEFAULTS.walls,
    tunnel: o.tunnel ?? r[1] ?? ROOM_DRESSING_DEFAULTS.tunnel,
    ribbons_candles: o.ribbons_candles ?? r[4] ?? ROOM_DRESSING_DEFAULTS.ribbons_candles,
    bridal_bouquet: o.bridal_bouquet ?? r[0] ?? ROOM_DRESSING_DEFAULTS.bridal_bouquet,
    entourage_bouquets: o.entourage_bouquets ?? r[1] ?? ROOM_DRESSING_DEFAULTS.entourage_bouquets,
    flower_accents: o.flower_accents ?? r[4] ?? ROOM_DRESSING_DEFAULTS.flower_accents,
    cake: o.cake ?? r[3] ?? ROOM_DRESSING_DEFAULTS.cake,
  };
}
