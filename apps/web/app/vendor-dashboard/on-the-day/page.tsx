import { readShopsMainLine } from '@/lib/shops-main-line';
import { getCurrentUser } from '@/lib/auth';
import Link from 'next/link';
import { UndoToastHost } from '@/app/dashboard/[eventId]/guests/_components/undo-toast';
import type { ReactNode } from 'react';
import { tilesForVendorCategories } from '@/lib/vendor-category-taxonomy';
import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { QR_COLOURS, guestReviewQr } from '@/lib/guest-review-qr.server';
import {
  Armchair,
  ArrowRight,
  CalendarDays,
  ClipboardList,
  FileText,
  Palette,
  PanelsTopLeft,
  Camera,
  CheckCircle2,
  Circle,
  Clapperboard,
  Images,
  Lock,
  Music,
  PackageCheck,
  Star,
  UserCheck,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import { shopPlaceNames } from '@/lib/shop-places';
import { readShopPlaces } from '@/lib/shop-places.server';
import { routes } from '@/lib/routes';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { readEventsYouRun } from '@/lib/events-you-run.server';
import type { EventYouRun } from '@/lib/events-you-run';
import { isCoordinatorP3Enabled } from '@/lib/coordinator-broadcasts-server';
import { CheckinDeskRows, MessageEveryoneRows, SeatFinderRow } from '../_components/events-you-run-rows';
import { fetchVendorRoomEventsDetailed } from '@/lib/vendor-room-access';
import { ReadFailedBody } from '../_components/set-two/read-failed';
import { resolveDayOfConsoleKind, type DayOfConsoleKind } from '@/lib/vendor-day-of';
import { resolveModules } from '@/lib/vendor-dayof-modules';
import { readHubToolSuggestions } from '@/lib/hub-tool-suggestions.server';
import { readSavedDayTools } from '@/lib/vendor-dayof-config';
import { isVendorPapicCaptureEnabled } from '@/lib/vendor-dayof-flags';
import {
  vendorDayOfFreeUntilIso,
  isVendorDayOfStillFree,
  vendorDayOfFreeUntilLabel,
  vendorDayOfFreeUntilEndedLabel,
} from '@/lib/vendor-dayof-free-until';
import { fetchVendorEventCaptureAllowance } from '@/lib/vendor-papic-grants';
import { captureLimitLine } from '@/lib/vendor-papic-tier';
import {
  fetchVendorTeam,
  enrichTeamWithUsers,
  isVendorAdminRole,
  fetchVendorRoleNames,
} from '@/lib/vendor-team';
import { fetchRunOfShowBlocks } from '@/app/_actions/run-of-show';
import { forYourServicePages } from '@/lib/supplier-event-lines';
import { hubAddChoices, hubDayWords, hubEvents, hubScheduleLine, hubSegmentOf, hubWhenOnTheClock, pickHubEvent, type HubEvent, type HubLock } from '@/lib/hub-events';
import type { ConfiguratorModule } from './_components/module-configurator';
import {
  HubDoorRow,
  HubEventCard,
  HubEventInfo,
  HubEyebrow,
  HubLockRow,
  HubPageRow,
  HubPageRows,
  HubRunOfShow,
  HubScreen,
} from './_components/hub-screen';
import { SupplierSavedStrip } from '@/app/_components/offline-ready/supplier-saved-strip';
import { collapseToPickerDays, hasDayToday, HUB_OPEN_WINDOW_PLAIN, phTodayIso, pickConfigureDay } from '@/lib/vendor-day-picker';
import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { eventClockOf } from '@/lib/event-clock.server';
import type { GrantableMember } from './_components/access-grants';
import type { CrewPanelPass, CrewPanelQr } from './_components/crew-panel';
// ⚡ The Hub's client parts load on demand (`./_components/on-demand.tsx`): the same components under the same names,
// each in its own chunk — server-rendered and preloaded here, and out of the picked client's first load (its Hub page
// renders this page).
import {
  AccessGrants,
  CrewPanel,
  GuestReviewQr,
  HubEventMenu,
  HubSettings,
  HubThumbRow,
  IssuesLog,
  ModuleConfigurator,
  ShotList,
  VendorStatusUpdates,
} from './_components/on-demand';
import { crewJoinPath, crewQrEndsWords, crewRoleOf } from '@/lib/crew-pass';
import { isCoordinatorTrade, onlyCoordinates, shopCoordinatesEvent } from '@/lib/coordinator-trade';
import { CREW_DAY_NOT_GIVEN, CREW_NO_DAY_YET } from '@/lib/crew-days';
import { chatRoleOf, DAY_ONLY_LOOKS, DAY_ROLE_NOT_READ, TOOLS_ARE_CHOSEN_BY } from '@/lib/vendor-duties';
import { seatsWithThisClient, worksGivenClients } from '@/lib/seats-with-this-client.server';
import { ClientNotOpen } from '../clients/[eventId]/_components/not-your-client';
import { CLIENTS_CLOSED_HREF, canManageVendor, clientOfThisShop, clientsAreClosed, isEventCrewHere, readDayReach, resolveVendorRoleForProfile, shopDaysAreClosed } from '@/lib/vendor-role';
import { ShopEmpty } from '../_components/kit';
import { InfoTip } from '@/app/_components/info-tip';
import { resolveEventFeeGates, type EventFeeGate } from '@/lib/vendor-event-fee-access.server';
import { feeLockCopy } from '@/lib/event-access-stage';
import { VENDOR_BOOKING_FEES_PATH, feePayHref } from '@/lib/vendor-booking-fees';
import { formatCount } from '@/lib/format-number';
import { isStoreShellRequest } from '@/lib/request-platform';
import { ActionButton } from '@/components/action-button';
import { MAX_PER_TYPE } from '@/lib/editorial-vendor-media';
import { completionDay, type CompletionEvent } from '@/lib/completion-handshake';
import { EVENT_DAYS_COLUMNS } from '@/lib/event-date-words';
import { supplierCompletionStage, supplierReviewTile, type SupplierCompletionStage } from '@/lib/supplier-completion-card';
import { withSupplierPart } from '@/lib/supplier-took-part';
import { manilaTodayISO } from '@/lib/event-board';

export const metadata = { title: 'Hub · Supplier' };

/**
 * 🗓 THE SUPPLIER'S HUB — /vendor-dashboard/on-the-day (supplier dashboard v13, owner "Approved." 2026-10-29; prototype
 * `renderHub`; build notes S6). HUB = SET UP, like the Maker: the Hub ▾ picks ONE event — every day this shop is
 * booked on AND every event this person runs as the hosts' coordinator ("Events" folded in, DECISION_LOG 2026-10-29) —
 * and three segments set it up: **Set up** (its tools · its run of show · the coordinator's doors · on the day, the
 * day's own tools) · **Crew** (who may open its Event Hub) · **The event's pages** (the hosts' own screens). The right
 * column (from 701) is the event card with "Open the Event Hub", which opens the live page
 * (`on-the-day/live/[eventId]`) on the day only — the day itself runs there, not here.
 *
 * The event opens on `?event=` when it names one of theirs, else today's, else the next one ahead
 * (`lib/hub-events.ts`); `?seg=` names the segment. A day still ahead (today included) is locked until its booking fee
 * is paid — Set up then says so with the amount and the way to pay, and nothing else.
 *
 * Every number is wired LIVE — nothing is hardcoded to the prototype's sample:
 *   • The dark event card = the chosen event, resolved from
 *     fetchVendorRoomEvents + get_vendor_event_brief (the SECURITY DEFINER
 *     booked-vendor brief RPC) for the couple / date / venue.
 *     ⚠ THIS USED TO SAY "fetchVendorPoolBookings (RLS-scoped)" AND THAT WAS
 *     THE BUG. The schedule pool has one writer, reached by one booking path,
 *     so a supplier who pressed Agree, or one the couple booked by scanning a
 *     Locked QR (money already moved), held no pool row and this screen told
 *     them they had no event. `fetchVendorRoomEvents` asks all three.
 *   • Delivery-to-the-couple progress = the real completion handshake + the
 *     posted delivery handovers (booking_handovers) — a 3-stage derivation, not
 *     an invented percent.
 *   • Guests N / M pax = brief.pax.attending / brief.pax.invited (live RSVPs).
 *   • Recap clips + portfolio photos = editorial_vendor_media rows this vendor
 *     has added for THIS event (media_type clip / photo).
 *   • The guest-review QR encodes the vendor's own public page (/v/[slug]).
 *
 * Where a value has no live source yet (e.g. the vendor isn't published, or the
 * couple hasn't built their timeline), the section renders a clearly-labelled
 * empty / zero state — never a fabricated number.
 */

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/$/, '');
// A6-19: the media cap is the one in lib/editorial-vendor-media — never a second constant here.
const MAX_MEDIA_PER_TYPE = MAX_PER_TYPE;

type Brief = {
  event: {
    display_name: string | null;
    event_date: string | null;
    venue_name: string | null;
    venue_address: string | null;
    ceremony_type: string | null;
  };
  booked_categories: string[];
  pax: { invited: number; attending: number; maybe: number; pending: number; declined: number };
};

/** PH wall-clock today (UTC+8, no DST) as 'YYYY-MM-DD' — booked_date is stored in
 *  the same PH civil-day convention, so string comparison is exact. The one
 *  definition lives beside `HUB_OPEN_WINDOW_PLAIN`, which says it in words. */
const phToday = (): string => phTodayIso();

export default async function VendorOnTheDayPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const configureId = typeof sp.event === 'string' ? sp.event : null;
  const seg = hubSegmentOf(sp.seg);
  /**
   * THE ONE BUILD (8 Nov 2026, v111 "Hub stays reachable per client") — INTERNAL, set only by the picked client's
   * Hub page (`clients/[eventId]/_pages/hub.tsx`): THIS page, for ONE event, with no Hub chrome — the two doors
   * (Open Hub · Launch Hub) first, then the event's Set up, Crew and pages stacked. One body, two doors: nothing is
   * re-read or re-drawn for the client page.
   */
  const embedHub = sp.__embed === 'hub' && configureId != null;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/vendor-dashboard/on-the-day');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  // Straight to the documents fold — `/vendor-dashboard/verify` is only a forwarding stub to it (no stub bounce).
  if (!profile) redirect('/vendor-dashboard/profile#docs');
  // 🎫 The events this person runs as the hosts' coordinator — "Events you run", folded into the Hub ▾ (owner
  // 2026-10-29), each with its Check-in desk door. The layout's cache()d read; started now, read below. Fails closed.
  const eventsYouRunP = readEventsYouRun(supabase, user.id).catch(() => ({ events: [], measured: false }));
  // 📣 Message everyone rides beside it — the door shows only where the composer opens (the Schedule's own flag).
  const announceOnP = isCoordinatorP3Enabled().catch(() => false);

  // Q7 (owner 2026-09-11) — the day-of tools' dated end. Unset (the default,
  // since the public-launch date is not decided yet) → this never fires and
  // every line below behaves exactly as it did before this config existed.
  const dayOfFreeUntilIso = vendorDayOfFreeUntilIso();
  const dayOfStillFree = isVendorDayOfStillFree(dayOfFreeUntilIso, Date.now());
  if (!dayOfStillFree) {
    // 🔒 Store shell (sweep 2026-10-19 row C14): a supplier plan is a digital
    // subscription sold on the web only, so the app states the fact and offers
    // no upgrade — the "See plans" link was already hidden by
    // StoreShellLinkGuard, which left "Upgrade to keep using…" with no door.
    const storeShell = await isStoreShellRequest();
    return (
      <section className="mx-auto w-full max-w-3xl space-y-4 px-4 py-10 sm:px-6 lg:px-8">
        <ShopEmpty>
          <Lock aria-hidden className="mx-auto mb-2 h-6 w-6" style={{ color: 'var(--m-slate-3)' }} />
          <p className="font-medium text-ink">{vendorDayOfFreeUntilEndedLabel(dayOfFreeUntilIso)}</p>
          <p className="mt-1">
            {storeShell
              ? 'Your booking and shop listing are unaffected.'
              : 'Your booking and shop listing are unaffected. Upgrade to keep using the day-of tools.'}
          </p>
          {storeShell ? null : (
            <Link
              href={routes.vendorDashboard.subscription()}
              className="mt-3 inline-flex items-center gap-1 text-sm font-semibold underline"
            >
              See plans <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          )}
        </ShopEmpty>
      </section>
    );
  }

  const kind = resolveDayOfConsoleKind(profile.services);
  const today = phToday();

  // Every event this shop is booked on — the schedule pool PLUS the two booking
  // paths that never write a pool row (the supplier's own Agree, and a Locked QR
  // the couple scanned). `fetchVendorRoomEvents` already collapses to one entry
  // per (event, date).
  // 🧾 A6-17 (final check 25 Nov): the read's `complete` is kept — an empty list from a read that did not reach the
  // end is not "No events yet" (below, `eventsUnread`).
  // A role without clients and without event days (Marketing) has none of the shop's days here; what they run for the hosts stays.
  const [{ events: shopDays, complete: bookingsComplete }, daysClosed, crewHere] = await Promise.all([
    fetchVendorRoomEventsDetailed(supabase, profile.vendor_profile_id),
    shopDaysAreClosed(supabase, user.id, profile.vendor_profile_id),
    isEventCrewHere(supabase, user.id, profile.vendor_profile_id),
  ]);
  const bookings = daysClosed ? [] : shopDays;

  // ONE ROW PER DAY YOU ARE ON, never one per event. The rule (and the bug
  // it replaces) lives in `lib/vendor-day-picker.ts`, pure and tested; this file
  // only supplies today.
  const pickerBookings = collapseToPickerDays(bookings, today).map((b) => ({
    eventId: b.eventId,
    eventName: b.eventName,
    bookedDate: b.bookedDate,
    when: b.when,
  }));

  // ── THE BOOKING FEE UNLOCKS THE EVENT (owner, 2026-09-20 · 2026-10-21 item 5) ──
  // Every event still ahead (today included) is locked until its booking fee is paid. ONE read for the whole list,
  // through the SHIPPED gate (`resolveEventFeeGates`, "one query for the whole Event Hub"), and the SHIPPED words
  // (`feeLockCopy`): the amount is the bill's own, never a price in code. A refused read falls to "unlocked", exactly
  // as the gate itself does for an unreadable charge (it is logged inside). Asked BEFORE any brief is read, so a locked
  // supplier never causes a read of the couple's details. 🔑 The list is NOT gated — a supplier must still SEE that they
  // have a day on the 14th; what is withheld is the room, and Set up says so with the amount and the way to pay.
  const ahead = [...new Set(pickerBookings.filter((b) => b.when !== 'past').map((b) => b.eventId))];
  const gates: Map<string, EventFeeGate> = ahead.length
    ? await resolveEventFeeGates(profile.vendor_profile_id, ahead).catch(() => new Map<string, EventFeeGate>())
    : new Map<string, EventFeeGate>();
  const dayLocks: Record<string, HubLock> = Object.fromEntries(
    [...gates].flatMap(([eventId, gate]) => {
      if (gate.stage === 'unlocked') return [];
      const copy = feeLockCopy({ stage: gate.stage, owed: gate.access.owed, withheld: [], reason: gate.access.reason });
      const payHref = gate.access.owed ? feePayHref(gate.access.owed) : VENDOR_BOOKING_FEES_PATH;
      return [[eventId, { headline: copy.headline, cta: copy.cta, payHref }]];
    }),
  );

  // 🗓 THE HUB'S ONE LIST — booked days + events you run, one row per event (`lib/hub-events.ts`).
  const [{ events: runEvents, measured: runsMeasured }, announceOn] = await Promise.all([eventsYouRunP, announceOnP]);
  if (daysClosed && runsMeasured && runEvents.length === 0) redirect(CLIENTS_CLOSED_HREF);
  const eventsUnread = !bookingsComplete || !runsMeasured;
  const hub = hubEvents({
    days: pickerBookings,
    runs: runEvents.map((e) => ({ eventId: e.eventId, name: e.name, date: e.date, href: e.href, canAnnounce: e.canAnnounce, rank: e.rank })),
    locks: dayLocks,
    today,
  });
  let selected = pickHubEvent(hub, configureId);
  // 🔑 An event that isn't in this person's Hub is asked of the shop they stand in: a teammate's client is said as that,
  // never another event drawn in its place. Event Crew have their own line below.
  if (configureId && !crewHere && selected?.eventId !== configureId) {
    const door = await clientOfThisShop(supabase, user.id, profile.vendor_profile_id, configureId);
    if (door !== 'open') return <ClientNotOpen door={door} eventId={configureId} vendorProfileId={profile.vendor_profile_id} />;
  }

  // The client's Hub page asks for ONE event. `pickHubEvent` falls back to another event when this one is not in the
  // Hub (not booked, not run) — inside the client that would draw a different couple's Hub, so it says so instead.
  if (embedHub && (!selected || selected.eventId !== configureId)) {
    return (
      <div className="px-4 py-6 text-sm text-[color:var(--m-slate-2)]" data-picked-client-page="hub" data-empty="not-in-hub">
        <p>This event&rsquo;s Hub opens here once they book you, or once you run it for the hosts.</p>
      </div>
    );
  }

  // Event Crew open the days they were given: the one asked for is drawn, or the line saying who switches it on.
  const notWithCrew = crewHere && !embedHub && (!selected || (configureId !== null && selected.eventId !== configureId));
  if ((!selected || notWithCrew) && eventsUnread) {
    // A6-17: the bookings or the events-you-run read did not answer in full — said, never the empty Hub.
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6" data-hub-screen="unread">
        <ReadFailedBody mark="hub-events">We couldn&rsquo;t load your events right now.</ReadFailedBody>
      </section>
    );
  }

  if (notWithCrew) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6" data-hub-screen="not-with-you">
        <ShopEmpty>{configureId ? CREW_DAY_NOT_GIVEN : CREW_NO_DAY_YET}</ShopEmpty>
      </section>
    );
  }

  if (!selected) {
    // Nothing booked and nothing run — the honest empty Hub: what it is for and where the customers are.
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6" data-hub-screen="empty">
        <div data-tour="hub-empty">
          {/* Rule 6 · empty is one plain line; rule 7 · what lands here sits behind its ⓘ. */}
          <ShopEmpty>
            <InfoTip label="No events yet" align="start" labelClassName="text-[15px] font-medium text-ink">
              When a client books you, their event lands here — set up its tools and crew ahead, and its Hub opens
              on the day, {HUB_OPEN_WINDOW_PLAIN}.
            </InfoTip>
            <div className="mt-3">
              <ActionButton tone="brand" main icon={<ArrowRight aria-hidden strokeWidth={1.9} />} label="See your customers" href={routes.vendorDashboard.customers()} />
            </div>
          </ShopEmpty>
        </div>
      </section>
    );
  }

  // Which of the event's days this shop works (the shipped rule) — null for an event only run, not booked.
  const booking = selected.booked ? pickConfigureDay(bookings, selected.eventId, today) : null;

  // 🕰 IS IT THE DAY — ON THE ONE CLOCK (9 Dec 2026, after B1 #8929). For a booked event the Hub asks the event's own
  // clock (`hasDayToday`, part `supplier_today`), the same question the live console and its Papic camera ask: 06:00 on
  // the day to 06:00 the morning after the LAST day, venue time. A booked date compared with "today" never saw day 2 of
  // a two-day event, so the Hub called it past while the console it sends you to was open. The booking is the proof, so
  // the clock's columns are read with the service role, for this one event. A refused read is said, never "not today".
  let dayOpen = false;
  if (booking) {
    const { data: clockRow, error: clockError } = await createAdminClient()
      .from('events')
      .select(EVENT_CLOCK_COLUMNS)
      .eq('event_id', selected.eventId)
      .maybeSingle();
    if (clockError) {
      logQueryError('VendorOnTheDay.eventClock', clockError, { eventId: selected.eventId }, 'graceful_degrade');
      return (
        <section className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6" data-hub-screen="unread">
          <ReadFailedBody mark="hub-day">We couldn&rsquo;t load this event&rsquo;s day right now.</ReadFailedBody>
        </section>
      );
    }
    const clock = clockRow ? eventClockOf(clockRow) : null;
    dayOpen = clock !== null && hasDayToday([clock]);
    if (clock) selected = { ...selected, when: hubWhenOnTheClock(selected.when, clock) };
  }
  const shownEvent = selected;
  const hubShown = hub.map((e) => (e.eventId === shownEvent.eventId ? shownEvent : e));
  const isToday = selected.when === 'today';
  const open = booking != null && selected.lock == null;
  const run = runEvents.find((e) => e.eventId === selected.eventId) ?? null;

  // Live brief for the chosen event (couple / date / venue / pax). The booked gate + aggregation live inside the
  // SECURITY DEFINER RPC; asked only for an event this shop is booked on and may open. A refused brief is logged and the
  // card falls back to the booking's own name — the headcount is then "couldn't load", never 0.
  let brief: Brief | null = null;
  let briefMeasured = true;
  if (open) {
    const { data, error: briefError } = await supabase.rpc('get_vendor_event_brief', {
      p_event_id: selected.eventId,
    });
    // ⚠ THIS IS THE SCREEN A SUPPLIER OPENS AT THE VENUE, ON THE DAY. The brief
    // ⚠ carries the couple, the place and the live headcount, and an `.rpc()` is
    // ⚠ refused the same silent way a select is. Refused, `if (data)` is skipped
    // ⚠ and the headcount below would fall to `?? 0` — "0 / 0 attending", which is
    // ⚠ not a number anybody should set up a room from.
    if (briefError) {
      logQueryError('VendorOnTheDay.brief', briefError, { eventId: selected.eventId }, 'graceful_degrade');
    }
    briefMeasured = !briefError;
    if (data) brief = data as Brief;
  }
  const coupleName = brief?.event.display_name ?? selected.name;
  // 📍 Both places, as on the client's page, behind the gate this list already asked (a day gone by keeps the typed one).
  const placeGate = gates.get(selected.eventId);
  const places = placeGate && brief ? await readShopPlaces(selected.eventId, { booked: open, gate: placeGate, brief }) : null;
  const place = (places ? shopPlaceNames(places) : brief?.event.venue_name) ?? null;
  // null = not read. A headcount of 0 on the day of the event is a statement
  // that nobody is coming; an em-dash is the truth when the read was refused.
  // Not asked (not booked, or locked) is "not read" too — an event only run has no brief, and "0 invited" there
  // would be a claim about the hosts' list that nobody measured.
  const invited = open && briefMeasured ? brief?.pax.invited ?? 0 : null;
  const attending = open && briefMeasured ? brief?.pax.attending ?? 0 : null;

  // F-W1-76: sent back from the live page before its day — say when it opens, for the event that was asked for.
  const liveNotYet =
    // 🕰 Live walk M7 (9 Dec 2026): only while the day is still AHEAD on the event clock — once it is over the card says
    // "This day is over." alone, never "opens on <a day already gone>".
    sp.live === 'not-yet' && configureId === selected.eventId && !dayOpen && selected.when !== 'past'
      ? booking?.bookedDate
        ? `The live page opens on ${hubDayWords(booking.bookedDate) ?? booking.bookedDate}, the booked day. Set it up here until then.`
        : 'The live page opens on the booked day — this event has no booked day for your shop yet.'
      : null;

  const menu = (
    <HubEventMenu
      events={hubShown}
      selectedId={selected.eventId}
      seg={seg}
      today={today}
      info={<HubEventInfo event={selected} title={coupleName} place={place} />}
      gear={<HubSettings coordinator={isCoordinatorTrade(profile.services)} />}
    />
  );
  const pane = (
    <HubEventCard
      event={selected}
      title={coupleName}
      place={place}
      saved={
        <>
        {liveNotYet ? (
          // F-W1-76 (walk 13 Nov 2026): "Launch Hub" before the day lands here, on this event, and says why.
          <p role="status" data-hub-live-not-yet="" className="mb-3 text-[13px]" style={{ color: 'rgba(251,251,250,0.82)' }}>
            {liveNotYet}
          </p>
        ) : null}
        {open && selected.when !== 'past' ? (
          // 📶 The saved mark + Update now, top of the event card (EV3, owner 2026-10-28) — this supplier's own copy
          // of the Hub, the event's console and, when they run the hosts' door, its Check-in desk.
          <SupplierSavedStrip viewer={user.id} eventId={selected.eventId} eventDate={booking?.bookedDate ?? null} checkin={run != null} liveToday={dayOpen} />
        ) : null}
        </>
      }
    />
  );

  // ↩ ONE Undo toast for the console, whichever way it is drawn (full screen, or inside the client's Hub page).
  const undoHost = <UndoToastHost />;

  const opensClient = !(await clientsAreClosed(supabase, user.id, profile.vendor_profile_id));

  if (embedHub && selected) {
    const [setup, crew] = await Promise.all([
      setupBody({
        supabase,
        userId: user.id,
        profile,
        kind,
        event: selected,
        booking,
        isToday,
        run,
        announceOn,
        brief,
        coupleName,
        invited,
        attending,
        opensClient,
      }),
      crewBody({ supabase, userId: user.id, ownerUserId: profile.user_id, vendorProfileId: profile.vendor_profile_id, services: profile.services, event: selected, open }),
    ]);
    const blocks = selected.lock == null ? await fetchRunOfShowBlocks(selected.eventId) : null;
    const pages = pagesBody({
      event: selected,
      services: profile.services,
      bookedCategories: brief?.booked_categories ?? null,
      invited,
      attending,
      scheduleLine: hubScheduleLine(blocks),
    });
    return (
      <div data-picked-client-page="hub" className="px-4 pb-6">
        {/* The two doors first (v111/v113): this event's Hub set-up, and its live page on the day. A locked event has
            neither — Set up below says why (the shipped lock row). */}
        {open ? (
          <div data-hub-doors="">
            <HubDoorRow href={`/vendor-dashboard/on-the-day?event=${selected.eventId}`} label="Open Hub" line="This event's Hub · set up its parts and what guests see" data="open-hub" />
            <HubDoorRow href={`/vendor-dashboard/on-the-day/live/${selected.eventId}`} label="Launch Hub" line="The live page · The Day · Scanner · Announce" data="launch-hub" />
          </div>
        ) : null}
        {setup}
        {/* CHAT-33 (walk 16 Nov 2026): no heading here — the crew body carries its own "Crew for the day" (CrewPanel's
            head, or the no-day eyebrow), and a second one above it drew the heading twice. */}
        {crew}
        {pages}
        {undoHost}
      </div>
    );
  }

  let body: ReactNode;
  if (seg === 'crew') {
    body = await crewBody({ supabase, userId: user.id, ownerUserId: profile.user_id, vendorProfileId: profile.vendor_profile_id, services: profile.services, event: selected, open });
  } else if (seg === 'pages') {
    // 📊 The Schedule row's live count — the SAME run-of-show read Set up makes (one read, never one per row). Not asked
    // for a locked event: a locked supplier causes no read of the couple's details.
    const blocks = selected.lock == null ? await fetchRunOfShowBlocks(selected.eventId) : null;
    body = pagesBody({
      event: selected,
      services: profile.services,
      bookedCategories: brief?.booked_categories ?? null,
      invited,
      attending,
      scheduleLine: hubScheduleLine(blocks),
    });
  } else {
    body = await setupBody({
      supabase,
      userId: user.id,
      profile,
      kind,
      event: selected,
      booking,
      isToday,
      run,
      announceOn,
      brief,
      coupleName,
      invited,
      attending,
      opensClient,
    });
  }

  return (
    <HubScreen menu={menu} event={selected} seg={seg} pane={pane} thumb={<HubThumbRow seg={seg} add={hubAddChoices(selected)} />}>
      {/* Q7 — shown only once the owner sets an end date; says nothing while unset ("no invented deadline"). */}
      {vendorDayOfFreeUntilLabel(dayOfFreeUntilIso) ? (
        <p className="pt-3 text-sm text-[color:var(--m-slate-2)]">{vendorDayOfFreeUntilLabel(dayOfFreeUntilIso)}</p>
      ) : null}
      {body}
      {/* ↩ ONE Undo toast for the console — the shot list and issues log delete by swipe with Undo (owner 2026-11-03). */}
      {undoHost}
    </HubScreen>
  );
}

type SetupInput = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  profile: NonNullable<Awaited<ReturnType<typeof fetchOwnVendorProfile>>>;
  kind: DayOfConsoleKind;
  event: HubEvent;
  booking: { eventId: string; eventName: string; bookedDate: string } | null;
  isToday: boolean;
  run: EventYouRun | null;
  announceOn: boolean;
  brief: Brief | null;
  coupleName: string;
  invited: number | null;
  attending: number | null;
  /** False for a role without clients: the Hub stays, and no door in it leads to the client's page. */
  opensClient: boolean;
};

/**
 * SET UP — the chosen event's tools (the shipped per-booking configurator, `vendor_dayof_configs`), its run of show,
 * the coordinator's doors (Check-in desk · Message everyone), and — on the day itself — the day's own tools that the old
 * console carried (headcount, the shot list, reporting to the coordinator, capture, the review QR). A locked event shows
 * its lock and nothing else.
 */
async function setupBody(input: SetupInput): Promise<ReactNode> {
  const { supabase, profile, event, booking, isToday, run } = input;
  if (event.lock) return <HubLockRow lock={event.lock} />;

  const coordinatorDoors = run ? (
    <>
      {/* 🎫 Check-in desk — for an event this person runs as the coordinator (owner 2026-10-28). Nobody else. */}
      <CheckinDeskRows events={[run]} />
      {/* 📣 Message everyone — the couple's shipped announcement sheet, where they may announce (S9). */}
      <MessageEveryoneRows events={[run]} enabled={input.announceOn} />
    </>
  ) : null;

  if (!booking) {
    // Run, not booked through this shop: the hosts' own event is where its set-up lives.
    return (
      <div>
        <HubEyebrow about="You run this event as the hosts' coordinator. Your shop is not booked for a day on it, so there are no shop tools to set up — the event's own pages are under “The event's pages”.">
          Events you run
        </HubEyebrow>
        {event.runHref ? <HubDoorRow href={event.runHref} label="Open their event" line="The hosts' event dashboard, as their coordinator" data="run" /> : null}
        {coordinatorDoors}
      </div>
    );
  }

  const [tools, blocks, dayPart] = await Promise.all([
    readEventTools({
      supabase,
      vendorProfileId: profile.vendor_profile_id,
      services: profile.services,
      eventId: booking.eventId,
      bookedCategories: input.brief?.booked_categories ?? null,
    }),
    fetchRunOfShowBlocks(booking.eventId),
    readDayReach(supabase, input.userId, profile.vendor_profile_id, booking.eventId),
  ]);
  // Who may change the day's lists; everybody else sees them, with one line that says who does.
  const look = dayPart === null || dayPart === 'unread' ? (dayPart === 'unread' ? DAY_ROLE_NOT_READ : DAY_ONLY_LOOKS) : null;
  // Which tools are on is chosen by whoever has the client; everybody else on the team sees what is on.
  const toolsClosed = dayPart === 'change' ? null : dayPart === 'unread' ? 'We couldn’t load your role just now. Reload to change these.' : TOOLS_ARE_CHOSEN_BY;
  const scheduleHref = run ? `/dashboard/${booking.eventId}/schedule` : `/vendor-dashboard/clients/${booking.eventId}?tab=schedule`;

  return (
    <div>
      {/* 📣 Post an update (cut 6, 2026-11-14) — the shipped status presets, as ONE button on top of every booked event's
          page and every day (it was drawn only on the day, under the tools). Renders itself away when its control is
          dark, or for the coordinator, who reads the inbox instead. */}
      {input.kind !== 'coordinator' ? <VendorStatusUpdates eventId={booking.eventId} look={look !== null} /> : null}
      <div id="hub-tools" className="scroll-mt-28" data-tour="hub-setup">
        {tools ? (
          <ModuleConfigurator eventId={booking.eventId} modules={tools} closed={toolsClosed} />
        ) : (
          <ShopEmpty>We couldn&rsquo;t load this event&rsquo;s tools just now. Reload in a moment. Nothing was lost.</ShopEmpty>
        )}
      </div>
      <HubRunOfShow blocks={blocks} moreHref={input.opensClient || run ? scheduleHref : null} all={!input.opensClient && !run} />
      {coordinatorDoors}
      {isToday ? await onTheDayBody(input, booking, look) : null}
    </div>
  );
}

/**
 * The per-booking tools — the shipped configurator's read (`resolveModules` over THIS event's booked tiles, folding in
 * any saved override), with Papic's derived tier badged when its capability is live.
 */
async function readEventTools({
  supabase,
  vendorProfileId,
  services,
  eventId,
  bookedCategories,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  vendorProfileId: string;
  services: string[];
  eventId: string;
  /** The brief's `booked_categories`, already read by the page (one brief per render). Null = refused or not read —
   *  the tile set then falls back to the shop's whole service list, as the shipped configurator did. */
  bookedCategories: string[] | null;
}): Promise<ConfiguratorModule[] | null> {
  const eventTiles = tilesForVendorCategories(bookedCategories);
  // 🧰 With Admin › Categories › Hub tools for this booking: suggested hub tools start ON (never a gate).
  const [saved, hubSuggestions] = await Promise.all([
    // The booking is this shop's (the Hub's own list), and the row opens only to the owner and Shop Managers.
    readSavedDayTools(createAdminClient(), vendorProfileId, eventId),
    readHubToolSuggestions(supabase, eventTiles),
  ]);
  if (saved.state === 'unread') return null;
  const override = saved.state === 'saved' ? saved.ids : null;
  const modules: ConfiguratorModule[] = resolveModules(services, eventTiles, override, hubSuggestions).map((m) => ({
    id: m.id,
    label: m.label,
    blurb: m.blurb,
    enabled: m.enabled,
    ownTrade: m.ownTrade,
    counselGated: m.counselGated,
  }));

  // Papic capture (counsel-gated): when the capability is live, badge the module card with the honest limit line for
  // this booking — the plan's event limit (owner 2026-11-23: "10 of 10 photos at this event · Go Plus for unlimited",
  // or "No limit · photos + video" on Plus and up). The SAME read the capture route enforces, so the badge and the
  // gate cannot disagree. Off → no read, no badge; the "Needs setup" chip stands until the DPO/NPC control is approved.
  const papicIdx = modules.findIndex((m) => m.id === 'vendor_papic');
  const papicModule = papicIdx >= 0 ? modules[papicIdx] : undefined;
  if (papicModule && (await isVendorPapicCaptureEnabled())) {
    let readout: string | undefined;
    try {
      const { plan, allowance } = await fetchVendorEventCaptureAllowance(createAdminClient(), vendorProfileId, eventId);
      // An unread plan draws no badge rather than a limit it cannot vouch for.
      readout = plan === null ? undefined : captureLimitLine(allowance);
    } catch {
      /* readout is decorative — omit on any failure */
    }
    modules[papicIdx] = { ...papicModule, counselGated: false, readout };
  }
  return modules;
}

/**
 * ON THE DAY — what the old console carried for the day itself, kept whole (Rule 0: every working part): the headcount
 * and delivery for a photo trade (else the trade's own door), the shot list, reporting to the coordinator, capture for
 * the website and recap, and the guest-review QR. Read only on the day.
 */
async function onTheDayBody(input: SetupInput, booking: { eventId: string }, lookLine: string | null): Promise<ReactNode> {
  const { profile, kind, coupleName, invited, attending, opensClient } = input;
  const look = lookLine !== null;
  const admin = createAdminClient();
  // Delivery-to-the-couple + editorial-media counts — both keyed on today's event. Admin reads (couple-scoped
  // tables); the vendor is already booked-gated by the RPC / room read above.
  const [completionRes, handoverRes, mediaRes, eventRes] = await Promise.all([
    readShopsMainLine<{
      vendor_id: string;
      completion_status: string | null;
      service_marked_complete_at: string | null;
      customer_confirmed_received_at: string | null;
    }>(
      admin,
      { eventId: booking.eventId, vendorProfileId: profile.vendor_profile_id },
      'vendor_id, completion_status, service_marked_complete_at, customer_confirmed_received_at',
    ),
    admin
      .from('booking_handovers')
      .select('status, couple_acknowledged_at')
      .eq('event_id', booking.eventId)
      .eq('vendor_profile_id', profile.vendor_profile_id),
    admin
      .from('editorial_vendor_media')
      .select('media_type')
      .eq('event_id', booking.eventId)
      .eq('vendor_profile_id', profile.vendor_profile_id),
    // The event's own date — the 30-day review fallback counts from it (lib/completion-handshake.ts).
    admin.from('events').select(EVENT_DAYS_COLUMNS).eq('event_id', booking.eventId).maybeSingle(),
  ]);
  const c = completionRes.row;
  const handovers = (handoverRes.data ?? []) as { status: string | null; couple_acknowledged_at: string | null }[];
  const confirmed =
    c?.completion_status === 'confirmed' ||
    c?.completion_status === 'auto_confirmed' ||
    Boolean(c?.customer_confirmed_received_at) ||
    handovers.some((h) => Boolean(h.couple_acknowledged_at));
  const started = Boolean(c?.service_marked_complete_at) || handovers.length > 0;
  const deliveryStage: 0 | 1 | 2 = confirmed ? 2 : started ? 1 : 0;
  // 🧾 ONE STAGE, ONE SOURCE (walk round 2, 20 Dec 2026): the tile reads the completion card's own stage function —
  // the 7-day confirm is derived from time, never stored, so the stored columns alone said "Awaiting couple" for ever.
  // A hand-over the couple acknowledged still counts as confirmed, as before. lib/supplier-completion-card.ts
  const completionEvent = (eventRes.data as CompletionEvent | null) ?? null;
  const completionStage: SupplierCompletionStage = c
    ? supplierCompletionStage(
        (await withSupplierPart(admin, [c], () => completionDay(completionEvent))).rows[0]!,
        completionEvent,
        manilaTodayISO(),
      )
    : 'ready';
  const tileStage: SupplierCompletionStage = completionStage !== 'disputed' && confirmed ? 'confirmed' : completionStage;
  let clipCount = 0;
  let photoCount = 0;
  for (const m of (mediaRes.data ?? []) as { media_type: string }[]) {
    if (m.media_type === 'clip') clipCount += 1;
    else if (m.media_type === 'photo') photoCount += 1;
  }

  const reviewQr = await guestReviewQr(profile.business_slug, booking.eventId);
  // 🧾 A6-18 (final check 25 Nov): the three reads above bind their errors now — a refused read draws "—" and
  // "couldn't load", never "0% done · Not started yet", "0 clips" or "Not yet".
  const deliveryUnread = Boolean(completionRes.error || handoverRes.error);
  const mediaUnread = Boolean(mediaRes.error);
  // The event's date decides the 30-day fallback, so a refused read of it is unread too — never a guessed stage.
  const reviewTile = supplierReviewTile(deliveryUnread || eventRes.error ? null : tileStage);
  const DELIVERY_PCT = [0, 60, 100][deliveryStage];
  const DELIVERY_LABEL = ['Not started yet', 'In progress', 'Delivered'][deliveryStage];

  return (
    <div className="space-y-5" data-hub-day="">
      <HubEyebrow about={`Today's tools, open ${HUB_OPEN_WINDOW_PLAIN}. The Hub has the run of the day itself.`}>
        The Day
      </HubEyebrow>
      {lookLine ? <p className="text-sm text-[color:var(--m-slate-2)]" data-day-look="">{lookLine}</p> : null}
      {/* 🪑 Find a guest's seat — today's booked event's shipped scanner, one row (S9, owner 2026-10-29). */}
      <SeatFinderRow eventId={booking.eventId} name={coupleName} />

      {/* Photo / Video — delivery progress + guests headcount; every other trade gets its own door. */}
      {kind === 'photo' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sn-tile">
            <div className="flex items-center gap-2">
              <CheckCircle2 aria-hidden className="h-5 w-5" style={{ color: 'var(--m-sage-deep)' }} strokeWidth={1.75} />
              <p className="text-sm font-semibold text-ink">Delivery to the hosts</p>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="tabular-nums text-2xl font-bold text-ink">{deliveryUnread ? '—' : `${DELIVERY_PCT}%`}</span>
              <span className="text-sm text-[color:var(--m-slate-2)]">{deliveryUnread ? 'couldn’t load' : `done · ${DELIVERY_LABEL}`}</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full" style={{ background: 'var(--m-line-soft)' }}>
              <div className="h-full rounded-full transition-all" style={{ width: `${deliveryUnread ? 0 : DELIVERY_PCT}%`, background: 'var(--m-sage-deep)' }} />
            </div>
            <p className="mt-3 text-xs text-[color:var(--m-slate-2)]">They see these updates live.{look ? null : ' Post your album link + mark complete from the brief.'}</p>
          </div>
          <div className="sn-tile">
            <div className="flex items-center gap-2">
              <Users aria-hidden className="h-5 w-5" style={{ color: 'var(--m-orange-2)' }} strokeWidth={1.75} />
              <p className="text-sm font-semibold text-ink">Guests</p>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="tabular-nums text-2xl font-bold text-ink">
                {attending == null || invited == null ? '—' : `${formatCount(attending)} / ${formatCount(invited)}`}
              </span>
              <span className="text-sm text-[color:var(--m-slate-2)]">{attending == null ? 'couldn’t load' : 'pax'}</span>
            </div>
            <p className="mt-3 text-xs text-[color:var(--m-slate-2)]">
              Attending of invited — pulled live from the hosts’ RSVPs. Know the headcount before you set up.
            </p>
          </div>
        </div>
      ) : opensClient || kind === 'caterer' ? (
        <NonPhotoConsole kind={kind} eventId={booking.eventId} look={look} />
      ) : null}

      {/* Shot list — saved to event_shot_list_items (DAY-10) and read by the couple on their vendor workspace. */}
      {kind === 'photo' ? (
        <ShotListSection eventId={booking.eventId} eventName={coupleName} look={look} />
      ) : null}

      {/* Capture for your website + their recap — work, so not drawn for somebody who only looks. */}
      {look ? null : <div>
        <h2 className="sn-sec">Capture for your website + their recap</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <CaptureCard
            icon={Clapperboard}
            title="Recap capture"
            value={mediaUnread ? 'Couldn’t load' : `${clipCount} ${clipCount === 1 ? 'clip' : 'clips'}`}
            sub={`5s each · up to ${formatCount(MAX_MEDIA_PER_TYPE)}`}
            href={`/vendor-dashboard/clients/${booking.eventId}/editorial-media`}
            hint={!mediaUnread && clipCount >= MAX_MEDIA_PER_TYPE ? 'Limit reached' : null}
          />
          <CaptureCard
            icon={Images}
            title="Photos"
            value={mediaUnread ? 'Couldn’t load' : `${photoCount} ${photoCount === 1 ? 'photo' : 'photos'}`}
            sub={`for your portfolio · up to ${formatCount(MAX_MEDIA_PER_TYPE)}`}
            href={`/vendor-dashboard/clients/${booking.eventId}/editorial-media`}
            hint={!mediaUnread && photoCount >= MAX_MEDIA_PER_TYPE ? 'Limit reached' : null}
          />
          {opensClient ? (
            <CaptureCard
              icon={reviewTile.open ? Star : Circle}
              title="Review the hosts"
              value={reviewTile.value}
              sub={reviewTile.sub}
              // "Opens once you mark complete" — and Mark complete is VendorCompletionCard, at the top of the card's
              // Details section. Bare, this landed on the chat (#5614).
              href={`/vendor-dashboard/clients/${booking.eventId}?tab=details`}
              hint={null}
            />
          ) : null}
        </div>
      </div>}

      {/* Instant reviews from guests — the review QR. */}
      <div>
        <h2 className="sn-sec">Instant reviews from guests</h2>
        <div className="mt-3">
          {reviewQr ? (
            <GuestReviewQr {...reviewQr} businessName={profile.business_name} />
          ) : (
            <div className="sn-tile flex items-start gap-3">
              <Star aria-hidden className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--m-slate-3)' }} strokeWidth={1.75} />
              <div>
                <p className="text-sm font-medium text-ink">Your review QR appears once your page is live</p>
                <p className="mt-1 text-sm text-[color:var(--m-slate-2)]">
                  When your business is verified and your Setnayan page is published, a QR shows here — display or print
                  it at the event so guests can scan and review you.
                </p>
                <Link
                  href={`${routes.vendorDashboard.profile()}#docs`}
                  className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sn-accent hover:underline"
                >
                  Get verified <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * CREW — who may open this event's Event Hub. Your teammates, each switched on per event (the shipped per-event grant,
 * `vendor_event_access_grants`). Owner and admins always have it.
 */
async function crewBody({
  supabase,
  userId,
  ownerUserId,
  vendorProfileId,
  services,
  event,
  open,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  ownerUserId: string;
  vendorProfileId: string;
  services: readonly string[] | null | undefined;
  event: HubEvent;
  open: boolean;
}): Promise<ReactNode> {
  if (event.lock) return <HubLockRow lock={event.lock} />;
  if (!open) {
    return (
      <div>
        <HubEyebrow about="Crew join the Hub of a day your shop works. This event has no booked day for your shop.">
          Crew for the day
        </HubEyebrow>
        <p className="py-3 text-[14px] text-[color:var(--m-slate-2)]">No day of yours on this event — there is no Hub for a crew to join.</p>
      </div>
    );
  }
  const [crew, role] = await Promise.all([
    readCrew({ supabase, userId, vendorProfileId, services, event }),
    resolveVendorRoleForProfile(supabase, userId, vendorProfileId).catch(() => null), // the role in THIS shop
  ]);
  // Who switches teammates on: the shop's owner and its Shop Managers, as the table's own rule. Anybody else is told so.
  if (role && !canManageVendor(role)) {
    return (
      <div>
        <HubEyebrow>Your team on this event</HubEyebrow>
        <p className="py-3 text-sn-base text-[color:var(--m-slate-2)]">The shop&rsquo;s owner or a Shop Manager chooses who opens this event.</p>
      </div>
    );
  }
  const [teamRows, grantRows, roleNames] = role
    ? await Promise.all([
        fetchVendorTeam(supabase, vendorProfileId).catch(() => null),
        supabase
          .from('vendor_event_access_grants')
          .select('grantee_user_id, revoked_at')
          .eq('vendor_profile_id', vendorProfileId)
          .eq('event_id', event.eventId),
        fetchVendorRoleNames(supabase, vendorProfileId).catch(() => null),
      ])
    : [null, null, null];
  if (teamRows == null || roleNames == null || grantRows == null || grantRows.error) {
    // A refused read is said — never an empty team, which would read as "nobody can help you".
    if (grantRows?.error) logQueryError('VendorOnTheDay.crewGrants', grantRows.error, { eventId: event.eventId }, 'graceful_degrade');
    return (
      <div>
        {crew}
        <HubEyebrow>Your team on this event</HubEyebrow>
        <p className="py-3 text-[14px] text-[color:var(--m-slate-2)]">Couldn’t load your team — try again in a moment.</p>
      </div>
    );
  }
  const grantedIds = new Set(
    ((grantRows.data ?? []) as { grantee_user_id: string; revoked_at: string | null }[])
      .filter((g) => !g.revoked_at)
      .map((g) => g.grantee_user_id),
  );
  // Past RLS: a person's name is their own row. The role above decided first, as on the Team page.
  const onTheTeam = teamRows.filter((m) => !m.deactivated_at || m.paused_by_plan_at);
  const [people, withClient] = await Promise.all([
    enrichTeamWithUsers(createAdminClient(), onTheTeam).catch((err: unknown) => {
      logQueryError('VendorOnTheDay.crewNames', err, { eventId: event.eventId }, 'graceful_degrade');
      return onTheTeam.map((m) => ({ ...m, email: null, display_name: null }));
    }),
    seatsWithThisClient(createAdminClient(), vendorProfileId, event.eventId),
  ]);
  const members: GrantableMember[] = people.map((m) => ({
    userId: m.user_id,
    name: m.display_name?.trim() || m.email?.trim() || null,
    roleLabel: chatRoleOf(roleNames, m.duty, m.user_id === ownerUserId ? 'owner' : m.role),
    isOwnerAdmin: isVendorAdminRole(m.role),
    granted: grantedIds.has(m.user_id),
    hasClient: !worksGivenClients(m) ? false : withClient ? withClient.has(m.vendor_team_member_id) : null,
    paused: Boolean(m.deactivated_at),
  }));
  return (
    <div>
      {crew}
      {members.length > 0 ? (
        <AccessGrants eventId={event.eventId} members={members} />
      ) : (
        <div>
          <HubEyebrow>Your team on this event</HubEyebrow>
          <p className="py-3 text-[14px] text-[color:var(--m-slate-2)]">Only you so far — add teammates under Shop › Team.</p>
        </div>
      )}
    </div>
  );
}

/**
 * 📱 CREW FOR THE DAY (owner 2026-10-29) — the event's ONE crew QR and the phones on it, for the shop's owner and
 * admins (the tables' own RLS: nobody else reads or decides the crew). Read under the caller's own client; a refused
 * read is said, never an empty crew.
 */
async function readCrew({
  supabase,
  userId,
  vendorProfileId,
  services,
  event,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  vendorProfileId: string;
  services: readonly string[] | null | undefined;
  event: HubEvent;
}): Promise<ReactNode> {
  if (!canManageVendor(await resolveVendorRoleForProfile(supabase, userId, vendorProfileId).catch(() => null))) return null;
  const [coordinates, codeRes, passRes] = await Promise.all([
    shopCoordinatesEvent(createAdminClient(), { eventId: event.eventId, vendorProfileId }),
    supabase
      .from('vendor_crew_codes')
      .select('token, ends_at')
      .eq('vendor_profile_id', vendorProfileId)
      .eq('event_id', event.eventId)
      .maybeSingle(),
    supabase
      .from('vendor_crew_passes')
      .select('pass_id, display_name, crew_role, status, requested_at')
      .eq('vendor_profile_id', vendorProfileId)
      .eq('event_id', event.eventId)
      .order('requested_at', { ascending: true }),
  ]);
  // 🧭 Is the shop the coordinator HERE? Only then does its crew's scanner open, and the crew's words say so. What the
  // hosts booked answers; not read, only a shop that does nothing else is taken for one.
  const coordinator = coordinates ?? onlyCoordinates(services);
  const unreadable = Boolean(codeRes.error || passRes.error);
  if (codeRes.error) logQueryError('VendorOnTheDay.crewCode', codeRes.error, { eventId: event.eventId }, 'graceful_degrade');
  if (passRes.error) logQueryError('VendorOnTheDay.crewPasses', passRes.error, { eventId: event.eventId }, 'graceful_degrade');
  const code = codeRes.data as { token: string; ends_at: string } | null;
  let qr: CrewPanelQr | null = null;
  if (code) {
    const url = `${SITE_URL}${crewJoinPath(code.token)}`;
    const svg = await QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 1, width: 240, color: QR_COLOURS });
    // 🕰 B5: the code's real end, from the database — "ended …" once it has passed, never a dead code read as live.
    qr = { url, svg, endsWords: crewQrEndsWords(code.ends_at) ?? 'its end couldn’t be read' };
  }
  const passes: CrewPanelPass[] = ((passRes.data ?? []) as { pass_id: string; display_name: string; crew_role: string; status: string }[]).map((p) => ({
    passId: p.pass_id,
    name: p.display_name,
    role: crewRoleOf(p.crew_role),
    status: p.status === 'allowed' || p.status === 'removed' ? p.status : 'waiting',
  }));
  return <CrewPanel shopId={vendorProfileId} eventId={event.eventId} eventName={event.name} coordinator={coordinator} qr={qr} passes={passes} unreadable={unreadable} />;
}

/**
 * THE EVENT'S PAGES — the SAME screens the hosts use, opened inside the app (prototype `hubPages`: an icon row per page
 * with its live count, opening in place). Run as the coordinator: their own event's Guests · Seats · Schedule · Event
 * Hub, through the hosts' door (which admits them by its own shipped check). Booked only: the shipped view-only pages
 * for what this shop does there (`forYourServicePages`, the S3 "For your service").
 *
 * 📊 COUNTS ONLY FROM READS ALREADY MADE — Guests from the brief (booked + unlocked), Schedule / Run of show from the
 * run-of-show read (`scheduleLine`). Seats, the Event Hub, the mood board, the production sheet and the event card
 * have no count a supplier's session reads here today, so their rows keep their plain words — never an invented number.
 */
function pagesBody({
  event,
  services,
  bookedCategories,
  invited,
  attending,
  scheduleLine,
}: {
  event: HubEvent;
  services: string[];
  bookedCategories: string[] | null;
  invited: number | null;
  attending: number | null;
  /** "11 moments · 1:00 PM – 9:30 PM", or null when the read was not made / refused. */
  scheduleLine: string | null;
}): ReactNode {
  const about =
    'The same screens the hosts use, opened inside your app — never a jump into anything else. Run as their coordinator, you can help as the hosts allowed; booked only, you can look.';
  if (event.runHref) {
    const base = event.runHref;
    const access = 'You can help here — as much as the hosts allowed you.';
    const guests = attending != null && invited != null ? `${formatCount(invited)} invited · ${formatCount(attending)} coming` : 'Their guest list';
    return (
      <div data-hub-pages="run">
        <HubEyebrow about={about}>The event’s pages</HubEyebrow>
        <p className="pb-1 text-[13.5px] text-[color:var(--m-slate-2)]">You run it — as much as the hosts allowed you.</p>
        <HubPageRows>
          <HubPageRow pageKey="guests" icon={Users} label="Guests" line={guests} href={`${base}/guests`} access={access} />
          <HubPageRow pageKey="seats" icon={Armchair} label="Seats" line="Tables and who sits where" href={`${base}/seating`} access={access} />
          <HubPageRow
            pageKey="schedule"
            icon={CalendarDays}
            label="Schedule"
            line={scheduleLine ?? 'The run of show, hour by hour'}
            href={`${base}/schedule`}
            access={access}
          />
          <HubPageRow pageKey="maker" icon={PanelsTopLeft} label="The Maker" line="The guests’ page for the event" href={`${base}/launch`} access={access} />
        </HubPageRows>
      </div>
    );
  }
  const doors = forYourServicePages({
    eventId: event.eventId,
    stage: event.when === 'past' ? 'done' : 'booked',
    shopServices: services,
    eventTiles: tilesForVendorCategories(bookedCategories),
  });
  return (
    <div data-hub-pages="booked">
      <HubEyebrow about={about}>The event’s pages</HubEyebrow>
      {/* CHAT-33 (walk 16 Nov 2026): said ONCE, here, for every row below — each row repeated it inside its fold. */}
      <p className="pb-1 text-[13.5px] text-[color:var(--m-slate-2)]">View only — ask the hosts for more.</p>
      <HubPageRows>
        {doors.map((d) => (
          <HubPageRow
            key={d.key}
            pageKey={d.key}
            icon={BOOKED_PAGE_ICON[d.key] ?? FileText}
            label={d.label}
            line={d.key === 'run' && scheduleLine ? scheduleLine : d.line}
            href={d.href}
          />
        ))}
      </HubPageRows>
    </div>
  );
}

/** Each "For your service" page's row icon (the prototype's round icon per page). */
const BOOKED_PAGE_ICON: Record<string, typeof Users> = {
  mood: Palette,
  seats: Armchair,
  run: CalendarDays,
  sheet: ClipboardList,
  card: FileText,
};

/** Section 4 wrapper — the shot list only makes sense with an event. */
async function ShotListSection({
  eventId,
  eventName,
  look,
}: {
  eventId: string | null;
  eventName: string | null;
  look: boolean;
}) {
  if (!eventId) {
    return (
      <div>
        <h2
          className="tabular-nums text-[12px] uppercase tracking-[0.2em]"
          style={{ color: 'var(--m-slate-3)' }}
        >
          Shot list · the hosts can follow along
        </h2>
        <p
          className="sn-tile mt-3 text-sm"
          style={{ color: 'var(--m-slate-2)' }}
        >
          Your must-get shot list appears here on an event day, ready to check off as you shoot. Once you save it, the hosts see it on their supplier page.
        </p>
      </div>
    );
  }
  // What a new list starts from follows the event's kind; a refused read starts the plain one, never a wedding's.
  const { data: kindRow, error: kindError } = await createAdminClient().from('events').select('event_type').eq('event_id', eventId).maybeSingle();
  if (kindError) logQueryError('VendorOnTheDay.shotListKind', kindError, { eventId }, 'graceful_degrade');
  const eventType = (kindRow as { event_type?: string | null } | null)?.event_type ?? null;
  // Saved to the DB; localStorage is only its offline cache.
  return (
    <div>
      <h2 className="sn-sec">Shot list · the hosts can follow along</h2>
      <div className="mt-3">
        <ShotList eventId={eventId} eventName={eventName ?? 'this event'} eventType={eventType} look={look} />
      </div>
    </div>
  );
}

/** A single capture tile in section 5. */
function CaptureCard({
  icon: Icon,
  title,
  value,
  sub,
  href,
  hint,
}: {
  icon: typeof Camera;
  title: string;
  value: string;
  sub: string;
  href: string | null;
  hint: string | null;
}) {
  const inner = (
    <div className="sn-tile flex h-full flex-col">
      <div className="flex items-center gap-2">
        <Icon aria-hidden className="h-5 w-5" style={{ color: 'var(--m-orange-2)' }} strokeWidth={1.75} />
        <p className="text-sm font-semibold" style={{ color: 'var(--m-ink)' }}>
          {title}
        </p>
      </div>
      <p className="mt-3 tabular-nums text-xl font-bold" style={{ color: 'var(--m-ink)' }}>
        {value}
      </p>
      <p className="mt-1 text-xs" style={{ color: 'var(--m-slate-3)' }}>
        {sub}
      </p>
      {hint ? (
        <p className="mt-2 text-[12px] font-medium" style={{ color: 'var(--m-sage-deep)' }}>
          {hint}
        </p>
      ) : null}
      {href ? (
        <span
          className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold"
          style={{ color: 'var(--m-orange-2)' }}
        >
          Open <ArrowRight aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
        </span>
      ) : null}
    </div>
  );
  if (!href) return inner;
  return (
    <Link href={href} className="sn-press block">
      {inner}
    </Link>
  );
}

/** The non-photo console variants (coordinator / caterer / band / general).
 *  Each routes into the surface that already owns its day-of tool, so the
 *  console stays honest to what exists — no duplicated data plumbing. */
function NonPhotoConsole({
  kind,
  eventId,
  look,
}: {
  kind: Exclude<DayOfConsoleKind, 'photo'>;
  eventId: string | null;
  look: boolean;
}) {
  // "Your event brief" · "Run the floor … from the couple's brief" · "Your
  // setlist". All three are the BRIEF, so the section is named — a bare client
  // route is a chat landing since #5614, and a tile that says "Headcount,
  // palette, the day-of timeline" opening a conversation is the day-of screen
  // telling the supplier the wrong thing on the one morning it matters.
  const target = eventId
    ? kind === 'caterer'
      ? routes.vendorDashboard.clients.productionSheet(eventId)
      : `${routes.vendorDashboard.clients.detail(eventId)}?tab=details`
    : kind === 'band'
      ? routes.vendorDashboard.repertoire()
      : routes.vendorDashboard.customers();

  const copy: Record<
    Exclude<DayOfConsoleKind, 'photo'>,
    { icon: typeof Camera; title: string; sub: string }
  > = {
    coordinator: {
      icon: UserCheck,
      title: 'Run the floor',
      sub: 'Follow the live run-of-show, keep suppliers moving, and log anything that comes up — all from the hosts’ brief.',
    },
    caterer: {
      icon: UtensilsCrossed,
      title: 'Final headcount & meal splits',
      sub: 'Attending pax + per-part counts, pulled live from the hosts’ RSVPs, with your portion math on the production sheet.',
    },
    band: {
      icon: Music,
      title: 'Your setlist',
      sub: 'The songs you play, ready against the hosts’ requests so you go on knowing the room.',
    },
    general: {
      icon: PackageCheck,
      title: 'Your event brief',
      sub: 'Headcount, palette, the day-of timeline, and the delivery handover — everything for this booking in one place.',
    },
  };
  const c = copy[kind];
  const Icon = c.icon;

  return (
    <div className="mt-4 space-y-3">
      <Link
        href={target}
        className="sn-tile sn-press flex items-center justify-between gap-4 sm:p-6"
      >
        <span className="flex items-start gap-3">
          <Icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--m-orange-2)' }} strokeWidth={1.75} />
          <span>
            <span className="block text-base font-semibold" style={{ color: 'var(--m-ink)' }}>
              {c.title}
            </span>
            <span className="mt-0.5 block text-sm" style={{ color: 'var(--m-slate-2)' }}>
              {c.sub}
            </span>
          </span>
        </span>
        <ArrowRight aria-hidden className="h-5 w-5 shrink-0" style={{ color: 'var(--m-slate-3)' }} strokeWidth={1.75} />
      </Link>
      {/* Coordinators get their day-of issues log inline (device-local, offline
          tolerant) — the shipped command-center tool, preserved through the
          reskin. */}
      {kind === 'coordinator' && eventId ? <IssuesLog eventId={eventId} look={look} /> : null}
    </div>
  );
}
