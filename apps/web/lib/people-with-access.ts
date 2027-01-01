/**
 * people-with-access.ts — WHO CAN OPEN THIS EVENT, AND WHAT EACH OF THEM CAN
 * DO IN EACH AREA, as one pure function.
 *
 * ⚖ Owner 2026-10-03 (DECISION_LOG, Sunday plan "PEOPLE WITH ACCESS"): access
 * is set PER PERSON, PER AREA, as Edit · View · Off (one dropdown per area). It
 * lives in Event Details as "People with access", one row per person — the
 * co-hosts, the coordinator, the helpers and each booked supplier. A
 * delegate's access ends 7 days after the event; the hosts' never does.
 *
 * 🔑 NOTHING HERE IS A SECOND SOURCE OF TRUTH. Every level is
 * `resolveAreaLevel` (the TS mirror of `public.moderator_area_level`) over the
 * seat's own `permissions_json`; every co-host / helper word is
 * `guestAccessState` (the guest list's own rule); the window is
 * `delegate-access-window`. This module only arranges them into rows, so the
 * section and the readers that enforce it can never disagree.
 *
 * No I/O: the reads are `people-with-access.server.ts`.
 */
import {
  COORDINATOR_AREAS,
  DELEGATE_AREAS,
  DELEGATE_AREA_LABEL,
  FIXED_AREA_LEVEL,
  areaChoices,
  areaIsSavedOff,
  choiceOfLevel,
  areaIsUnset,
  resolveAreaLevel,
  seatAreaChoices,
  type AreaChoice,
  type DelegateArea,
  type ModeratorPermissions,
  coordinatorSwitchedOff,
} from './delegate-areas';
import { SUPPLIER_SEAT_ROLE, type SupplierSeat, type SupplierSeatKind } from './supplier-seat';
import { SUPPORT_SEAT_LABEL } from './admin-help/view-as';
import { delegateAccessHasExpired, delegateAccessLastDay } from './delegate-access-window';
import { ACCESS_LEVEL_LABEL, CREATOR_WORD, guestAccessState, seatIsFullCohost, type GuestAccessState } from './guest-access';

/** The hired planner's seat kind (`lib/planner-seats.ts` PLANNER_SEAT_ROLE). */
const PLANNER_ROLE = 'wedding_planner_external';

export { PEOPLE_WITH_ACCESS_ANCHOR, peopleWithAccessHref } from './people-with-access-href';

export type SeatInput = {
  moderatorId: string;
  userId: string | null;
  guestId: string | null;
  roleSubtype: string;
  displayLabel: string | null;
  invitationEmail: string | null;
  invitationToken: string | null;
  invitationExpiresAt: string | null;
  permissions: ModeratorPermissions | null;
  /** 🔗 A waiting helper's live link and its last day, for the hosts' eyes (`readHelperLinks`). */
  link?: { href: string; until: string } | null;
};

/** A `couple` member of the event (a host). */
export type HostInput = { userId: string; name: string; isCreator: boolean };

/** The guest row a seat points at (its name and role decide the Access line). */
export type SeatGuestInput = {
  guestId: string;
  name: string;
  firstName: string;
  role: string;
  /** Their answer to the invitation (`guests.rsvp_status`). Absent = not read. */
  reply?: string | null;
};

export type SupplierInput = { vendorId: string; name: string; categoryLabel: string; isPlanner: boolean; shopId?: string | null };

export type PersonKind = 'co_host' | 'coordinator' | 'helper' | 'supplier';

export type AreaCell = {
  area: DelegateArea;
  label: string;
  /** What this person holds in the area now. */
  choice: AreaChoice;
  /** No host has answered this part: closed, and shown as "Not set" — never as an Off somebody chose. */
  unset?: boolean;
  /** What the host may set it to — null: not settable yet (shown as a word). */
  choices: readonly AreaChoice[] | null;
};

export type PersonRow = {
  key: string;
  kind: PersonKind;
  name: string;
  /** Co-host · Coordinator · Limited helper · the supplier's category. */
  roleWord: string;
  moderatorId: string | null;
  guestId: string | null;
  /** For a seat reached from the guest list: the Access line's own state
   *  (drives the Co-host · Helper · No access dropdown). Null otherwise. */
  access: GuestAccessState | null;
  /** Joined and live (a waiting seat is false). */
  live: boolean;
  /** Why this seat waits though the person has joined ({@link seatWaitsLine}): the seat they hold here, or a removal after it. */
  waitsBehind?: 'coordinator' | 'supplier' | 'helper' | 'removal' | null;
  /** A seat given from the guest list and not joined yet: what is still to do ({@link seatJoinsLine}). */
  joinsHow?: 'save' | 'say_yes' | null;
  /** 🔗 The link a waiting helper joins by. Null = none is running; absent = this seat takes none. */
  link?: { href: string; until: string } | null;
  /** The account a helper from the guest list joined with, so a wrong one is seen at once. */
  joinedAs?: string | null;
  /** One cell per area for a delegate; null for a co-host (every area, Edit)
   *  and for a supplier (their booking decides — not set here yet). */
  areas: AreaCell[] | null;
  /** A delegate's last day of access (`YYYY-MM-DD`), or null. */
  lastDay: string | null;
  /** The window has closed — they can open nothing now. */
  ended: boolean;
  /** This row is the person looking at the page. */
  isViewer: boolean;
  /** A booked planner nobody has invited to plan yet. */
  canInviteAsCoordinator: boolean;
  vendorId: string | null;
  /** 🧩 A supplier's seat, open to some parts only (`supplier_seats`) — the row's role and its note say so. */
  supplierSeat?: SupplierSeatKind | null;
  /**
   * 🪪 What this helper asked the hosts for in the last week ("Ask the hosts", owner 2026-10-31) — the parts and when
   * the latest ask went, read from the viewer's own `access_more_asked` notices (`asksBySeat`). Absent = none.
   */
  asked?: { areas: DelegateArea[]; at: string } | null;
};

export type EventWindowInput = {
  eventDate: string | null;
  eventEndDate: string | null;
  precision: string | null;
};

/** One delegate's cells, area by area, from their own grant. */
export function areaCells(permissions: ModeratorPermissions | null): AreaCell[] {
  return DELEGATE_AREAS.map((area) => {
    const choices = areaChoices(area);
    let choice: AreaChoice;
    if (choices === null) {
      choice = FIXED_AREA_LEVEL[area] ?? 'view';
    } else {
      choice = choiceOfLevel(resolveAreaLevel(permissions, area));
      // A stored level the host cannot pick (budget 'edit' — never written,
      // locked D1) is shown as the highest level the dropdown offers, which is
      // what the readers treat it as (`IN ('view','edit')`).
      if (!choices.includes(choice)) choice = choices.includes('view') ? 'view' : choices[0]!;
    }
    const unset = choice === 'off' && areaIsUnset(permissions, area);
    return { area, label: DELEGATE_AREA_LABEL[area], choice, choices, ...(unset ? { unset } : {}) };
  });
}

/**
 * A supplier's seat: the parts it can hold at all. `moderator_area_level` opens it neither Payments nor Memories, and
 * the Hub and the Mood Board are closed to it until the hosts open them. A booked supplier proposes changes, so Edit is not offered: a saved Edit
 * opens the part to look at (the database's own cap), and reads as View.
 */
export function supplierCells(permissions: ModeratorPermissions | null, kind: SupplierSeatKind): AreaCell[] {
  return areaCells(permissions).filter((c) =>
    c.area === 'invitations'
      ? kind === 'supplier' || resolveAreaLevel(permissions, 'invitations') !== null
      : kind === 'coordination' || (c.area !== 'payments' && c.area !== 'photos'),
  // Closed until the hosts open it: a part nobody opened reads Off here, never "Not set".
  ).map(({ unset: _unset, ...c }) =>
    kind === 'supplier'
      ? {
          ...c,
          choice: resolveAreaLevel(permissions, c.area) === null ? 'off' : 'view',
          choices: (seatAreaChoices(c.area, 'supplier') ?? []).filter((x) => x !== 'edit'),
        }
      : c,
  );
}

/** A helper's seat: Off closes the Hub and the Mood Board too, once a host saves it. A part nobody set stays open to look at. */
export function helperCells(permissions: ModeratorPermissions | null): AreaCell[] {
  return areaCells(permissions).map((c) => ({
    ...c,
    choice: areaIsSavedOff(permissions, c.area) ? 'off' : c.choice,
    choices: seatAreaChoices(c.area, 'helper'),
  }));
}

/** What a seat opens, in one line: read by the hosts where they send the link, and by the helper before saying yes. */
export function areasOpenLine(cells: readonly AreaCell[], who: 'You' | 'They'): string {
  const open = cells.filter((c) => c.choice !== 'off').map((c) => c.label);
  const change = cells.filter((c) => c.choice === 'edit').map((c) => c.label);
  if (open.length === 0) return `${who} can’t see any part yet.`;
  return `${who} can see: ${open.join(', ')}.${change.length > 0 ? ` ${who} can change: ${change.join(', ')}.` : ''}`;
}

function seatName(seat: SeatInput, guest: SeatGuestInput | undefined, userNames: ReadonlyMap<string, string>): string {
  // 👁 A Setnayan support "View as host" seat (lib/admin-help/view-as.ts) reads as support, never as the admin's own
  // name dressed as one of the hosts' helpers — the hosts were emailed that support is looking, and this is that line.
  if (seat.roleSubtype === 'viewer' && seat.displayLabel === SUPPORT_SEAT_LABEL) return SUPPORT_SEAT_LABEL;
  return (
    guest?.name ||
    (seat.userId ? userNames.get(seat.userId) : undefined) ||
    seat.displayLabel ||
    seat.invitationEmail ||
    'Someone'
  );
}

/** What the hosts read on a seat that waits behind another one the same person holds. */
export function seatWaitsLine(row: Pick<PersonRow, 'name' | 'waitsBehind'>): string | null {
  if (!row.waitsBehind) return null;
  if (row.waitsBehind === 'removal') return `Waiting: ${row.name}’s access was removed after this was given. To give it, choose None, then add them again.`;
  if (row.waitsBehind === 'helper') return `Waiting: ${row.name} is already a limited helper here. Set what they can open on that row.`;
  const held = row.waitsBehind === 'supplier' ? 'a supplier’s' : 'the coordinator’s';
  return `Waiting: ${row.name} already has ${held} access here, and each person has one. To change it, remove both, then add them again.`;
}

/**
 * 🚪 HOW A PERSON FROM THE GUEST LIST GETS IN (walk, 1 Jan 2027: "waiting to join", and nothing said how). The database opens the seat
 * once they said yes AND the invitation is saved to an account; before the Invitation is out there is no yes to say.
 */
function joinsHow(live: boolean, guest: SeatGuestInput | undefined): PersonRow['joinsHow'] {
  if (live || !guest || guest.reply === undefined) return null;
  return guest.reply === 'attending' ? 'save' : 'say_yes';
}

/** The line under "waiting to join", a helper's link named first. Null = nothing to say. */
export function seatJoinsLine(row: Pick<PersonRow, 'name' | 'waitsBehind' | 'joinsHow' | 'link'>): string | null {
  if (row.waitsBehind || !row.joinsHow) return null;
  const link = row.link !== undefined;
  if (row.joinsHow === 'save')
    return link
      ? `${row.name} said yes, and gets in with a link you send them, or once they save your invitation to their account.`
      : `${row.name} said yes. They get in once they save your invitation to their account.`;
  const yes = 'once they say yes to your invitation and save it to their account, after your Invitation goes out';
  return link ? `${row.name} gets in with a link you send them, or ${yes}.` : `${row.name} gets in ${yes}.`;
}

/**
 * Every person with access to the event, in the order the section draws them:
 * co-hosts · coordinators · helpers · booked suppliers.
 */
export function buildPeopleWithAccess(input: {
  hosts: readonly HostInput[];
  seats: readonly SeatInput[];
  seatGuests: ReadonlyMap<string, SeatGuestInput>;
  userNames: ReadonlyMap<string, string>;
  suppliers: readonly SupplierInput[];
  window: EventWindowInput;
  viewerUserId: string;
  now: Date;
  /** Whose seats are a supplier's (`readSupplierSeats`). Absent = nobody's. */
  supplierSeats?: ReadonlyMap<string, SupplierSeat>;
  /** The name and email of each account (`joinedAs`). Absent = not said. */
  userAccounts?: ReadonlyMap<string, string>;
  /** The account behind a guest row whose seat is waiting. Absent = nobody has joined. */
  guestUsers?: ReadonlyMap<string, string>;
  /** Waiting seats the hosts gave before they removed the same person's access: the removal is the later word. */
  givenBeforeRemoval?: ReadonlySet<string>;
}): PersonRow[] {
  const { hosts, seats, seatGuests, userNames, suppliers, window: w, viewerUserId, now } = input;
  const used = new Set<string>();
  const rows: PersonRow[] = [];
  const delegateWindow = { isCouple: false, eventDate: w.eventDate, eventEndDate: w.eventEndDate, precision: w.precision };
  const lastDay = delegateAccessLastDay(delegateWindow);
  const ended = delegateAccessHasExpired({ ...delegateWindow, now });

  // ── Co-hosts: every `couple` member, plus a co-host seat still waiting ────
  for (const h of hosts) {
    const seat = seats.find((s) => s.userId === h.userId && seatIsFullCohost(s.roleSubtype));
    if (seat) used.add(seat.moderatorId);
    const guest = seat?.guestId ? seatGuests.get(seat.guestId) : undefined;
    rows.push({
      key: `host:${h.userId}`,
      kind: 'co_host',
      name: h.name,
      // The creator is the Host; everyone else here is a Co-host (owner 2026-10-04).
      roleWord: h.isCreator ? CREATOR_WORD : 'Co-host',
      moderatorId: seat?.moderatorId ?? null,
      guestId: guest?.guestId ?? null,
      access:
        h.isCreator
          ? { level: 'co_host', live: true, lock: 'creator' }
          : guest && seat
            ? guestAccessState({
                seat: { role_subtype: seat.roleSubtype, user_id: seat.userId, removed_at: null },
                guestRole: guest.role,
                isCreator: false,
              })
            : null,
      live: true,
      areas: null,
      lastDay: null,
      ended: false,
      isViewer: h.userId === viewerUserId,
      canInviteAsCoordinator: false,
      vendorId: null,
    });
  }

  /** The seat this waiting one stands behind: the database keeps a live coordinator's or supplier's seat as it is. */
  const waitsBehind = (seat: SeatInput): PersonRow['waitsBehind'] => {
    const uid = !seat.userId && seat.guestId ? input.guestUsers?.get(seat.guestId) : undefined;
    const held = uid ? seats.find((s) => s.userId === uid)?.roleSubtype : undefined;
    if (!uid) return null;
    if (!held) return input.givenBeforeRemoval?.has(seat.moderatorId) ? 'removal' : null;
    if (seatIsFullCohost(held)) return null;
    // A co-host pick goes over a helper's seat once they are coming: that one only waits to join.
    if (held !== PLANNER_ROLE) return seatIsFullCohost(seat.roleSubtype) ? null : 'helper';
    return input.supplierSeats?.get(uid)?.kind === 'supplier' ? 'supplier' : 'coordinator';
  };
  const coordinators: PersonRow[] = [];
  const helpers: PersonRow[] = [];
  /** The suppliers opened a part, by shop — each becomes that shop's row below. */
  const opened = new Map<string, PersonRow>();
  for (const seat of seats) {
    if (used.has(seat.moderatorId)) continue;
    const guest = seat.guestId ? seatGuests.get(seat.guestId) : undefined;
    const name = seatName(seat, guest, userNames);
    const live = Boolean(seat.userId);
    if (seatIsFullCohost(seat.roleSubtype)) {
      // A co-host chosen from the guest list who has not joined yet.
      rows.push({
        key: `seat:${seat.moderatorId}`,
        kind: 'co_host',
        name,
        roleWord: 'Co-host',
        moderatorId: seat.moderatorId,
        guestId: guest?.guestId ?? null,
        access: guest
          ? guestAccessState({
              seat: { role_subtype: seat.roleSubtype, user_id: seat.userId, removed_at: null },
              guestRole: guest.role,
              isCreator: false,
            })
          : null,
        live,
        waitsBehind: waitsBehind(seat),
        joinsHow: joinsHow(live, guest),
        areas: null,
        lastDay: null,
        ended: false,
        isViewer: seat.userId === viewerUserId,
        canInviteAsCoordinator: false,
        vendorId: null,
      });
      continue;
    }
    if (seat.roleSubtype === PLANNER_ROLE) {
      // A planner invite nobody accepted is shown only while its link works.
      if (!live) {
        const expired =
          !seat.invitationToken ||
          (seat.invitationExpiresAt != null && new Date(seat.invitationExpiresAt).getTime() <= now.getTime());
        if (expired) continue;
      }
      // 🧩 A supplier who was opened a part is that supplier's row with its parts, never a coordinator with the switch.
      const held = (seat.userId && input.supplierSeats?.get(seat.userId)) || null;
      if (held?.kind === 'supplier') {
        opened.set(held.vendorProfileId, {
          key: `seat:${seat.moderatorId}`,
          kind: 'supplier',
          supplierSeat: 'supplier',
          name: held.shopName ?? name,
          roleWord: SUPPLIER_SEAT_ROLE.supplier,
          moderatorId: seat.moderatorId,
          guestId: null,
          access: null,
          live,
          areas: supplierCells(seat.permissions, 'supplier'),
          lastDay,
          ended,
          isViewer: seat.userId === viewerUserId,
          canInviteAsCoordinator: false,
          vendorId: null,
        });
        continue;
      }
      coordinators.push({
        key: `seat:${seat.moderatorId}`,
        kind: 'coordinator',
        supplierSeat: held?.kind ?? null,
        name: held?.shopName ?? name,
        roleWord: held ? SUPPLIER_SEAT_ROLE[held.kind] : 'Coordinator',
        moderatorId: seat.moderatorId,
        guestId: null,
        access: null,
        live,
        areas: held ? supplierCells(seat.permissions, held.kind) : areaCells(seat.permissions),
        lastDay,
        ended,
        isViewer: seat.userId === viewerUserId,
        canInviteAsCoordinator: false,
        vendorId: null,
      });
      continue;
    }
    helpers.push({
      key: `seat:${seat.moderatorId}`,
      kind: 'helper',
      name,
      roleWord: ACCESS_LEVEL_LABEL.limited_helper,
      moderatorId: seat.moderatorId,
      guestId: guest?.guestId ?? null,
      access: guest
        ? guestAccessState({
            seat: { role_subtype: seat.roleSubtype, user_id: seat.userId, removed_at: null },
            guestRole: guest.role,
            isCreator: false,
          })
        : null,
      live,
      waitsBehind: waitsBehind(seat),
      joinsHow: joinsHow(live, guest),
      ...(guest && !live && !ended && !waitsBehind(seat) ? { link: seat.link ?? null } : {}),
      joinedAs: guest && seat.userId ? (input.userAccounts?.get(seat.userId) ?? null) : null,
      areas: helperCells(seat.permissions),
      lastDay,
      ended,
      isViewer: seat.userId === viewerUserId,
      canInviteAsCoordinator: false,
      vendorId: null,
    });
  }
  rows.push(...coordinators, ...helpers);

  const anyPlannerSeat = coordinators.length > 0;
  for (const s of suppliers) {
    const seat = s.shopId ? opened.get(s.shopId) : undefined;
    if (seat && s.shopId) {
      opened.delete(s.shopId);
      rows.push({ ...seat, name: s.name, roleWord: s.categoryLabel, vendorId: s.vendorId });
      continue;
    }
    rows.push({
      key: `supplier:${s.vendorId}`,
      kind: 'supplier',
      name: s.name,
      roleWord: s.categoryLabel,
      moderatorId: null,
      guestId: null,
      access: null,
      live: true,
      areas: null,
      lastDay: null,
      ended: false,
      isViewer: false,
      canInviteAsCoordinator: s.isPlanner && !anyPlannerSeat,
      vendorId: s.vendorId,
    });
  }
  rows.push(...opened.values());
  return rows;
}

/**
 * 📁 EVENT ACCESS — THE GROUPS (owner 2026-10-07: *"Host: Helper: Vendors:"*,
 * then *"Coordinator Access? Booked Vendor Access?"*; the UI word is
 * "supplier"). A co-host is a Host; the hired coordinator is its own group; a
 * limited helper is a Helper; a booked supplier is a Booked supplier. Pure, so
 * the fold's summary and the section's headings can never count differently.
 */
export const ACCESS_GROUPS = [
  { key: 'hosts', title: 'Hosts', one: 'host', many: 'hosts', empty: 'No hosts yet.' },
  { key: 'coordinator', title: 'Coordinator', one: 'coordinator', many: 'coordinators', empty: 'No coordinator yet.' },
  { key: 'helpers', title: 'Helpers', one: 'helper', many: 'helpers', empty: 'No helpers yet.' },
  { key: 'suppliers', title: 'Booked suppliers', one: 'supplier', many: 'suppliers', empty: 'No booked suppliers yet.' },
] as const;
export type AccessGroupKey = (typeof ACCESS_GROUPS)[number]['key'];

export function accessGroupOf(kind: PersonKind): AccessGroupKey {
  return kind === 'co_host' ? 'hosts' : kind === 'coordinator' ? 'coordinator' : kind === 'supplier' ? 'suppliers' : 'helpers';
}

/**
 * The words `removeHost` can bring back to People with access — anything else in the address is not ours, so a
 * hand-edited link cannot print its own message on the section. ONE copy for both places the section is drawn (Event
 * Details and Home's ⚙ Event Settings sheet, owner 2026-10-30).
 */
const REMOVE_REFUSALS = new Set([
  'You cannot remove yourself.',
  'A celebrant stays a co-host. A celebrant can change their role first.',
  'Could not remove them. Try again.',
]);

/** The section's one flash line from the address it landed on — or null. */
export function accessFlashFrom(q: { host_removed?: unknown; invite_error?: unknown } | null | undefined): string | null {
  if (!q) return null;
  if (q.host_removed === '1') return 'Removed — their access ended immediately.';
  return typeof q.invite_error === 'string' && REMOVE_REFUSALS.has(q.invite_error) ? q.invite_error : null;
}

/** What the Event access fold says when its read FAILED — never a zero. */
export const ACCESS_SUMMARY_FAILED = 'Couldn’t load';

/**
 * The Event access fold's one line, from the real rows: "2 hosts · 1
 * coordinator · 1 helper · 12 suppliers". `null` = the read FAILED →
 * "Couldn’t load", never "0 hosts". A group with nobody in it is left out of
 * the line, not counted as 0.
 */
export function accessFoldSummary(rows: readonly PersonRow[] | null): string {
  if (rows === null) return ACCESS_SUMMARY_FAILED;
  const parts: string[] = [];
  for (const g of ACCESS_GROUPS) {
    const n = rows.filter((r) => accessGroupOf(r.kind) === g.key).length;
    if (n > 0) parts.push(`${n} ${n === 1 ? g.one : g.many}`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Just you';
}

/**
 * 🏷 BOOKED SUPPLIERS — said once under the heading (owner 2026-10-07: *"Booked
 * Vendor Access? is defined depending on the category they provide for your
 * event"*). The category → access matrix lives in the corpus
 * (`03_Strategy/Feature_Access_By_Vendor_Category_2026-06-12.md` § 7) and in
 * scattered SQL gates (`get_vendor_event_brief`'s food-relevant check, the
 * `*_booked_vendor_*` policies) — there is NO single map in code to render a
 * per-row list from, and suppliers hold no `moderator_area_level` row, so the
 * row shows its category only and nothing here is a switch.
 */
export const SUPPLIERS_BY_CATEGORY = 'What each booked supplier sees is set by their category. There is nothing to switch here.';
/** The same line once one of them holds a seat with parts to pick. */
export const SUPPLIERS_BY_CATEGORY_AND_PARTS = 'What each booked supplier sees is set by their category. Where you opened parts of the event to one, pick them below.';

/**
 * Why Event Hub is a toggle you cannot move — the truth `areaChoices` already
 * holds (null = nothing asks the database for this area yet, so a live toggle
 * would be a switch wired to nothing). Mood Board left this list on 2026-10-30:
 * the hosts set it to Edit or View per person.
 */
export const FIXED_AREA_WHY = 'Every helper can view this for now. A per-person setting is not built yet, so it cannot be switched.';

/**
 * 🔀 THE COORDINATOR'S ONE SWITCH (owner 2026-10-07: *"Coordinator Access is
 * Same as User Host of the event. so toggle is just yes or no. Always auto
 * YES"* — *"On allows them to edit values inside and create schedules. Off only
 * provides them the initial information they received."*).
 *
 * Built on the SAME enforcement — the seat's per-area grant, written by
 * `setDelegateArea`, read by `moderator_area_level`. No new column:
 *   · ON  = every area the coordinator's default grant (`COORDINATOR_AREAS`)
 *     puts at Edit and a host can set — Guest list · Seat plan · The Day ·
 *     Suppliers — at Edit. That IS the default every coordinator seat is
 *     created with (`hosts/actions.ts`, `lib/coordinator-grant.ts`), so the
 *     switch is YES from the start with no write.
 *   · OFF = every area a host can set → Off. What they received as a booked
 *     supplier (their brief, their thread) is a different door and stays.
 * Budget stays View at most (locked D1) and Photos stays "only upon approval"
 * (owner 2026-08-06): ON never raises them.
 */
export const COORDINATOR_ON_AREAS: readonly DelegateArea[] = DELEGATE_AREAS.filter(
  // The four planning parts that have an Off (Mood Board has none, so a seat written before 2026-11-21 with the board
  // at View still reads ON — its switch did not move).
  (a) => COORDINATOR_AREAS[a] === 'edit' && (areaChoices(a)?.includes('off') ?? false),
);

export const COORDINATOR_SWITCH_LABEL = 'Coordinator access';
export const COORDINATOR_SWITCH_WHY =
  'On — they plan with you: guests, seats, the schedule, suppliers, the Hub and the Mood Board. They can look at the budget and what is due, never pay, and never open Memories. Off — they see only what you first shared.';

/** Every planning part at Edit — the host's own access, whole (`events-you-run` and the coordinator's door ask this). */
export function coordinatorHasHostAccess(cells: readonly AreaCell[] | null): boolean {
  if (!cells) return false;
  return COORDINATOR_ON_AREAS.every((a) => cells.find((c) => c.area === a)?.choice === 'edit');
}

/** An area's LOWEST level — Off where it has one, else View (Mood Board has no Off: every delegate reads the board). */
const lowestChoice = (c: AreaCell): AreaChoice | null =>
  !c.choices ? null : c.choices.includes('off') ? 'off' : c.choices.includes('view') ? 'view' : null;

/**
 * The switch as the hosts read it: Off only when nothing it writes is still open — what `public.seat_is_switched_off`
 * calls Off. A seat with one part closed is On, and one press turns the whole of it Off.
 */
export function coordinatorSwitchIsOn(cells: readonly AreaCell[] | null): boolean {
  return (cells ?? []).some((c) => (lowestChoice(c) ?? c.choice) !== c.choice);
}

/** The per-area writes one flip makes — each through `setDelegateArea`. */
export function coordinatorSwitchWrites(cells: readonly AreaCell[], on: boolean): Array<{ area: DelegateArea; choice: AreaChoice }> {
  // OFF takes every settable area to its LOWEST level ({@link lowestChoice}). Writing 'off' to an area that cannot take it would be refused, and the refusal
  // would put the whole switch back.
  // ON puts every settable area back to the booked coordinator's grant (`COORDINATOR_AREAS`, owner 2026-11-21) —
  // the planning parts at Edit, Budget and Payments at View — so Off → On restores what booking gave, never less.
  const ruled = (c: AreaCell): AreaChoice | null => {
    if (!c.choices) return null;
    const want = choiceOfLevel(COORDINATOR_AREAS[c.area] ?? null);
    return c.choices.includes(want) ? want : lowestChoice(c);
  };
  const want = (c: AreaCell): AreaChoice | null => (on ? ruled(c) : lowestChoice(c));
  return cells.flatMap((c) => {
    const next = want(c);
    // Off is the hosts' word for every part, the ones nobody had answered too.
    return next && (next !== c.choice || (!on && c.unset)) ? [{ area: c.area, choice: next }] : [];
  });
}

/**
 * THE THREE POSITIONS of a helper's per-area toggle, in the owner's order
 * (2026-10-07: *"3 way toggle Edit - OFF - View"*) — Off in the middle.
 */
export const AREA_TOGGLE_ORDER: readonly AreaChoice[] = ['edit', 'off', 'view'];

/**
 * 🪪 YOUR ACCESS — what a HELPER sees of their own seat, first in Home's ⚙ Event Settings (owner 2026-10-31, DECISION_LOG
 * "A HELPER SEES THEIR OWN ACCESS AS THE FIRST ROW OF HOME ⚙ EVENT SETTINGS": *"Yes"* — their role and what they can
 * open, read-only). Built from the SAME parts the hosts' rows above are: the role is the word the hosts see on that
 * person's row (`Coordinator` for the hired planner's seat, else `seatAccessWord` — "Limited helper"), each area is
 * `areaCells` over the grant the database enforces (`moderator_area_level`), the last day is `delegateAccessLastDay`.
 * Nothing here is a second rule — it only arranges the helper's own row for the helper.
 */
export type OwnAccess = {
  /** The hosts' word for this seat — "Coordinator" · "Co-host" · "Limited helper". */
  roleWord: string;
  /** One cell per area, as the hosts' row draws it — read-only here. */
  areas: AreaCell[];
  /** A coordinator's one switch as the hosts set it, or null: their access is one answer, never a list of parts. */
  coordinatorSwitch: 'on' | 'off' | null;
  /** The last day the seat opens anything (`YYYY-MM-DD`), or null (no day-precise date yet). */
  lastDay: string | null;
};

/** A last day of access as the section says it — "Dec 25, 2026" (the hosts' rows and Your access alike). */
export function accessDayLabel(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** The words under "Your access" — the one visible line is the role (+ until when); the rest is the ⓘ. */
export const OWN_ACCESS_TIP =
  'The hosts decide what you can open: View lets you see a part, Edit lets you change it, Off keeps it closed. Only the hosts can change this.';

/** The same ⓘ for a coordinator, whose access is the hosts' one switch. */
export const OWN_SWITCH_TIP =
  'The hosts give you access with one switch. On, you plan with them in the parts below; Off, you see only what they first shared. Only the hosts can change this.';

/** Said instead of the parts while the switch is Off. */
export const OWN_SWITCH_OFF_LINE = 'The hosts turned your access off. You see what they first shared.';

export function ownAccessOf(input: {
  roleSubtype: string | null;
  /** The seat's grant, already inside its window (`fetchEventViewer` → `delegatePermissions`). */
  permissions: ModeratorPermissions | null;
  window: EventWindowInput;
  /** This seat is a supplier's (`readSupplierSeats`), or null. */
  supplierSeat?: SupplierSeatKind | null;
}): OwnAccess {
  const { roleSubtype, permissions, window: w, supplierSeat = null } = input;
  const roleWord = supplierSeat
    ? SUPPLIER_SEAT_ROLE[supplierSeat]
    : roleSubtype === PLANNER_ROLE
      ? 'Coordinator'
      : roleSubtype && seatIsFullCohost(roleSubtype)
        ? 'Co-host'
        : ACCESS_LEVEL_LABEL.limited_helper;
  return {
    roleWord,
    areas: supplierSeat ? supplierCells(permissions, supplierSeat) : roleSubtype === 'viewer' ? helperCells(permissions) : areaCells(permissions),
    coordinatorSwitch: roleSubtype === PLANNER_ROLE && !supplierSeat ? (coordinatorSwitchedOff(permissions) ? 'off' : 'on') : null,
    lastDay: delegateAccessLastDay({ isCouple: false, eventDate: w.eventDate, eventEndDate: w.eventEndDate, precision: w.precision }),
  };
}

/**
 * 🪪 ASK THE HOSTS — the one press in "Your access" besides its ⓘ (owner 2026-10-31, "yes" to building it; DECISION_LOG
 * "A HELPER SEES THEIR OWN ACCESS AS THE FIRST ROW OF HOME ⚙ EVENT SETTINGS — read-only, with 'Ask the hosts'"). The
 * helper picks ONE part they hold less than the hosts could give, adds an optional line, and every host gets one in-app
 * notice (`ask_hosts_for_more_access`, 20271299854365) that opens People with access on that helper. Nothing is
 * granted by asking; at most one ask per part a day; never an email.
 */
const LEVEL_RANK: Readonly<Record<AreaChoice, number>> = { off: 0, view: 1, edit: 2 };

/** The parts a helper can ask more of: a host could set a higher level than they hold. The ask's own door has no Hub. */
export function askableParts(cells: readonly AreaCell[]): AreaCell[] {
  return cells.filter((c) => areaChoices(c.area) !== null && c.choices !== null && c.choices.some((x) => LEVEL_RANK[x] > LEVEL_RANK[c.choice]));
}

/** The sheet's one visible line; the rest is its ⓘ. */
export const ASK_HOSTS_LINE = 'Pick a part — they get a notice in the app.';
export const ASK_HOSTS_TIP =
  'Every host gets one notice in the app — no email — that opens your row in People with access. Asking changes nothing by itself: only the hosts can change what you can open. One ask per part a day.';

/** When the last ask went, as the button says it — "3:04 PM" today, else "Oct 31" (Philippine time, every viewer). */
export function askedTimeLabel(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const day = (d: Date) => d.toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', year: 'numeric', month: 'numeric', day: 'numeric' });
  return day(at) === day(now)
    ? at.toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' })
    : at.toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric' });
}

/** The words for an ask the database did not send — a plain sentence, never the database's own. */
export function askRefusalWords(status: string | null | undefined, part?: string | null): string {
  switch (status) {
    case 'already_asked':
      return `You already asked about ${part ?? 'this part'} today. The hosts have it — you can ask about it again tomorrow.`;
    case 'not_a_helper':
      return 'Your access to this event has ended, or couldn’t be read. Nothing was sent.';
    case 'no_hosts':
      return 'This event has no host to ask yet. Nothing was sent.';
    case 'bad_part':
      return 'That part can’t be asked for. Nothing was sent.';
    default:
      return 'Your ask couldn’t be sent just now. Nothing was sent — try again.';
  }
}

/** How far back a helper's asks show on their row in People with access. */
export const ASKS_SHOWN_FOR_DAYS = 7;

/**
 * 🪪 The asks on each seat's row, from a host's own `access_more_asked` notices: the notice's link names the seat and the
 * part (`…&person=<moderator_id>&part=<area>`, written by `ask_hosts_for_more_access`). Newest first per seat; a part
 * asked twice is named once; a link of any other shape is ignored.
 */
export function asksBySeat(
  notices: ReadonlyArray<{ related_url: string | null; created_at: string }>,
): Map<string, { areas: DelegateArea[]; at: string }> {
  const out = new Map<string, { areas: DelegateArea[]; at: string }>();
  const sorted = [...notices].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  for (const n of sorted) {
    let q: URLSearchParams;
    try {
      q = new URL(n.related_url ?? '', 'https://x.invalid').searchParams;
    } catch {
      continue;
    }
    const seat = q.get('person');
    const part = q.get('part');
    if (!seat || !part || !(DELEGATE_AREAS as readonly string[]).includes(part)) continue;
    const had = out.get(seat);
    if (!had) out.set(seat, { areas: [part as DelegateArea], at: n.created_at });
    else if (!had.areas.includes(part as DelegateArea)) had.areas.push(part as DelegateArea);
  }
  return out;
}

/** The words on the row — "Asked for more · Seat plan, Guest list · 3:04 PM". */
export function askedRowWords(asked: { areas: readonly DelegateArea[]; at: string }, now: Date = new Date()): string {
  return `Asked for more · ${asked.areas.map((a) => DELEGATE_AREA_LABEL[a]).join(', ')} · ${askedTimeLabel(asked.at, now)}`;
}
