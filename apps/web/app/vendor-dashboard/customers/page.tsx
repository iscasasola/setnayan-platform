import { getCurrentUser } from '@/lib/auth';
import { isBookedStatus } from '@/lib/booked-status';
import { readListedPlaces } from '@/lib/shop-places.server';
import { shopPlaceNames } from '@/lib/shop-places';
import { knownEventDate } from '@/lib/event-date-words';
import Link from 'next/link';
import { startAhead } from '@/lib/start-ahead';
import { readHandledByForShop, currentHandlerOf } from '@/lib/handled-by.server';
import { mayAnswerHandOver, mayMoveClient, type HandoverCaller } from '@/lib/client-handover';
import { ClientHandling, type ClientHandlingView } from './_components/client-handling';
import { setVendorRoleNames } from '../team/actions';
import { dutyWorksAtABranch, roleNameOf, type VendorRoleNames } from '@/lib/vendor-duties';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { ClipboardList, FileSignature, FileText } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { formatPhp } from '@/lib/orders';
import { fetchVendorThreadsDetailed } from '@/lib/chat';
import { readAllPages, readInChunks } from '@/lib/read-all-pages';
import { BOOKED_DATE_HELD_LINE } from '@/lib/booking-ask-words';
import {
  fetchVendorBlocksDetailed,
  fetchVendorDayStates,
  fetchVendorMonthDayStates,
  fetchVendorPoolBookingsDetailed,
  fetchVendorPools,
  fetchVendorPoolsOrNull,
} from '@/lib/vendor-schedule';
import {
  asksByDate,
  clockWords,
  dayAnswerOfGroups,
  DAY_UNREAD_ANSWER,
  dayGroupsOf,
  daySheetHref,
  daysFrom,
  nearWord,
  openAsksOf,
  rangeWords,
  seatsByPool,
  SET_HOW_MANY_A_DAY_HREF,
  type DatesAsk,
} from '@/lib/vendor-dates';
import { blockClosesDay, repeatWords } from '@/lib/not-available';
import { fullDaysAsBlocks, fullDaysAsSeats, fullPoolDays, type RefusedCards } from '@/lib/agreed-full-days';
import { readRefusedCards } from '@/lib/agreed-full-days.server';
import { hallGuests, hallsAnswer, hallsOnDay, holdsAsClosures, joinedCardOnDay, withAgreedHalls } from '@/lib/vendor-halls';
import { vendorAllowance } from '@/lib/vendor-feature-gate';
import { entryTierAllowance, tierCaps } from '@/lib/vendor-tier-caps';
import { fetchCapsWithAddOns } from '@/lib/vendor-ultra-addons';
import { bookedDayNotSet } from '@/lib/booked-day-not-set';
import { datesBlocksForWire, datesBookingsForWire } from './dates-wire';
import { readBookedDayHours } from '@/lib/booked-day-hours.server';
import { fetchVendorWaitlist, fetchVendorWaitlistRead } from '@/lib/vendor-waitlist';
import { fetchVendorServices } from '@/lib/vendor-services';
import {
  fetchVendorTeam,
  enrichTeamWithUsers,
  fetchAgentServiceAssignments,
  fetchVendorRoleNames,
} from '@/lib/vendor-team';
import { manilaTodayIso } from '@/lib/vendor-cashflow';
import { readVendorPaydayInstallments } from '@/lib/vendor-payday-read';
import { createAdminClient } from '@/lib/supabase/admin';
import { readShopPerGuest } from '@/lib/claimed-per-guest-shop.server';
import { shopPerGuestNote } from '@/lib/claimed-per-guest-follow';
import { buildCustomerCalendarMonth, computeEventMoneyPositions, type EventMoneyPosition } from '@/lib/vendor-customers';
import {
  customerLaneOf,
  groupByLane,
  holdingByDate,
  CUSTOMER_LANES,
  type CustomerLane,
  type PipelineCustomer,
  onlyCandidateDay,
} from '@/lib/vendor-customer-pipeline';
import { rowReadsCompleted } from '@/lib/vendor-thread-stage';
import { eventTypeLabel } from '@/lib/demand-radar';
import { filterBySearch, paginate, parseSearchParam } from '@/lib/paginate';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { formatCount } from '@/lib/format-number';
import { isAvailabilityStyle, type AvailabilityStyle } from '@/lib/availability-styles';
import { CustomersRoster, type RosterRow } from './_components/customers-roster';
import { readSupplierEventLines } from '@/lib/supplier-event-lines.server';
import { stageOfLane } from '@/lib/supplier-event-lines';
import {
  KeptNotesFold,
  OtherChatsFold,
  OutsideClientRows,
  type OtherChat,
  type OutsideClient,
  type OutsideCode,
} from './_components/people-more';
import { CustomersPin } from './_components/customers-pin';
import { MeetingsList, PaymentsList } from './_components/clients-tile-lists';
import { WorkCreditRows } from './_components/work-credit-rows';
import { readShopCredits } from '@/lib/work-credits.server';
import { ClientsUnreadRows, type UnreadClientRow } from './_components/clients-unread-rows';
import { ClientsMonthSheet } from './_components/clients-month-sheet';
import { readClientsUnread } from './clients-unread.server';
import { readClientsGivenToMe } from '@/lib/clients-given-to-me.server';
import { ReadFailedBody } from '../_components/set-two/read-failed';
import { CLIENTS_CLOSED_HREF, clientsAreClosed, canManageVendor, clientMoneyAnswer, resolveVendorStanding } from '@/lib/vendor-role';
import { RoleNotRead } from '../_components/role-not-read';
import { EventsYouRunRows } from '../_components/events-you-run-rows';
import { readEventsYouRunWithNeeds } from '@/lib/events-you-run.server';
import { OPEN_MEETING_STATUSES, openMeetingsWindow, type ClientMeeting } from './clients-tiles';
import { moneyPicture } from '@/lib/vendor-money';
import { ClientsShowSort } from './_components/clients-show-sort';
import { clientStatusOf, clientsChoiceApplied, clientsChoiceOf, groupKeyOf, narrowClients, orderClients, scheduleScopeOptions, type ClientsContext } from './clients-show-sort';
import { resolveAppointmentLabel } from '@/lib/appointments';
import {
  CUSTOMERS_DOORS,
  CUSTOMERS_LISTS,
  CUSTOMERS_LIST_LANES,
  customersDoorOf,
  type CustomersDoorKey,
  type CustomersListKey,
} from './segments';
import { CustomersSettings } from './_components/customers-settings';
import { CustomersSettingsBody } from './_components/customers-settings-body';
import { InquiryOutcomesRollup } from '../messages/_components/inquiry-outcomes-rollup';
import { fetchVendorOutcomeRollup } from '@/lib/inquiry-outcomes';
import { eventChatTitle, eventDateOptionWords } from '@/lib/event-chat-title';
import { ChatOriginMark } from '@/app/_components/chat/chat-back';
import { OutsideClientAdd } from './_components/outside-client-add';
import { ClientsEmptyAdd, ClientsSearch } from './_components/clients-search';
import { MiniTour } from '@/app/_components/mini-tour';
import { ThumbRow } from '@/components/thumb-row';
import { rosterView } from './roster-view';
import { DatesFolds } from './_components/dates-folds';
import { BlockDateAdd } from './_components/dates-sheets';
import { DaySheet, type DaySheetData } from './_components/day-sheet';
import { readOpenAsks } from './open-asks';
import { CUSTOMER_SEGMENT_HREFS, customersSegmentOf, foldsOf, monthOnArrival, oldPeopleAddressForward } from './segments';
import { keepParamsFrom } from '../_components/list-pager';
import { LinkPickMenu } from '@/app/_components/link-pick-menu';
import { fetchVendorRoomEventsDetailed } from '@/lib/vendor-room-access';
import { BOOKED_ALL_MONTHS_HREF, BOOKED_THIS_MONTH_HREF, BOOKED_WITHIN_MONTH, bookedEventIdsInMonth, bookedThisMonthCount } from '@/lib/booked-this-month';
import { SupplierThumbRow } from '../_components/supplier-thumb-row';
import { SupplierToast, type SupplierOutcomeTone } from '../_components/supplier-toast';
import { DATES_NOTICES } from '../calendar/dates-notices';
import {
  addManualBlock,
  importExternalClient,
  notifyWaitlistSlot,
  pickWaitlistCouple,
  removeBlock,
  setCalendarDayState,
  updateWaitlistSettings,
} from '../calendar/actions';
import {
  FeatureAccordion,
  AccordionSkeleton,
  type AccordionSection,
} from '../_components/feature-accordion';
import BookingsSurface from '../bookings/surface';
import { CustomersMoney } from './_components/money-segment';
import ContractsSurface from '../contracts/surface';
import ProposalsSurface from '../proposals/surface';
import { CLIENTS_WHOLE_MONTH_VALUE, routes } from '@/lib/routes';

export const metadata = { title: 'Clients' };

/**
 * /vendor-dashboard/customers — Customers = Events · Dates · Money (S-PR2,
 * corpus `SUPPLIER_DASHBOARD_REDESIGN_2026-10-08_fable.md` § 3; owner-approved
 * 2026-10-08, layout "B"; the first view renamed People → Events 2026-10-30).
 *
 * 🗂 CUSTOMERS ARE EVENTS, NOT PEOPLE (owner 2026-10-29: *"a people can have
 * multiple events? and in one event, can have multiple cohost?"* ⇒ DECISION_LOG
 * "CUSTOMERS ARE EVENTS, NOT PEOPLE"; re-reported 2026-10-30: *"supplier
 * dashboard>Customers still show people and not events"*). The first view is
 * EVENTS: one row per event ("Indalecio & Claire · Wedding · Dec 18"), a host
 * with two events is two rows, and an opened row lists everyone hosting it.
 * The old `?seg=people` address forwards here (`oldPeopleAddressForward`).
 *
 * ONE segmented control (the Guests/Suppliers shape, the shared pill track),
 * three views of the same bookings, each with its own address (`?seg=`):
 *
 *   Events — the shop's customers' events, waiting first: one row per event,
 *            the outside bookings and the kept notes (the retired Clients
 *            page), search + Add in the thumb row. The page's FIRST view.
 *   Dates  — the month (`#calendar`), its availability tools and the QR codes.
 *            Redrawn by S-PR3; moved here unchanged.
 *   Money  — Bookings (`#bookings`) and Payday (`#payday`), with Quotes and
 *            Contracts. Redrawn by S-PR4; moved here unchanged.
 *
 * 🔑 EACH SEGMENT READS ONLY WHAT IT DRAWS (owner 2026-10-08: "the fewest
 * requests"). Events no longer pays for the month grid's day states, waitlist,
 * pools, services and team; Dates no longer pays for the roster.
 *
 * Every number resolves from a real query/RPC. Where a value has no source
 * (the couple's venue when they have not set one) the row says less, never
 * something invented.
 */

type Props = {
  searchParams: Promise<{
    seg?: string;
    m?: string;
    et?: string;
    cat?: string;
    lane?: string;
    /** The roster's page (1-based). Paged after the lane order, never before. */
    page?: string;
    /** The outside clients' page. */
    copage?: string;
    /** Name search over the roster and the outside clients, applied before paging. */
    q?: string;
    /** An outcome of an outside client's Add / Remove (`calendar/actions.ts`). */
    notice?: string;
    /** `?add=outside` — an older link that named the Add form opens it. */
    add?: string;
    open?: string;
    tab?: string;
    /** Dates › one day (frame 35). */
    day?: string;
    /** 🖥 Dates › one day, on a computer: the group whose bookings the right column lists (step 4). */
    grp?: string;
    /** Events' door (`asking · talking · booked · done`) a pager link keeps. */
    door?: string;
    /** `?within=month` — Booked narrowed to this month (Today's "Booked · events this month", owner 75a46e3c item 9). */
    within?: string;
    /** The archived-and-closed chats' page. */
    opage?: string;
    /** An outside booking just added (or a code just made for it) — its row opens. */
    block?: string;
    /** Customers ⚙ is open (`customers-settings.tsx`) — the sheet's rows are read and drawn. */
    gear?: string;
    /** A save inside the ⚙ — its answer (`calendar/actions.ts` · `payment-options/actions.ts`). */
    gnotice?: string;
    gmsg?: string;
    gerror?: string;
    /** `?cal=month` — Today's "All dates" opens the calendar on the whole month (S7); every other way in rests on the week. */
    cal?: string;
  }>;
};

type SP = Record<string, string | string[] | undefined>;

/*
  🗑 `STATUS_PILL` LIVED HERE AND IS DELETED. It mapped five statuses —
  booked · locked · whitelist · waitlist · in_conversation — to pill colours,
  and the assembly loop could only ever produce TWO of them.

  ⛔ AND NO `waitlist` LANE REPLACES IT. Picking somebody off the waitlist does
  nothing today and still reports success — a chip whose only action is a lie
  is a fake door. The waitlist queue surfaces on the month (Dates), where it
  says something true.
*/

/** An outside client's Add / Remove, said once by the toast and kept as the status line. */
const EVENTS_NOTICES: Record<string, { tone: SupplierOutcomeTone; text: string; retry?: boolean }> = {
  client_imported: { tone: 'ok', text: 'Booking from outside added. It holds that date on your schedule now.' },
  block_gone: { tone: 'note', text: 'That was already taken off. This is your calendar now.' },
  block_removed: { tone: 'ok', text: 'Booking from outside removed. The date is open again.' },
  bad_dates: { tone: 'bad', text: 'Those dates don’t work. Check the first and last day.', retry: true },
  bad_name: { tone: 'bad', text: 'The client needs a name. Nothing was added.', retry: true },
  bad_pool: { tone: 'bad', text: 'Pick which schedule this client belongs to. Nothing was added.', retry: true },
  save_failed: { tone: 'bad', text: 'That did not go through. Nothing changed — please try again.', retry: true },
};

/* ═══ EVENTS (People until 2026-10-30 — "Customers are events") ═══════════ */

async function CustomersPipeline({ search }: { search: Awaited<Props['searchParams']> }) {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  if (await clientsAreClosed(supabase, user.id, profile.vendor_profile_id)) redirect(CLIENTS_CLOSED_HREF);

  const vendorProfileId = profile.vendor_profile_id;
  // 💳 A role without `client_money` gets the list with no money line, no payment word and no price.
  const moneyAnswer = await clientMoneyAnswer(supabase, user.id, vendorProfileId);
  if (moneyAnswer === 'unread') return <RoleNotRead inside />;
  const money = moneyAnswer === 'yes';
  const todayIso = manilaTodayIso();
  // 📅 The month on top (Build 2 #43a): its own reads start NOW, beside the list's — one round, not a waterfall.
  const month = /^\d{4}-\d{2}$/.test(search.m ?? '') ? (search.m as string) : todayIso.slice(0, 7);
  const monthReads = startMonthReads(supabase, vendorProfileId, month, todayIso);
  // 🤝 Hosts who named this shop for an event it worked (`readShopCredits` answers null on a refusal, never throws).
  const workCreditsRead = readShopCredits(supabase, createAdminClient(), vendorProfileId);

  // The roster's reads, in parallel. Each helper is the SAME one the
  // dedicated pages use — one source of truth per surface.
  /*
    ⚡ STARTED NOW, AWAITED WHERE THEY ARE DRAWN (owner 2026-10-29, "fastest load and fewest requests"): the won/lost
    roll-up and the kept notes depend on nothing else on this page, so they ride alongside the roster's reads instead
    of waiting behind them — one round of parallel reads, not a waterfall.
  */
  const outcomeRollupRead = fetchVendorOutcomeRollup(supabase, vendorProfileId);
  /*
    📊 BOOKED · THIS MONTH (owner 2026-11-16, DECISION_LOG 75a46e3c item 9; EB-219): Today's stat opens Booked with
    `?within=month`, and the list then counts the SAME set Today counted — `bookedEventIdsInMonth` over the same read
    (`fetchVendorRoomEventsDetailed`), never the roster's own all-dates lanes. Read only when asked for.
    🔒 `booked-this-month-is-one-number.test.ts`.
  */
  const bookedThisMonthRead =
    search.within === BOOKED_WITHIN_MONTH
      ? fetchVendorRoomEventsDetailed(supabase, vendorProfileId).catch(() => ({ events: [], complete: false }))
      : null;
  const keptNotesRead = supabase
    .from('vendor_client_notes')
    .select('note_id, body, created_at')
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .is('event_id', null)
    .order('created_at', { ascending: false })
    .limit(50);
  /*
    👥 HANDLED BY (Show & sort, spec §9 #7) — the team and its service assignments, the shop's own pair
    (`vendor_service_agents`, what `agent_customer_event_ids()` scopes an agent by). Refused → null: Handled by says
    the team couldn't load, and nobody is narrowed by a guess.
    ⚡ Started NOW, beside the roster's reads (speed pass 2026-11-18) — it needs nothing from them; awaited where it was.
  */
  const teamReads = startAhead(
    Promise.all([
      fetchVendorTeam(supabase, vendorProfileId).catch(() => null),
      fetchAgentServiceAssignments(supabase, vendorProfileId).catch(() => null),
      fetchVendorServices(supabase, vendorProfileId).catch(() => null),
    ]),
  );
  // 🔒 The clients that open for somebody who works their own clients: the page's own question (`lib/clients-given-to-me.server.ts`).
  const givenToMeRead = startAhead(readClientsGivenToMe(supabase, vendorProfileId));
  const standingRead = startAhead(resolveVendorStanding(supabase, user.id).catch(() => null));
  /*
    ⚡ THE SHOP'S OWN `event_vendors` ROWS start now too (speed pass 2026-11-18): the read is scoped by this caller's
    profile id alone, so it needs nothing from the reads beside it. Why it uses the admin client, and why it is paged,
    is said where it is awaited.
  */
  const rosterAdmin = createAdminClient();
  const rosterBookingsRead = startAhead(readAllPages(
    async (from, to) => {
      const { data, error, count } = await rosterAdmin
        .from('event_vendors')
        .select(
          'vendor_id, event_id, status, lock_request_state, lock_requested_at, lock_agreed_at, lock_request_expires_at, completion_status, customer_confirmed_received_at, service_id',
          { count: 'exact' },
        )
        .eq('marketplace_vendor_id', vendorProfileId)
        .is('archived_at', null)
        // A covered cascade line carries no request of its own — only the anchor is
        // asked — and folding one in would put the same event on the roster
        // twice. Same filter the Answers Desk applies to the identical question.
        .or('package_role.is.null,package_role.eq.anchor')
        .order('vendor_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: 1000 },
  ));
  // 👤 Who handles each client (d–h (f)) — the server's columns, started beside the roster read.
  const handledByRead = startAhead(readHandledByForShop(rosterAdmin, vendorProfileId));
  const rolesWhereRead = startAhead(
    Promise.all([
      // Accepted branches only (owner 8 Dec 2026): a branch request is not a place work is split to yet.
      rosterAdmin.from('vendor_branches').select('branch_id, branch_label').eq('parent_vendor_profile_id', vendorProfileId).eq('review_state', 'accepted').is('cancelled_at', null),
      fetchVendorRoleNames(rosterAdmin, vendorProfileId).catch(() => ({}) as VendorRoleNames),
    ]),
  );
  // 🗂 Show › Coordinating (five tabs, 1 Dec): this person's live coordinator seats — the cache()d read the layout and
  // Today start too, so it costs no trip of its own. Fails closed: a refused read says so in the list.
  const coordinatingRead = startAhead(readEventsYouRunWithNeeds(supabase, user.id).catch(() => ({ events: [], measured: false })));
  const refusedCardsRead = startAhead(readRefusedCards(rosterAdmin, { vendorProfileId, from: todayIso }));
  const [poolsRead, bookedRead, blocksRead, threadsRead, paydayRes, meetingsRead] = await Promise.all([
    // The schedules an outside client can hold a date on (the Add sheet). D-5: the HONEST read — null when refused.
    fetchVendorPoolsOrNull(supabase, vendorProfileId),
    // LEFT ON THE POOL READ — CAPACITY, not the room: `poolBooked` below is the
    // floor that keeps a held date on the roster whatever else is missing.
    fetchVendorPoolBookingsDetailed(supabase, vendorProfileId),
    // The outside clients are the shop's `external_client` blocks. Paged to the
    // server's count; `complete` says so under their list when it falls short.
    fetchVendorBlocksDetailed(supabase, vendorProfileId),
    // Detailed: the roster says so on screen when the read could not prove it
    // reached every thread (`fetchVendorThreadsDetailed`).
    fetchVendorThreadsDetailed(supabase, vendorProfileId),
    // Frozen installment plan across all booked events (ownership-gated RPC),
    // paged to the server's exact count — see `lib/vendor-payday-read.ts`.
    money ? readVendorPaydayInstallments(supabase, { ledgerAdmin: rosterAdmin, shop: vendorProfileId, ownLogin: profile.user_id === user.id }) : { rows: [], complete: true, error: null },
    /*
      🗓 SCHEDULES (v113 tile, spec §9 #7) — the shop's meetings still to come: tastings, ocular visits, run-throughs
      (`event_appointments`, its own vendor-read policy). Counted exactly; the first 200 are listed.
    */
    supabase
      .from('event_appointments')
      .select('appointment_id, event_id, type, custom_label, scheduled_at, status', { count: 'exact' })
      .eq('vendor_profile_id', vendorProfileId)
      .in('status', [...OPEN_MEETING_STATUSES])
      .or(openMeetingsWindow(todayIso))
      .order('scheduled_at', { ascending: true, nullsFirst: false })
      .limit(200),
  ]);
  // 👥 Started beside the roster's reads (`teamReads`, above).
  const [teamRead, assignmentsRead, servicesRead] = await teamReads;

  const bookings = bookedRead.bookings;
  const threads = threadsRead.threads;
  // 💬 UNREAD FIRST (five tabs, 1 Dec): the nav's own rule over the shop's chats (`clients-unread.server.ts`), started
  // as soon as the threads are known — beside the roster's next reads, not after them.
  const clientsUnreadRead = startAhead(readClientsUnread(supabase, user.id, threads));
  // D-5 (supplier audit 2026-11-17): a refused pools read is not "no schedules" — it told a shop that already has
  // schedules to "Set how many events you take a day".
  const pools = poolsRead ?? [];
  const poolsUnread = poolsRead === null;
  // 🔢 The days this shop is full on from its yes, before a first payment (`lib/agreed-full-days.ts`).
  const refusedCards = await refusedCardsRead;
  const fullDays = refusedCards ? fullPoolDays(refusedCards, pools) : [];
  // ⚡ The month on top no longer holds the list back: started here, awaited just before the page is drawn.
  const monthPartRead = startAhead(customersMonth({
    supabase,
    vendorProfileId,
    todayIso,
    month,
    openFold: search.open === 'availability' ? 'capacity' : (search.open ?? null),
    pools,
    poolsUnread,
    bookedRead,
    blocksRead,
    refusedCards,
    threads,
    services: servicesRead ?? [],
    teamRows: teamRead ?? [],
    reads: monthReads,
    wholeMonth: search.cal === CLIENTS_WHOLE_MONTH_VALUE,
  }));
  if (meetingsRead.error) logQueryError('VendorCustomersPage.meetings', meetingsRead.error, { vendorProfileId }, 'graceful_degrade');
  const meetings: ClientMeeting[] = ((meetingsRead.data ?? []) as {
    appointment_id: string;
    event_id: string;
    type: string;
    custom_label: string | null;
    scheduled_at: string | null;
    status: 'proposed' | 'confirmed';
  }[]).map((a) => ({
    appointmentId: a.appointment_id,
    eventId: a.event_id,
    label: resolveAppointmentLabel(a, {}),
    scheduledAt: a.scheduled_at,
    status: a.status,
  }));
  const meetingsFailed = Boolean(meetingsRead.error);

  // ⚠ MONEY. A payday read that did not reach the server's count is NOT added
  // up: the status line says some payments couldn't load and every booked
  // row's money line says "couldn't load" — never "No plan yet", which would be
  // a claim about a plan nobody read.
  const paydayIncomplete = !paydayRes.complete;
  if (paydayIncomplete) {
    logQueryError(
      'VendorCustomersPage.paydayInstallments',
      {
        message:
          paydayRes.error ??
          `read ${paydayRes.rows.length} rows without reaching the server count`,
      },
      { vendorProfileId },
      'graceful_degrade',
    );
  }
  const paydayRows = paydayIncomplete ? [] : paydayRes.rows;

  // ── The customers roster ─────────────────────────────────────────────────
  //
  // 🔑 THE LANES ARE DERIVED IN ONE PURE MODULE, not here. This block's job is
  // to gather the three inputs — the shop's bookings, its threads, and the
  // facts a row needs — and hand them over.
  const moneyByEvent = computeEventMoneyPositions(paydayRows);
  const handshakeEnabled = isLockHandshakeEnabled();
  // ONE "now" for the whole derivation and the render, so a customer cannot sit
  // one side of the quiet boundary in the lane count and the other on the row.
  const rosterNowMs = Date.now();

  /*
    THE SHOP'S OWN `event_vendors` ROWS — read with the ADMIN CLIENT, SCOPED BY
    THE CALLER'S OWN PROFILE ID.

    🔴 NOT AN OPTIMISATION. `event_vendors` carries four policies — couple read,
    couple write, moderator read, moderator write — and NOT ONE admits a vendor
    (measured against production 2026-08-28). A vendor SELECT policy is
    deliberately not opened: it would hand suppliers the couple's whole booking
    row, budget figures included. The id it filters on came from this caller's
    own session above.

    ⚠ AN UNREADABLE BOOKING SET IS NOT AN EMPTY ONE — the error is logged and
    said under the list, never swallowed by `?? []`.

    🏁 `completion_status` + `customer_confirmed_received_at` ride along (S-PR2):
    the retired Clients page asked "is it finished?" with the shared
    `rowReadsCompleted`; the roster now asks it too, through the derivation.
  */
  // `rosterAdmin` is made above, where the roster's first read starts (speed pass 2026-11-18).
  /*
    ⚠ PAGED TO THE SERVER'S EXACT COUNT. One un-ranged SELECT here was capped by
    PostgREST (Supabase default 1000 rows) with `error: null`, so past a
    thousand bookings the rest silently left the roster.
  */
  // Started beside the page's first reads (`rosterBookingsRead`, above) — the same paged read, awaited here.
  const evRead = await rosterBookingsRead;
  const evRows = evRead.rows;
  if (evRead.error || !evRead.complete) {
    logQueryError(
      'VendorCustomersPage.rosterBookings',
      { message: evRead.error ?? `read ${evRead.rows.length} rows without reaching the server count` },
      { vendor_profile_id: vendorProfileId },
      'graceful_degrade',
    );
  }
  const bookingRows = (evRows ?? []) as {
    vendor_id: string;
    event_id: string;
    status: string | null;
    lock_request_state: string | null;
    lock_requested_at: string | null;
    lock_agreed_at: string | null;
    lock_request_expires_at: string | null;
    completion_status: string | null;
    customer_confirmed_received_at: string | null;
    service_id: string | null;
  }[];
  const bookingByEvent = new Map(bookingRows.map((r) => [r.event_id, r]));

  // One thread per event — the newest, since `fetchVendorThreads` already
  // returns them newest-first. A second thread on the same event is one
  // customer, not two rows.
  const threadByEvent = new Map<string, (typeof threads)[number]>();
  for (const t of threads) if (!threadByEvent.has(t.event_id)) threadByEvent.set(t.event_id, t);

  // Live pool reservations grouped by event — the floor (`poolBooked`).
  const bookedByEvent = new Map<string, { eventName: string }>();
  for (const b of bookings) {
    if (!bookedByEvent.has(b.eventId)) bookedByEvent.set(b.eventId, { eventName: b.eventName });
  }

  // Enrich with date + venue + type via the admin client — the vendor is party
  // to the booking but holds no `events` RLS. Request-local maps (never module
  // state) so concurrent requests never bleed venues into each other.
  const venueByEvent = new Map<string, string | null>();
  const eventTypeByEvent = new Map<string, string | null>();
  const eventNameByEvent = new Map<string, string | null>();
  const eventDateByEvent = new Map<string, string | null>();
  // 📅 No day set yet → the couple's candidate date(s) / window, as the chat title says them (walk 13 Nov 2026).
  const dateOptionsByEvent = new Map<string, string | null>();
  // 📅 F-W1-47: no day fixed but exactly one candidate → the day the list files the client under.
  const onlyCandidateByEvent = new Map<string, string | null>();
  const rosterEventIds = [
    ...new Set([...bookedByEvent.keys(), ...bookingByEvent.keys(), ...threadByEvent.keys()]),
  ];
  // 📅 Booked, with a month and no day yet: said under that month.
  let bookedRowsWithDates: Parameters<typeof bookedDayNotSet>[0] = [];
  let eventRowsErrorSeen = false;
  if (rosterEventIds.length > 0) {
    // Chunked: one `in.()` over every customer is a URL, and past ~600 UUIDs
    // the gateway refuses it 400 — every name and date on the roster at once.
    const { rows: eventRows, error: eventRowsError } = await readInChunks(
      rosterEventIds,
      (part) =>
        rosterAdmin
          .from('events')
          .select('event_id, display_name, event_date, event_date_precision, venue_name, event_type, date_candidates, date_window_start, date_window_end, date_mode, date_months')
          .in('event_id', part),
    );
    // ⚠ THE EVENT DATE, VENUE AND TYPE for every customer. Refused, all three
    // ⚠ go null and the list SORTS DIFFERENTLY — rows without a date fall to
    // ⚠ the bottom. An absence that quietly re-orders is worse than one that
    // ⚠ empties, so it is said under the list (`rosterIncomplete`).
    if (eventRowsError) {
      eventRowsErrorSeen = true;
      logQueryError('VendorCustomersPage.eventRows', eventRowsError, {}, 'graceful_degrade');
    }
    const eventById = new Map(((eventRows ?? []) as { event_id: string; display_name: string | null; event_date: string | null; event_date_precision?: string | null }[]).map((e) => [e.event_id, e]));
    bookedRowsWithDates = bookingRows.flatMap((b) => (eventById.has(b.event_id) ? [{ ...eventById.get(b.event_id)!, status: b.status }] : []));
    for (const e of (eventRows ?? []) as {
      event_id: string;
      display_name: string | null;
      event_date: string | null;
      event_date_precision?: string | null;
      venue_name: string | null;
      event_type: string | null;
      date_candidates?: unknown;
      date_window_start?: string | null;
      date_window_end?: string | null;
      date_mode?: string | null;
      date_months?: string[] | null;
    }[]) {
      venueByEvent.set(e.event_id, e.venue_name);
      eventTypeByEvent.set(e.event_id, e.event_type);
      eventNameByEvent.set(e.event_id, e.display_name);
      eventDateByEvent.set(e.event_id, knownEventDate(e.event_date, e.event_date_precision));
      if (!e.event_date) {
        onlyCandidateByEvent.set(e.event_id, onlyCandidateDay(e.date_candidates));
        dateOptionsByEvent.set(
          e.event_id,
          eventDateOptionWords({
            eventDate: null,
            precision: null,
            candidates: e.date_candidates,
            windowStart: e.date_window_start ?? null,
            windowEnd: e.date_window_end ?? null,
            months: e.date_mode === 'months' ? e.date_months : null, // 🗓 "Some months"
          }),
        );
      }
    }
  }

  /*
    NO MASK (owner ruling 2026-09-08 — "we do not need to hide anything, since
    no more tokens"). The roster always held the couple's real display name;
    the derivation names every row that has one.
  */
  // 📍 The places as each client's page says them, behind the same gate (`readListedPlaces`).
  const placesByEvent = await readListedPlaces(
    vendorProfileId,
    rosterEventIds.map((eventId) => ({
      eventId,
      booked: bookedByEvent.has(eventId) || isBookedStatus(bookingByEvent.get(eventId)?.status),
      typed: venueByEvent.get(eventId),
    })),
  );
  const derived: PipelineCustomer[] = [];
  for (const eventId of rosterEventIds) {
    const t = threadByEvent.get(eventId);
    const b = bookingByEvent.get(eventId);
    const row = customerLaneOf(
      {
        eventId,
        thread: t
          ? {
              threadId: t.thread_id,
              inquiryStatus: t.inquiry_status ?? null,
              createdAt: t.created_at ?? null,
              // The LAST thing that happened, from either side — what separates
              // a live conversation from something the shop is holding.
              lastActivityAt: t.updated_at ?? null,
            }
          : null,
        booking: b
          ? {
              eventVendorId: b.vendor_id,
              status: b.status,
              lock_request_state: b.lock_request_state,
              requestedAt: b.lock_requested_at,
              lock_agreed_at: b.lock_agreed_at,
              expiresAt: b.lock_request_expires_at,
              // The couple confirmed it was received (or it auto-confirmed) —
              // the shared "is it finished?", never a local copy of it.
              completed: rowReadsCompleted(b),
            }
          : null,
        // The name is supplied for every event and used on every lane.
        eventName:
          eventNameByEvent.get(eventId) ?? bookedByEvent.get(eventId)?.eventName ?? null,
        // FALLBACK ONLY — reached solely when the event genuinely has no
        // `display_name`, never to hide one.
        descriptor: 'Customer',
        eventDate: eventDateByEvent.get(eventId) ?? null,
        onlyCandidateDate: onlyCandidateByEvent.get(eventId) ?? null,
        place: shopPlaceNames(placesByEvent.get(eventId) ?? []),
        // A live hold in this shop's own pool. Carrying it forward is what stops
        // a customer whose `event_vendors` row is archived, or was never stamped
        // with a marketplace id, from silently leaving the roster.
        poolBooked: bookedByEvent.has(eventId),
      },
      handshakeEnabled,
      rosterNowMs,
    );
    if (row) derived.push(row);
  }

  /*
    📦 ARCHIVED CHATS LEAVE THE LIST — the retired Messages fold's split, kept (owner 2026-10-28: the event list IS
    the messages). A conversation the shop archived (or the couple withdrew) steps out of Talking / Holding into
    "Archived and closed chats" at the foot of the page. ⛔ NEVER a row that waits on the shop (Asking — the same
    question Today counts) and never a booking (Booked / Done — a customer is a fact, not a chat state).
  */
  const archivedOff = new Set<string>();
  for (const r of derived) {
    if (r.lane !== 'talking' && r.lane !== 'holding') continue;
    const t = threadByEvent.get(r.eventId);
    if (t && (t.archived || t.archived_at != null)) archivedOff.add(r.eventId);
  }
  const shopListed = derived.filter((r) => !archivedOff.has(r.eventId));
  const meRow = teamRead?.find((m) => m.user_id === user.id) ?? null;
  const viewerRole = meRow?.role ?? (await standingRead)?.role ?? null;
  const viewerIsAgent = viewerRole === 'agent';
  const givenToMe = viewerIsAgent ? await givenToMeRead : 'before';
  // A role that wasn't read is not "the whole shop's clients".
  if (viewerRole === null || givenToMe === null) return <ReadFailedBody mark="clients">We couldn&rsquo;t load your clients right now.</ReadFailedBody>;
  // 🔑 Somebody who works their own clients is given no other name, anywhere on this page (the filter's list included).
  const listed = givenToMe === 'before' ? shopListed : shopListed.filter((r) => givenToMe.has(r.eventId));
  /* 👥 RW-08: this shop's claimed per-guest bookings — the figure and count the couple reads ("₱4,000 · 4 guests").
     A refused read leaves the rows as shipped ("no quote yet"), never a guessed figure. */
  const perGuest = !money ? null : await readShopPerGuest(rosterAdmin, vendorProfileId, listed.map((r) => r.eventId));

  /*
    ⇅ SHOW & SORT (v113; spec §9 #7) — Service · Status · Client · Handled by narrow EVERY event before the lists are
    counted and paged; Group by and Sort order each list (`clients-show-sort.ts`). The plain address is the shipped list.
  */
  const choice = clientsChoiceOf(search as Record<string, string | undefined>);
  // ➕ A booking from outside is saved for the shop's owner alone (`import_external_client`).
  const mayAddOutside = profile.user_id === user.id;
  // A booking of somebody else's client keeps its place in the month without its name.
  const dayNotSet = bookedDayNotSet(bookedRowsWithDates, givenToMe === 'before' ? undefined : givenToMe);
  const handledBy = await handledByRead;
  const seatsByService = new Map<string, string[]>();
  for (const [memberId, serviceIds] of Object.entries(assignmentsRead ?? {})) {
    for (const sid of serviceIds) seatsByService.set(sid, [...(seatsByService.get(sid) ?? []), memberId]);
  }
  const teamKnown = teamRead !== null && assignmentsRead !== null;
  const seatNames = teamKnown && teamRead.length > 0 ? await enrichTeamWithUsers(rosterAdmin, teamRead).catch(() => null) : [];
  const seatName = (id: string) => {
    const m = seatNames?.find((t) => t.vendor_team_member_id === id);
    return id === meRow?.vendor_team_member_id ? 'You' : m?.display_name?.trim() || m?.team_label?.trim() || 'Team member';
  };
  const clientsCtx: ClientsContext = {
    serviceOf: (eventId) => bookingByEvent.get(eventId)?.service_id ?? null,
    // One client, one Account Manager (d–h (f)): the person handling the client, when known; else the card's people.
    seatsOf: (eventId) => {
      const handler = currentHandlerOf(handledBy?.get(eventId));
      if (handler) return [handler];
      const sid = bookingByEvent.get(eventId)?.service_id;
      return sid ? (seatsByService.get(sid) ?? []) : [];
    },
    meSeat: meRow?.vendor_team_member_id ?? null,
    // An agent is held to their own seat only when the team was read — never narrowed by a refused read.
    agent: teamKnown && viewerIsAgent,
    given: givenToMe === 'before' ? undefined : givenToMe,
    lastActivity: (eventId) => threadByEvent.get(eventId)?.updated_at ?? null,
    today: todayIso,
  };
  const narrowed = teamKnown || !choice.who || clientsCtx.given ? narrowClients(listed, choice, clientsCtx) : narrowClients(listed, { ...choice, who: null }, clientsCtx);
  // 👤 d–h (f): a Handled by heading is the role in the shop's own words, the person and their branch —
  // "Lead Stylist · Bea Santos · Makati"; Branch and Card group by where the client's card is filed.
  const [branchesRes, roleNames] = await rolesWhereRead;
  const branchLabel = new Map(((branchesRes.data ?? []) as { branch_id: string; branch_label: string | null }[]).map((b) => [b.branch_id, b.branch_label?.trim() || 'Branch']));
  // 🧾 A6-35: a refused branches read is logged and said on the row ("a branch, its name couldn't load"), never every
  // client quietly grouped under "Main".
  const branchesUnread = Boolean(branchesRes.error);
  if (branchesRes.error) logQueryError('customers.branches', branchesRes.error, { vendorProfileId }, 'graceful_degrade');
  const hasBranches = branchLabel.size > 0 || branchesUnread;
  const whereOf = (branchId: string | null) =>
    branchId ? (branchLabel.get(branchId) ?? (branchesUnread ? 'A branch (its name couldn’t load)' : 'Branch')) : 'Main';
  const cardById = new Map((servicesRead ?? []).map((sv) => [sv.vendor_service_id, sv]));
  const seatHeading = (id: string) => {
    const m = teamRead?.find((t) => t.vendor_team_member_id === id);
    if (!m) return seatName(id);
    return [roleNameOf(roleNames, m.duty), seatName(id), hasBranches && dutyWorksAtABranch(m.duty) ? whereOf(m.branch_id) : null].filter(Boolean).join(' · ');
  };
  const cardOfEvent = (eventId: string) => {
    const sid = bookingByEvent.get(eventId)?.service_id;
    return sid ? (cardById.get(sid) ?? null) : null;
  };
  const groupKey = groupKeyOf(choice.group, clientsCtx, seatHeading, {
    branchOf: (eventId) => {
      const c = cardOfEvent(eventId);
      return c ? whereOf((c as { branch_id?: string | null }).branch_id ?? null) : null;
    },
    cardOf: (eventId) => cardOfEvent(eventId)?.title?.trim() || null,
  });
  const lanes = groupByLane(narrowed);
  /*
    👤 ONE CLIENT, ONE ACCOUNT MANAGER (d–h (f)) — each client's Hand over mark and "Handled by ▾". The caller is checked
    again on the server; here it only decides which doors draw. Move-to lists the ACTIVE people of the card's branch.
  */
  const viewer: HandoverCaller | null = meRow ? { memberId: meRow.vendor_team_member_id, duty: meRow.duty, branchId: meRow.branch_id } : null;
  const firstOf = (id: string) => seatName(id).split(/\s+/)[0] ?? seatName(id);
  const handlingViews: Record<string, ClientHandlingView> = {};
  for (const r of listed) {
    if (!r.threadId || !handledBy || !teamRead) continue;
    const h = handledBy.get(r.eventId);
    const current = currentHandlerOf(h);
    const card = cardOfEvent(r.eventId) as { branch_id?: string | null } | null;
    const cardBranch = card?.branch_id ?? null;
    const mayMove = viewer ? mayMoveClient(viewer, cardBranch) : false;
    // 👤 L6 · A4: a client nobody handles draws no "Handled by" row (it named nobody, twice) — only a Hand over asks.
    if (!current && !h?.handOver) continue;
    const movable = teamRead.filter(
      (m) =>
        !m.deactivated_at &&
        (m.duty === 'shop_manager' || ((m.duty === 'account_manager' || m.duty === 'branch_manager') && (m.branch_id ?? null) === cardBranch)),
    );
    handlingViews[r.eventId] = {
      threadId: r.threadId,
      handledByName: current ? seatHeading(current) : null,
      handOver: h?.handOver && h.handledBy ? { keepFirst: firstOf(h.handledBy), giveFirst: firstOf(h.handOver) } : null,
      mayAnswer: viewer ? mayAnswerHandOver(viewer, h?.handledBy ?? null, cardBranch) : false,
      moveTo: mayMove ? { currentId: current, options: movable.map((m) => ({ key: m.vendor_team_member_id, label: seatHeading(m.vendor_team_member_id) })) } : null,
    };
  }
  const handlingSlots: Record<string, ReactNode> = {};
  for (const [eventId, view] of Object.entries(handlingViews)) {
    handlingSlots[eventId] = <ClientHandling view={view} action={setVendorRoleNames} returnTo="/vendor-dashboard/customers" />;
  }
  const handling = { views: handlingViews, slots: handlingSlots };
  /*
    Computed over EVERY listed customer, never over the door on screen —
    filtering to a door must not make a date clash disappear. That is the
    difference between a warning and a decoration.
  */
  const holdingPerDate = holdingByDate(shopListed);

  /*
    OUTSIDE CLIENTS — the shop's `external_client` blocks: dates sold outside
    Setnayan, held on one of its schedules. Searched by name with the roster's
    own word, paged on their own (`copage`). They are BOOKED customers, so they
    sit under the Booked door, after the Setnayan rows.
  */
  const poolLabel = new Map(pools.map((p) => [p.poolId, p.label]));
  const outsideAll: OutsideClient[] = blocksRead.blocks
    .filter((b) => b.source === 'external_client')
    .map((b) => ({
      blockId: b.blockId,
      name: b.clientName?.trim() || b.label || 'Outside client',
      startDate: b.startDate,
      endDate: b.endDate,
      schedule: b.poolId ? (poolLabel.get(b.poolId) ?? 'Schedule') : 'Schedule',
      contact: b.clientContact ?? null,
      note: b.clientNote ?? null,
    }));
  const outsideMatched = filterBySearch(outsideAll, parseSearchParam(search.q), (c) => c.name);
  const outsidePage = paginate(outsideMatched, search.copage);

  /*
    🎟 THEIR ONE-TIME CODE, for the outside rows ON THIS PAGE only (owner 2026-10-28: "a booked-outside customer's
    row holds THEIR one-time code — Linked / Code sent / Not linked"). The code is the shipped Locked QR; its
    `block_id` names the outside booking it was made for. ONE read for the page's rows.
    ⚠ A REFUSED READ IS NOT "NOT LINKED": every row then says it could not check, and offers nothing.
  */
  const codeByBlock = new Map<string, OutsideCode>();
  let codesMeasured = true;
  const pageBlockIds = outsidePage.items.map((c) => c.blockId);
  if (pageBlockIds.length > 0) {
    const { data: codeRows, error: codeError } = await supabase
      .from('vendor_locked_qr_tokens')
      .select('block_id, token, status, created_at, claimed_at')
      .eq('vendor_profile_id', vendorProfileId)
      .in('block_id', pageBlockIds)
      .order('created_at', { ascending: false });
    if (codeError) {
      codesMeasured = false;
      logQueryError('VendorCustomersPage.outsideCodes', codeError, { vendorProfileId }, 'graceful_degrade');
    }
    for (const c of (codeRows ?? []) as { block_id: string; token: string; status: string; created_at: string; claimed_at: string | null }[]) {
      const had = codeByBlock.get(c.block_id);
      // Used beats waiting; the newest waiting code is the one to send again; a voided one is no code.
      if (c.status === 'claimed') codeByBlock.set(c.block_id, { state: 'linked', usedAt: c.claimed_at });
      else if (c.status === 'pending' && (!had || had.state === 'none')) codeByBlock.set(c.block_id, { state: 'sent', token: c.token, madeAt: c.created_at });
    }
  }
  const outsidePaged = {
    ...outsidePage,
    items: outsidePage.items.map((c) => ({
      ...c,
      code: codesMeasured ? (codeByBlock.get(c.blockId) ?? ({ state: 'none' } as const)) : ({ state: 'unread' } as const),
    })),
  };

  /*
    📌 EVERY EVENT, THEN THREE COUNTS (approved v13 + DECISION_LOG 2026-10-29 "Customers › Events → Asking · Booked ·
    Done"; controller call 2026-10-30 — they were four, Talking a door of its own). The list OPENS WITH EVERY EVENT; each
    count is a filter drawn IN PLACE (`CustomersPin`) — the server draws all four lists and the row shows one. A list is
    the roster's lanes, read by the ONE derivation, never re-decided here (`CUSTOMERS_LIST_LANES`):
      All     = every lane, waiting first + the outside bookings
      Asking  = waiting + holding + talking (not booked yet — the row's badge says which)
      Booked  = booked + the outside bookings
      Done    = finished
  */
  const DOOR_LANES = CUSTOMERS_LIST_LANES;
  const laneCounts = Object.fromEntries(CUSTOMER_LANES.map((l) => [l, lanes[l].length])) as Record<CustomerLane, number>;
  const monthRead = bookedThisMonthRead ? await bookedThisMonthRead : null;
  const monthIds = monthRead ? bookedEventIdsInMonth(monthRead.events, todayIso.slice(0, 7)) : null;
  // Today's number, from Today's function — null when the read fell short (the tile then says couldn't load).
  const monthCount = monthRead ? bookedThisMonthCount(monthRead, todayIso.slice(0, 7)) : null;
  const doorCount = (k: CustomersDoorKey) =>
    DOOR_LANES[k].reduce((n, l) => n + laneCounts[l], 0) + (k === 'booked' ? outsideAll.length : 0);

  // A read that could not prove it reached every row — said on screen, never shown as a shorter list.
  const rosterIncomplete =
    !threadsRead.complete || !evRead.complete || Boolean(evRead.error) || eventRowsErrorSeen;
  const outsideIncomplete = !blocksRead.complete;

  // The count the address names (`?door=` — the old `talking` is Asking now —, an older `?lane=`, a new outside
  // booking's `?block=`), else none: every event.
  const urlDoor = customersDoorOf(search);

  const sp = search as Record<string, string | undefined>;
  /*
    🏷 THE STATUS WORD'S MONEY (five tabs, 1 Dec): Money's own picture and its own badges (`moneyBadge`) — Overdue, and
    Due today / Due soon = To collect — never a second money rule here. A payday read that fell short says so over the
    list, and no row claims a money state it did not read.
  */
  const picture = moneyPicture(paydayIncomplete ? null : paydayRows, 'all', todayIso);
  const NO_OWE = { overdue: false, collect: false };
  const owesNow = new Map<string, { overdue: boolean; collect: boolean }>();
  for (const row of picture.rows) {
    const w = row.badge?.word;
    const was = owesNow.get(row.eventId) ?? NO_OWE;
    owesNow.set(row.eventId, { overdue: was.overdue || w === 'Overdue', collect: was.collect || w === 'Due today' || w === 'Due soon' });
  }
  /*
    💬 UNREAD FIRST (owner 1 Dec 2026): ONE row per unread chat, newest message first, on top of the plain list; while a
    client sits there it is not repeated under its date. A search or a Show and sort choice draws the plain matches
    instead (the group is the inbox, not a filter result). A refused read draws no group and says so.
  */
  const clientsUnread = await clientsUnreadRead;
  const threadById = new Map(threads.map((t) => [t.thread_id, t]));
  const unreadEventIds = new Set([...clientsUnread.threads.keys()].map((id) => threadById.get(id)?.event_id).filter(Boolean) as string[]);
  const unreadOnTop = !search.q && clientsChoiceApplied(choice, clientsCtx.agent) === 0;
  const derivedByEvent = new Map(derived.map((r) => [r.eventId, r]));
  const unreadClientRows: UnreadClientRow[] = [...clientsUnread.threads.entries()]
    .sort((a, b) => b[1].at.localeCompare(a[1].at))
    .map(([threadId, u]) => {
      const eventId = threadById.get(threadId)?.event_id ?? null;
      const r = eventId ? derivedByEvent.get(eventId) : undefined;
      const type = eventId ? eventTypeByEvent.get(eventId) : null;
      const kind = type && type !== 'unspecified' ? eventTypeLabel(type) : null;
      const service = eventId ? cardOfEvent(eventId)?.title?.trim() || null : null;
      return {
        threadId,
        // Every way into a conversation lands on the picked client's Chat — the one door (`supplierChatHref`).
        href: routes.vendorDashboard.messages.detail(threadId, eventId),
        name: (r?.identityRevealed ? r.title : null) ?? (eventId ? eventNameByEvent.get(eventId) : null) ?? 'A client',
        date: r ? (r.eventDate ?? r.onlyCandidateDate ?? null) : eventId ? (eventDateByEvent.get(eventId) ?? null) : null,
        line: [kind, service].filter(Boolean).join(' · '),
        status: r ? clientStatusOf(r.lane, owesNow.get(r.eventId) ?? NO_OWE, r.askEnded?.state === 'ended') : null,
        // The unread line may be a quote's or a payment's, so it is not repeated here.
        preview: money ? u.preview : null,
      };
    });
  const decorate = (r: PipelineCustomer): RosterRow => {
    const t = threadByEvent.get(r.eventId);
    const type = eventTypeByEvent.get(r.eventId);
    return {
      ...r,
      status: clientStatusOf(r.lane, owesNow.get(r.eventId) ?? NO_OWE, r.askEnded?.state === 'ended'),
      service: cardOfEvent(r.eventId)?.title?.trim() || null,
      note: !money ? null : moneyNote(r, moneyByEvent.get(r.eventId) ?? null, paydayIncomplete),
      kind: type && type !== 'unspecified' ? eventTypeLabel(type) : null,
      quoted: false,
      perGuestNote: (() => {
        const p = perGuest?.get(r.eventId);
        return p ? shopPerGuestNote(p) : null;
      })(),
      returning: Boolean(t?.is_returning),
      dateOptions: dateOptionsByEvent.get(r.eventId) ?? null,
    };
  };
  const noLanes = Object.fromEntries(CUSTOMER_LANES.map((l) => [l, [] as PipelineCustomer[]])) as Record<CustomerLane, PipelineCustomer[]>;
  /*
    COUNT, NARROW, SEARCH, PAGE — per list, in that order, in the one pure step (`./roster-view.ts`). Only the list the
    address names (`?door=`, none = every event) takes `?page=`; the others draw their first page. Each pager keeps its
    list.
  */
  const views = Object.fromEntries(
    CUSTOMERS_LISTS.map((k) => {
      const subset = { ...noLanes };
      // This month: the month's booked events, whatever lane each sits in now (a day earlier this month may be Done).
      if (k === 'booked' && monthIds) for (const l of CUSTOMER_LANES) subset[l] = lanes[l].filter((r) => monthIds.has(r.eventId));
      // The plain list leaves out the clients the Unread group already draws on top (they come back once read).
      else for (const l of DOOR_LANES[k]) subset[l] = k === 'all' && unreadOnTop ? lanes[l].filter((r) => !unreadEventIds.has(r.eventId)) : lanes[l];
      return [
        k,
        rosterView(subset, {
          lane: undefined,
          q: search.q,
          page: (urlDoor ?? 'all') === k ? search.page : undefined,
          decorate,
          order: (rows) => orderClients(rows, choice, clientsCtx, groupKey),
        }),
      ];
    }),
  ) as Record<CustomersListKey, ReturnType<typeof rosterView<RosterRow>>>;

  /*
    QUOTED — which of the TALKING rows on screen already have a quote out with the couple (sent / viewed, not a
    draft). ONE batched read, never one per row. Refused, the rows' quote word is withheld ("couldn't load").
  */
  // The talking rows on screen — under Asking and on the every-event list (each list decorates its own copy of a row).
  const talkingRows = [...views.asking.paged.items, ...views.all.paged.items].filter((r) => r.lane === 'talking');
  const talkingIds = [...new Set(talkingRows.map((r) => r.eventId))];
  let quotedRead: 'ok' | 'failed' = 'ok';
  if (talkingIds.length > 0) {
    const { data: quoted, error: quotedError } = await supabase
      .from('vendor_proposals')
      .select('event_id')
      .eq('vendor_profile_id', vendorProfileId)
      .in('event_id', talkingIds)
      .in('status', ['sent', 'viewed']);
    if (quotedError) {
      quotedRead = 'failed';
      logQueryError('VendorCustomersPage.quoted', quotedError, { vendorProfileId }, 'graceful_degrade');
    }
    const quotedIds = new Set(((quoted ?? []) as { event_id: string }[]).map((q) => q.event_id));
    for (const r of talkingRows) {
      if (quotedIds.has(r.eventId)) r.quoted = true;
      else if (quotedRead === 'failed') r.note = { text: 'couldn’t load', tone: 'quiet' };
    }
  }

  /*
    📋 EVERY ROW OPENS TO ITS EVENT (supplier dashboard v13, APPROVED 2026-10-29: "One row per event; opened = the fixed
    lines + For your service"). The lines of every row ON SCREEN — each door's one page, never the whole roster — in ONE
    batched read (`readSupplierEventLines`: one parallel round + the names). Opening a row reads nothing. Refused → each
    row says its details couldn't load, and its chat still opens.
  */
  const onScreen = CUSTOMERS_LISTS.flatMap((k) => views[k].paged.items);
  const linesRead = await readSupplierEventLines(rosterAdmin, {
    vendorProfileId,
    shopServices: (profile.services ?? null) as string[] | null,
    events: onScreen.map((r) => ({ eventId: r.eventId, stage: stageOfLane(r.lane) })),
    vouched: new Set(bookedByEvent.keys()),
    // 🏪 The shop's people from the reads this page already holds (its profile, `teamRead`) — no second request.
    // A refused team read hands nothing, and the lines read it themselves.
    shopPeople: teamRead ? { ownerUserId: profile.user_id, team: teamRead } : undefined,
  }).catch(() => null);
  const lines = linesRead ? Object.fromEntries(linesRead) : {};

  /*
    🗂 THE LIST A VISIT OPENS ON: the count the address names (a pager link, an old `?lane=` filter, a new outside
    booking's `?block=`), else NONE — every event, waiting first (approved v13; controller call 2026-10-30: opening on
    Asking alone made a supplier's booked events look gone). A search narrows every list; the every-event one shows all
    its matches.
  */
  const initialDoor: CustomersDoorKey | null = urlDoor;
  const allTotal = CUSTOMERS_DOORS.reduce((n, k) => n + doorCount(k), 0);

  const DOOR_EMPTY: Record<CustomersListKey, string> = {
    all: viewerIsAgent ? 'No client is with you yet. The shop’s owner or a Shop Manager gives you clients.' : 'No clients yet. New inquiries and bookings show here, by date.',
    asking: 'Nobody is asking right now. When somebody asks about a date, their event shows up here first.',
    booked: 'No bookings yet. A booking from outside Setnayan goes here too — add it with Add.',
    done: 'No finished events yet.',
  };
  const pagerKeep = (k: CustomersListKey) =>
    [keepParamsFrom(sp, ['page', 'notice', 'add', 'door', 'lane', 'block', 'gear']), k === 'all' ? '' : `door=${k}`]
      .filter(Boolean)
      .join('&');
  // Booked this month: the month's number, never the all-months lanes (the every-event total is left all-months).
  const doorTotal = (k: CustomersListKey) =>
    k === 'all' ? allTotal : k === 'booked' && monthIds ? (monthCount ?? 0) : doorCount(k);

  const rosterPanels = Object.fromEntries(
    CUSTOMERS_LISTS.map((k) => {
      const v = views[k];
      // The outside bookings are booked events: under Booked, and on the every-event list after the Setnayan rows.
      // Booked THIS MONTH is Today's number, which counts Setnayan bookings only — the outside ones are under All months.
      const monthScoped = k === 'booked' && monthIds !== null;
      const isBooked = (k === 'booked' && !monthScoped) || k === 'all';
      const counts = monthScoped
        ? (Object.fromEntries(CUSTOMER_LANES.map((l) => [l, lanes[l].filter((r) => monthIds!.has(r.eventId)).length])) as Record<CustomerLane, number>)
        : ({ ...Object.fromEntries(CUSTOMER_LANES.map((l) => [l, 0])), ...Object.fromEntries(DOOR_LANES[k].map((l) => [l, laneCounts[l]])) } as Record<CustomerLane, number>);
      return [
        k,
        <>
          {k === 'booked' ? <BookedMonthScope thisMonth={monthScoped} /> : null}
          {k === 'all' && unreadOnTop ? <ClientsUnreadRows rows={unreadClientRows} /> : null}
          {k === 'all' && !clientsUnread.measured ? (
            <p role="status" className="pt-3 text-sn-md text-warn" data-clients-unread-unread="">
              Couldn&rsquo;t read which chats are unread. Reload the page to try again.
            </p>
          ) : null}
          <CustomersRoster
            rows={v.paged.items}
            paged={v.paged}
            query={search.q ?? ''}
            incomplete={rosterIncomplete}
            pagerKeepParams={pagerKeep(k)}
            counts={counts}
            nowMs={rosterNowMs}
            holdingPerDate={holdingPerDate}
            otherMatches={isBooked ? outsideMatched.length : 0}
            otherTotal={isBooked ? outsideAll.length : 0}
            anchor={null}
            // 🧾 A6-35 (final check 25 Nov): the month's read fell short (the tile says couldn't load) → the list says so too,
            // never "No events booked this month." under a tile that could not count them.
            framed={choice.group === 'month'}
            // Every client is in the Unread group above: nothing more to list (no "no clients" under a full group).
            hidden={k === 'all' && unreadOnTop && v.paged.total === 0 && unreadClientRows.length > 0}
            emptyLine={
              doorTotal(k) === 0
                ? monthScoped
                  ? monthCount === null
                    ? 'We couldn’t load this month’s bookings right now.'
                    : 'No events booked this month.'
                  : DOOR_EMPTY[k]
                : undefined
            }
            lines={lines}
            list={k === 'all' ? null : k}
            groupOf={groupKey}
            handling={handling}
          />
          {isBooked ? (
            <OutsideClientRows
              paged={outsidePaged}
              incomplete={outsideIncomplete}
              keepParams={[keepParamsFrom(sp, ['copage', 'notice', 'add', 'door', 'lane', 'gear']), k === 'all' ? '' : 'door=booked'].filter(Boolean).join('&')}
              removeBlock={removeBlock}
              headed={v.paged.items.length > 0}
              nowMs={rosterNowMs}
              // A just-added booking opens under Booked (where `?block=` lands); the every-event list keeps it shut and
              // leaves the page's one `#outside` to Booked.
              openBlock={k === 'booked' ? (search.block ?? null) : null}
              anchor={k === 'booked' ? 'outside' : null}
            />
          ) : null}
        </>,
      ];
    }),
  ) as Record<CustomersListKey, ReactNode>;

  /*
    ARCHIVED AND CLOSED CHATS — every chat that is not a row above, so retiring the Messages fold leaves no chat
    unreachable: the ones the shop archived, and the closed ones (turned down, booked someone else, withdrawn, an older
    chat on the same event). Newest first (the threads read is), paged on `opage`.
  */
  const listedThreads = new Set(listed.map((r) => r.threadId).filter(Boolean) as string[]);
  const others: OtherChat[] = threads
    .filter((t) => !listedThreads.has(t.thread_id))
    .map((t) => {
      const type = eventTypeByEvent.get(t.event_id);
      return {
        threadId: t.thread_id,
        title: eventChatTitle({
          name: eventNameByEvent.get(t.event_id) ?? null,
          kind: type && type !== 'unspecified' ? eventTypeLabel(type) : null,
          date: eventDateByEvent.get(t.event_id) ?? null,
          nowMs: rosterNowMs,
          options: dateOptionsByEvent.get(t.event_id) ?? null,
        }),
        why: t.archived
          ? 'Archived'
          : t.archived_at != null
            ? 'They withdrew'
            : t.inquiry_status === 'displaced'
              ? 'They booked someone else'
              : t.inquiry_status === 'declined'
                ? 'You turned it down'
                : threadByEvent.get(t.event_id)?.thread_id !== t.thread_id
                  ? 'An older chat on this event'
                  : 'Closed',
        archived: Boolean(t.archived),
      };
    });
  const othersPage = paginate(others, search.opage);
  // Won & Lost Reasons roll-up — the shop's own logged outcomes. Ownership-gated RPC; null until any is logged.
  const outcomeRollup = await outcomeRollupRead;

  /*
    KEPT NOTES — the supplier's own CRM notes whose event was deleted.

    Owner 2026-08-24: "the supplier keeps the note, but it stops being filed
    under that person's name. They keep their working history."

    ⚠ WITHOUT THIS READ THE KEEPING IS A FICTION. The only other reader is
    `/vendor-dashboard/clients/[eventId]`, which filters `.eq('event_id', …)` —
    so a severed note would be preserved and permanently invisible.

    🔑 A FAILED READ IS NOT AN EMPTY ONE. The error is checked and the fold is
    HIDDEN on failure rather than saying "nothing kept".
  */
  const { data: keptNoteRows, error: keptNotesError } = await keptNotesRead;
  if (keptNotesError) {
    logQueryError('VendorCustomersPage.keptNotes', keptNotesError, { vendorProfileId }, 'graceful_degrade');
  }
  const keptNotesMeasured = !keptNotesError;
  const keptNotes = (keptNoteRows ?? []) as Array<{ note_id: string; body: string; created_at: string }>;

  // One screen, one toast: an outside client's Add / Remove, or any of the month's tools (Build 2 #43a).
  const notice = search.notice ? (EVENTS_NOTICES[search.notice] ?? DATES_NOTICES[search.notice]) : undefined;
  const nameOfEvent = (eventId: string) =>
    listed.find((r) => r.eventId === eventId)?.title ?? eventNameByEvent.get(eventId) ?? 'A client';
  const coordinating = await coordinatingRead;
  /*
    ⇅ SHOW AND SORT › SHOW (five tabs, owner 1 Dec 2026 — the tiles, Overdue/Unread pills and the two folds LEFT the face):
    every other list the face used to carry is one Show pick away, drawn here and shown in place (`CustomersPin`).
      · To collect / Overdue — Money's own payment rows (`PaymentsList`), unchanged.
      · Unread — the same rows as the Unread group on top.
      · Archived — the "Archived and closed chats" fold, with the won / lost roll-up (was `OtherChatsFold` at the foot).
      · Notes kept — the kept notes (was `KeptNotesFold` at the foot).
      · Coordinating — this person's coordinator seats (was Today's "Events you run").
      · Schedules — the meetings still to come.
  */
  const showPanels: Record<string, ReactNode> = {
    schedules: <MeetingsList meetings={meetings} nameOf={nameOfEvent} failed={meetingsFailed} />,
    collect: (
      <PaymentsList
        rows={picture.rows}
        failed={picture.totals === null}
        data="collect"
        empty="Nothing to collect — every payment is in."
      />
    ),
    overdue: (
      <PaymentsList
        rows={picture.rows.filter((r) => r.badge?.word === 'Overdue')}
        failed={picture.totals === null}
        data="overdue"
        empty="Nothing overdue."
      />
    ),
    unread: !clientsUnread.measured ? (
      <p role="status" className="py-4 text-sn-md text-warn" data-clients-unread-unread="">
        Couldn&rsquo;t read which chats are unread. Reload the page to try again.
      </p>
    ) : unreadClientRows.length > 0 ? (
      <ClientsUnreadRows rows={unreadClientRows} />
    ) : (
      <p className="py-4 text-sn-base text-[color:var(--m-slate-2)]" data-clients-unread-none="">
        Every chat is read.
      </p>
    ),
    // Drawn only from a threads read that happened — after a refusal "no archived chats" would be a false "none".
    archived:
      threadsRead.complete || others.length > 0 ? (
        <OtherChatsFold
          paged={othersPage}
          keepParams={keepParamsFrom(sp, ['opage', 'notice', 'add', 'gear'])}
          returnTo={routes.vendorDashboard.customers({ door: 'asking' })}
          rollup={<InquiryOutcomesRollup rollup={outcomeRollup} />}
          incomplete={!threadsRead.complete}
        />
      ) : (
        <p role="status" className="py-4 text-sn-md text-warn">
          Couldn&rsquo;t read your archived chats. Reload the page to try again.
        </p>
      ),
    // A refused read says so; a read that found none says that, never an empty fold.
    notes: !keptNotesMeasured ? (
      <p role="status" className="py-4 text-sn-md text-warn">
        Couldn&rsquo;t read your kept notes. Reload the page to try again.
      </p>
    ) : keptNotes.length > 0 ? (
      <KeptNotesFold notes={keptNotes.map((n) => ({ noteId: n.note_id, body: n.body, createdAt: n.created_at }))} />
    ) : (
      <p className="py-4 text-sn-base text-[color:var(--m-slate-2)]" data-clients-notes-none="">
        No notes kept. A note stays here when its event is deleted.
      </p>
    ),
    coordinating: !coordinating.measured ? (
      <p role="status" className="py-4 text-sn-md text-warn">
        Couldn&rsquo;t read the events you run. Reload the page to try again.
      </p>
    ) : coordinating.events.length > 0 ? (
      <div className="pt-2" data-clients-coordinating="">
        <EventsYouRunRows events={coordinating.events} where="events" />
      </div>
    ) : (
      <p className="py-4 text-sn-base text-[color:var(--m-slate-2)]" data-clients-coordinating-none="">
        No events you run. When a client makes you their coordinator, the event shows here.
      </p>
    ),
  };
  const panels: Record<string, ReactNode> = { ...rosterPanels, ...showPanels };

  const monthPart = await monthPartRead;
  // 📅 Who sets the days: the owner and a Shop Manager (`requireShopManager`). A standing not read keeps the controls; the save answers.
  const daysStanding = profile.user_id === user.id ? null : await standingRead;
  const setsDays = daysStanding === null || canManageVendor(daysStanding.role);
  const workCredits = await workCreditsRead;
  return (
    <>
      {notice ? <SupplierToast text={notice.text} tone={notice.tone} retry={notice.retry} retryHref="/vendor-dashboard/customers" /> : null}

      {/* 🗂 FIVE TABS (owner 1 Dec 2026, drawing `supplier_five_tabs_2026-12-01` clients): the face is ONE list — the
          Unread group, then This week · <Month> · … · Earlier. The month, the week strip, the segment picker and the
          tiles left it: the month is the thumb row's calendar button, every filter is Show and sort. From 701 the
          opened client still sits in the right column (`SupplierOpenScope`). */}
      {/* `#customers` is where the search and every old roster link land; the chats this list opens come back here. */}
      <div id="customers" className="min-w-0 scroll-mt-24" data-customers-events="">
        <ChatOriginMark />
        {monthPart.head}
        <CustomersPin
          seg="events"
          hrefs={CUSTOMER_SEGMENT_HREFS}
          title={{}}
          panels={panels}
          initial={initialDoor}
          gear={
            <CustomersSettings
              body={search.gear === '1' ? <CustomersSettingsBody seg="events" search={search} daysTools={monthPart.folds} /> : null}
            />
          }
          columns={{ rest: 'Pick a client from the list to see them here.' }}
          between={
            <>
            {/* 🤝 Hosts who said this shop worked their event: answer, then add photos. Not a client and not a booking. */}
            <WorkCreditRows rows={workCredits} />
            {paydayIncomplete ? (
              <p role="status" className="mb-2 text-sn-md text-[color:var(--m-slate-2)]">
                Some payments couldn&rsquo;t load, so a client may show Booked while a payment is due.
                {'notForThisLogin' in paydayRes ? null : ' Reload the page to try again.'}
              </p>
            ) : null}
            </>
          }
        />
      </div>

      {/* 📱 THE THUMB ROW (drawing clients): search · the month · Show and sort, each its own glass. */}
      <SupplierThumbRow
        name="events"
        label="Customer tools"
        row={
          <>
          {/* ➕ SEARCH OR ADD (owner 18–19 Nov 2026): no ＋ Add beside the search — the search is the add
              (`clients-search.tsx`); the sheet it opens is mounted here, without a button of its own. */}
          {mayAddOutside ? <ClientsEmptyAdd /> : null}
          <ThumbRow
            name="customers"
            field={{
              node: (
                <ClientsSearch
                  defaultValue={search.q ?? ''}
                  keep={keepParamsFrom(sp, ['q', 'page', 'copage', 'notice', 'add', 'door', 'lane', 'block', 'gear'])}
                  matches={narrowed.length > 0}
                  mayAdd={mayAddOutside}
                />
              ),
            }}
            right={[
              {
                node: (
                  <ClientsMonthSheet
                    month={{ ...monthPart.month, dayNotSet, dayActions: setsDays ? monthPart.month.dayActions : null }}
                    keep={keepParamsFrom(sp, ['from', 'page', 'notice', 'add', 'gear', 'seg', 'cal', 'm'])}
                    startOpen={monthOnArrival(sp)}
                  />
                ),
              },
              {
                node: (
                  <ClientsShowSort
                    choice={choice}
                    initialShow={initialDoor}
                    services={(servicesRead ?? []).filter((s) => s.is_active).map((s) => ({ key: s.vendor_service_id, label: s.title?.trim() || 'A service' }))}
                    clients={listed.map((r) => ({ key: r.eventId, label: r.title }))}
                    seats={teamKnown && seatNames ? teamRead.filter((m) => m.vendor_team_member_id !== meRow?.vendor_team_member_id).map((m) => ({ key: m.vendor_team_member_id, label: seatName(m.vendor_team_member_id) })) : null}
                    agent={clientsCtx.agent}
                    hasBranches={hasBranches}
                    shown={narrowed.length}
                    keep={keepParamsFrom(sp, ['svc', 'st', 'client', 'who', 'group', 'sort', 'from', 'page', 'notice', 'add', 'gear'])}
                    schedules={scheduleScopeOptions(monthPart.month)}
                    today={todayIso}
                  />
                ),
              },
            ]}
          />
          {mayAddOutside ? <OutsideClientAdd
            trigger={false}
            pools={pools.map((p) => ({ poolId: p.poolId, label: p.label }))}
            action={importExternalClient}
            startOpen={search.add === 'outside'}
            today={todayIso}
            setupHref={routes.vendorDashboard.customers({ gear: '1' })}
            halls={pools.length > 0 && pools.every((p) => p.isHall)}
            seats={bookedRead.complete && blocksRead.complete && refusedCards ? seatsByPool(pools, [...bookings, ...bookedRead.others, ...fullDaysAsSeats(fullDays, pools)], blocksRead.blocks, todayIso) : {}}
          /> : null}
          </>
        }
      />
    </>
  );
}

/**
 * The money line on a booked or finished row.
 *
 * ⚠ IT SAYS NOTHING ON A WAITING ROW, and that is not tidiness: a balance is a
 * fact about a specific couple's booking, and a waiting row's line is the
 * question it owes.
 *
 * ⚠ "Downpayment in" IS NOT SAID WHEN NOTHING IS KNOWN. A booking with no plan
 * says "No plan yet" — and only when the payday read happened: an unread
 * payday says "couldn't load", never a plan it did not read.
 */
function moneyNote(
  r: PipelineCustomer,
  m: EventMoneyPosition | null,
  unread: boolean,
): RosterRow['note'] {
  if (r.lane === 'waiting') return null;
  if (r.lane === 'talking' || r.lane === 'holding') return null;
  if (unread) return { text: 'couldn’t load', tone: 'quiet' };
  if (!m || m.allUnresolved || m.installmentCount === 0) {
    return { text: 'No plan yet', tone: 'quiet' };
  }
  /*
    💰 PRICE · PAID · NEXT (owner 2026-10-29, DECISION_LOG "SUPPLIER › CUSTOMERS › EVENTS — THE OPENED EVENT ROW SHOWS A
    FIXED SET OF LINES": "the supplier's own money stays in the row's top line (price · paid · next due)"; v13 draws
    "₱65,000 · ₱25,000 paid · next ₱20,000 Nov 18"). Every figure is the frozen plan's — the same one Money adds up.
  */
  if (m.fullyPaid) return { text: `${formatPhp(m.expectedPhp)} · paid in full`, tone: 'ok' };
  if (m.balancePhp > 0) {
    const next = m.nextDue
      ? `next ${m.nextDue.estimated && !m.nextDue.toAgree ? 'estimated ' : ''}${formatPhp(m.nextDue.amountPhp)}${m.nextDue.dueDate && !m.nextDue.estimated ? ` ${shortDay(m.nextDue.dueDate)}` : m.nextDue.toAgree ? ' to agree' : ''}`
      : null;
    return {
      text: [formatPhp(m.expectedPhp), `${formatPhp(m.collectedPhp)} paid`, next].filter(Boolean).join(' · '),
      tone: 'quiet',
    };
  }
  return { text: 'Settled', tone: 'ok' };
}

/** "Nov 18" — a due day in the row's own short words (the year is the plan's, and the row already names the event's). */
function shortDay(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/* ═══ DATES (S-PR3) ═══════════════════════════════════════════════════════ */

/* Every calendar action's outcome (`DATES_NOTICES`) lives beside the actions now — `calendar/dates-notices.ts`, shared
   with the stay door that says a refusal on the row it was pressed on. */

/** The calendar actions every Dates view hands to its rows (this page names them once). */
const DATES_ACTIONS = {
  removeBlock,
  updateWaitlistSettings,
  pickWaitlistCouple,
  notifyWaitlistSlot,
};

/** The month's own reads — they depend only on the shop and the month, so they start with the list's reads, not after. */
function startMonthReads(
  supabase: Awaited<ReturnType<typeof createClient>>,
  vendorProfileId: string,
  month: string,
  todayIso: string,
) {
  return Promise.all([
    // The month's REAL last day (G7) — never `${month}-31`, which Postgres refuses for every 30-day month and February.
    fetchVendorMonthDayStates(supabase, vendorProfileId, month),
    // The month's waiting list (its marks) and every date ahead (the Waiting list fold).
    fetchVendorWaitlist(supabase, vendorProfileId, `${month}-01`),
    // D-4: the fold's list keeps its outcome — a refused read is not "Nobody waiting."
    fetchVendorWaitlistRead(supabase, vendorProfileId, todayIso),
    // ONE read for the plan and the waitlist settings (tier_state is excluded from the profile select).
    supabase
      .from('vendor_profiles')
      .select('waitlist_enabled, max_waitlist_acceptances, tier_state')
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle(),
    // The couples this shop already picked off a waiting list, per date ahead.
    supabase
      .from('vendor_date_waitlist')
      .select('requested_date')
      .eq('vendor_profile_id', vendorProfileId)
      .gte('requested_date', todayIso)
      .not('accepted_at', 'is', null),
  ]);
}

/**
 * 📅 THE MONTH ON THE ONE CLIENTS SCREEN (Build 2 row #43a, v113 — was the separate Clients › Dates view, S-PR3).
 *
 * The month is no view of its own any more: it heads Clients, over the tiles and the day-headed list. What Dates read
 * that the list ALREADY reads (pools · bookings · blocks · threads · services · team) is handed in, never read twice; only
 * the month's own five reads (`startMonthReads`) and the asks' event dates are added. Its tools — Not available ·
 * Waiting list · QR codes (`DatesFolds`) — sit at the foot of the screen, unchanged.
 */
async function customersMonth({
  supabase,
  vendorProfileId,
  todayIso,
  month,
  openFold,
  pools,
  poolsUnread = false,
  bookedRead,
  blocksRead,
  refusedCards,
  threads,
  services,
  teamRows,
  reads,
  wholeMonth = false,
}: {
  /** Today's "All dates" (`?cal=month`, S7): the month opens whole; otherwise it rests on the week strip. */
  wholeMonth?: boolean;
  supabase: Awaited<ReturnType<typeof createClient>>;
  vendorProfileId: string;
  todayIso: string;
  month: string;
  openFold: string | null;
  pools: Awaited<ReturnType<typeof fetchVendorPools>>;
  /** D-5: the pools read was refused — say so, never "Set how many events you take a day". */
  poolsUnread?: boolean;
  bookedRead: Awaited<ReturnType<typeof fetchVendorPoolBookingsDetailed>>;
  blocksRead: Awaited<ReturnType<typeof fetchVendorBlocksDetailed>>;
  /** 🔢 The services the yes refuses on the days it was given; null = that read was refused, and the month says so. */
  refusedCards: RefusedCards | null;
  threads: Awaited<ReturnType<typeof fetchVendorThreadsDetailed>>['threads'];
  services: Awaited<ReturnType<typeof fetchVendorServices>>;
  teamRows: Awaited<ReturnType<typeof fetchVendorTeam>>;
  reads: ReturnType<typeof startMonthReads>;
}) {
  const { bookings, others } = bookedRead;
  const [[monthDayStates, monthWaitlist, upcomingWaitlistRead, settingsRead, pickedRead], bookedHours] = await Promise.all([
    reads,
    // 🗓 A booked day's hours and the shop's own times (part (b)) — a hall reads only its own chapter.
    readBookedDayHours(bookings, new Set(pools.filter((p) => p.isHall).map((p) => p.poolId)), todayIso),
  ]);
  // 🔴 G7: refused (null) is not "nothing held" — the month says so over itself (`initialDayStatesRead`).
  const dayStates = monthDayStates ?? [];
  const blocks = blocksRead.blocks;
  const blocksIncomplete = !blocksRead.complete;

  // ⚠ THIS ROW CARRIES THEIR PLAN. Refused, nothing below may claim what the plan holds (the Waitlist fold says so).
  if (settingsRead.error) logQueryError('VendorCustomersPage.waitlistSettings', settingsRead.error, { vendorProfileId }, 'graceful_degrade');
  if (pickedRead.error) logQueryError('VendorCustomersPage.waitlistPicked', pickedRead.error, { vendorProfileId }, 'graceful_degrade');
  const settings = (settingsRead.data ?? null) as { waitlist_enabled?: boolean; max_waitlist_acceptances?: number; tier_state?: string | null } | null;
  const tier = settings?.tier_state ?? null;
  // 💳 THE SWITCH. A 0 here is the paywall, asked through the same flag-aware allowance updateWaitlistSettings
  // enforces — off, the entry plan's places. The plan's cap, plus any "+1 wait list" an Ultra shop bought.
  const waitlistTierCap = vendorAllowance(
    (await fetchCapsWithAddOns(supabase, vendorProfileId, tier)).waitlistAcceptances,
    entryTierAllowance('waitlistAcceptances'),
  );
  const unlimited = !Number.isFinite(waitlistTierCap);
  const storedCap = Number(settings?.max_waitlist_acceptances) || 1;
  const pickedByDate = new Map<string, number>();
  for (const r of (pickedRead.data ?? []) as { requested_date: string }[]) {
    pickedByDate.set(r.requested_date, (pickedByDate.get(r.requested_date) ?? 0) + 1);
  }

  // Team (Pro+): one person's calendars in the month's dropdown — the services they are assigned narrow the pools.
  const agentsEnabled = tierCaps(tier).agentAccounts > 0;
  const agentCategories: Record<string, string[]> = {};
  let agents: { value: string; label: string }[] = [];
  if (agentsEnabled && teamRows.length > 0) {
    try {
      const assignments = await fetchAgentServiceAssignments(supabase, vendorProfileId);
      const categoryByServiceId = new Map(services.map((s) => [s.vendor_service_id, s.category]));
      for (const [memberId, serviceIds] of Object.entries(assignments)) {
        agentCategories[memberId] = [...new Set(serviceIds.map((sid) => categoryByServiceId.get(sid)).filter(Boolean) as string[])];
      }
      const withUser = await enrichTeamWithUsers(createAdminClient(), teamRows);
      agents = withUser.map((m) => ({ value: m.vendor_team_member_id, label: m.display_name?.trim() || m.team_label?.trim() || 'Team member' }));
    } catch {
      // Fail-soft: the dropdown keeps the calendars; a person's work is simply not offered.
      agents = [];
    }
  }

  // Holding (amber): open conversations about unbooked, dated events — a COUNT per date crosses to the browser.
  const bookedEventIds = new Set(bookings.map((b) => b.eventId));
  const { asks } = await readOpenAsks(threads, bookedEventIds, vendorProfileId);

  const poolLabelOf = new Map(pools.map((p) => [p.poolId, p.label]));
  // Every closure still ahead: a one-off not yet over, or a REPEAT with no end or an end still ahead. Repeats first —
  // "Every Sunday morning" is the line a parish reads before any one-off date.
  const closures = blocks
    .filter(
      (b) =>
        (b.source === 'manual' || b.source === 'synced_calendar') &&
        (b.repeat === 'once' ? b.endDate >= todayIso : !b.repeatUntil || b.repeatUntil >= todayIso),
    )
    .sort((a, b) => Number(a.repeat === 'once') - Number(b.repeat === 'once') || a.startDate.localeCompare(b.startDate))
    .map((b) => ({
      blockId: b.blockId,
      label: b.label?.trim() && b.label.trim() !== 'Unavailable' ? b.label.trim() : 'Not available',
      startDate: b.startDate,
      endDate: b.endDate,
      repeat: b.repeat,
      repeatUntil: b.repeatUntil,
      dayPart: b.dayPart,
      scope: b.poolId === null ? 'every schedule' : (poolLabelOf.get(b.poolId) ?? 'one schedule'),
    }));

  return {
    /** The month's props — `CustomersPin` mounts the shipped `CustomersCalendar` with them, on top of the screen. */
    month: {
      initialDayStates: dayStates,
      initialDayStatesRead: monthDayStates !== null,
      initialWaitlist: monthWaitlist,
      inquiries: asksByDate(asks),
      initialMonth: month,
      // v113: the one screen opens on its whole list — no day picked until the supplier taps one.
      initialDay: null,
      initialWholeMonth: wholeMonth,
      todayIso,
      pools,
      // Only what the month and the day's rows read — a block's contact and note never cross the wire.
      bookings: datesBookingsForWire([...bookings, ...others], bookedHours),
      // 🔢 A day full from the yes on is drawn full, as a paid one is (`setnayan_booking`, no name).
      blocks: [...datesBlocksForWire(blocks), ...(refusedCards ? fullDaysAsBlocks(fullPoolDays(refusedCards, pools)) : [])],
      agents,
      agentCategories,
      halls: pools.every((p) => p.isHall) && pools.length > 0,
      dayActions: { addManualBlock, removeBlock },
      closuresComplete: !blocksIncomplete,
    },
    /** A status line over the month — a short closures read, or no schedule yet. */
    head: (
      <>
        {!bookedRead.complete || refusedCards === null ? (
          <p role="status" className="mb-3 text-sn-md text-warn" data-dates-booked-unread="">
            Some of your booked days couldn&rsquo;t load, so a booked day may show as open here. Reload the page to try again.
          </p>
        ) : null}
        {blocksIncomplete ? (
          <p role="status" className="mb-3 text-[13px] text-warn">
            Some of your blocked dates couldn&rsquo;t load, so a date you closed may show as open
            here. Reload the page to try again.
          </p>
        ) : null}
        {poolsUnread ? (
          <p className="mb-2 text-[13.5px] text-ink/70" data-dates-pools-unread="">
            Couldn&rsquo;t load your schedules. Refresh in a moment to try again.
          </p>
        ) : pools.length === 0 ? (
          <p className="mb-2 text-[13.5px] text-ink/70" data-dates-no-calendar="">
            Set how many events you take a day so clients see if your date is open.{' '}
            <Link href={SET_HOW_MANY_A_DAY_HREF} className="font-semibold text-ink underline underline-offset-2" data-dates-set-it="">
              Set it
            </Link>
          </p>
        ) : null}
      </>
    ),
    /** The month's tools, at the foot of the screen — the same folds Dates drew under its month. */
    folds: (
      // The month's own anchor (`#calendar`) sits on the month itself, in `CustomersPin`.
      <div className="mt-2" data-customers-month-tools="">
        <DatesFolds
          today={todayIso}
          month={month}
          open={openFold}
          closures={closures}
          closuresIncomplete={blocksIncomplete}
          waitlist={{
            tierCap: waitlistTierCap,
            unlimited,
            on: Boolean(settings?.waitlist_enabled) && waitlistTierCap > 0,
            cap: unlimited ? storedCap : Math.min(storedCap, Math.max(waitlistTierCap, storedCap)),
            grandfathered: !unlimited && storedCap > waitlistTierCap ? storedCap : 0,
            settingsMeasured: !settingsRead.error,
            pickedMeasured: !pickedRead.error,
            datesMeasured: upcomingWaitlistRead.ok,
            dates: upcomingWaitlistRead.groups.map((w) => ({ ...w, picked: pickedByDate.get(w.requestedDate) ?? 0 })),
          }}
          // 🗂 Five tabs (1 Dec): every QR's one home is Shop › Promote › My QRs — no QR door in Clients ⚙.
          qrHref={null}
          blockAdd={<BlockDateAdd pools={pools.map((p) => ({ poolId: p.poolId, label: p.label }))} action={addManualBlock} today={todayIso} month={month} />}
          actions={DATES_ACTIONS}
        />
      </div>
    ),
  };
}

/** "Wedding" · "Tagaytay" — an event's words for a booked row. */
function eventWords(e: { event_type: string | null } | undefined, place: string | null): string[] {
  if (!e) return [];
  return [place, e.event_type ? eventTypeLabel(e.event_type) : null].filter(Boolean) as string[];
}

/** One day (frame 35) — `?seg=dates&day=YYYY-MM-DD`; the old `/calendar/[date]` route forwards here. */
async function CustomersDay({ day, search }: { day: string; search: Awaited<Props['searchParams']> }) {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  const vendorProfileId = profile.vendor_profile_id;
  const todayIso = manilaTodayIso();
  const notice = search.notice ? DATES_NOTICES[search.notice] : undefined;

  const [refusedCards, poolsRead, bookingsRead, blocksRead, dayStates, waitlistRead, threadsRead, tierProbe, cardStyles, poolTaken] = await Promise.all([
    // 🔢 Full from the yes on, before a first payment (`lib/agreed-full-days.ts`), by the count the yes refuses by.
    readRefusedCards(createAdminClient(), { vendorProfileId, from: day, to: day }),
    // 🧾 A6-36 (final check 25 Nov): the honest twins of the pools, bookings and waiting-list reads — a refused or short
    // read makes the day "Couldn't read" (`DAY_UNREAD_ANSWER`) and says the waiting list did not load, never an open day
    // with 0 waiting (at an expo, this is the answer a supplier gives a couple).
    fetchVendorPoolsOrNull(supabase, vendorProfileId),
    // CAPACITY, not the room: the day's seats are counted per pool (pool-grain, as `acquire_schedule_pools` enforces),
    // and an event with a seat is booked — the holders are the open conversations without one.
    fetchVendorPoolBookingsDetailed(supabase, vendorProfileId),
    fetchVendorBlocksDetailed(supabase, vendorProfileId),
    fetchVendorDayStates(supabase, vendorProfileId, day, day),
    fetchVendorWaitlistRead(supabase, vendorProfileId, day),
    fetchVendorThreadsDetailed(supabase, vendorProfileId),
    supabase.from('vendor_profiles').select('tier_state').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
    // 🗓 Step 4: how each card books (its AV label on the group, its Day bar) — one read, the shop's own cards.
    supabase.from('vendor_services').select('vendor_service_id, title, availability_style').eq('vendor_profile_id', vendorProfileId),
    // 🔒 Step 4: the day's counts per schedule FROM THE GUARDS' own functions — one call: seats (`schedule_pool_taken_on`,
    // what acquire refuses by) and, for by-the-piece cards, pieces out of the card's own number, each stock once
    // (`service_card_bookings_on` · `service_card_daily_limit`, what the yes refuses by).
    supabase.rpc('vendor_day_pool_taken', { p_day: day }),
  ]);
  const pools = poolsRead ?? [];
  const fullDays = refusedCards ? fullPoolDays(refusedCards, pools) : [];
  const bookings = bookingsRead.bookings;
  const waitlist = waitlistRead.groups;
  // A day nobody could read in full is never answered "Free": its seats, its closures and its hold.
  const daySeatsUnread = poolsRead === null || !bookingsRead.complete || !blocksRead.complete || dayStates === null || refusedCards === null;
  if (cardStyles.error) logQueryError('VendorCustomersPage.cardStyles', cardStyles.error, {}, 'graceful_degrade');
  if (poolTaken.error) logQueryError('VendorCustomersPage.poolTaken', poolTaken.error, {}, 'graceful_degrade');
  const takenRows = (poolTaken.data ?? []) as { pool_id: string; taken: number; in_progress: number; pieces_out: number | null; pieces_have: number | null }[];
  const takenByPool = new Map(takenRows.map((r) => [r.pool_id, r.taken]));
  // 🛠 Made to order is counted IN PROGRESS across each order's preparation window (owner 19 Nov, AVAILABILITY FINALIZED).
  const inProgressByPool = new Map(takenRows.map((r) => [r.pool_id, r.in_progress]));
  const piecesByPool = new Map(takenRows.map((r) => [r.pool_id, { out: r.pieces_out, have: r.pieces_have }]));
  /** The database's count for a schedule with a bar; a refused read is `null` (never "0 out"). */
  const dbTakenOf = (poolId: string, style: string | null | undefined): number | null =>
    poolTaken.error
      ? null
      : style === 'piece'
        ? (piecesByPool.get(poolId)?.out ?? 0)
        : ((style === 'order' ? inProgressByPool : takenByPool).get(poolId) ?? 0);
  const cardById = new Map(
    ((cardStyles.data ?? []) as { vendor_service_id: string; title: string | null; availability_style: string | null }[]).map((c) => [
      c.vendor_service_id,
      { title: c.title, style: isAvailabilityStyle(c.availability_style) ? c.availability_style : null },
    ]),
  );
  const poolLabel = new Map(pools.map((p) => [p.poolId, p.label]));
  const namePools = pools.length > 1;
  const bookedToday = bookings.filter((b) => b.bookedDate === day);
  // Somebody else's clients: the day is taken, and no name or page is given.
  const othersToday = bookingsRead.others.filter((b) => b.bookedDate === day);

  // The booked events' place and kind (admin: the supplier holds no `events` RLS) — and the holders' names and dates.
  const bookedEventIds = new Set(bookings.map((b) => b.eventId));
  const [placesToday, { asks, measured: asksMeasured }, eventsRead, caps, piecesRead] = await Promise.all([
    readListedPlaces(vendorProfileId, bookedToday.map((b) => ({ eventId: b.eventId, booked: true }))),
    readOpenAsks(threadsRead.threads, bookedEventIds, vendorProfileId),
    bookedToday.length > 0
      ? readInChunks([...new Set(bookedToday.map((b) => b.eventId))], (part) =>
          createAdminClient().from('events').select('event_id, event_type').in('event_id', part),
        )
      : Promise.resolve({ rows: [], error: null }),
    // "Holding this date · N of M" — the plan's ceiling.
    tierCaps((tierProbe.data as { tier_state?: string } | null)?.tier_state ?? null),
    // 📊 Step 4: the pieces each booking on the day takes, and its card — the shop's own seats (proven by the pool read).
    bookedToday.some((b) => b.eventVendorId)
      ? readInChunks([...new Set(bookedToday.map((b) => b.eventVendorId).filter((v): v is string => Boolean(v)))], (part) =>
          createAdminClient().from('event_vendors').select('vendor_id, service_id, booked_quantity').in('vendor_id', part),
        )
      : Promise.resolve({ rows: [], error: null }),
  ]);
  if (piecesRead.error) logQueryError('VendorCustomersPage.dayPieces', piecesRead.error, {}, 'graceful_degrade');
  const rowById = new Map(
    ((piecesRead.rows ?? []) as { vendor_id: string; service_id: string | null; booked_quantity: number | null }[]).map((r) => [r.vendor_id, r]),
  );
  const cardOfBooking = (eventVendorId: string | null | undefined) => {
    const sid = eventVendorId ? rowById.get(eventVendorId)?.service_id : null;
    return sid ? cardById.get(sid) ?? null : null;
  };
  // 🗓 A schedule's style: the ONE style every card on it books by (Made to order · by the piece). Mixed, Not set or
  // unread → null, and the group keeps today's look. An Always available card is never on the calendar (ruling 4).
  const poolStyle = (p: (typeof pools)[number]): { style: AvailabilityStyle | null; barName?: string } => {
    if (cardStyles.error) return { style: null };
    const cards = [...new Set([...p.serviceIds, ...bookedToday.filter((b) => b.poolId === p.poolId).map((b) => rowById.get(b.eventVendorId ?? '')?.service_id ?? '')])]
      .filter(Boolean)
      .map((sid) => cardById.get(sid))
      .filter((c): c is { title: string | null; style: AvailabilityStyle | null } => Boolean(c) && c!.style !== 'none');
    const styles = new Set(cards.map((c) => c.style));
    if (cards.length === 0 || styles.size !== 1) return { style: null };
    const style = [...styles][0] ?? null;
    if (style !== 'order' && style !== 'piece') return { style };
    return { style, barName: style === 'piece' && cards.length === 1 ? (cards[0]!.title?.trim() || undefined) : undefined };
  };
  if (eventsRead.error) logQueryError('VendorCustomersPage.dayEvents', eventsRead.error, {}, 'graceful_degrade');
  const eventById = new Map(
    ((eventsRead.rows ?? []) as { event_id: string; event_type: string | null }[]).map((e) => [e.event_id, e]),
  );

  // Who works it — READ from the team's service assignments (no per-day roster exists to pick from).
  let whoWorks: string | null = null;
  const tier = (tierProbe.data as { tier_state?: string } | null)?.tier_state ?? null;
  if (bookedToday.length > 0) {
    whoWorks = 'You';
    if (tierCaps(tier).agentAccounts > 0) {
      try {
        const [team, assignments, services] = await Promise.all([
          fetchVendorTeam(supabase, vendorProfileId),
          fetchAgentServiceAssignments(supabase, vendorProfileId),
          fetchVendorServices(supabase, vendorProfileId),
        ]);
        const catById = new Map(services.map((s) => [s.vendor_service_id, s.category]));
        const todayCats = new Set(bookedToday.flatMap((b) => pools.find((p) => p.poolId === b.poolId)?.categories ?? []));
        const names = (await enrichTeamWithUsers(createAdminClient(), team))
          .filter((m) => (assignments[m.vendor_team_member_id] ?? []).some((sid) => todayCats.has(catById.get(sid) ?? '')))
          .map((m) => m.display_name?.trim() || m.team_label?.trim() || 'Team member');
        if (names.length > 0) whoWorks = names.join(', ');
      } catch {
        // Fail-soft: "You" stays — the owner works every day the team is not named for.
      }
    }
  }

  const askedOn = (iso: string) => {
    const d = iso.slice(0, 10);
    return `asked ${rangeWords(d, d, todayIso)}`;
  };
  // Who closes and opens a day: the owner and a manager. A standing that could not be read keeps the controls.
  const standing = await resolveVendorStanding(supabase, user.id).catch(() => null);
  const looksOnly = standing !== null && !canManageVendor(standing.role);
  // 🔴 G7: a refused day-state read is said over the day (below), never read as "no hold on this day".
  const holds = (dayStates ?? []).filter((s) => s.stateDate === day);
  // The day, schedule by schedule — every block through the ONE rule (`lib/not-available.ts`, repeats + hours).
  const groups = dayGroupsOf(day, {
    today: todayIso,
    pools: pools.map((p) => {
      if (daySeatsUnread) return { poolId: p.poolId, label: p.label, capacity: p.capacity, style: null, dbTaken: null };
      const st = poolStyle(p);
      // 🔢 ONE NUMBER FOR PIECES (review 2026-11-19, owner 2a): a by-the-piece group counts against its cards' own
      // "How many do you have", each stock once — the yes's number — never the schedule's "how many a day". A piece
      // card with no number has nothing to count against, so the group keeps the plain look.
      const have = piecesByPool.get(p.poolId)?.have ?? null;
      if (st.style === 'piece' && !poolTaken.error && have === null) return { poolId: p.poolId, label: p.label, capacity: p.capacity, style: null };
      const capacity = st.style === 'piece' && have !== null ? have : p.capacity;
      return { poolId: p.poolId, label: p.label, capacity, ...st, ...(st.style === 'order' || st.style === 'piece' ? { dbTaken: dbTakenOf(p.poolId, st.style) } : {}) };
    }),
    bookings: bookedToday
      // An Always available card is never on the calendar (ruling 4) — an older seat it holds is not drawn either.
      .filter((b) => cardOfBooking(b.eventVendorId)?.style !== 'none')
      .map((b) => {
        const row = b.eventVendorId ? rowById.get(b.eventVendorId) : undefined;
        const piece = cardOfBooking(b.eventVendorId)?.style === 'piece';
        // A refused pieces read is said on the bar, never "0 out" (null); a row the read did not return is 1.
        const quantity = piecesRead.error ? null : (row?.booked_quantity ?? 1);
        return {
          key: b.poolBookingId,
          poolId: b.poolId,
          title: b.eventName,
          line: [piece && quantity !== null ? `${formatCount(quantity)} ${quantity === 1 ? 'piece' : 'pieces'}` : '', ...eventWords(eventById.get(b.eventId), shopPlaceNames(placesToday.get(b.eventId) ?? [])), 'Booked here']
            .filter(Boolean)
            .join(' · '),
          href: `/vendor-dashboard/clients/${b.eventId}` as string | null,
          quantity,
          // 🔢 Pieces never take a seat (owner 2c): a chair booking is LISTED on its schedule's day but never counted
          // against the schedule's seats — the same rule as `schedule_pool_taken_on`.
          seat: !piece,
        };
      })
      .concat(othersToday.map((b) => ({ key: b.poolBookingId, poolId: b.poolId, title: b.eventName, line: 'Booked here', href: null, quantity: null, seat: b.seat !== false }))),
    blocks: blocksRead.blocks,
    holds: holds.map((h) => ({ poolId: h.poolId, stateDate: h.stateDate, dayState: h.dayState })),
    full: new Set(fullDays.map((f) => f.poolId)),
  });
  // 🏛 A VENUE'S DAY, PER HALL (prototype "the day per hall"): each hall booked · outside · not available · free, and
  // under "Joined halls" each card that uses several halls, free or saying which hall is taken.
  let venueDay: DaySheetData['venue'] = null;
  const hallPools = pools.filter((p) => p.isHall);
  if (hallPools.length > 0 && hallPools.length === pools.length && !daySeatsUnread) {
    const hallList = hallPools.map((p) => ({ poolId: p.poolId, name: p.label, capacity: p.capacity, seated: p.seatedCapacity ?? null, standing: p.standingCapacity ?? null }));
    const joinedIds = new Map<string, string[]>();
    for (const p of hallPools) for (const sid of p.hallServiceIds ?? []) joinedIds.set(sid, [...(joinedIds.get(sid) ?? []), p.poolId]);
    const multi = [...joinedIds.entries()].filter(([, ids]) => ids.length > 1);
    const cardNames = multi.length > 0 ? new Map((await fetchVendorServices(supabase, vendorProfileId)).map((s) => [s.vendor_service_id, s.title ?? s.category])) : new Map<string, string>();
    const state = hallsOnDay(
      day,
      hallList,
      withAgreedHalls([...bookedToday, ...othersToday].map((b) => ({ poolId: b.poolId, eventId: b.eventId ?? b.poolBookingId, title: b.eventName })), fullDays),
      [...holdsAsClosures(holds), ...blocksRead.blocks],
    );
    const joinedOf = (eventId: string) => state.filter((x) => x.used.some((u) => u.eventId === eventId)).map((x) => x.hall.name);
    venueDay = {
      answer: hallsAnswer(state),
      halls: state.map((x) => {
        const first = x.used[0];
        const joined = first && !first.outside ? joinedOf(first.eventId) : [];
        return {
          key: x.hall.poolId,
          title: x.hall.name,
          line: first
            ? [first.time ? clockWords(first.time) : '', first.title, joined.length > 1 ? `joined ${joined.join(' + ')}` : ''].filter(Boolean).join(' · ')
            : x.closedBy ?? (hallGuests(x.hall) || 'Free'),
          badge: first ? (first.outside ? { tone: 'quiet' as const, word: 'Outside' } : { tone: 'ok' as const, word: 'Booked' }) : x.closedBy ? { tone: 'quiet' as const, word: x.takenBy === 'held' ? 'Held' : 'Not available' } : { tone: 'ok' as const, word: 'Free' },
          href: first && !first.outside && bookedEventIds.has(first.eventId) ? `/vendor-dashboard/clients/${first.eventId}` : null,
        };
      }),
      joined: multi.map(([sid, ids]) => {
        const j = joinedCardOnDay({ serviceId: sid, name: cardNames.get(sid) ?? 'Joined halls', poolIds: ids }, state, hallList);
        return { key: sid, title: cardNames.get(sid) ?? ids.map((id) => hallList.find((h) => h.poolId === id)?.name).join(' + '), line: j.line, free: j.free };
      }),
    };
  }

  const holders = asks
    .filter((a) => a.date === day)
    .map((a) => ({
      threadId: a.threadId,
      // The holder's event, so its Chat opens the picked client (supplierChatHref), not the full-screen thread.
      eventId: threadsRead.threads.find((t) => t.thread_id === a.threadId)?.event_id ?? null,
      title: a.name ?? 'A client',
      // 📅 F-W1-68: an agreed booking waiting on its first payment is Booked — the date held once that payment is in.
      line: a.agreed ? BOOKED_DATE_HELD_LINE : `${askedOn(a.askedAt)} · not booked`,
      agreed: a.agreed,
    }));
  const near = daysFrom(todayIso, day);
  const ceiling = caps.whitelistPerDate;
  const data: DaySheetData = {
    day,
    today: todayIso,
    sub: [
      nearWord(todayIso, day) || (near !== null && near > 0 ? `in ${near < 14 ? `${near} days` : near < 63 ? `${Math.round(near / 7)} weeks` : `${Math.round(near / 30)} months`}` : ''),
      namePools ? '' : pools[0] ? `${pools[0].label} schedule` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    backHref: routes.vendorDashboard.customers({ seg: 'dates', m: day.slice(0, 7) }),
    answer: daySeatsUnread ? DAY_UNREAD_ANSWER : dayAnswerOfGroups(groups, holders.length),
    groups,
    holders,
    holdersMeasured: asksMeasured && threadsRead.complete,
    holdingCeiling: Number.isFinite(ceiling) ? ceiling : null,
    waiting: waitlist.find((w) => w.requestedDate === day)?.pendingCount ?? 0,
    closures: blocksRead.blocks
      .filter((b) => (b.source === 'manual' || b.source === 'synced_calendar') && blockClosesDay(b, day))
      .map((b) => ({
        blockId: b.blockId,
        label: b.label?.trim() && b.label.trim() !== 'Unavailable' ? b.label.trim() : 'Not available',
        startDate: b.startDate,
        endDate: b.endDate,
        scope: b.poolId === null ? 'every schedule' : (poolLabel.get(b.poolId) ?? 'one schedule'),
        repeatWords: repeatWords(b),
      })),
    holds: holds.map((s) => ({
      key: s.dayStateId,
      scope: s.poolId ?? 'org',
      title: s.dayState === 'locked' ? 'Held by you' : 'You approve each ask',
      line: s.poolId === null ? 'Every schedule' : (poolLabel.get(s.poolId) ?? 'One schedule'),
    })),
    looksOnly,
    whoWorks,
    qrHref: `/vendor-dashboard/invite?mode=locked&date=${day}`,
    // 🖥 Step 4: on a computer the right column lists the tapped group's bookings (`?grp=`); the first group by default.
    pickedGroup: groups.find((g) => g.poolId === search.grp)?.poolId ?? groups[0]?.poolId ?? null,
    groupHrefBase: `/vendor-dashboard/customers?seg=dates&day=${day}&grp=`,
    venue: venueDay,
  };

  return (
    <>
      {notice ? <SupplierToast text={notice.text} tone={notice.tone} retry={notice.retry} retryHref={daySheetHref(day)} /> : null}
      {!blocksRead.complete ? (
        <p role="status" className="mb-3 text-[13px] text-warn">
          Some of your blocked dates couldn&rsquo;t load, so this day may show as open. Reload the page to try again.
        </p>
      ) : null}
      {!waitlistRead.ok ? (
        <p role="status" className="mb-3 text-[13px] text-warn" data-dates-day-waitlist-unread="">
          This day&rsquo;s waiting list couldn&rsquo;t load, so clients waiting for it may not show. Reload the page to try again.
        </p>
      ) : null}
      {dayStates === null ? (
        <p role="status" className="mb-3 text-[13px] text-warn" data-dates-day-unread="">
          This day&rsquo;s hold couldn&rsquo;t load, so a day you held may show as open. Reload the page to try again.
        </p>
      ) : null}
      <DaySheet data={data} actions={{ addManualBlock, removeBlock, setCalendarDayState, notifyWaitlistSlot }} />
      {/* 📱 The day's thumb row (prototype SCREENS.day): "Add a booking" — from outside, this date filled. Only for who may
          save one. */}
      {profile.user_id !== user.id ? null : <SupplierThumbRow
        name="dates"
        label="Date tools"
        row={
          <ThumbRow
            name="day"
            action={{
              node: (
                <OutsideClientAdd
                  pools={pools.map((p) => ({ poolId: p.poolId, label: p.label }))}
                  action={importExternalClient}
                  today={todayIso}
                  setupHref={routes.vendorDashboard.customers({ seg: 'dates', gear: '1' })}
                  returnTo="dates"
                  halls={pools.length > 0 && pools.every((p) => p.isHall)}
                  day={day}
                  seats={daySeatsUnread ? {} : seatsByPool(pools, [...bookings, ...bookingsRead.others, ...fullDaysAsSeats(fullDays, pools)], blocksRead.blocks, todayIso)}
                  label="Add a booking"
                />
              ),
            }}
          />
        }
      />}
    </>
  );
}

/* ═══ THE FOLDS — one accordion, each fold under its own segment ══════════ */

// Quotes and Contracts fold under Money (papers about a deal; S-PR5 moves them onto the customer card).
// 🗑 MESSAGES IS NO LONGER A FOLD (owner 2026-10-28: "the event list IS the messages" — one row per event, each opening
// its chat full screen). What only it held lives on Events now: archived and closed chats + the won/lost roll-up in
// "Archived and closed chats", and Archive itself in each chat's ⋮ menu.
// Dates has no accordion: its tools are its own folds (S-PR3, `dates-folds.tsx`).
const CUSTOMER_SECTIONS: AccordionSection[] = [
  {
    // 📋 THE BOOKINGS QUEUE, FOLDED (S-PR4). Its money moved into Money's rows; the queue stays one tap away because
    // it alone carries "Add to prep schedule" (`VendorPrepForBooking`) — S-PR5 moves that onto the customer card.
    key: 'bookings',
    label: 'Bookings',
    sub: 'Each booking’s status and prep items',
    icon: <ClipboardList className="h-4 w-4" strokeWidth={1.75} />,
  },
  {
    key: 'proposals',
    label: 'Quotes',
    sub: 'Build quotes and reusable quote templates',
    icon: <FileText className="h-4 w-4" strokeWidth={1.75} />,
  },
  {
    key: 'contracts',
    label: 'Contracts',
    sub: 'Send, sign, and track your booking contracts',
    icon: <FileSignature className="h-4 w-4" strokeWidth={1.75} />,
  },
];

async function CustomerSectionBody({ open, sp }: { open: string; sp: SP }) {
  const pass = Promise.resolve(sp);
  switch (open) {
    case 'bookings':
      return <BookingsSurface searchParams={pass as never} />;
    case 'proposals':
      return <ProposalsSurface searchParams={pass as never} />;
    case 'contracts':
      return <ContractsSurface />;
    default:
      return null;
  }
}

export default async function VendorCustomersHub({ searchParams }: Props) {
  const search = await searchParams;
  const sp = search as SP;
  // 🔀 The old `?seg=people` (the first view's address until 2026-10-30) lands on Events — every other param kept.
  const forward = oldPeopleAddressForward(sp);
  if (forward) redirect(forward);
  // 🧹 Not available and Waiting list moved into ⚙ › Teams and days (owner "Yes, all three", 19 Nov, Q2): an old
  // `?open=block|waitlist` address still lands on its fold — now inside the ⚙ sheet, so the sheet opens with it.
  if ((sp.open === 'block' || sp.open === 'waitlist') && sp.gear !== '1') {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === 'string') q.set(k, v);
    q.set('gear', '1');
    redirect(`/vendor-dashboard/customers?${q.toString()}`);
  }
  const seg = customersSegmentOf(sp);
  // 💳 Money, and the bookings, quotes and contracts folded under it, are for a role with `client_money`. Any address of
  // it opens the list of clients for the others.
  if (seg === 'money') {
    const supabase = await createClient();
    const user = await getCurrentUser();
    if (!user) redirect('/login');
    const profile = await fetchOwnVendorProfile(supabase, user.id);
    if (!profile) redirect('/vendor-dashboard');
    const moneyAnswer = await clientMoneyAnswer(supabase, user.id, profile.vendor_profile_id);
    if (moneyAnswer === 'unread') return <RoleNotRead />;
    if (moneyAnswer === 'no') redirect('/vendor-dashboard/customers');
  }
  const openRaw =
    (typeof sp.open === 'string' && sp.open) ||
    // Legacy alias: old /calendar deep-links redirect with ?tab=calendar →
    // land on Availability. Everything else maps 1:1.
    (typeof sp.tab === 'string' && (sp.tab === 'calendar' ? 'availability' : sp.tab)) ||
    null;
  const folds = foldsOf(seg);
  const sections = CUSTOMER_SECTIONS.filter((s) => folds.includes(s.key));
  const open = openRaw && sections.some((s) => s.key === openRaw) ? openRaw : null;

  return (
    <>
      <section className="min-h-full">
        <div
          // Events uses the whole width from a tablet up (owner 2026-10-29, "maximize the screen use"); Money keeps its
          // reading measure, Dates its month's.
          // 🧹 NO EMPTY TOP on the one Clients screen (owner 19 Nov): no top padding on a phone, and no space-y — the sr-only
          // <h1> is a sibling too, so `space-y-4` put 16px of nothing over "Clients". Money and one day keep theirs.
          className={`mx-auto w-full max-w-3xl px-4 pb-6 sm:px-6 lg:px-8 ${
            seg === 'money' || search.day ? 'space-y-4 pt-4' : 'pt-0 tab:pt-3'
          } ${seg === 'money' ? 'tab:max-w-3xl' : search.day ? 'tab:max-w-5xl' : 'tab:max-w-none'}`}
          data-customers-seg-open={seg}
        >
          <h1 className="sr-only">Clients</h1>
          {/* 📌 Each view draws its own pinned row, over what it read: Events with its three counts; Dates with the
              month's figures (`CustomersDates`) and Money with Received · To come in · Overdue (`CustomersMoney`) — v13,
              `customers-figures.tsx`. One day (Dates › a day) has its own back-headed sheet instead. */}
          {/* 📅 ONE CLIENTS SCREEN (Build 2 #43a, v113): Events and Dates are no longer two views — `?seg=dates` and the
              plain address both draw the month → tiles → Overdue/Unread → the day-headed list. Only Dates › one day keeps
              its own back-headed sheet (`?seg=dates&day=`). */}
          {seg === 'dates' && /^\d{4}-\d{2}-\d{2}$/.test(search.day ?? '') ? (
            <div className="pb-24">
              <CustomersDay day={search.day as string} search={search} />
            </div>
          ) : seg !== 'money' ? (
            <div className="pb-24">
              <CustomersPipeline search={search} />
            </div>
          ) : (
            // 💰 Money (S-PR4): payday + earnings + the booking-fee bills, as rows. `#payday` is where every "to come
            // in" door lands (`customers/anchors.ts`).
            <div id="payday" className="scroll-mt-24">
              <CustomersMoney search={sp} />
            </div>
          )}
        </div>
      </section>


      {/* `#customer-tools` is where every fold's door lands (`customers/anchors.ts`); `#bookings` is the old Bookings
          link's landing — the Bookings fold sits in this accordion under Money. */}
      {seg === 'money' ? <span id="bookings" aria-hidden className="block scroll-mt-24" /> : null}
      <div id="customer-tools" className="scroll-mt-24">
        {sections.length > 0 ? (
          <FeatureAccordion sections={sections} openKey={open} measure={seg === 'money' ? 'reading' : 'wide'}>
            {open ? (
              <Suspense fallback={<AccordionSkeleton />}>
                <CustomerSectionBody open={open} sp={sp} />
              </Suspense>
            ) : null}
          </FeatureAccordion>
        ) : null}
      </div>

      {/* First visit only — the shipped MiniTour (every feature gets one). */}
      <MiniTour tourKey="vendor_customers_v1" after="vendor_welcome_v1" />
    </>
  );
}

/**
 * This month ▾ / All months — over Booked (owner 75a46e3c item 9). "This month" is Today's own count; "All months" is
 * every booking, the outside ones included. ONE dropdown (owner 2026-09-28, any set of choices), each option the
 * address its list is drawn from, so the page stays server-rendered.
 */
function BookedMonthScope({ thisMonth }: { thisMonth: boolean }) {
  return (
    <div className="mb-2" data-booked-month-scope={thisMonth ? 'month' : 'all'}>
      <LinkPickMenu
        label="Which months"
        value={thisMonth ? 'month' : 'all'}
        options={[
          { key: 'month', label: 'This month', href: BOOKED_THIS_MONTH_HREF },
          { key: 'all', label: 'All months', href: BOOKED_ALL_MONTHS_HREF },
        ]}
      />
    </div>
  );
}
