import type { GuestRole } from './guests';
import { roleNameMany, sectionName, type RoleNames } from './role-names';

export type RoleGroup =
  // The non-wedding honoree. Its own group rather than 'couple', because
  // 'couple' is LABELLED "Bride & Groom" — a birthday sectioned under that
  // heading is worse than no heading at all.
  | 'honoree'
  | 'couple'
  | 'vip_family'
  // ⚠ `wedding_party` STAYS, even though no ROLE maps to it any more. It is not
  // only a roster section: it is a PALETTE key that the mood board, the 3D
  // seating lab, the concept PDF and the tour gallery all index by name, and
  // `moodboard-finalization` documents four finer keys that FALL BACK to it.
  // Removing it broke every one of those at compile time. The roster now
  // sections by the two groups below; the palette space keeps its name.
  | 'wedding_party'
  | 'groomsmen'
  | 'bridesmaids'
  | 'principal_sponsors'
  // Muslim wedding — the Nikah contract's principals (wali · witnesses · imam ·
  // wakil). Sits with the high-importance groups; only ever populated for a
  // muslim wedding (those roles only surface via MUSLIM_ROLE_SET).
  | 'muslim_principals'
  | 'secondary_sponsors'
  | 'bearers_flower_girl'
  | 'officiants'
  // 🌹 A debut's court — one heading each, only ever on a debut.
  | 'debut_roses'
  | 'debut_candles'
  | 'debut_treasures'
  | 'debut_escorts'
  // 🕯 A christening's ninong and ninang.
  | 'godparents'
  | 'other_roles';

export const ROLE_GROUP_LABELS: Record<RoleGroup, string> = {
  honoree: 'Celebrant',
  couple: 'Bride & Groom',
  // Owner directive 2026-05-23 PM — 4 VIP-family roles for Tier-1
  // seating auto-fill per iteration 0008. Surface as one group in the
  // sidebar so hosts can filter the VIP cluster at a glance.
  vip_family: 'VIP · Immediate Family',
  wedding_party: 'Wedding Party',
  groomsmen: 'Groomsmen',
  bridesmaids: 'Bridesmaids',
  principal_sponsors: 'Principal Sponsors',
  muslim_principals: 'Nikah Principals',
  secondary_sponsors: 'Secondary Sponsors',
  bearers_flower_girl: 'Bearers & Flower Girl',
  officiants: 'Officiants & Readers',
  debut_roses: '18 Roses',
  debut_candles: '18 Candles',
  debut_treasures: '18 Treasures',
  debut_escorts: 'Escort',
  godparents: 'Godparents',
  other_roles: 'Other roles',
};

const ROLE_TO_GROUP: Record<GuestRole, RoleGroup | 'guest'> = {
  guest: 'guest',
  celebrant: 'honoree',
  bride: 'couple',
  groom: 'couple',
  bride_parents: 'vip_family',
  groom_parents: 'vip_family',
  // 👵 Owner 2026-10-17 — grandparents stand with the parents (VIP family).
  bride_grandparents: 'vip_family',
  groom_grandparents: 'vip_family',
  bride_immediate_family: 'vip_family',
  groom_immediate_family: 'vip_family',
  // Owner 2026-09-14: "wedding party needs to show groomsmen and bridesmaid as
  // different groups", each led by its honour attendant. The honour roles sit
  // with the side they stand with — Best Man leads the Groomsmen, Maid and
  // Matron of Honor lead the Bridesmaids — so the ORDER within each group is
  // what makes them "first row" (see ROLE_IMPORTANCE below).
  maid_of_honor: 'bridesmaids',
  matron_of_honor: 'bridesmaids',
  // 🤵‍♂️ Owner 2026-10-19 — the bride's honour attendant may be a man; he leads
  // the bride's side exactly as the maid and the matron do.
  man_of_honor: 'bridesmaids',
  bridesmaid: 'bridesmaids',
  best_man: 'groomsmen',
  // ⚖ Owner 2026-09-30 — the groom's honour attendant may be a woman; she
  // leads the groom's side exactly as the best man does.
  best_woman: 'groomsmen',
  groomsman: 'groomsmen',
  principal_sponsor: 'principal_sponsors',
  principal_sponsor_ninong: 'principal_sponsors',
  principal_sponsor_ninang: 'principal_sponsors',
  candle_sponsor: 'secondary_sponsors',
  veil_sponsor: 'secondary_sponsors',
  cord_sponsor: 'secondary_sponsors',
  coin_sponsor: 'secondary_sponsors',
  ring_bearer: 'bearers_flower_girl',
  bible_bearer: 'bearers_flower_girl',
  coin_bearer: 'bearers_flower_girl',
  flower_girl: 'bearers_flower_girl',
  officiant: 'officiants',
  reader_lector: 'officiants',
  soloist_musician: 'officiants',
  // Generic (non-wedding) roles — iteration 0053 Phase 2. Neutral grouping;
  // these only surface for non-wedding events.
  host: 'other_roles',
  vip: 'other_roles',
  family: 'other_roles',
  helper: 'other_roles',
  // Muslim wedding Nikah roles — grouped together as the contract's principals.
  // Only surface for muslim weddings (via MUSLIM_ROLE_SET).
  wali: 'muslim_principals',
  witness: 'muslim_principals',
  imam: 'muslim_principals',
  wakil: 'muslim_principals',
  debut_rose: 'debut_roses',
  debut_candle: 'debut_candles',
  debut_treasure: 'debut_treasures',
  debut_escort: 'debut_escorts',
  ninong: 'godparents',
  ninang: 'godparents',
};

/**
 * The role whose word a group is NAMED after — the group heading "Bridesmaids"
 * is the plural of "Bridesmaid". When the couple renames that role (owner
 * 2026-09-30: "for us we picked Bride's Crew"), the group heading follows.
 * Groups named for a CATEGORY ("Principal Sponsors", "Officiants & Readers")
 * are not here and keep their heading whatever their roles are called.
 */
const GROUP_NAMED_AFTER: Partial<Record<RoleGroup, GuestRole>> = {
  bridesmaids: 'bridesmaid',
  groomsmen: 'groomsman',
};

/**
 * 🏷 THE ENTOURAGE SECTIONS A GROUP'S HEADING IS MADE OF (owner 2026-10-19: *"Immediate Family change it to VIP"*, and
 * *"keep the mapping consistent"*). A part is a literal word or `[section key, the word this heading uses for it]`;
 * joined with no rename, the parts ARE `ROLE_GROUP_LABELS[group]` (held by `section-names-reach-every-surface.test.ts`).
 * When the couple gives a section its own word (`sectionName`, the same reader `lib/entourage.ts`'s `groupHeading`
 * uses), that part reads it — so "VIP · Immediate Family" reads "VIP · Siblings" when Immediate Family is "Siblings".
 *
 * Which groups are here is a PROPERTY, not a list someone remembered: every group whose heading prints a section's
 * usual word, and every group that holds exactly one section's people (the Nikah's principals, the Ceremony's
 * officiants). The guard derives both from the two vocabularies and fails on a group missing here.
 * The bridesmaids / groomsmen are named after their ROLE (`GROUP_NAMED_AFTER`), and the honour and crew sections each
 * span both of them — so neither half takes a section's word.
 */
type HeadingPart = string | readonly [section: string, usual: string];
export const ROLE_GROUP_SECTION_PARTS: Partial<Record<RoleGroup, readonly HeadingPart[]>> = {
  vip_family: ['VIP', ' · ', ['immediate_family', 'Immediate Family']],
  principal_sponsors: [['principal_sponsors', 'Principal Sponsors']],
  secondary_sponsors: [['secondary_sponsors', 'Secondary Sponsors']],
  muslim_principals: [['nikah', 'Nikah Principals']],
  bearers_flower_girl: [['bearers', 'Bearers'], ' & ', ['flower_girls', 'Flower Girl']],
  officiants: [['ceremony', 'Officiants & Readers']],
};

/** A heading built from its parts in the couple's section words — null when none of its sections is renamed. */
function headingFromSections(parts: readonly HeadingPart[], names: RoleNames | null | undefined): string | null {
  const words = parts.map((p) => (typeof p === 'string' ? null : sectionName(p[0], names)));
  if (words.every((w) => w === null)) return null;
  const out: string[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const p = parts[i]!;
    if (typeof p !== 'string') {
      out.push(words[i] ?? p[1]);
      continue;
    }
    /* A literal word the couple's own word already says ("VIP" beside "VIP") is not said twice — with its separator. */
    const isWord = i % 2 === 0;
    const said = isWord && words.some((w) => w !== null && w.toLowerCase().includes(p.toLowerCase()));
    if (said) {
      i += 1;
      continue;
    }
    out.push(p);
  }
  return out.join('');
}

/**
 * 🏷 WHICH ONE WORD A GROUP'S HEADING IS RENAMED BY (owner 2026-10-29, R4 slice 4: *"the renaming of that group will be
 * removed since it will be set on when the highlighted group/role is pressed"*) — read off the two vocabularies above,
 * never a second list: a group NAMED after a role is renamed by that role's word; a heading made of exactly ONE section
 * is renamed by that section's word. A heading of two sections (Bearers & Flower Girl) has no one word — null, and no
 * Rename is offered for it. The doors are the shipped ones (`renameRole` / `renameSection`, role-name-actions.ts).
 */
export type RoleGroupRenameDoor = { kind: 'role'; role: GuestRole } | { kind: 'section'; section: string };
export function roleGroupRenameDoor(group: RoleGroup): RoleGroupRenameDoor | null {
  const role = GROUP_NAMED_AFTER[group];
  if (role) return { kind: 'role', role };
  const sections = (ROLE_GROUP_SECTION_PARTS[group] ?? []).filter((p): p is readonly [string, string] => typeof p !== 'string');
  return sections.length === 1 ? { kind: 'section', section: sections[0]![0] } : null;
}

/** A group's heading in this couple's words — `ROLE_GROUP_LABELS` when they renamed nothing. */
export function roleGroupLabel(group: RoleGroup, names?: RoleNames | null): string {
  const role = GROUP_NAMED_AFTER[group];
  const parts = ROLE_GROUP_SECTION_PARTS[group];
  return (role ? roleNameMany(role, names) : null) ?? (parts ? headingFromSections(parts, names) : null) ?? ROLE_GROUP_LABELS[group];
}

/**
 * A heading that was built from `ROLE_GROUP_LABELS` (a roster section, a
 * picker's section), re-said in this couple's words. Anything that is not one
 * of those labels comes back untouched.
 *
 * 🔑 FOR DRAWING ONLY. Roster sections are KEYED and ORDERED by the usual label
 * (`ROLE_SECTION_ORDER`); translating the key would re-sort a renamed section.
 * So the key keeps the usual word and only the heading a host reads changes.
 */
export function sectionHeadingInTheirWords(label: string, names?: RoleNames | null): string {
  if (!names) return label;
  for (const group of [...Object.keys(GROUP_NAMED_AFTER), ...Object.keys(ROLE_GROUP_SECTION_PARTS)] as RoleGroup[]) {
    if (ROLE_GROUP_LABELS[group] === label) return roleGroupLabel(group, names);
  }
  return label;
}

export function roleGroupOf(role: GuestRole): RoleGroup | 'guest' {
  // A role this copy of the app does not know yet is one of the "Other roles", never in a group that is not there.
  return (ROLE_TO_GROUP as Record<string, RoleGroup | 'guest' | undefined>)[role] ?? 'other_roles';
}

// Curated wedding-importance order, most → least important (owner directive
// 2026-06-05 "guest is always arranged based on their importance in the
// wedding. Bride will always be #1 then groom. then everyone else follows
// depending on their role."). Bride/Groom lead (the couple = the event
// foundation), then VIP family → wedding party → principal → secondary
// sponsors → bearers/flower girl → officiants, with a plain guest last. The
// order mirrors the RoleGroup order above + BULK_ROLE_SECTIONS so the
// importance sort, the View sidebar, and the bulk role picker all agree.
export const ROLE_IMPORTANCE: readonly GuestRole[] = [
  // The honoree leads every list they appear on. 'celebrant' and bride/groom
  // never coexist (no role set offers both), so putting it first costs a
  // wedding nothing — every wedding role keeps its RELATIVE order, which is
  // all this array is ever used for.
  'celebrant',
  'bride',
  'groom',
  'bride_parents',
  'groom_parents',
  'bride_grandparents',
  'groom_grandparents',
  'bride_immediate_family',
  'groom_immediate_family',
  // Muslim Nikah principals rank just below the couple's immediate family and
  // above the entourage (they are the contract's structural participants). They
  // only ever appear in a muslim wedding's guest list. Inserting them here keeps
  // every wedding role's RELATIVE order unchanged — ranks are only ever compared,
  // never depended on as absolute integers — so wedding importance sorting is
  // unaffected.
  'wali',
  'imam',
  'witness',
  'wakil',
  // Groomsmen, led by the Best Man; then Bridesmaids, led by Maid and Matron of
  // Honor. Section order comes from the FIRST role of each group in this list,
  // and the row order inside a section comes from the roles' order here — so
  // these five lines are what put the honour attendant in the first row.
  'best_man',
  'best_woman',
  'groomsman',
  'maid_of_honor',
  'matron_of_honor',
  'man_of_honor',
  'bridesmaid',
  // The Ninong/Ninang pair ranks with the role it split from (2026-09-14).
  //
  // ⚠ `principal_sponsor` IS DELIBERATELY STILL HERE, and this is an ORDER
  // list, not an offer list — the owner retired it from every picker on
  // 2026-09-15, and a retired role still has to sort somewhere. It ranks last
  // of the three so a legacy row lands under its two successors rather than
  // above them. (The earlier note here claimed "47 live rows"; re-measured
  // 2026-09-15 there were 8, all on the Maria & Jose demo, and those were
  // migrated in the same change. Re-measure, never trust the number:
  //   select count(*) from guests where role = 'principal_sponsor' and deleted_at is null)
  'principal_sponsor_ninong',
  'principal_sponsor_ninang',
  'principal_sponsor',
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
  // 🌹 A debut's court — the Escort stands beside the debutante, then the eighteens in the order they are called.
  'debut_escort',
  'debut_rose',
  'debut_candle',
  'debut_treasure',
  'ninong',
  'ninang',
  // Generic (non-wedding) roles — iteration 0053 Phase 2. Inserted BEFORE
  // 'guest' so host/vip/family/helper rank above a plain guest for non-wedding
  // events. Every wedding role keeps its index (0–22), so wedding importance
  // ordering is byte-identical; 'guest' stays last among all roles.
  'host',
  'vip',
  'family',
  'helper',
  'guest',
];

const ROLE_IMPORTANCE_RANK: Record<GuestRole, number> = Object.fromEntries(
  ROLE_IMPORTANCE.map((r, i) => [r, i]),
) as Record<GuestRole, number>;

// Lower = more important. Unknown roles sort after every known role.
export function roleImportanceRank(role: GuestRole): number {
  return ROLE_IMPORTANCE_RANK[role] ?? ROLE_IMPORTANCE.length;
}

/**
 * ── THE PIN ────────────────────────────────────────────────────────────────
 * ⚖ Owner 2026-06-05: *"Bride will always be #1 then groom."*
 * ⚖ Owner 2026-09-20: *"on list, the first one will always be the celebrant.
 *   for wedding that is the bride and groom."*
 *
 * 🔑 THIS IS NOT A SORT — IT OUTRANKS THE SORT. Importance order already put
 * the couple first, but "importance" is one of seven choices; under Last name,
 * RSVP or Newest the honoree moved like anybody else. So the pin is applied
 * BEFORE the chosen comparator runs and the chosen comparator only ever
 * decides order between two rows that are both un-pinned.
 *
 * ⛔ Being part of the HOST does not pin anybody. A guest carries 'host' as an
 * extra role — a label, not a rank — because at most celebrations the people
 * running it are not the people being celebrated.
 *
 * Lives here, pure and exported, rather than inside the page: the page is a
 * server component, so a guard there could only grep it. This can be executed.
 * See honoree-leads-every-sort.test.ts.
 */
const HONOREE_ORDER: readonly GuestRole[] = ['celebrant', 'bride', 'groom'];

export function honoreeRank(role: GuestRole): number {
  const i = HONOREE_ORDER.indexOf(role);
  return i === -1 ? HONOREE_ORDER.length : i;
}

/** Whether a role is the person a celebration is FOR (never: who runs it). */
export function isHonoreeRole(role: GuestRole): boolean {
  return HONOREE_ORDER.includes(role);
}

// The role-group a guest is sectioned/ranked under = the group of their MOST
// important role (primary or extra). Keeps the importance SORT and the tiered
// guest-list SECTIONS in agreement for multi-role guests (e.g. a Bridesmaid
// who is also a Principal Sponsor ranks + sections by Principal Sponsor).
export function importanceGroupOf(roles: GuestRole[]): RoleGroup | 'guest' {
  return roleGroupOf(mostImportantRole(roles));
}

/** A guest's MOST important role (primary or extra) — what they are sectioned and ranked by. */
export function mostImportantRole(roles: readonly GuestRole[]): GuestRole {
  let best: GuestRole = roles[0] ?? 'guest';
  let bestRank = roleImportanceRank(best);
  for (const r of roles) {
    const rank = roleImportanceRank(r);
    if (rank < bestRank) {
      bestRank = rank;
      best = r;
    }
  }
  return best;
}

/**
 * 👯 THE HONOUR ATTENDANTS — ONE GROUP ON GUESTS › LIST (owner 2026-11-01, DECISION_LOG "GUESTS › LIST: DRAG TO CHANGE
 * ROLE · HONOUR ATTENDANTS GET THEIR OWN GROUP": *"there should be a dedicated group for best woman, best man, maid of
 * honor and matron of honor and man of honor because right now they are on the grooms crew and brides crew"*).
 *
 * A LIST SECTION, not a `RoleGroup`: the role groups also key the Mood Board palette, the dress code and the seating
 * tiers, where the honour attendants still stand with their side (`ROLE_TO_GROUP` above). The List's sections
 * (`guest-roster-view.ts`), its role sort and its section head read this set; it is the same five roles the dress
 * code's honour rows hold (`HONOUR_ROW_OF`, attire-rows.ts — held equal by `the-honour-attendants-are-one-list-group`).
 */
export const HONOUR_ATTENDANT_ROLES: readonly GuestRole[] = ['best_man', 'best_woman', 'maid_of_honor', 'matron_of_honor', 'man_of_honor'];
export const HONOUR_ATTENDANTS_LABEL = 'Honour attendants';
export const isHonourAttendant = (role: GuestRole): boolean => HONOUR_ATTENDANT_ROLES.includes(role);

/**
 * The Guests list's ROLE ORDER — the roster's Role-view sections, top to bottom (moved here from
 * lib/guest-roster-view.ts so the seater reads the very same list: owner 2026-11-02, "tables fill in the Guests list's
 * role order"). 👯 Honour attendants are one section above both crews.
 */
export const ROSTER_ROLE_ORDER: readonly (RoleGroup | 'guest' | 'honour_attendants')[] = [
  'vip_family',
  'muslim_principals',
  'honour_attendants',
  'groomsmen',
  'bridesmaids',
  'principal_sponsors',
  'secondary_sponsors',
  'bearers_flower_girl',
  'officiants',
  'debut_escorts',
  'debut_roses',
  'debut_candles',
  'debut_treasures',
  'godparents',
  'guest',
];

/**
 * 🪑 Where one role sits in the Guests list's role order — lower first: its section (above), then its row order inside
 * the section (`roleImportanceRank`). A role with no section of its own ranks with plain guests, after every section.
 */
export function rosterRoleRank(role: GuestRole): number {
  const bucket = isHonourAttendant(role) ? 'honour_attendants' : roleGroupOf(role);
  const at = ROSTER_ROLE_ORDER.indexOf(bucket as (typeof ROSTER_ROLE_ORDER)[number]);
  return (at < 0 ? ROSTER_ROLE_ORDER.length : at) * 1000 + roleImportanceRank(role);
}

// Tailwind tint per role group. Cream/ink/terracotta-aligned palette.
export const ROLE_GROUP_CHIP: Record<RoleGroup | 'guest', string> = {
  // Deliberately the COUPLE'S tint, not a new one. It is the same standing at
  // a different kind of celebration, and the two can never appear on one list
  // (no role set offers both), so there is nothing for it to be confused with.
  // Every other tint in here is already spoken for, and inventing a tenth to
  // say "principal" a second time is how a palette stops meaning anything.
  honoree: 'bg-danger-100 text-danger-900 ring-1 ring-danger-200',
  couple: 'bg-danger-100 text-danger-900 ring-1 ring-danger-200',
  // VIP family tint — deeper rose to read as kin-of-couple, distinct
  // from the wedding-party terracotta tone.
  vip_family: 'bg-danger-200/70 text-danger-950 ring-1 ring-danger-300',
  wedding_party: 'bg-terracotta/10 text-terracotta-700 ring-1 ring-terracotta/20',
  groomsmen: 'bg-terracotta/10 text-terracotta-700 ring-1 ring-terracotta/20',
  bridesmaids: 'bg-terracotta/10 text-terracotta-700 ring-1 ring-terracotta/20',
  principal_sponsors: 'bg-violet-100 text-violet-800 ring-1 ring-violet-200',
  // Nikah principals — emerald to read as a distinct, honored cluster.
  muslim_principals: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200',
  secondary_sponsors: 'bg-warn-100 text-warn-900 ring-1 ring-warn-200',
  bearers_flower_girl: 'bg-success-100 text-success-800 ring-1 ring-success-200',
  officiants: 'bg-sky-100 text-sky-800 ring-1 ring-sky-200',
  godparents: 'bg-violet-100 text-violet-800 ring-1 ring-violet-200',
  debut_escorts: 'bg-terracotta/10 text-terracotta-700 ring-1 ring-terracotta/20',
  debut_roses: 'bg-danger-100 text-danger-900 ring-1 ring-danger-200',
  debut_candles: 'bg-warn-100 text-warn-900 ring-1 ring-warn-200',
  debut_treasures: 'bg-violet-100 text-violet-800 ring-1 ring-violet-200',
  other_roles: 'bg-ink/10 text-ink/70 ring-1 ring-ink/15',
  guest: 'bg-ink/[0.06] text-ink/60 ring-1 ring-ink/10',
};

/**
 * The same vocabulary as ROLE_GROUP_CHIP, as TEXT rather than a filled capsule.
 *
 * ⚖ Owner 2026-09-20 on the desktop roster: "remove the pill boxes ... so it
 * looks neater". The dense table drops the capsules and keeps the colour on the
 * words; the MOBILE card keeps its chips, because one guest per card is sparse
 * and a chip reads as a label there rather than as texture. Two presentations,
 * one meaning — and both resolve their colour through lib/role-chip-style.ts,
 * so a role can never be one colour on a card and another on a row.
 *
 * These are the FALLBACKS, used only where the couple has not given that role a
 * mood-board colour. A filled palette wins, exactly as it does for the chip.
 */
export const ROLE_GROUP_TEXT: Record<RoleGroup | 'guest', string> = {
  honoree: 'text-danger-900',
  couple: 'text-danger-900',
  vip_family: 'text-danger-950',
  wedding_party: 'text-terracotta-700',
  groomsmen: 'text-terracotta-700',
  bridesmaids: 'text-terracotta-700',
  principal_sponsors: 'text-violet-800',
  muslim_principals: 'text-emerald-800',
  secondary_sponsors: 'text-warn-900',
  bearers_flower_girl: 'text-success-800',
  officiants: 'text-sky-800',
  godparents: 'text-violet-800',
  debut_escorts: 'text-terracotta-700',
  debut_roses: 'text-danger-900',
  debut_candles: 'text-warn-900',
  debut_treasures: 'text-violet-800',
  other_roles: 'text-ink/70',
  guest: 'text-ink/60',
};

// Filter a guest list by selected role-group key (or 'all'). Owner
// directive 2026-05-23 PM removed the social-category filters
// (family/friends/work/school) — those live in the GROUPS section of
// the sidebar (custom guest_groups) rather than as role-based views.
export function filterByRoleGroup<
  T extends { role: GuestRole; extra_roles?: GuestRole[] },
>(guests: T[], view: string | null): T[] {
  if (!view || view === 'all') return guests;
  // multi-role: a guest matches the view if ANY of their roles (primary
  // or extra) maps to it — so filtering "Principal Sponsors" surfaces a
  // Bridesmaid who is also a principal sponsor.
  //
  // 👯 The honour attendants answer ONLY to "Honour attendants" (owner 2026-11-01, asked: yes) — the Groomsmen and
  // Bridesmaids views stop counting the best man / best woman and the maid / matron / man of honor, as the List no
  // longer draws them under the crews. A best man who is also a groomsman is still a groomsman.
  if (view === 'honour_attendants') return guests.filter((g) => [g.role, ...(g.extra_roles ?? [])].some(isHonourAttendant));
  return guests.filter((g) =>
    [g.role, ...(g.extra_roles ?? [])].some((r) => !isHonourAttendant(r) && roleGroupOf(r) === view),
  );
}
