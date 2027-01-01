/**
 * delegate-areas.ts — WHAT a host-delegate may touch, and at what level.
 *
 * 🔑 SPLIT OUT OF `event-moderators.ts` ON PURPOSE (2026-08-06). That module
 * starts with `import 'server-only'`, so nothing in it can be imported by a unit
 * test — the existing tests can only take TYPES from it, which are erased at
 * compile time. The permission RULE was therefore untestable, and it is the one
 * thing here that must never be wrong.
 *
 * That mattered immediately: `resolveAreaLevel` FAILS OPEN at its tail, so
 * adding a new area to the union without an explicit branch silently grants it
 * to every delegate carrying `edit_all`. A test now proves it does not.
 *
 * ⚖ NARROWED 2026-08-25 (owner: the guest list is the host's, "and coordinator
 * (by request)"). That tail is now reachable ONLY by a row carrying no `areas`
 * map.
 *
 * 🛑 AND THE SENTENCE THAT USED TO SIT HERE WAS WRONG. It called a row with no
 * `areas` map "the legacy shape, written before `areas` existed". The couple's
 * own host-invite door MINTS ONE TODAY: `hosts/actions.ts` writes a bare
 * `PERMISSION_TEMPLATES[role]` for every role except the coordinator, and not
 * one of those eighteen templates carries an `areas` key. So "no map" means
 * "invited as a host, never narrowed" — a live shape, not a fossil. The
 * fallback is right for them; the description was not, and the applied
 * migration carries the same wrong sentence where it can no longer be edited. Once a row has
 * an `areas` map it has been answered area by area, and an area missing from
 * it resolves to nothing rather than to a flag the host never set. Measured
 * before the change on the one external planner in production, granted
 * `{ seat_plan: 'view' }`: the fallback was handing them five more areas,
 * the guest list among them.
 *
 * Same posture as `lib/admin/queue-partition.ts`: no imports, so it can be
 * exercised directly rather than by rendering something.
 *
 * ⚠ THIS IS A MIRROR OF `public.moderator_area_level`. The two must agree. Where
 * they differ the database wins at runtime, and the screen has already told the
 * person otherwise — which is worse than either answer alone.
 */

export type DelegateArea =
  | 'guest_list'
  | 'seat_plan'
  | 'schedule'
  | 'vendors'
  | 'invitations'
  | 'mood_board'
  | 'budget'
  | 'payments'
  | 'photos';

export type AreaLevel = 'edit' | 'view' | null;

export type ModeratorPermissions = {
  edit_all: boolean;
  checkout: boolean;
  invite_hosts: boolean;
  remove_hosts: boolean;
  areas?: Partial<Record<DelegateArea, AreaLevel>>;
  /** The parts a host pressed Off, written by the switch alone ({@link withArea}). An empty level says only "not open". */
  hosts_off?: DelegateArea[];
};

export const DELEGATE_AREAS: readonly DelegateArea[] = [
  'guest_list',
  'seat_plan',
  'schedule',
  'vendors',
  'invitations',
  'mood_board',
  'budget',
  'payments',
  'photos',
] as const;

/**
 * The area names a person reads (owner 2026-10-03, "People with access"):
 * Guest list · Seat plan · The Day (schedule + emcee script + songs) ·
 * Suppliers · Event Hub · Mood Board (its photos) · Budget · Payments ·
 * Photos. The KEYS are the database's and never change.
 *
 * 💸 "Budget & payments" SPLIT IN TWO (owner 2026-11-21, DECISION_LOG "A BOOKED COORDINATOR OPENS EVERYTHING EXCEPT
 * MEDIA FILES AND PAYMENTS" · "COORDINATOR: DUE PAYMENTS VIEWABLE + 'REMIND THE HOSTS', NOT LOGGABLE"): Budget is the
 * plan (View at most, locked D1); Payments is what is due — View at most, and View means SEE what is due and remind
 * the hosts. Nobody but a host ever logs or pays (`coordinatorMoneyScopeAllowed`).
 */
export const DELEGATE_AREA_LABEL: Readonly<Record<DelegateArea, string>> = {
  // 🏷 ONE SET OF NAMES (controller call (6), 21 Nov 2026): the hosts' dashboard tab names, everywhere.
  guest_list: 'Guests',
  seat_plan: 'Seats',
  schedule: 'Schedule',
  vendors: 'Suppliers',
  invitations: 'Hub',
  mood_board: 'Mood Board',
  budget: 'Budget',
  payments: 'Payments',
  photos: 'Memories',
};

/**
 * What each area lets a helper do — the ⓘ beside the area's name in Event
 * Details › Event access (owner 2026-10-07: *"Guestlist (i) toggle"*). Plain
 * words for what the area's readers and writers already gate.
 */
export const DELEGATE_AREA_DOES: Readonly<Record<DelegateArea, string>> = {
  guest_list: 'Add and change guests, and follow up on replies.',
  seat_plan: 'Arrange tables and seats. Publishing the plan stays with you.',
  schedule: 'The schedule of the day, the emcee script and the songs.',
  vendors: 'Your suppliers — their details, milestones and status.',
  invitations: 'Your Event Hub — what your guests see.',
  mood_board: 'Add, replace, move and remove the board’s photos. The palette and the dress code stay with you.',
  budget: 'Each supplier’s price, what’s paid and what’s still to pay, while Suppliers is open to them too. They can look, never change it.',
  payments: 'What is due to your suppliers, to remind you. Never logs or pays.',
  photos: 'The event’s photos. View at most.',
};

/** The three words of an area's dropdown (owner 2026-10-03: "Edit · View · Off"). */
export const AREA_LEVEL_WORD: Readonly<Record<'edit' | 'view' | 'off', string>> = {
  edit: 'Edit',
  view: 'View',
  off: 'Off',
};

/** A part nobody opened and no host pressed Off (`hosts_off`). Closed like Off — but nobody said Off. */
export const AREA_UNSET_WORD = 'Not set';

export function areaIsUnset(permissions: ModeratorPermissions | null | undefined, area: DelegateArea): boolean {
  return Boolean(permissions) && resolveAreaLevel(permissions, area) === null && !permissions!.hosts_off?.includes(area);
}

export type AreaChoice = 'edit' | 'view' | 'off';

/**
 * WHAT A HOST MAY SET EACH AREA TO — only the levels something already
 * ENFORCES, so a dropdown never offers a choice the app would ignore.
 *
 *   · Guest list · Seat plan · The Day · Suppliers → Edit · View · Off. Their
 *     writes ask `moderator_area_level(…) = 'edit'` and their reads ask
 *     `IS NOT NULL` (the reads of the last three since 20271262573732).
 *   · Budget & payments → View · Off. Edit is never offered (locked D1).
 *   · Photos → View · Off. The guests' likenesses; deleting them was never
 *     decided (owner 2026-08-06: "only upon approval").
 *   · Mood Board → Edit · View (owner 2026-10-30: *"Only the host and whoever
 *     supplier they give access to and not all"* · *"The rest can view but not
 *     edit"*). Edit lets the person add, replace, move and remove the board's
 *     PHOTOS — the write policies on `event_inspiration_assets` ask
 *     `current_moderator_area_levels('mood_board') … = 'edit'` (migration
 *     20271297714074) and the actions ask `can_change_mood_board_photos` first.
 *     No Off: every delegate READS the board whatever the area says, so an Off
 *     would be a switch wired to nothing. The palette, theme and dress code
 *     stay the hosts' (`couple_can_update_event` does not move).
 *   · Event Hub → null: NOT SETTABLE YET. Nothing anywhere asks the database
 *     for this area — the Maker saves for the hosts alone, and every delegate
 *     can open it. A dropdown there would be a switch wired to nothing, so the
 *     row shows what is true ({@link FIXED_AREA_LEVEL}) until its gate is built.
 */
export function areaChoices(area: DelegateArea): readonly AreaChoice[] | null {
  switch (area) {
    case 'guest_list':
    case 'seat_plan':
    case 'schedule':
    case 'vendors':
      return ['edit', 'view', 'off'];
    case 'mood_board':
      return ['edit', 'view'];
    case 'budget':
    case 'payments':
    case 'photos':
      return ['view', 'off'];
    case 'invitations':
      return null;
  }
}

/** Who holds the seat, for what a host may set on it. */
export type SeatHolder = 'coordinator' | 'helper' | 'supplier';

/**
 * WHAT A HOST MAY SET ON THIS SEAT. {@link areaChoices}, and Off for the Hub and the Mood Board on a helper's or a
 * supplier's seat: the rows behind the two ask `seat_closed_event_ids` (migration 20271403608614). A coordinator's one
 * switch keeps both at View ({@link COORDINATOR_OFF_AREAS}).
 */
export function seatAreaChoices(area: DelegateArea, holder: SeatHolder): readonly AreaChoice[] | null {
  if (holder === 'coordinator') return areaChoices(area);
  if (area === 'invitations') return ['view', 'off'];
  if (area === 'mood_board') return ['edit', 'view', 'off'];
  return areaChoices(area);
}

/**
 * A HOST PRESSED OFF on this part. An empty level is not enough: other writes save one too, for a part nobody answered.
 * The database asks the same two things (`seat_closed_event_ids`, migration 20271403608614).
 */
export function areaIsSavedOff(perms: ModeratorPermissions | null | undefined, area: DelegateArea): boolean {
  return Boolean(perms?.hosts_off?.includes(area)) && !perms!.areas?.[area];
}

/** The hosts pressed Off on EVERY part: what belongs to no part (the to-do list, the papers) is closed too (20271407312786). */
export function everyPartIsSavedOff(perms: ModeratorPermissions | null | undefined): boolean {
  return DELEGATE_AREAS.every((area) => areaIsSavedOff(perms, area));
}

/** What an area the host cannot set yet actually gives every delegate. */
export const FIXED_AREA_LEVEL: Readonly<Partial<Record<DelegateArea, AreaChoice>>> = {
  invitations: 'view',
};

/** An AreaLevel as the dropdown's key ('off' for null). */
export function choiceOfLevel(level: AreaLevel): AreaChoice {
  return level ?? 'off';
}

/** The dropdown's key back to what `permissions_json.areas` stores. */
export function levelOfChoice(choice: AreaChoice): AreaLevel {
  return choice === 'off' ? null : choice;
}

// 🧭 THE BOOKED COORDINATOR'S GRANT (owner 2026-11-21, DECISION_LOG "BOOKED COORDINATOR — WHAT THEY MAY EDIT VS
// ONLY VIEW" · "COORDINATOR: DUE PAYMENTS VIEWABLE" · "THEIR WHOLE DASHBOARD MINUS THE MEMORIES"): the hosts' own
// dashboard, every planning part at Edit — Guests · Seats · Schedule (March lives in it) · Suppliers (find, recommend,
// shortlist — never book or pay) · Event Hub · Mood Board (controller call (1), 21 Nov) — Budget and Payments at View
// (locked D1; due payments with "Remind the hosts", never Log or Pay), Memories (`photos`) closed: "The hosts keep this".
// Written on booking, automatically (`autoInviteCoordinator`); the hosts' ONE switch takes it to
// `COORDINATOR_OFF_AREAS` and back. Seat-plan publish + first invitation deploy remain couple-confirmed regardless (DB
// trigger + locked D4).
export const COORDINATOR_AREAS: Readonly<Record<DelegateArea, AreaLevel>> = {
  guest_list: 'edit',
  seat_plan: 'edit',
  schedule: 'edit',
  vendors: 'edit',
  invitations: 'edit',
  mood_board: 'edit',
  budget: 'view',
  payments: 'view',
  // Memories are the hosts' (owner 2026-11-21: *"the only part they do not have access to is the media files"*). An
  // explicit null, so the intent is visible rather than inferred from absence.
  photos: null,
};

/**
 * The hosts' ONE switch, Off (owner 2026-10-07: *"Off only provides them the initial information they received"*):
 * every area a host can set at its lowest — Off where it has one, View where it has none (Mood Board: every delegate
 * reads the board). Event Hub is not settable and stays what every delegate has. The migration that retires
 * Limited · Full (20271356900000-series, `the_booked_coordinator_is_automatic`) writes exactly this map for a seat the
 * hosts had answered "Limited" — the safe direction: it never hands over more than the hosts chose.
 */
export const COORDINATOR_OFF_AREAS: Readonly<Record<DelegateArea, AreaLevel>> = {
  guest_list: null,
  seat_plan: null,
  schedule: null,
  vendors: null,
  invitations: 'view',
  mood_board: 'view',
  budget: null,
  payments: null,
  photos: null,
};

/**
 * WHAT THIS ROW HOLDS RIGHT NOW — written out in full when it has no `areas` map; a map it has is kept as it stands.
 *
 * 🚨 THIS EXISTS BECAUSE A GRANT BUTTON BECAME A WITHDRAWAL ON 2026-08-25.
 * Four call sites edit one area of an existing grant by spreading
 * `{ ...(perms.areas ?? {}) }` and setting a single key. On a row that had NO
 * `areas` map that writes a map containing exactly ONE area — and since the
 * narrowing landed the same day, every area missing from a map now resolves to
 * nothing. So the couple pressing "Allow event photos" on a ninong's row, or on
 * their own partner's, silently took away the guest list, the seat plan, the
 * schedule, the suppliers, the invitations and the mood board. Before the
 * narrowing that write was harmless, which is exactly why nobody re-read it.
 *
 * 🔑 THE FIX IS TO MATERIALISE, NOT TO EXEMPT. Widening the resolver back would
 * undo the owner's ruling. Instead, before changing one area, write down what
 * the row already resolves to for ALL of them — the answer is identical to what
 * they hold today, so nothing changes hands — and then change the one line. An
 * implicit grant becomes an explicit one, and the map stops being a cliff.
 *
 * ⚖ IT FREEZES THE ROW AGAINST FUTURE AREAS, AND THAT IS THE SAFE DIRECTION. A
 * new area added later will not be inherited by a materialised row. `photos`
 * shipped exactly that way, deliberately fail-closed, for the same reason.
 */
export function materializeAreas(
  perms: ModeratorPermissions,
): Partial<Record<DelegateArea, AreaLevel>> {
  // A row that already has a map keeps it: a part nobody named stays unnamed, so "not set" is never saved as an answer.
  if (perms.areas) return { ...perms.areas };
  const out: Partial<Record<DelegateArea, AreaLevel>> = {};
  for (const area of DELEGATE_AREAS) out[area] = resolveAreaLevel(perms, area);
  return out;
}

/**
 * Change ONE area of a grant without disturbing the others: the hosts' switch. Off is also named in `hosts_off`.
 *
 * The only safe way to edit an `areas` map, and the reason it is a function
 * rather than a spread at four call sites: the four had drifted into the same
 * one-line shape and all four were wrong in the same way.
 */
export function withArea(
  perms: ModeratorPermissions,
  area: DelegateArea,
  level: AreaLevel,
): ModeratorPermissions {
  const { hosts_off: before = [], ...rest } = perms;
  const off = before.filter((a) => a !== area);
  if (!level) off.push(area);
  return { ...rest, areas: { ...materializeAreas(perms), [area]: level }, ...(off.length ? { hosts_off: off } : {}) };
}

/** The role a supplier's seat is written with (the access answer, the claim approval, the couple's planner invite). */
export const SUPPLIER_SEAT_ROLE = 'wedding_planner_external';

/**
 * ✋ A SUPPLIER WHO SEES AND PROPOSES, NEVER WRITES (owner 8 Nov 2026: *"any supplier that is not a coordinator still
 * has to request a host or coordinator to accept the change"*). TS mirror of the cap inside
 * `public.moderator_area_level` (migration 20271329978605): the seat is a supplier's seat
 * ({@link SUPPLIER_SEAT_ROLE}) AND its holder is booked on the event AND is not the booked coordinator
 * (`isBookedCoordinator`, lib/coordinator-trade.ts). A seat held by somebody who is not a booked supplier — the
 * couple's own planner, a co-host — is the hosts' own delegate and is never capped.
 */
export function supplierProposesOnly(seat: {
  roleSubtype: string | null | undefined;
  bookedSupplier: boolean;
  bookedCoordinator: boolean;
  /** A host of the event (a couple member) is never capped — even with their own shop booked on their own event. */
  isHost?: boolean;
}): boolean {
  return seat.roleSubtype === SUPPLIER_SEAT_ROLE && seat.bookedSupplier && !seat.bookedCoordinator && seat.isHost !== true;
}

/**
 * What a seat REALLY gives on one area: {@link resolveAreaLevel}, then the supplier cap — 'edit' becomes 'view' for a
 * supplier who proposes. Mirrors `moderator_area_level` exactly; where they differ the database wins.
 */
export function seatAreaLevel(
  perms: ModeratorPermissions | null | undefined,
  area: DelegateArea,
  proposesOnly: boolean,
): AreaLevel {
  const level = resolveAreaLevel(perms, area);
  // 🔒 THE CAP (controller call (3), 21 Nov 2026): a supplier never opens Payments or Memories (`photos`), whatever the
  // seat says — the supplier branch of `moderator_area_level` (migration 20271357741892).
  if (proposesOnly && (area === 'payments' || area === 'photos')) return null;
  return proposesOnly && level === 'edit' ? 'view' : level;
}

/**
 * TS mirror of public.moderator_area_level (migration 20261129000000).
 * areas[k] wins when the key is present; legacy flags fall back. Budget
 * never exceeds 'view' in V1 (locked D1).
 */
export function resolveAreaLevel(
  perms: ModeratorPermissions | null | undefined,
  area: DelegateArea,
): AreaLevel {
  if (!perms) return null;
  if (perms.areas && area in perms.areas) {
    return perms.areas[area] ?? null;
  }
  // 🔑 AN `areas` MAP THAT DOES NOT NAME THIS AREA IS A NO, NOT A GAP.
  // The host answers a coordinator's request line by line, and every grant
  // written since that door opened carries an `areas` map. An area missing
  // from it is a line the host did not grant — inheriting it from a legacy
  // flag hands over exactly what they withheld. Measured on the one external
  // planner live in production, granted `{ seat_plan: 'view' }` and nothing
  // else: the fallback below was also giving them the guest list, the
  // schedule, the suppliers and the invitations.
  //
  // ⚠ ONLY rows carrying NO `areas` map at all keep the fallback — those are
  // the couple's own host rows, written before `areas` existed. Removing it
  // for them would lock a groom out of his own wedding.
  if (perms.areas) return null;
  if (area === 'budget') return perms.checkout ? 'view' : null;
  // 💸 Payments is new (2026-11-21) and nothing in the database asks for it on a row with no map — the SQL twin's
  // `ELSE NULL`. Closed, never inherited from `edit_all`.
  if (area === 'payments') return null;
  if (area === 'mood_board') return 'view';
  // 🚨 NON-OPTIONAL. The tail below still FAILS OPEN — but only now for a row
  // with NO `areas` map at all (the couple's own host rows), because the guard
  // above returns for every row that has one. Any delegate with `edit_all` and
  // no `areas` key gets 'edit'. Adding 'photos' to the union without this line would have
  // silently handed the couple's guest photos to every existing delegate —
  // including the accepted planner row live in production right now — with no
  // approval, no migration and nothing on screen to show it happened.
  //
  // The SQL twin (`public.moderator_area_level`) already fails CLOSED here: its
  // `ELSE NULL` covers any area not named in its explicit list. This restores
  // the mirror. The two must agree, or the database refuses a read the UI has
  // already told the coordinator they can make.
  if (area === 'photos') return null;
  return perms.edit_all ? 'edit' : 'view';
}

/**
 * 🔀 THE HOSTS' ONE SWITCH IS OFF (owner 7 Oct 2026: "Off only provides them the initial information they received") —
 * a coordinator's seat with an `areas` map that opens nothing past a look at the Hub and the Mood Board. A seat with no
 * map, or with any other part open, is not Off. The mirror of `public.switched_off_event_ids` (20271403615161), which
 * decides; this only says it on the screens.
 */
export function coordinatorSwitchedOff(permissions: ModeratorPermissions | null): boolean {
  const areas = permissions?.areas;
  if (!areas) return false;
  // The switch has no line for the Hub, so with the four planning parts saved Off a saved Hub Edit waits too.
  const planningSaved = (['guest_list', 'seat_plan', 'schedule', 'vendors'] as const).every((a) => a in areas);
  return Object.entries(areas).every(
    ([area, level]) => !level || (level !== 'edit' && (area === 'invitations' || area === 'mood_board')) || (area === 'invitations' && planningSaved),
  );
}

// Role subtypes that grant "primary host" status — equivalent to the
// legacy member_type='couple' for plan-ownership purposes. Excludes
// viewer / family_helper / ninong / ninang / maid_of_honor / man_of_honor / best_man /
// best_woman —
// those roles can co-plan but aren't the canonical event-owner host.
// Per iteration 0048 spec § Permission templates, only these subtypes
// default to full edit+checkout permissions.
// Also who runs the day and speaks to everybody (`mayAdvance`, `resolveBroadcastAuthority`): any other seat with Edit on
// the Schedule changes the schedule itself.
export const PRIMARY_HOST_ROLE_SUBTYPES = [
  'bride',
  'groom',
  'partner1',
  'partner2',
  'parent_of_bride',
  'parent_of_groom',
  'wedding_planner_external',
] as const;
