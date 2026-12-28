import { Suspense } from 'react';
import { readSeatPlanChapter } from '@/lib/guest-chapter-invites';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { spreadForDisplay } from '@/lib/table-order';
import { seatPlacedBy } from '@/lib/seat-why';
import { seatDayHasCome } from '@/lib/guests-may-see-seats';
import { theDayInstantsOf, EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { eventClockNow } from '@/lib/event-clock.server';
import { notFound, redirect } from 'next/navigation';
import { fetchBookedVenueRoomSize, shouldSuggestVenueSize } from '@/lib/venue-room-size';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readBookedHall } from '@/lib/booked-hall.server';
import { fetchEventViewer, isDelegateWithoutArea } from '@/lib/event-viewer.server';
import { NotSharedWithYou } from '../_components/not-shared-with-you';
import { resolveRoleSetForEvent, resolveProfileByEvent, surfaceEnabled } from '@/lib/event-type-profile';
import { getCurrentUser } from '@/lib/auth';
import {
  fetchGuestsByEventMeasured,
  fetchGuestGroupsByEvent,
  fetchGroupMembershipsByEvent,
  guestDisplayName,
  guestInitials,
} from '@/lib/guests';
import {
  effectiveCapacity,
  fetchAssignments,
  fetchBooths,
  fetchFloorPlanMeasured,
  fetchSeatingConstraints,
  fetchSignsMeasured,
  fetchTables,
  countStillToSeat,
  guestsStillToSeat,
  groupColorFor,
} from '@/lib/seating';
import { fetchBookedVendorsForBooths } from '@/lib/vendors';
import { guestPhotoDisplayUrls } from '@/lib/uploads';
import { isChineseWedding } from '@/lib/chinese-wedding';
import { Spotlight } from '@/app/_components/spotlight';
import { HOST_PAGE_TOURS, HOST_PAGE_TOURS_AFTER, MAKER_INNER_TOURS_AFTER } from '@/lib/host-page-tours';
import { guestsViewHref, parseSeatView } from '@/lib/guests-views';
import { seatShortName } from '@/lib/seat-list-drop';
import { seatPlanDryRun } from '@/lib/seat-plan-dry-run';
import { dryRunView, stillUnseated, type DryRunView } from '@/lib/seat-plan-api';
import { tableDisplayNames } from '@/lib/table-auto-name';
import { PASSED_AWAY, REPRESENTED_BY, REQUEST_ENTRY_SOURCE, SIDE_ORDER, computeGuestStats, countsTowardEvent, guestRoleLabel, headcountForBasis } from '@/lib/guests';
import { logQueryError } from '@/lib/supabase/error-detect';
import { peopleLabels } from '@/lib/details-your-event';
import type { SeatingDetailsShell, SeatingGuest, SeatingGroup } from './_components/seating-editor';
/* ⚡ The editor loads when the Seat plan is opened — never with the Maker (`seating-lazy.tsx`). */
import { SeatingEditor } from './_components/seating-lazy';
import { loadRoleNames } from '@/lib/role-names.server';
import { roleSeatingLabels } from '@/lib/role-seating-labels';
import { setSeatingAutoplace, setSeatingGroupAdjacency } from './actions';
import { PLAN3D_BOOTH_ADS_ENABLED } from '@/lib/ghost-booths';
import { readGhostBoothChoice } from '@/lib/ghost-booths.server';
import SeatingLabPage from './lab/_components/seating-room';
import { SeatPlanInGuests } from './_components/seat-plan-in-guests';

export const metadata = { title: 'Seating chart' };

type Props = {
  params: Promise<{ eventId: string }>;
  /**
   * `maker=1` — drawn inside the Maker, as Details › Your event › Seat plan
   * (the launch page renders this page there, like the Schedule). `seat` —
   * Details' view of the plan: `3d` streams the 3D lab into the middle part,
   * `list` opens on the List, `map` opens the Guests' map (the Indoor Blueprint).
   * `host=guests` — drawn by Guests › Seats (R4, `guests/page.tsx`): the same Details shell, the columns Guests' own.
   */
  searchParams: Promise<{ view?: string; maker?: string; seat?: string; host?: string }>;
};

export default async function SeatingPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  const { view: viewParam, maker: makerParam, seat: seatParam, host: hostParam } = await searchParams;
  const inGuests = hostParam === 'guests';
  const inMaker = makerParam === '1' || inGuests;
  /* 🗂 R4 · THE SEAT PLAN'S HOME IS GUESTS › SEATS (owner 2026-10-27/28, DECISION_LOG "GUESTS = LIST · MAP · SEATS ·
     MARCH"; "all mapping will be kept"). This address — bookmarks, a print's link, the day-of card, a coordinator's
     habit — lands there for everyone, carrying its List view, decided by the address alone before any read. Guests ›
     Seats draws this same page (`host=guests`), so nothing here is lost; the seat rules below still decide who sees it.
     🔒 lib/r4-seats-march-forwards.test.ts */
  // 📐 F (owner 12 Dec 2026): `seat=list` lands on Guests, as List (`guestsLandingView` on the Guests page); the plain
  // `/seating` opens the Plan.
  if (!inMaker) redirect(guestsViewHref(eventId, 'seats', { seat: viewParam === 'list' ? 'list' : null }));
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  // 🪑 THE WRITER HALF OF THE SEAT-ROOM GATE (owner 2026-08-28, "only its own
  // rooms"). The three guest seat rooms and the 3D walk now refuse a kind whose
  // profile has no 'seating'. Leaving THIS door open would let that host build a
  // seat plan and buy the branded per-guest QR pass whose guests then land on
  // "this page does not exist" — the exact defect app/[slug]/seat/page.tsx was
  // repaired for. Narrowing a read rule makes every writer of it a cliff, so
  // both halves ship together. Mirrors the budget guard exactly.
  const seatingProfile = await resolveProfileByEvent(eventId);
  if (!surfaceEnabled(seatingProfile, 'seating')) {
    // Inside the Maker the item is not drawn for such a type at all
    // (`DETAILS_ITEM_APPLIES.seating`); never a redirect out of the Maker.
    if (inMaker) return null;
    redirect(`/dashboard/${eventId}`);
  }
  const supabase = await createClient();

  // A delegate the host never shared the guest list with reads ZERO guest rows
  // — an RLS refusal and an empty event are the same value — so without this
  // the page would tell a coordinator the couple has invited nobody. Say what
  // is true instead. The couple never reach this branch.
  const viewer = await fetchEventViewer(supabase, eventId, user.id);
  // 🚪 A non-host gets the layout's own answer, never a crash — the Seats room asks the host-only entitlement client.
  if (!viewer.hostsEvent) notFound();
  if (isDelegateWithoutArea(viewer, 'guest_list')) {
    return <NotSharedWithYou title="Seating chart" thing="guest list" />;
  }
  // 👥 People with access (owner 2026-10-03): the seat plan is its own area.
  // Off means the tables are not theirs to read (20271262573732 closed the
  // door too) — say so, never draw an empty room.
  if (isDelegateWithoutArea(viewer, 'seat_plan')) {
    return <NotSharedWithYou title="Seating chart" thing="seat plan" />;
  }

  const [tables, assignments, guestsRead, groupsRaw, memberships, floorPlanRead, booths, signsRead, eventRow, constraints, roleSet, bookedVendors, venueRoomSize, roleNames, avatarCount] =
    await Promise.all([
      // A2-D1: these two THROW on a refused read, and inside Guests › Seats no error boundary sits between them and the
      // whole Guests page. Caught here: a refusal is said in the Seats view, the List stays.
      fetchTables(supabase, eventId).catch((e: unknown) => {
        logQueryError('SeatingPage.tables', e, { event_id: eventId }, 'graceful_degrade');
        return null;
      }),
      fetchAssignments(supabase, eventId).catch((e: unknown) => {
        logQueryError('SeatingPage.assignments', e, { event_id: eventId }, 'graceful_degrade');
        return null;
      }),
      fetchGuestsByEventMeasured(supabase, eventId),
      fetchGuestGroupsByEvent(supabase, eventId),
      fetchGroupMembershipsByEvent(supabase, eventId),
      fetchFloorPlanMeasured(supabase, eventId),
      fetchBooths(supabase, eventId, { brandedReader: createAdminClient() }),
      fetchSignsMeasured(supabase, eventId),
      supabase
        .from('events')
        .select(`ceremony_type, secondary_ceremony_type, gender_separation, seating_autoplace_enabled, seating_group_adjacency, slug, timezone, ${EVENT_CLOCK_COLUMNS}`)
        .eq('event_id', eventId)
        .maybeSingle(),
      fetchSeatingConstraints(supabase, eventId),
      // Iteration 0053 P4 Unit 6: per-event-type role set for seating tiers/labels.
      resolveRoleSetForEvent(eventId),
      // Booth picker (decision #9): only BOOKED vendors are offered as booths.
      fetchBookedVendorsForBooths(supabase, eventId),
      // The booked venue's own stated room size — a SUGGESTION only, used
      // below when the couple has not sized their room yet.
      fetchBookedVenueRoomSize(supabase, eventId),
      // The couple's own role words — the Auto Arrange "sit together" toggles
      // name each role set the way they do ("Bride's Crew & Groom's Crew").
      loadRoleNames(supabase, eventId, 'SeatingPage.roleNames'),
      // 🧊 The 3D Plan's "Made an avatar" fact (behind ⓘ in the Seats ⋯ menu) — the retired /plan3d page's own count,
      // a head-only count in the same round trip. A refusal is "—", never 0 (`withAvatar: null` below).
      supabase
        .from('guests')
        .select('guest_id', { count: 'exact', head: true })
        .eq('event_id', eventId)
        .neq('entry_source', REQUEST_ENTRY_SOURCE)
        .eq(PASSED_AWAY, false)
        .is(REPRESENTED_BY, null)
        .not('avatar_config', 'is', null),
    ]);
  if (tables === null || assignments === null) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-6">
        <ReadRefusedNotice what="your seat plan" />
      </section>
    );
  }
  // 🔌 A refused guest read is never an empty room to seat (reads-are-honest, 2026-11-02 audit #14).
  if (!guestsRead.measured) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-6">
        <ReadRefusedNotice what="your guest list" />
      </section>
    );
  }
  // 🔌 A7-10 (final check 25 Nov): a refused floor-plan or signs read is not the couple's room — never the default
  // room drawn as theirs, never the "Show guests their seats early" switch drawn Off because the read was refused.
  if (!floorPlanRead.measured || !signsRead.measured) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-6">
        <ReadRefusedNotice what="your floor plan" />
      </section>
    );
  }
  const floorPlan = floorPlanRead.plan;
  const signs = signsRead.rows;
  /* 🪑 SEATS FOLLOW THE INVITATION (owner 2026-11-02): a guest taken off every seated chapter ("after party only") is
     not offered a seat. That read refused → everyone is offered, as before (the arranging actions stop instead). */
  /* 🏛 START FROM THIS HALL (owner 7 Dec 2026): on an EMPTY floor, the hall this event booked — as its venue drew it in
     Spaces — is offered as the floor's first step (`seat-floor-start.tsx`). ↩ On a floor WITH tables the same hall is
     what "Put the venue's layout back" brings back (the Tables step's menu, drawing 2026-11-20 § 10), so it is read
     either way, in the same round as the chapter. A refused read offers neither (the floor's own buttons stay). */
  const [{ noSeat, chapter: seatChapter }, bookedHall] = await Promise.all([
    readSeatPlanChapter(supabase, eventId),
    readBookedHall(createAdminClient(), eventId).catch(() => null),
  ]);
  // The card says only what the hall brings: a stage when its floor plan read one, doors when the venue drew any.
  const venueHall = bookedHall
    ? {
        shop: bookedHall.shop,
        name: bookedHall.plan.name,
        tables: bookedHall.plan.tables.length,
        stage: (bookedHall.plan.fixed ?? []).some((f) => f.kind === 'stage'),
        doors: bookedHall.plan.doors.length > 0,
      }
    : null;
  const guests = noSeat && noSeat.size > 0 ? guestsRead.rows.filter((g) => !noSeat.has(g.guest_id)) : guestsRead.rows;
  if (avatarCount.error) logQueryError('SeatingPage.avatars', avatarCount.error, { event_id: eventId }, 'graceful_degrade');
  const eventFacts = eventRow.data as { slug?: string | null; timezone?: string | null } | null;
  const eventDate = (eventRow.data?.event_date as string | null) ?? null;
  // ⏱ THE DAY, as the one clock's two instants at the venue (owner ruling, 10 Nov 2026) — the editor's "you're editing
  // live" banner asks these, never the browser's own midnight.
  const theDay = theDayInstantsOf(
    eventClockNow({
      event_date: eventDate,
      event_date_precision: (eventRow.data?.event_date_precision as string | null) ?? null,
      event_end_date: (eventRow.data?.event_end_date as string | null) ?? null,
      venue_latitude: (eventRow.data?.venue_latitude as number | null) ?? null,
      venue_longitude: (eventRow.data?.venue_longitude as number | null) ?? null,
    }),
  );
  // 🪑 From the event's day guests always see their seats (lib/guests-may-see-seats.ts);
  // the switch's words say so.
  const seatsDayHasCome = seatDayHasCome(eventDate, (eventRow.data?.event_date_precision as string | null) ?? null);
  // Chinese (Tsinoy) tradition avoids table number 4 (四 ≈ 死). Advisory only:
  // drives a gentle notice on a manual "Table 4" + the skip-4 auto-draft. Derived
  // via the shared overlay predicate (primary OR secondary Chinese rite).
  const chineseTradition = isChineseWedding(eventRow.data ?? null);
  // Muslim walima seating posture the couple chose in the Nikah card. Advisory
  // only — Setnayan does NOT auto-reflow seats (the couple confirms the exact
  // arrangement with their imam); this is a banner so whoever lays out the tables
  // knows the couple's intent. 'none' (default / most common) shows nothing.
  const genderSeparation =
    (eventRow.data as { gender_separation?: string | null } | null)
      ?.gender_separation ?? null;
  const genderSeparationNote =
    genderSeparation === 'sections'
      ? 'This couple requested separate men’s & women’s sections for the walima — arrange tables accordingly.'
      : genderSeparation === 'separate_spaces'
        ? 'This couple requested separate spaces / halls for men and women at the walima — plan the layout accordingly.'
        : null;

  const seatByGuest = new Map(assignments.map((a) => [a.guest_id, a]));

  // Guest photo_url is a stored r2:// ref (or a raw avatar URL) — resolve each
  // to a display URL the same way the guest list does, signing in parallel.
  const photoDisplayUrls = await guestPhotoDisplayUrls(guests, eventId);

  // Deterministic per-group accent colour, indexed by the group's position in
  // the event's group list (no schema column needed). Drives the sidebar dots,
  // each chair's ring, and the table's group-tint halo on the canvas.
  const groups: SeatingGroup[] = groupsRaw.map((g, i) => ({
    group_id: g.group_id,
    label: g.label,
    color: groupColorFor(i),
    member_count: g.member_count,
  }));

  const seatingGuests: SeatingGuest[] = guests.map((g) => {
    const seat = seatByGuest.get(g.guest_id);
    const groupIds = memberships.get(g.guest_id) ?? [];
    return {
      guest_id: g.guest_id,
      name: guestDisplayName(g),
      // 🪪 The Names chip's short name (Seats › List · On the cards › Names).
      short_name: seatShortName(g),
      plus_one_of: g.plus_one_of_guest_id,
      initials: guestInitials(g),
      photo_url: g.photo_url ? photoDisplayUrls[g.photo_url] ?? null : null,
      side: g.side,
      group_id: groupIds[0] ?? null,
      group_ids: groupIds,
      rsvp_status: g.rsvp_status,
      seated_table_id: seat?.table_id ?? null,
      seat_number: seat?.seat_number ?? null,
      seat_locked: seat?.locked ?? false,
      // 🪑 Who placed it (lib/seat-why.ts) — null = not recorded, and the seat then says nothing.
      seat_placed_by: seatPlacedBy(seat?.placed_by),
      seat_placed_at: seat?.placed_at ?? null,
      role: g.role,
      // 🪑 People step: the role in this couple's own words (`guestRoleLabel`), built here so the editor's chunk never
      // imports the role-word modules (the bundle note in lib/role-seating-labels.ts).
      role_label: guestRoleLabel(g.role, roleNames),
      group_category: g.group_category,
      meal_preference: g.meal_preference,
      dietary_restrictions: g.dietary_restrictions,
      seating_priority: g.seating_priority,
    };
  });

  // Seat-reservation summary (RSVP "holds a place" → couple seats them).
  // Reserved = guests who confirmed attendance; seated = those already in a
  // chair; the rest still need a seat. Plus-ones are their own guest rows.
  // Reserved and still-to-seat come from the ONE readers (A2-D2 / A2-E4): the guest count from `computeGuestStats` ·
  // `headcountForBasis`, the seats still to fill from `countStillToSeat` — never a filter of this page's own.
  const countedGuestIds = new Set(guests.filter(countsTowardEvent).map((g) => g.guest_id));
  const countedSeatingGuests = seatingGuests.filter((g) => countedGuestIds.has(g.guest_id));
  const guestStats = computeGuestStats(guests);
  const reservedCount = headcountForBasis(guestStats, 'attending');
  const toSeatCount = countStillToSeat(countedSeatingGuests);

  // Smart Seat-Plan Phase 5: live auto-seating on/off + a capacity check.
  // Reconcile can only seat as many guests as there are chairs, so surface when
  // the couple needs more tables. Counts every NON-declined guest (pending +
  // maybe get held seats too) against total effective (occupiable) capacity.
  const autoplaceEnabled =
    (eventRow.data as { seating_autoplace_enabled?: boolean | null } | null)
      ?.seating_autoplace_enabled ?? true;
  // Group-overflow adjacency (gap G8) — ON unless the couple opted out.
  const adjacencyEnabled =
    (eventRow.data as { seating_group_adjacency?: boolean | null } | null)
      ?.seating_group_adjacency ?? true;
  // 🏷 "Show supplier suggestions in 3D" — the ghost booths' one switch, in the seat settings since the room became
  // view-only (owner 2026-10-30). Read only while the flag is on; a refused read draws no switch (never a false Off).
  // Under it, each suggestion's "Not needed" (owner-locked 2026-07-08, "per-booth dismissible"): listed only from a
  // booking list that was READ by someone who reads all of it (`readGhostBoothChoice` — the room's own read, asked once).
  // "Show the N you hid again" counts only the hidden ones that would come back (`restorable`): one booked since never does.
  let ghostBoothsEnabled: boolean | undefined;
  let ghostBoothSuggestions: { category: string; label: string }[] | null = null;
  let ghostBoothsHidden = 0;
  if (PLAN3D_BOOTH_ADS_ENABLED) {
    const gb = await readGhostBoothChoice(supabase, eventId, viewer, 'SeatingPage');
    ghostBoothsEnabled = gb.enabled ?? undefined;
    ghostBoothSuggestions = gb.suggest ? gb.suggest.map((c) => ({ category: c.category, label: c.label })) : null;
    ghostBoothsHidden = gb.restorable?.length ?? 0;
  }
  const nonDeclinedCount = headcountForBasis(guestStats, 'invited');
  const totalSeats = tables.reduce(
    (sum, t) => sum + effectiveCapacity(t.capacity, t.removed_seats),
    0,
  );
  const seatShortfall = Math.max(0, nonDeclinedCount - totalSeats);

  // ✦ THE SMART LAYER'S DRY RUN (seat plan § 4.4): the same seater auto arrange runs, fill-only, on the rows this page
  // already read — NO new read, NO new client fetch, nothing written. Suggestions honour the host's switch
  // (`seat_suggestions`); a run that throws is `status: 'failed'` and the screen says so.
  const dryRun = ((): DryRunView => {
    // The naming and the shaping can throw too: the whole of it fails to "Couldn't check seats", never the page.
    try {
    const groupLabels = new Map(groupsRaw.map((g) => [g.group_id, g.label] as const));
    const run = seatPlanDryRun({
      tables,
      guests: guests.map((g) => ({
        guest_id: g.guest_id,
        role: g.role,
        group_category: g.group_category,
        rsvp_status: g.rsvp_status,
        plus_one_of_guest_id: g.plus_one_of_guest_id,
        last_name: g.last_name,
        first_name: g.first_name,
        group_id: memberships.get(g.guest_id)?.[0] ?? null,
        seating_priority: g.seating_priority ?? null,
        side: g.side,
      })),
      assignments,
      groupLabels,
      floor: floorPlan,
      roleSet,
      groupAdjacency: adjacencyEnabled,
    });
    const shown = tableDisplayNames(tables, assignments, {
      labels: groupsRaw.map((g) => ({ group_id: g.group_id, label: g.label })),
      members: [...memberships].flatMap(([guest_id, ids]) => ids.map((group_id) => ({ guest_id, group_id }))),
      broughtBy: guests.map((g) => ({ guest_id: g.guest_id, plus_one_of_guest_id: g.plus_one_of_guest_id ?? null })),
    });
    const byId = new Map(guests.map((g) => [g.guest_id, g] as const));
    const seatable = guestsStillToSeat(guests, new Set(), roleSet);
    return dryRunView(run, {
      tables,
      assignments,
      unseatedNow: stillUnseated(seatable.length, assignments, new Set(seatable.map((g) => g.guest_id))),
      nameOf: (id) => {
        const g = byId.get(id);
        return g ? guestDisplayName(g) : '';
      },
      tableName: (id) => shown.get(id) ?? '',
    });
    } catch (err) {
      logQueryError('SeatingPage.dryRun', { message: err instanceof Error ? err.message : String(err) }, { event_id: eventId }, 'graceful_degrade');
      return { status: 'failed', line: 'Couldn’t check seats · Try again' };
    }
  })();

  // ONE editor element — the props are never listed twice.
  const editorFor = (initialView: 'plan' | 'list', details: SeatingDetailsShell) => (
    <SeatingEditor
      eventId={eventId}
      roleSetKey={roleSet.key}
      roleSeatingLabels={roleSeatingLabels(roleNames)}
      chineseTradition={chineseTradition}
      /* 🪑 Two tables stored on one spot are drawn apart (display only — lib/table-order.ts › spreadForDisplay). */
      tables={spreadForDisplay(tables)}
      guests={seatingGuests}
      groups={groups}
      floorPlan={floorPlan}
      booths={booths}
      signs={signs}
      bookedVendors={bookedVendors}
      // The venue's own size, offered ONLY when the couple has not set
      // their room. Their number always wins, and a room they sized once
      // and have been placing tables into ever since counts as set.
      venueHall={venueHall}
      suggestedRoomSize={
        venueRoomSize &&
        shouldSuggestVenueSize(floorPlan?.venue_width_m, floorPlan?.venue_length_m)
          ? venueRoomSize
          : null
      }
      constraints={constraints}
      eventDate={eventDate}
      theDay={theDay}
      seatDayHasCome={seatsDayHasCome}
      plan3d={{
        slug: eventFacts?.slug ?? null,
        timezone: eventFacts?.timezone ?? null,
        eventMeasured: !eventRow.error,
        withAvatar: avatarCount.error ? null : avatarCount.count ?? 0,
      }}
      genderSeparationNote={genderSeparationNote}
      seatShortfall={seatShortfall}
      nonDeclinedCount={nonDeclinedCount}
      totalSeats={totalSeats}
      autoplaceEnabled={autoplaceEnabled}
      adjacencyEnabled={adjacencyEnabled}
      reservedCount={reservedCount}
      toSeatReserved={toSeatCount}
      setSeatingAutoplace={setSeatingAutoplace}
      setSeatingGroupAdjacency={setSeatingGroupAdjacency}
      ghostBoothsEnabled={ghostBoothsEnabled}
      ghostBoothSuggestions={ghostBoothSuggestions}
      ghostBoothsHidden={ghostBoothsHidden}
      /* 🔌 The page's own read seeds the first paint; after a change the editor asks `dryRun(eventId)` again. */
      dryRun={{ first: dryRun }}
      initialView={initialView}
      details={details}
      seatChapter={seatChapter}
      me={{
        id: user.id,
        name:
          (user.user_metadata?.display_name as string | undefined) ||
          (user.user_metadata?.full_name as string | undefined) ||
          user.email?.split('@')[0] ||
          'Someone',
      }}
    />
  );

  // 🪑 Details › Seat plan: the SAME editor, its shell re-split into three
  // parts. The sides are the event type's own words (only where it has
  // two named people — else the seated are listed by group); 3D is the lab
  // page, streamed in only while it is the view. (Since R4 there is no
  // standalone shell: every couple and every coordinator opens the plan in
  // Guests › Seats, and the Maker's old item forwards there.)
  const people = peopleLabels(seatingProfile.terminology.personA, seatingProfile.terminology.personB);
  const sideWord = (side: 'bride' | 'groom' | 'both') =>
    side === 'both' ? 'Both sides' : `${people![side === 'bride' ? 0 : 1]}'s side`;
  const sides = people ? SIDE_ORDER.map((side) => ({ side, label: sideWord(side) })) : null;
  /* 🗂 R4: in Guests › Seats the 3D room is ALWAYS streamed with the page and opened in place (a client switch, no new
     request); its code loads only when it is first opened (`SeatingLabLoader`'s own dynamic import). */
  const lab =
    (inGuests || seatParam === '3d') && process.env.NEXT_PUBLIC_SEATING_3D !== 'false' ? (
      <Suspense fallback={<p className="p-6 text-sm text-ink/70">Opening the 3D room…</p>}>
        <SeatingLabPage params={Promise.resolve({ eventId })} searchParams={Promise.resolve({ maker: '1' })} />
      </Suspense>
    ) : null;
  const editor = editorFor(seatParam === 'list' ? 'list' : 'plan', {
    lab,
    sides,
    part: seatParam === 'map' ? 'map' : null,
    seat: seatParam ?? null,
    host: inGuests ? 'guests' : 'maker',
    open3d: seatParam === '3d',
  });
  /* 🗂 R4: Guests › Seats holds the columns the Maker held — the same editor, drawn whole. */
  if (inGuests) {
    return (
      <SeatPlanInGuests seat={parseSeatView(seatParam)}>
        {editor}
        {/* 🔦 First visit only — the spotlight, after the host journey (the page's own, as on the old address). */}
        <Spotlight tourKey={HOST_PAGE_TOURS.seatPlan} after={HOST_PAGE_TOURS_AFTER} replay="page" />
      </SeatPlanInGuests>
    );
  }
  return (
    <div data-seat-plan-details="" className="flex min-h-0 flex-1 flex-col">
      {editor}
      {/* 🔦 Inside the Maker: after the Maker's own tour, and the engine does not pause for it. */}
      <Spotlight tourKey={HOST_PAGE_TOURS.seatPlan} after={MAKER_INNER_TOURS_AFTER} inMaker />
    </div>
  );
}
