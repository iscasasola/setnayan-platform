import { knownEventDay } from '@/lib/event-date-words';
import { getSwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { LEFT_EVENT_PARAM } from '@/lib/leave-event';
import { LeftEventLine } from '@/app/dashboard/(launcher)/_components/left-event-line';
import { ownsAShop } from '@/lib/account-bar';
import { resolveHomeSeg } from '@/lib/home-segments';
import { readHomeHandle } from '@/lib/home-profile.server';
import { Unihome } from '@/app/dashboard/(launcher)/_components/unihome';
import { readUnihomeMemories, readUnihomePeople, readUnihomeShop } from '@/lib/unihome.server';
import {
  parseYoursShow,
  parseYoursSort,
  yoursForwardFor,
  yoursHref,
  type UnihomeCardMenu,
  type UnihomeEventCard,
  type UnihomeEvents,
  type YoursPhase,
  type YoursWorth,
  celebratedRecently,
} from '@/lib/unihome';
import { fetchGuestsByEventMeasured } from '@/lib/guests';
import { rosterStats } from '@/lib/guest-roster-view';
import { readEventTodayCount } from '@/lib/event-today-read.server';
import { memoriesKeptFromViewer } from '@/lib/memories-rules';
import { permissionsWithinWindow } from '@/lib/delegate-access-window';
import { storyGate } from '@/lib/story-opens-when-untold';
import type { ModeratorPermissions } from '@/lib/delegate-areas';
import { readWorthPlanning, worthPlanningDay } from '@/lib/worth-planning.server';
import type { SwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { PeopleSegment } from '@/app/dashboard/(account)/people/_components/people-segment';
import { MemoriesSegment } from '@/app/dashboard/(account)/library/_components/memories-segment';
import { daysToGo } from '@/lib/countdown-target';
import { redirect } from 'next/navigation';
import { Spotlight } from '@/app/_components/spotlight';
import { accountAutosurfaceEnabled } from '@/lib/account-autosurface-flag';
import { AutoSurfacedEvents } from '@/app/dashboard/(account)/_components/autosurfaced-events';
import { QuietScheduleRefresh } from '@/app/_components/offline-ready/quiet-schedule-refresh';
import { guestMePath } from '@/lib/offline-copy-addresses';
import { offlineSavingOpen } from '@/lib/offline-copies';
import { QUIET_MAX_COPIES, type QuietCopy } from '@/lib/quiet-schedule-refresh';
import { IncomingRequests } from '@/app/dashboard/(launcher)/_components/incoming-requests';
import { RateAfterEvent } from './_components/rate-after-event';
import { createClient } from '@/lib/supabase/server';
import { publicEventPath } from '@/lib/public-event-url';
import { routes } from '@/lib/routes';
import { getCurrentUser } from '@/lib/auth';
import { fetchUserEventsOrReconnect, userEventsReadRefused, type EventWithRole } from '@/lib/events';
import { rethrowIfSchemaBlip } from '@/lib/read-retry';
import {
  daysUntilEventDay,
  eventBoardHref,
  eventStance,
  planningCountOf,
  landingJumpTarget,
  manilaTodayISO,
  mergeBoardMemberships,
  splitEventBoard,
  splitPlanningShelves,
  boardFinished,
  type EventStance,
  lastDayOf,
} from '@/lib/event-board';
import { fetchUserRoleSummary } from '@/lib/roles';
import { logQueryError } from '@/lib/supabase/error-detect';
import { sceneCoverFor, type EventPosterFacts } from '@/lib/event-poster';
import { resolveEventPoster } from '@/lib/event-poster.server';
import { readEventCover } from '@/lib/discover-events';
import { createAdminClient } from '@/lib/supabase/admin';

/*
  ⚠ THE BADGE AND THE TWO LABEL HELPERS NOW COME FROM THE SHARED INDEX, and
  that direction is deliberate. The palette and this board must badge one event
  with one word and print one date the same way; keeping a private copy here is
  exactly how the two would start disagreeing about the same wedding. The date
  helper in particular is tz-safe by construction (`DECISION_LOG.md`
  2026-08-04 — "a date is not an instant"), and that is not worth having twice.
*/
import {
  eventTypeBadge,
  placeLabel,
  shortDate,
} from '@/app/_components/frontdoor/command-data';
import { getEventTypeVocab } from '@/lib/event-types-db';
import { eventTypePhotoSrc, eventTypeRepoPhotoSrc } from '@/app/dashboard/(account)/create-event/_components/event-types';
import { renderableImageSrc } from '@/lib/event-card-art';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { resolveHero } from '@/lib/event-hero';
import { resolveProfile } from '@/lib/event-type-profile';

export const metadata = {
  title: 'Home',
};

/**
 * 🏠 HOME — THE ACCOUNT'S ONE PAGE (owner 11 Nov 2026, "One profile page approve" — v3 of `one-profile-page`,
 * DECISION_LOG "HOME PAGE v3 APPROVED"), simpler since 2 Dec 2026 (drawing `prototypes/my_home_simpler_2026-12-02/`).
 * Plain `/dashboard` (and `?hub=1`) is the Yours list (`UnihomeHome`), whose landing rules live in `landHome`.
 * `?seg=events` and `?seg=shop` forward to that list (`yoursForwardFor`); `?seg=people` and `?seg=memories` are the
 * People / Memories pages, each with its own top. The old full Events board is gone.
 */
export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const sp = (await searchParams) ?? {};
  const one = (k: string): string | undefined => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  // 🔁 Q8 (simpler My Home, 2 Dec 2026): the old full Events board and the Shop section forward to the Yours list —
  // `?seg=events` → Show = All (`&putaway=1` → Put away), `?seg=shop` → Show = Shops. A `#finished` / `#worth-planning`
  // fragment rides the redirect and the list opens that view.
  const forward = one('seg') === 'events' && one('putaway') === '1' ? yoursHref({ show: 'putaway' }) : yoursForwardFor(one('seg'));
  if (forward) redirect(forward);
  const switcher = await getSwitcherData(user.id).catch(() => null);
  // The shop the section shows: the one you own, else the one you are on the team of (`ownsAShop` admits both — the
  // 21 Oct gate the Shop tab used). No shop to show = no Shop section, never a section that falls back to Events.
  const ownedShop = switcher?.context.shops.find((s) => s.owned) ?? switcher?.context.shops[0] ?? null;
  const ownsShop = switcher ? ownsAShop(switcher.context) && ownedShop !== null : false;
  const seg = resolveHomeSeg(one('seg'), { ownsShop });

  // 🏠 UNIHOME v5 (owner-approved 23 Nov 2026, DECISION_LOG "UNIHOME v5 APPROVED"): plain `/dashboard` — and
  // `?hub=1`, and any `?seg=` this account has no section for — is Home: the profile, the jump icons and every part on
  // one scroll. A section asked for by name (`?seg=events|people|shop|memories`) is that full page, exactly as before.
  if (one('seg') !== seg) {
    return (
      <UnihomeHome
        userId={user.id}
        email={user.email ?? ''}
        switcher={switcher}
        sp={{
          hub: one('hub'),
          request_declined: one('request_declined'),
          inviter_muted: one('inviter_muted'),
          request_error: one('request_error'),
          left_event: one(LEFT_EVENT_PARAM),
        }}
        initial={{ show: parseYoursShow(one('show')), sort: parseYoursSort(one('sort')), q: one('q') ?? '' }}
      />
    );
  }

  // 📄 PEOPLE AND MEMORIES ARE THEIR OWN PAGES (owner 2 Dec 2026, "yes to all 10" answer 8 — DECISION_LOG 2026-12-02
  // "MY HOME SIMPLER: YES TO ALL 10"; drawing `my_home_simpler_2026-12-02` frame 7): no profile head above them and no
  // Home sections in their picker — the bar's People and Memories tabs are the way between Home's pages. Each draws its
  // own top (your name · title · count · sliders · ⚙). Only these two reach here: `?seg=events` and `?seg=shop`
  // forwarded to the Yours list above, and every other `?seg=` is Home — so the old full Events board and the profile
  // head that wrapped the sections are gone (simpler My Home cleanup, 2 Dec 2026).
  if (seg === 'people') {
    return (
      <PeopleSegment
        searchParams={{
          error: one('error'),
          saved: one('saved'),
          removed: one('removed'),
          view: one('view'),
          person: one('person'),
          left: one('left'),
          archived: one('archived'),
          ask: one('ask'),
        }}
      />
    );
  }
  if (seg === 'memories') return <MemoriesSegment searchParams={{ tab: one('tab'), event: one('event') }} />;
  // Unreachable: `events` and `shop` forwarded above, and any other `?seg=` is Home. Home again, never a blank page.
  redirect('/dashboard');
}

/** The public page's address, as a person would type it — the host the app is served from (⚙ › Public page). */
function publicHost(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://setnayan.com').host.replace(/^www\./, '');
  } catch {
    return 'setnayan.com';
  }
}

/** How many rows get their own poster and photo read (live first); the rest wear their type's scene, read once. */
const YOURS_POSTER_READS = 24;
/** How many "Worth planning" days Show & sort lists. */
const YOURS_WORTH_ROWS = 3;

/**
 * 🏠 MY HOME, SIMPLER — Home's reads (owner-approved 2 Dec 2026, drawing `prototypes/my_home_simpler_2026-12-02/`).
 * ONE batched wait: the membership reads come first only because the landing rule needs them (`landHome`, the board's
 * own rules); every other read is STARTED before that and awaited in the one `Promise.all` after it. The rows use the
 * board's own readers and shelf rules (`mergeBoardMemberships` · `splitEventBoard` · `splitPlanningShelves` ·
 * `boardFinished` · `deriveEventView` · `planningPosters`), so a row on Home can never disagree with the event it opens.
 */
async function UnihomeHome({
  userId,
  email,
  switcher,
  sp,
  initial,
}: {
  userId: string;
  email: string;
  switcher: SwitcherData | null;
  sp: { hub?: string; request_declined?: string; inviter_muted?: string; request_error?: string; left_event?: string };
  initial: { show: ReturnType<typeof parseYoursShow>; sort: ReturnType<typeof parseYoursSort>; q: string };
}) {
  const supabase = await createClient();
  // Started now; awaited together below.
  const shopRead = readUnihomeShop(switcher, userId);
  const peopleRead = readUnihomePeople(userId);
  const worthRead = readWorthPlanning(userId).catch(() => null);
  const vocabRead = getEventTypeVocab().catch(() => []);
  // ⚙ My Home's @handle and Public page (frame 4). It stamps a just-made username seen, and the view says it once.
  const handleRead = readHomeHandle(userId).catch(() => null);

  const membership = (m: 'couple' | 'guest' | 'coordinator') =>
    fetchUserEventsOrReconnect(supabase, userId, m).catch((err: unknown) => {
      rethrowIfSchemaBlip(err);
      logQueryError(`Unihome (fetchUserEvents ${m} threw)`, err instanceof Error ? err : new Error(String(err)), { user_id: userId }, 'graceful_degrade');
      return [] as EventWithRole[];
    });
  const [organiserEvents, invitedEvents, helpingEvents, roles, refusedAny] = await Promise.all([
    membership('couple'),
    membership('guest'),
    membership('coordinator'),
    fetchUserRoleSummary(supabase, userId).catch(() => ({ hasVendorAccess: false, hasAdminAccess: false })),
    Promise.all((['couple', 'guest', 'coordinator'] as const).map((m) => userEventsReadRefused(supabase, userId, m).catch(() => true))).then((r) => r.some(Boolean)),
  ]);
  const todayISO = manilaTodayISO();
  const boardEvents = mergeBoardMemberships(organiserEvents, invitedEvents, helpingEvents);
  const active = organiserEvents.filter((e) => !e.archived);
  landHome({ sp, boardEvents, active, hasConsole: roles.hasVendorAccess || roles.hasAdminAccess, roles, todayISO });

  // ─── EVERY READ BELOW STARTS AT ONCE ─────────────────────────────────────
  // (The membership wait above is the only one before it: the landing rule needs it. `the-home-reads-at-once.test.ts`.)

  // The board's shelves, in its own order: today's on top, then soonest first (undated last); celebrated most recent
  // first; then put away.
  const { comingUp, finished } = splitEventBoard(boardEvents, todayISO);
  const { happeningNow, planning, putAway } = splitPlanningShelves(comingUp, finished, todayISO);
  const celebrated = boardFinished(finished);
  const ordered: Array<{ e: EventWithRole; phase: YoursPhase }> = [
    ...happeningNow.map((e) => ({ e, phase: 'today' as const })),
    ...planning.map((e) => ({ e, phase: 'ahead' as const })),
    ...celebrated.map((e) => ({ e, phase: 'celebrated' as const })),
    ...putAway.map((e) => ({ e, phase: 'putaway' as const })),
  ];
  const all = ordered.map((o) => o.e);
  const pictured = all.slice(0, YOURS_POSTER_READS);
  // The photo: the first event ahead you organise or help with (the view draws the same one, `Unihome`).
  const heroEvent =
    ordered.find((o) => (o.phase === 'today' || o.phase === 'ahead') && eventStance(o.e.member_type) !== 'invited')?.e ?? null;
  // Your photos (frame 6) is read only when nothing is ahead — it is the empty list's door, not a part of Home.
  const memoriesRead = happeningNow.length + planning.length === 0 ? readUnihomeMemories(userId) : Promise.resolve(null);

  // The rows' own reads — the board's: the hero photo, the poster, the guests' hub.
  const ownHeroRead = (async (): Promise<Map<string, string>> => {
    const out = new Map<string, string>();
    if (pictured.length === 0) return out;
    try {
      // Every id on this page is one of the person's own seats, so the board's extra facts are read on the server.
      const { data, error } = await createAdminClient()
        .from('events')
        .select('event_id, landing_page_hero_image_url')
        .in('event_id', pictured.map((e) => e.event_id))
        .not('landing_page_hero_image_url', 'is', null);
      if (error) {
        logQueryError('Unihome (hero SELECT)', error, { user_id: userId }, 'graceful_degrade');
        return out;
      }
      const rows = (data ?? []) as Array<{ event_id: string; landing_page_hero_image_url: string | null }>;
      const signed = await Promise.all(rows.map((r) => displayUrlForStoredAsset(resolveHero(r).photoRef).catch(() => null)));
      rows.forEach((r, i) => {
        const src = renderableImageSrc(signed[i]);
        if (src) out.set(r.event_id, src);
      });
    } catch {
      /* the type scene stands in */
    }
    return out;
  })();
  const posterRead = planningPosters(supabase, pictured, ownHeroRead, userId);
  // 👁 An invited row opens the Event Hub — only where guests can open it: a slug, and the page Public or Unlisted (the
  // board's rule, `hubUrlById`).
  const hubRead = (async (): Promise<Map<string, string>> => {
    const withSlug = all.filter((e) => e.slug && eventStance(e.member_type) === 'invited');
    if (withSlug.length === 0) return new Map();
    const { data, error } = await createAdminClient()
      .from('events')
      .select('event_id, landing_page_visibility')
      .in('event_id', withSlug.map((e) => e.event_id));
    if (error) {
      logQueryError('Unihome (hub visibility)', error, { user_id: userId }, 'graceful_degrade');
      return new Map();
    }
    const open = new Set(
      (data ?? [])
        .filter((r) => r.landing_page_visibility === 'public' || r.landing_page_visibility === 'unlisted')
        .map((r) => r.event_id as string),
    );
    return new Map(withSlug.filter((e) => open.has(e.event_id)).map((e) => [e.event_id, publicEventPath(e.slug as string)]));
  })().catch(() => new Map<string, string>());
  // 📋 The ⋯ menu's Memories row for a HELPER follows their Photos grant — the Memories page's own rule
  // (`memoriesKeptFromViewer`), asked of their live, accepted seats in one read. A refused read draws no Memories row:
  // showing less than they have is recoverable, a door that refuses is not.
  const helperIds = all.filter((e) => eventStance(e.member_type) === 'helper').map((e) => e.event_id);
  const helperGrantRead = (async (): Promise<Map<string, ModeratorPermissions | null>> => {
    if (helperIds.length === 0) return new Map();
    const { data, error } = await supabase
      .from('event_moderators')
      .select('event_id, permissions_json')
      .eq('user_id', userId)
      .in('event_id', helperIds)
      .not('accepted_at', 'is', null)
      .is('removed_at', null);
    if (error) {
      logQueryError('Unihome (helper grants)', error, { user_id: userId }, 'graceful_degrade');
      return new Map();
    }
    return new Map(
      ((data ?? []) as Array<{ event_id: string; permissions_json: ModeratorPermissions | null }>).map((r) => [r.event_id, r.permissions_json ?? null]),
    );
  })().catch(() => new Map<string, ModeratorPermissions | null>());
  // 👥 The photo's "N coming" — the Guests summary's own count (`rosterStats().yes` over the measured list), for the
  // organiser only. A read that did not measure is SAID ("Couldn't read guests"), never 0.
  const comingRead: Promise<number | 'unread' | null> =
    heroEvent && heroEvent.member_type === 'couple'
      ? fetchGuestsByEventMeasured(supabase, heroEvent.event_id)
          .then((r) => (r.measured ? rosterStats(r.rows).yes : ('unread' as const)))
          .catch(() => 'unread' as const)
      : Promise.resolve(null);

  // 🔢 Q4 "N need you" (simpler My Home) — each event AHEAD that you organise or help with, through the event's OWN
  // Today reader (`readEventTodayCount`, lib/event-today-read.server.ts — the one the event dashboard's Today list is
  // composed by), so the row and the dashboard it opens can never disagree. Invited rows and past events are not asked.
  // A read that failed is 'unread' ("Couldn't read Today"), never 0.
  const needYouRead: Promise<Map<string, number | 'unread'>> = Promise.all(
    ordered
      .filter((o) => (o.phase === 'today' || o.phase === 'ahead') && eventStance(o.e.member_type) !== 'invited')
      .map((o) =>
        readEventTodayCount(supabase, o.e.event_id, { userId })
          .catch((): 'unread' => 'unread')
          .then((n) => [o.e.event_id, n] as const),
      ),
  ).then((pairs) => new Map(pairs));

  // 🕯 The board's solemn types (a wake: `terminology.register === 'solemn'`) — their rows name the day and never
  // count down (owner 2026-12-26). One remembered profile read per type on the board; a failed read counts down as before.
  const solemnRead: Promise<ReadonlySet<string>> = Promise.all(
    [...new Set(ordered.map((o) => o.e.event_type || 'wedding'))].map((t) =>
      resolveProfile(t)
        .then((p) => (p.terminology.register === 'solemn' ? t : null))
        .catch(() => null),
    ),
  ).then((ts) => new Set(ts.filter((t): t is string => t !== null)));

  // ─── HOME'S ONE WAIT ─────────────────────────────────────────────────────
  const [shop, people, memories, worth, vocab, solemnTypes, ownHero, posters, hubs, helperGrants, coming, handle, needYou] = await Promise.all([
    shopRead,
    peopleRead,
    memoriesRead,
    worthRead,
    vocabRead,
    solemnRead,
    ownHeroRead,
    posterRead,
    hubRead,
    helperGrantRead,
    comingRead,
    handleRead,
    needYouRead,
  ]);
  const typeHero = new Map(vocab.map((t) => [t.key, eventTypePhotoSrc(t)]));

  /*
    📋 THE ROW'S ⋯ MENU (simpler My Home, frame 2): Event Hub · Chat · Memories · Publish Story · Put away. The Event Hub
    row is the hub ITSELF for anyone who runs the event — no Public/Unlisted gate, because a private hub admits its
    signed-in host; only an event with no address yet draws it disabled. "Open Dashboard" left the menu: the row is it.
  */
  const cardMenu = (e: EventWithRole, stance: EventStance): UnihomeCardMenu => {
    const organiser = stance === 'organiser';
    const memoriesOpen = organiser
      ? true
      : !memoriesKeptFromViewer({
          isCouple: false,
          delegatePermissions: permissionsWithinWindow(helperGrants.get(e.event_id) ?? null, {
            isCouple: false,
            eventDate: e.event_date,
            eventEndDate: e.event_end_date ?? null,
            precision: e.event_date_precision ?? null,
            now: new Date(),
          }),
        });
    return {
      hubHref: e.slug ? publicEventPath(e.slug) : null,
      chatHref: routes.dashboard.messages.index(e.event_id),
      memoriesHref: memoriesOpen ? routes.dashboard.memories(e.event_id) : null,
      story: organiser
        ? {
            href: routes.dashboard.story(e.event_id, 'publish'),
            open: storyGate({ event_date: e.event_date, event_date_precision: e.event_date_precision, event_end_date: e.event_end_date ?? null, archived: e.archived }).open,
          }
        : null,
      canPutAway: organiser,
      canDelete: organiser,
    };
  };

  const toCard = ({ e, phase }: { e: EventWithRole; phase: YoursPhase }): UnihomeEventCard => {
    const v = deriveEventView(e, null, phase === 'celebrated', solemnTypes.has(e.event_type || 'wedding'), todayISO);
    const stance = v.stance ?? 'invited';
    return {
      key: e.event_id,
      eventId: e.event_id,
      stance,
      kind: v.badge,
      title: e.display_name,
      when: v.dateMeta,
      day: v.dateLabel,
      countdown: v.countdown,
      daysLeft: v.daysLeft,
      facts: {
        key: e.event_id,
        title: e.display_name,
        stance,
        phase,
        dateISO: e.event_date?.slice(0, 10) ?? null,
        // 🎉 All keeps it for 30 days after its last day (`celebratedRecently`, owner 19 Dec 2026).
        recent: phase === 'celebrated' && celebratedRecently(lastDayOf(e), todayISO),
      },
      // 🔢 Q4 "N need you" = the event's OWN Today count (`readEventTodayCount`); absent from the map = not asked
      // (invited, past, put away) → null, nothing drawn.
      needYou: needYou.get(e.event_id) ?? null,
      coming: heroEvent && e.event_id === heroEvent.event_id ? coming : null,
      dashboardHref: stance === 'invited' ? null : v.href,
      hubUrl: hubs.get(e.event_id) ?? null,
      scene: {
        eventType: e.event_type,
        photoSrc: typeHero.get(e.event_type) ?? eventTypeRepoPhotoSrc(e.event_type),
        ownPhotoSrc: ownHero.get(e.event_id) ?? null,
        cover: sceneCoverFor(posters.get(e.event_id)),
      },
      archived: !!e.archived,
      menu: stance === 'invited' ? null : cardMenu(e, stance),
    };
  };

  const worthRows: YoursWorth[] | 'unread' =
    worth === null || (worth.readFailed && worth.moments.length === 0)
      ? 'unread'
      : worth.moments.slice(0, YOURS_WORTH_ROWS).map((m, i) => ({
          key: `${m.dateISO}:${m.label}:${i}`,
          label: m.label,
          day: worthPlanningDay(m.dateISO),
          href: m.createEventType ? `/dashboard/create-event?event_type=${encodeURIComponent(m.createEventType)}` : '/dashboard/create-event',
          celebrationISO: m.dateISO ?? null,
          forSelf: m.forSelf === true,
          age: m.age ?? null,
        }));
  const events: UnihomeEvents = {
    rows: ordered.map(toCard),
    counted: !refusedAny,
    planning: planningCountOf([...happeningNow, ...planning]),
    worth: worthRows,
  };
  const name = switcher?.displayName?.trim() || email.replace(/@.*$/, '') || 'You';

  // 🔕 QUIET SCHEDULE REFRESH (owner-approved 5 Nov, item 1) — Home re-renders, in the background, the saved "Your
  // schedule" copy (Event Hub › Me) of each event this account is INVITED to that is around its day (T-3 → the day
  // after). The worker keeps only copies this account already saved on Me; nothing is drawn here. It moved here from the
  // retired full board (simpler My Home, 2 Dec) — the ruling is about Home, not about the board.
  const quietNow = Date.now();
  const quietCopies: QuietCopy[] = invitedEvents
    .filter((e) => e.slug && offlineSavingOpen(knownEventDay(e.event_date, e.event_date_precision), quietNow, e.event_end_date ?? null))
    .flatMap((e) => {
      const path = guestMePath(e.slug as string);
      return path
        ? [{ eventKey: path.slice(1, path.indexOf('?')), eventDate: e.event_date ?? null, eventEndDate: e.event_end_date ?? null, path }]
        : [];
    })
    .slice(0, QUIET_MAX_COPIES);

  return (
    <>
      {quietCopies.length > 0 ? <QuietScheduleRefresh viewer={userId} copies={quietCopies} /> : null}
      {/* ⭐ Apple's rating sheet, once per finished event (1.1, lib/native-review.ts). The Finished shelf Home already
          built, in its own order (most recent first); a refused read mounts nothing, so it asks nothing. Renders
          nothing; inert outside a `SetnayanReview/1` build. */}
      {!refusedAny ? (
        <RateAfterEvent
          events={celebrated.map((e) => ({
            public_id: e.public_id,
            member_type: e.member_type,
            event_date: e.event_date ?? null,
            event_date_precision: e.event_date_precision ?? null,
            event_end_date: e.event_end_date ?? null,
            archived: e.archived ?? null,
          }))}
        />
      ) : null}
      <Spotlight tourKey="customer_account_bar_v2" after="host_spotlight_v1" replay="page" />
      <Unihome
        me={{ name }}
        switcher={switcher}
        handle={handle}
        publicAddress={publicHost()}
        events={events}
        shop={shop}
        people={people}
        memories={memories}
        initial={initial}
        incoming={
          <>
            {/* 🚪 "You left <event>." — once, after "Leave this event" on the Event Hub's Me (owner 3 Dec 2026). */}
            <LeftEventLine userId={userId} eventId={sp.left_event} />
            <IncomingRequests
              flash={sp.request_error === '1' ? 'error' : sp.inviter_muted === '1' ? 'muted' : sp.request_declined === '1' ? 'declined' : null}
            />
            {/* #7b (gap G5): events auto-surfaced to this account + a one-tap Leave. Flag-gated, so there is ZERO extra
                query while FEATURE_ACCOUNT_AUTOSURFACE is off (the default). It moved here from the retired full board
                (simpler My Home, 2 Dec 2026) — it surfaces events, so it lives with Yours. */}
            {accountAutosurfaceEnabled() ? <AutoSurfacedEvents userId={userId} /> : null}
          </>
        }
      />
    </>
  );
}

/**
 * 🧭 WHERE A VISIT TO HOME LANDS — the board's landing rules, moved out of the board unchanged when Home became
 * Unihome v5 (owner-approved 23 Nov 2026). Called by Home (plain `/dashboard`), never by the full board at
 * `?seg=events`, which a person only reaches by asking for it.
 */
function landHome({
  sp,
  boardEvents,
  active,
  hasConsole,
  roles,
  todayISO,
}: {
  sp: { hub?: string };
  boardEvents: EventWithRole[];
  active: EventWithRole[];
  hasConsole: boolean;
  roles: { hasVendorAccess: boolean };
  todayISO: string;
}): void {
  // Owner 2026-07-04: "keep the auto-jump, HUB REACHABLE." Only the first half
  // ever shipped. The jump fired for every single-event non-console user, and
  // the account switcher's Home button landed back here — which re-fired it. So
  // the hub was not reachable at all for the core persona: Alaala, People,
  // Samahan and the Creator's Lab did not exist for them, permanently, and that
  // is why "how do I find my samahan" had no good answer.
  //
  // 🔑 OWNER 2026-08-11, the ruling this implements: **"home board is for the
  // user's collection of events. On going and completed."** A COLLECTION is a
  // place you visit, not a place you are bounced out of — and it must hold the
  // wedding that already happened. Two consequences, both here:
  //
  //   1. The jump only fires while the one event is still UPCOMING. Once the day
  //      has passed the person is keeping, not planning, so they land on the
  //      collection. Without this a couple is sealed inside a finished wedding
  //      for the rest of their life on the platform.
  //   2. `?hub=1` always wins. The switcher's Home carries it, so Home means the
  //      board from anywhere — the "reachable" half of the 2026-07-04 ruling,
  //      finally.
  //
  // Deliberately NOT changed: the auto-jump itself. A couple mid-planning with
  // one wedding still wants to land in it, and reversing that would undo a
  // ruling the owner has never withdrawn.
  //
  // 🔑 OWNER 2026-09-19 — "shouldn't it let me pick which event first?" The
  // jump used to be decided from `active` (ORGANISER-only) while the board and
  // the rail's Events count read every membership, so a person who organises
  // one wedding and is the groom on another saw "Events 2" and was dropped into
  // one of them. The decision now reads the SAME set the board renders
  // (`boardEvents`): it jumps only when the whole board is exactly one card,
  // that card is their own, and it is still upcoming. See `landingJumpTarget`.
  const wantsHub = sp.hub === '1';
  const jumpTo = landingJumpTarget(boardEvents, todayISO);
  if (jumpTo && !hasConsole && !wantsHub) {
    redirect(`/dashboard/${jumpTo}`);
  }
  // 🚨 AND THIS ONE HAD NO HUB ESCAPE, so the board was unreachable for a whole
  // persona. `active` is the ORGANISER-only set, so a supplier or admin who
  // organises nothing was bounced to create-event — including one who had just
  // been INVITED to a client's wedding and now has a card waiting on this very
  // board. `?hub=1` (which the account switcher's Home carries) must win here for
  // the same reason it wins over the auto-jump above: Home means the board from
  // anywhere. The redirect itself is untouched for the person it was written for
  // — a console user with nothing at all still lands on create-event.
  if (active.length === 0 && hasConsole && !wantsHub && boardEvents.length === 0) {
    // 🔁 W1-B25 (walk 2, 16 Nov 2026) — NEVER `/dashboard/create-event` FROM HERE. Reached by a CLIENT navigation (the
    // supplier who had just opened a shop and signed in), that address is INTERCEPTED by `@modal/(.)create-event`,
    // which keeps THIS page as the background — and this page redirects again: a loop the browser stopped after 100
    // `history.replaceState` calls ("SecurityError … more than 100 times per 10 seconds", fault log, build afcef1e).
    // A console user with nothing goes to their OWN console instead — a supplier's shop, an admin's HQ — neither of
    // which this tree intercepts. Creating an event stays one tap away on the board's own add flow.
    redirect(roles.hasVendorAccess ? '/vendor-dashboard' : '/admin');
  }

}

/**
 * Shared per-event display derivation (badge · date/place meta · countdown ·
 * status) — the one source every Yours row reads, so a row can never disagree
 * with the event it opens.
 */
function deriveEventView(
  event: EventWithRole,
  pct: number | null,
  finished: boolean | undefined,
  /** 🕯 A solemn type (a wake) — the row names its day (the date line) and never counts down. */
  solemn: boolean,
  /** The SAME PH-local day string the shelf split used — see the note below. */
  todayISO: string,
) {
  const badge = eventTypeBadge(event.event_type);
  // 🔴 ONE CLOCK. This used `daysUntilEvent(event.event_date)`, which reduces
  // "now" with the SERVER's clock (UTC on Vercel) while the shelf reduced it in
  // Asia/Manila — so between Manila 00:00 and 08:00 they disagreed by a day and
  // the card read "Tomorrow" ON THE MORNING OF THE WEDDING. Measured under both
  // timezones; correct on a PH laptop, wrong in production. See
  // lib/event-board.daysUntilEventDay.
  // 📅 A month or a year is said as such and counts down to nothing (lib/event-date-words.ts).
  const day = knownEventDay(event.event_date, event.event_date_precision);
  const days = daysUntilEventDay(day, todayISO);
  const place = placeLabel(event);
  const dateLabel = shortDate(event.event_date, event.event_date_precision);
  // WHEN + WHERE on one line — the date leads, place trails. Never blank: an
  // event with neither reads "Date to be set" so the card is self-explanatory.
  const dateMeta =
    [dateLabel, place].filter(Boolean).join(' · ') || 'Date to be set';
  // WHAT'S NEXT — a plain-language countdown. Past dates fall through to the
  // finished / status branches.
  // 🔢 "N days to go" is the countdown's own rule (`daysToGo`, Manila — the
  // clock `todayISO` is in): whole days of real time left, never a day more.
  const left = days != null && days > 1 ? daysToGo(day, null, Date.now()) : null;
  const countdown =
    days == null
      ? null
      : solemn && days > 1
        ? null
      : days > 1
        ? left?.kind === 'days'
          ? `${left.days} ${left.days === 1 ? 'day' : 'days'} to go`
          : null
        : days === 1
          ? 'Tomorrow'
          : days === 0
            ? 'Happening today'
            : null;
  // WHICH SIDE OF THIS EVENT THE VIEWER IS ON — the thing that decides where the
  // card can send them. NULL for a member_type this board does not carry
  // (vendor), which `splitEventBoard` has already filtered out.
  const stance = eventStance(event.member_type);
  const invited = stance === 'invited';
  // WHERE THIS CARD GOES — derived HERE, once, so the destination, the status
  // line and the reason-it-cannot-be-opened can never disagree with each other.
  const href = eventBoardHref(event);

  // 🚨 WHY THIS IS NOT A `status` BRANCH. It was one, and the branch order was
  // the bug: `finished` was tested BEFORE `invited`, so an invited event whose
  // day had passed always read 'Celebrated' and the sentence written to explain
  // an unopenable card was UNREACHABLE on the Finished shelf. Prod's one past
  // event is also its one slug-less event and already carries a live join token,
  // so one scan away a real person had a card that lifted, squashed, opened
  // nothing and said nothing about why.
  //
  // The reason is now tied to the ACTUAL CONDITION — no destination — instead of
  // being re-derived from a chain of stances. A card with nowhere to go says so
  // on every shelf, in every composition, whatever else is true about it.
  const closedReason =
    href === null && invited ? 'The host hasn’t opened their page yet' : null;

  // An INVITED event has no plan to be underway and no tasks to be behind on —
  // "Planning underway" would be describing somebody else's work.
  const status = finished
    ? 'Celebrated'
    : invited
      ? (countdown ?? 'You’re on the guest list')
      : stance === 'helper'
        ? // The plan's progress is read for the organiser's own events only, so
          // a helper card has no measured basis for "underway" or "just
          // getting started" — it says where they stand instead.
          (countdown ?? 'You’re on the hosts’ team')
        : (countdown ?? (pct != null ? 'Planning underway' : 'Just getting started'));
  // ⚠ `plannedLabel` ("N% planned") LIVED HERE AND IS GONE (2026-08-24). It
  // printed the same number the ring already shows an inch away — the exact
  // D-6 defect W1-A removed from the event dashboard, fixed there and not
  // here. The ring is now the ONE place the figure prints (with an sr-only
  // "planned" so a screen reader still hears what the number is), and the
  // sub-line slot carries words that say something the ring cannot.
  //
  // A FINISHED celebration gets no score at all — the day happened, and "0%
  // planned" on a celebrated day tells the person they planned none of it
  // (observed live 2026-08-24, "Movie Night · Celebrated · 0% planned"). What
  // it shows instead is the one sentence that is true of every kept
  // celebration, in the shelf's own words: it is kept, not graded.
  const keptNote = finished ? 'Kept for good' : null;
  // 🏠 My Home's quiet row and photo read the countdown's own FIGURE ("16 days", "10 · days") — the same `daysToGo`
  // number the words above print, never a second count. 0 = the day itself; null = no date ahead.
  const daysLeft = days == null || days < 0 ? null : days > 1 ? (left?.kind === 'days' ? left.days : null) : days;
  return {
    badge,
    dateLabel,
    place,
    dateMeta,
    countdown,
    daysLeft,
    status,
    keptNote,
    stance,
    href,
    closedReason,
  };
}

/**
 * The rows' posters — the scene band of every Yours row (`sceneCoverFor`) — each from `resolveEventPoster`
 * (lib/event-poster.server.ts), the ONE resolver that reads an event's hero
 * the way the Event Hub does (owner: "hero widget applies to save the date,
 * invitation, on the day and the thumbnail poster").
 *
 * This only gathers what the board does not already hold: the couple's saved
 * `invite_theme` and their Save-the-Date background (`std_background`), one
 * read for the page. Both are needed for the card to wear the event's cover —
 * without the background a Pro event drew as plain paper (owner 2026-09-29:
 * "did not adjust to the event cover"). A refused read costs only the cover —
 * decoration, never a word — so it falls to House, logged. A card whose words
 * cannot be resolved gets no poster and keeps the glass cover.
 *
 * `ownHeroById` arrives as the still-running hero read, so this read of the
 * saved theme runs BESIDE it instead of after it; only the resolve waits for
 * both.
 */
async function planningPosters(
  supabase: Awaited<ReturnType<typeof createClient>>,
  events: readonly EventWithRole[],
  ownHeroByIdRead: Promise<ReadonlyMap<string, string>>,
  userId: string,
): Promise<Map<string, EventPosterFacts>> {
  const out = new Map<string, EventPosterFacts>();
  if (events.length === 0) return out;
  const saved = new Map<string, { invite_theme: string | null; std_background: unknown; role_palette: unknown }>();
  const savedRead = (async () => {
    try {
      const { data, error } = await createAdminClient()
        .from('events')
        .select('event_id, invite_theme, std_background, role_palette')
        .in(
          'event_id',
          events.map((e) => e.event_id),
        );
      if (error) {
        logQueryError('Launcher (events.invite_theme SELECT)', error, { user_id: userId }, 'graceful_degrade');
      } else {
        for (const r of (data ?? []) as Array<{ event_id: string; invite_theme: string | null; std_background: unknown; role_palette: unknown }>) {
          saved.set(r.event_id, { invite_theme: r.invite_theme, std_background: r.std_background, role_palette: r.role_palette });
        }
      }
    } catch (caught) {
      logQueryError(
        'Launcher (invite theme read threw)',
        caught instanceof Error ? caught : new Error(String(caught)),
        { user_id: userId },
        'graceful_degrade',
      );
    }
  })();
  const [, ownHeroById] = await Promise.all([savedRead, ownHeroByIdRead]);
  await Promise.all(
    events.map(async (e) => {
      const poster = await resolveEventPoster(
        {
          ...e,
          invite_theme: saved.get(e.event_id)?.invite_theme ?? null,
          std_background: saved.get(e.event_id)?.std_background ?? null,
          role_palette: saved.get(e.event_id)?.role_palette ?? null,
        },
        ownHeroById.get(e.event_id) ?? null,
      );
      if (!poster) return;
      /*
        🎨 A THEME COVER ASKS DISCOVER'S ONE QUESTION (owner 2026-11-12: *"the event icons are not
        similar?"*). Where the couple chose their own background colour or ombré, their Event Hub draws
        NO theme loop, and Discover already drew the paper card in their colours. Home kept the theme's
        dark ground with the paper's default ink — dark words on dark. So a `theme` poster (only those:
        no extra read for any other) is dressed by `readEventCover`, the same resolver Discover and the
        event's own Home header ask; when that answers paper, the card is that paper, in their colours.
        A refused read keeps today's poster.
      */
      if (poster.kind === 'theme') {
        const dressed = await readEventCover(createAdminClient(), e.event_id).catch(() => null);
        if (dressed && !dressed.scene && dressed.paper) {
          out.set(e.event_id, { ...dressed.paper.poster, paperGround: dressed.paper.ground });
          return;
        }
      }
      out.set(e.event_id, poster);
    }),
  );
  return out;
}
