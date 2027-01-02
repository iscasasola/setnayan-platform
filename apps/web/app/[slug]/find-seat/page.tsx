import type { RoomLink } from '../_lib/room-links';
import { SITE_URL } from '@/lib/feature-pages/seo';
import { RoomFooter } from '../_components/room-footer';
import { loadRoomLinks } from '../_lib/room-links.server';
import { partDoorHidden } from '../_lib/part-door.server';
import { loadEventShell, loadGuestLook } from '../_lib/loaders';
import { notFound, redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { guestsMaySeeSeatsFor } from '@/lib/guests-may-see-seats';
import { resolveProfile, surfaceEnabled } from '@/lib/event-type-profile';
import { eventWordsFromProfile } from '../_lib/event-words';
import { canViewSlugEvent } from '@/lib/slug-access';
import { readGuestViewerForEvent } from '@/lib/guest-one-path.server';
import { DEFAULT_ENTRANCE, fetchEntrance } from '@/lib/indoor-blueprint';
import type { GuestSeatView } from '@/lib/guest-seat-view';
import type { Lab3DBooth } from '@/lib/seating-3d';
import type { EventTableRow } from '@/lib/seating';
import { renderInvitationQrSvg } from '@/lib/qr';
import { resolveMonogram } from '@/lib/monogram';
import { fromTheDay } from '@/lib/guests-arrive';
import { eventDateWords, knownEventDay } from '@/lib/event-date-words';
import { clockPartOpen, theDayIsOverAt } from '@/lib/event-clock';
import { eventClockNow, theDayFor } from '@/lib/event-clock.server';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { fetchPublicScheduleBlocks, formatBlockTimeRange } from '@/lib/schedule';
import { INVITE_THEMES } from '@/lib/invite-themes';
import { LiveRefresher } from '@/app/_components/live-refresher';
import { pulseBaseline } from '@/lib/event-pulse.server';
import {
  chairsAtTable,
  checkedInClock,
  findSeatMode,
  postmarkDate,
  publicDisplayName,
  seatsStillOpen,
  type SeatViewerKind,
} from '@/lib/find-your-seat';
import { NameSearch } from './_components/name-search';
import { RefreshOnReturn } from './_components/refresh-on-return';
import { Lace, RoomPlaceholder, SeatFrame } from './_components/seat-frame';
import { SeatBackLink } from './_components/seat-back-link';
import { findSeatBackHref } from './_lib/back-to-the-invitation';
import { YourSeat, type Tablemate } from './_components/your-seat';
import type { DoorPassData } from './_components/door-pass';
import { SeatsShowOnTheDay } from '../_components/seats-show-on-the-day';
import { ticketName } from '@/lib/name-style';
import { loadNameStyle } from '@/lib/name-style.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { companionNames } from '@/lib/extra-seats';
import { linkedProfileNamesForEvent } from '@/lib/linked-profile-names';
import { wearProfileNames } from '@/lib/formal-name';
import { venueSceneUrl, type YourSeatRoomShape } from '@/lib/your-seat-room';
import { loadYourSeatPicture } from '@/lib/your-seat-picture.server';
import { guestAvatarsEnabled } from '@/lib/venue-avatars';
import { RoomSavedMark } from '../_components/room-saved-mark';
import { startAhead } from '@/lib/start-ahead';
import { ServerTimer } from '@/lib/server-timing';

export const metadata = { title: 'Find your seat' };

// Personal for a key holder, and the search is dynamic — never statically cached.
export const dynamic = 'force-dynamic';

/**
 * /[slug]/find-seat — "Find your seat", in the couple's theme, with your key or
 * without (owner 2026-09-27, "ok to all" — spec corpus `DECISION_LOG.md` row
 * "FIND YOUR SEAT, REDESIGNED", prototype `prototypes/find_your_seat_2026-09-27.html`).
 *
 * WHO IS ASKING decides the screen, through the ONE resolver the event page
 * uses (`resolveGuestViewer`, lib/guest-one-path.ts, via
 * `readGuestViewerForEvent`): the guest-session cookie a key minted
 * (`setnayan_guest_session`), or a signed-in account bound to a seat here
 * (`event_members`, member_type 'guest'). No new session, no new column.
 *
 *   · key holder → section A: their seat, straight away, NO FIELD (A1 before the
 *     day · A2 on the day · A4 not seated yet), read from their OWN
 *     `event_seat_assignments` row; tablemates from their own table only, as
 *     first name + last initial; the on-screen door pass (A3);
 *   · anonymous  → section B: the exact-full-name search (B1–B3), which reveals
 *     a table and the room and never a name; or B5 when nothing is published.
 *
 * 💰 FREE, ALL OF IT (decision (5)): the table, the map and the door pass. This
 * page never asks for CUSTOM_QR_GUEST — only the printed branded QR cards stay
 * paid, on `/[slug]/seat`. Pinned by `find-seat-is-free-and-private.test.ts`.
 *
 * Read safety: the event is resolved by slug through the cached shell loader
 * (the layout already read it); seat reads use the admin client and are scoped
 * by the viewer's OWN guest_id — the id the resolver returned, never input.
 * Nothing on the anonymous path reads a guest: its lookup is the SECURITY
 * DEFINER `public_seat_lookup()` RPC behind `/api/seat-lookup/[slug]`.
 */

type Props = {
  params: Promise<{ slug: string }>;
  /** Only the invitation's own view params are read (`findSeatBackHref`) —
   *  carried back so "Back to the invitation" returns to the same stage. */
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

/** 🪑 The chairs the guest's table has (`chairsAtTable`), or null when its row could not be read (said in the log). */
function chairsOrNoCount(read: { data: unknown; error: { message: string } | null }, eventId: string): number | null {
  if (read.error) {
    logQueryError('find-seat.chairs', read.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  return chairsAtTable(read.data as { capacity?: unknown; removed_seats?: unknown } | null);
}

export default async function FindSeatPage({ params, searchParams }: Props) {
  const { slug } = await params;
  if (!slug) notFound();
  // ⏱ One timing line per render (lib/server-timing.ts) — the walk measured this page and nothing here said where (F7,
  // 2026-12-08).
  const timer = new ServerTimer('slug/find-seat');
  // ⬅ The invitation itself, with its Event Bar — never its front cover.
  const backHref = findSeatBackHref(slug, searchParams ? await searchParams : null);

  const event = await loadEventShell(slug);
  if (!event) notFound();
  // Iteration 0053: public guest pages under /[slug] are the 'website' surface.
  const profile = await resolveProfile(event.event_type);
  if (!surfaceEnabled(profile, 'website')) notFound();
  // 🪑 Seat rooms exist only for kinds that seat people — see seat/page.tsx for
  // the full rule and the writer half that makes narrowing this safe.
  if (!surfaceEnabled(profile, 'seating')) notFound();
  const words = eventWordsFromProfile(profile);

  // Visibility gate (owner 2026-06-20): a private (pre-launch) page's couple
  // data never leaks through this sub-route. Strangers bounce to /[slug] (the
  // lock screen); by the day the page is launched, so the venue QR still works.
  if (!(await canViewSlugEvent(event.event_id, event.landing_page_visibility))) {
    redirect(`/${slug}`);
  }

  const admin = createAdminClient();
  // 🧯 When this render BEGAN — the pulse baseline is compared against it (live-day polling).
  const renderedAt = new Date().toISOString();
  const names = event.display_name?.trim() || words.theHost;

  // 🪑 The seat gate — ONE rule (`guestsMaySeeSeatsFor`, owner 2026-09-30:
  // "seatplan will show on the date of the event"): open from 00:00 Manila on
  // the event's day, or earlier only if the couple turned on "Show guests their
  // seats early". A failed read goes to the error boundary, never "not yet".
  const published = await guestsMaySeeSeatsFor(admin, event.event_id, { throwOnReadError: true });
  // 👁 The couple hid "Find your seat" on the stage the event is at ("What guests see"): a guest who kept this address
  // goes back to the event's page — the exit this page already takes above. One reading: `_lib/part-door.server.ts`.
  if (await partDoorHidden(admin, event.event_id, 'seat')) redirect(`/${slug}`);

  /* ⚡ Who is looking and the event's look leave beside the room (2026-12-08, walk F7): neither needs the other's
     answer. Still asked only past the gate and the hidden part; awaited once the room is read. */
  const viewerAndLookAhead = startAhead(
    Promise.all([readGuestViewerForEvent(event.event_id), loadGuestLook(slug).catch(() => null)]),
  );
  /* ⚡ The pulse this page hands its phone leaves here too, when seats are shown (every such page carries it). It is
     remembered for a few seconds only, so most guests ask it anew: awaited last, that was two more round trips at the
     very end. Read before the seats, never after: a change in between makes the phone ask again, it is never missed. */
  let pulseAhead = published ? startAhead(pulseBaseline(slug, null, renderedAt)) : null;

  // The published room — tables, entrance, its real shape, how the couple chose guests see their seat, the booths — for
  // the map. Never read for a draft: a draft plan reveals nothing (the RPC's and `/seat`'s own rule). The one reader
  // the event hub's "Your table" block uses too (`loadYourSeatPicture`). A failed table read throws to the error boundary.
  let tables: EventTableRow[] = [];
  // (Once seats are published the picture carries the entrance itself — it is no longer read twice.)
  let entrance = published ? DEFAULT_ENTRANCE : await fetchEntrance(admin, event.event_id);
  let roomShape: YourSeatRoomShape | null = null;
  let seatView: GuestSeatView = 'both';
  let booths: Lab3DBooth[] = [];
  if (published) {
    ({ tables, entrance, roomShape, seatView, booths } = await loadYourSeatPicture(admin, event.event_id));
  }

  const [viewer, look] = await viewerAndLookAhead;
  const viewerKind: SeatViewerKind = viewer.kind;
  const postmark =
    look?.theme && INVITE_THEMES[look.theme]?.ornament === 'lace-postmark' ? postmarkDate(knownEventDay(event.event_date, event.event_date_precision)) : null;

  // ── B · THE OPEN LINK ────────────────────────────────────────────────────
  if (viewer.kind === 'anonymous') {
    const roomLinks = await loadRoomLinks({ event, current: 'seat', pabuyaViewerAllowed: true });
    const mode = findSeatMode({ viewer: 'anonymous', published, tableId: null });
    timer.mark('anonymous');
    timer.flush();
    return (
      <SeatFrame
        slug={slug}
        backHref={backHref}
        who={names}
        postmark={mode === 'search' ? null : postmark}
        roomFooter={<RoomFooter links={roomLinks} />}
        names={names}
        dayOver={theDayIsOverAt(theDayFor(event))}
      >
        {mode === 'search' ? (
          <NameSearch
            slug={slug}
            names={names}
            postmark={postmark}
            eventDate={theDayFor(event)}
            tables={tables}
            entrance={entrance}
            room={roomShape}
            pulse={pulseAhead ? await pulseAhead : null}
          />
        ) : (
          <NotPostedYet slug={slug} backHref={backHref} eventDate={knownEventDay(event.event_date, event.event_date_precision)} />
        )}
      </SeatFrame>
    );
  }

  // ── A · SOMEBODY WE KNOW ─────────────────────────────────────────────────
  // Seats not shown yet: only somebody we know gets a page that updates by itself, so it is asked from here.
  pulseAhead ??= startAhead(pulseBaseline(slug, null, renderedAt));
  const guestId = viewer.session.guest_id;
  const linkedAhead = linkedProfileNamesForEvent(admin, event.event_id);
  const [{ data: guestAsTyped, error: guestErr }, { data: assignment, error: assignmentErr }, { data: seatRowsAsTyped, error: seatRowsErr }] = await Promise.all([
    admin
      .from('guests')
      .select('guest_id, name_prefix, first_name, middle_name, last_name, name_suffix, display_name, qr_token, plus_one_allowed, plus_one_name, rsvp_status')
      .eq('event_id', event.event_id)
      .eq('guest_id', guestId)
      .is('deleted_at', null)
      .maybeSingle(),
    admin
      .from('event_seat_assignments')
      .select('table_id')
      .eq('event_id', event.event_id)
      .eq('guest_id', guestId)
      .maybeSingle(),
    // 🪑 Who they bring is their seat ROWS — every one (lib/extra-seats.ts `companionNames`), never the one-name mirror.
    admin
      .from('guests')
      .select('guest_id, plus_one_of_guest_id, first_name, last_name, plus_one_name_confirmed_at, rsvp_status, created_at')
      .eq('event_id', event.event_id)
      .eq('plus_one_of_guest_id', guestId)
      .is('deleted_at', null),
  ]);
  // 🪪 A linked seat wears its person's profile name (owner 2026-12-03) — the greeting and the party line alike.
  const linked = await linkedAhead;
  const guest = guestAsTyped ? wearProfileNames([guestAsTyped], linked)[0]! : guestAsTyped;
  const seatRows = seatRowsAsTyped ? wearProfileNames(seatRowsAsTyped, linked) : seatRowsAsTyped;
  // 🔴 A failed read is not "you are not seated" — throw, never draw A4 over it.
  if (guestErr) throw new Error(`find-seat: could not read the guest: ${guestErr.message}`);
  if (assignmentErr) throw new Error(`find-seat: could not read the seat: ${assignmentErr.message}`);
  // 🪑 Who they bring, refused: logged, and the pass leaves its party line off (below) — never a guessed party.
  if (seatRowsErr) logQueryError('find-seat.seats', seatRowsErr, { event_id: event.event_id }, 'graceful_degrade');
  if (!guest) redirect(`/${slug}`); // removed from the list since the key was issued

  const firstName = guest.first_name?.trim() || 'there';
  const guestToken = (guest.qr_token as string | null) ?? viewer.session.qr_token;
  // ⚡ The room links leave now, beside the table's reads below; awaited after them (2026-12-08, walk F7).
  const roomLinksAhead = startAhead(
    loadRoomLinks({
      event,
      current: 'seat',
      guestToken,
      pabuyaViewerAllowed: true,
    }),
  );

  const tableId = (assignment?.table_id as string | null) ?? null;
  const mode = findSeatMode({ viewer: viewerKind, published, tableId });
  const table = mode === 'your_seat' ? (tables.find((t) => t.table_id === tableId) ?? null) : null;

  // ⏱ Seats open when The Day opens (the one clock, owner ruling 1 — 06:00 on the day, venue time, by default, through
  // the last day); the couple's early-seats switch (`published`, above) still opens the plan sooner.
  const venueTz = eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude);
  const seatClock = event.event_date ? eventClockNow(event) : null;
  const dayOf = seatClock ? clockPartOpen(seatClock, 'seats') : false;
  /* 🕰 The Day has closed — a guest never seated is told so, with no "updates by itself" promise (F8). */
  const dayIsOver = seatClock !== null && Number.isFinite(seatClock.closesMs) && seatClock.nowMs >= seatClock.closesMs;

  // Own table only — first name + last initial, the viewer first.
  let mates: Tablemate[] = [];
  /** 🪑 The chairs the guest's table has (removed chairs gone), or null when that could not be read. */
  let tableChairs: number | null = null;
  let pass: DoorPassData | null = null;
  let doorsOpenLabel: string | null = null;
  if (table) {
    /* ⚡ The pass's other reads — the check-in and the QR, the Name style, the day's first block — need only the
       table; they leave beside who sits there (2026-12-08, walk F7) and are awaited on the lines that always awaited
       them, so a refused read is said where it always was. */
    const checkinAndQrAhead = startAhead(
      Promise.all([
        Promise.resolve(
          admin
            .from('guest_checkins')
            .select('checked_in_at')
            .eq('event_id', event.event_id)
            .eq('guest_id', guestId)
            .maybeSingle(),
        ),
        renderInvitationQrSvg({
          appUrl: SITE_URL,
          slug: event.slug ?? slug,
          qrToken: guestToken,
        }),
      ]),
    );
    const nameStyleAhead = startAhead(loadNameStyle(admin, event.event_id, 'find-seat'));
    const blocksAhead = dayOf ? startAhead(fetchPublicScheduleBlocks(admin, event.event_id, true).catch(() => [])) : null;
    // (Named for the TABLE: the guest's own `seatRows` — who they bring — is the party line's, below.)
    const [{ data: tableSeatRows, error: seatErr }, chairsRead] = await Promise.all([
      admin
        .from('event_seat_assignments')
        .select('guest_id, seat_number')
        .eq('event_id', event.event_id)
        .eq('table_id', table.table_id)
        .order('seat_number', { ascending: true }),
      // 🪑 The chairs this table HAS: its capacity less the chairs taken away (`chairsAtTable`). Beside the read above,
      // so the page waits no longer. A refused read says no count, never a wrong one.
      admin.from('event_tables').select('capacity, removed_seats').eq('event_id', event.event_id).eq('table_id', table.table_id).maybeSingle(),
    ]);
    if (seatErr) throw new Error(`find-seat: could not read the table: ${seatErr.message}`);
    tableChairs = chairsOrNoCount(chairsRead, event.event_id);
    const ids = (tableSeatRows ?? []).map((r) => r.guest_id as string);
    if (ids.length > 0) {
      // 🔒 DELIBERATELY NARROW (baselined in dup-rule.baseline.txt): a tablemate
      // is shown as first name + last initial and nothing else, so the read
      // takes nothing else — no display name, role or pairing of other guests.
      const { data: people, error: peopleErr } = await admin
        .from('guests')
        .select('guest_id, first_name, last_name')
        .eq('event_id', event.event_id)
        .in('guest_id', ids)
        .is('deleted_at', null);
      if (peopleErr) throw new Error(`find-seat: could not read the table's guests: ${peopleErr.message}`);
      const byId = new Map((people ?? []).map((g) => [g.guest_id as string, g]));
      mates = ids
        .map((id) => {
          const g = byId.get(id);
          return g ? { name: publicDisplayName(g.first_name, g.last_name), you: id === guestId } : null;
        })
        .filter((m): m is Tablemate => Boolean(m && m.name))
        .sort((a, b) => Number(b.you) - Number(a.you));
    }

    const [{ data: checkin, error: checkinErr }, qrSvg] = await checkinAndQrAhead;
    const checkedIn = (checkin?.checked_in_at as string | null) ?? null;
    /* 🪑 "party of N" counts EVERY named seat who is coming (2026-10-22: a guest bringing two printed "party of 2" with
       one name, from the one-name mirror). A refused read omits the line — never a guessed party. */
    const companions = seatRowsErr ? [] : companionNames(guest, seatRows ?? []);
    const companionWords = companions.map((n) => {
      const parts = n.split(/\s+/);
      return publicDisplayName(parts[0] ?? n, parts.slice(1).join(' ') || null);
    });
    pass = {
      names,
      dateLabel: eventDateWords(event.event_date, event.event_date_precision) || null,
      tableLabel: table.table_label,
      /* 🪪 A PASS PRINTS THE FULL NAME, in the event's Name style — the same rule as the Digital and Printed ticket
         (`ticketName`). "Shown as" never replaces it (owner 2026-10-20, DECISION_LOG "THE INVITATION PRINTS A GUEST'S
         FULL NAME — SHOWN AS NEVER REPLACES IT"). */
      guestName: ticketName(guest, await nameStyleAhead),
      partyLine: companions.length > 0 ? `party of ${companions.length + 1} · ${companionWords.join(', ')}` : null,
      qrSvg,
      seal: resolveMonogram(event).text,
      checkedInAt: checkinErr ? null : checkedInClock(checkedIn, venueTz),
      checkInUnread: Boolean(checkinErr),
    };

    if (blocksAhead) {
      const blocks = fromTheDay(await blocksAhead, knownEventDay(event.event_date, event.event_date_precision));
      const first = blocks[0]?.start_at ? formatBlockTimeRange(blocks[0].start_at, null) : '';
      doorsOpenLabel = first ? `Today · doors open ${first.toLowerCase()}` : null;
    }
  }

  const roomLinks: RoomLink[] = await roomLinksAhead;
  const venueHref = roomLinks.find((l) => l.key === 'venue')?.href ?? null;
  // 🧊 The same room /venue draws, asked by the page when the guest taps 3D (the endpoint /venue already polls).
  const sceneUrl = venueHref ? venueSceneUrl(slug, guestToken) : null;
  timer.mark('guest');
  timer.flush();

  const who = viewer.kind === 'seat' ? `Signed in · ${firstName}` : `For ${firstName}`;
  const venueName = event.venue_name?.trim() || null;
  const dateLabel = eventDateWords(event.event_date, event.event_date_precision) || null;
  const occasionLine = [venueName, dateLabel].filter(Boolean).join(' · ') || null;

  return (
    <SeatFrame
      slug={slug}
      backHref={backHref}
      who={who}
      postmark={dayOf ? null : postmark}
      roomFooter={<RoomFooter links={roomLinks} />}
      names={names}
      footer={!(dayOf && table)}
      dayOver={theDayIsOverAt(theDayFor(event))}
      notComing={guest.rsvp_status === 'declined'}
    >
      {/* 📶 R18 — saved for offline with the rest of this guest's Event Hub (the viewer's own copy only). */}
      <RoomSavedMark slug={slug} />
      {/* A reseat on the day shows without a reload (PR 5); and a guest seated
          while the page sits open in a tab sees it when they come back to it —
          "No need to check back — this updates by itself" (A4) is a promise. */}
      <LiveRefresher
        eventDate={theDayFor(event)}
        slug={slug}
        pulse={await pulseAhead}
      />
      <RefreshOnReturn />
      {/* 🪑 ONE WAITING STATE, FOR EVERY VIEWER (owner 2026-10-11; the tester's walk as a named guest): before seats
          are shown, a guest on the list read "You're on the list… No need to check back — this updates by itself"
          here while the other two seat pages said to come back on the day. Now this page draws the same state a
          stranger gets (`NotPostedYet` → `SeatsShowOnTheDay`). `YourSeat` is for once seats are shown — where "not
          seated yet · this updates by itself" is true. */}
      {published ? (
        <YourSeat
          firstName={firstName}
          names={names}
          occasionLine={occasionLine}
          dayOf={dayOf}
          dayIsOver={dayIsOver}
          doorsOpenLabel={doorsOpenLabel}
          published={published}
          tables={tables}
          entrance={entrance}
          table={table ? { table_id: table.table_id, table_label: table.table_label, capacity: tableChairs } : null}
          mates={mates}
          seatsOpen={table ? seatsStillOpen(tableChairs, mates.length) : 0}
          venueHref={venueHref}
          inviteHref={backHref}
          slug={slug}
          plural={words.twoPeople}
          /* 🕯 After the day there is no door to show it at (owner 20 Dec 2026, "hide it" — the seat pass's rule):
             the button, and the pass with its "Show this at the door" caption, are not drawn. The table stays. */
          pass={dayIsOver ? null : pass}
          seatView={seatView}
          booths={booths}
          roomShape={roomShape}
          sceneUrl={sceneUrl}
          avatarHref={guestAvatarsEnabled() ? `/${slug}/avatar` : null}
        />
      ) : (
        <NotPostedYet slug={slug} backHref={backHref} eventDate={knownEventDay(event.event_date, event.event_date_precision)} />
      )}
    </SeatFrame>
  );
}

/** B5 · nothing published yet — in the theme, no field at all. Nothing to count, nothing to leak.
 *  The title and the one sentence are the three seat pages' own (`SeatsShowOnTheDay`, owner 2026-10-11). */
function NotPostedYet({
  slug,
  backHref,
  eventDate,
}: {
  /** The event's day, or null while it has none — the shared line then says so. */
  eventDate: string | null;
  slug: string;
  backHref: string;
}) {
  return (
    <div className="lg:mx-auto lg:max-w-md">
      <section className="px-6 pt-3 text-center">
        <p className="m-0 text-[0.72rem] uppercase tracking-[0.22em] text-terracotta-700">Find your seat</p>
        <p className="m-0 mt-1 font-serif text-[2.4rem] italic leading-none text-terracotta-700">soon</p>
        <SeatsShowOnTheDay eventDate={eventDate} className="mt-0.5" />
      </section>
      <Lace className="my-4" />
      <RoomPlaceholder veil="The room is still being arranged" />
      <SeatBackLink href={backHref} slug={slug} className="mx-6 mt-3.5 flex min-h-[44px] items-center justify-center text-sm text-terracotta-700 underline underline-offset-[3px]">
        Back to the invitation
      </SeatBackLink>
    </div>
  );
}
