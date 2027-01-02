/**
 * lib/event-today-read.server.ts — THE EVENT'S TODAY, READ ONCE, FOR EVERY PAGE THAT SHOWS IT.
 *
 * The event dashboard's Today list (`buildEventToday`, lib/event-today.ts) is built from the event's whole Home read:
 * the money, the guests, the plan, the Schedule, the suppliers, the Event Hub, the asks that wait on the hosts, this
 * person's put-offs and what was finished today, and the setup step the shipped picker chooses (`pickHomeNext`, which
 * also asks Papic and the Setnayan AI offer). That read used to live inline in `app/dashboard/[eventId]/page.tsx`, so
 * nothing else could ask "how many things need you on this event?" without copying it.
 *
 * My Home's Yours list draws "N need you" on every event row (owner-approved 2 Dec 2026, drawing
 * `prototypes/my_home_simpler_2026-12-02/` Q4: *the SAME number as that event's own Today list*). So the read moved
 * here, whole, and BOTH pages run it (CLAUDE.md §4, rule C8 — one reader, never a second count):
 *
 *   · `startEventTodayEarly`  — the reads that need no event row (started before it, as the page always did);
 *   · `readEventTodayRow`     — Home's columns of the event row (with the column-drift fallback to '*');
 *   · `startEventTodayReads`  — every other read, STARTED at once, each chained only on the read that authorises it;
 *     `.all` awaits them together (one batched wait);
 *   · `composeEventToday`     — pure: the picker, the control row, the asks and the one list (`today`);
 *   · `readEventTodayCount`   — all of the above for one event → `number | 'unread'` (My Home's "N need you").
 *
 * Each read keeps its own graceful degrade exactly as the page had it: a refusal is 'unread' / null and the list SAYS
 * so ("Couldn't load …"), never a quiet 0. 🔒 app/dashboard/(launcher)/unihome-is-the-drawing.test.ts (test 7, 8)
 */
import { readEndAsksForHosts } from '@/lib/booking-end.server';
import { readReceiptsThatWait } from '@/lib/received-everything.server';
import { knownEventDay } from '@/lib/event-date-words';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readEventNeedsFor } from '@/lib/event-needs-read.server';
import { switchOnRows } from '@/lib/event-needs';
import { fetchEventViewer, isDelegateWithoutArea } from '@/lib/event-viewer.server';
import { viewerAreaLevel } from '@/lib/event-viewer';
import { DELEGATE_AREAS, type DelegateArea } from '@/lib/delegate-areas';
import { maySendInvitations } from '@/lib/host-gate';
import { resolveProfile, surfaceEnabled } from '@/lib/event-type-profile';
import { readHomeChecklist, readHomeHub, readHomeSuppliers } from '@/lib/home-control.server';
import { readHomeSchedule } from '@/lib/home-schedule.server';
import { homeUnseated, readHomeInspiration, readHomeSeatRows } from '@/lib/home-moved-lines.server';
import { startAhead } from '@/lib/start-ahead';
import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { doneWithoutPayments, readEventDoneToday } from '@/lib/event-today-done.server';
import { isInPrepWindow } from '@/lib/event-day-prep-window';
import { manilaToday } from '@/lib/chat-cards';
import { getIapGate, isStoreShellRequest } from '@/lib/request-platform';
import { boughtWhere } from '@/lib/iap/where-bought';
import { liveStudioRoamEnabled } from '@/lib/live-studio-roam';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchGuestsByEventMeasured, unmeasuredGuests } from '@/lib/guests';
import { moneyReadsAllOk, type EventMoney } from '@/lib/budget-truth';
import { readEventToPay } from '@/lib/event-to-pay.server';
import { homeFacts, type HomeMoneyRead } from '@/lib/home-facts';
import { aiStatus, HOME_PAID_SKU, homeGuestsRead, homeServices, nikahStatus, pickHomeNext } from '@/lib/home-first-screen';
import { homePaidFacts } from '@/lib/home-paid-services';
import { ADD_ONS } from '@/lib/add-ons-catalog';
import { addOnOfferedForEvent, addOnSellableNow } from '@/lib/add-on-event-scope';
import { isStoreShellHiddenAddon, isStoreShellWebOnlyPath } from '@/lib/store-shell';
import { getCustomerSkuPriceLabel } from '@/lib/v2-catalog';
import { resolveSetnayanAiDisplayPricePhp, resolveSetnayanAiOfferForEvent } from '@/lib/setnayan-ai-server';
import { formatPhp } from '@/lib/php';
import { nikahTrackedDone } from '@/lib/nikah-essentials';
import { isMuslimWedding } from '@/lib/chinese-wedding';
import { eventClockOf } from '@/lib/event-clock.server';
import { clockRowOf } from '@/lib/event-clock';
import { eventNoun } from '@/lib/event-noun';
import { eventOwnsSku, eventSkuActive } from '@/lib/entitlements';
import { rosterStats, toInviteNames } from '@/lib/guest-roster-view';
import { resolvePapicHomeTile } from '@/lib/papic-home-tile';
import { papicGlance } from '@/lib/papic-glance';
import { resolveStoredWindow } from '@/lib/papic-window';
import { papicIsOn } from '@/lib/event-answers';
import { eventOwnsSetnayanAi, isSetnayanAiActiveForEvent, setnayanAiOffered } from '@/lib/setnayan-ai';
import { resolveSetnayanAiPaywallEnabled } from '@/lib/integration-config';
import { fetchPlatformSettings } from '@/lib/platform-settings';
import { withPickedDate } from '@/lib/event-anchor';
import { eventRowOnce } from '@/lib/event-row-once';
import { eventMemberTypeOnce } from '@/lib/event-membership-once';
import { NOTHING_HELD, buildEventToday, checklistForViewer, eventDayRows, eventTodayNeedYou, type EventToday } from '@/lib/event-today';
import { accessAsksWaiting, readAccessAsks, type AccessAsksRead } from '@/app/dashboard/[eventId]/_components/access-requests-doorway';
import { readMoodBoardAsks, type MoodBoardAsksRead } from '@/app/dashboard/[eventId]/_components/mood-board-asks-doorway';
import { readDateChange, type DateChangeRead } from '@/app/dashboard/[eventId]/_components/date-change-doorway';
import { eventTodayAsks, readEventTodayPutOffs } from '@/app/dashboard/[eventId]/_components/event-today-asks';
import { readHomeGuide } from '@/app/dashboard/[eventId]/_components/details-guide-home-card';
import { readFirstRunHome } from '@/lib/first-run-home.server';
import { firstRunHomeRows, type FirstRunHomeRead } from '@/lib/first-run-home';
import { readNikahImam } from '@/app/dashboard/[eventId]/_components/nikah-imam';
import { composeHomeControl } from '@/app/dashboard/[eventId]/_components/home-control-faces';

/** Home's own columns of the event row — every one is carried by `DASHBOARD_ROW_CARRIES`. */
const HOME_EVENT_COLUMNS =
  'event_id, event_date, event_end_date, event_type, ceremony_type, secondary_ceremony_type, estimated_pax, cleared_at, timezone, venue_latitude, venue_longitude, region, mahr_description, gender_separation, slug, display_name, created_at, setnayan_ai_active, event_date_precision, planning_mode, setnayan_ai_active_until, date_candidates, date_window_start, date_mode, date_months, papic_on, papic_window_start, papic_window_end, landing_page_visibility, venue_name, std_invitation_launch_date, launch_mode, manual_phase';

/**
 * Event row — lean select of exactly what Home reads, with the defensive fallback-to-'*' pattern for migration drift
 * between local + prod. From the row the dashboard opened when it is in hand (lib/event-row-once.ts); else this read.
 */
export async function readEventTodayRow(supabase: SupabaseClient, eventId: string) {
  const leanRes = await eventRowOnce(supabase, eventId, HOME_EVENT_COLUMNS, () =>
    supabase.from('events').select(HOME_EVENT_COLUMNS).eq('event_id', eventId).maybeSingle(),
  );
  if (
    leanRes.error &&
    /column .* does not exist|undefined_column|42703/i.test(
      (leanRes.error as { message?: string; code?: string }).message ?? (leanRes.error as { code?: string }).code ?? '',
    )
  ) {
    return supabase.from('events').select('*').eq('event_id', eventId).maybeSingle();
  }
  return leanRes;
}

/**
 * The reads that need no event row — started first, before the row (the page always did): what this event needs, the
 * asks that wait on the hosts (access · the Mood Board · a date change), this person's put-offs and what was finished
 * today. Each degrades on its own: `{ ok: false }` / null, which the list SAYS.
 */
export function startEventTodayEarly(supabase: SupabaseClient, eventId: string, userId: string) {
  // ⏭ / ✓ Manila's day — the put-offs and the done rows are both "today" in Manila.
  const todayIso = manilaToday();
  return {
    todayIso,
    // 🚪 What THIS event needs (Level 1) — its own small read, degrading to "everything on".
    needs: startAhead(readEventNeedsFor(supabase, eventId, 'EventHome')),
    // 🔑 What access asks wait on the hosts — the Today line and its doorway share the one answer.
    access: startAhead(readAccessAsks(eventId).catch((): AccessAsksRead => ({ ok: false }))),
    // ☀ The other asks — each read ONCE (Home's Today list words each as a row and counts it, owner 20 Nov 2026).
    mood: startAhead(readMoodBoardAsks(eventId).catch((): MoodBoardAsksRead => ({ ok: false }))),
    dateChange: startAhead(readDateChange(eventId).catch((): DateChangeRead => ({ ok: false }))),
    // A shop asks to end a paid booking: a host answers it (`lib/booking-end.server.ts`). Null = unread, and said.
    endAsks: startAhead(readEndAsksForHosts(supabase, eventId).catch(() => null)),
    // ✓ Suppliers who marked their service complete and wait for the hosts' yes. Null = unread, and said.
    receipts: startAhead(readReceiptsThatWait(supabase, eventId).catch(() => null)),
    // ⏭ THIS PERSON'S "Do it tomorrow" records on this event (`event_today_put_offs`, RLS: own rows); null = unread.
    putOffs: startAhead(readEventTodayPutOffs(supabase, eventId, userId, todayIso).catch(() => null)),
    // ✓ What this event finished today — Today's greyed rows until midnight (owner 1 Dec 2026, answer 7). A refusal is
    // null and the list SAYS so.
    done: startAhead(readEventDoneToday(supabase, eventId, todayIso).catch(() => null)),
  };
}
export type EventTodayEarly = ReturnType<typeof startEventTodayEarly>;

/**
 * Every other read behind Today — STARTED at once; none waits for another unless that one authorises it (the Papic
 * tile, the guide and the planning widgets wait on the viewer's membership; the AI offer on the paywall flag). The
 * caller has already refused a viewer who cannot read the event row (the page's `notFound()`, Home's membership list),
 * so every service-role read below starts only after that.
 *
 * `count: true` (My Home) skips the reads that cannot move the count: the paid-service rows reach Today only on the
 * event day (Go live · Open the video booth), so they are read only then.
 */
export function startEventTodayReads(
  early: EventTodayEarly,
  i: { supabase: SupabaseClient; admin: SupabaseClient; eventId: string; event: object; userId: string; count?: boolean },
) {
  const { supabase, admin, eventId, userId } = i;
  const event = i.event as Record<string, unknown>;
  const str = (k: string): string | null => (event[k] as string | null | undefined) ?? null;
  const eventType = str('event_type');

  // ONE phase read (lib/day-of-mode.ts bounds; never restated here).
  const clock = event.event_date ? eventClockOf(event) : null;
  const phase = clock?.menu ?? 'plan';
  /** ▶ The Day is open — the gate the Schedule page draws its run of show by (`isEventDay`). */
  const theDayOpen = clock?.theDayOpen ?? false;
  const isNikahEvent = isMuslimWedding({ ceremony_type: str('ceremony_type'), secondary_ceremony_type: str('secondary_ceremony_type') });

  // Guests — MEASURED: a refused read reports `measured: false`, and the numbers print "—", never "0 coming"
  // (`lib/guests-read-is-honest.test.ts`). A throw degrades the same way.
  const guestsRead = fetchGuestsByEventMeasured(supabase, eventId).catch((err: unknown) => {
    logQueryError(
      'EventHome (fetchGuestsByEventMeasured threw)',
      err instanceof Error ? err : new Error(String(err)),
      { event_id: eventId, user_id: userId },
      'graceful_degrade',
    );
    return unmeasuredGuests();
  });

  // 📱 Paid / Still owing — the SAME figures the Budget page's tiles print, asked only of a viewer the budget is shared
  // with (`resolveBudgetVisibility`, before any money read). `null` = not measured ("—", never ₱0); `hidden` = not shared.
  const moneyRead = (async (): Promise<{ now: HomeMoneyRead; guard: EventMoney | null }> => {
    // 🔢 "To pay" is ONE number (owner 6 Dec 2026): the Suppliers tab asks the same reader (`readEventToPay`).
    const read = await readEventToPay(supabase, eventId, userId, {
      onSnapshotError: (err: unknown) =>
        logQueryError(
          'EventHome (fetchBudgetSnapshot threw)',
          err instanceof Error ? err : new Error(String(err)),
          { event_id: eventId, user_id: userId },
          'graceful_degrade',
        ),
    });
    return { now: read.now, guard: read.money };
  })();

  // 🕌 Nikah imam designation (Muslim track) — the Nikah essentials' one reader. Only runs for muslim events.
  const nikahImamRead = isNikahEvent
    ? readNikahImam(supabase, eventId, userId)
    : Promise.resolve({ nikahImamBooked: false, nikahImamNote: null as string | null, nikahImamUnread: false });

  // ── May this viewer see Papic's numbers? (couple + coordinator; fails closed — an unread membership hides them.)
  // The render's ONE membership read (lib/event-membership-once.ts), narrowed to couple / coordinator. The viewer's
  // role also decides the guide and the planning widgets — the same read, never a second.
  const papicViewerRead = (async () => {
    const { data: memberRow, error: papicViewerMembershipError } = await eventMemberTypeOnce(supabase, eventId, userId);
    const papicViewerMembership = ['couple', 'coordinator'].includes((memberRow as { member_type?: string | null } | null)?.member_type ?? '')
      ? memberRow
      : null;
    if (papicViewerMembershipError) {
      logQueryError('EventHomePage.papicViewerMembership', papicViewerMembershipError, { event_id: eventId }, 'graceful_degrade');
    }
    const canViewPapicCounts = Boolean(papicViewerMembership);
    const viewerMemberType = (papicViewerMembership as { member_type?: string | null } | null)?.member_type ?? null;
    return { canViewPapicCounts, viewerMemberType };
  })();

  // Setnayan AI's offer (owner-locked 2026-08-30) — the flag, the offer and its settings chain INSIDE one started
  // promise, each asked only when the one before it says so. `paywallOn: null` = could not be resolved: no offer.
  const aiOfferRead = (async () => {
    const paywallOn = await resolveSetnayanAiPaywallEnabled().catch((): boolean | null => null);
    // 🧭 Suppliers off ⇒ Setnayan AI is not offered here at all (`setnayanAiOffered`, owner 2026-10-26).
    const aiOffer =
      paywallOn === true && setnayanAiOffered(await early.needs)
        ? await resolveSetnayanAiOfferForEvent(supabase, eventId, eventType).catch(() => null)
        : null;
    const aiOfferSettings = aiOffer ? await fetchPlatformSettings(supabase) : null;
    return { aiOffer, aiOfferSettings, paywallOn };
  })();

  // 🔒 NO PRICE ON THE FIRST SCREEN IN THE STORE SHELL (lib/store-shell.ts) — a header read, no database trip.
  const storeShellRead = isStoreShellRequest();
  const iapGateRead = getIapGate().catch(() => ({ storeShell: false, iap: false }));
  // 🍎 APPLE IN-APP PURCHASE (owner 2026-10-18): three small reads, made ONLY in the app where Apple sells.
  const appleRead = getIapGate()
    .then(async ({ iap }) => {
      if (!iap) return null;
      const ent = await eventEntitlementClient(eventId).catch(() => null);
      if (!ent) return { liveActive: null, liveOwned: null, acked: null, liveWhere: null, thankYouOn: null };
      const [liveActive, liveOwned, ack, liveWhere, thankYouOn] = await Promise.all([
        eventSkuActive(ent, eventId, 'LIVE_STUDIO').catch((): null => null),
        eventOwnsSku(ent, eventId, 'LIVE_STUDIO').catch((): null => null),
        supabase
          .from('users')
          .select('youtube_live_ready_ack_at')
          .eq('user_id', userId)
          .maybeSingle()
          .then(({ data, error }) => (error ? null : Boolean((data as { youtube_live_ready_ack_at?: string | null } | null)?.youtube_live_ready_ack_at))),
        /* 🍎 Where the event's Live Watch was bought — the App Store or the web (`lib/iap/where-bought.ts`). */
        ent
          .from('orders')
          .select('status, payment_method_key')
          .eq('event_id', eventId)
          .eq('service_key', 'LIVE_STUDIO')
          .then(({ data, error }) => (error ? null : boughtWhere(data as { status: string | null; payment_method_key: string | null }[] | null)))
          .then(undefined, (): null => null),
        /* 🍎 The Thank-You Video — is it on: the gate its own page reads. */
        eventSkuActive(ent, eventId, 'PAPIC_ADDON_THANK_YOU').catch((): null => null),
      ]);
      return { liveActive, liveOwned, acked: ack, liveWhere, thankYouOn };
    })
    .catch(() => null); // never the reason Home fails to draw

  // 📷 Papic's status — the SAME reader the dashboard's Papic tile uses, authorised by the membership read. A throw is
  // 'failed' and prints "—".
  const papicTileRead = papicViewerRead.then(({ canViewPapicCounts: may }) =>
    may ? resolvePapicHomeTile(admin, eventId, true).catch((): 'failed' => 'failed') : Promise.resolve(null),
  );
  // 🪜 The guided "What's left" (Details part 5) — the FIRST candidate for the picker. Authorised by the viewer's role.
  const homeGuideRead = papicViewerRead.then(({ viewerMemberType }) => readHomeGuide({ eventId, memberType: viewerMemberType }).catch(() => null));
  // 🧭 The guided first login's rows (`lib/first-run-home.ts`) — a wedding this couple made through the run only.
  const firstRunRead = papicViewerRead.then(({ viewerMemberType }) =>
    readFirstRunHome(supabase, admin, { eventId, userId, eventType, viewerMemberType }).catch((): FirstRunHomeRead => ({ ok: false })),
  );
  // 🚪 The type's profile — React-cached, the layout's own read.
  const homeTypeProfileRead = startAhead(resolveProfile(eventType ?? 'wedding'));

  // 🧾 EVERY PAID SERVICE + EVENT PRO (owner 2026-10-14): per SKU, is it ON, is a payment waiting, and — only where it
  // is not theirs — the catalogue's price (never a figure in code). A failed read is `null` → "—".
  const homePaidRead = startAhead(
    i.count && phase !== 'dayof'
      ? Promise.resolve(null)
      : Promise.all([storeShellRead, iapGateRead])
          .then(async ([shell, { iap }]) => {
            // 🍎 The store shell reads these only where Apple sells (`iap`) — and never a web price there.
            if (shell && !iap) return null;
            const ent = await eventEntitlementClient(eventId).catch(() => null);
            const skus = [HOME_PAID_SKU.live, HOME_PAID_SKU.music, HOME_PAID_SKU.booth, HOME_PAID_SKU.hub];
            const reads = await Promise.all(
              skus.map(async (sku) => {
                if (!ent) return [sku, null, null] as const;
                const active = await eventSkuActive(ent, eventId, sku).catch((): null => null);
                const pending = active === false ? await eventOwnsSku(ent, eventId, sku).catch((): null => null) : false;
                const price = !shell && active === false && pending === false ? await getCustomerSkuPriceLabel(sku).catch((): null => null) : null;
                return [sku, { active, pending }, price] as const;
              }),
            );
            const aiPending = ent ? await eventOwnsSku(ent, eventId, HOME_PAID_SKU.ai).catch((): null => null) : null;
            // Setnayan AI's shown price is its OWN resolver — the same switch its charge path uses (per type).
            const aiPricePhp = await resolveSetnayanAiDisplayPricePhp(supabase, eventType ?? 'wedding').catch(() => 0);
            return { reads, aiPending, aiPricePhp };
          })
          .catch(() => null),
  );

  /*
    🎛 HOME'S CONTROL ROW (owner-approved 2026-10-24): each widget through its SHIPPED reader (`lib/home-control.server.ts`),
    chained only on the read that authorises it. A refusal is 'unread' (the widget says "Couldn't load"), never an empty
    widget. The couple and their coordinator plan here; any other viewer gets no planning widgets.
  */
  const homePlansRead = papicViewerRead.then(({ viewerMemberType }) => viewerMemberType === 'couple' || viewerMemberType === 'coordinator');
  const homeSuppliersRead = startAhead(
    Promise.all([homePlansRead, early.needs, homeTypeProfileRead])
      .then(([plans, needs, profile]) =>
        readHomeSuppliers(supabase, eventId, { show: plans && needs.suppliers && profile.marketplaceEnabled === true, eventType }),
      )
      .catch((): 'unread' => 'unread'),
  );
  /* 🏠 THE LINES FOR WHAT MOVED: the seat plan's rows and the board's counts, for the viewers the planning widgets are
     for. Each read's refusal is 'unread' and its face says so. */
  const homeMovedRead = startAhead(
    homePlansRead
      .then((plans) => (plans ? Promise.all([readHomeSeatRows(supabase, eventId), readHomeInspiration(supabase, eventId)]) : null))
      .catch((): ['unread', 'unread'] => ['unread', 'unread']),
  );
  const homeChecklistRead = startAhead(
    Promise.all([homePlansRead, homeTypeProfileRead])
      .then(([plans, prof]) =>
        plans
          ? readHomeChecklist(supabase, eventId, {
              profile: { marketplaceEnabled: prof.marketplaceEnabled === true, enabledSurfaces: prof.enabledSurfaces },
              event: {
                event_type: eventType,
                event_date: str('event_date'),
                date_candidates: (event.date_candidates as string[] | null | undefined) ?? null,
                date_window_start: str('date_window_start'),
                date_mode: str('date_mode'),
                date_months: (event.date_months as string[] | null | undefined) ?? null,
                created_at: str('created_at'),
              },
            })
          : null,
      )
      .catch((): 'unread' => 'unread'),
  );
  // 📅 THE SCHEDULE WIDGET (owner 2026-11-01) — ONE round of four reads (`readHomeSchedule`). A refusal is 'unread'.
  const homeScheduleRead = startAhead(
    homePlansRead
      .then((plans) =>
        readHomeSchedule(supabase, eventId, {
          show: plans,
          tz: str('timezone'),
          // 📅 F-W2-01: no event date → the schedule's days are placeholders; say the clock only.
          undated: !knownEventDay(str('event_date'), str('event_date_precision')),
          dayOpen: theDayOpen,
        }),
      )
      .catch((): 'unread' => 'unread'),
  );
  const homeHubRead = startAhead(
    Promise.all([homePlansRead, homeGuideRead, homeTypeProfileRead, storeShellRead, appleRead])
      .then(([plans, g, prof, shell, appleNow]) =>
        readHomeHub(
          eventId,
          {
            slug: str('slug'),
            landing_page_visibility: str('landing_page_visibility'),
            event_date: str('event_date'),
            event_date_precision: str('event_date_precision'),
            event_end_date: str('event_end_date'),
            cleared_at: str('cleared_at'),
            timezone: str('timezone'),
            venue_latitude: clockRowOf(event).venue_latitude,
            venue_longitude: clockRowOf(event).venue_longitude,
            std_invitation_launch_date: str('std_invitation_launch_date'),
            launch_mode: str('launch_mode'),
            manual_phase: str('manual_phase'),
          },
          {
            website: plans && surfaceEnabled(prof, 'website'),
            guide: g ? { stageTitle: g.stageTitle, left: Math.max(0, g.stageTotal - g.stageDone), done: g.done, total: g.total } : null,
            app: Boolean(shell || appleNow),
          },
        ),
      )
      .catch((): 'unread' => 'unread'),
  );

  /* 🔒 A PART THE HOSTS KEPT CLOSED IS NOT AN EMPTY PART (25 Dec 2026): it reads as no rows, so Today told that person
     "Add your guests — your list is empty" and "Start your schedule". Their Today leaves that part out, as an event
     without it does. Asked from the render's own membership and seat reads. */
  const closedRead = fetchEventViewer(supabase, eventId, userId)
    .then(async (v) => ({
      guests: isDelegateWithoutArea(v, 'guest_list'),
      schedule: isDelegateWithoutArea(v, 'schedule'),
      seats: isDelegateWithoutArea(v, 'seat_plan'),
      // ✉ Sending invitations is the hosts' and whoever may mark one sent: nobody else is told to do it.
      invites: !v.isCouple && v.delegatePermissions !== null && !(await maySendInvitations(eventId)),
      // 💳 Recording a payment is the hosts' own (`recordDeposit`, the payments log): no row says anybody else did it.
      payments: !v.isCouple && v.delegatePermissions !== null,
      // 🚪 The parts a task may send this person to: null = a host, every part. Unread → none, a task keeps the plan's address.
      open: v.isCouple ? null : DELEGATE_AREAS.filter((a) => viewerAreaLevel(v, a) !== null),
    }))
    .catch(() => ({ guests: false, schedule: false, seats: false, invites: false, payments: false, open: [] as DelegateArea[] | null }));

  const reads = {
    needs: early.needs,
    closed: closedRead,
    access: early.access,
    mood: early.mood,
    dateChange: early.dateChange,
    endAsks: early.endAsks,
    receipts: early.receipts,
    putOffs: early.putOffs,
    done: early.done,
    guests: guestsRead,
    money: moneyRead,
    nikah: nikahImamRead,
    viewer: papicViewerRead,
    ai: aiOfferRead,
    storeShell: storeShellRead,
    iapGate: iapGateRead,
    apple: appleRead,
    papicTile: papicTileRead,
    guide: homeGuideRead,
    firstRun: firstRunRead,
    profile: homeTypeProfileRead,
    paid: homePaidRead,
    suppliers: homeSuppliersRead,
    moved: homeMovedRead,
    checklist: homeChecklistRead,
    schedule: homeScheduleRead,
    hub: homeHubRead,
  };
  /** Every read above, awaited together — the one batched wait. */
  const all = (async () => {
    const [needs, access, mood, dateChange, endAsks, receipts, putOffs, done] = await Promise.all([early.needs, early.access, early.mood, early.dateChange, early.endAsks, early.receipts, early.putOffs, early.done]);
    const [guests, money, nikah, viewer, ai, storeShell, iapGate, apple, papicTile, guide, profile, paid, suppliers, moved, checklist, hub, firstRun, closed, schedule] =
      await Promise.all([
        guestsRead,
        moneyRead,
        nikahImamRead,
        papicViewerRead,
        aiOfferRead,
        storeShellRead,
        iapGateRead,
        appleRead,
        papicTileRead,
        homeGuideRead,
        homeTypeProfileRead,
        homePaidRead,
        homeSuppliersRead,
        homeMovedRead,
        homeChecklistRead,
        homeHubRead,
        firstRunRead,
        closedRead,
        homeScheduleRead,
      ]);
    return {
      needs, access, mood, dateChange, endAsks, receipts, putOffs, done,
      guests, money, nikah, viewer, ai, storeShell, iapGate, apple, papicTile, guide, profile, paid, suppliers, moved, checklist,
      schedule, hub, firstRun, closed,
      eventId, event, phase, isNikahEvent, todayIso: early.todayIso,
    };
  })();
  return { ...reads, phase, theDayOpen, isNikahEvent, all };
}
export type EventTodayReads = ReturnType<typeof startEventTodayReads>;
export type EventTodayRaw = Awaited<EventTodayReads['all']>;

/**
 * 🧮 THE ONE COMPOSITION (pure on the reads): the Papic glance, the picker's step (`pickHomeNext`), the numbers
 * (`homeFacts`, `rosterStats`), the services (`homeServices`), the control row (`composeHomeControl`), the asks as rows
 * (`eventTodayAsks`) and the event's one Today list (`buildEventToday`). The event page draws all of it; My Home reads
 * `today.count`. `now` is the render's clock (tests pin it).
 */
export function composeEventToday(raw: EventTodayRaw, now: Date = new Date()) {
  const { eventId, event, phase, storeShell } = raw;
  const str = (k: string): string | null => (event[k] as string | null | undefined) ?? null;
  const { now: moneyNow, guard: guardMoney } = raw.money;
  const { nikahImamBooked, nikahImamUnread } = raw.nikah;
  const { access: accessAsks, mood: moodAsks, dateChange, isNikahEvent } = raw;
  const { guide: homeGuide, hub: homeHub, suppliers: homeSuppliers, moved: homeMoved, paid: homePaid } = raw;
  // 🗒 The plan is read in Schedule: where that part is closed to this person, its tasks and its closing line stay out too.
  const homeChecklist = raw.closed.schedule ? null : raw.checklist;
  const homeSchedule = raw.closed.schedule ? null : raw.schedule;
  const { canViewPapicCounts, viewerMemberType } = raw.viewer;
  const { aiOffer, aiOfferSettings, paywallOn } = raw.ai;
  const { iap } = raw.iapGate;
  const { rows: guests, measured: guestsMeasured, stats: guestStats } = raw.guests;
  const isDay = phase === 'dayof';
  const knownDay = knownEventDay(str('event_date'), str('event_date_precision'));
  const afterActive = phase === 'after';

  /* 📍 PAPIC AT A GLANCE (owner "Yes", 2026-10-13): from the tile already read + the row's own window and switch. */
  const papicSwitch = (event as { papic_on?: unknown }).papic_on;
  const papicWin = resolveStoredWindow({
    windowStart: str('papic_window_start'),
    windowEnd: str('papic_window_end'),
    eventDate: str('event_date'),
    eventDatePrecision: str('event_date_precision'),
    eventEndDate: str('event_end_date'),
    eventType: str('event_type'),
  });
  const papicNow = papicGlance({
    permitted: canViewPapicCounts,
    tile: raw.papicTile,
    window: { startDate: papicWin.startDate, endIso: papicWin.endIso },
    eventDate: knownDay,
    papicOn: papicSwitch === undefined ? null : papicIsOn(papicSwitch),
  });
  const papicNudgeVisible = papicNow.moment === 'ready';
  const aiOfferShown = Boolean(aiOffer && aiOfferSettings && !storeShell);
  // 🚪 What THIS event needs (Level 1). NULL = never asked = on.
  const eventNeeds = raw.needs;
  const needsProfile = raw.profile;
  const homeNeeds = {
    ...eventNeeds,
    switchOn: switchOnRows(eventNeeds, { marketplace: needsProfile.marketplaceEnabled === true }),
  };
  // What THIS person's Today speaks about: the event's needs, less a guest list that is closed to them.
  const shownNeeds = { ...eventNeeds, guestList: eventNeeds.guestList && !raw.closed.guests };
  const homeNext = pickHomeNext({
    needs: shownNeeds,
    guide: homeGuide,
    hasDate: Boolean(event.event_date),
    // 👥 From the SAME measured guest read the numbers below use; a refused read is null.
    guests: homeGuestsRead(guests, guestsMeasured),
    sendsInvites: !raw.closed.invites,
    noun: eventNoun(str('event_type')),
    // Papic's page is web-only in the store shell, so the Next card does not send an App Store user there.
    papicReady: Boolean(event.event_date && papicNudgeVisible && !storeShell),
    papic:
      papicNow.moment && !storeShell && papicNow.count !== null && papicNow.total !== null
        ? { moment: papicNow.moment, left: papicNow.count, total: papicNow.total }
        : null,
    aiOffer: aiOfferShown,
  });
  // 🔑 THE NUMBERS HOME STATES ARE WORKED OUT ONCE, HERE. 👥 ONE SOURCE for the guest figures: `rosterStats`.
  const homeRoster = rosterStats(guests);
  const facts = homeFacts({
    eventDate: (event.event_date as string | null) ?? null,
    precision: str('event_date_precision'),
    timezone: str('timezone'),
    guests: { stats: guestStats, measured: guestsMeasured, noReply: homeRoster.none, coming: homeRoster.yes },
    money: moneyNow,
    // 🕯 A wake names its day, never "N days to go" (`solemnDay`) — keyed on the type's register, not its key.
    solemnWord: raw.profile.terminology?.register === 'solemn' ? raw.profile.terminology.eventWord : null,
  });

  const aiActiveNow =
    paywallOn === null
      ? null
      : isSetnayanAiActiveForEvent(
          event as { planning_mode?: string | null; setnayan_ai_active?: boolean | null; setnayan_ai_active_until?: string | null },
          { paywallEnabled: paywallOn },
        );
  const homePaidPrices = new Map<string, string>();
  /* 🧭 SETNAYAN AI ONLY WITH SUPPLIERS ON (owner 2026-10-26) — unless the event already OWNS it. */
  const saiOffered = setnayanAiOffered(eventNeeds);
  const saiOwned =
    eventOwnsSetnayanAi(event as { setnayan_ai_active?: boolean | null; setnayan_ai_active_until?: string | null }) ||
    homePaid?.aiPending === true;
  const saiShown = saiOffered || saiOwned;
  const homePaidReads: Record<string, { active: boolean | null; pending: boolean | null } | null> = {
    [HOME_PAID_SKU.ai]: saiShown
      ? { active: aiActiveNow, pending: aiActiveNow === false ? homePaid?.aiPending ?? null : false }
      : { active: false, pending: false },
  };
  for (const [sku, read, price] of homePaid?.reads ?? []) {
    homePaidReads[sku] = read;
    if (price) homePaidPrices.set(sku, price);
  }
  // 🍎 Never a web price in the app — Apple's sheet on the service's own page shows Apple's.
  if (homePaid && homePaid.aiPricePhp > 0 && !storeShell) homePaidPrices.set(HOME_PAID_SKU.ai, formatPhp(homePaid.aiPricePhp));
  const comebackHoursLeft =
    aiOfferShown && aiOffer?.kind === 'comeback' ? Math.ceil((aiOffer.expiresAt.getTime() - now.getTime()) / 3_600_000) : null;
  // 🧾 The More menu's ONE builder decides which of them this event is offered and where each opens.
  const homePaidFactsNow = homePaid
    ? homePaidFacts({
        eventId,
        catalogue: ADD_ONS,
        reads: homePaidReads,
        prices: homePaidPrices,
        offered: (a) =>
          !(storeShell && isStoreShellHiddenAddon(a.key, iap)) &&
          addOnOfferedForEvent(a, needsProfile, (event as { community_id?: string | null }).community_id ?? null),
        sellableNow: (e) => addOnSellableNow(e, afterActive ? 'after' : 'plan'),
        aiSellable: homePaid.aiPricePhp > 0 && saiOffered,
        refusesPath: (p) => storeShell && isStoreShellWebOnlyPath(p, iap),
        comebackHoursLeft,
      })
    : null;
  /* ☀ NO SERVICE STANDS DOWN FOR TODAY (owner-approved 2026-10-24): `next: 'plan'` names no widget. */
  const homeServicesInput: Parameters<typeof homeServices>[0] = {
    next: 'plan',
    storeShell,
    iap,
    eventId,
    paid: homePaidFactsNow,
    papic: papicNow.status,
    // 🎨 The row's line, meter and doors (owner 2026-10-14). Buy more is the couple's (the purchase is couple-only).
    papicDoors: canViewPapicCounts ? { glance: papicNow, line: papicNow.line, buy: papicNow.buy && viewerMemberType === 'couple' } : null,
    ai: !saiShown ? null : aiStatus(aiActiveNow, comebackHoursLeft),
    // 🕌 One line of the Nikah essentials. A refused guest or supplier read is "—", never "0 of 4".
    nikah: isNikahEvent
      ? nikahStatus(
          guestsMeasured && !nikahImamUnread
            ? nikahTrackedDone({ guests, mahrDescription: str('mahr_description'), imamBooked: nikahImamBooked })
            : null,
        )
      : null,
  };
  // 🧾 One list for every phase — the plan Home, the event-day console and the after page.
  const homeServiceRowAll = homeServices(homeServicesInput);

  /*
    🎛 THE CONTROL ROW'S FACTS — every number from the reader already run: the countdown from `homeFacts`, the guests
    from `rosterStats`, the money from the one budget read, every payment still to settle from the resolved ledger.
  */
  const homeControl = composeHomeControl({
    eventId,
    asks: accessAsksWaiting(accessAsks),
    next: homeNext,
    days: facts.days,
    daysN: facts.figures.days ?? null,
    eventDate: str('event_date'),
    precision: str('event_date_precision'),
    // 🗓 "Some months" at sign-up is kept here, with no date at all.
    months: str('date_mode') === 'months' ? ((event.date_months as string[] | null | undefined) ?? null) : null,
    venueName: str('venue_name'),
    needs: shownNeeds,
    roster: guestsMeasured ? homeRoster : null,
    sendsInvites: !raw.closed.invites,
    money: moneyNow,
    ledger: guardMoney ? { allOk: moneyReadsAllOk(guardMoney), lines: guardMoney.lines } : null,
    hub: homeHub,
    suppliers: homeSuppliers,
    checklist: homeChecklist && homeChecklist !== 'unread' ? checklistForViewer(homeChecklist, raw.closed.open) : homeChecklist,
    // 📅 The Schedule widget — Release wears ◆ PRO unless the event owns Pro (an unlock belongs to the event).
    schedule:
      homeSchedule && homeSchedule !== 'unread'
        ? { ...homeSchedule, pro: homePaidReads[HOME_PAID_SKU.hub]?.active === true }
        : homeSchedule,
    // 📅 The couple's Countdown opens the Date Finder; a helper keeps Event Details.
    countdownDoor: viewerMemberType === 'couple' ? undefined : `/dashboard/${eventId}/details`,
    // 🪑 Guests › Seats' unseated · 💡 the board in Find — absent for a viewer the planning widgets are not for.
    ...(homeMoved
      ? { unseated: homeUnseated(homeMoved[0], guestsMeasured ? guests : null), inspiration: homeMoved[1] }
      : {}),
  });

  /*
    ☀ BEFORE THE DAY THE ASKS ARE ROWS OF HOME'S ONE LIST (owner 20 Nov 2026, drawing part C · 2): worded from the very
    reads above. After the day the doorways lead the page, so the list repeats none of them.
  */
  const todayRows = afterActive
    ? { asks: [], bodies: {} }
    : eventTodayAsks({
        eventId,
        access: accessAsks,
        mood: moodAsks,
        dateChange,
        endAsks: raw.endAsks,
        receipts: raw.receipts,
        prep: isInPrepWindow(knownDay, now) ? { eventDate: knownDay } : null,
        now: now.getTime(),
      });
  /* 🧭 THE GUIDED FIRST LOGIN'S ROWS (DECISION_LOG 2026-12-07): the wizard's leftovers, the pinned Love Story row and
     "Invite <partner> to co-host" — before the day only. The budget target is the money read's own (`targetPhp`), asked
     only where the budget is shared; a failed money read is not "Not set". */
  const firstRunRows = afterActive || isDay
    ? []
    : firstRunHomeRows({
        eventId,
        read: raw.firstRun,
        pax: event.estimated_pax as number | null | undefined,
        // A money read that failed (or threw: `unreadEventMoney`) is unknown, never "Not set".
        budgetTargetPhp: guardMoney && moneyReadsAllOk(guardMoney) ? guardMoney.targetPhp : undefined,
        guide: homeGuide?.steps ?? null,
      });
  // ☀ THE EVENT'S TODAY AS ONE LIST — what the page draws and what My Home counts. Nothing is held for a strip.
  const today: EventToday = buildEventToday({
    firstRun: firstRunRows,
    control: homeControl,
    today: NOTHING_HELD,
    asks: todayRows.asks,
    putOffs: raw.putOffs,
    todayIso: raw.todayIso,
    inviteNames: toInviteNames(guests),
    day: eventDayRows({ eventId, services: homeServiceRowAll, isDay, liveController: liveStudioRoamEnabled() }),
    done: raw.closed.payments ? doneWithoutPayments(raw.done) : raw.done,
  });

  return {
    papicNow,
    papicNudgeVisible,
    aiOfferShown,
    homeNeeds,
    homeNext,
    homeRoster,
    facts,
    homePaidReads,
    saiShown,
    homeServiceRowAll,
    homeControl,
    todayRows,
    today,
  };
}

/** 🔢 Q4 "N need you" for one event: its Today count, or 'unread' when the read failed (never 0 for a failure). */
export async function readEventTodayCount(supabase: SupabaseClient, eventId: string, viewer: { userId: string }): Promise<number | 'unread'> {
  try {
    const early = startEventTodayEarly(supabase, eventId, viewer.userId);
    const row = await readEventTodayRow(supabase, eventId);
    const event = row.data ? withPickedDate(row.data as { event_type?: string | null; event_date?: string | null }) : null;
    if (!event) return 'unread';
    const reads = startEventTodayReads(early, { supabase, admin: createAdminClient(), eventId, event, userId: viewer.userId, count: true });
    return eventTodayNeedYou(composeEventToday(await reads.all).today);
  } catch (err) {
    logQueryError('readEventTodayCount', err instanceof Error ? err : new Error(String(err)), { event_id: eventId }, 'graceful_degrade');
    return 'unread';
  }
}
