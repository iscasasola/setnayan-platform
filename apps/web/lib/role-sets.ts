/**
 * role-sets.ts — iteration 0053 Phase 2 (the per-event-type ROLE SET).
 *
 * A RoleSet bundles everything that varies by event type about guest roles:
 * which roles a picker offers, which a guest may self-claim, which are
 * at-most-one-per-event, and how roles map to the four seating tiers (+ labels).
 * Surfaces resolve it from the Event-Type Profile: resolveRoleSet(profile.roleSetKey).
 *
 * WHY A CODE CONSTANT (not a DB table): guest_role is a closed Postgres ENUM
 * mirrored by the GuestRole union, which already forces compile-time
 * exhaustiveness via Record<GuestRole, …> in lib/guests.ts + lib/role-groups.ts.
 * A DB row would discard that type guard and re-introduce the drift Phase 0's
 * fallbacks were built to avoid. seating.test.ts also pins the wedding tier
 * sets/labels — a code constant keeps that regression gate meaningful. This
 * mirrors how the profile's roleSetKey/templatePackKey/… resolve to code packs.
 *
 * OWNERSHIP NOTE: this module is the single source of the wedding seating-tier
 * data (tier sets + labels). lib/seating.ts imports WEDDING_ROLE_SET from here
 * and re-exports ROLE_TIER_LABELS for back-compat — so there is exactly one set
 * of literals and no copy-paste drift. The import is one-directional
 * (seating → role-sets → guests); role-sets imports ONLY the GuestRole type.
 */
import type { GuestRole } from './guests';

export type RoleSet = {
  key: string;
  /** Roles the add/edit-guest picker offers, in display order. */
  offeredRoles: GuestRole[];
  /** Narrower subset a guest may self-claim when joining via link. */
  selfClaimableRoles: GuestRole[];
  /** At-most-one-per-event roles (DB partial-unique-index-backed). */
  singletonRoles: GuestRole[];
  /** Seating auto-fill rings. Typed as string-sets because the seating
   *  classifiers accept role: string (a free DB value). */
  tier1Roles: ReadonlySet<string>;
  tier2Roles: ReadonlySet<string>;
  /** Roles that map to tier 3 WITHOUT relying on group_category==='family'.
   *  Wedding's is EMPTY (its tier 3 is purely group-category-based), which keeps
   *  the wedding tier mapping byte-identical. */
  tier3Roles: ReadonlySet<string>;
  /** The four seating-tier labels (the priority picker / P-chip). */
  tierLabels: Record<1 | 2 | 3 | 4, string>;
  /** The principal(s) excluded from the auto-seat pool (e.g. the couple). */
  coupleRoles: ReadonlySet<string>;
};

// --- Wedding ---------------------------------------------------------------
// The literal values below are the canonical wedding role data. They reproduce
// EXACTLY the pre-0053 hard-coded constants: ROLE_OPTIONS (the 24-value picker),
// SELECTABLE_ROLES (the 18-value self-claim subset), SINGLETON_GUEST_ROLES, and
// lib/seating.ts's TIER1_ROLES / TIER2_ROLES / ROLE_TIER_LABELS. seating.test.ts
// is the regression gate proving the tier mapping is unchanged.

const WEDDING_OFFERED: GuestRole[] = [
  'guest',
  'bride',
  'groom',
  'bride_parents',
  'groom_parents',
  'bride_grandparents',
  'groom_grandparents',
  'bride_immediate_family',
  'groom_immediate_family',
  'maid_of_honor',
  'matron_of_honor',
  'man_of_honor',
  'best_man',
  'best_woman',
  'bridesmaid',
  // 🔒 RETIRED 2026-09-15 — the plain `principal_sponsor` IS NOT OFFERED.
  // Owner: "we can now successfully remove the Principal Sponsor role since we
  // already alloted the Ninong and Ninang to each Principal Sponsor. This will
  // be the same rule across all other weddings." A principal sponsor is always
  // one or the other, so an unspecified third option only ever produced a row
  // somebody had to come back and fix.
  //
  // ⚠ IT IS REMOVED FROM WHAT WE OFFER, NOT FROM WHAT WE UNDERSTAND. Postgres
  // has no `ALTER TYPE … DROP VALUE`, so the enum value outlives this list, and
  // `tier1Roles` below (plus role-groups.ts's mapping and order) still names it
  // deliberately — a row that predates the ruling must keep grouping, sorting
  // and SEATING correctly. Dropping it from those too would turn an old row
  // into the "invalid role" error the owner already hit once.
  'groomsman',
  'principal_sponsor_ninong',
  'principal_sponsor_ninang',
  'candle_sponsor',
  'veil_sponsor',
  'cord_sponsor',
  'coin_sponsor',
  'ring_bearer',
  'bible_bearer',
  'coin_bearer',
  'flower_girl',
  'officiant',
  'reader_lector',
  'soloist_musician',
];

// Self-claim excludes the couple (bride/groom) + the 4 VIP-family roles.
// The retired `principal_sponsor` is absent here for the same reason it is
// absent above: a guest claiming their own seat must say which half they are.
const WEDDING_SELF_CLAIMABLE: GuestRole[] = [
  'guest',
  'maid_of_honor',
  'matron_of_honor',
  'man_of_honor',
  'best_man',
  'best_woman',
  'bridesmaid',
  'groomsman',
  'principal_sponsor_ninong',
  'principal_sponsor_ninang',
  'candle_sponsor',
  'veil_sponsor',
  'cord_sponsor',
  'coin_sponsor',
  'ring_bearer',
  'bible_bearer',
  'coin_bearer',
  'flower_girl',
  'officiant',
  'reader_lector',
  'soloist_musician',
];

export const WEDDING_ROLE_SET: RoleSet = {
  key: 'wedding',
  offeredRoles: WEDDING_OFFERED,
  selfClaimableRoles: WEDDING_SELF_CLAIMABLE,
  singletonRoles: ['bride', 'groom'],
  tier1Roles: new Set<string>([
    // ⚠ KEEP — retired from the pickers above, but a row that still holds it
    // must still seat as tier 1. This is the "understand it" half of the
    // ruling; deleting this line would silently demote an old sponsor.
    'principal_sponsor',
    'principal_sponsor_ninong',
    'principal_sponsor_ninang',
    'officiant',
    'reader_lector',
    'soloist_musician',
    'bride_parents',
    'groom_parents',
    'bride_grandparents',
    'groom_grandparents',
    'bride_immediate_family',
    'groom_immediate_family',
  ]),
  tier2Roles: new Set<string>([
    'maid_of_honor',
    'matron_of_honor',
    'man_of_honor',
    'best_man',
    'best_woman',
    'bridesmaid',
    'groomsman',
    'candle_sponsor',
    'veil_sponsor',
    'cord_sponsor',
    'coin_sponsor',
    'ring_bearer',
    'bible_bearer',
    'coin_bearer',
    'flower_girl',
  ]),
  tier3Roles: new Set<string>(), // empty → wedding tier 3 stays group_category-based
  tierLabels: {
    1: 'Family & principal sponsors',
    2: 'Entourage',
    3: 'Extended family',
    4: 'Friends & others',
  },
  coupleRoles: new Set<string>(['bride', 'groom']),
};

// --- Muslim wedding --------------------------------------------------------
// A wedding whose ceremony_type is 'muslim' (or a mixed ceremony with a muslim
// leg). Same event_type ('wedding') as a Catholic wedding, but the Nikah's cast
// differs: it drops the Catholic-specific roles (ninong/ninang principal +
// candle/veil/cord/coin sponsors, bible/coin bearers, the lector, the generic
// officiant) and adds the Nikah principals — wali (the bride's guardian), the
// witnesses, the imam/qadi, and the optional wakil (groom's proxy). The Filipino
// entourage (maid/matron of honor, best man, bridesmaids, groomsmen, ring bearer,
// flower girl, musicians) is kept — Muslim weddings have one too.
//
// This is routed by ceremony, NOT event_type: resolveRoleSetForEvent reads
// events.ceremony_type and returns this set instead of WEDDING_ROLE_SET. So
// WEDDING_ROLE_SET stays byte-identical (role-sets.test.ts pins it).

const MUSLIM_OFFERED: GuestRole[] = [
  'guest',
  'bride',
  'groom',
  'wali',
  'witness',
  'imam',
  'wakil',
  'bride_parents',
  'groom_parents',
  'bride_grandparents',
  'groom_grandparents',
  'bride_immediate_family',
  'groom_immediate_family',
  'maid_of_honor',
  'matron_of_honor',
  'man_of_honor',
  'best_man',
  'best_woman',
  'bridesmaid',
  'groomsman',
  'ring_bearer',
  'flower_girl',
  'soloist_musician',
];

// Self-claim excludes the couple AND the Nikah officials (wali/imam/wakil/witness
// are appointed by the host/families, not self-claimed) AND the VIP-family roles,
// mirroring how the wedding set excludes the couple + VIP family from self-claim.
const MUSLIM_SELF_CLAIMABLE: GuestRole[] = [
  'guest',
  'maid_of_honor',
  'matron_of_honor',
  'man_of_honor',
  'best_man',
  'best_woman',
  'bridesmaid',
  'groomsman',
  'ring_bearer',
  'flower_girl',
  'soloist_musician',
];

export const MUSLIM_ROLE_SET: RoleSet = {
  key: 'wedding_muslim',
  offeredRoles: MUSLIM_OFFERED,
  selfClaimableRoles: MUSLIM_SELF_CLAIMABLE,
  // wali/imam/wakil are one-per-event (partial unique indexes, migration
  // 20270308998862). witness is NOT singleton — a nikah needs at least two.
  singletonRoles: ['bride', 'groom', 'wali', 'imam', 'wakil'],
  tier1Roles: new Set<string>([
    'wali',
    'imam',
    'witness',
    'wakil',
    'soloist_musician',
    'bride_parents',
    'groom_parents',
    'bride_grandparents',
    'groom_grandparents',
    'bride_immediate_family',
    'groom_immediate_family',
  ]),
  tier2Roles: new Set<string>([
    'maid_of_honor',
    'matron_of_honor',
    'man_of_honor',
    'best_man',
    'best_woman',
    'bridesmaid',
    'groomsman',
    'ring_bearer',
    'flower_girl',
  ]),
  tier3Roles: new Set<string>(), // empty → tier 3 stays group_category-based
  tierLabels: {
    1: 'Family & Nikah principals',
    2: 'Entourage',
    3: 'Extended family',
    4: 'Friends & others',
  },
  coupleRoles: new Set<string>(['bride', 'groom']),
};

// --- Generic ---------------------------------------------------------------
// The neutral default for any non-wedding event type. Uses the additive enum
// values (migration 20270220984328): host/vip/family/helper + the universal
// 'guest'. NOT consumed until a surface threads a generic event's role set
// (Phase 2 PR-2) AND a generic profile row exists; ships inert.

export const GENERIC_ROLE_SET: RoleSet = {
  key: 'generic',
  // 'celebrant' leads the picker because it leads the list (owner 2026-09-20).
  offeredRoles: ['celebrant', 'guest', 'host', 'vip', 'family', 'helper'],
  // Self-claim excludes 'host' (the organizer) and now 'celebrant' too,
  // mirroring how wedding excludes the couple from self-claim: a guest
  // arriving through a share link must not be able to declare themselves the
  // person the celebration is for.
  selfClaimableRoles: ['guest', 'family', 'vip', 'helper'],
  // Still empty, deliberately: a celebrant is NOT one-per-event. Owner
  // 2026-08-27 — "single, couple, or multiple people" — twins share a
  // birthday and a golden anniversary honours two.
  singletonRoles: [],
  tier1Roles: new Set<string>(['celebrant', 'host', 'vip']),
  tier2Roles: new Set<string>(), // generic has no "entourage" ring
  tier3Roles: new Set<string>(['family']),
  tierLabels: {
    1: 'Guests of honor',
    2: 'Honored guests',
    3: 'Family',
    4: 'Other guests',
  },
  coupleRoles: new Set<string>(), // no couple → no sweetheart exclusion
};

// --- Simple ----------------------------------------------------------------
// The role set for the "Simple Event" type (owner 2026-06-27): a stripped-down
// event whose only guest concept is a flat 'guest'. No host/vip/family tiers, no
// bride/groom — every attendee is just a guest. So the add-guest picker offers a
// single role, nothing is self-claim-restricted or singleton, and every guest
// lands in the one "Other guests" seating ring (tier 4). This makes a Simple
// Event's guest list as generic as possible — the leanest of the three sets.

export const SIMPLE_ROLE_SET: RoleSet = {
  key: 'simple',
  offeredRoles: ['guest'],
  selfClaimableRoles: ['guest'],
  singletonRoles: [],
  tier1Roles: new Set<string>(),
  tier2Roles: new Set<string>(),
  tier3Roles: new Set<string>(),
  tierLabels: {
    1: 'Guests of honor',
    2: 'Honored guests',
    3: 'Family',
    4: 'Guests',
  },
  coupleRoles: new Set<string>(), // no couple → no sweetheart exclusion
};

// --- Birthday · Hangout (G1, owner 2026-09-30) -------------------------------
// DECISION_LOG "GUEST-LIST ROLES AND GROUPS FOLLOW THE EVENT TYPE": a birthday
// is celebrant · host · family · guest; a hangout and a date are host · guest.
// Seeded onto the profiles by migration 20271258536791 (role_set_key), which
// measured ZERO guests on any birthday, hangout or date event first — no stored
// role is stranded by the narrower pickers. Tiers reuse the generic rings.

export const BIRTHDAY_ROLE_SET: RoleSet = {
  ...GENERIC_ROLE_SET,
  key: 'birthday',
  offeredRoles: ['celebrant', 'guest', 'host', 'family'],
  selfClaimableRoles: ['guest', 'family'],
  tier1Roles: new Set<string>(['celebrant', 'host']),
};

// --- Debut (owner 1 Oct 2026, answer 7) --------------------------------------
// Everything a debut offered before, plus its court. A guest who joins by the link never picks a court role: the hosts
// give them. Keyed onto the profile by migration 20271417500494.
export const DEBUT_ROLE_SET: RoleSet = {
  ...GENERIC_ROLE_SET,
  key: 'debut',
  offeredRoles: ['celebrant', 'debut_escort', 'debut_rose', 'debut_candle', 'debut_treasure', 'guest', 'host', 'vip', 'family', 'helper'],
  tier2Roles: new Set<string>(['debut_escort', 'debut_rose', 'debut_candle', 'debut_treasure']),
  tierLabels: { ...GENERIC_ROLE_SET.tierLabels, 2: 'The court' },
};

// --- Christening (same answer 7) ---------------------------------------------
// Its godparents, Ninong and Ninang — never a wedding's principal sponsors. Given by the hosts, never picked at the link.
export const CHRISTENING_ROLE_SET: RoleSet = {
  ...GENERIC_ROLE_SET,
  key: 'christening',
  offeredRoles: ['celebrant', 'ninong', 'ninang', 'guest', 'host', 'vip', 'family', 'helper'],
  tier1Roles: new Set<string>(['celebrant', 'host', 'vip', 'ninong', 'ninang']),
};

export const HANGOUT_ROLE_SET: RoleSet = {
  ...GENERIC_ROLE_SET,
  key: 'hangout',
  offeredRoles: ['guest', 'host'],
  selfClaimableRoles: ['guest'],
  tier1Roles: new Set<string>(['host']),
  tier3Roles: new Set<string>(),
};

export const ROLE_SETS: Record<string, RoleSet> = {
  wedding: WEDDING_ROLE_SET,
  wedding_muslim: MUSLIM_ROLE_SET,
  generic: GENERIC_ROLE_SET,
  simple: SIMPLE_ROLE_SET,
  birthday: BIRTHDAY_ROLE_SET,
  hangout: HANGOUT_ROLE_SET,
  debut: DEBUT_ROLE_SET,
  christening: CHRISTENING_ROLE_SET,
};

/**
 * 🏷 THE DEFAULT GUEST GROUPS FOLLOW THE EVENT TYPE (owner 2026-09-30,
 * DECISION_LOG "GUEST-LIST ROLES AND GROUPS FOLLOW THE EVENT TYPE"). The one
 * fixed list used to offer "Officiant" on every type; it is a wedding group.
 * Every other type gets the same list without it. Keyed by the profile's role
 * set — the one key every guest picker already resolves through — so it lives
 * here, client-safe, beside the roles it travels with.
 */
export const ALL_GUEST_GROUPS = ['family', 'friends', 'work', 'school', 'officiant', 'other'] as const;

export function guestGroupsFor(roleSetKey: string | null | undefined): (typeof ALL_GUEST_GROUPS)[number][] {
  const wedding = roleSetKey === 'wedding' || roleSetKey === 'wedding_muslim';
  return ALL_GUEST_GROUPS.filter((g) => wedding || g !== 'officiant');
}

/**
 * Resolve the RoleSet for a profile's roleSetKey. 'wedding' → WEDDING_ROLE_SET;
 * null / 'generic' / unknown → GENERIC_ROLE_SET (the degrade-to-generic default,
 * same spirit as resolveProfile's fallback).
 */
export function resolveRoleSet(roleSetKey: string | null | undefined): RoleSet {
  return (roleSetKey && ROLE_SETS[roleSetKey]) || GENERIC_ROLE_SET;
}
