import { cache } from 'react';
import { readWhole } from '@/lib/read-whole';
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import {
  isMissingRelationError,
  logQueryError,
} from '@/lib/supabase/error-detect';
import { readAllPages } from '@/lib/read-all-pages';
import { roleNameOne, type RoleNames } from '@/lib/role-names';
import { styledName, type NameStyle } from '@/lib/name-style';
import { isPlaceholderNameWord, realNameParts } from '@/lib/seat-placeholder-words';

export type GuestRole =
  | 'guest'
  | 'bride'
  | 'groom'
  // VIP family — owner directive 2026-05-23 PM. The four new immediate-
  // family roles drive iteration 0008 seating-chart auto-fill (Tier 1 =
  // closest to stage). Not single-instance — a wedding has multiple
  // parents (mother/father, step-parents) and any number of immediate
  // family (siblings/grandparents) per side. Enum values added via
  // migration 20260607040000_guest_role_add_vip_family.sql.
  | 'bride_parents'
  | 'groom_parents'
  // 👵 GRANDPARENTS — owner 2026-10-17: *"the 2 grandparents should not be named
  // immediate family on the wedding march list."* Their own roles, standing
  // beside the parents in every tier (VIP family, seating tier 1, inner-circle
  // invite blocks, published entourage). Enum values added via migration
  // 20271271089555 (guest_role_add_grandparents). Not single-instance.
  | 'bride_grandparents'
  | 'groom_grandparents'
  | 'bride_immediate_family'
  | 'groom_immediate_family'
  | 'maid_of_honor'
  | 'matron_of_honor'
  // 🤵‍♂️ OWNER 2026-10-19: *"we give them a choice maid/matron/man of honor. so
  // they can have male/female version like bestman and best woman"*. The bride's
  // honour attendant may be a man — the mirror of `best_woman`. Same place in
  // the march (the bride's column), same group (Bridesmaids / the couple's
  // crew), same colour slot (`maid_of_honor`); dressed by the honour row's FOR
  // MEN column (the best man's list). Enum value added via migration
  // 20271277879483 (guest_role_add_man_of_honor). NOT exclusive with the maid
  // or the matron.
  | 'man_of_honor'
  | 'best_man'
  // ⚖ OWNER 2026-09-30: *"We can pick either best man or best woman and maid or
  // matron of honor."* The groom's honour attendant may be a woman. Same place
  // in the march, same (groom's) side, same colour family as `best_man` — only
  // the word changes. Enum value added via migration 20271253806528
  // (guest_role_add_best_woman). NOT exclusive with best_man: nothing forbids
  // both, exactly as a maid AND a matron of honour may both stand.
  | 'best_woman'
  | 'bridesmaid'
  | 'groomsman'
  | 'principal_sponsor'
  // Split 2026-09-14 (owner): Filipino principal sponsors stand in PAIRS, and
  // one role could not say which half of a pair a sponsor was. `principal_sponsor`
  // is KEPT — 47 live rows hold it and gender is not stored, so there is no
  // honest rule to migrate them; it now reads as "not yet specified".
  | 'principal_sponsor_ninong'
  | 'principal_sponsor_ninang'
  | 'candle_sponsor'
  | 'veil_sponsor'
  | 'cord_sponsor'
  | 'coin_sponsor'
  | 'ring_bearer'
  | 'bible_bearer'
  | 'coin_bearer'
  | 'flower_girl'
  | 'officiant'
  | 'reader_lector'
  | 'soloist_musician'
  // ⚖ THE PERSON THE CELEBRATION IS FOR — owner 2026-09-20: *"on list, the
  // first one will always be the celebrant. for wedding that is the bride and
  // groom."* A wedding says that with 'bride' and 'groom'; every other event
  // type had no word for it, so a birthday's list opened on whoever sorted
  // first. Enum value added via migration 20271237116021.
  //
  // ⛔ NOT THE HOST, and the difference is the reason this exists. Owner
  // 2026-08-27: *"there can be multiple hosts for every event, but the one
  // celebratiing is the celebrant."* At Lola's 80th the host is her daughter.
  // NOT a singleton either — twins share a birthday (same ruling: "single,
  // couple, or multiple people").
  //
  // ⚠ `events.honoree_label` names the celebrant in PROSE and this names the
  // ROW; nothing reconciles them, so a couple can rename one and not the other.
  // That is tolerable because they are read in different places and neither
  // gates anything — but do not build a rule that assumes they agree.
  | 'celebrant'
  // Generic (non-wedding) roles — iteration 0053 Phase 2. Additive enum values
  // (migration 20270220984328) for the GENERIC profile's role set. All
  // multi-instance (no singleton index). Only surface for non-wedding events.
  | 'host'
  | 'vip'
  | 'family'
  | 'helper'
  // Muslim wedding Nikah roles — the structural participants of the Islamic
  // marriage contract. Enum values added via migration 20270308910536. These
  // surface ONLY for muslim weddings via the ceremony-aware MUSLIM_ROLE_SET
  // (lib/role-sets.ts). wali/imam/wakil are at-most-one-per-event (partial
  // unique indexes, migration 20270308998862); witness is multi-instance (a
  // nikah needs at least two).
  | 'wali'
  | 'witness'
  | 'imam'
  | 'wakil'
  // 🌹 A debut's court (owner 1 Oct 2026, answer 7: 18 Roses · 18 Candles · 18 Treasures · Escort). Enum values added via
  // migration 20271417500494; only a debut's role set offers them. 18 is the custom, never a limit.
  | 'debut_rose'
  | 'debut_candle'
  | 'debut_treasure'
  | 'debut_escort'
  // 🕯 A christening's godparents (same answer 7) — never a wedding's principal sponsors. Same migration.
  | 'ninong'
  | 'ninang';

/**
 * Roles that may exist at most once per event. Enforced at the DB layer
 * via partial unique indexes (migration 20260531010000); UI uses this
 * list to filter the role dropdown.
 *
 * ⚖ OWNER RULING 2026-09-14 — THE HONOUR ATTENDANTS ARE DELIBERATELY NOT HERE.
 * Asked whether `best_man` / `maid_of_honor` / `matron_of_honor` should become
 * one-per-event, the owner: *"no need to make them 1 each. they can do as much
 * as they want."* A couple may name as many as they like, and a live wedding
 * already does — Cale & Ice carries two Maids of Honour.
 *
 * 🔑 This is a DECISION, not an omission, and that distinction is the whole
 * reason the comment exists. The absence looks identical either way, and it
 * reads like an oversight to anyone who has just seen two Best Men on a page —
 * which is exactly what I proposed twice before asking. `role-sets.test.ts`
 * fails if any of the three is added.
 */
export const SINGLETON_GUEST_ROLES: ReadonlyArray<GuestRole> = [
  'bride',
  'groom',
  // Muslim Nikah singletons (migration 20270308998862). witness is NOT here — a
  // nikah needs at least two, which a one-per-event guard would forbid.
  'wali',
  'imam',
  'wakil',
];

// What a guest's 3D seat-plan avatar wears. 'neutral' is the stored default; the
// renderer treats it as "unset" and falls back to a role-implied guess (below).
export type GuestAttire = 'gown' | 'suit' | 'neutral';

// Role → attire for the gendered wedding-party roles, so the entourage dresses
// itself without the couple tagging every member. Everyone else (generic guests,
// ungendered sponsors/family) stays 'neutral' until the couple sets it. Kept
// deliberately conservative: only roles whose gender is unambiguous are mapped.
const ATTIRE_BY_ROLE: Partial<Record<GuestRole, GuestAttire>> = {
  bride: 'gown',
  maid_of_honor: 'gown',
  matron_of_honor: 'gown',
  // The bride's honour attendant who is a man (owner 2026-10-19) — the one role
  // whose attire is the reason it exists, as the best woman's is.
  man_of_honor: 'suit',
  bridesmaid: 'gown',
  flower_girl: 'gown',
  groom: 'suit',
  best_man: 'suit',
  // She stands where the best man stands and dresses as a woman does — the one
  // role whose attire is the reason it exists.
  best_woman: 'gown',
  groomsman: 'suit',
  ring_bearer: 'suit',
  bible_bearer: 'suit',
  coin_bearer: 'suit',
  // Muslim Nikah principals whose role is gendered male (the wali is the
  // bride's male guardian; the imam/qadi and the groom's wakil are male).
  // witness is left 'neutral' (a witness may be of any gender).
  wali: 'suit',
  imam: 'suit',
  wakil: 'suit',
};

/**
 * Resolve what a guest wears: an explicit couple-set value wins; otherwise a
 * gendered wedding-party role implies it; otherwise 'neutral'. Pure + shared so
 * the 3D lab and any future surface (print, day-of) dress guests identically.
 *
 * 👗 2026-10-20 (owner: "the attire depends on the dress code of their role"): the 3D seat plan no longer dresses from
 * here — it reads the role's dress code (`seatPlanOutfitOf(guestOutfitOf(…))`, lib/guest-outfit.ts), which calls this
 * with `'neutral'` only to ask what a GENDERED ROLE implies when the dress code cannot tell (a wali is a man).
 */
export function resolveGuestAttire(
  role: GuestRole,
  attire: GuestAttire,
  /**
   * 👗 Woman or man as picked WITH the title ("Atty. (Woman)", `guests.gender`, owner 2026-10-17) — after the
   * couple's own Wear pick, BEFORE the role: a man standing as a bridesmaid is dressed as a man.
   */
  gender?: 'woman' | 'man' | null,
): GuestAttire {
  if (attire !== 'neutral') return attire;
  if (gender === 'woman') return 'gown';
  if (gender === 'man') return 'suit';
  return ATTIRE_BY_ROLE[role] ?? 'neutral';
}

export type GuestSide = 'bride' | 'groom' | 'both';
export type GuestGroupCategory =
  | 'family'
  | 'friends'
  | 'work'
  | 'school'
  | 'officiant'
  | 'other';
export type MealPreference =
  | 'beef'
  | 'chicken'
  | 'fish'
  | 'vegetarian'
  | 'vegan'
  | 'kids'
  | 'no_preference';
export type RsvpStatus = 'pending' | 'attending' | 'declined' | 'maybe';

// Where a guest's display photo came from (iteration 0001 photo grid).
//   oauth_google — Gmail-login avatar; display-only, never face-rec grade.
//   selfie       — RSVP selfie; also the Papic face-recognition enrollment source.
//   couple_upload— the host set it manually on the guest detail page.
// Display priority (enforced in each writer's WHERE clause, not in SQL):
//   selfie > couple_upload > oauth_google > null (initials fallback).
export type GuestPhotoSource = 'oauth_google' | 'selfie' | 'couple_upload';

export type GuestRow = {
  guest_id: string;
  public_id: string;
  event_id: string;
  first_name: string;
  last_name: string;
  /**
   * The three OPTIONAL name parts (2026-09-14). `null` means the guest has
   * none — NOT an empty string, so "never had a title" and "title cleared"
   * are the same state and neither leaks a blank into a seating card.
   * Filled by `lib/person-name-parse.ts` on every write path.
   */
  name_prefix: string | null;
  middle_name: string | null;
  name_suffix: string | null;
  /**
   * The guest this one walks with — groomsman↔bridesmaid, ninong↔ninang.
   * MUTUAL: if A points at B, B points at A. Maintained only through the
   * `pair_guests` / `unpair_guest` SQL functions. NULL = unpaired.
   */
  pair_with_guest_id: string | null;
  display_name: string | null;
  side: GuestSide;
  group_category: GuestGroupCategory;
  role: GuestRole;
  extra_roles: GuestRole[];
  plus_one_allowed: boolean;
  /** Extra seats this guest may bring, 0–4 (owner 2026-09-21). `plus_one_allowed`
   *  is kept equal to `plus_one_count > 0` by a DB trigger — read this for seats. */
  plus_one_count: number;
  plus_one_name: string | null;
  plus_one_of_guest_id: string | null;
  /** A +1 seat's name was given (the reply, the card, their own door) — unset while it is a "TBA" placeholder
   *  (`plusOneHasNoName`, lib/extra-seats.ts). Optional: a read that did not select it reads as never stamped. */
  plus_one_name_confirmed_at?: string | null;
  /** 🖐 Who set the reply — 'host' (the card's Reply pick, Select → Set reply) or 'guest' (their own reply). NULL = not
   *  said: every row before 2026-10-21, never guessed. Optional: a read that did not select it says nothing. */
  rsvp_set_by?: 'guest' | 'host' | null;
  plus_one_mode: 'full' | 'limited' | null;
  email: string | null;
  mobile: string | null;
  meal_preference: MealPreference | null;
  dietary_restrictions: string | null;
  photo_consent: boolean;
  faceblock_enabled: boolean;
  face_recognition_excluded: boolean;
  photo_url: string | null;
  photo_source: GuestPhotoSource | null;
  photo_updated_at: string | null;
  invited_to_blocks: string[];
  rsvp_status: RsvpStatus;
  /** When the answer above was last STAMPED attending or declined — cleared to
   *  null whenever it moves back to pending or maybe, so null means "no answer
   *  on record", never "they have not replied".
   *  ⚠ Three of its four writers are host-side dashboard paths, so it records
   *  when SETNAYAN learned the answer, not when the guest gave it. */
  rsvp_responded_at: string | null;
  /**
   * When the couple recorded handing this guest their invitation.
   *
   * 🔑 THIS COLUMN HAD ZERO WRITERS UNTIL 2026-09-16 — the guest list's "N to
   * send" once counted it and could therefore never fall, and the count was
   * removed rather than faked. `markGuestInvitationSent` is the writer; the
   * count is honest again because there is finally something to count.
   */
  invitation_sent_at: string | null;
  /** How the row got on the list — `host_seeded` (the couple put them there,
   *  or kept them) or `self_added_unlisted` (a REQUEST: counts for nothing until
   *  Keep or Link — see `countsTowardEvent`). Optional so hand-built rows in
   *  tests and fixtures read as the couple's own. */
  entry_source?: string | null;
  /** 🕯 The couple marked this guest "Passed away" on the guest card: LISTED
   *  (the roster, the entourage, "the late …" on the prints) but never counted,
   *  seated or sent an invitation — see `countsTowardEvent`. Optional so
   *  hand-built rows in tests and fixtures read as living. */
  passed_away?: boolean | null;
  /** 🧍‍♀️➡️🧍 On a ROLE HOLDER: the guest who stands in for them (owner 2026-10-27, "A ROLE HOLDER CAN SEND A PROXY").
   *  The holder is LISTED (roster, entourage, prints "(represented by …)") but NOT COUNTED — the pair counts once, as the
   *  proxy (`countsTowardEvent`). Optional so hand-built rows read as not represented. `lib/guest-proxy.ts`. */
  represented_by_guest_id?: string | null;
  /** When the link above was made (the database stamps it). */
  represented_since?: string | null;
  /** The name a role holder typed on their own reply ("someone will stand in for me") — the host confirms it. */
  proxy_named_by_guest?: string | null;
  /** COUPLE-PRIVATE note ABOUT this guest. Never render on a guest-facing
   *  surface — it used to be, via the RSVP form, which also overwrote it.
   *  Not in any read of a person's own session: `lib/guest-private-note.server.ts` adds it, for a host only. ABSENT
   *  (undefined) = not theirs to see, or not read; null = no note. */
  notes?: string | null;
  /** The GUEST's own message to the couple, written on their invitation page.
   *  Read-only to the couple. Added 2026-08-06. */
  guest_note: string | null;
  /** 💌 The HOSTS' note TO this one guest (owner 2026-10-20) — shown on that guest's own Me page only. Read by the
   *  guest card alone (`fetchGuestById`, `GUEST_CARD_FIELDS`), never by the list (`GUEST_FIELDS`), so it reaches no
   *  roster, print or export. Optional: every list row and fixture is without it. */
  host_note_for_guest?: string | null;
  /** The guest's own code. NOT in the list (`GUEST_FIELDS`): the card alone carries it, for somebody who may send that
   *  guest their invitation (`loadGuestCard`). Everything else that needs codes: `lib/guest-codes.server.ts`. */
  qr_token?: string | null;
  custom_tags: string[];
  // Explicit seating-priority tier override (1–4); null = derive from role +
  // group via lib/seating guestTier(). Written by the seat-plan editor.
  seating_priority: number | null;
  // What this guest wears on their 3D seat-plan avatar (see resolveGuestAttire).
  attire: GuestAttire;
  /**
   * Woman or man, picked WITH the title on the guest card ("Atty. (Woman)") — never printed. NULL = not said.
   * Mr. / Ms. / Mrs. / Miss keep it by trigger. `lib/guest-title.ts`; migration `a_title_carries_woman_or_man`.
   */
  gender?: 'woman' | 'man' | null;
  // Chinese tea-ceremony serving order — within-side serve order (lower serves
  // first; null = unset, falls back to role importance) + a free-text relation
  // label ("Grandparents", "Eldest Uncle"). Both optional · migration
  // 20270309030000_guest_seniority.sql.
  seniority_rank: number | null;
  relation: string | null;
  created_at: string;
};

export const INVITED_TO_BLOCKS = [
  'ceremony',
  'reception',
  'cocktails',
  'after_party',
  'rehearsal_dinner',
] as const;

export type InvitedToBlock = (typeof INVITED_TO_BLOCKS)[number];

export const INVITED_TO_LABELS: Record<InvitedToBlock, string> = {
  ceremony: 'Ceremony',
  reception: 'Reception',
  cocktails: 'Cocktails',
  after_party: 'After-party',
  rehearsal_dinner: 'Rehearsal dinner',
};

// Inner-circle roles get all 5 event blocks by default — couple, parents,
// immediate family, primary wedding party, principal sponsors. Filipino
// wedding reality: rehearsal dinner attendance is essentially these same
// people; after-party defaults skew the same way. Locked 2026-05-23 PM
// (Path 2 from owner walkthrough on Invited-to chip smart defaults). The
// rest of the role list (secondary sponsors · bearers · flower girl ·
// readers · soloists · plain guest) defaults to ceremony + reception +
// cocktails — host toggles after-party / rehearsal-dinner on per-guest
// for the people they actually want there.
const INNER_CIRCLE_ROLES: ReadonlySet<GuestRole> = new Set([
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
  'groomsman',
  // 🔴 ALL THREE, AND THE TWO NEW ONES WERE MISSING FOR A DAY.
  //
  // The 2026-09-14 Ninong/Ninang split added two roles and did NOT add them
  // here, so `defaultInvitedToForRole` stopped recognising a principal sponsor
  // as inner circle: a Ninong added after the split defaulted to 3 blocks
  // (ceremony · reception · cocktails) where the role they replaced got 5.
  // Measured 2026-09-15 on the live roster: 37 of 38 principal sponsors sat at
  // 3 blocks — no after-party, no rehearsal dinner — and nothing on any screen
  // said so, because the chips simply rendered whatever was stored.
  //
  // ⚠ `principal_sponsor` STAYS despite being retired the same day: this is a
  // READ set, and a legacy row must not lose its standing on the way out.
  'principal_sponsor',
  'principal_sponsor_ninong',
  'principal_sponsor_ninang',
  // Muslim Nikah principals are inner-circle (invited to every block).
  //
  // ⚠ ALL FOUR. `witness` was missing until 2026-09-15 — the other three were
  // listed under a comment that said "Nikah principals", which reads as though
  // it covers the whole cast, and it did not. A Nikah witness therefore
  // defaulted to three blocks while the wali, imam and wakil got five.
  //
  // Found by `a-split-role-keeps-its-standing.test.ts` on its first run, and
  // left OPEN rather than guessed, because how a Muslim ceremony seats its
  // witnesses is not a refactor's call. Owner ruled the same day: **"witness
  // should be inner circle too."** A nikah is not valid without its witnesses;
  // they are principals, not attendees.
  'wali',
  'witness',
  'imam',
  'wakil',
]);

/**
 * Smart defaults for which event blocks a guest is invited to, given
 * their role in the wedding. Used by the new + edit guest forms via a
 * client-island that snaps the chip checkboxes when the role <select>
 * changes. The host can still toggle any chip on or off after.
 *
 * Inner circle (couple, parents, immediate family, primary wedding
 * party, principal sponsors) defaults to all 5 blocks. Everyone else
 * defaults to ceremony + reception + cocktails — the 3 blocks 95-100%
 * of guests attend regardless.
 */
export function defaultInvitedToForRole(role: GuestRole): InvitedToBlock[] {
  if (INNER_CIRCLE_ROLES.has(role)) {
    return ['ceremony', 'reception', 'cocktails', 'after_party', 'rehearsal_dinner'];
  }
  return ['ceremony', 'reception', 'cocktails'];
}

export const MEAL_LABELS: Record<MealPreference, string> = {
  beef: 'Beef',
  chicken: 'Chicken',
  fish: 'Fish',
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  kids: 'Kids',
  no_preference: 'No preference',
};

/**
 * The meal values, DERIVED from the labels rather than re-typed (owner
 * 2026-08-21, when the self-profile gained the same field). Two hand-typed
 * lists drift the moment one gains a value; this pair cannot.
 */
export const MEAL_PREFERENCES = Object.keys(MEAL_LABELS) as MealPreference[];

export const ROLE_LABELS: Record<GuestRole, string> = {
  guest: 'Guest',
  celebrant: 'Celebrant',
  bride: 'Bride',
  groom: 'Groom',
  bride_parents: "Bride's Parents",
  groom_parents: "Groom's Parents",
  bride_grandparents: "Bride's Grandparents",
  groom_grandparents: "Groom's Grandparents",
  bride_immediate_family: "Bride's Immediate Family",
  groom_immediate_family: "Groom's Immediate Family",
  maid_of_honor: 'Maid of Honor',
  matron_of_honor: 'Matron of Honor',
  man_of_honor: 'Man of Honor',
  best_man: 'Best Man',
  best_woman: 'Best Woman',
  bridesmaid: 'Bridesmaid',
  groomsman: 'Groomsman',
  principal_sponsor: 'Principal Sponsor',
  principal_sponsor_ninong: 'Principal Sponsor (Ninong)',
  principal_sponsor_ninang: 'Principal Sponsor (Ninang)',
  candle_sponsor: 'Candle Sponsor',
  veil_sponsor: 'Veil Sponsor',
  cord_sponsor: 'Cord Sponsor',
  coin_sponsor: 'Coin Sponsor (Arrhae)',
  ring_bearer: 'Ring Bearer',
  bible_bearer: 'Bible Bearer',
  coin_bearer: 'Coin Bearer',
  flower_girl: 'Flower Girl',
  officiant: 'Officiant',
  reader_lector: 'Reader / Lector',
  soloist_musician: 'Soloist / Musician',
  // Generic (non-wedding) roles — iteration 0053 Phase 2.
  host: 'Host',
  vip: 'VIP',
  family: 'Family',
  helper: 'Helper',
  // Muslim wedding Nikah roles.
  wali: "Wali (Bride's Guardian)",
  witness: 'Witness (Shahid)',
  imam: 'Imam / Qadi (Officiant)',
  wakil: "Wakil (Groom's Proxy)",
  // A debut's court.
  debut_rose: '18 Roses',
  debut_candle: '18 Candles',
  debut_treasure: '18 Treasures',
  debut_escort: 'Escort',
  // A christening's godparents.
  ninong: 'Ninong',
  ninang: 'Ninang',
};

/** Does this copy of the app know the role? The database learns a new one first. */
export function isKnownRole(role: string): role is GuestRole {
  return Object.prototype.hasOwnProperty.call(ROLE_LABELS, role);
}

/**
 * The usual word for a role. 🧩 A role this copy of the app does not know yet (the database learned it first) is still a
 * word, "Debut rose", never an empty pill and never a crash.
 */
export function usualRoleWord(role: GuestRole): string {
  const known = (ROLE_LABELS as Record<string, string | undefined>)[role];
  if (known !== undefined) return known;
  const plain = String(role ?? '').replace(/_/g, ' ').trim();
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

/**
 * 🌹 THE ROLES THAT COME IN EIGHTEENS, each with the word for ONE of them — what a host types ("+Rose", a "Rose" cell in
 * their file) and what is counted ("12 of 18"). One list: every reader of the custom asks here.
 */
export const EIGHTEENS: Partial<Record<GuestRole, { one: string; many: string }>> = {
  debut_rose: { one: 'Rose', many: 'Roses' },
  debut_candle: { one: 'Candle', many: 'Candles' },
  debut_treasure: { one: 'Treasure', many: 'Treasures' },
};
export const EIGHTEEN = 18;

/** What follows "You are " for a debut's court and a christening's godparents: "one of the 18 Roses", "the Escort",
 *  "a Ninong" — null for every other role. */
export function youAreOfTheCourt(role: GuestRole, names?: RoleNames | null): string | null {
  if (roleNameOne(role, names)) return null; // the hosts' own word is read as it always was
  const eighteen = EIGHTEENS[role];
  if (eighteen) return `one of the ${EIGHTEEN} ${eighteen.many}`;
  if (role === 'debut_escort') return 'the Escort';
  return role === 'ninong' ? 'a Ninong' : role === 'ninang' ? 'a Ninang' : null;
}

/**
 * THE WORD A HOST OR GUEST READS FOR A ROLE ON THIS EVENT.
 *
 * ⚖ Owner 2026-09-30: a couple may rename any entourage role for their event
 * (Bridesmaid → "Bride's Crew"). `names` is `events.role_names`, sanitised
 * (`lib/role-names.ts`); omitted or empty → the usual word from `ROLE_LABELS`.
 *
 * 🔑 Use this, not `ROLE_LABELS[role]`, anywhere a role is SHOWN for a known
 * event. `ROLE_LABELS` stays the usual word — the fallback, and the right
 * answer where there is no event (a vocabulary list, an error about a role).
 * `role-names-reach-every-screen.test.ts` holds the sweep.
 */
export function guestRoleLabel(role: GuestRole, names?: RoleNames | null): string {
  return roleNameOne(role, names) ?? usualRoleWord(role);
}

/**
 * The same word, for a PICKER: a renamed role also says what it is underneath
 * — "Bride's Crew (Bridesmaid)" — so a host choosing from a list can still tell
 * which role their word stands for. Everywhere else shows the word alone.
 */
export function guestRolePickLabel(role: GuestRole, names?: RoleNames | null): string {
  const mine = roleNameOne(role, names);
  const usual = usualRoleWord(role);
  return mine && mine !== usual ? `${mine} (${usual})` : usual;
}

// --- Singleton-role messaging (one source for every guest write path) -------
// bride/groom + the Muslim Nikah singletons (wali/imam/wakil) are one-per-event,
// enforced both in the UI (SINGLETON_GUEST_ROLES) and at the DB layer (the
// guests_one_<role>_per_event partial-unique indexes, which raise 23505). These
// helpers keep the user-facing copy + the constraint-name detection in ONE
// place, so adding a future singleton only touches SINGLETON_GUEST_ROLES +
// SINGLETON_INDEX_RE — not a half-dozen drifting bride/groom ternaries.

/** Copy when a couple tries to ADD a singleton role as a second/extra role. */
export function singletonRoleConflictMessage(role: GuestRole): string {
  return `${ROLE_LABELS[role]} can only be one person — change their primary role instead.`;
}

/** Copy when the DB blocks a duplicate singleton (a 23505 on its index). */
export function singletonRoleDuplicateMessage(role: GuestRole): string {
  return `There’s already a ${ROLE_LABELS[role]} in this event — change theirs first.`;
}

const SINGLETON_INDEX_RE = /guests_one_(bride|groom|wali|imam|wakil)_per_event/;

/** Map a Postgres 23505 message on a guests_one_<role>_per_event index back to
 *  the offending role; null if the message isn't one of those constraints. */
export function singletonRoleFromIndexError(
  message: string | null | undefined,
): GuestRole | null {
  if (!message) return null;
  const m = SINGLETON_INDEX_RE.exec(message);
  return m ? (m[1] as GuestRole) : null;
}

export const SIDE_LABELS: Record<GuestSide, string> = {
  bride: "Bride's side",
  groom: "Groom's side",
  both: 'Both sides',
};

/**
 * ⚖ THE ORDER SIDES ARE LISTED IN — owner 2026-09-20, verbatim: *"on side. the
 * sequence is Groom's Side then Bride's Side then Both then no Side."*
 *
 * This REVERSES the first two. The roster had listed the bride's side first
 * since the side sort shipped, on nobody's instruction — it was the order the
 * enum happened to be written in.
 *
 * ⛔ IT DOES NOT CONTRADICT "BRIDE WILL ALWAYS BE #1 THEN GROOM" (owner
 * 2026-06-05). That ruling is about the two PEOPLE and is enforced by the
 * honoree pin, which runs before any sort and is untouched here. This is about
 * which SIDE's guests are listed first once the couple themselves are past.
 * The bride is still the first name on the list; her side is no longer the
 * first block of names after it.
 *
 * 🔑 ONE ARRAY, read by both the sort rank and the section order. They were
 * two literals and could have drifted into a list whose headings ran one way
 * and whose rows ran the other.
 *
 * "No side" is named in the ruling and is currently UNREACHABLE — `GuestSide`
 * has no null member, so every guest carries one of these three. The roster's
 * bucket builder still emits a trailing "No …" bucket if one ever appears.
 */
export const SIDE_ORDER: readonly GuestSide[] = ['groom', 'bride', 'both'];

export const GROUP_CATEGORY_LABELS: Record<GuestGroupCategory, string> = {
  family: 'Family',
  friends: 'Friends',
  work: 'Work',
  school: 'School',
  officiant: 'Officiant',
  other: 'Other',
};

export const RSVP_LABELS: Record<RsvpStatus, string> = {
  pending: 'Pending',
  attending: 'Attending',
  declined: 'Declined',
  maybe: 'Maybe',
};

/**
 * THE ROSTER'S WORDS FOR AN RSVP ANSWER — one list, three surfaces (owner
 * 2026-09-30, the Fable rows: "no reply" / "not coming", no Maybe in the pick).
 * The row's picker, the guest card and the filter menu each kept their own copy
 * of this map, so a reword reached two of the three. `RSVP_LABELS` above is the
 * FORMAL vocabulary (Pending · Declined) other screens use; this is the roster's.
 */
export const RSVP_ROW_WORDS: Record<RsvpStatus, string> = {
  attending: 'Attending',
  pending: 'No reply',
  declined: 'Not coming',
  maybe: 'Maybe',
};

/**
 * 👥 THE GUEST LIST'S OWN WORDS FOR A REPLY (owner 20 Nov 2026, Guests redesign §1 — the drawing's summary "32 coming ·
 * 0 can't come · 2 no reply" and its row state). The list speaks plainer words than the filters (`RSVP_ROW_WORDS`):
 * "Coming", "Can’t come". One list, so the summary and the rows can never say two things — and since 22 Nov the guest
 * card speaks them too (drawing § 3: "✓ Coming"), so a row and the card it opens agree.
 */
export const RSVP_LIST_WORDS: Record<RsvpStatus, string> = {
  attending: 'Coming',
  pending: RSVP_ROW_WORDS.pending,
  declined: 'Can’t come',
  maybe: RSVP_ROW_WORDS.maybe,
};

/**
 * 🗣 ONE SET OF WORDS FOR A GUEST'S STATUS, EVERYWHERE ON GUESTS (seat plan 2a, item 7): coming · can’t come · to invite ·
 * no reply — never "going", "not replied" or "invited". The headline's counts, the bar and the Show filter's options
 * all say these (a Show option is the word with a capital: `guestStatusOption`). Keyed by the Show filter's own key,
 * so a word and the guests its door shows can never come apart. 🔒 lib/one-set-of-guest-words.test.ts
 */
export const GUEST_STATUS_WORDS = {
  attending: RSVP_LIST_WORDS.attending.toLowerCase(),
  declined: RSVP_LIST_WORDS.declined.toLowerCase(),
  toinvite: 'to invite',
  none: RSVP_LIST_WORDS.pending.toLowerCase(),
  maybe: RSVP_LIST_WORDS.maybe.toLowerCase(),
} as const;

/** 🌙 Once the event is over nobody is left to invite: the same guests, said as it stands. Everything else keeps its word. */
export const GUEST_STATUS_WORDS_AFTER = { ...GUEST_STATUS_WORDS, toinvite: 'not invited' } as const;

/** The words in force: the headline, the Show options, a group's heading and the row's pill all ask here. */
export const guestStatusWords = (finished = false) => (finished ? GUEST_STATUS_WORDS_AFTER : GUEST_STATUS_WORDS);

/** A status word as a Show option reads it — "Coming", "Can’t come", "To invite", "No reply". */
export const guestStatusOption = (key: keyof typeof GUEST_STATUS_WORDS, finished = false): string => {
  const w = guestStatusWords(finished)[key];
  return w.charAt(0).toUpperCase() + w.slice(1);
};

export type GuestStats = {
  total: number;
  attending: number;
  pending: number;
  declined: number;
  maybe: number;
  plus_ones: number;
};

/** ⚠ Never `notes`: the hosts' private note has one reader (`lib/guest-private-note.server.ts`).
 *  ⚠ Never `qr_token`: whoever holds it opens the event as that guest (`lib/guest-codes.server.ts`). */
const GUEST_FIELDS =
  'guest_id,public_id,event_id,first_name,last_name,name_prefix,middle_name,name_suffix,pair_with_guest_id,display_name,side,group_category,role,extra_roles,plus_one_allowed,plus_one_count,plus_one_name,plus_one_of_guest_id,plus_one_mode,email,mobile,meal_preference,dietary_restrictions,photo_consent,faceblock_enabled,face_recognition_excluded,photo_url,photo_source,photo_updated_at,invited_to_blocks,rsvp_status,guest_note,custom_tags,seating_priority,attire,gender,seniority_rank,relation,created_at,rsvp_responded_at,invitation_sent_at,entry_source,passed_away,plus_one_name_confirmed_at,rsvp_set_by,represented_by_guest_id,represented_since,proxy_named_by_guest';

// Bride & groom are the foundation of the event — always Attending, never
// Pending (owner directive 2026-06-03). The DB trigger from migration
// 20260725000000_guests_couple_attending is the source of truth; we also
// coerce on read so the UI is correct the instant this ships, even before the
// migration is pushed to prod and for any row the trigger hasn't rewritten.
function coupleAttending(row: GuestRow): GuestRow {
  return row.role === 'bride' || row.role === 'groom'
    ? { ...row, rsvp_status: 'attending' }
    : row;
}

/**
 * The guest list, WITH whether the read actually happened.
 *
 * ── Why this exists, and why it does not undo the five hotfix passes ───────
 * The header below is right that a refused read must not crash the couple's
 * page. It stopped one step short: the page then STATES the absence. With
 * `rows: []` and nothing else, `/guests` renders "No guests yet. Start by
 * adding the couple's first invite.", a masthead reading "0 guests", and an
 * RSVP meter reading "0 of 0 responded · 0%" — to a couple with 180 names and
 * 120 replies, three weeks out, in output BYTE-IDENTICAL to a genuinely new
 * event. Degrading is still correct; claiming is not.
 *
 * 🔑 A LOG LINE NEVER CHANGED A PIXEL. The error was already bound and already
 * sent to Sentry — and the couple was still told they had no guests. So the
 * measurement has to reach the RENDER, which is what `measured` is for. This
 * is the rule `vendor-dashboard/reads-are-honest.test.ts` pinned on the
 * supplier's side on 2026-08-18; this is the couple's half of it.
 *
 * ⚠ `measured: false` means "we do not know", NOT "zero". A caller that treats
 * it as zero has reintroduced the defect.
 */
export type MeasuredGuests = {
  rows: GuestRow[];
  /** False when the read was refused — the rows are unknown, not empty. */
  measured: boolean;
  /**
   * The head-counts of `rows` — worked out HERE, once, so no screen has to run
   * `computeGuestStats` over the same list a second time and no two parts of one
   * screen can count it two ways (Root map "same fact, twice": coming · no reply).
   * Read it only together with `measured`: when that is false these are zeros of
   * an UNKNOWN list, not "nobody coming".
   */
  stats: GuestStats;
};

/**
 * 🛂 A REQUEST COUNTS FOR NOTHING UNTIL THE COUPLE KEEPS OR LINKS IT (owner,
 * 2026-09-27, verbatim: "no. only count when accepted."). A row with this
 * `entry_source` asked to join (or, before 2026-09-27, added themselves) and
 * has not been accepted: it waits in Guest List → Requests and is left out of
 * every headcount, seat, caterer number and printed list. Keep promotes it to
 * `host_seeded`; Link folds it into an existing guest. The SQL readers apply
 * the same predicate (migration 20271249183421).
 */
export const REQUEST_ENTRY_SOURCE = 'self_added_unlisted';

/**
 * 🕯 LISTED, NEVER COUNTED (owner, 2026-09-25, verbatim: *"If passed away
 * already, then not counted on the guestlist. but listed."*). The couple marks
 * a guest "Passed away" on the guest card (`guests.passed_away`, migration
 * 20271249859363). The roster still draws them and the prints name them
 * ("the late …"); nothing counts, seats or sends to them. The SQL readers
 * apply the same predicate.
 */
export const PASSED_AWAY = 'passed_away';

/**
 * 🧍‍♀️➡️🧍 REPRESENTED — LISTED, COUNTED ONCE AS THEIR PROXY (owner, 2026-10-27, verbatim: *"make sure the seats are
 * properly counted. not having 2 guests but 1."*). A role holder with `represented_by_guest_id` set sends someone in
 * their place: they keep the role (entourage, sponsor counts, prints), the PROXY takes their seat, and only the proxy
 * counts — with the proxy's own reply. Every counter applies `.is(REPRESENTED_BY, null)` beside `.eq(PASSED_AWAY,
 * false)`; the SQL readers carry the same predicate (migration 20271292712479). `lib/guest-proxy.ts` holds the rest.
 */
export const REPRESENTED_BY = 'represented_by_guest_id';

/** Does this row count — in a headcount, a seat, a caterer's number? */
/**
 * 🖐 "MARKED BY YOU" (owner 2026-10-21: *""Marked by you" on replies I set"*): a reply a HOST set
 * (`guests.rsvp_set_by = 'host'`) — never "No reply", and never a row that does not say (NULL: every row before the
 * column, never guessed). The card's RSVP row, the list row's quiet "marked" and the Excel file's "Reply set by" read it.
 */
export function replyMarkedByHost(g: { rsvp_status: RsvpStatus; rsvp_set_by?: 'guest' | 'host' | null }): boolean {
  return g.rsvp_set_by === 'host' && g.rsvp_status !== 'pending';
}

export function countsTowardEvent(g: {
  entry_source?: string | null;
  passed_away?: boolean | null;
  represented_by_guest_id?: string | null;
}): boolean {
  // 🧍 A represented role holder counts as their proxy — the proxy's row is the one counted (REPRESENTED_BY).
  return g.entry_source !== REQUEST_ENTRY_SOURCE && g.passed_away !== true && !g.represented_by_guest_id;
}

/**
 * The value of a guest read that did NOT happen (refused, or threw): no rows,
 * `measured: false`, zero counts of an unknown list. A caller that degrades a
 * throw returns this, so the shape — and the "— not 0" contract — lives in one
 * place.
 */
export function unmeasuredGuests(): MeasuredGuests {
  return { rows: [], measured: false, stats: computeGuestStats([]) };
}

/**
 * Whether a guest HAS a Digital ticket — the one rule the card's thumbnail, the
 * Invite sheet's Share and Copy ticket all ask before fetching
 * `/api/guest/pass-card`: a code, accepted onto the list (not a request), not
 * "can't come", not passed away. The route refuses every other guest with a
 * 404, so asking for one is a "failure" by construction.
 */
export function guestHasTicket(g: {
  qr_token?: string | null;
  entry_source?: string | null;
  rsvp_status?: string | null;
  passed_away?: boolean | null;
  represented_by_guest_id?: string | null;
}): boolean {
  return Boolean(g.qr_token) && g.entry_source !== REQUEST_ENTRY_SOURCE && g.rsvp_status !== 'declined' && g.passed_away !== true &&
    // 🧍 A represented role holder does not come — their proxy checks in with their OWN ticket.
    !g.represented_by_guest_id;
}

export async function fetchGuestsByEventMeasured(
  supabase: SupabaseClient,
  eventId: string,
  opts: {
    /** The roster only: it draws requests as their own "asked to join" rows.
     *  Everyone else reads the ACCEPTED list, which is the default. */
    includeRequests?: boolean;
    /** The roster and the reception-desk registry only: they LIST a guest who
     *  passed away (never counting them). Everyone else reads the living list. */
    includePassedAway?: boolean;
    /** 🧍 Roster + export only: they LIST a represented role holder (REPRESENTED_BY). */
    includeRepresented?: boolean;
  } = {},
): Promise<MeasuredGuests> {
  // Read to its END: one answer carries at most 1,000 rows and says nothing about the rest. The server's own count proves
  // the end, so a list of up to 1,000 is still one request. `guest_id` last: two people of one name keep their places, and
  // no page repeats or skips a guest.
  const failure: { error: PostgrestError | null } = { error: null };
  const read = await readAllPages(
    async (from, to) => {
      let q = supabase
        .from('guests')
        .select(GUEST_FIELDS, { count: 'exact' })
        .eq('event_id', eventId)
        .is('deleted_at', null);
      if (!opts.includeRequests) q = q.neq('entry_source', REQUEST_ENTRY_SOURCE);
      if (!opts.includePassedAway) q = q.eq(PASSED_AWAY, false);
      if (!opts.includeRepresented) q = q.is(REPRESENTED_BY, null);
      const { data, error, count } = await q
        .order('last_name', { ascending: true })
        .order('first_name', { ascending: true })
        .order('guest_id', { ascending: true })
        .range(from, to);
      failure.error = error;
      return { rows: data, error: error?.message ?? null, total: count };
    },
    { pageSize: 1000 },
  );
  // A list that stopped short is an unread list, never a shorter one.
  const error = read.complete ? null : (failure.error ?? { message: 'the guest list was not read to its end' });

  // 5th-pass hotfix 2026-05-23: collapse to "always graceful-degrade,
  // never crash the page" — log to Sentry with structured call_site
  // context so real bugs (RLS denial, auth failure, network, schema
  // drift) still surface in the dashboard, but the host's page renders
  // as an empty guest list instead of bombing through the error
  // boundary. The prior four hotfix passes (PR #380 / #390 / #404 /
  // #413) layered defensive guards but kept the re-throw on
  // non-missing-relation errors. Each pass moved the crash to the next
  // narrowest path and the same Sentry digest (3284377371) kept firing.
  // The pragmatic move after four passes is "empty page > error page"
  // — the host can refresh OR find an alternate path AND Sentry still
  // has the structured breadcrumb to diagnose root cause.
  if (error) {
    logQueryError(
      'fetchGuestsByEvent',
      error,
      {
        event_id: eventId,
        // Surface whether this fell into the known missing-relation
        // bucket vs a non-classified bug (RLS denial / auth expiry /
        // network) so the Sentry dashboard can pivot the call site
        // by error class without needing a separate severity level.
        missing_relation_match: isMissingRelationError(error),
      },
      'graceful_degrade',
    );
    return unmeasuredGuests();
  }

  const rows = (read.rows as GuestRow[]).map(coupleAttending);
  return { rows, measured: true, stats: computeGuestStats(rows) };
}

/**
 * Array-only view, for the ~30 callers that never state an absence — seating
 * actions, print routes, CSV exports, the caterer sheet. They consume the rows
 * and produce a document or a mutation; none of them tells a person "you have
 * none", so none of them needs the flag.
 *
 * 🛑 IF YOU ARE RENDERING A COUNT, A ZERO-STATE, OR A MONEY FIGURE, USE
 * `fetchGuestsByEventMeasured` INSTEAD. This wrapper cannot tell you whether
 * the empty list it hands back is real. It delegates rather than repeating the
 * query, so the two can never drift apart.
 */
export async function fetchGuestsByEvent(
  supabase: SupabaseClient,
  eventId: string,
): Promise<GuestRow[]> {
  return (await fetchGuestsByEventMeasured(supabase, eventId)).rows;
}

/**
 * Lean guest head-count for the event — powers the sidebar Guests badge. Uses a
 * HEAD count (no rows transferred) and excludes soft-deleted guests, mirroring
 * `fetchGuestsByEvent`'s `deleted_at IS NULL` filter. Fully fail-soft: any error
 * (RLS denial, schema drift, network) returns `null` so the chrome simply omits
 * the badge rather than crashing the layout — same graceful-degrade contract as
 * every other layout chrome fetcher.
 */
export async function countGuestsByEvent(
  supabase: SupabaseClient,
  eventId: string,
): Promise<number | null> {
  try {
    const { count, error } = await supabase
      .from('guests')
      .select('guest_id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .is('deleted_at', null)
      .neq('entry_source', REQUEST_ENTRY_SOURCE)
      .eq(PASSED_AWAY, false)
      .is(REPRESENTED_BY, null);
    if (error) {
      logQueryError(
        'countGuestsByEvent',
        error,
        { event_id: eventId, missing_relation_match: isMissingRelationError(error) },
        'graceful_degrade',
      );
      return null;
    }
    // ⚠ AN RLS REFUSAL ARRIVES HERE AS `count: 0, error: null` AND CANNOT BE
    // TOLD APART FROM AN EMPTY EVENT AT THIS LAYER. The `null` above is for a
    // query that FAILED, not for one that was refused. Anything that needs the
    // difference has to ask who is looking — `isDelegateWithoutArea(viewer,
    // 'guest_list')` — before trusting a zero.
    return count ?? 0;
  } catch {
    return null;
  }
}

/**
 * 💌 THE CARD'S ONE GUEST — the list's columns plus the hosts' note to this guest (`host_note_for_guest`, owner
 * 2026-10-20). Only the card reads it, so it never rides in the roster, the prints or the export (all `GUEST_FIELDS`).
 * ⚠ Spelled out WHOLE, not `${GUEST_FIELDS},…`: the Root map reads a select only from a plain literal, and a template
 * reads as `guests.*`. That it is exactly GUEST_FIELDS + the note is held by `a-note-reaches-only-its-guest.test.ts`.
 */
const GUEST_CARD_FIELDS =
  'guest_id,public_id,event_id,first_name,last_name,name_prefix,middle_name,name_suffix,pair_with_guest_id,display_name,side,group_category,role,extra_roles,plus_one_allowed,plus_one_count,plus_one_name,plus_one_of_guest_id,plus_one_mode,email,mobile,meal_preference,dietary_restrictions,photo_consent,faceblock_enabled,face_recognition_excluded,photo_url,photo_source,photo_updated_at,invited_to_blocks,rsvp_status,guest_note,custom_tags,seating_priority,attire,gender,seniority_rank,relation,created_at,rsvp_responded_at,invitation_sent_at,entry_source,passed_away,plus_one_name_confirmed_at,rsvp_set_by,represented_by_guest_id,represented_since,proxy_named_by_guest,host_note_for_guest';

export async function fetchGuestById(
  supabase: SupabaseClient,
  eventId: string,
  guestId: string,
): Promise<GuestRow | null> {
  const first = await supabase
    .from('guests')
    .select(GUEST_CARD_FIELDS)
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .is('deleted_at', null)
    .maybeSingle();
  let data: unknown = first.data;
  let error = first.error;
  // A database not yet carrying the note (a build ahead of its migration) still opens the card — without the fold's
  // stored words, never as "guest not found". Only THIS column's absence is forgiven; any other error is the read's own.
  if (error && (error as { code?: string }).code === '42703' && /host_note_for_guest/.test(error.message ?? '')) {
    const again = await supabase
      .from('guests')
      .select(GUEST_FIELDS)
      .eq('event_id', eventId)
      .eq('guest_id', guestId)
      .is('deleted_at', null)
      .maybeSingle();
    data = again.data;
    error = again.error;
  }

  // Same graceful-degrade pattern as fetchGuestsByEvent — the guest
  // detail page should render an empty state instead of crashing when
  // a column referenced in GUEST_FIELDS hasn't been migrated to prod
  // yet. notFound() upstream handles the null cleanly.
  if (error) {
    if (isMissingRelationError(error)) {
      logQueryError(
        'fetchGuestById',
        error,
        { event_id: eventId, guest_id: guestId },
        'graceful_degrade',
      );
      return null;
    }
    logQueryError(
      'fetchGuestById',
      error,
      { event_id: eventId, guest_id: guestId },
      'will_throw',
    );
    throw new Error(`fetchGuestById failed: ${error.message}`);
  }
  const row = (data ?? null) as unknown as GuestRow | null;
  return row ? coupleAttending(row) : null;
}

export function computeGuestStats(all: GuestRow[]): GuestStats {
  // A request — or a guest who passed away — is on the page (the roster draws
  // it) but in no count.
  const guests = all.filter(countsTowardEvent);
  const stats: GuestStats = {
    total: guests.length,
    attending: 0,
    pending: 0,
    declined: 0,
    maybe: 0,
    plus_ones: 0,
  };

  for (const guest of guests) {
    if (guest.rsvp_status === 'attending') stats.attending += 1;
    else if (guest.rsvp_status === 'pending') stats.pending += 1;
    else if (guest.rsvp_status === 'declined') stats.declined += 1;
    else if (guest.rsvp_status === 'maybe') stats.maybe += 1;
    // Seats, not permissions: a +3 is three (owner 2026-09-21).
    stats.plus_ones += plusOneSeats(guest);
  }

  return stats;
}

/**
 * 🪑 SEATS THAT ARE NOT A ROW YET — the heads `computeGuestStats().total` does not already hold. Every +1 seat is its
 * own guest row (`plus_one_of_guest_id`, owner 2026-09-21) and `total` counts those rows, so "N expected with their
 * plus-ones" adding `plus_ones` (the NUMBER) counted every seat twice (2026-10-22: a guest with +2 and their two rows
 * read as five heads). This is each counted guest's number minus their live seat rows, never below zero.
 * 🔒 lib/every-seat-is-counted.test.ts
 */
export function seatsNotYetOnTheList(
  all: readonly {
    guest_id: string;
    plus_one_of_guest_id?: string | null;
    plus_one_count?: number | null;
    plus_one_allowed?: boolean | null;
    entry_source?: string | null;
    passed_away?: boolean | null;
  }[],
): number {
  const rows = new Map<string, number>();
  for (const g of all) {
    const h = g.plus_one_of_guest_id;
    if (h && h !== g.guest_id) rows.set(h, (rows.get(h) ?? 0) + 1);
  }
  let n = 0;
  for (const g of all) {
    if (!countsTowardEvent(g)) continue;
    n += Math.max(0, plusOneSeats(g) - (rows.get(g.guest_id) ?? 0));
  }
  return n;
}

// Which guests count toward the live headcount + the pax sent to vendors
// (events.headcount_basis). 'attending' = sure guests only (the owner-locked
// default + the basis vendor pricing keys off); 'attending_plus_maybe' adds
// maybes; 'invited' is everyone still on the list (total minus declined).
// Adaptive Pax Pricing, 2026-06-13.
export type HeadcountBasis = 'attending' | 'attending_plus_maybe' | 'invited';

export function headcountForBasis(
  stats: GuestStats,
  basis: HeadcountBasis = 'attending',
): number {
  switch (basis) {
    case 'attending_plus_maybe':
      return stats.attending + stats.maybe;
    case 'invited':
      return stats.total - stats.declined;
    case 'attending':
    default:
      return stats.attending;
  }
}

export type PaxProgress = {
  /** events.estimated_pax — the couple's "minimum pax" = the pricing floor. */
  target: number;
  /** Live headcount on the chosen basis (Phase 1 default: sure attending). */
  headcount: number;
  /** max(target, headcount) — the vendor-facing number once it tops the floor. */
  livePax: number;
  /** Headcount as a % of the target, capped at 100 for the bar. */
  progressPct: number;
  /** headcount has passed the minimum pax floor. */
  exceeded: boolean;
  /** Guests above the floor (0 until exceeded). */
  overBy: number;
  /** Guests still needed to reach the floor (0 once met). */
  remaining: number;
  // ── Unassigned-pax pool (S1 · smart seat-plan guest-reactive, 2026-07-08) ──
  // A target-vs-listed view: the pool starts full at event creation (0 guests →
  // unassigned = target) and fills as guests are LISTED (any non-declined guest),
  // independent of the attending-based meter above. Display-only — pricing and
  // final_pax stay on the attending basis (owner-locked headcount_basis).
  /** Everyone still on the list (total − declined) — what fills the pool. */
  listed: number;
  /** Seats left toward the target: max(0, target − listed). Full at 0 guests. */
  unassigned: number;
  /** Listed guests above the target (0 until the list passes the floor). */
  overListed: number;
};

// Progress of the live headcount toward the couple's minimum pax (the pricing
// floor). Returns null when no target is set (estimated_pax NULL/0). The meter
// fills on the chosen basis; livePax = max(target, headcount) is the
// vendor-facing number once the count tops the floor. Pure — no DB, no prices.
// Adaptive Pax Pricing, 2026-06-13.
export function computePaxProgress(
  stats: GuestStats,
  estimatedPax: number | null | undefined,
  basis: HeadcountBasis = 'attending',
): PaxProgress | null {
  if (!estimatedPax || estimatedPax <= 0) return null;
  const headcount = headcountForBasis(stats, basis);
  const livePax = Math.max(estimatedPax, headcount);
  // The pool always counts everyone still on the list (non-declined), regardless
  // of the display basis, so "list a guest → fills the pool" holds even when the
  // meter above is showing sure-attending only.
  const listed = headcountForBasis(stats, 'invited');
  return {
    target: estimatedPax,
    headcount,
    livePax,
    progressPct: Math.min(100, Math.round((headcount / estimatedPax) * 100)),
    exceeded: headcount > estimatedPax,
    overBy: Math.max(0, headcount - estimatedPax),
    remaining: Math.max(0, estimatedPax - headcount),
    listed,
    unassigned: Math.max(0, estimatedPax - listed),
    overListed: Math.max(0, listed - estimatedPax),
  };
}

export function guestDisplayName(
  guest: Pick<GuestRow, 'display_name' | 'first_name' | 'last_name'>,
): string {
  // 🪪 A +1 named "Ben" keeps the stored stand-in "+1" as their last name (NOT NULL) — it reads "Ben", never "Ben +1"
  // (owner 2026-10-21, lib/seat-placeholder-words.ts).
  const { first, last } = realNameParts(guest.first_name, guest.last_name);
  return guest.display_name?.trim() || `${first} ${last}`.trim();
}

/**
 * THE WHOLE NAME, AS AN INVITATION PRINTS IT — prefix · first · middle · last ·
 * suffix.
 *
 * ⚠ DELIBERATELY NOT `guestDisplayName` ABOVE, AND NOT A REPLACEMENT FOR IT.
 * The two answer different questions and both are wanted:
 *   · `guestDisplayName` — the COMPACT name, for a chip, a seat card, a row in
 *     a list. "Arnaldo Espinas".
 *   · `guestFullName`    — the FORMAL name, for the entourage on the couple's
 *     invitation. "Atty. Arnaldo M. Espinas".
 * Widening the compact one instead would have moved every name in seating, the
 * emcee script and the guest list at once, which nobody asked for.
 *
 * 🔴 WHY THIS EXISTS: `name_prefix` / `middle_name` / `name_suffix` shipped on
 * 2026-09-10 (a typed name splits into its parts) and NO display helper was
 * taught about them, so every surface kept printing the short name. Measured on
 * one real wedding the day this was written: of 72 entourage rows, **66 carried
 * a prefix** — Atty., Comm., Associate Dean — and the invitation dropped every
 * one. On a Filipino invitation a ninong's title is not decoration.
 *
 * 🪪 "SHOWN AS" NEVER REPLACES THE FULL NAME (owner, verbatim, 2026-10-20, on
 * the live cale-ice entourage reading "Frocie · MOTHER OF THE GROOM": *"why the
 * nickname replaced on the invitation. do not change the invitation. used the
 * full name."* — DECISION_LOG "THE INVITATION PRINTS A GUEST'S FULL NAME —
 * SHOWN AS NEVER REPLACES IT"). Until that day this function let the couple's
 * `display_name` WIN over the five parts (since the entourage first shipped,
 * #5487/#5492, 2026-09-14), and the guest card's "Shown as (optional)" box —
 * placeholder "e.g. Tito Boy & Tita Cora" — invites exactly a nickname. So a
 * nickname typed for the couple's own list was printed on the invitation.
 * Now: the five parts print whenever there are any; `display_name` is read
 * ONLY when there are none at all (a row with nothing else to print beats a
 * dropped person). The couple's list, search and the guest's own greeting keep
 * "Shown as" through `guestNameAsGiven` below — never through this function.
 *
 * Returns null when there is nothing usable, so a caller can drop the row
 * rather than print an empty line where a person should be.
 *
 * 🔤 THE EVENT'S NAME STYLE (owner 2026-09-30, DECISION_LOG "THE COUPLE PICKS
 * A NAME STYLE"): `style` prints the parts as Full · Middle initial · Surname
 * first (`lib/name-style.ts`). Omitted = Full = the line this printed before.
 * 🔒 lib/the-invitation-prints-the-full-name.test.ts
 */
export function guestFullName(guest: {
  /* ⚠ EVERY PART IS `string | null | undefined`, AND NOT `Partial<Pick<GuestRow,…>>`.
     `Partial` widens to `string | undefined`, which a real row cannot satisfy:
     PostgREST hands back NULL for an unset column, and `GuestRow` types
     `first_name`/`last_name` as non-null besides. The first caller to pass a
     row read straight from the database was rejected by the compiler — the
     annotation was the fault, not the caller. */
  display_name?: string | null;
  name_prefix?: string | null;
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
  name_suffix?: string | null;
}, style?: NameStyle): string | null {
  /* Order is the printed order, and every part is optional EXCEPT that at least
     one must survive — `styledName` skips a blank part, so `${a} ${b}` with
     both empty (a lone stray space) can never print. */
  // 🪪 A stand-in part ("TBA" / "+1") beside a real one is not printed (owner 2026-10-21, lib/seat-placeholder-words.ts).
  const { first, last } = realNameParts(guest.first_name, guest.last_name);
  const formal = styledName({ ...guest, first_name: first, last_name: last }, style);
  if (formal) return formal;
  /* Only a row with NO name parts at all falls back to "Shown as" — there is
     no full name for it to replace, and dropping the person is worse. */
  return guest.display_name?.trim() || null;
}

/**
 * 🖨 THE NAME A PRINTOUT GIVES A GUEST — the full name (`guestFullName`), and their "Shown as" nickname beside it in
 * quotes when the couple set one that the full name does not already say: `Ramon Francisco Dela Cruz-Villanueva
 * “Monching”` (owner 2026-10-29, on the printouts: full names, the nickname beside them). Falls back to the compact
 * name (`guestDisplayName`) for a row with no parts. Printed WHOLE — never cut (`lib/print-name-fit.ts`).
 */
export function guestPrintName(
  guest: Parameters<typeof guestFullName>[0] & Pick<GuestRow, 'display_name' | 'first_name' | 'last_name'>,
  /** The event's Name style (`lib/name-style.ts`) — omitted = Full, as `guestFullName`. */
  style?: NameStyle,
): string {
  // An unnamed extra seat ("TBA" / "+1") has no name to print in full — it reads as the list reads it ("+1 · TBA").
  if (isPlaceholderNameWord('first', guest.first_name) && isPlaceholderNameWord('last', guest.last_name)) return guestDisplayName(guest);
  const full = guestFullName(guest, style);
  if (!full) return guestDisplayName(guest);
  const nick = guestNickBeside(guest, full);
  return nick ? `${full} “${nick}”` : full;
}

/**
 * 💬 THE NICKNAME THAT SITS BESIDE A FULL NAME — the couple's "Shown as" (`guests.display_name`, no new column), or
 * null when there is none or `full` already says it ("Monching" beside "Ramon “Monching” Cruz" would say it twice).
 * The one rule behind `guestPrintName` and `guestNameWithNick`.
 */
export function guestNickBeside(guest: { display_name?: string | null }, full: string | null | undefined): string | null {
  const nick = guest.display_name?.replace(/\s+/g, ' ').trim();
  if (!nick || !full) return null;
  // WHOLE WORDS: "Ramon" is said by "Atty. Ramon Dela Cruz"; "Dan" is NOT said by "Daniel Ramos" (a substring is not a name).
  const said = new RegExp(`(?:^|[\\s“"'(])${nick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[\\s”"'),.])`, 'i');
  return said.test(full) ? null : nick;
}

/**
 * 🪪 THE NAME IN GUESTS (owner, Guests prototype v24–v26, 2026-10-29): wherever Guests names a person — the list row,
 * a March chip, a Seats list face, the guest card's head, a search result — the FULL name (`guestFullName`: title ·
 * first · middle · last · suffix) with the nickname (`guestNickBeside`) BESIDE it, drawn muted in quotes by
 * `<GuestNick>` (app/_components/guest-nick.tsx). A row with no name parts keeps its compact name and no nickname.
 * An unnamed +1 seat reads as the list reads it ("+1 · TBA"). Never cut: the caller wraps.
 * 🔒 lib/guests-names-wear-the-nickname.test.ts
 */
export function guestNameWithNick(
  guest: Parameters<typeof guestFullName>[0] & Pick<GuestRow, 'display_name' | 'first_name' | 'last_name'>,
  style?: NameStyle,
): { name: string; nick: string | null } {
  if (isPlaceholderNameWord('first', guest.first_name) && isPlaceholderNameWord('last', guest.last_name)) {
    return { name: guestDisplayName(guest), nick: null };
  }
  const full = guestFullName(guest, style);
  // No parts at all: guestFullName fell back to the "Shown as" itself — it IS the name, not a nickname beside it.
  const parts = [guest.name_prefix, guest.first_name, guest.middle_name, guest.last_name, guest.name_suffix].some((p) => p?.trim());
  if (!full || !parts) return { name: guestDisplayName(guest), nick: null };
  return { name: full, nick: guestNickBeside(guest, full) };
}

/**
 * 💬 THE NAME AS THE COUPLE GAVE IT — their "Shown as" (`display_name`) when
 * they set one, else the full name (`guestFullName`).
 *
 * For exactly the surfaces the 2026-10-20 ruling leaves "Shown as" on: the
 * couple's own Guest list and its search, and words addressed TO the guest
 * themself — the couple's invite message `{name}` ("Hi Tito Boy & Tita Cora!",
 * owner 2026-09-30 "the name as given. to them") and the greeting on the
 * invitation they open. Never a formal surface: the entourage, the march,
 * Dress with us, prints, tickets and passes print `guestFullName`.
 * 🔒 lib/the-invitation-prints-the-full-name.test.ts holds which files may call it.
 */
export function guestNameAsGiven(
  guest: Parameters<typeof guestFullName>[0],
  style?: NameStyle,
): string | null {
  return guest.display_name?.trim() || guestFullName(guest, style);
}

/**
 * THE NAME THAT GOES ON A PRINTED CARD.
 *
 * ── WHY THIS IS ITS OWN FUNCTION AND NOT AN INLINE `??` ────────────────────
 * `guestDisplayName` is the COMPACT name — a chip, a table row, a seat card —
 * and it has dozens of call sites. `guestFullName` is the FORMAL name. Which
 * one a surface wants is a JUDGEMENT ABOUT THAT SURFACE, and the judgement is
 * the thing that can be got wrong, so it lives here where a test can execute it
 * rather than inside a server component a test can only grep.
 *
 * 🔑 MEASURED ON A REAL EVENT, 2026-09-16: **73 of 77 guests carry a title or a
 * suffix** (Atty., Comm., Associate Dean, II). The print sheet hands each of
 * them a physical card, and principal sponsors — the guests whose titles carry
 * the most weight at a Filipino wedding — are exactly who receives one.
 *
 * ⚠ A PRINTED CARD IS THE ONE SURFACE THAT CANNOT BE CORRECTED AFTERWARDS. A
 * wrong name on a screen is an edit; a wrong name on 77 cards is a reprint.
 *
 * ⚠ THE FALLBACK IS NOT DECORATION. `guestFullName` returns null when every
 * part is empty; without the fallback a nameless row would print BLANK beside a
 * QR code, which is worse than printing the compact name — a card nobody can
 * hand to anybody.
 */
export function printedCardName(guest: GuestRow, style?: NameStyle): string {
  return guestFullName(guest, style) ?? guestDisplayName(guest);
}

export function guestInitials(guest: GuestRow): string {
  const first = guest.first_name.charAt(0).toUpperCase();
  const last = guest.last_name.charAt(0).toUpperCase();
  return `${first}${last}` || guest.first_name.slice(0, 2).toUpperCase() || '??';
}

/**
 * Lookup which singleton roles (bride / groom) are currently assigned in
 * an event. Returned map keyed by role → guest_id of the holder. Used by
 * the guest edit / new pages to hide options that are already taken.
 *
 * `exceptGuestId` excludes the guest currently being edited so they don't
 * see their own role missing from the dropdown.
 */
export async function fetchSingletonRoleHolders(
  supabase: SupabaseClient,
  eventId: string,
  exceptGuestId?: string,
): Promise<Partial<Record<GuestRole, string>>> {
  const { data, error } = await supabase
    .from('guests')
    .select('guest_id,role')
    .eq('event_id', eventId)
    .in('role', SINGLETON_GUEST_ROLES as readonly string[])
    .is('deleted_at', null);

  if (error) {
    // Likely cause when this fires today: the bride/groom enum values
    // from migration 20260530020000_guest_role_add_bride_groom haven't
    // been pushed to prod yet, so `.in('role', ['bride', 'groom'])`
    // returns a Postgres enum cast error. Empty `{}` keeps the role
    // dropdown showing both singleton roles instead of crashing the
    // page.
    logQueryError(
      'fetchSingletonRoleHolders',
      error,
      { event_id: eventId, except_guest_id: exceptGuestId ?? null },
      isMissingRelationError(error) ? 'graceful_degrade' : 'will_throw',
    );
    return {};
  }
  if (!data) return {};
  const holders: Partial<Record<GuestRole, string>> = {};
  for (const row of data as Array<{ guest_id: string; role: GuestRole }>) {
    if (exceptGuestId && row.guest_id === exceptGuestId) continue;
    holders[row.role] = row.guest_id;
  }
  return holders;
}

// -----------------------------------------------------------------------
// Custom guest groups · iteration 0001 V1.2 extension (locked 2026-05-22).
//
// Custom groups are many-to-many with guests and live alongside the
// role-group sidebar views in apps/web/lib/role-groups.ts. They carry a
// team_side flag so hosts can see at a glance which side of the wedding
// a group belongs to. Schema lives in
// supabase/migrations/20260604170000_iteration_0001_guest_groups.sql.
// -----------------------------------------------------------------------

// `isMissingRelationError` + `logQueryError` are now imported from
// `apps/web/lib/supabase/error-detect.ts` so the same detector covers
// every render-path query (not just guest_groups). The shared module
// keeps the detector docs in one place; the third hotfix pass extended
// the code list to also cover 42704 / 42883 / PGRST116 + a wider
// message-substring net than the inline version above had. PR #380 +
// #390 lived inline here; this third pass extracts to a shared util.

export type GuestGroupTeamSide = 'bride' | 'groom' | 'both';

export const GUEST_GROUP_TEAM_SIDES: ReadonlyArray<GuestGroupTeamSide> = [
  'bride',
  'groom',
  'both',
];

export const TEAM_SIDE_LABELS: Record<GuestGroupTeamSide, string> = {
  bride: 'Team Bride',
  groom: 'Team Groom',
  both: 'Both sides',
};

// Chip palette mirrors the side-of-wedding tints already used on the
// guest Avatar + SidePill so the visual language stays consistent.
// Per-team-side chip colors · owner directive 2026-05-23 PM: "pink for
// bride, blue for groom, amethyst for both". Aligned across surfaces:
// the sidebar group row tint, the per-guest GroupChipList chip on the
// table, and any future team_side chrome.
export const TEAM_SIDE_CHIP: Record<GuestGroupTeamSide, string> = {
  bride: 'bg-danger-100 text-danger-800 ring-1 ring-danger-200',
  groom: 'bg-sky-100 text-sky-800 ring-1 ring-sky-200',
  // Amethyst (purple) — distinct from bride's rose + groom's sky.
  // Replaces the prior amber treatment so "Both sides" reads as a
  // distinct third option rather than a warm neutral.
  both: 'bg-purple-100 text-purple-800 ring-1 ring-purple-200',
};

export type GuestGroupRow = {
  group_id: string;
  public_id: string;
  event_id: string;
  label: string;
  team_side: GuestGroupTeamSide;
  created_at: string;
  updated_at: string;
};

type MembershipRow = { guest_id: string; group_id: string; added_at?: string; guest_groups?: { label?: string | null } | null };

/**
 * A guest's FIRST group is the one Auto-arrange seats them with, so the order is part of the answer: the group they were
 * added to first. Groups ticked in one save share their time and follow the guest card's own list, by name.
 */
function asTheyWereAdded(rows: MembershipRow[]): MembershipRow[] {
  const time = (r: MembershipRow) => r.added_at ?? '';
  return [...rows].sort(
    (a, b) =>
      (time(a) < time(b) ? -1 : time(a) > time(b) ? 1 : 0) ||
      (a.guest_groups?.label ?? '').localeCompare(b.guest_groups?.label ?? ''),
  );
}

/**
 * ⚡ ONE READ OF AN EVENT'S GROUP MEMBERSHIPS PER RENDER (measured 2026-10-16: the guest
 * list read `guest_group_memberships` twice per load — once for the per-group counts, once
 * for the guest→groups map — the same rows with and without `guest_id`). Both readers take
 * this one, React-`cache()`d on (client, event), and each keeps its own refusal handling:
 * an error still reaches each of them as the error it was. 🔒 lib/the-groups-are-read-once.test.ts
 */
export const readEventGroupMemberships = cache(
  async (
    supabase: SupabaseClient,
    eventId: string,
  ): Promise<{ data: Array<{ guest_id: string; group_id: string }> | null; error: PostgrestError | null }> => {
    const { data, error } = await readWhole(() =>
      supabase
        .from('guest_group_memberships')
        .select('guest_id, group_id, added_at, guest_groups!inner(event_id, label)', { count: 'exact' })
        .eq('guest_groups.event_id', eventId)
        .order('added_at')
        .order('guest_id')
        .order('group_id'),
    );
    return { data: data ? asTheyWereAdded(data as unknown as MembershipRow[]) : null, error: error as PostgrestError | null };
  },
);

export type GuestGroupWithCount = GuestGroupRow & {
  member_count: number;
};

const GUEST_GROUP_FIELDS =
  'group_id,public_id,event_id,label,team_side,created_at,updated_at';

/**
 * The event's custom groups, and WHETHER THE READ HAPPENED.
 *
 * `measured: false` = the groups read was refused or never answered: `groups` is `[]` because nobody knows, not
 * because the couple made none. The guest list drew that as a list with no groups on anyone — the "Cousins" a couple
 * built last week, silently gone until the next load (owner 2026-10-11: requests must not fail quietly either).
 * `countsMeasured: false` = the groups are real but each `member_count` is an unread 0.
 * Never throws — the "empty page > error page" rule above stands; the measurement now reaches the render.
 */
export async function fetchGuestGroupsByEventMeasured(
  supabase: SupabaseClient,
  eventId: string,
): Promise<{ groups: GuestGroupWithCount[]; measured: boolean; countsMeasured: boolean }> {
  const [groupsRes, membershipsRes] = await Promise.all([
    supabase
      .from('guest_groups')
      .select(GUEST_GROUP_FIELDS)
      .eq('event_id', eventId)
      .order('label', { ascending: true }),
    // Pull all memberships for groups in this event in one round trip;
    // join through group_id then count client-side. Avoids a per-group
    // count(*) which would N+1. ⚡ The SAME read the guest→groups map makes
    // (`readEventGroupMemberships`, cached per render) — the guest list asked
    // it twice per load, once without `guest_id` (measured 2026-10-16).
    readEventGroupMemberships(supabase, eventId),
  ]);

  // 5th-pass hotfix 2026-05-23: collapse to "always graceful-degrade,
  // never throw" — same rationale as fetchGuestsByEvent above. The
  // multi-select + custom groups feature added this query to the
  // guests-page Promise.all; the third hotfix (PR #404) added
  // re-throw-on-non-missing-relation but the same Sentry digest
  // (3284377371) kept firing because RLS-denial / auth-expiry /
  // network errors slip past isMissingRelationError. After four passes
  // of speculative classification, the pragmatic move is "empty groups
  // sidebar > crashed page". The structured Sentry log still surfaces
  // the call site for diagnosis.
  if (groupsRes.error) {
    logQueryError(
      'fetchGuestGroupsByEvent (groups)',
      groupsRes.error,
      {
        event_id: eventId,
        missing_relation_match: isMissingRelationError(groupsRes.error),
      },
      'graceful_degrade',
    );
    return { groups: [], measured: false, countsMeasured: false };
  }
  const groups = (groupsRes.data ?? []) as unknown as GuestGroupRow[];

  if (membershipsRes.error) {
    logQueryError(
      'fetchGuestGroupsByEvent (memberships)',
      membershipsRes.error,
      {
        event_id: eventId,
        missing_relation_match: isMissingRelationError(membershipsRes.error),
      },
      'graceful_degrade',
    );
  }

  const counts = new Map<string, number>();
  for (const m of (membershipsRes.data ?? []) as Array<{ group_id: string }>) {
    counts.set(m.group_id, (counts.get(m.group_id) ?? 0) + 1);
  }
  return {
    groups: groups.map((g) => ({ ...g, member_count: counts.get(g.group_id) ?? 0 })),
    measured: true,
    countsMeasured: !membershipsRes.error,
  };
}

/**
 * Array-only view, for the callers that list the groups and state no absence (the seating pages).
 * 🛑 If you render "no groups", a count, or a chip per guest, use `fetchGuestGroupsByEventMeasured`.
 */
export async function fetchGuestGroupsByEvent(
  supabase: SupabaseClient,
  eventId: string,
): Promise<GuestGroupWithCount[]> {
  return (await fetchGuestGroupsByEventMeasured(supabase, eventId)).groups;
}

/**
 * Fetch the guest_id → group_ids map for one event. Lets the page render
 * group chips on each guest row + filter the visible list when the host
 * has picked a custom-group view.
 */
export async function fetchGroupMembershipsByEvent(
  supabase: SupabaseClient,
  eventId: string,
): Promise<Map<string, string[]>> {
  return (await fetchGroupMembershipsByEventMeasured(supabase, eventId)).memberships;
}

/**
 * The same map, and WHETHER THE READ HAPPENED. `measured: false` = refused or never answered: the empty map is
 * "nobody knows who is in which group", never "nobody is in a group". Never throws.
 * 🛑 If you draw a guest's groups, or a group's absence, use this — the array-only form above cannot tell you.
 */
export async function fetchGroupMembershipsByEventMeasured(
  supabase: SupabaseClient,
  eventId: string,
): Promise<{ memberships: Map<string, string[]>; measured: boolean }> {
  const { data, error } = await readEventGroupMemberships(supabase, eventId);

  // Graceful-degrade on any error — render the page with no custom-group
  // memberships rather than crashing. Symmetric with the 5th-pass
  // hotfix on `fetchGuestGroupsByEvent` and `fetchGuestsByEvent` above
  // (2026-05-23): every async on the guests-page render path now
  // collapses to "log loudly to Sentry, return empty, never throw."
  // After four prior hotfix passes failed to pin down the exact call
  // site of Sentry digest 3284377371, the pragmatic move is to stop
  // trying to classify error types (missing-relation vs RLS denial vs
  // auth expiry vs network) and just always render the page. Real
  // bugs still surface in Sentry via the structured `call_site` +
  // `missing_relation_match` context; the host doesn't see an error
  // boundary anymore. Severity downgraded from `will_throw` to
  // `graceful_degrade` because we no longer throw — the prior label
  // was misleading.
  if (error) {
    logQueryError(
      'fetchGroupMembershipsByEvent',
      error,
      {
        event_id: eventId,
        missing_relation_match: isMissingRelationError(error),
      },
      'graceful_degrade',
    );
    return { memberships: new Map(), measured: false };
  }
  const map = new Map<string, string[]>();
  for (const row of (data ?? []) as Array<{ guest_id: string; group_id: string }>) {
    const existing = map.get(row.guest_id) ?? [];
    existing.push(row.group_id);
    map.set(row.guest_id, existing);
  }
  return { memberships: map, measured: true };
}

/**
 * 🚫 A +1 CANNOT HAVE THEIR OWN +1. Owner, verbatim, 2026-10-21: *"a +1 of a guest cannot have their own +1."*
 *
 * A +1 is a guest row whose `plus_one_of_guest_id` names the guest who brings them — the predicate every surface
 * already used inline (`Boolean(guest.plus_one_of_guest_id)`), named here once. Such a row never brings anyone:
 *   · the guest card draws `A_PLUS_ONE_BRINGS_NO_ONE` where "Extra seats" would be, and posts 0;
 *   · `plusOneSeats` reads 0 for them, so the List's "+N" chip, the head counts and their own reply never offer one;
 *   · every writer refuses a number above 0 (`checkExtraSeats`, `nameTheSeats`, the import), and the database refuses
 *     it too — CHECK `a_plus_one_brings_no_one` + trigger `a_plus_one_has_no_plus_one` (migration
 *     `*_a_plus_one_brings_no_plus_one.sql`), and `guest_plus_one_seat_mint` answers `bringer_is_plus_one`.
 * 🔒 apps/web/lib/a-plus-one-brings-no-plus-one.test.ts
 */
export function isAPlusOne(guest: { plus_one_of_guest_id?: string | null }): boolean {
  return Boolean(guest.plus_one_of_guest_id);
}

/** The one quiet line said wherever a +1's extra seats would be offered — and every refusal's words. */
export const A_PLUS_ONE_BRINGS_NO_ONE = 'A +1 can’t bring their own +1.';

/**
 * How many extra seats a guest brings — 0 to 4 (owner 2026-09-21: "+1/+2/+3/+4
 * … for the additional seats"). Reads the count; a row from a read that did not
 * select it (older callers) falls back to the boolean's one seat, so a missing
 * column under-counts by the old rule rather than reading zero.
 */
export function plusOneSeats(guest: {
  plus_one_count?: number | null;
  plus_one_allowed?: boolean | null;
  plus_one_of_guest_id?: string | null;
}): number {
  // 🚫 A +1 brings nobody (owner 2026-10-21) — whatever a stale row says.
  if (isAPlusOne(guest)) return 0;
  const n = guest.plus_one_count;
  if (typeof n === 'number' && Number.isFinite(n)) return Math.max(0, Math.min(4, Math.trunc(n)));
  return guest.plus_one_allowed ? 1 : 0;
}

/** The choices the couple picks from: none, then +1 … +4. */
export const PLUS_ONE_CHOICES = [0, 1, 2, 3, 4] as const;

/**
 * Extra seats from a CSV row. `plus_ones` / `plus_one_count` take a number;
 * `plus_one_allowed` takes a number OR yes/true (= one), as it always did.
 * Anything else is none; anything above four is four.
 */
export function plusOnesFromCsv(row: Record<string, string | undefined>): number {
  for (const key of ['plus_ones', 'plus_one_count', 'plus_one_allowed']) {
    const raw = (row[key] ?? '').trim().toLowerCase().replace(/^\+/, '');
    if (!raw) continue;
    if (/^\d+$/.test(raw)) return Math.min(4, Number(raw));
    if (['y', 'yes', 'true', 'x', 'on'].includes(raw)) return 1;
    return 0;
  }
  return 0;
}
