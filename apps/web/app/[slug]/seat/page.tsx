import { knownEventDay } from '@/lib/event-date-words';
import { RoomFooter } from '../_components/room-footer';
import { OpenMyInvitation } from '@/app/_components/door/open-my-invitation';
import { EventHubHeaderBrand, EventSetnayanMarkLine } from '../_components/event-setnayan-mark';
import { loadRoomLinks } from '../_lib/room-links.server';
import { partDoorHidden } from '../_lib/part-door.server';
import type { RoomLink } from '../_lib/room-links';
import { cache } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { DoorOpen, MapPin, Users } from 'lucide-react';
import { guestAvatarsEnabled } from '@/lib/venue-avatars';
import { createAdminClient } from '@/lib/supabase/admin';
import { withSchemaRetry } from '@/lib/read-retry';
import { readGuestSessionForEvent } from '@/lib/guest-one-path.server';
import { resolveProfile, surfaceEnabled } from '@/lib/event-type-profile';
import { eventWordsFor } from '../_lib/event-words';
import { eventNoun } from '@/lib/event-noun';
import { fetchEntrance, type EntrancePos } from '@/lib/indoor-blueprint';
import { readRoomShape, rejoinedGuestMapTables } from '@/lib/your-seat-picture.server';
import type { YourSeatRoomShape } from '@/lib/your-seat-room';
import {
  eventOwnsCustomQrGuest,
  eventOwnsPakanta,
} from '@/lib/seat-pass';
import { guestsMaySeeSeatsFor } from '@/lib/guests-may-see-seats';
import { eventSetnayanMark } from '@/lib/setnayan-mark-by-plan.server';
import { eventOwnsAnimatedMonogram } from '@/lib/animated-monogram';
import { resolveMonogram } from '@/lib/monogram';
import { fetchPublicTables, type EventTableRow } from '@/lib/seating';
import { guestTablesWithShownNames } from '@/lib/table-auto-name.server';
import { WayfindingMap } from '@/app/_components/wayfinding-map';
import { publicDisplayName } from '@/lib/find-your-seat';
import { PulsedLiveRefresher } from '@/app/_components/pulsed-live-refresher';
import { eventPulse } from '@/lib/event-pulse.server';
import { startAhead } from '@/lib/start-ahead';
import { theDayIsOverAt, type TheDayWhen } from '@/lib/event-clock';
import { theDayFor } from '@/lib/event-clock.server';
import { ArrivalBloom } from './_components/arrival-bloom';
import { GuestPushPrompt } from './_components/guest-push-prompt';
import { TABLE_CHANGE_ALERTS_SEND } from '@/lib/table-change-alerts';
import { SeatsShowOnTheDay } from '../_components/seats-show-on-the-day';
import { RoomSavedMark } from '../_components/room-saved-mark';
import { seatNumberWords } from '@/lib/table-words';
import { readChairNumbering } from '@/lib/chair-numbers.server';
import { linkedProfileNamesForEvent } from '@/lib/linked-profile-names';
import { wearProfileNames } from '@/lib/formal-name';
import { wholeSlug } from '@/lib/whole-slug';

export const metadata = { title: 'Your seat pass' };

// Gated, token-bearing, never cached.
export const dynamic = 'force-dynamic';

/**
 * /[slug]/seat — the personalized Seat Pass + public QR resolver
 * (seat-finding PR 4/6 · gated on the paid CUSTOM_QR_GUEST SKU (price read from the catalogue) · 'live').
 *
 * TWO entry shapes, branched on whether `?t=` is present:
 *
 *   A) /[slug]/seat?t={token}  — a freshly scanned QR. `t` is EITHER a
 *      guests.qr_token (per-guest Custom-QR) OR an event_tables.qr_token
 *      (table-sign QR). We query BOTH tables (disjoint 32-hex UNIQUE indexes →
 *      unambiguous) and branch:
 *        • guest hit  → REDIRECT through /[slug]/seat/claim?t={token}, the
 *                       cookie-set hop. It consumes the personal token, signs
 *                       the guest-session cookie, and bounces to the CLEAN
 *                       /[slug]/seat (no token) URL. The personal token NEVER
 *                       renders directly — it's swapped for a session so the
 *                       per-guest token doesn't linger in browser history /
 *                       Referer. Mirrors /[slug]/redeem.
 *        • table hit  → PUBLIC table view (stateless public wayfinding —
 *                       label · occupants by first name + last initial · route
 *                       to that table). Mirrors the physical table sign, no
 *                       per-guest PII, no cookie.
 *        • neither    → notFound().
 *
 *   B) /[slug]/seat  (no `t`)  — the clean URL the claim hop lands on. Renders
 *      the PERSONAL seat pass from the guest-session cookie (name · table ·
 *      seat marker · route · arrival bloom). No valid session for this event →
 *      a friendly "open from your invitation" prompt.
 *
 * GATING — every branch gates on the event owning CUSTOM_QR_GUEST BEFORE any
 * token lookup or seating read (don't even confirm a token's validity to an
 * unentitled event). Graceful-degrade on a missing/legacy orders table
 * (checkOrderOwnership → false on 42P01 / 42703) → friendly "ask the couple"
 * card, no seating leaked.
 *
 * SEAT GATE — both surfaces ALSO ask `guestsMaySeeSeatsFor` (owner
 * 2026-09-30: "seatplan will show on the date of the event"): open from 00:00
 * Manila on the event's day, or earlier only if the couple turned on "Show
 * guests their seats early" — the same rule the free finder asks. A DRAFT plan never leaks the table roster
 * (table view) nor a guest's room/seat (personal pass) — the guest sees a
 * "seating isn't posted yet" / "your seat is being arranged" card instead.
 *
 * SESSION — the table-QR path is unauthenticated, stateless public wayfinding.
 * The personal pass renders FROM the guest-session cookie (set by the /claim
 * hop), never from a raw token in the URL. Cookie writes live only in the
 * /claim Route Handler (Next.js permits cookie writes only in Route Handlers /
 * Server Actions).
 *
 * SCOPE — strictly additive. find-my-table (INDOOR_BLUEPRINT) is a SEPARATE,
 * untouched surface; this reuses the same WayfindingMap geometry but changes
 * nothing about it.
 */

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string }>;
};

/** When this render began — the page takes it before its first read, the shell hands it to the refresher. */
const renderBegan = cache(() => new Date().toISOString());

export default async function SeatPassPage({ params, searchParams }: Props) {
  renderBegan();
  const { slug } = await params;
  const { t } = await searchParams;
  if (!slug) notFound();

  const admin = createAdminClient();

  // (Retried through a schema-cache blip since 2026-10-11 — lib/read-retry.ts.)
  const { data: event, error: eventErr } = await withSchemaRetry(() =>
    admin
      .from('events')
      .select(
        'event_id, display_name, slug, event_date, event_date_precision, venue_name, event_type, monogram_text, monogram_color, monogram_font_key, monogram_style, monogram_frame_key',
      )
      .ilike('slug', wholeSlug(slug))
      .maybeSingle(),
  );

  // 🔴 A FAILED READ IS NOT A CELEBRATION THAT DOES NOT EXIST. `notFound()` here
  // told a guest holding a printed QR that their wedding is not a real page.
  // Throwing surfaces a real error instead of a confident lie about the event.
  if (eventErr) throw new Error('seat pass: could not read the event');
  if (!event) notFound();
  // 🔴 THIS USED TO BE `event.event_type !== 'wedding'`, WHICH 404'd A PAID
  // FEATURE. Nothing on the couple's side gates the seat plan by event type: a
  // debut, a birthday or a christening host can build it, publish it, AND BUY
  // the Custom QR seat pass — and their guests, holding the QR that pass
  // printed, landed on "this page does not exist". They were sold something
  // their guests could not open.
  //
  // Now the same line every sibling sub-route uses (find-seat, find-my-table,
  // recap): the event-type profile decides, and a missing profile row degrades
  // to ENABLED, matching GENERIC_PROFILE. A wedding is unchanged.
  if (!surfaceEnabled(await resolveProfile(event.event_type), 'website')) notFound();
  // 🪑 THE SEAT ROOMS BELONG TO THE KINDS THAT SEAT PEOPLE (owner 2026-08-28,
  // "only its own rooms"; the grid is EVENT_HUB_UNIVERSAL_DESIGN_2026-08-17 § A).
  // A trip, a dinner date and a hangout have no banquet floor, so this pass
  // could only ever have shown its "no seat yet" plate forever. ABSENT, NEVER
  // GREYED (§ D rule 2) — hence notFound(), not an empty state.
  //
  // 🔴 READ THE COMMENT ABOVE BEFORE WIDENING THIS. This gate is only safe
  // because the same commit closes the WRITER: the seating room redirects, the
  // day-of Seats tab is omitted, and the paid CUSTOM_QR_GUEST add-on carries
  // `surface: 'seating'`. Narrowing this line ALONE re-creates the exact defect
  // the block above records — a host who bought the branded QR pass, whose
  // guests then land on "this page does not exist".
  if (!surfaceEnabled(await resolveProfile(event.event_type), 'seating')) notFound();

  // The three guest-facing strings below said "wedding" outright. That was
  // harmless while the page 404'd for everything else; opening it to a debut or
  // a christening makes it reachable and wrong, so it is fixed in the same
  // change rather than left as a known defect on a newly-unlocked audience.
  const noun = eventNoun(event.event_type);
  /* ⚡ THE QUESTIONS THAT LET SOMEBODY IN LEAVE TOGETHER (2026-12-27: the pass ran 18 round trips in single file). Each is
     awaited on the line that always awaited it, so the first "no" is still the one that answers:
       · nothing here is about a seat — the doors, the couple's "hide" switch, "may guests see their seats?" (the rule
         itself, not a seat) and whose pass this browser holds;
       · the guest's own table and chair are asked only once the pass is theirs AND the seats are open (`ownSeat`). */
  // EARNED, not assumed: this room already ran the same visibility gate the
  // money-gift page applies, and refused otherwise.
  const roomLinksAhead = startAhead(loadRoomLinks({ event, current: 'seat', pabuyaViewerAllowed: true }));
  const ownsAhead = startAhead(eventOwnsCustomQrGuest(admin, event.event_id));
  const hiddenAhead = startAhead(partDoorHidden(admin, event.event_id, 'seat'));
  const publishedAhead = startAhead(guestsMaySeeSeatsFor(admin, event.event_id, { throwOnReadError: true }));
  // 🔑 A4-B11 (owner, Add 34): the invite-link cookie, else the seat the SIGNED-IN account holds here — its own seat only.
  const sessionAhead = t ? null : startAhead(readGuestSessionForEvent(event.event_id));
  const roomLinks = await roomLinksAhead;

  // Gate FIRST — before any token lookup. Unowned events get a friendly prompt
  // and we never confirm whether a token is valid for this wedding.
  const owns = await ownsAhead;
  if (!owns) {
    return (
      <SeatPassShell eventId={event.event_id} roomLinks={roomLinks} displayName={event.display_name} slug={slug} eventDate={theDayFor(event)} eventType={event.event_type}>
        <PromptCard
          title={`No seat pass for this ${noun} yet`}
          body={`The host hasn’t added the Custom QR seat pass for this ${noun}. You’ll find your table on the printed seating signs at the venue.`}
        />
      </SeatPassShell>
    );
  }

  // ── Shape A: a token is in the URL (a freshly scanned QR) ──────────────────
  if (t) {
    // Dual token lookup, both scoped to this event.
    const [{ data: guestRow, error: tokenGuestErr }, { data: tableRow, error: tokenTableErr }] =
      await Promise.all([
      admin
        .from('guests')
        .select('guest_id, event_id')
        .eq('event_id', event.event_id)
        .eq('qr_token', t)
        .is('deleted_at', null)
        .maybeSingle(),
      admin
        .from('event_tables')
        .select('table_id, table_label, event_id')
        .eq('event_id', event.event_id)
        .eq('qr_token', t)
        .maybeSingle(),
    ]);

    // 🔴 A FAILED LOOKUP IS NOT A DEAD TOKEN. Both reads resolve `data: null` on
    // error — the same value as "no such token" — so a database blip told a
    // guest holding a perfectly good QR that their code had been REPLACED, and
    // invited them to go and get another. Of every absence on this page that is
    // the most alarming and the least true.
    if (tokenGuestErr || tokenTableErr) {
      return <SeatCouldNotLoad event={event} slug={slug} roomLinks={roomLinks} />;
    }

    // Dead token — fail CLOSED with a helpful landing instead of a bare 404.
    // The most likely cause is a rotated QR (build ④): the old code died the
    // moment it was replaced, and only the current QR gets you in.
    if (!guestRow && !tableRow) {
      return (
        <SeatPassShell eventId={event.event_id} roomLinks={roomLinks} displayName={event.display_name} slug={slug} eventDate={theDayFor(event)} eventType={event.event_type}>
          <PromptCard
            title="This QR code isn’t active"
            body="It may have been replaced with a new one. If it’s a guest’s personal QR, ask the guest for their current QR — hosts can also reprint it from their dashboard. At the door, the check-in desk can always find guests by name."
          />
        </SeatPassShell>
      );
    }

    // Personal token → never render it directly. Hand off to the claim hop,
    // which consumes the token, signs the guest-session cookie, and redirects
    // to the CLEAN /[slug]/seat (no token) URL. Keeps the per-guest token out
    // of browser history / Referer (mirrors /[slug]/redeem).
    if (guestRow) {
      redirect(`/${slug}/seat/claim?t=${encodeURIComponent(t)}`);
    }

    // 👁 The couple hid "Your seat" on the stage the event is at ("What guests see"): no table is read or shown — the
    // scan goes back to the event's page, the exit the free finders take (`find-seat`, `find-my-table`). A guest's
    // PERSONAL code went through the claim hop just above first, so it still signs them in and records the scan.
    // One reading: `_lib/part-door.server.ts`.
    if (await hiddenAhead) redirect(`/${slug}`);
    drawnOnEveryAnswer(admin, event.event_id, slug);

    // Table hit → stateless public table view (publication-gated below).
    const table = tableRow!; // neither row → answered above; a guest's → redirected above
    const seatedAhead = (await publishedAhead.catch(() => false)) ? startAhead(seatedAtTable(admin, event.event_id, table.table_id)) : null;
    const { tables, tablesFailed, entrance, room } = await readRoom(admin, event.event_id);
    if (tablesFailed) return <SeatCouldNotLoad event={event} slug={slug} roomLinks={roomLinks} />;
    if (!(await publishedAhead) || !seatedAhead) {
      return (
        <SeatPassShell eventId={event.event_id} roomLinks={roomLinks} displayName={event.display_name} slug={slug} eventDate={theDayFor(event)} eventType={event.event_type}>
          <SeatsShowOnTheDay eventDate={knownEventDay(event.event_date, event.event_date_precision)} />
        </SeatPassShell>
      );
    }

    return (
      <PublicTableView
        event={event}
        slug={slug}
        roomLinks={roomLinks}
        seated={await seatedAhead}
        // 🪑 The sign's name is the one the table SHOWS (read in `readTables`), never the stored label.
        table={{ table_id: table.table_id, table_label: tables.find((x) => x.table_id === table.table_id)?.table_label ?? table.table_label }}
        tables={tables}
        entrance={entrance}
        room={room}
      />
    );
  }

  // ── Shape B: clean URL (no token) → personal pass from the session cookie ──
  // 👁 …and none on a stage the couple hid "Your seat" on — the same exit as above. This is where the claim hop lands,
  // so a guest who scanned their own code arrives on the event's page, signed in, with no seat shown.
  if (await hiddenAhead) redirect(`/${slug}`);
  drawnOnEveryAnswer(admin, event.event_id, slug);
  const session = await sessionAhead;
  if (!session || session.event_id !== event.event_id) {
    return (
      <SeatPassShell eventId={event.event_id} roomLinks={roomLinks} displayName={event.display_name} slug={slug} eventDate={theDayFor(event)} eventType={event.event_type}>
        <PromptCard
          title="Open this from your invitation"
          body="Your seat pass is part of your personal invitation. Open your invitation link (or scan your personal QR), then tap your seat pass."
        />
      </SeatPassShell>
    );
  }

  /* ⚡ The room (every guest's, not this one's) and the monogram's plan leave beside the guest's row. */
  const seatsShown = await publishedAhead.catch(() => false);
  const roomAhead = startAhead(readRoom(admin, event.event_id));
  const animatedAhead = seatsShown ? startAhead(eventOwnsAnimatedMonogram(admin, event.event_id)) : null;
  const linkedAhead = startAhead(linkedProfileNamesForEvent(admin, event.event_id));
  const { data: guestRowAsTyped, error: guestErr } = await admin
    .from('guests')
    .select('guest_id, first_name, last_name, event_id, rsvp_status')
    .eq('event_id', event.event_id)
    .eq('guest_id', session.guest_id)
    .is('deleted_at', null)
    .maybeSingle();
  if (guestErr) console.error('[supabase-error] app/[slug]/seat/page.tsx · from:guests.select', guestErr);
  // 🪪 A linked seat wears its person's profile name (owner 2026-12-03).
  const linked = await linkedAhead;
  const guestRow = guestRowAsTyped ? wearProfileNames([guestRowAsTyped], linked)[0]! : guestRowAsTyped;

  // 🔴 THE SHARPEST ONE. A discarded error made a failed read look like "you
  // are not a guest here", so the page told somebody who had just scanned their
  // own invitation to go and open their invitation. Blaming the person holding
  // the correct ticket is worse than admitting the read failed.
  if (guestErr) return <SeatCouldNotLoad event={event} slug={slug} roomLinks={roomLinks} />;

  if (!guestRow) {
    return (
      <SeatPassShell eventId={event.event_id} roomLinks={roomLinks} displayName={event.display_name} slug={slug} eventDate={theDayFor(event)} eventType={event.event_type}>
        <PromptCard
          title="Open this from your invitation"
          body="Your seat pass is part of your personal invitation. Open your invitation link (or scan your personal QR), then tap your seat pass."
        />
      </SeatPassShell>
    );
  }

  // 🔒 Only now: the pass is this guest's, on the list, and the seats are open. A draft's seat is never asked.
  const seatAhead = seatsShown ? startAhead(ownSeat(admin, event.event_id, guestRow.guest_id)) : null;
  const { tables, tablesFailed, entrance, room } = await roomAhead;
  // 🔌 A4-50: a failed table read is not "the floor plan is on its way" — same exit as the table view above.
  if (tablesFailed) return <SeatCouldNotLoad event={event} slug={slug} roomLinks={roomLinks} />;
  // (Here, where the pass always asked it: a rule that could not be read goes to the error page, never "not yet".)
  await publishedAhead;

  return (
    <PersonalPass
      event={event}
      slug={slug}
      guest={guestRow}
      roomLinks={roomLinks}
      seat={seatAhead ? await seatAhead : null}
      hasAnimatedMonogram={animatedAhead ? await animatedAhead : false}
      tables={tables}
      entrance={entrance}
      room={room}
    />
  );
}

/** ⚡ What the shell draws on EVERY answer past the gates — the pulse and the plan's mark: they leave now, and
 *  `PulsedLiveRefresher` and the mark lines take these same answers when the page is drawn. */
function drawnOnEveryAnswer(admin: ReturnType<typeof createAdminClient>, eventId: string, slug: string): void {
  startAhead(eventPulse(slug));
  startAhead(eventSetnayanMark(admin, eventId));
}

/** The room the map draws: its tables, the entrance, and its real shape (🧊 the hall as it is, its tables to scale). */
async function readRoom(admin: ReturnType<typeof createAdminClient>, eventId: string) {
  const [{ rows, failed }, entrance, room] = await Promise.all([
    readTables(admin, eventId),
    fetchEntrance(admin, eventId),
    readRoomShape(admin, eventId),
  ]);
  return { tables: rows, tablesFailed: failed, entrance, room };
}

/**
 * ONE guest's seat (table + chair) and arrival — called only past both gates: the pass is theirs, the seats are open.
 *
 * `failed` — a refused seat read, never "no seat assigned to me yet". 🪑 `chairs` numbers the chair on its whole table, in
 * walking order (`readChairNumbering`): a serpentine's pieces end to end, never "Seat 1" on every piece; refused → the
 * table without a number. `arrived` — guest_checkins (RLS = couple/coordinator/admin, so the admin client); a refused read
 * draws the plain "You're at <table>" line, which claims nothing.
 */
async function ownSeat(admin: ReturnType<typeof createAdminClient>, eventId: string, guestId: string) {
  const [{ data: assignment, error: assignmentErr }, chairs, { data: checkin, error: checkinErr }] = await Promise.all([
    admin
      .from('event_seat_assignments')
      .select('table_id, seat_number')
      .eq('event_id', eventId)
      .eq('guest_id', guestId)
      .maybeSingle(),
    readChairNumbering(admin, eventId),
    admin
      .from('guest_checkins')
      .select('checked_in_at')
      .eq('event_id', eventId)
      .eq('guest_id', guestId)
      .maybeSingle(),
  ]);
  if (assignmentErr) console.error('[supabase-error] app/[slug]/seat/page.tsx · from:event_seat_assignments.select', assignmentErr);
  if (checkinErr) console.error('[supabase-error] app/[slug]/seat/page.tsx · from:guest_checkins.select', checkinErr);
  const tableId = (assignment?.table_id as string | null) ?? null;
  return {
    failed: Boolean(assignmentErr),
    tableId,
    seatNumber: chairs?.of(tableId ?? '', (assignment?.seat_number as number | null) ?? null) ?? null,
    arrived: Boolean(checkin?.checked_in_at),
  };
}

/**
 * The honest answer when a read FAILED, as against a thing that is not there.
 *
 * ⚖ It blames nobody. The three absences this page renders — "open this from
 * your invitation", "your seat is being arranged", "the floor plan is on its
 * way" — each accuse somebody of not having done something: the guest, or the
 * couple. Every one of them was reachable by a database blip, and none of them
 * is recoverable by the person reading it. "Try again" is the only one of the
 * four that is both true and actionable.
 */
function SeatCouldNotLoad({
  event,
  slug,
  roomLinks,
}: {
  event: { event_id?: string | null; display_name: string; event_date: string | null; event_date_precision?: string | null; event_type: string | null };
  slug: string;
  roomLinks: React.ComponentProps<typeof SeatPassShell>['roomLinks'];
}) {
  return (
    <SeatPassShell
      eventId={event.event_id ?? null}
      roomLinks={roomLinks}
      displayName={event.display_name}
      slug={slug}
      eventDate={theDayFor(event)} eventType={event.event_type}
    >
      <PromptCard
        title="We couldn't load your seat pass"
        body="Something went wrong on our side — your seat is fine. Refresh the page, or open it again in a moment."
      />
    </SeatPassShell>
  );
}

// Shared seating fetch. Admin client; constrained to event_id. Same select
// string find-my-table uses.
async function readTables(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
): Promise<{ rows: EventTableRow[]; failed: boolean }> {
  // 🔌 A4-34 (final check, 25 Nov): the guest-safe seat-plan reader (`lib/seating.ts` `fetchPublicTables` — fetchTables' order, its
  // capacity and coordinate clean-up). This page had its own copy that SHADOWED the shared name. A refused read is
  // still told apart from "no tables yet" — the shared reader throws, and this page answers with SeatCouldNotLoad.
  // 🪑 …each under the name it SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts); a refused read of the
  // names is a refused read too.
  // 🐍 15 Dec 2026: a serpentine saved apart stands welded on the pass's map, as on "Your seat" and the host's plan
  // (`rejoinedGuestMapTables` — display only; it never throws: a refused read of the sets leaves the tables as saved).
  try {
    const saved = await guestTablesWithShownNames(admin, eventId, await fetchPublicTables(admin, eventId));
    return { rows: await rejoinedGuestMapTables(admin, eventId, saved), failed: false };
  } catch {
    return { rows: [], failed: true };
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Personal pass — the paid, per-guest surface (name · seat · route · bloom).
// ─────────────────────────────────────────────────────────────────────────

type EventRow = {
  event_id: string;
  display_name: string;
  slug: string;
  event_date: string | null;
  event_date_precision?: string | null;
  venue_name: string | null;
  /** Already SELECTed above (it gates the surface); it was simply never
   *  declared here. Needed so the seat plates can ask this event type for its
   *  own word instead of saying "the couple" at a graduation. */
  event_type: string | null;
  monogram_text: string | null;
  monogram_color: string | null;
  monogram_font_key: string | null;
  monogram_style: string | null;
  monogram_frame_key: string | null;
};

async function PersonalPass({
  event,
  slug,
  guest,
  roomLinks,
  seat,
  hasAnimatedMonogram,
  tables,
  entrance,
  room,
}: {
  event: EventRow;
  slug: string;
  guest: { guest_id: string; first_name: string | null; last_name: string | null; rsvp_status: string | null };
  roomLinks: RoomLink[];
  /** This guest's own seat (`ownSeat`); null = the couple has not opened the seats, so it was never asked. */
  seat: Awaited<ReturnType<typeof ownSeat>> | null;
  hasAnimatedMonogram: boolean;
  tables: EventTableRow[];
  entrance: EntrancePos;
  /** 🧊 The room's real shape (`readRoomShape`); null = the plain 4:3 map. */
  room: YourSeatRoomShape | null;
}) {
  const firstName = (guest.first_name?.trim() || 'there') as string;
  // Who is throwing this event, in this event type's own word. Wedding →
  // 'couple', so both plates below are byte-identical for a wedding.
  const words = await eventWordsFor(event.event_type);

  // PUBLICATION gate — a DRAFT plan must not reveal the guest's room/seat. The
  // guest's NAME is fine to greet; the room + seat marker stay hidden until the
  // couple publishes the seating pack. (The /claim hop already recorded the
  // personal scan; no scan insert here.)
  if (!seat) {
    // 🪑 The one waiting state, for a named guest too (owner 2026-10-11) — this branch had a card of its own, with
    // no word that an event with no date has no day yet.
    return (
      <SeatPassShell eventId={event.event_id} roomLinks={roomLinks} displayName={event.display_name} slug={slug} eventDate={theDayFor(event)} eventType={event.event_type} notComing={guest.rsvp_status === 'declined'}>
        <SeatsShowOnTheDay eventDate={knownEventDay(event.event_date, event.event_date_precision)} />
      </SeatPassShell>
    );
  }
  if (seat.failed) return <SeatCouldNotLoad event={event} slug={slug} roomLinks={roomLinks} />;

  const { tableId: targetTableId, seatNumber, arrived } = seat;
  const targetTable = tables.find((t) => t.table_id === targetTableId) ?? null;

  const mono = resolveMonogram(event);
  const hasPakanta = await eventOwnsPakanta(createAdminClient(), event.event_id); // stub → false

  if (tables.length === 0) {
    return (
      <SeatPassShell eventId={event.event_id} roomLinks={roomLinks} displayName={event.display_name} slug={slug} eventDate={theDayFor(event)} eventType={event.event_type} notComing={guest.rsvp_status === 'declined'}>
        <PromptCard
          title="The floor plan is on its way"
          body={`${words.TheHost} is still arranging the venue layout. Check back closer to the day — your seat pass will appear here.`}
        />
      </SeatPassShell>
    );
  }

  return (
    <SeatPassShell eventId={event.event_id} roomLinks={roomLinks} displayName={event.display_name} slug={slug} eventDate={theDayFor(event)} eventType={event.event_type} notComing={guest.rsvp_status === 'declined'} pulseGuest={{ eventId: event.event_id, guestId: guest.guest_id }}>
      <div className="space-y-6">
        <ArrivalBloom
          firstName={firstName}
          tableLabel={targetTable?.table_label ?? null}
          monogramText={mono.text}
          monogramColor={mono.color}
          fontFamily={mono.fontFamily}
          fontStyle={mono.fontStyle}
          hasAnimatedMonogram={hasAnimatedMonogram}
          hasPakanta={hasPakanta}
          arrived={arrived}
          solemn={words.solemn}
        />

        {/* 🔕 A4-52 (owner, Add 34): the alerts ask stays hidden until something sends them (lib/table-change-alerts.ts). */}
        {TABLE_CHANGE_ALERTS_SEND ? <GuestPushPrompt /> : null}

        <header className="space-y-2 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-terracotta-700">
            Your seat pass
          </p>
          {targetTable ? (
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              You&rsquo;re at{' '}
              <span className="text-gild">{targetTable.table_label}</span>
              {seatNumber !== null ? (
                <span className="ml-2 align-middle text-base font-medium text-ink/70">
                  · Seat {seatNumberWords(seatNumber)}
                </span>
              ) : null}
            </h1>
          ) : (
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Your seat is being arranged
            </h1>
          )}
          {event.venue_name ? (
            <p className="inline-flex items-center justify-center gap-1.5 text-sm text-ink/70">
              <MapPin aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
              {event.venue_name}
            </p>
          ) : null}
        </header>

        <WayfindingMap tables={tables} entrance={entrance} targetTableId={targetTableId} room={room ?? undefined} walk={1} />

        {targetTable ? (
          <p className="flex items-center justify-center gap-2 text-center text-sm text-ink/65">
            <DoorOpen aria-hidden className="h-4 w-4 shrink-0 text-terracotta" strokeWidth={1.75} />
            Walk in from the entrance and follow the dotted path to your table.
          </p>
        ) : (
          <p className="rounded-xl border border-dashed border-ink/15 bg-cream p-4 text-center text-sm text-ink/70">
            You haven&rsquo;t been seated at a table yet.{' '}
            {`Once ${words.theHost} seats you, your spot lights up on this map.`}
          </p>
        )}

        <BackLink slug={slug} />
      </div>
    </SeatPassShell>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Public table view — the table-sign surface (label · occupants · route).
// No bloom, no animated/Pakanta enrichment; static monogram welcome only.
// ─────────────────────────────────────────────────────────────────────────

/** Who sits at this table — first name + last initial only. No emails, no QR
 *  tokens, no plus-one internal flags. Mirrors what the physical table sign
 *  already shows in the room. Asked only while the seats are open.
 *  🔌 "No one has been seated here yet." is said of a table that was READ
 *  (2026-10-11): null = a read was refused, never "nobody sits there". */
async function seatedAtTable(admin: ReturnType<typeof createAdminClient>, eventId: string, tableId: string): Promise<string[] | null> {
  const linkedAhead = startAhead(linkedProfileNamesForEvent(admin, eventId));
  const { data: assignments, error: assignmentsErr } = await admin
    .from('event_seat_assignments')
    .select('guest_id, seat_number')
    .eq('event_id', eventId)
    .eq('table_id', tableId)
    .order('seat_number', { ascending: true });
  if (assignmentsErr) {
    console.error('[supabase-error] app/[slug]/seat/page.tsx · from:event_seat_assignments.select (table view)', assignmentsErr);
    return null;
  }
  const guestIds = (assignments ?? []).map((a) => a.guest_id as string);
  if (guestIds.length === 0) return [];
  const { data: guests, error: occupantsErr } = await admin
    .from('guests')
    .select('guest_id, first_name, last_name')
    .eq('event_id', eventId)
    .in('guest_id', guestIds)
    .is('deleted_at', null);
  if (occupantsErr) {
    console.error('[supabase-error] app/[slug]/seat/page.tsx · from:guests.select (table view)', occupantsErr);
    return null;
  }
  const byId = new Map(
    wearProfileNames(guests ?? [], await linkedAhead).map((g) => [g.guest_id as string, g as { first_name: string | null; last_name: string | null }]),
  );
  return guestIds
    .map((id) => byId.get(id))
    .filter((g): g is { first_name: string | null; last_name: string | null } => Boolean(g))
    .map((g) => publicDisplayName(g.first_name, g.last_name))
    .filter(Boolean);
}

// No scan_events insert on the table path: scan_events.guest_id is NOT NULL,
// and the table QR carries no guest, so the insert would always fail. Table
// scans are anonymous public wayfinding — there's no per-guest analytics to
// record. (The personal path's scan is recorded by the /claim hop.)
function PublicTableView({
  event,
  slug,
  roomLinks,
  seated: occupants,
  table,
  tables,
  entrance,
  room,
}: {
  event: EventRow;
  slug: string;
  roomLinks: RoomLink[];
  /** `seatedAtTable` — null when it could not be read. */
  seated: string[] | null;
  table: { table_id: string; table_label: string };
  tables: EventTableRow[];
  entrance: EntrancePos;
  /** 🧊 The room's real shape (`readRoomShape`); null = the plain 4:3 map. */
  room: YourSeatRoomShape | null;
}) {
  if (!occupants) return <SeatCouldNotLoad event={event} slug={slug} roomLinks={roomLinks} />;

  const mono = resolveMonogram(event);

  return (
    <SeatPassShell eventId={event.event_id} roomLinks={roomLinks} displayName={event.display_name} slug={slug} eventDate={theDayFor(event)} eventType={event.event_type} avatarHref={guestAvatarsEnabled() ? `/${slug}/avatar` : null}>
      <div className="space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <EventMonogramBadge
            text={mono.text}
            color={mono.color}
            fontFamily={mono.fontFamily}
            fontStyle={mono.fontStyle}
          />
          <p className="font-serif text-xl italic text-terracotta-700 sm:text-2xl">Welcome</p>
        </div>

        <header className="space-y-2 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-terracotta-700">
            Table view
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            <span className="text-gild">{table.table_label}</span>
          </h1>
          {event.venue_name ? (
            <p className="inline-flex items-center justify-center gap-1.5 text-sm text-ink/70">
              <MapPin aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
              {event.venue_name}
            </p>
          ) : null}
        </header>

        <WayfindingMap tables={tables} entrance={entrance} targetTableId={table.table_id} room={room ?? undefined} walk={1} />

        {occupants.length > 0 ? (
          <section className="rounded-2xl border border-ink/10 bg-cream p-5 sm:p-6">
            <p className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.18em] text-ink/70">
              <Users aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
              Seated here
            </p>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm text-ink/75 sm:grid-cols-3">
              {occupants.map((name, i) => (
                <li key={i} className="truncate">
                  {name}
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className="rounded-xl border border-dashed border-ink/15 bg-cream p-4 text-center text-sm text-ink/70">
            No one has been seated here yet.
          </p>
        )}

        <p className="rounded-xl border border-dashed border-ink/15 bg-cream p-4 text-center text-sm text-ink/70">
          Scanning your <span className="font-medium text-ink/80">personal</span> QR shows your
          exact seat.{' '}
          <Link href={`/${slug}`} className="font-medium text-terracotta-700 hover:underline">
            Open your invitation
          </Link>
          .
        </p>
      </div>
    </SeatPassShell>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Static monogram badge for the public table view's welcome (no animation /
// no client island). Mirrors the landing-hero static circle.
// ─────────────────────────────────────────────────────────────────────────

function EventMonogramBadge({
  text,
  color,
  fontFamily,
  fontStyle,
}: {
  text: string;
  color: string;
  fontFamily?: string;
  fontStyle?: 'italic' | 'normal';
}) {
  return (
    <span
      aria-hidden
      className="inline-flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 bg-cream text-2xl font-semibold"
      style={{
        color,
        borderColor: color,
        fontFamily: fontFamily ?? "ui-serif, Georgia, serif",
        fontStyle: fontStyle ?? 'italic',
      }}
    >
      {text}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Chrome — self-contained guest-microsite shell (does NOT import from the
// [slug] page, mirroring find-my-table's Shell to stay decoupled).
// ─────────────────────────────────────────────────────────────────────────

async function SeatPassShell({
  eventId = null,
  displayName,
  slug,
  eventDate,
  eventType,
  roomLinks,
  avatarHref = null,
  pulseGuest = null,
  notComing = false,
  children,
}: {
  /** 🏷 The event — its plan decides the Setnayan mark (`EventSetnayanMarkLine`, Build 6 Lane L). */
  eventId?: string | null;
  displayName: string;
  slug: string;
  /** ⏱ The Day's two instants from the one clock (`theDayFor(event)`) — the live re-draw runs while The Day is open. */
  eventDate: TheDayWhen;
  /** 🕊 A wake never says "See you soon." beside the name of the one who died. */
  eventType: string | null;
  /** The seated guest, when this state shows their pass — their own arrival re-draws it (live-day polling). */
  pulseGuest?: { eventId: string; guestId: string } | null;
  /** This guest said they cannot come — "See you soon." is not said to them. */
  notComing?: boolean;
  /** THE SECOND DOOR into the avatar maker (owner 2026-09-06). The venue page's
   *  header link was the only one; a guest who opens their seat pass and never
   *  the 3D room never learned they could make an avatar. Null → no link (the
   *  flag is off, or this state has no seated guest to make one for). */
  avatarHref?: string | null;
  /** REQUIRED on purpose: an optional prop here would let a branch ship without
   *  a way out, which is the exact defect this closes. */
  roomLinks: RoomLink[];
  children: React.ReactNode;
}) {
  const dayOver = theDayIsOverAt(eventDate);
  const { solemn } = await eventWordsFor(eventType);
  return (
    <main className="min-h-dvh bg-cream text-ink">
      {/* Day-of: when a coordinator reseats a guest during the reception, poll for
          the new table so the Seat Pass matches find-my-table (renders null). */}
      <PulsedLiveRefresher slug={slug} eventDate={eventDate} guest={pulseGuest} renderedAt={renderBegan()} />
      <header className="border-b border-ink/10 bg-cream/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href={`/${slug}`} className="flex min-h-[44px] items-center gap-2 text-ink">
            <EventHubHeaderBrand eventId={eventId} />
          </Link>
          <span className="font-mono text-xs uppercase tracking-[0.15em] text-ink/70">
            {displayName}
          </span>
        </div>
      </header>
      {/* 📶 R18 — saved for offline with the rest of this guest's Event Hub (the viewer's own copy only). */}
      <RoomSavedMark slug={slug} />
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">{children}</div>
      <footer className="border-t border-ink/10 px-4 py-8 text-center">
        {/* 🕯 "See you soon." is a promise of a day still ahead — hidden once The Day has closed (owner 20 Dec 2026:
            "hide it"), and never said to a guest who is not coming. */}
        {dayOver || notComing || solemn ? null : <p className="font-serif text-lg italic text-terracotta-700">See you soon.</p>}
        <EventSetnayanMarkLine eventId={eventId} className={`${dayOver || notComing ? '' : 'mt-3 '}text-xs text-ink/70`} />
      </footer>
      {avatarHref ? (
        <p className="px-4 pb-4 text-center text-sm">
          <Link href={avatarHref} className="text-ink/70 underline-offset-2 hover:text-ink hover:underline">
            Make your avatar
          </Link>
        </p>
      ) : null}
      <RoomFooter links={roomLinks} />
    </main>
  );
}

function PromptCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-ink/10 bg-cream p-6 text-center sm:p-8">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="mx-auto mt-3 max-w-prose text-sm text-ink/70">{body}</p>
    </div>
  );
}

function BackLink({ slug }: { slug: string }) {
  // Personal pass: link back to the invitation. The /claim hop already set the
  // cookie when the QR was scanned through it; this is just navigation.
  return (
    <div className="text-center">
      <OpenMyInvitation slug={slug} />
    </div>
  );
}
