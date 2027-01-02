import { eventNamesParents } from '@/lib/details-your-event';
import { resolveRoleSet } from '@/lib/role-sets';
import { eventDateWords, knownEventDay } from '@/lib/event-date-words';
import { SafeForm } from './_components/safe-form';
import { NOT_HEARD_BACK } from '@/app/dashboard/(account)/create-event/error-copy';
import { partIsClosed } from '@/lib/part-closed.server';
import { type PapicOutcomes } from './studio/papic/_components/papic-outcome-banners';
import { withDisplayNames } from '@/lib/table-auto-name';
import { readShownTableNames } from '@/lib/table-auto-name.server';
import { papicCardHref } from '@/lib/papic-home-href';
import { startAhead } from '@/lib/start-ahead';
import { logoTileFace, type LogoTileRow } from '@/lib/logo-tile';
import { readHubViewers } from '@/lib/whos-here.server';
import { hubViewsEnabled } from '@/lib/whos-here';
import { HomeWhosHereCard } from './_components/home-cards/home-whos-here-card';
import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { readEventPlanHeld } from '@/lib/event-services.server';
import { eventServicesTodayLine } from '@/lib/event-services';
import { routes } from '@/lib/routes';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AccessRequestsDoorway } from './_components/access-requests-doorway';
import { MoodBoardAsksDoorway } from './_components/mood-board-asks-doorway';
import { TodayNoticeTop } from './_components/event-notice-top';
import { composeEventToday, readEventTodayRow, startEventTodayEarly, startEventTodayReads } from '@/lib/event-today-read.server';
import { notFound, redirect } from 'next/navigation';
import { ArrowRight, Sparkles, CalendarPlus } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { AppStoreTransactions } from '@/app/_components/iap/app-store-transactions';
import { liveWatchHomeStatus } from '@/lib/iap/where-bought';
import { liveStudioRoamEnabled } from '@/lib/live-studio-roam';
import { liveStudioControlPath } from '@/lib/live-studio-control';
import { getCurrentUser, loginRedirectPath } from '@/lib/auth';
import { hasLiveSessionCookie } from '@/lib/session-cookie.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { GUEST_MESSAGES_SHOWN, supplierUpdatesForCouple, updateTimeLabel, type DayRequestRow } from '@/lib/day-requests';
import type { SupplierUpdateCardLine } from './_components/day-of-mode/supplier-updates-card';
import { sweepLapsedSubscriptions } from '@/lib/subscriptions';
import { sweepExpiredConcierge } from '@/lib/concierge';
import { measuredOr } from '@/lib/measured-read';
import { LastSeenCapture } from '@/app/_components/last-seen/last-seen-capture';
import { dayPapicFace } from '@/lib/home-first-screen';
import { ADD_ONS } from '@/lib/add-ons-catalog';
import { thankYouVideoHref } from '@/lib/memories-keepsakes';
import { addOnOfferedForEvent } from '@/lib/add-on-event-scope';
import { isStoreShellHiddenAddon } from '@/lib/store-shell';
import { isChineseWedding } from '@/lib/chinese-wedding';
import { ReceiptsDoorway } from './_components/receipts-doorway';
import { loadAfterSummary, type AfterSummary } from '@/lib/after-summary';
import { homeCoverWords } from '@/lib/home-cover-words';
import { readForTags } from '@/lib/event-for-tag.server';
import { eventNoun } from '@/lib/event-noun';
import { FinishedEventSummary } from './_components/after/finished-event-summary';
import { pinHeldAfterTheDay } from '@/lib/lifecycle-stage';
import { HubPickButton } from './_components/home-cards/hub-pick-button';
import { eventSkuActive } from '@/lib/entitlements';
import { fetchScheduleBlocks } from '@/lib/schedule';
import { markPartsBefore } from '@/lib/run-of-show';
import { blocksWithAClock } from '@/lib/supplier-schedule';
import { fetchBlockRosMeta } from '@/lib/schedule-ros';
import {
  deriveVendorCallTimes,
  type BroadcastCardData,
  type CallTimeVendor,
} from '@/lib/coordinator-broadcasts';
import {
  BROADCASTS_UNREADABLE,
  fetchLatestBroadcasts,
  isCoordinatorP3Enabled,
  resolveBroadcastAuthority,
} from '@/lib/coordinator-broadcasts-server';
import { isEmailConfigured } from '@/lib/email';
import { fetchTables, type EventTableRow } from '@/lib/seating';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { findSameDayVendors, type SameDayVendor } from '@/lib/same-day-vendors';
import { demoScopeFor } from '@/lib/demo-scope';
import { EventDayPrepCta } from '@/app/_components/event-day-prep-cta';
import { AutoPreloadOnEventDay } from '@/app/_components/auto-preload-on-event-day';
import { ReadyForNoSignal, type ReadyRow } from '@/app/_components/offline-ready/ready-for-no-signal';
import { NeedsInternetGuard } from '@/app/_components/offline-ready/needs-internet-guard';
import { formatCount } from '@/lib/format-number';
import { DayOfModeGrid } from './_components/day-of-mode/grid';
import { SetDateNudge } from './_components/set-date-nudge';
import { DayPapicRow, HomeFirstScreen, YourServices } from './_components/home-first-screen';
import { isEventSettingsRow } from '@/lib/people-with-access-href';
import { isUuid } from '@/lib/is-uuid';
import { DATE_FINDER_VALUE } from '@/lib/home-date-finder';
/* 🛑 KEEP. WITHOUT THIS LINE HOME'S ⚙ CRASHES HOME (2026-10-29, the fix after #7036). The ⚙ reads Event Settings with a
   server action (`openEventSettings`) that RETURNS RENDERED ROWS: the Maker's editors (`details-lazy.tsx`,
   `details-go.tsx`). Next can only send a client component in an action's answer when THIS ROUTE's server files reach
   it: it builds the route's client manifest from the route's SERVER imports, and the ⚙ reaches the action only from the
   browser (`import()`), which records nothing. So on a real event the action answered 200 with every editor as an
   error ("Could not find the module … in the React Client Manifest") and Home fell to "Something on our end didn't
   work". This side-effect import puts the action, and so the editors it draws, in Home's server graph.
   🔒 `_components/the-settings-sheet-is-in-homes-graph.test.ts`. */
import './_components/open-event-settings';
import { openEventSettings } from './_components/open-event-settings';
import { headers } from 'next/headers';
import { OWN_READ, drawnInAnswerTo } from '@/lib/own-read';
import { toInviteNames } from '@/lib/guest-roster-view';
import { homeCoverFor } from '@/lib/home-cover.server';
import { DateChangeDoorway } from './_components/date-change-doorway';
import { PapicReadyNudge } from './_components/papic-ready-nudge';
import { SetnayanAiComebackOffer } from './_components/setnayan-ai-comeback-offer';
import { EventDashboard } from './_components/event-dashboard';
import { MiniTour } from '@/app/_components/mini-tour';
import { Spotlight } from '@/app/_components/spotlight';
import { HOST_PAGE_TOURS, HOST_PAGE_TOURS_AFTER } from '@/lib/host-page-tours';
import { SubmitButton } from '@/app/_components/submit-button';
import { canPlanNextYear } from '@/lib/event-recurrence';
import { papicIsOn } from '@/lib/event-answers';
import { planNextYearEvent } from '@/app/dashboard/(account)/create-event/actions';
import { withPickedDate } from '@/lib/event-anchor';
import { eventRowOnce, openDashboardEventRow } from '@/lib/event-row-once';
import { GiftMoments } from '@/app/_components/gift-moment/gift-moments';
import { FirstRunStepSeen } from '@/app/_components/first-run-beacon';
import { BuyDoor } from './_components/closed-controls';

export const dynamic = 'force-dynamic';

/*
  ─── THE BROWSER TAB SAID "FILIPINO WEDDING PLANNING + VERIFIED VENDORS" ───

  Every sibling surface names itself — "Guests · Setnayan", "Suite · Setnayan",
  "Editorial · Setnayan" — because each one exports a `metadata.title` and the
  root layout's template wraps it. This page, the one a person actually lands
  on, exported none, so it fell through to the marketing default. With several
  events open in tabs there was no way to tell which was which.

  🔒 READ THROUGH THE CALLER'S OWN SESSION, NOT THE ADMIN CLIENT.
  `generateMetadata` runs BEFORE the page body's membership check, so an admin
  read here would put an event's name in the tab title of anyone who guessed an
  id. Under RLS a stranger gets no row and the default title, which is exactly
  right.

  Fail-soft in both directions: no name, no row, or a refused read all fall
  back to the site default rather than rendering an id or an empty title.
*/

export async function generateMetadata({
  params,
}: {
  params: Promise<{ eventId: string }>;
}): Promise<Metadata> {
  try {
    const { eventId } = await params;
    // 🔑 Signed out (or a session the middleware could not refresh): the site's own title, and no read as anon.
    if (!(await hasLiveSessionCookie())) return {};
    const supabase = await createClient();
    // A refusal costs a browser-tab title and nothing else — the fallback
    // below is the site default, which is the right answer either way. Bound
    // and logged so it cannot hide a whole-table refusal that matters elsewhere.
    // The tab title is one column of the row the render reads anyway (lib/event-row-once.ts).
    openDashboardEventRow(supabase, eventId);
    const { data, error: titleError } = await eventRowOnce(supabase, eventId, 'display_name', () =>
      supabase.from('events').select('display_name').eq('event_id', eventId).maybeSingle(),
    );
    if (titleError) {
      logQueryError('EventHomeMetadata.title', titleError, { event_id: eventId }, 'graceful_degrade');
    }
    const name = ((data as { display_name?: string | null } | null)?.display_name ?? '').trim();
    return name ? { title: name } : {};
  } catch {
    return {};
  }
}

/**
 * /dashboard/[eventId] — the event Home.
 *
 * Owner directive 2026-07-10: the Home IS the dashboard. The couple's
 * journey-rail / decisions / around-your-event experience (formerly the
 * standalone `/progress` route) now renders here in place via
 * `<EventDashboard>`. The Home keeps ONLY the surfaces the dashboard doesn't
 * cover — the wedding-day takeover (iteration 0031 · DayOfModeGrid + prep CTA)
 * above it, and the cultural / set-date overlays injected between the bento and
 * the journey rail through EventDashboard's `slotAfterBento` slot:
 *   • SetDateNudge          — when no firm date is set
 *   • NikahEssentialsCard   — Muslim wedding track
 *   • Tea-ceremony tile     — Chinese (Tsinoy) wedding track
 *   • PapicReadyNudge       — once, until the first photo is shot (PR-G option B)
 *
 * `<EventDashboard>` owns the AI gate (real entitlement OR `?sai=preview` for
 * internal accounts) + all its own data loading; this shell forwards the Home
 * URL's `?sai` param straight through, so the preview override now works on
 * the Home URL.
 */

export default async function EventHomePage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  /** 📷 + the Papic card's answers (the Papic page is gone, 2026-10-26): a save's outcome, `?buy=1`, a purchase error. */
  searchParams?: Promise<
    {
      sai?: string;
      inspect?: string;
      sheet?: string;
      buy?: string;
      papic_pool_error?: string;
      /** ⚙ `?settings=1&row=…` — Home opens with its Event Settings sheet up (the ☰'s mark, "Change ›" to access). */
      settings?: string;
      row?: string;
      /** 🪪 `&person=<seat>` — the sheet lands on that person's row in People with access (a helper's "Ask the hosts"). */
      person?: string;
      /** 📅 `?date=find` — Home opens with the Date Finder up (the Countdown's door). */
      date?: string;
      host_removed?: string;
      invite_error?: string;
    } & PapicOutcomes
  >;
}) {
  const { eventId } = await params;
  const search = searchParams ? await searchParams : {};
  // 🔑 NO SESSION, NO READ (live fault 21 Nov, `GET events` 42501 as anon): the row below opens BEFORE the sign-in check,
  // beside the layout's own redirect, so a signed-out request — or a session the middleware could not refresh, left as
  // an emptied cookie — sent it as anon. The jar is asked first; no trip (`lib/session-cookie.server.ts`).
  if (!(await hasLiveSessionCookie())) redirect(loginRedirectPath(`/dashboard/${eventId}`));
  const supabase = await createClient();
  // 🗂 THE EVENT'S ROW, ONCE, AS THIS VIEWER (lib/event-row-once.ts) — opened before anything asks a
  // column of it: the layout's chrome, the needs, the tab title, Home's own row (`HOME_EVENT_COLUMNS`)
  // and the access window are each a few columns of it. The viewer's own client, under RLS.
  openDashboardEventRow(supabase, eventId);
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  // ☀ THE EVENT'S TODAY — ONE READER (`lib/event-today-read.server.ts`), the one My Home's "N need you" runs too.
  // The reads that need no event row start now: what this event needs, the asks that wait on the hosts (access · the
  // Mood Board · a date change), this person's "Do it tomorrow" records and what was finished today.
  const todayEarly = startEventTodayEarly(supabase, eventId, user.id);
  const homeNeedsRead = todayEarly.needs;

  // Lazy expiry sweeps at the top of the dashboard (no-cron architecture per
  // CLAUDE.md 2026-05-14 / PR #47). Fire-and-forget; failures never block the
  // render. Concierge expiry + non-Concierge subscription-SKU lapse, the
  // latter scoped to this event so the hot path stays fast.
  const adminClient = createAdminClient();
  void sweepExpiredConcierge(adminClient);
  void sweepLapsedSubscriptions(adminClient, { eventId });

  // Event row — lean select of exactly what the Home shell (day-of takeover + cultural / set-date overlays) reads,
  // with the defensive fallback-to-'*' for migration drift — the Today reader's own (`readEventTodayRow`).
  const eventRes = await readEventTodayRow(supabase, eventId);

  // 📅 ONE PICKED DATE IS THE DATE (owner 2026-10-08): an event created before
  // the write was fixed holds its one picked day in `date_candidates` with
  // `event_date` null — read it as the date, the way a new one is stored.
  const event = eventRes.data ? withPickedDate(eventRes.data) : null;
  if (!event) notFound();

  const isChineseEvent = isChineseWedding({
    ceremony_type: (event as { ceremony_type?: string | null }).ceremony_type ?? null,
    secondary_ceremony_type:
      (event as { secondary_ceremony_type?: string | null }).secondary_ceremony_type ?? null,
  });

  // ☀ EVERY READ BEHIND TODAY — the money, the guests, the plan, the Schedule, the suppliers, the Event Hub, the viewer's
  // membership, Papic, the Setnayan AI offer, the paid services — STARTED here by the one Today reader, after
  // `notFound()` above (its service-role reads never start for a caller who cannot read the row), and awaited below in
  // the one `Promise.all` (`todayReads.all`). My Home runs the very same reader for its "N need you".
  const todayReads = startEventTodayReads(todayEarly, { supabase, admin: adminClient, eventId, event, userId: user.id });

  // ─── EVERY READ BELOW STARTS AT ONCE ─────────────────────────────────────
  // 🔑 NONE OF THESE READS NEEDS ANOTHER ONE'S ANSWER, so none of them waits for
  // one. They used to run one after another — the Nikah guests, the finished-
  // event summary, the day-of grid, the Nikah officiant, the Papic viewer and
  // nudge, the Setnayan AI offer and the store-shell check, each waiting for the
  // last — and the event overview took ~1.4 s (measured on prod, 2026-09-29).
  // Each block below is STARTED here, as a promise, with its own graceful-
  // degrade exactly as it was, and they are all awaited together in the one
  // `Promise.all` under the one wait below. A read that needs an earlier answer
  // (the Papic nudge needs the viewer's membership; the AI offer needs the
  // paywall flag) chains INSIDE its own started promise, as it always did.
  // 🔒 THE EVENT ROW ABOVE STAYS FIRST. Every service-role read below is still
  // started only after `notFound()` has refused a caller who cannot read it.
  // ⚠ ADD A NEW READ AS ANOTHER STARTED PROMISE, NOT AS ANOTHER `await` IN THIS
  // RUN — one stray `await` puts a full database trip back in front of the page.



  // Day-of mode (iteration 0031): inside the day-of window, load the schedule
  // + seating + same-day data for the live grid that takes over above
  // the dashboard. Outside the window we render nothing extra and skip every
  // query.
  //
  // ⚠ This comment used to state the window as "T-1h..T+8h". That has been
  // wrong since 2026-08-05 — it is T-12h..T+36h (noon the day before → noon the
  // day after), and `dayof` additionally counts the `post` phase out to T+60h.
  // The bounds live in ONE place, lib/day-of-mode.ts; do not restate them here,
  // because a comment that drifts is how a second, disagreeing copy gets
  // written in the first place.
  /*
    ONE phase read, THREE consumers — the day-of takeover below, the
    finished-event summary added 2026-08-21, and (through the layout) the rail
    and the bottom bar. It used to be computed here as a bare `=== 'dayof'`
    boolean, which is fine right up until a second question needs asking of
    the same clock and gets its own copy of the arithmetic.
  */
  const lifecyclePhase = todayReads.phase;
  const dayOfActive = lifecyclePhase === 'dayof';

  /*
    ─── THE EVENT IS OVER: LEAD WITH WHAT HAPPENED, NOT WITH WHAT TO PLAN ───

    Owner, 2026-08-21: *"why can i still plan and build and create guest list
    as if it hasn't ended… show the summary of the overview, guest,
    marketplace, suite, and the editorial maker."*

    The After phase arrives EITHER when the host closes the day out from the
    wrap-up screen, OR automatically once the day-of window has fully passed —
    both already resolved by `getMenuLifecyclePhase`; no new boundary is
    invented here.

    ⚠ THE LOADER IS FAIL-SOFT AND IS NOT AWAITED ANYWHERE ELSE. Every count is
    `number | null`, null meaning NOT MEASURED, so a refused read costs the
    card its figure and nothing else.
  */
  const afterActive = lifecyclePhase === 'after';
  const afterSummaryRead: Promise<AfterSummary | null> = afterActive
    ? eventEntitlementClient(eventId)
        .then((ent) => loadAfterSummary(ent, eventId))
        .catch(() => null)
    : Promise.resolve(null);
  const dayOfRead = (async () => {
    let dayOfBlocks: Awaited<ReturnType<typeof fetchScheduleBlocks>> = [];
    let dayOfHeadTable: EventTableRow | null = null;
    let dayOfNearbyTables: EventTableRow[] = [];
    // A refused table read must not read as "no seat plan" — the card says it could not load.
    let dayOfTablesFailed = false;
    // 📶 For "Ready for no signal" (EV3): how many tables, and whether the run of show was READ — a refused schedule
    // read is `[]` below, and must not be drawn as "0 moments ✓".
    let dayOfTableCount = 0;
    let dayOfBlocksFailed = false;
    let dayOfSameDayVendors: SameDayVendor[] = [];
    // LIVE_WALL ownership for the day-of grid's photo-wall card. Same predicate
    // /wall/[eventId] gates on, so the card and the destination can never disagree.
    // Fails closed: any read error leaves this false and the card simply hides.
    let dayOfLiveWallActive = false;
    let dayOfBroadcast: BroadcastCardData | undefined;
    let dayOfSupplierUpdates: SupplierUpdateCardLine[] | null | undefined;
    let dayOfGuestMessages: DayRequestRow[] | null | undefined;
    if (dayOfActive) {
      // The schedule is read ONCE and shared: the grid shows it, and the P3
      // call-time count below derives from it, so that count waits on this
      // promise rather than on the whole day-of batch.
      const blocksRead = fetchScheduleBlocks(supabase, eventId).catch(() => {
        dayOfBlocksFailed = true;
        return [];
      });

      // LIVE_WALL — resolve ownership server-side so the client grid can hide the
      // card. Best-effort; a throw leaves it false. Started beside the three
      // reads below, never after them — it needs none of their answers.
      const liveWallRead = (async () => {
        try {
          return await eventSkuActive(await eventEntitlementClient(eventId), eventId, 'LIVE_WALL');
        } catch {
          return false;
        }
      })();

      // Coordinator P3 (flag-gated, default OFF): the broadcast card's data —
      // latest broadcasts (RLS-scoped; [] pre-migration), whether THIS viewer
      // may compose (couple / schedule-'edit' delegate), and — for composers
      // only — the derivable vendor call-time count + email availability that
      // drive the "Email call-times" button. Flag off → `dayOfBroadcast` stays
      // undefined and the card renders its pre-P3 stub exactly as today.
      const broadcastCardRead = (async (): Promise<BroadcastCardData | undefined> => {
        if (await isCoordinatorP3Enabled()) {
          try {
            const [broadcastRead, authority] = await Promise.all([
              fetchLatestBroadcasts(supabase, eventId, 3),
              resolveBroadcastAuthority(supabase, eventId, user.id),
            ]);
            const broadcastsMeasured = broadcastRead !== BROADCASTS_UNREADABLE;
            const broadcastItems = broadcastsMeasured ? broadcastRead : [];
            let callTimeCount = 0;
            let emailConfigured = false;
            if (authority.canSend) {
              const [rosMeta, vendorsRes, emailCfg, blocks] = await Promise.all([
                fetchBlockRosMeta(supabase, eventId),
                supabase
                  .from('event_vendors')
                  .select('vendor_id, vendor_name, contact_email')
                  .eq('event_id', eventId)
                  .is('archived_at', null),
                isEmailConfigured(),
                blocksRead,
              ]);
              const vendors = (vendorsRes.data ?? []) as CallTimeVendor[];
              callTimeCount = deriveVendorCallTimes(blocks, rosMeta, vendors).length;
              emailConfigured = emailCfg;
            }
            return {
              items: broadcastItems,
              senderRole: authority.role,
              callTimeCount,
              emailConfigured,
              broadcastsMeasured,
            };
          } catch (e) {
            // ⛔ A thrown read used to return `undefined`, which draws the pre-P3 stub —
            // "Coming soon · No broadcast yet" — on the event day, over a read that never
            // answered. Hand the live card an UNMEASURED read so it says it could not load.
            logQueryError('dashboard/day-of.broadcast', e);
            return { items: [], senderRole: null, callTimeCount: 0, emailConfigured: false, broadcastsMeasured: false };
          }
        }
        return undefined;
      })();

      // 📣 "From your suppliers" (cut 6, 2026-11-14) — what booked suppliers posted with Post an update. Read through the
      // couple's OWN session (RLS: the event side reads its event's stream), never the service role. Dark control → no
      // card (undefined); a refused read → null, so the card says it could not load instead of "No updates yet".
      const supplierUpdatesRead = (async (): Promise<SupplierUpdateCardLine[] | null | undefined> => {
        if (!(await isDataPrivacyControlActive('coordinator_requests_inbox'))) return undefined;
        const [rowsRes, namesRes] = await Promise.all([
          supabase
            .from('event_day_requests')
            .select('request_id, origin, kind, status, body, preset_key, author_user_id, author_vendor_profile_id, created_at')
            .eq('event_id', eventId)
            .eq('origin', 'vendor')
            .order('created_at', { ascending: false })
            .limit(8),
          supabase.from('event_vendors').select('linked_vendor_profile_id, vendor_name').eq('event_id', eventId).not('linked_vendor_profile_id', 'is', null),
        ]);
        if (rowsRes.error) {
          logQueryError('dashboard/day-of.supplier-updates', rowsRes.error);
          return null;
        }
        const names = new Map<string, string>();
        for (const v of (namesRes.data ?? []) as { linked_vendor_profile_id: string | null; vendor_name: string | null }[]) {
          if (v.linked_vendor_profile_id && v.vendor_name) names.set(v.linked_vendor_profile_id, v.vendor_name);
        }
        const tz = (event as { timezone?: string | null }).timezone ?? null;
        return supplierUpdatesForCouple((rowsRes.data ?? []) as DayRequestRow[], names).map((l) => ({ ...l, time: updateTimeLabel(l.at, tz) }));
      })().catch(() => null);

      // 💬 "Messages from guests" (owner, 9 Dec 2026: "Hosts get the list") — what guests sent with Message the
      // coordinator on the Event Hub: the guest lane, the same rows and the same Seen · Done as the coordinator's inbox.
      // Through the caller's OWN session: RLS admits the hosts and a coordinator who holds a seat
      // (current_couple_or_coordinator_event_ids, the restrictive event_day_requests_guest_lane_read) and no one else on
      // the event. Dark control → no card (undefined); a refused read → null, so the card says it could not load.
      const guestMessagesRead = (async (): Promise<DayRequestRow[] | null | undefined> => {
        if (!(await isDataPrivacyControlActive('coordinator_requests_inbox'))) return undefined;
        const { data, error } = await supabase
          .from('event_day_requests')
          .select('request_id, origin, kind, status, body, preset_key, author_user_id, author_vendor_profile_id, author_guest_id, author_guest_name, created_at')
          .eq('event_id', eventId)
          .eq('origin', 'guest')
          .order('created_at', { ascending: false })
          .limit(GUEST_MESSAGES_SHOWN);
        if (error) {
          logQueryError('dashboard/day-of.guest-messages', error);
          return null;
        }
        return (data ?? []) as DayRequestRow[];
      })().catch(() => null);

      const [blocksRes, tablesRes, sameDayRes, liveWallRes, broadcastRes, supplierUpdatesRes, guestMessagesRes] = await Promise.all([
        blocksRead,
        // 🪑 Each table under the name it SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts).
        measuredOr(fetchTables(supabase, eventId).then(async (t) => withDisplayNames(t, await readShownTableNames(supabase, eventId))), [] as EventTableRow[], (e) =>
          logQueryError('dashboard/day-of.tables', e),
        ),
        // Day-of "Get help" shortlist (Event Lifecycle Menu §4 / PR5) — verified
        // + paid vendors who opted into same-day work, nearest the venue first.
        // Best-effort: a query error just leaves the escalation-only floor.
        // 🧪 Scoped to the event's own side of the demo line (`lib/demo-scope.ts`).
        demoScopeFor(adminClient, eventId)
          .then((demoScope) =>
            findSameDayVendors(
              supabase,
              {
                lat: (event as { venue_latitude?: number | null }).venue_latitude ?? null,
                lng: (event as { venue_longitude?: number | null }).venue_longitude ?? null,
                region: (event as { region?: string | null }).region ?? null,
              },
              demoScope,
            ),
          )
          .catch(() => [] as SameDayVendor[]),
        liveWallRead,
        broadcastCardRead,
        supplierUpdatesRead,
        guestMessagesRead,
      ]);
      dayOfSupplierUpdates = supplierUpdatesRes;
      dayOfGuestMessages = guestMessagesRes;
      dayOfBlocks = blocksRes;
      dayOfSameDayVendors = sameDayRes;
      const tables = tablesRes.value;
      dayOfTablesFailed = !tablesRes.measured;
      dayOfTableCount = tables.length;
      // The canonical 2026-05-09 catalog replaces the variable-capacity 'head_table'
      // with three fixed family_head_12/14/16 variants. Day-of UI keeps surfacing
      // a single "head table" by picking the first family_head_* row found.
      dayOfHeadTable = tables.find((t) => t.table_type.startsWith('family_head_')) ?? null;
      dayOfNearbyTables = tables.filter((t) => t.table_id !== dayOfHeadTable?.table_id).slice(0, 6);
      dayOfLiveWallActive = liveWallRes;
      dayOfBroadcast = broadcastRes;
    }
    return {
      dayOfBlocks,
      dayOfHeadTable,
      dayOfNearbyTables,
      dayOfTablesFailed,
      dayOfTableCount,
      dayOfBlocksFailed,
      dayOfSameDayVendors,
      dayOfLiveWallActive,
      dayOfBroadcast,
      dayOfSupplierUpdates,
      dayOfGuestMessages,
    };
  })();

  // Recurrence (owner 2026-07-12): recurring types (birthday · anniversary ·
  // reunion · corporate) get a "plan next year" card that clones this event's
  // details forward into a fresh instance.
  const canRecur = canPlanNextYear((event.event_type as string | null) ?? null);



  // 🖼 The header's ground — started with the rest (2026-10-16). It was awaited on its own
  // AFTER the one wait below, so the first screen paid one more database trip than it had to.
  // Every path renders the first screen, so every path awaits it; a refusal still keeps
  // today's colour. 🔒 app/dashboard/[eventId]/the-home-second-reads-start-together.test.ts
  const homeCoverRead = startAhead(homeCoverFor(eventId).catch(() => null));
  // 👀 WHO'S HERE (owner 2026-10-29) — the guests viewing the Event Hub, ONE call (`event_hub_viewers`), started with
  // the rest. The team half needs no read: it is the layout's presence channel.
  const whosHereRead = startAhead(readHubViewers(supabase, eventId));
  // 🪪 THE LOGO TILE beside the names (owner 3 Dec 2026, "Your logo") — its columns are the render's ONE event row
  // (`DASHBOARD_ROW_CARRIES`), so it costs no request; a refused read draws no tile, never a wrong logo.
  const logoTileRead = startAhead(
    eventRowOnce(supabase, eventId, 'display_name, monogram_custom_svg, monogram_uploaded_svg, role_palette, logo_wanted', () =>
      supabase.from('events').select('display_name, monogram_custom_svg, monogram_uploaded_svg, role_palette, logo_wanted').eq('event_id', eventId).maybeSingle(),
    )
      .then(({ data, error }) => (error || !data ? null : logoTileFace(data as LogoTileRow)))
      .catch(() => null),
  );
  // "FOR <NAME>" under the name (owner 22 Oct 2026) — only when this event is for a subject the
  // VIEWER holds (their shop, a loved one; `readForTags` re-reads it under owner = viewer, on the
  // viewer's own client). A refusal is null: no line, never a guessed name.
  const homeForRead = startAhead(
    readForTags(supabase, user.id, [eventId])
      .then((tags) => tags.get(eventId) ?? null)
      .catch(() => null),
  );

  // ─── THE ONE WAIT ────────────────────────────────────────────────────────
  const [
    todayRaw,
    afterSummary,
    {
      dayOfBlocks,
      dayOfHeadTable,
      dayOfNearbyTables,
      dayOfTablesFailed,
      dayOfTableCount,
      dayOfBlocksFailed,
      dayOfSameDayVendors,
      dayOfLiveWallActive,
      dayOfBroadcast,
      dayOfSupplierUpdates,
      dayOfGuestMessages,
    },
    eventPlanHeld,
    planClosed,
  ] = await Promise.all([
    // ☀ Every read behind Today, from the one reader (`startEventTodayReads`).
    todayReads.all,
    afterSummaryRead,
    dayOfRead,
    // 🛒 The door on Today (Event services, owner 2026-11-23): the plan held, for its one row.
    readEventPlanHeld(eventId),
    // The hosts' to-do list belongs to no part: the database's own answer for whom it is closed (a helper every part is
    // Off for, a coordinator switched off, a supplier's seat). Asked for nobody who hosts.
    partIsClosed(eventId, 'papers'),
  ]);
  const { rows: guests, measured: guestsMeasured, stats: guestStats } = todayRaw.guests;
  const { nikahImamBooked } = todayRaw.nikah;
  const { canViewPapicCounts, viewerMemberType } = todayRaw.viewer;
  const { aiOffer, aiOfferSettings, paywallOn } = todayRaw.ai;
  const { storeShell, papicTile, apple: appleFacts } = todayRaw;
  const { guard: guardMoney } = todayRaw.money;
  const { iap } = todayRaw.iapGate;
  const needsProfile = todayRaw.profile;
  /*
    ☀ THE ONE COMPOSITION (`composeEventToday`): the Papic glance, the Next step (`pickHomeNext`, `HOME_NEXT_ORDER`),
    the numbers (`homeFacts` · `rosterStats`), the services row, the control row (`composeHomeControl`), the asks as
    Today rows (`eventTodayAsks`) and the one Today list (`buildEventToday`) — the very figures My Home's "N need you"
    reads, so the two can never disagree.
  */
  const {
    papicNow,
    papicNudgeVisible,
    aiOfferShown,
    homeNeeds,
    homeNext,
    homeRoster,
    facts,
    homeServiceRowAll,
    homeControl,
    todayRows,
    today: eventToday,
  } = composeEventToday(todayRaw);
  const papicSwitch = (event as { papic_on?: unknown }).papic_on;

  /*
    📷 PAPIC'S CARD LIVES IN MEMORIES (THE ONE BUILD, owner 8 Nov 2026: *"Papic + Thank You into Memories"*; supersedes
    2026-10-26 "THE PAPIC CARD LIVES ON HOME › TODAY"). Today draws no card. Where Memories draws it — the couple's, on
    the web, and in the app only where Apple sells (`memories/page.tsx`, the same gate) — Today's Papic row stands down
    too (one Papic, never two), and the event-day console's Papic line jumps to the card (`papicCardHref`). A
    coordinator keeps the shipped row, whose door is Memories.
  */
  const papicInMemories = canViewPapicCounts && viewerMemberType === 'couple' && (!storeShell || iap);
  /* 🧩 EVERY SERVICE AS A WIDGET (owner 2026-10-23): the couple's, on the web — the controls write as the couple, and
     the app keeps its own rows (Apple sells there). Each card streams in behind the row it replaces. */
  const serviceCards = viewerMemberType === 'couple' && !storeShell && !appleFacts;
  // 📷 Papic on the event day (owner 22 Oct 2026) — the console draws Your services' OWN Papic entry,
  // so the day and the plan Home can never say two things about one pool. None in the store shell.
  const dayPapicSvc = homeServiceRowAll.find((s) => s.key === 'papic');
  // 📅 The day the hosts chose; null while only a month or a year is picked (nothing is counted from its first day).
  const knownDay = knownEventDay(event.event_date as string | null, event.event_date_precision as string | null);
  // The cover's words — the ONE function the event layout also hands the loading screen.
  const homeFor = await homeForRead;
  const homeCover0 = homeCoverWords({
    event_type: (event.event_type as string | null) ?? null,
    event_date: (event.event_date as string | null) ?? null,
    event_date_precision: (event.event_date_precision as string | null) ?? null,
    display_name: (event as { display_name?: string | null }).display_name ?? null,
    for_tag: homeFor,
  });
  /* 🖼 The header wears the Event Hub's main background (owner 2026-10-07); a
     refused read keeps today's colour, never a broken Home. */
  const homeCover = await homeCoverRead;
  const logoTile = await logoTileRead;
  const whosHere = await whosHereRead;
  const whosHereCard = <HomeWhosHereCard eventId={eventId} initial={whosHere} hubEnabled={hubViewsEnabled()} />;
  // 🔑 What access asks wait — ONE read (the Today reader's), shared by the Today rows and the doorway below.
  const accessAsks = todayRaw.access;
  const appleThankYouEntry = ADD_ONS.find((a) => a.key === 'thank-you');
  const appleThankYouOffered = Boolean(
    appleFacts &&
      appleThankYouEntry &&
      appleThankYouEntry.status !== 'coming_soon' &&
      !isStoreShellHiddenAddon(appleThankYouEntry.key, iap) &&
      addOnOfferedForEvent(appleThankYouEntry, needsProfile, (event as { community_id?: string | null }).community_id ?? null),
  );
  /*
    ☀ THE TODAY ASKS — every prompt that waits on the hosts (owner 2026-10-29, verbatim: *"The popup for the access and
    other popups above the header can be presented better"*). They used to stack ABOVE the cover band; NOTHING renders
    above Home's cover now — the cover is the top of Home — and each is a line of the Today list under it
    (`HomeTodayItem`), in this order: what waits on the hosts first (access requests),
    then what is under way (a date change), then the event-day offer. Each self-hides and says a refused read. Held by
    `the-cover-is-the-top-of-home.test.ts`.
  */
  const { mood: moodAsks, dateChange, putOffs: todayPutOffs, done: todayDone, todayIso } = todayRaw;
  const todayAsks = (
    <>
      {/* Self-hiding: renders nothing unless someone is waiting on an answer (owner ruling 2026-07-27 — the host
          decides what to share). */}
      <AccessRequestsDoorway eventId={eventId} read={accessAsks} />
      {/* ✓ "Did you get everything from …?": a supplier marked the service complete and waits for the hosts' yes. */}
      <ReceiptsDoorway eventId={eventId} read={todayRaw.receipts} />
      {/* 🖼⏱ Suppliers' photos to approve, and the last 24 h of Mood Board changes by others with their Undo (owner
          2026-10-30, "THE OWNERS HAVE 24 HOURS TO UNDO"). One read; self-hiding; the database decides who sees which. */}
      <MoodBoardAsksDoorway eventId={eventId} read={moodAsks} />
      {/* 🗓 "Date change: n of N suppliers answered" — self-hiding: renders nothing unless the couple asked booked
          suppliers to move (owner 2026-10-01, the clashing-date flow). For a host only (`readDateChange`). */}
      <DateChangeDoorway eventId={eventId} read={dateChange} />
      {/* "EVENT DAY SOON" was rendering for a full day AFTER the celebration — its own window is T-3d..T+1d and it
          never asked whether the day had been and gone. It is TOLD, from the one resolver. */}
      <EventDayPrepCta eventId={eventId} eventDate={knownDay} finished={afterActive} />
    </>
  );
  /*
    ☀ BEFORE THE DAY THE SAME ASKS ARE ROWS OF HOME'S ONE LIST (owner 20 Nov 2026, drawing part C · 2): `todayRows` —
    worded by the Today reader from the very reads the doorways above take. After the day the doorways lead the page.
  */
  const homeFirstScreen = (
    <>
    {/* 🍎 The App Store net (lib/iap/native-store.ts): on Home — where the app
        lands — every unfinished Apple purchase is handed to our server. Only
        where the app sells through Apple; never on the Maker's first load. */}
    {appleFacts ? <AppStoreTransactions /> : null}
    <HomeFirstScreen
      eventId={eventId}
      cover={homeCover0}
      /* 🪪 The logo tile — the couple's and their helpers' Home; it opens "Your logo" (download · send to suppliers). */
      logo={viewerMemberType === 'couple' || viewerMemberType === 'coordinator' ? logoTile : null}
      todayList={{ asks: todayRows.asks, bodies: todayRows.bodies, putOffs: todayPutOffs, todayIso, inviteNames: toInviteNames(guests), done: todayDone, closed: planClosed }}
      scheduleClosed={todayRaw.closed.schedule}
      /* ☀ The one Today list — composed by the Today reader, the figure My Home's "N need you" shows. */
      today={eventToday}
      /* ⭐ YOUR PLAN, the band panel's last fact (owner 3 Dec 2026, "TODAY, PLANNED SIMPLY"): the plan held, from the very
         read the Event services door already takes (`readEventPlanHeld`, in the one wait) — "Free Event" with none
         paid. It opens the plan screen (Event services); in the iPhone app that same screen sells through Apple, and
         where Apple does not sell the plan is said with no door (the screen would only send them back here). */
      plan={{ held: eventPlanHeld, href: storeShell && !appleFacts ? null : routes.dashboard.eventServices(eventId) }}
      /* ⚙ Event Settings on the name strip — the couple's, who change the event's own facts (owner 2026-10-29). */
      eventSettings={viewerMemberType === 'couple'}
      /* 🪪 …and a helper's (a coordinator or limited helper — every non-host seat is a `coordinator` member): the same ⚙,
         whose sheet holds only "Your access", read-only (owner 2026-10-31). */
      helperSettings={viewerMemberType === 'coordinator'}
      dateFinderOpen={search.date === DATE_FINDER_VALUE}
      eventSettingsLink={{
        open: search.settings === '1',
        row: search.settings === '1' && isEventSettingsRow(search.row) ? search.row : null,
        // 🪪 A helper's "Ask the hosts" notice lands on that helper's row (a seat id — anything else is ignored).
        person: search.settings === '1' && isUuid(search.person) ? search.person : null,
        landed: search.settings === '1' ? { host_removed: search.host_removed, invite_error: search.invite_error } : null,
        // A fresh server render of Home (a save's redraw) re-reads the open sheet's rows once.
        // …but not a draw that only came along with the sheet's own read, or it would read itself for ever.
        renderKey: drawnInAnswerTo(await headers(), openEventSettings) ? OWN_READ : `${Date.now()}`,
        // 👪 A wedding or a christening: the line under "Event settings" names the parents.
        parents: eventNamesParents(resolveRoleSet(needsProfile.roleSetKey)),
      }}
      next={homeNext}
      control={homeControl}
      /* 📅 The event day's two rows (Go live · Open the video booth) come from the very service entries the Hub's Tools
         draw — on the day itself only (owner 1 Dec 2026, answer 5). */
      services={homeServiceRowAll}
      isDay={dayOfActive}
      /* 🍎 The iPhone app where Apple sells: its Apple rows stay on Today (App Review 3.1.1) — the web draws none. */
      papicLeft={papicNow.count}
      apple={
        appleFacts
          ? {
              // Papic credits are the couple's to buy, as on the web; its status is the row's own.
              // 🍎 ONE Papic: where the card is drawn (Memories — the couple, Apple selling) the row is not. A coordinator
              // keeps the row's status — the Papic page it opened is gone (2026-10-26), so it opens nothing.
              papic:
                canViewPapicCounts && !papicInMemories
                  ? {
                      status: papicNow.status,
                      buy: viewerMemberType === 'couple',
                      open: null,
                    }
                  : null,
              /* 🍎 THE THANK-YOU VIDEO — an Apple product here (owner 2026-10-23); App Review must find its door. Papic's
                 part, so it rides with the Papic row; offered as its catalogue entry is for this event. */
              thankYou: canViewPapicCounts && appleThankYouOffered
                ? {
                    status: appleFacts.thankYouOn === null ? '—' : appleFacts.thankYouOn ? 'On' : 'Not added',
                    owned: appleFacts.thankYouOn !== false,
                    open: thankYouVideoHref(eventId), // 🎬 R3: the maker is a Memories page
                  }
                : null,
              // A read that failed is "—" and offers nothing — never "Not on yet" over a refusal.
              liveWatch:
                appleFacts.liveActive === null || appleFacts.liveOwned === null
                  ? { status: '—', owned: true, askReady: false, goLive: null }
                  : {
                      /* 🍎 "On · bought on the web" / "On · bought in the app" — whichever side paid (frame 11). */
                      status: liveWatchHomeStatus({ active: appleFacts.liveActive, owned: appleFacts.liveOwned, where: appleFacts.liveWhere }),
                      owned: appleFacts.liveActive || appleFacts.liveOwned,
                      askReady: appleFacts.acked !== true,
                      /* 🍎 GO LIVE — the controller, which the app opens for an owned Live Watch (`IAP_OPENED_ROUTE`).
                         Only once it is ON, and only where the controller exists (the Live Watch switch). */
                      goLive: appleFacts.liveActive && liveStudioRoamEnabled() ? liveStudioControlPath(eventId) : null,
                    },
            }
          : null
      }
      ground={homeCover}
      needs={homeNeeds}
    />
    </>
  );

  // Home-injected overlays — the cultural / set-date cards that the dashboard
  // doesn't cover. Passed to <EventDashboard> as `slotAfterBento` so they land
  // between the At-a-glance bento and the journey rail.
  /* 🪜 The guided flow's "Round N · x of y · Continue" is no longer a tile
     here: it is first in `HOME_NEXT_ORDER`, so whenever it exists it IS the
     Next card on the first screen (📱 2026-10-01). */
  const overlays = (
    <>
      {/* Set-your-date nudge — date-as-output keeps onboarding's event_date NULL,
       *  but the couple still needs a clear, low-friction way to lock the date
       *  later so the date-gated public website lifecycle (Save-the-Date / Event
       *  / Editorial) can launch. Renders ONLY when no date is set; dismissible
       *  per-event; links to the existing /date-selection governed surface. */}
      {!event.event_date && homeNext.kind !== 'date' ? (
        <SetDateNudge eventId={eventId} eventType={event.event_type as string | null} />
      ) : null}

      {/* "Papic is ready" — Papic promotion PR-G option B (owner picked A + B on
       *  2026-07-30). Re-worded 25 Oct: it promised a free camera of its own, which
       *  does not exist (owner: "unlimited camera but papic credits is used") — see
       *  the component's header. Renders ONLY while nothing has been
       *  shot yet; dismissible per-event; the mini-tile in the bento is the
       *  permanent "where it stands" readout once shooting starts.
       *
       *  ⚠ IT WAITS ITS TURN BEHIND THE SET-DATE NUDGE (owner default, PR-G
       *  question 3). Two stacked bands in one slot read as clutter, and set-date
       *  goes first because the whole date-gated public-site lifecycle waits on
       *  it — so a date-less event is asked for the date, and meets Papic once
       *  that is settled. */}
      {/* 🍎 Not in the iPhone app: "Open Papic" goes to a refused page (lib/store-shell.ts). */}
      {event.event_date && papicNudgeVisible && homeNext.kind !== 'papic' && !storeShell ? (
        <PapicReadyNudge eventId={eventId} />
      ) : null}

      {/* Setnayan AI — the purchase pitch, in one of two states.
       *  • 'comeback': inside the host's one 24h window, at half this event's
       *    own sign-up saving (owner-locked 2026-08-30).
       *  • 'full': the window never opened or has lapsed — same card, list
       *    price, no countdown and no strike-through (owner 2026-08-31).
       *  Last in the sequence: the higher-priority nudges above it (set-date,
       *  Papic) ask for one thing at a time, and this is a purchase pitch, not
       *  a setup step. Absent entirely when the paywall is off or the event
       *  already owns AI. */}
      {aiOffer && aiOfferSettings && !storeShell ? (
        <BuyDoor>
        <SetnayanAiComebackOffer
          eventId={eventId}
          displayName={(event as { display_name?: string | null }).display_name ?? null}
          regularPhp={aiOffer.regularPhp}
          comebackPhp={aiOffer.kind === 'comeback' ? aiOffer.comebackPhp : undefined}
          expiresAtIso={
            aiOffer.kind === 'comeback' ? aiOffer.expiresAt.toISOString() : undefined
          }
          settings={aiOfferSettings}
        />
        </BuyDoor>
      ) : null}

      {/* Chinese (Tsinoy) tea-ceremony helper — a FREE, ceremony-gated tile.
       *  Renders only for Chinese weddings (primary OR secondary 'chinese' rite,
       *  per the locked overlay model · isChineseWedding). The tea ceremony
       *  (敬茶) is the signature moment; the tile links to the serving-order
       *  helper so couples prepare the groom's-side-then-bride's-side order with
       *  both families. Never routed through the paid add-ons catalog. */}
      {isChineseEvent ? (
        <Link
          href={`/dashboard/${eventId}/guests/tea-ceremony`}
          className="flex items-center gap-3 rounded-xl border border-terracotta/25 bg-terracotta/[0.04] px-4 py-3 transition-colors hover:border-terracotta/45 hover:bg-terracotta/[0.07]"
        >
          <span
            aria-hidden
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-terracotta/10 text-terracotta-700"
          >
            <Sparkles className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">
              Tea ceremony serving order
            </span>
            <span className="block text-xs text-ink/60">
              Plan who you serve first — groom&rsquo;s side, then bride&rsquo;s,
              in order of seniority.
            </span>
          </span>
          <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-ink/40" strokeWidth={2} />
        </Link>
      ) : null}

      {/* Plan next year — recurrence (owner-locked 2026-07-12). Recurring types
       *  clone this event's details forward into next year's fresh planning
       *  instance; the guest list starts fresh ("Details, not the guest list"). */}
      {canRecur ? (
        <SafeForm
          action={planNextYearEvent}
          notSaved={NOT_HEARD_BACK}
          className="flex flex-wrap items-center gap-3 rounded-xl border border-mulberry/25 bg-mulberry/[0.04] px-4 py-3"
        >
          <input type="hidden" name="event_id" value={eventId} />
          <span
            aria-hidden
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mulberry/10 text-mulberry"
          >
            <CalendarPlus className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span className="min-w-[12rem] flex-1">
            <span className="block text-sm font-semibold text-ink">
              Make it an annual tradition
            </span>
            <span className="block text-xs text-ink/60">
              Plan next year&rsquo;s event — we&rsquo;ll carry over the
              details and start you a fresh guest list.
            </span>
          </span>
          <SubmitButton
            className="shrink-0 rounded-full border border-mulberry/30 px-4 py-2 text-sm font-semibold text-mulberry transition hover:bg-mulberry/10"
            pendingLabel="Creating…"
          >
            Plan next year
          </SubmitButton>
        </SafeForm>
      ) : null}
    </>
  );

  // 📶 Ready for no signal (EV3): who runs the door (the desk's own gate — couple or coordinator — and a guest list this
  // viewer can actually read), and what is on this phone, each count only when READ.
  const doorCrew =
    (viewerMemberType === 'couple' || viewerMemberType === 'coordinator') && guestsMeasured && guests.length > 0;
  // A part that isn't shared with this person is not on the phone either: its line stays out, never "0".
  const notShared: Record<string, boolean> = { guests: todayRaw.closed.guests, seats: todayRaw.closed.seats, run: todayRaw.closed.schedule };
  const readyRows: ReadyRow[] = dayOfActive
    ? [
        { key: 'guests', label: 'Guest list', value: guestsMeasured ? formatCount(guests.length) : null, ok: guestsMeasured && guests.length > 0 },
        {
          key: 'seats',
          label: 'Seat plan',
          value: dayOfTablesFailed ? null : `${formatCount(dayOfTableCount)} table${dayOfTableCount === 1 ? '' : 's'}`,
          ok: !dayOfTablesFailed && dayOfTableCount > 0,
        },
        {
          key: 'run',
          label: 'Run of show',
          value: dayOfBlocksFailed ? null : `${formatCount(dayOfBlocks.length)} moment${dayOfBlocks.length === 1 ? '' : 's'}`,
          ok: !dayOfBlocksFailed && dayOfBlocks.length > 0,
        },
        ...(doorCrew ? [{ key: 'desk', label: 'Check-in desk', value: 'Ready', ok: true }] : []),
      ].filter((r) => !notShared[r.key])
    : [];

  const hasOverlays =
    !event.event_date || isChineseEvent || canRecur || Boolean(aiOffer) || papicNudgeVisible;

  return (
    /* 💾 What the host sees here is kept on the phone and shown at once on the
       next open, then refreshed (owner 2026-10-02, DECISION_LOG "LAST-SEEN DATA
       SHOWS INSTANTLY, THEN REFRESHES"). Money never is: the Paid / Still owing
       line, the Budget tile and payment rows carry `data-money` and every peso
       figure is masked (lib/last-seen). A refused guest read is not kept. */
    <LastSeenCapture page="home" fresh={guestsMeasured}>
      {/* 🧭 The event menu's first-visit tour (Stage D, owner 2026-09-29) —
          the five places, once, on Home; waits for the couple welcome. */}
      <MiniTour tourKey="customer_event_menu_v1" storeShell={storeShell} after="couple_welcome_v1" />
      {/* 🔦 The event day and Post Event spotlight — on Home once the day has come, after the planning
          journey (the layout's `host_spotlight_v1`), so two tours never stack. */}
      {dayOfActive || afterActive ? <Spotlight tourKey="host_day_spotlight_v1" after="host_spotlight_v1" /> : null}
      {/* 🧩 Home's services grow in place (owner 2026-10-23) — their first-visit spotlight, after the journey; only
          where the cards are drawn (the couple, on the web). No price in any step. */}
      {serviceCards && !(dayOfActive || afterActive) ? <Spotlight tourKey={HOST_PAGE_TOURS.home} after={HOST_PAGE_TOURS_AFTER} replay="page" /> : null}
      {/* 🖥 THE EVENT DAY AND AFTER, ON THE LARGE-SCREEN GRAMMAR (tablet/desktop lane 4, owner-approved D4 "Redo
          event-day/after Home", 2026-11-13). Below 701 every wrapper here is `display: contents`, so the phone draws the
          very same stack it always did, in the same order. From the couple dashboard's `tab:` line the two states are
          the WIDE column (`tab:max-w-5xl`), one stack with a gap; from `lg` the stack only GAINS a column — what is
          happening now on the left, its doors on the right — and the receded planning tools span both underneath.
          🔒 the-day-home-sits-in-the-system.test.ts */}
      {/* ☀ The day-of console and the after page draw no cover, so the Today asks lead them here; before the day they
          are lines of the Today list UNDER the cover (`todayAsks` above — nothing renders above Home's cover). */}
      {dayOfActive ? (
        <div data-home-day="on" className="contents tab:mx-auto tab:flex tab:w-full tab:max-w-5xl tab:flex-col tab:gap-4 lg:grid lg:grid-cols-2 lg:items-start">
          <div data-home-day-now="" className="contents tab:flex tab:min-w-0 tab:flex-col tab:gap-4">
            {/* ☑ TODAY LEADS THE DAY TOO (owner 1 Dec 2026, simpler event dashboard, drawing T4): the name strip, the
                number line and the one list — its asks are rows, and on the day Go live and Open the video booth are
                rows of it (answer 5), so the console no longer draws the asks as lines or Your services below. */}
            {homeFirstScreen}
            <AutoPreloadOnEventDay eventId={eventId} eventDate={knownDay} finished={afterActive} />
            {/* 📶 READY FOR NO SIGNAL — Home › Today, the event day only (EV3, owner 2026-10-28, DECISION_LOG "OFFLINE
                SAVING IS ALWAYS ON"). Every count is what this render READ: a refused read says "Couldn’t read", never ✓. */}
            <ReadyForNoSignal
              viewer={user.id}
              eventId={eventId}
              eventDate={knownDay}
              eventEndDate={(event as { event_end_date?: string | null }).event_end_date ?? null}
              checkin={doorCrew}
              host={viewerMemberType === 'couple'}
              rows={readyRows}
            />
            <DayOfModeGrid
              eventId={eventId}
              blocks={dayOfBlocks.map((b) => ({
                block_id: b.block_id,
                label: b.label,
                start_at: b.start_at,
                end_at: b.end_at,
                location: b.location,
                time_tba: b.time_tba === true,
              }))}
              run={
                todayReads.theDayOpen
                  ? markPartsBefore(blocksWithAClock(dayOfBlocks), knownDay).map((b) => ({
                      block_id: b.block_id,
                      label: b.label,
                      start_at: b.start_at,
                      end_at: b.end_at,
                      location: b.location,
                      run_state: b.run_state,
                      actual_start_at: b.actual_start_at,
                      sort_order: b.sort_order,
                      parent_block_id: b.parent_block_id,
                      before_event_day: b.before_event_day,
                    }))
                  : null
              }
              headTable={dayOfHeadTable}
              nearbyTables={dayOfNearbyTables}
              tablesFailed={dayOfTablesFailed}
              blocksFailed={dayOfBlocksFailed}
              sameDayVendors={dayOfSameDayVendors}
              // 🍎 A web-bought Live Photo Wall opens nothing in the iPhone app (3.1.3(b)).
              liveWallActive={dayOfLiveWallActive && !storeShell}
              broadcast={dayOfBroadcast}
              supplierUpdates={dayOfSupplierUpdates}
              guestMessages={dayOfGuestMessages}
              papic={
                <DayPapicRow
                  eventId={eventId}
                  face={dayPapicFace({
                    svc: dayPapicSvc,
                    papicOn: papicSwitch === undefined ? null : papicIsOn(papicSwitch),
                    permitted: canViewPapicCounts,
                    tile: papicTile,
                  })}
                  svc={dayPapicSvc}
                  left={papicNow.count}
                  cardHref={papicInMemories ? papicCardHref(eventId) : null}
                />
              }
            />
            {/* 👀 Who's here on the day — the team on the dashboard and the guests opening the Event Hub (owner 2026-10-29). */}
            {whosHereCard}
          </div>
          {/* Day-of takeover (council verdict Phase 6, owner sign-off #4). On the
           *  day itself the planning stack RECEDES: it is still one tap away, but
           *  it stops being the thing the page leads with. A couple opening this at
           *  the reception needs what is happening now — not "74% planned" and a
           *  reminder to book a caterer they are currently eating the food of.
           *
           *  Receded, NOT removed. A host who genuinely needs the vendor list on
           *  the day would otherwise be stranded, and the last hours before a
           *  ceremony are the worst possible moment to hide a phone number. */}
          <div data-home-day-doors="" className="contents tab:flex tab:min-w-0 tab:flex-col tab:gap-4">
            {/* 🍎 The live desk (/live) is the paid Live Photo Wall's page — refused in the iPhone app. */}
            {storeShell ? null : (
            <Link
              href={`/dashboard/${eventId}/live`}
              className="sn-tile sn-press flex items-center justify-between gap-3 text-left"
              data-tour="day-live"
            >
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold text-ink">
                  Open the live desk
                </span>
                <span className="mt-0.5 block text-[12.5px] text-ink/55">
                  Announcements, Memory lane and what is happening now.
                </span>
              </span>
              <ArrowRight aria-hidden className="h-4 w-4 flex-none text-ink/40" />
            </Link>
            )}

            {/* 🧾 Your services moved to Hub › Tools (owner 1 Dec 2026, answer 5); on the day Go live and Open the video
                booth are rows of the Today list above. */}
          </div>

          <details className="sn-tile lg:col-span-2">
            <summary className="cursor-pointer list-none text-[13.5px] font-semibold text-ink/70" data-tour="day-planning">
              Planning tools — still here if you need them
            </summary>
            <div className="mt-4 space-y-6">
              <EventDashboard
                eventId={eventId}
                saiPreviewParam={search.sai}
                inspectId={search.inspect}
                slotAfterBento={hasOverlays ? overlays : undefined}
                dayOfActive={dayOfActive}
                lifecyclePhase={lifecyclePhase}
                canViewPapicCounts={canViewPapicCounts}
                daysOut={facts.daysOut}
                daysToGo={facts.daysToGo}
                guestStats={facts.guestStats}
                guestReplies={{ noReply: homeRoster.none, toInvite: homeRoster.toInvite }}
                guardMoney={guardMoney}
              />
            </div>
          </details>
        </div>
      ) : afterActive && afterSummary ? (
        /*
          ─── AFTER THE DAY: THE SUMMARY LEADS, THE PLANNING STACK RECEDES ───

          Deliberately the SAME two-part shape as the day-of branch above —
          the thing that matters now on top, the planning tools one click
          below — because it is the same product move for a different reason,
          and a second, differently-shaped "receded" state is how two screens
          drift into disagreeing about what receding means.

          🔒 NOTHING IS TAKEN AWAY. A host still adding the cousin who turned
          up, or still settling a balance, opens the disclosure and has every
          tool exactly where it was. The rail keeps all its rows too.
        */
        <div data-home-day="after" className="contents tab:mx-auto tab:flex tab:w-full tab:max-w-5xl tab:flex-col tab:gap-4 lg:grid lg:grid-cols-2 lg:items-start">
          <div data-home-day-now="" className="contents tab:flex tab:min-w-0 tab:flex-col tab:gap-4">
            {todayAsks}
            {/* 🔔 Today's own top slot — the layout's stands down on Today (`event-notice-top.tsx`). No band here. */}
            <TodayNoticeTop className="mb-4 tab:mb-0" />
            <AutoPreloadOnEventDay eventId={eventId} eventDate={knownDay} finished={afterActive} />
            <FinishedEventSummary
              eventId={eventId}
              noun={eventNoun(event.event_type as string | null)}
              dateLabel={
                eventDateWords(event.event_date as string | null, event.event_date_precision as string | null) || null
              }
              slug={(event as { slug?: string | null }).slug ?? null}
              summary={afterSummary}
              toPay={todayRaw.money.now}
              storeShell={storeShell}
              guestsStillSee={pinHeldAfterTheDay(
                (event as { launch_mode?: string | null }).launch_mode,
                (event as { manual_phase?: string | null }).manual_phase,
                afterActive,
              )}
              pinDoor={<HubPickButton eventId={eventId} look="button" />}
            />
          </div>

          <div data-home-day-doors="" className="contents tab:flex tab:min-w-0 tab:flex-col tab:gap-4">
            {whosHereCard}

            {/* 🧾 Your services after the day — the summary's "Your services" card scrolls here (More left
                the bar, owner 22 Oct 2026). None in the store shell, exactly as on the first screen. */}
            {/* 📷 Papic's card is in Memories (2026-11-08) — where it is drawn there, its row stands down here. */}
            <YourServices
              eventId={eventId}
              services={homeServiceRowAll.filter((s) => !(papicInMemories && s.key === 'papic'))}
              papicLeft={papicNow.count}
              cards={serviceCards}
              eventServices={storeShell && !appleFacts ? null : eventServicesTodayLine(eventPlanHeld, papicNow.count)}
            />
          </div>

          <details className="sn-tile lg:col-span-2">
            <summary className="cursor-pointer list-none text-[13.5px] font-semibold text-ink/70">
              Planning tools — still here if you need them
            </summary>
            <div className="mt-4 space-y-6">
              <EventDashboard
                eventId={eventId}
                saiPreviewParam={search.sai}
                inspectId={search.inspect}
                slotAfterBento={hasOverlays ? overlays : undefined}
                dayOfActive={dayOfActive}
                lifecyclePhase={lifecyclePhase}
                canViewPapicCounts={canViewPapicCounts}
                daysOut={facts.daysOut}
                daysToGo={facts.daysToGo}
                guestStats={facts.guestStats}
                guestReplies={{ noReply: homeRoster.none, toInvite: homeRoster.toInvite }}
                guardMoney={guardMoney}
              />
            </div>
          </details>
        </div>
      ) : (
        /* 📱 THE FIRST SCREEN, AND NOTHING ELSE (owner 2026-10-02, DECISION_LOG
         *  "HOME IS THE FIRST SCREEN ONLY"; the control center, owner-approved
         *  2026-10-24): Today · the six widgets · your services. The whole
         *  `<EventDashboard>` is mounted only by the two receded views above
         *  (day-of · after the day) — never here. */
        <>
          {afterActive ? todayAsks : null}
          <AutoPreloadOnEventDay eventId={eventId} eventDate={knownDay} finished={afterActive} />
          {homeFirstScreen}
        </>
      )}
      {/* 🎁 A supplier's gift that reached this event: the tap-to-open moment, once per HOST (couple member), never a
          guest (owner 14 Nov 2026); an unclaimed one waits as a line at the page's top and in the bell. Asked after
          Home has drawn; it draws no box in the flow (a notice registration and a popup) — Home's own reads never grow for it. */}
      {viewerMemberType === 'couple' ? <GiftMoments url={`/api/unwrap?event=${eventId}`} /> : null}
      {/* 📶 R15 — with no signal, the Maker's doors (Home's cards and the menu row) grey out and say "Needs internet".
          It draws nothing (it only marks), so it sits last — never above the cover. */}
      <NeedsInternetGuard />
      {/* 👣 First-run step record (lib/first-run-steps.ts): once Home has drawn, a fire-and-forget beacon. It draws
          nothing, so it sits last — never above the cover. */}
      <FirstRunStepSeen step="event_home_seen" eventId={eventId} eventType={(event.event_type as string | null) ?? null} />
    </LastSeenCapture>
  );
}
