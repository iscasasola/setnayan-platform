import 'server-only';
import { knownEventDay } from '@/lib/event-date-words';
import { shownTableRows } from '@/lib/table-auto-name.server';
import { readInChunks } from '@/lib/read-all-pages';
import { readWhole } from '@/lib/read-whole';

import { eventSetnayanMark } from '@/lib/setnayan-mark-by-plan.server';
import { effectiveRoleOf } from '@/lib/guest-proxy';
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { eventWordsForEvent } from '@/app/[slug]/_lib/event-words';
import { isCoordinatorPrepReleaseEnabled } from '@/lib/coordinator-prep-release';
import { isPlaceholderSeat } from '@/lib/extra-seats';
import { PASSED_AWAY, REPRESENTED_BY, REQUEST_ENTRY_SOURCE, type GuestRole } from '@/lib/guests';
import { guestArriveBy } from '@/lib/role-group-dress-code';
import { CLASSIC_PRINT_THEME, isProPrint } from '@/lib/print-pieces';
import { layoutPassCard, type PrintPass } from '@/lib/print-layout';
import { loadPrintSet, printOwnsPro, type LoadedPrintSet } from '@/lib/print-set.server';
import { renderPassCardPng } from '@/lib/pass-card-render';
import { renderInvitationQrPng } from '@/lib/qr';
import { fetchPublicScheduleBlocks } from '@/lib/schedule';
import { fromTheDay, guestsArriveSource, guestsArriveTime } from '@/lib/guests-arrive';
import { guestsMaySeeSeatsFor } from '@/lib/guests-may-see-seats';
import { logQueryError } from '@/lib/supabase/error-detect';
import { nameStyleOfPrintDetails, ticketName, type NameStyle } from '@/lib/name-style';
import { displayPersonName } from '@/lib/person-name-case';
import {
  filterPassCardRows,
  passCardDesignFrom,
  passCardEligibility,
  passCardFileName,
  type PassCardDesign,
  type PassCardEligibility,
  type PassCardRow,
} from '@/lib/pass-card';
import { seatNumberWords } from '@/lib/table-words';
import { readChairNumbering } from '@/lib/chair-numbers.server';

/**
 * lib/pass-card.server.ts — THE PASS CARD'S READS (lib/pass-card.ts decides,
 * lib/print-layout.ts draws, lib/pass-card-render.ts flattens).
 *
 * One kit per EVENT (the print set, its look, its words, the arrival time,
 * the party counts), then one card per GUEST — so the zip of 300 cards
 * reads the event once, and the single card and the zip cannot draw from
 * different facts.
 */

/**
 * Everything a guest row must carry to be judged and drawn — the pass card's
 * OWN read, used only in this file. FILE-LOCAL on purpose: an exported
 * `*_COLUMNS` is a SHARED canonical guest list to the dup-rule guard
 * (\`lib/security/select-column-scan.ts\` §2), and every narrower guest read in
 * the app would then read as a copy with a hole. It is not the guests' one
 * list — it is what a pass needs. (The phantom-column check still reads it.)
 */
const PASS_CARD_GUEST_COLUMNS =
  'guest_id, event_id, deleted_at, entry_source, passed_away, rsvp_status, plus_one_of_guest_id, qr_token, role, ' +
  'name_prefix, first_name, middle_name, last_name, name_suffix, display_name, plus_one_allowed, plus_one_name, plus_one_name_confirmed_at, ' +
  'represented_by_guest_id';

export type PassCardGuest = PassCardRow & {
  /** ⏰ Their role — a role with its own call time prints THAT as Arrive (`guestArriveBy`), never the doors' time. */
  role: string | null;
  name_prefix: string | null;
  first_name: string | null;
  /** Read for the Name style's Middle initial / Surname first (`ticketName`). */
  middle_name: string | null;
  last_name: string | null;
  name_suffix: string | null;
  display_name: string | null;
  plus_one_allowed: boolean | null;
  plus_one_name: string | null;
  plus_one_name_confirmed_at: string | null;
};

/** The row as `passCardEligibility` reads it — a "+ TBA" seat has nobody to put on a card. */
export function asPassCardRow(g: PassCardGuest): PassCardRow {
  return {
    ...g,
    tba: Boolean(g.plus_one_of_guest_id) && isPlaceholderSeat({ guest_id: g.guest_id, first_name: g.first_name, confirmed_at: g.plus_one_name_confirmed_at }),
  };
}

/**
 * The name the card prints — the SAME rule the printed pass batch uses
 * (`loadGuestPasses`): `ticketName`, in the event's Name style (owner
 * 2026-09-30). Omitted style = Full = the ticket's line before the style.
 */
export function passCardGuestName(
  g: Pick<PassCardGuest, 'name_prefix' | 'first_name' | 'middle_name' | 'last_name' | 'name_suffix' | 'display_name'>,
  style?: NameStyle,
): string {
  // 🪪 Shown cased (owner 2026-10-21, guest_page_fixes_2_4 fix 3): the saved PNG reads as Me's row does —
  // "Pamela Labriaga", "Jose de los Santos". Display only; the filename follows the shown name.
  return displayPersonName(ticketName(g, style));
}

/**
 * 🧍 A PROXY'S TICKET SAYS THE ROLE'S CALL TIME (owner 2026-10-27: "the dress code, call time, will be same as their proxy
 * role"). Each row that stands in for a role holder takes that holder's role (`roleOfRecord`) — the one thing `passCardPass`
 * reads a role for (`guestArriveBy`). A refused read leaves the rows as they are (their own role, never a guessed one).
 */
export async function wearTheirStandInRoles<T extends { guest_id: string; role: string | null }>(admin: SupabaseClient, rows: T[]): Promise<T[]> {
  if (rows.length === 0) return rows;
  // In parts: one address does not carry a long list of ids.
  const { rows: data, error } = await readInChunks<{ represented_by_guest_id: string; role: GuestRole; extra_roles: GuestRole[] | null }>(
    rows.map((r) => r.guest_id),
    (part) => admin.from('guests').select('represented_by_guest_id, role, extra_roles').in('represented_by_guest_id', part).is('deleted_at', null),
  );
  if (error) {
    logQueryError('pass-card.standIn', error, { rows: rows.length }, 'graceful_degrade');
    return rows;
  }
  const roleOf = new Map<string, GuestRole>();
  for (const h of data) {
    roleOf.set(h.represented_by_guest_id, effectiveRoleOf({ role: 'guest' }, { role: h.role, extra_roles: h.extra_roles ?? [] }));
  }
  return roleOf.size === 0 ? rows : rows.map((r) => (roleOf.has(r.guest_id) ? { ...r, role: roleOf.get(r.guest_id)! } : r));
}

/** One guest row (and, for a plus-one, the row of whoever brought them). */
export async function readPassCardGuest(
  admin: SupabaseClient,
  guestId: string,
): Promise<{ target: PassCardGuest | null; bringer: PassCardGuest | null; failed: boolean }> {
  const { data, error } = await admin.from('guests').select(PASS_CARD_GUEST_COLUMNS).eq('guest_id', guestId).maybeSingle();
  if (error) {
    logQueryError('pass-card.readGuest', error, { guest_id: guestId }, 'graceful_degrade');
    return { target: null, bringer: null, failed: true };
  }
  const read = (data as PassCardGuest | null) ?? null;
  const target = read ? ((await wearTheirStandInRoles(admin, [read]))[0] ?? read) : null;
  if (!target?.plus_one_of_guest_id) return { target, bringer: null, failed: false };
  const { data: b, error: bErr } = await admin
    .from('guests')
    .select(PASS_CARD_GUEST_COLUMNS)
    .eq('guest_id', target.plus_one_of_guest_id)
    .maybeSingle();
  if (bErr) {
    logQueryError('pass-card.readBringer', bErr, { guest_id: guestId }, 'graceful_degrade');
    return { target, bringer: null, failed: true };
  }
  return { target, bringer: (b as PassCardGuest | null) ?? null, failed: false };
}

/** The eligibility of a guest by id — for the page, which says the plain line instead. */
export async function passCardEligibilityFor(admin: SupabaseClient, guestId: string): Promise<PassCardEligibility> {
  const { target, bringer, failed } = await readPassCardGuest(admin, guestId);
  if (failed || !target) return 'none';
  return passCardEligibility(asPassCardRow(target), bringer ? asPassCardRow(bringer) : null);
}

/**
 * The plus-ones a guest brought who have a card — for "Save <name>'s pass"
 * and "Save all passes" on their Me. Each follows their own reply, else the
 * bringer's; a TBA seat has none. A failed read returns `{}` (no save buttons,
 * never a wrong one).
 */
export async function plusOnePassCardIds(
  admin: SupabaseClient,
  eventId: string,
  bringerGuestId: string,
): Promise<Set<string>> {
  const [{ data: rows, error }, { data: b, error: bErr }] = await Promise.all([
    admin
      .from('guests')
      .select(PASS_CARD_GUEST_COLUMNS)
      .eq('event_id', eventId)
      .eq('plus_one_of_guest_id', bringerGuestId)
      .is('deleted_at', null),
    admin.from('guests').select(PASS_CARD_GUEST_COLUMNS).eq('guest_id', bringerGuestId).maybeSingle(),
  ]);
  if (error || bErr) {
    logQueryError('pass-card.plusOnes', error ?? bErr, { event_id: eventId }, 'graceful_degrade');
    return new Set();
  }
  const bringer = b ? asPassCardRow(b as unknown as PassCardGuest) : null;
  return new Set(
    ((rows ?? []) as unknown as PassCardGuest[])
      .filter((r) => passCardEligibility(asPassCardRow(r), bringer) === 'pass')
      .map((r) => r.guest_id),
  );
}

// ─── The event's kit ────────────────────────────────────────────────────────

export type PassCardKit = {
  set: LoadedPrintSet;
  /** When the doors open — the FIRST public block, formatted like the programme. A guest whose role has its own call
   *  time prints that instead (`passCardPass` → `guestArriveBy`). */
  arrive: string | null;
  /**
   * The same block's raw start — the venue's wall-clock PARKED IN UTC. Only the
   * Apple Wallet pass reads it (its lock-screen time, `walletRelevantDate`);
   * optional so every hand-built kit stays valid.
   */
  arriveAt?: string | null;
  /** bringer guest_id → how many NAMED companions they bring who are coming. */
  /** NULL = the seat rows could not be read — the card then prints no party at all, never the one-name mirror's guess. */
  party: Map<string, number> | null;
  /** 🎟 guest_id → their table and seat — filled ON THE DAY only (`readTicketSeats`). */
  seats: Map<string, TicketSeat>;
};

/** One guest's place, as a ticket prints it: "Table 7" (or the table's own name) and the seat number. */
export type TicketSeat = { seat: string | null; seatNumber: string | null };

/**
 * The event's half of every card. The theme is the couple's own — unless it is
 * a Pro theme and the event does not hold Event Pro, in which case the card
 * wears Classic (the same rule the print route applies, `mayServe`). The words
 * are the event type's own ("The debut of"), never "wedding" for everybody.
 */
export async function loadPassCardKit(
  admin: SupabaseClient,
  eventId: string,
  opts: { seatsFor?: string[] } = {},
): Promise<PassCardKit | null> {
  const [first, ownsPro, planMark] = await Promise.all([
    loadPrintSet(eventId, { mode: 'screen', withEventQr: false }),
    printOwnsPro(eventId),
    // 🏷 The event plan's Setnayan mark (Build 6 Lane L): an Event Pro pass carries none.
    eventSetnayanMark(admin, eventId),
  ]);
  let set = first;
  if (!set) return null;
  if (isProPrint(set.theme) && !ownsPro) {
    set = await loadPrintSet(eventId, { mode: 'screen', withEventQr: false, previewTheme: CLASSIC_PRINT_THEME });
    if (!set) return null;
  }
  const arriveMoment: { at: string | null } = { at: null };
  const [words, arrive, party, seats] = await Promise.all([
    eventWordsForEvent(eventId).catch(() => null),
    readArriveLabel(admin, eventId, knownEventDay(set.event.event_date, set.event.event_date_precision), arriveMoment),
    readPartyCounts(admin, eventId, opts.seatsFor),
    readTicketSeats(admin, eventId),
  ]);
  const eyebrow = words ? (words.solemn ? 'In memory of' : `The ${words.eventWord} of`) : set.data.eyebrow;
  const eventWord = words ? words.eventWord.charAt(0).toUpperCase() + words.eventWord.slice(1) : undefined;
  // A card a guest saves ALWAYS carries their name (the Guest list's "names on
  // passes" toggle is for the couple's printed batch); a free event's card
  // carries the small Setnayan mark, a Pro event's never does.
  set = {
    ...set,
    // The code is ALWAYS black on white, whatever the theme — it must scan.
    // The look's shape, pattern and centre (the Setnayan mark, or the couple's
    // own on Pro) stay.
    qrLook: { ...set.qrLook, dark: '#111111', light: '#FFFFFF' },
    data: { ...set.data, eyebrow, eventWord, details: { ...set.data.details, guestNames: true, setnayanMark: !ownsPro && planMark !== 'none' } },
  };
  return { set, arrive, arriveAt: arrive ? arriveMoment.at : null, party, seats };
}

/**
 * 🎟 THE SEATS A TICKET CARRIES — ON THE DAY ONLY (owner 2026-09-30, verbatim:
 * *"their digital Ticket will also update on the date of the event with the
 * seat number"*). Before 00:00 Manila on the event's date this reads NOTHING —
 * the ticket's half of the one seat rule (`guestsMaySeeSeatsFor(…, { ticket:
 * true })` → `ticketShowsTable`), never the couple's "show early" switch. A
 * failed read is an empty map: a ticket with no table is true; a wrong one is not.
 */
export async function readTicketSeats(admin: SupabaseClient, eventId: string): Promise<Map<string, TicketSeat>> {
  const out = new Map<string, TicketSeat>();
  if (!(await guestsMaySeeSeatsFor(admin, eventId, { ticket: true }))) return out;
  const [{ data: seats, error }, { data: tables, error: tErr }, chairs] = await Promise.all([
    readWhole(() => admin.from('event_seat_assignments').select('guest_id, table_id, seat_number', { count: 'exact' }).eq('event_id', eventId).order('assignment_id')),
    // 🪑 The name each table SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts).
    shownTableRows(admin, eventId),
    // 🪑 The chair's number on its whole table, in walking order (`readChairNumbering`): a serpentine's pieces are
    // numbered end to end, never "Seat 1" on every piece. A refused read prints no number.
    readChairNumbering(admin, eventId),
  ]);
  if (error || tErr) {
    logQueryError('pass-card.seats', error ?? tErr, { event_id: eventId }, 'graceful_degrade');
    return out;
  }
  const label = new Map(((tables ?? []) as Array<{ table_id: string; table_label: string | null }>).map((t) => [t.table_id, t.table_label]));
  for (const s of (seats ?? []) as Array<{ guest_id: string; table_id: string; seat_number: number | null }>) {
    const l = label.get(s.table_id)?.trim() || null;
    out.set(s.guest_id, {
      seat: l ? (/^\d+$/.test(l) ? `Table ${l}` : l) : null,
      seatNumber: (() => {
        const n = chairs?.of(s.table_id, s.seat_number) ?? null;
        return n !== null ? seatNumberWords(n) : null;
      })(),
    });
  }
  return out;
}

/** 🍎 `out.at` — the SAME moment's raw start, for the Wallet pass's lock-screen time (lib/wallet-pass.ts); never a second pick. */
async function readArriveLabel(admin: SupabaseClient, eventId: string, day: string | null, out: { at: string | null } = { at: null }): Promise<string | null> {
  try {
    const blocks = fromTheDay(await fetchPublicScheduleBlocks(admin, eventId, await isCoordinatorPrepReleaseEnabled()), day);
    // ⏰ THE guests' arrival (`guestsArriveTime`, owner 2026-10-19) — the dress code's Guests call time, the invitation's
    // "Guests arrive" and Event Details' row: one moment. It reads the stored wall clock as a wall clock (never
    // re-zoned — see site-body's pass for the 8-hour bug). No arrival moment → the invitation's first moment (the
    // Ceremony's time on a programme that opens on it, 2026-10-20) — the time the invitation itself prints.
    out.at = guestsArriveSource(blocks)?.moment.start_at ?? null;
    return guestsArriveTime(blocks);
  } catch (err) {
    // Omitted, never guessed: a card with no ARRIVE is true; a wrong one is not.
    logQueryError('pass-card.arrive', err, { event_id: eventId }, 'graceful_degrade');
    out.at = null;
    return null;
  }
}

/**
 * "and 1 guest" — counted from the plus-one ROWS a bringer has: named (never a
 * "+ TBA" seat), not removed, and not "can't come" on their own reply. A guest
 * with no live row counts none — never the `plus_one_name` mirror (owner
 * 2026-10-26: a removed +1's name stayed on the mirror, so "no live row" printed
 * "and 1 guest" for the person just deleted).
 */
async function readPartyCounts(admin: SupabaseClient, eventId: string, bringerIds?: string[]): Promise<Map<string, number> | null> {
  const out = new Map<string, number>();
  const { data, error } = await readWhole(() => {
    const q = admin
      .from('guests')
      .select('guest_id, first_name, plus_one_of_guest_id, plus_one_name_confirmed_at, rsvp_status', { count: 'exact' })
      .eq('event_id', eventId)
      .is('deleted_at', null)
      .not('plus_one_of_guest_id', 'is', null);
    return (bringerIds && bringerIds.length > 0 && bringerIds.length <= 50 ? q.in('plus_one_of_guest_id', bringerIds) : q).order('guest_id');
  });
  if (error) {
    // Omitted, never guessed — a card without "and 1 guest" is true of nobody wrongly.
    logQueryError('pass-card.party', error, { event_id: eventId }, 'graceful_degrade');
    // 🪑 NOT `out`: an empty map sent every guest to the mirror's 0-or-1 guess (2026-10-22) — a guest bringing two
    // printed "and 1 guest". Unread is said as unread.
    return null;
  }
  for (const r of (data ?? []) as Array<{ guest_id: string; first_name: string | null; plus_one_of_guest_id: string; plus_one_name_confirmed_at: string | null; rsvp_status: string | null }>) {
    // Counted from the rows alone (zero included); a bringer with no live row is absent → 0 on the card.
    if (!out.has(r.plus_one_of_guest_id)) out.set(r.plus_one_of_guest_id, 0);
    if (isPlaceholderSeat({ guest_id: r.guest_id, first_name: r.first_name, confirmed_at: r.plus_one_name_confirmed_at })) continue;
    if (r.rsvp_status === 'declined') continue;
    out.set(r.plus_one_of_guest_id, (out.get(r.plus_one_of_guest_id) ?? 0) + 1);
  }
  return out;
}

// ─── One card ───────────────────────────────────────────────────────────────

/** The card's facts for one guest — the PrintPass both the picture and the print draw. */
export function passCardPass(kit: PassCardKit, g: PassCardGuest, qrRef: string | null): PrintPass {
  return {
    name: passCardGuestName(g, nameStyleOfPrintDetails(kit.set.event.print_details)),
    // 🪑 THE TABLE ON THE DAY (owner 2026-09-30, "THE TICKET GAINS THE SEAT ON
    // THE DAY"): `kit.seats` is empty before 00:00 Manila on the event's date.
    seat: kit.seats.get(g.guest_id)?.seat ?? null,
    seatNumber: kit.seats.get(g.guest_id)?.seatNumber ?? null,
    qrRef,
    serial: null,
    /* ⏰ THEIR OWN ARRIVE-BY (owner 2026-10-19, cale-ice: Me said 8:00 AM, the ticket under it 2:30 PM) — their role's
       call time, the one Me › Arrive by reads, else the doors' time (`guestArriveBy`). */
    arrive: guestArriveBy({ role: g.role as GuestRole | null, config: kit.set.event.dress_code_config, general: kit.arrive }),
    // BOTH halves: the couple's permission AND an actual person — a person on a LIVE +1 row (the party count, read
    // off the rows). 🧹 The one-name mirror alone never speaks (owner 2026-10-26, cale-ice: "I deleted that guest and
    // added a new plus 1. It is still there?"): it held the name of a +1 the host had removed. The database keeps it in
    // step now (migration 20271288562348); a card with no live named row still prints nobody. 🔒 lib/a-removed-plus-one-leaves-no-name.test.ts
    bringing: g.plus_one_allowed && (kit.party?.get(g.guest_id) ?? 0) > 0 ? g.plus_one_name : null,
    party: kit.party === null ? 0 : (kit.party.get(g.guest_id) ?? 0),
  };
}

/**
 * 🎨 THE COUPLE'S LOOK UNLESS ONE IS ASKED FOR. The Prints panel's own pick
 * (`print_details.pass_design`, Classic when unset) is what every guest's
 * ticket wears — on their Event Hub and in the file they save, one drawing. An
 * explicit `?design=` (the couple previewing a look) wins for that drawing only.
 * Before 2026-09-30 the routes defaulted to Classic and never read the pick.
 */
export function passCardDesignFor(kit: PassCardKit, asked?: string | null): PassCardDesign {
  return asked ? passCardDesignFrom(asked) : passCardDesignFrom(kit.set.data.details.passDesign);
}

export function passCardFileNameFor(kit: PassCardKit, g: PassCardGuest): string {
  return passCardFileName({ guestName: passCardGuestName(g, nameStyleOfPrintDetails(kit.set.event.print_details)), eventName: kit.set.event.display_name, eventDate: knownEventDay(kit.set.event.event_date, kit.set.event.event_date_precision) });
}

/**
 * THE VERSION a card is cached under: every input it is drawn from — the
 * guest's facts and code, the event's words and look, the design, the build.
 * A rotated code, a new table or a new logo is a new version.
 */
export function passCardVersion(kit: PassCardKit, g: PassCardGuest, design: PassCardDesign): string {
  const mark = kit.set.images.mark?.bytes;
  const h = createHash('sha256');
  h.update(
    JSON.stringify({
      p: passCardPass(kit, g, 'qr'),
      t: g.qr_token,
      d: design,
      theme: kit.set.theme,
      look: kit.set.look,
      qr: kit.set.qrLook,
      data: { n: kit.set.data.names, e: kit.set.data.eyebrow, dt: kit.set.data.dateLabel, m: kit.set.data.monogram, i: kit.set.data.initials },
      slug: kit.set.event.slug,
      owner: kit.set.ownerSlug,
      build: process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev',
    }),
  );
  if (mark) h.update(Buffer.from(mark));
  // 🖼 EVERY PICTURE THE CARD IS DRAWN WITH (2026-10-16): the couple's photo, the theme's still, the poster
  // photo — not only the mark. The card's address is now cached for a YEAR under this version
  // (`?v=`, the route answers `immutable`), so a new photo that did not change the version would never be
  // seen again on a phone that had the old one.
  for (const key of Object.keys(kit.set.images).sort()) {
    if (key === 'mark') continue;
    const img = (kit.set.images as Record<string, { bytes?: Uint8Array } | undefined>)[key];
    if (img?.bytes) h.update(`|${key}|`).update(Buffer.from(img.bytes));
  }
  h.update(JSON.stringify({ det: kit.set.data.details ?? null }));
  return h.digest('base64url').slice(0, 22);
}

/** A version is 22 url-safe characters — anything else in `?v=` is ignored. */
export const PASS_CARD_VERSION_SHAPE = /^[A-Za-z0-9_-]{22}$/;

/**
 * 🎟 THE VERSION OF ONE GUEST'S TICKET, for the host's guest card (owner 2026-10-16: *"Why is there a 2-6
 * second gap to see the digital pass of a person"* · *"And it always reloads i thought we have cache."*).
 *
 * The card puts it in the ticket's address (`?guest=…&v=…`); the route answers that address `immutable` for a
 * year when `v` is the ticket's CURRENT version — so the phone asks for each picture ONCE, and every later
 * open (the same card again, Guests tomorrow) draws it from the phone's own cache with no request at all.
 * Any input changing — a new QR, a name, the theme, the photo, the table on the day, the build — is a new
 * version and so a new address: the change shows at once, never a stale picture.
 *
 * Null when there is no ticket to draw (no code, a request, can't come, no event address) — the card then
 * asks the old way and the route keeps its revalidating answer.
 */
export async function passCardTicketVersion(admin: SupabaseClient, guestId: string): Promise<string | null> {
  try {
    const { target, bringer, failed } = await readPassCardGuest(admin, guestId);
    if (failed || !target?.qr_token) return null;
    if (passCardEligibility(asPassCardRow(target), bringer ? asPassCardRow(bringer) : null) !== 'pass') return null;
    const kit = await loadPassCardKit(admin, target.event_id, { seatsFor: [target.guest_id] });
    if (!kit?.set.event.slug) return null;
    return passCardVersion(kit, target, passCardDesignFor(kit));
  } catch (err) {
    logQueryError('pass-card.ticketVersion', err, { guest_id: guestId }, 'graceful_degrade');
    return null;
  }
}

export async function renderPassCardFor(
  kit: PassCardKit,
  g: PassCardGuest,
  design: PassCardDesign = passCardDesignFor(kit),
  opts: { pending?: string | null } = {},
): Promise<Uint8Array> {
  const { set } = kit;
  if (!g.qr_token || !set.event.slug) throw new Error('pass-card: no code to draw');
  const qr = await renderInvitationQrPng({
    appUrl: set.appUrl,
    slug: set.event.slug,
    qrToken: g.qr_token,
    look: set.qrLook,
    ownerSlug: set.ownerSlug,
    width: 720,
  });
  const ref = `qr-${g.guest_id}`;
  // 🔓 A pending request's ticket (frame B): no facts, the band, and always the
  // Classic card — the one layout that draws the band.
  const pass = opts.pending
    ? { ...passCardPass(kit, g, ref), seat: null, seatNumber: null, arrive: null, party: 0, bringing: null, pending: opts.pending }
    : passCardPass(kit, g, ref);
  const doc = layoutPassCard({ look: set.look, data: set.data, mode: 'screen', foil: false }, pass, opts.pending ? 'classic' : design);
  return renderPassCardPng(doc, { ...set.images, [ref]: { bytes: new Uint8Array(qr), mime: 'image/png' } });
}

// ─── Every card of an event (the couple's zip) ─────────────────────────────

/**
 * Every guest who HAS a card: accepted, not "can't come", named (no TBA), not
 * removed, not passed away — the plus-ones judged against their own bringer.
 * `measured: false` when the list could not be read (never "no guests").
 */
export async function eligiblePassCardGuests(
  admin: SupabaseClient,
  eventId: string,
): Promise<{ guests: PassCardGuest[]; measured: boolean }> {
  const { data, error } = await readWhole(() =>
    admin
      .from('guests')
      .select(PASS_CARD_GUEST_COLUMNS, { count: 'exact' })
      .eq('event_id', eventId)
      .is('deleted_at', null)
      // Cheap pre-filter; `passCardEligibility` below is the rule.
      .neq('entry_source', REQUEST_ENTRY_SOURCE).eq(PASSED_AWAY, false).is(REPRESENTED_BY, null)
      .order('last_name', { ascending: true })
      .order('first_name', { ascending: true })
      .order('id'),
  );
  if (error) {
    logQueryError('pass-card.eligible', error, { event_id: eventId }, 'graceful_degrade');
    return { guests: [], measured: false };
  }
  // 🧍 Each proxy wears the role they stand in for before the rule picks who has a card (Arrive = the role's call time).
  return { guests: filterEligible(await wearTheirStandInRoles(admin, (data ?? []) as unknown as PassCardGuest[])), measured: true };
}

/** The rule over a whole list — `filterPassCardRows` (pure, executed by its test). */
export function filterEligible(rows: readonly PassCardGuest[]): PassCardGuest[] {
  return filterPassCardRows(rows, asPassCardRow);
}
