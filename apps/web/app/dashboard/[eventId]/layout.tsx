import { notFound, redirect } from 'next/navigation';
import { EventPanelDoors } from './_components/event-panel-doors';
import { NoticeSlot } from '@/app/_components/notices/notices';
import { EventNoticeTop } from './_components/event-notice-top';
import { COORDINATOR_SEAT_ROLE } from '@/lib/events-you-run';
import { CoordinatingLine } from './_components/coordinating-line';
import { applyDelegateAccessWindow } from '@/lib/delegate-access-window.server';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sweepGuardNotifications } from '@/lib/setnayan-ai-notify';
import { maybeRunPushSchedule } from '@/lib/push-schedule.server';
import { eventClockOf } from '@/lib/event-clock.server';
import { eventMenuGates } from '@/lib/event-menu-gates';
import { resolveProfile, surfaceEnabled } from '@/lib/event-type-profile';
import { isReferralProgramEnabled } from '@/lib/platform-settings';
import { getCurrentUser, loginRedirectPath } from '@/lib/auth';
import { eventBoardHref } from '@/lib/event-board';
import { supplierClientPageFor } from '@/lib/supplier-event-landing.server';
import { fetchUserEventsOrReconnect } from '@/lib/events';
import { isTransientReadError, rethrowIfSchemaBlip, schemaBlipError, withSchemaRetry } from '@/lib/read-retry';
import { eventMemberTypeOnce } from '@/lib/event-membership-once';
import { eventRowOnce, openDashboardEventRow } from '@/lib/event-row-once';
import { getDashboardShell } from '@/lib/dashboard-shell';
import { countUnreadMessages } from '@/lib/chat';
import { countGuestsByEvent } from '@/lib/guests';
import { getLocale, makeT } from '@/lib/i18n';
import { logQueryError } from '@/lib/supabase/error-detect';
import { placeWhoFromSwitcher } from '@/lib/notification-place';
import { UnreadBellBadge } from '@/app/_components/unread-bell-badge';
import { UnreadMessagesBadge } from '@/app/_components/unread-messages-badge';
import { AppRailShell } from '@/app/_components/frontdoor/app-rail-shell';
// 🪪 The guest card's own rules (rise, head, side dot, missing colour) — every event page can open the card.
import './guests/_components/guest-card.css';
// The moving lock on Guests settings (`components/lock-move-icon.tsx`).
import '@/components/lock-move-icon.css';
// 🌐 Today in the website's look (owner 23 Nov 2026, v5 drawing) — scoped to Today's one section.
import './_components/today-website.css';
// 🎨 The Event Hub themes' page blocks (the 23 Nov redraw) — worn by the Maker's canvas, its Look sample and its theme set.
import '@/app/hub-themes.css';
// 🎬 The Maker's Look › Theme set — its arrival and swap (`maker-theme-set.tsx`); never in globals.css.
import './launch/_components/maker-theme-set.css';
import { railToolsSignedIn } from '@/lib/studio-rail';
import type { EventStudioRow } from '@/lib/customer-menu';
import { eventRailSubRows } from '@/lib/rail-sub-rows-event';
import { EventRailContext } from './_components/event-rail-context';
import { resolveEventMonogramSvg } from '@/lib/monogram-svg-safe';
import { logoPlaysFor } from '@/lib/logo-plays.server';
import {
  eventRailMatchRows,
  type EventRailInputs,
} from './_components/event-rail-match-rows';
import { EventPinnedRow } from './_components/event-pinned-row';
import { eventPinTable } from './_components/event-pin-places';
import { CustomerBottomNav } from './_components/customer-bottom-nav';
import { BottomDock } from '@/app/_components/nav/bottom-nav';
import { isStoreShellRequest } from '@/lib/request-platform';
import { getNavSlotMap } from '@/lib/nav-registry';
import { AccountSwitcher } from '@/app/_components/account-switcher/account-switcher';
import { getSwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import type { SwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { PromoFreeWindowBanner } from '@/app/_components/promo-free-window-banner';
import { CohostWelcome, cohostWelcomeNotice } from './_components/cohost-welcome';
import { EveryPartOffLine, OpenedPartsLine, SwitchedOffLine, ViewOnlyLine } from './_components/view-only-line';
import { SeatMayChangeProvider } from './_components/closed-controls';
import { openedParts, type SupplierSeatKind } from '@/lib/supplier-seat';
import { readSupplierSeats } from '@/lib/supplier-seat.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { DELEGATE_AREAS, coordinatorSwitchedOff, everyPartIsSavedOff, resolveAreaLevel, type DelegateArea, type ModeratorPermissions } from '@/lib/delegate-areas';
import { resolveRailAccount } from '@/app/_components/frontdoor/rail-data';
import { resolveCommandItems } from '@/app/_components/frontdoor/command-data';
import { AppPreload } from '@/app/_components/app-preload';
import { LastSeenScope } from '@/app/_components/last-seen/last-seen-scope';
import { HomeCoverWordsProvider } from './_components/home-loading-cover';
import { homeCoverWords } from '@/lib/home-cover-words';
import { withPickedDate } from '@/lib/event-anchor';
import { appPreloadPlan } from '@/lib/app-preload-sets';
import { EventTeamPresence } from './_components/event-team-presence';
import { firstName, teamPresenceEnabled, teamRoleWord, type TeamRole } from '@/lib/whos-here';
import { seatIsFullCohost } from '@/lib/guest-access';
import { PapicSender } from '@/app/papic/_components/papic-sender';
import { ViewAsBar } from '@/app/admin/_components/view-as-bar';
import { isSupportSeat, supportSeatStillOpen } from '@/lib/admin-help/view-as';
import { expireSupportSeat } from '@/lib/admin-help/view-as.server';

/** The layout's own columns of the event row — every one is carried by `DASHBOARD_ROW_CARRIES`. */
const LAYOUT_EVENT_COLUMNS =
  'event_id, public_id, display_name, event_date, event_date_precision, archived, event_type, slug, monogram_text, monogram_color, monogram_frame_key, monogram_font_key, monogram_style, monogram_custom_svg, monogram_uploaded_svg, cleared_at, timezone, event_end_date, community_id, date_candidates';

type Props = {
  children: React.ReactNode;
  /** 🗂 A page behind a tab, opened ON TOP of the tab it was tapped from — `@panel/(.)…` (`lib/event-panels.ts`).
   *  Null when nothing is open; a hard load of the address draws the whole page in `children`. */
  panel: React.ReactNode;
  params: Promise<{ eventId: string }>;
};

/**
 * Event-scoped customer layout — under the ONE shell.
 *
 * STRUCTURE: `<AppRailShell>` owns the desktop split — the SAME rail a
 * signed-in person saw on their events board, with the event's own menu
 * PUSHED IN below their rows through `railContext`. It also owns the sticky
 * top bar, into which this layout hands its own utility cluster through
 * `topBarSlot`. Below 1024 the shell paints nothing at all and
 * `<CustomerBottomNav>` is the whole navigation, exactly as before — the
 * phone's bottom-bar grammar is locked.
 *
 * ── WHAT WENT, AND WHERE ITS JOB WENT ─────────────────────────────────────
 * `<SidebarShell>` + `<CustomerSidebar>` + `<DoorwaySidebarHeader>` are no
 * longer mounted here, and from 2026-08-15 the shell does not exist at all.
 * It shed its jobs over four slices and each was re-homed, never assumed:
 *
 *   · THE DESKTOP `<aside>` → the shared rail (slice 1, 2026-08-13).
 *   · THE STICKY HIDE-ON-SCROLL BAR → the shared bar (slice 4, 2026-08-14),
 *     which carries the same owner-locked rule (2026-06-15) for all five
 *     signed-in trees at once.
 *   · THE ACCOUNT MENU ON DESKTOP → the top bar's `<AccountSwitcher>`, now at
 *     EVERY width. 🔒 It is this surface's only route to sign-out / profile /
 *     Setnayan AI, so the `lg:hidden` it used to carry would have stranded all
 *     three the moment the sidebar plaque stopped rendering.
 *     `one-shell-event-rail.test.ts` fails if that class returns.
 *   · `.sn-ambient`, `.sn-vt-page` AND THE `<main>` LANDMARK → the content
 *     wrapper below. See the long note at the JSX; all three are silent
 *     failures, and one of them only shows on a phone.
 *
 * ⚠ NOT re-homed, because it did not need to be: the collapse key
 * (`setnayan.nav.sidebar.collapsed`), `--sidebar-width` and the `.sn-sidebar`
 * glass fork all belonged to the panel that is gone. The rail has its own
 * width behaviour (a 72px icon strip between 1024 and 1280) and its own rows.
 *
 * AUTHORIZATION + DATA FETCHING are untouched by any of that — see the
 * in-flow comments at the membership check + the 5th-hotfix Promise. Every
 * shell slice has been chrome only; no server-side semantics changed.
 */
export default async function EventLayout({ children, panel, params }: Props) {
  const { eventId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(loginRedirectPath(`/dashboard/${eventId}`));
  const supabase = await createClient();

  /*
    ⚡ THE VIEWER'S OWN CHROME READS START BEFORE THE GATE (walkthrough 28 Nov 2026: event home ~1.2 s to first byte).
    None of these names THIS event — the bell, the account switcher, the unread-message count, the locale, the rail's
    account and search index, the referral toggle, the nav registry, the store-shell check are all the signed-in
    person's own (or platform-wide) answers, the same on every event they open. They used to start only AFTER the
    membership trip below, so that trip and theirs ran one after the other; now they run beside it. A non-member learns
    nothing from them (they are read for the viewer, and the 404 below still ends the render before any is drawn).
    🔒 EVERY READ THAT NAMES THIS EVENT — its row, the guest count, the co-host notice, the logo gate — still starts
    only after the gate refuses a non-member (`the-notice-follows-the-payer.test.ts` pins the event row's order).
    Each keeps its own graceful-degrade exactly as it was; the ones with none get a `.catch` marker only so a refused
    read left behind by `notFound()` is never an unhandled rejection — the one wait below still sees the rejection.
  */
  const minimalSwitcherFallback: SwitcherData = {
    userId: user.id,
    displayName: null,
    email: user.email ?? '',
    isAnonymous: !!user.is_anonymous,
    photoUrl: null,
    events: [],
    // This literal exists BECAUSE a read failed — it measured nothing, and
    // saying so is what stops the library reporting that you host no events.
    eventsMeasured: false,
    accountMeasured: false,
    context: { hasVendor: false, vendorName: null, isAdmin: false, canOpenShop: false, shops: [] },
  };
  // getDashboardShell fetches events + roles + unreadCount via React cache() —
  // the cache key is userId only, so if (account)/layout or any other layout
  // in this render tree already resolved it, this call is free (zero DB hits).
  const shellRead = getDashboardShell(user.id);
  void shellRead.catch(() => undefined);
  // The rail's account and its search index — `<AppRailShell>` renders only after this layout returns; each is
  // cache()d per render, so the shell finds its answer in hand (and fails soft exactly as it did).
  void resolveRailAccount().catch(() => undefined);
  void resolveCommandItems().catch(() => undefined);
  // Unread-message count for the Messages-icon badge. countUnreadMessages
  // already graceful-degrades to 0 internally (incl. when the read-marker
  // migration isn't pushed yet); the .catch here is the same belt-and-braces
  // wrapper every other chrome fetcher in the one wait carries.
  const unreadMessagesRead = countUnreadMessages(supabase, user.id).catch((err: unknown) => {
    logQueryError(
      'EventLayout (countUnreadMessages threw)',
      err instanceof Error ? err : new Error(String(err)),
      { event_id: eventId, user_id: user.id },
      'graceful_degrade',
    );
    return 0;
  });
  const localeRead = Promise.resolve(getLocale()).catch(() => 'en' as const);
  // AccountSwitcher panel data. getSwitcherData never returns null after the
  // 2026-06-17 always-on fix; the .catch here guards against any outer throw.
  const switcherDataRead = getSwitcherData(user.id).catch((err: unknown) => {
    console.error('[AccountSwitcher] data fetch failed:', err);
    return minimalSwitcherFallback;
  });
  /*
    Couple referral program — its door is the ACCOUNT MENU (Stage D, owner
    2026-09-29: "Refer a couple → account menu"), shown only while an admin
    has the program on (master toggle): `referHref` on <AccountSwitcher>.

    ⚠ THIS GATE HID NOTHING FOR A MONTH AND STILL COST A QUERY EVERY RENDER.
    It filters by item KEY, and the 'refer' row had been deleted from both nav
    SSOTs on 2026-07-10 — so from then until 2026-08-18 this read ran on every
    event page load to hide a row that did not exist, while the page it governs
    was reachable only by typing the address.

    🔑 A GATE WHOSE TARGET IS GONE LOOKS EXACTLY LIKE A GATE THAT IS WORKING.
    Nothing errors; the list simply never contains the thing it excludes. It is
    the mirror of the gate-with-no-handle: a handle with no gate.

    🔑 SO THE GATE MOVED WITH THE DOOR. The 'refer' row left the event menu
    for the account menu in Stage D, and the key-based hide went with it:
    `referHref` is null while the program is off, so the account menu draws
    no link — one gate, on the one door.
  */
  const referralEnabledRead = isReferralProgramEnabled();
  void referralEnabledRead.catch(() => undefined);
  // Nav registry: resolve the admin-managed name+icon overrides server-side and
  // hand the slot map to the (client) bottom nav. Cached via NAV_REGISTRY_TAG.
  const navSlotsRead = getNavSlotMap();
  void navSlotsRead.catch(() => undefined);
  /*
    🍎 THE APP STORE / PLAY STORE SHELL, ASKED ONCE, HERE (2026-09-25).
    Every event menu — the rail, the ☰ drawer and the one bottom
    bar — is built from `eventRailInputs` or from the props below, and the one
    tree drops each row whose door `lib/store-shell.ts` refuses
    (`storeShellRefusesMenuRow`). Server-side, so the FIRST paint is already
    right: before this the Papic tab was built, painted, and then hidden by
    `StoreShellLinkGuard` after load, leaving a blank slot in the bar.
  */
  const storeShellRead = isStoreShellRequest();
  void storeShellRead.catch(() => undefined);

  // 🧩 Whether this person's seat is a SUPPLIER's, open to some parts only (`supplier_seats`): the one line says which.
  let supplierSeatP: Promise<{ kind: SupplierSeatKind; parts: DelegateArea[] } | null> = Promise.resolve(null);
  // 🔀 …and whether the hosts switched a coordinator's seat Off: said once, or a closed part would read as an empty one.
  let switchedOff = false;
  // A helper every part is Off for: said once, on every page, and the event's team presence is not joined.
  let everyPartOff = false;

  // Authorization (per acceptance criterion: 404 for non-couples).
  // 🔁 A schema-cache BLIP is retried, and one that outlasts the window throws
  // `SchemaBlipError` (the browser shows "Reconnecting…") — it must never reach
  // the `notFound()` below as "you are not a member". lib/read-retry.ts.
  // 👥 ONE READ PER RENDER (`lib/event-membership-once.ts`): the page's own viewer check and the
  // entitlement client ask this same question, and are handed this same answer — retried inside.
  const { data: membership, error: membershipError, status: membershipStatus } =
    await eventMemberTypeOnce(supabase, eventId, user.id);
  if (isTransientReadError(membershipError, membershipStatus)) {
    logQueryError('EventLayout (event_members)', membershipError, { event_id: eventId, user_id: user.id }, 'will_throw');
    throw schemaBlipError('EventLayout (event_members)', membershipError);
  }

  // Log silent RLS / network errors so the next "user can't reach their
  // own dashboard" mystery shows up in Sentry with the exact reason
  // instead of just landing on notFound(). The notFound() fallback
  // stays — better to 404 than crash — but logQueryError leaves a trail.
  if (membershipError) {
    logQueryError(
      'EventLayout (event_members)',
      membershipError,
      { event_id: eventId, user_id: user.id },
      'graceful_degrade',
    );
  }

  // 👁 A LIMITED HELPER VIEWS, AND CHANGES ONLY WHAT THE HOST SET TO EDIT (owner 2026-09-28 · 2026-10-26). Read
  // from the SAME seat row that admits a delegate below — no extra trip. Every page then says it once, in place
  // (`ViewOnlyLine`), and every server action refuses the rest (`refuseLimitedHelper`, lib/host-gate.ts).
  let limitedHelper: { editable: DelegateArea[] } | null = null;
  // 🗂 Admitted through the COORDINATOR's seat (owner "approved", 2026-10-28) — read off the SAME seat row that admits
  // a delegate below, no extra trip. Only decides whether to draw the "Coordinating … · Back to your shop" line; the
  // admission itself is the shipped check above and below, untouched.
  let coordinatorSeat = false;
  // 🎫 …and whether that seat may open the shipped Check-in desk (owner 2026-10-28: "coordinators can also scan qr
  // codes for attendance in the reception"). The desk's OWN rule — the guest list shared, inside the window
  // (`isDelegateWithoutArea` over `applyDelegateAccessWindow`) — asked of the same seat, started now, read at the line.
  let coordinatorCheckInP: Promise<boolean> = Promise.resolve(false);
  // 🔢 A seat the guest list isn't shared with reads no list, so the menu draws no count beside Guests (never their own row as "1").
  let guestListOpenP: Promise<boolean> = Promise.resolve(true);
  // 👀 Who's here (owner 2026-10-29): the role word this person wears on the dashboard's presence — a couple row is
  // the Host; a seat is Coordinator · Co-host · Helper (`teamRoleWord`). Read off the SAME rows that admit them.
  let teamRole: TeamRole = 'Host';
  // 👁 Admitted through an admin's support seat (View as host) — the running bar is drawn on top.
  let supportSeat = false;
  if (!membership || membership.member_type !== 'couple') {
    // Delegate path (feature-access program Phase 2, 2026-06-12): an
    // accepted, non-removed event_moderators row admits the user — this is
    // the 0048 invite system finally going live. Data access is enforced
    // per-area by the moderator RLS policies (migration 20261129000000);
    // the layout only answers "may they see this event's shell at all".
    const { data: moderator, error: moderatorError, status: moderatorStatus } =
      await withSchemaRetry(() =>
        supabase
          .from('event_moderators')
          .select('moderator_id, role_subtype, permissions_json, invitation_expires_at, display_label')
          .eq('event_id', eventId)
          .eq('user_id', user.id)
          .not('accepted_at', 'is', null)
          .is('removed_at', null)
          .maybeSingle(),
      );
    if (isTransientReadError(moderatorError, moderatorStatus)) {
      logQueryError('EventLayout (event_moderators)', moderatorError, { event_id: eventId, user_id: user.id }, 'will_throw');
      throw schemaBlipError('EventLayout (event_moderators)', moderatorError);
    }
    if (moderatorError) {
      logQueryError(
        'EventLayout (event_moderators)',
        moderatorError,
        { event_id: eventId, user_id: user.id },
        'graceful_degrade',
      );
    }
    // 🎟 AN INVITED GUEST GOES TO THE EVENT HUB, NEVER A 404 (owner
    // 2026-10-02: "when invited guests see the event on their account and
    // opens it. it does not go to the dashboard but instead it goes to the
    // event hub"). Their board card already points at the hub
    // (`eventBoardHref`); this catches every OTHER way a guest reaches a
    // host address — an old bookmark, a notification link, a typed URL — and
    // sends them through the SAME resolver instead of "not found". A host or
    // co-host is never redirected: a couple row or a live seat admitted them above.
    //
    // The address comes from the board's OWN read of the person's invited
    // events (`fetchUserEvents(…, 'guest')`, cached per request) — never a read
    // of the event row here, so nobody who is not on its guest list reaches
    // any event data before the refusal below.
    if (!moderator && membership?.member_type === 'guest') {
      const invited = await fetchUserEventsOrReconnect(supabase, user.id, 'guest').catch((err: unknown) => {
        rethrowIfSchemaBlip(err);
        return [];
      });
      const seat = invited.find((e) => e.event_id === eventId);
      const hub = seat ? eventBoardHref(seat) : null;
      if (hub) redirect(hub);
    }
    if (!moderator) {
      // 🧭 A supplier booked here has a page for this client; the hosts' address leads there.
      const clientPage = await supplierClientPageFor(supabase, user.id, eventId);
      if (clientPage) redirect(clientPage);
    }
    if (!moderator) {
      notFound();
    }
    // 👁 AN ADMIN'S SUPPORT SEAT (View as host, owner 11 Dec 2026 rulings 26 + "view as 30 minutes"): a limited-helper
    // seat marked by its label, ending when the session does (`invitation_expires_at`). Once that has passed — or a
    // host changed its kind or gave it an Edit area — it is NO seat: the same 404 as anyone else. Its removed_at and
    // the session's 'timeout' are stamped after the answer (which also takes every moderator read away).
    // An ordinary seat is never asked about its expiry here: an accepted invite keeps its old link date.
    supportSeat = isSupportSeat(moderator);
    if (supportSeat && !supportSeatStillOpen(moderator)) {
      const expiredSeatId = (moderator as { moderator_id: string }).moderator_id;
      after(() => expireSupportSeat(expiredSeatId).catch(() => undefined));
      notFound();
    }
    const seat = moderator as { role_subtype?: string | null; permissions_json?: ModeratorPermissions | null };
    guestListOpenP = applyDelegateAccessWindow(supabase, eventId, seat.permissions_json ?? null, false)
      .then((p) => resolveAreaLevel(p, 'guest_list') !== null)
      .catch(() => false);
    coordinatorSeat = seat.role_subtype === COORDINATOR_SEAT_ROLE;
    teamRole = teamRoleWord({ kind: 'seat', coordinator: coordinatorSeat, fullCohost: seatIsFullCohost(seat.role_subtype ?? '') });
    if (coordinatorSeat) {
      coordinatorCheckInP = applyDelegateAccessWindow(supabase, eventId, seat.permissions_json ?? null, false)
        .then((p) => resolveAreaLevel(p, 'guest_list') !== null)
        .catch(() => false);
      switchedOff = coordinatorSwitchedOff(seat.permissions_json ?? null);
      supplierSeatP = readSupplierSeats(createAdminClient(), eventId)
        .then((seats) => {
          const kind = seats?.get(user.id)?.kind;
          return kind ? { kind, parts: openedParts(seat.permissions_json ?? null, kind) } : null;
        })
        .catch(() => null);
    }
    everyPartOff = !coordinatorSeat && everyPartIsSavedOff(seat.permissions_json);
    if (seat.role_subtype === 'viewer') {
      // What the host set to Edit for them in Event Details › Event access (owner 2026-10-26) — the line names it.
      limitedHelper = {
        editable: DELEGATE_AREAS.filter((a) => resolveAreaLevel(seat.permissions_json ?? null, a) === 'edit'),
      };
    }
  }

  // 5th hotfix pass extension (2026-05-23 PM) — same defensive pattern
  // shipped at /dashboard/layout.tsx via PR #452, applied one level
  // deeper for event-scoped routes. Owner reported global-error STILL
  // firing after PR #452 deployed because the /dashboard root index
  // redirects to /dashboard/{primary.event_id} which goes through THIS
  // layout — not the parent /dashboard/layout.tsx that #452 hardened.
  // Each fetcher wrapped in .catch() with safe defaults so one throw
  // can't crash the whole layout tree.

  // ─── EVERY READ BELOW STARTS AT ONCE ─────────────────────────────────────
  // 🔑 THIS LAYOUT WRAPS EVERY EVENT PAGE, so each serial trip here is paid on
  // every tap inside a wedding. The chrome fetchers already shared one
  // `Promise.all`, but the event-type profile, the referral toggle, the nav
  // registry and the store-shell check were each awaited on their own AFTER
  // it — four more trips in a row, none of which needed another's answer
  // except the profile, which needs the event row's type (found in the prod
  // perf sweep of 2026-09-29). Each read below is STARTED here, as a promise,
  // with its own graceful-degrade exactly as it was, and they are all awaited
  // together in the one `Promise.all` under the one wait below. The profile is
  // chained off the event read, so it starts the moment that row lands.
  // 🔒 THE MEMBERSHIP GATE ABOVE STAYS FIRST. Nothing in this block starts
  // until a non-member has already been refused.
  // ⚠ ADD A NEW READ AS ANOTHER STARTED PROMISE, NOT AS ANOTHER `await` IN THIS
  // RUN — one stray `await` puts a full database trip back in front of every
  // event page.
  // 🗂 THE EVENT'S ROW, ONCE, AS THIS VIEWER (lib/event-row-once.ts): one request for every column
  // this layout and its pages read of it — the page usually opened it first, and then this is free.
  openDashboardEventRow(supabase, eventId);
  /*
    ⚡ THE RAIL'S AND THE CO-HOST CARD'S READS START HERE TOO (measured 2026-10-20 in the lab,
    150 ms a trip). `<AppRailShell>` and `<CohostWelcome>` are server components that render only
    AFTER this layout returns — so their reads (the rail's account, its search index; the unread
    co-host notice — the rail no longer reads a Studio event, 2026-10-23) used to leave two trips later than everything else, and the
    whole page waited for them before its first byte. Each is cache()d per render: started here,
    the component below finds its answer in hand. Not awaited here, and each fails soft exactly
    as it did (the rail to its signed-out slot / `[]`, the card to nothing) — the `.catch` only
    stops a refused prefetch from being an unhandled rejection; the component's own await sees it.
  */
  void cohostWelcomeNotice(eventId, user.id).catch(() => undefined);
  const eventRead = (async () => {
    try {
      // From the row opened above when it is in hand (lib/event-row-once.ts); else this read, as before.
      const fullRes = await withSchemaRetry(() =>
        eventRowOnce(supabase, eventId, LAYOUT_EVENT_COLUMNS, () =>
          supabase.from('events').select(LAYOUT_EVENT_COLUMNS).eq('event_id', eventId).maybeSingle(),
        ),
      );
      if (
        fullRes.error &&
        /column .* does not exist|undefined_column|42703/i.test(
          (fullRes.error as { message?: string; code?: string }).message ??
            (fullRes.error as { code?: string }).code ??
            '',
        )
      ) {
        // Column missing on prod → migration drift. Fall back to *.
        return await supabase
          .from('events')
          .select('*')
          .eq('event_id', eventId)
          .maybeSingle();
      }
      return fullRes;
    } catch (caught) {
      const thrown = caught instanceof Error ? caught : new Error(String(caught));
      logQueryError('EventLayout (events SELECT threw)', thrown, { event_id: eventId, user_id: user.id }, 'will_throw');
      /* 📵 A read that THREW got no answer at all — that is not "no such event". It used to come back as
         `{ data: null, error: null }`, which the gate below read as a missing row and answered `notFound()`
         ("This page doesn't exist on Setnayan."). `status: 0` is how a read with no HTTP answer is told
         (`isNetworkReadFailure`), so the gate throws the house "Reconnecting…" instead. */
      return { data: null, error: thrown, status: 0 as const };
    }
  })();
  // Guest head-count → the sidebar Guests badge. Lean HEAD count, fully
  // fail-soft (returns null on any error → the badge is simply omitted, never
  // fabricated). Same belt-and-braces .catch as every other chrome fetcher.
  const guestCountRead = Promise.all([countGuestsByEvent(supabase, eventId).catch(() => null), guestListOpenP]).then(([n, open]) => (open ? n : null));

  // The event type's profile — the menu's Hub and Seat-plan gates (`eventMenuGates`) and every
  // per-type surface below. It no longer drops a TAB (owner 22 Oct 2026: every event wears the
  // wedding's bar — a vendor-free type keeps Suppliers, whose page says suppliers are not listed).
  // resolveProfile is React-cached + degrades to a hard-coded profile on any DB hiccup.
  // ⛓ CHAINED OFF THE EVENT READ, because it needs the row's type — and asked
  // ONLY when there is a row, exactly as before: a missing event is a 404
  // below, and it never paid for a profile read.
  const profileRead = eventRead.then((res) =>
    res.data ? resolveProfile((res.data.event_type as string | null) ?? 'wedding') : null,
  );
  /* ▶ The rail chip's logo, and whether it plays (owner 2026-09-29: "all
     logos should animate if animation is active"). 🔑 A logo that does not
     move asks nothing — `logoPlaysFor` returns before any read — so this
     layout pays for the gate only when there is a moving logo to play.
     ⛓ CHAINED OFF THE EVENT READ like the profile (walkthrough 28 Nov 2026): it was awaited on its own AFTER the
     one wait, a full trip in a row for every event with a moving logo. A missing row asks nothing (a 404 follows);
     a failed gate is "still", never an error — exactly as `logoPlaysFor` answers. */
  const railMarkPlaysRead = eventRead
    .then((res) =>
      res.data
        ? logoPlaysFor(
            eventId,
            resolveEventMonogramSvg(res.data as { monogram_uploaded_svg?: string | null; monogram_custom_svg?: string | null }),
          )
        : false,
    )
    .catch(() => false);
  /*
    🚫 THE MORE ROW'S TWO READS ARE GONE WITH IT (owner 22 Oct 2026, "Yes remove more"): what the
    event owns and whether Setnayan AI is sellable decided which services More listed. Home ›
    Your services reads its own (page.tsx), and nothing in the menu lists services any more.
  */

  // ─── THE ONE WAIT ────────────────────────────────────────────────────────
  const [
    { unreadCount },
    eventRes,
    unreadMessages,
    locale,
    switcherData,
    guestCount,
    profileIfEvent,
    referralEnabled,
    navSlots,
    storeShell,
  ] = await Promise.all([
    shellRead,
    eventRead,
    unreadMessagesRead,
    localeRead,
    switcherDataRead,
    guestCountRead,
    profileRead,
    referralEnabledRead,
    navSlotsRead,
    storeShellRead,
  ]);
  // Log silent SELECT errors before falling through to notFound().
  // Swapped from .single() (which sets PGRST116 "0 rows" as an error)
  // to .maybeSingle() (which returns null cleanly for the no-row case)
  // so a true row-missing surfaces as 404 and a real DB / column error
  // surfaces as a logged graceful-degrade → 404. The third hotfix pass
  // added this logging because the layout's .single() was previously
  // a silent crash surface when a future events ADD COLUMN migration
  // would land on code before SQL.
  if (eventRes.error) {
    logQueryError(
      'EventLayout (events)',
      eventRes.error,
      { event_id: eventId, user_id: user.id },
      'graceful_degrade',
    );
  }
  // 🔁 A blip that outlasted the retry is NOT "no such event" — never 404 on it.
  if (isTransientReadError(eventRes.error, 'status' in eventRes ? eventRes.status : null)) {
    throw schemaBlipError('EventLayout (events)', eventRes.error);
  }
  const event = eventRes.data;
  if (!event) notFound();

  // Setnayan AI guard sweep (guards-notify, 2026-07-09) — the cron-free lazy
  // invocation (house pattern: sweepExpiredConcierge / runLoginGhostingCheck).
  // Runs post-response via after() so it never delays a render; internally
  // throttled to once per event per 6h via the setnayan_ai_guard_log
  // '__sweep__' row (the common case exits after one cheap query), gated on
  // isSetnayanAiActiveForUser, and fully fail-soft. Mounted in the LAYOUT so
  // any event-scoped page visit keeps the guards live — not just the Overview.
  after(() => sweepGuardNotifications(eventId));
  // 📱 The 7 am release and the evening summary — claimed once a day, cheap otherwise.
  after(() => maybeRunPushSchedule());

  // Event Lifecycle Menu (2026-06-16): the bottom-nav roster swaps by lifecycle
  // phase (Plan → Day-of → After). Computed SERVER-SIDE so there's no client
  // Date.now() / hydration flash. `getMenuLifecyclePhase` uses isEventDayActive
  // (live ‖ post) so an EVENING reception — which lands in `post` — still gets
  // the Day-of bar, and the `cleared_at` close-out (PR3) flips it to `after`.
  // (The `after` roster lands in PR4; until then `after` shows the Plan bar.)
  /*
    ⚠ THE VENUE'S CLOCK, NOT THE SERVER'S — added 2026-08-21.

    This call had no `tz`, so the phase was anchored to the runtime's own
    midnight, which on Vercel is UTC. For a Manila event that is 8 hours out,
    and the Overview's own body (page.tsx) HAS passed the timezone since
    2026-08-14. Two halves of one screen answering "has this happened yet?"
    from two different clocks is the wall-clock-vs-instant family all over
    again — the menu could swap a day early or a day late while the page it
    points at disagreed.

    🔑 THE BOUNDS ARE NOT RESTATED HERE. One resolver, one set of constants.
  */
  const phase = eventClockOf(event).menu;

  // The event type's profile — read in the one wait above, chained off the
  // event row. It is null only when there is no row, and `notFound()` has
  // already ended that render, so the fallback here never runs; it exists so
  // the type is honest without a cast, and resolveProfile is React-cached.
  const profile =
    profileIfEvent ?? (await resolveProfile((event.event_type as string | null) ?? 'wedding'));
  /*
    Only Your Team is hidden by key now (a vendor-free kind has no suppliers).
    ⚠ 'budget' and 'refer' LEFT THIS LIST WITH THEIR ROWS (Stage D,
    2026-09-29): Budget is a part of Your Team (`yourTeamParts` reads the
    budget surface itself) and Refer a couple is in the account menu, gated by
    `referHref` below. A key left here would hide nothing — the handle-with-no-
    gate trap the referral note above describes.
  */
  // 🧭 EVERY EVENT WEARS THE WEDDING'S BAR (owner 22 Oct 2026, "Fix both"): no tab is dropped by the
  // type's marketplace flag or by what the event left off at onboarding — those still leave Home, the
  // Maker and Studio, never the bar. The rule is `lib/event-menu-gates.ts` (no hideKeys, by design), so
  // the lab and the guard that sweeps EVERY event type in the migrations read what this layout reads.
  const menuGates = eventMenuGates(profile);
  // Gates the Event Hub Maker row to event types whose profile enables the
  // public website. Threaded to the desktop rail + the phone's bottom bar.
  const websiteEnabled = menuGates.websiteEnabled;
  // Gates the Studio "Monogram" child to event types whose profile enables the
  // 'monogram' surface (weddings today). Non-wedding events without it never see
  // the monogram maker in the nav. Threaded to the desktop sidebar.
  const monogramEnabled = surfaceEnabled(profile, 'monogram');
  // 🪑 Which row claims the Seat plan's page — kinds that seat people (owner 2026-08-28). A surface,
  // not a menu key: it never hides a tab.
  const seatingEnabled = menuGates.seatingEnabled;

  /*
    THE EVENT'S STUDIO PRODUCTS, AS PLAIN DATA (owner 2026-09-24 — the Studio
    heading is dissolved; each product sits at its moment in the ONE event
    menu, marked ✦). The same function the shell's Studio group used, so the
    per-kind gating (`addOnOfferedForEvent`) and the Suite-grid parity it pins
    are unchanged — `count: 1` because this IS the one event.

    🛑 KEY · HREF · NAME ONLY. This list is handed to two client components
    (the rail and the bottom bar), which claim each product's pages for the
    row that holds it. A `LucideIcon` or any other
    function crossing that boundary threw "Functions cannot be passed directly
    to Client Components" and took production down for ~7 hours on 2026-09-23.
    Each client side resolves its own icon from the row's key.
  */
  const studioRows: EventStudioRow[] = railToolsSignedIn({ eventId, count: 1, profile }).map(
    (t) => ({ key: t.key, href: t.href, name: t.name }),
  );

  const tr = makeT(locale);

  /*
    THE NAME THE RAIL'S CONTEXT GROUP ANNOUNCES THE EVENT BY.

    ⚠ THE PLAQUE'S META LINE, ITS MONOGRAM CHIP AND THE `<SwitcherPlaqueTrigger>`
    THEY FED ARE GONE (SidebarShell retirement, 2026-08-15), with the sidebar
    header that hosted them — that header had already stopped rendering on
    2026-08-13, when the shared rail took the desktop column. What the council
    actually locked on 2026-07-16 was not the plaque: it was that this surface
    must always keep a path to sign-out / profile / Setnayan AI. That path is
    the top bar's `<AccountSwitcher>`, which has been at EVERY width since the
    plaque stopped rendering, and `one-shell-event-rail.test.ts` fails if it
    goes back behind `lg:hidden`.

    It MUST always resolve — a rail heading reading `s89e-…`, or nothing at
    all, is worse than a plain word — so an unnamed draft falls back to its
    event type.
  */
  const plaqueTypeLabel = ((event.event_type as string | null) ?? 'wedding')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const plaqueName =
    ((event.display_name as string | null) ?? '').trim() || `Your ${plaqueTypeLabel}`;
  const homeLabel = 'Home · all your events';
  /* ▶ The rail chip's logo, and whether it plays — asked beside the profile in the one wait (`railMarkPlaysRead`). */
  const railMarkPlays = await railMarkPlaysRead;

  /*
    ─── THE EVENT'S OWN TOP-BAR CLUSTER (One top bar, 2026-08-14) ───────────
    Owner, over three screenshots: *"the issue is the top nav is not there?"* —
    inside a wedding there was no wordmark and no search, just chat, a bell and
    an avatar. This cluster is now handed to the SHARED bar through
    `topBarSlot`, which supplies the wordmark, the search and "+ Create" that
    were missing, and every control below is unchanged.

    🔑 IT MOVED OUT OF `SidebarShell`'s `topBar` SLOT — and that slot no longer
    exists. `SidebarShell` had two jobs left: the sticky hide-on-scroll bar AND
    the `<main>` carrying `.sn-vt-page`, the only element with that
    view-transition name, which the phone's nav slide freezes the document
    around. THE SHARED BAR TOOK THE FIRST (same hide-on-scroll rule, owner
    2026-06-15); the content wrapper further down took the second, and the
    shell was deleted on 2026-08-15.
  */
  const topBar = (
    <div className="flex items-center gap-3">
      {/* ⛔ The day-of "Planning" pill (→ /more) is REMOVED (owner 2026-09-29,
          "remove it"): the phone bar no longer changes on the day, so the five
          pillars are already there — there is no planning to escape back to. */}
      <UnreadMessagesBadge
        userId={user.id}
        initialUnread={unreadMessages}
        href={`/dashboard/${eventId}/messages`}
      />
      <UnreadBellBadge
        userId={user.id}
        initialUnread={unreadCount}
        href="/dashboard/notifications"
        ariaBaseLabel={tr('nav.notifications')}
        ariaUnreadSuffix="unread"
        who={placeWhoFromSwitcher(switcherData)}
      />
      {/*
        AccountSwitcher — now at EVERY width (One Shell slice 1, 2026-08-13).
        It was `lg:hidden`, because on desktop the same panel opened from the
        <SwitcherPlaqueTrigger> plaque in the sidebar header (Plaque-as-Menu,
        council 2026-07-16).

        🔑 THAT HEADER NO LONGER RENDERS ON DESKTOP — the shared rail owns the
        left column now — and the council's acceptance criterion was never
        about the PLAQUE, it was that this surface must always keep a path to
        sign-out, profile and Setnayan AI. This top bar has no sign-out of its
        own, so hiding the switcher here while removing the plaque would have
        stranded all three behind no door at all on the couple's desktop. This
        is the same shape as the launcher and the account spokes, which keep
        their own slim bar BESIDE the rail for exactly this reason.

        The event's IDENTITY is not lost with the plaque: the rail's context
        group is headed by the event's name.
      */}
      <div>
        <AccountSwitcher
          data={switcherData}
          homeLabel={homeLabel}
          referHref={referralEnabled ? `/dashboard/${eventId}/refer` : null}
        />
      </div>
    </div>
  );

  // 2026-06-14 chrome retirement: the `lg:-ml-60` outer-cancel hack is GONE.
  // The parent `dashboard/layout.tsx` no longer renders the cream
  // OuterDashboardHeader or its `lg:pl-60` gutter (that chrome moved to the
  // `(account)` route group), so there is no parent padding left to cancel —
  // SidebarShell owns the desktop offset entirely via --shell-main-offset.
  // This is the structural half of removing the old-cream-flash on
  // event-route navigations.

  /*
    Everything the event menu is built from, in ONE place. See the
    `contextMatchRows` note below for why this is an object rather than two
    parallel argument lists.
  */
  const eventRailInputs: EventRailInputs = {
    eventId,
    navSlots,
    websiteEnabled,
    monogramEnabled,
    slug: (event.slug as string | null) ?? null,
    guestCount,
    phase,
    seatingEnabled,
    studioRows,
    storeShell,
  };

  // 🎫 The desk door on the coordinating line — false for everyone but a coordinator whose guest list is shared.
  const [coordinatorCheckIn, supplierSeat] = await Promise.all([coordinatorCheckInP, supplierSeatP]);
  return (
    <>
      {/*
        ─── ONE SHELL, SLICE 1 (owner 2026-08-13) ────────────────────────────
        *"the sidebar should stay. look at here as we navigate around. what you
        did was jumping back to the old dashboards. so what we want to see the
        dashboards converted for this desktop view."*
        `ONE_SHELL_PLAN_2026-08-13.md` · `DECISION_LOG.md` 2026-08-13.

        Opening a wedding no longer swaps the page furniture. The SAME rail the
        person had on their events board stays exactly where it was, and the
        event's own menu PUSHES in underneath their own rows.

        ⚠ THE MOBILE CHROME IS DELIBERATELY OUTSIDE THIS WRAPPER. Below 1024
        the app variant paints nothing, but keeping the bottom nav and the FAB
        as siblings of the rail rather than children of its
        content column means the phone's DOM is untouched by this change — not
        merely "styled back to the same place".
      */}
      {/* 👁 An admin viewing this event as its host: the dark "Viewing as host · … · read-only" bar with End, in the
          flow above the shell. Only for a support seat; nobody else pays its read. */}
      {supportSeat ? <ViewAsBar adminUserId={user.id} onlyEventId={eventId} /> : null}
      <AppRailShell
        /* 📱→🖥 THE COUPLE DASHBOARD IS A TABLET FROM 701 (owner 2026-10-19,
           DECISION_LOG "APPROVED — COUPLE DASHBOARD DESKTOP + TABLET (AREA 2)"):
           the rail's 72-px strip comes down to 701 and the dock below goes with
           it — ONE boundary, given to both. `shell-boundary.tsx`. */
        boundary="tab"
        /*
          ─── ONE LIST, TWO CONSUMERS (2026-08-23) ──────────────────────────
          `eventRailInputs` is spread into the rendered menu AND turned into the
          match rows the shell resolves. It is ONE object on purpose: the shell
          could not see inside a rendered child, so it resolved without the
          event menu and the Studio rows had to stay unlit to avoid lighting
          two rows at once. Building the rows from a second, separately-typed
          argument list would put that gap straight back — the shell would be
          arbitrating against a menu that is not quite the one on screen.
        */
        contextMatchRows={eventRailMatchRows(eventRailInputs)}
        /* FOCUS (owner 2026-09-21): inside an event the rail is the event —
           its one menu (by moment, 2026-09-24 — the Studio
           products and Your Team live inside it) and one row back to the
           events board.

           🔑 THE ROW IS NAMED "Events", NOT "Back to events" (owner
           2026-09-23: *"it should only always say Events regardless where you
           are"* · *"icon does not need to show a back button, keep the events
           icons"*). It is the same destination, the same word and the same
           drawing as the events row on every other surface — which is the
           whole of the ask: one door, one name, wherever you meet it.

           ⚠ THE OTHER THREE FOCUS ROWS ARE UNCHANGED and still wear the arrow
           ("My Home", from HQ · the shop · an account spoke). Those say what
           pressing them DOES; this one says where it goes. */
        /* ↩ SUPERSEDED 2026-11-12 (owner, on the event menu beside the shop's: *"It need to be able to
           go back home. The need to have similar way of presenting this to go back to home"*). The row
           now reads exactly as HQ's, the shop's and every account spoke's: "← My Home", to the same
           `/dashboard`. The 2026-09-23 "Events" + grid icon ruling below is kept for history only. */
        focus={{
          href: '/dashboard',
          label: 'My Home',
          caption: 'Home',
        }}
        railContext={
          <EventRailContext
            {...eventRailInputs}
            /* 🧭 The lit tab's one level more (owner-approved sidebar rule, 2 Dec 2026), built here so the client never
               loads the route table for it. */
            subRows={eventRailSubRows(eventId, { seatingEnabled, studioRows, phase })}
            /* Never blank — `plaqueName` falls back to the event type for an
               unnamed draft (council acceptance criterion 2026-07-16). */
            eventName={plaqueName}
            eventDate={(event.event_date as string | null) ?? null}
            /*
              The event's own mark, above that name (owner 2026-09-23: *"on
              top of this, show the logo/monogram of the event"*).

              ⚠ NOT PART OF `eventRailInputs`, deliberately. That object is ONE
              list with two consumers — it is also fed to `eventRailMatchRows`,
              which decides which row is lit. A mark decides nothing about
              lighting, and widening the shared input to carry it would hand
              the resolver a field it must then be trusted to ignore.

              🔒 `monogram_custom_svg` GOES THROUGH THE READ-TIME GATE, never
              raw: both SVG columns are host-writable via PostgREST (SEC-3),
              and `resolveEventMonogramSvg` also applies the app-wide
              precedence — an uploaded mark outranks a bespoke one — which
              `EventMonogram` cannot do alone because it reads one column.
            */
            eventMonogram={
              /* ⚡ ONE COPY OF THE LOGO ON THE PAGE (measured 2026-10-16): the switcher in the top
                 bar already carries this event's mark — gated by `resolveEventMonogramSvg`, WITH the
                 couple's ink (get-switcher-data.ts) — and the rail drew its own copy, so every event
                 page sent the same ~13 KB SVG twice. Handing the rail the switcher's own entry (the
                 SAME object) lets the RSC payload send it once and point at it. The rail's own
                 build stays as the fallback for a switcher that could not read the events.
                 🔒 app/dashboard/[eventId]/the-logo-travels-once.test.ts */
              switcherData.events.find((e) => e.event_id === eventId) ?? {
              display_name: (event.display_name as string | null) ?? null,
              monogram_text: (event.monogram_text as string | null) ?? null,
              monogram_color: (event.monogram_color as string | null) ?? null,
              monogram_frame_key:
                (event.monogram_frame_key as string | null) ?? null,
              monogram_font_key:
                (event.monogram_font_key as string | null) ?? null,
              monogram_style: (event.monogram_style as string | null) ?? null,
              monogram_custom_svg: resolveEventMonogramSvg(
                event as {
                  monogram_uploaded_svg?: string | null;
                  monogram_custom_svg?: string | null;
                },
              ),
              }
            }
            eventMonogramPlays={railMarkPlays}
          />
        }
        topBarSlot={topBar}
      >
      {/*
        ─── `<SidebarShell>` IS RETIRED (2026-08-15) — THIS IS WHERE ITS LAST
            THREE JOBS WENT ────────────────────────────────────────────────
        Slice 1 handed the desktop column to the rail above and slice 4 handed
        the sticky bar to the shared one, which left the shell rendering no
        `<aside>` at any width and existing only for what this wrapper now
        carries. Each of the three would have vanished WITHOUT AN ERROR, so
        each is re-homed deliberately rather than assumed:

         1. `.sn-ambient` — the warm Atelier ground (Glass PR-1). It sat on the
            shell's own root INSIDE the content column, so it paints over the
            rail's cream. Dropped, this tree would quietly change colour.
            🔑 The admin tree puts its copy on the OUTERMOST div, where the
            rail's own `background` covers it; that position is NOT
            interchangeable with this one, so it is not copied.
         2. `.sn-vt-page` — the ONE element in the app with
            `view-transition-name: sn-page`. The phone's bottom-nav carousel
            freezes the document around exactly this element, so losing it
            leaves the tap running a transition that animates NOTHING. It
            wraps at ALL widths, not just desktop, which is why "the rail
            replaced the shell on desktop" was never the whole story.
         3. THE `<main>` LANDMARK. The shared shell renders a `<div>` in its
            app variant precisely because the host owns the landmark
            (`one-main-per-page.test.ts`), so this must be a `<main>` — a
            `<div>` here would leave the tree with NONE.

        ⚠ THEY STAY TWO ELEMENTS, NOT ONE TIDY WRAPPER. Merging the ground
        into the named element would put the whole painted slab inside the
        view-transition snapshot, so the background would SLIDE with the page
        instead of standing still behind it — a visible change to the one
        animation this block exists to protect.
      */}
      <div className="sn-ambient min-h-screen">
        <main className="sn-vt-page">
          {/* ⚓ THE PAGE CLEARS THE ANCHORED DOCK (2026-09-25). No padding
              utility here: `[data-shell-main]` in globals.css pads the bottom
              by the dock's MEASURED height (`--sn-bottomdock-h`, published by
              <BottomDock> — bar + strip + the home-indicator inset), so the
              last row of content is never under the chrome whether or not a
              strip is up. The old `pb-20` was a flat 80px that never counted
              the safe area: on an iPhone the floating bar's top sat ~110px up,
              so the last ~30px of every page hid behind it. Desktop gets 0 —
              the rail's grid is the offset there. */}
          <div data-shell-main>
            {/* 🗂 A supplier running this event as the hosts' coordinator — the one slim dark line (owner
                2026-10-28). Only for a seat-admitted coordinator who has a shop to go back to. */}
            {coordinatorSeat && switcherData.context.hasVendor ? (
              <CoordinatingLine
                eventName={(event.display_name as string | null) ?? null}
                checkInHref={coordinatorCheckIn ? `/dashboard/${eventId}/guests/checkin` : null}
              />
            ) : null}
            {/* ↕ MOBILE PORTRAIT STARTS HIGHER (owner 2026-09-25: *"big space on
                top"*). Every event page ALREADY opens with its own
                `py-6` container, and most follow an sr-only masthead with a
                `mt-6` block — so this wrapper's own 24px made 72px of blank
                cream under the header on Galleries, Guests, Mood Board and the
                rest. Below `sm` this wrapper's top padding drops to 12px — not
                zero, because the pages that open straight on a `space-y-6`
                section (Suite, Hosts, Orders, People…) have no top padding of
                their own and would otherwise touch the header. From `sm` up
                nothing changes. */}
            <div className="mx-auto w-full px-4 pb-6 pt-3 sm:px-6 sm:pt-6 lg:px-8">
              {/* 🔔 THE EVENT PAGES' TOP for notices (one notice system, owner approved 14 Nov 2026): the live band and
                  at most two lines; the rest wait in the bell. Every event page has exactly this one top slot. */}
              {/* 📌 THE ONE PINNED ROW (design template rule 1, owner-approved 14 Nov 2026): `Page · View ▾` at the top
                  of every event page, mounted HERE once — the way the admin and supplier layouts carry theirs. It
                  draws nothing on the Home (its cover band) and on the pages that keep their own first row
                  (`EVENT_OWN_ROW`). Built from the SAME inputs as the rail, so the two name one place. */}
              <EventPinnedRow table={eventPinTable(eventRailInputs)} />
              {/* On Guests it stands down: Guests draws its own under its pinned row (`event-notice-top.tsx`). */}
              <EventNoticeTop />
              {/* Live "free this weekend" promo announcement (self-gates to null
                  when PROMO_FREE_WINDOWS_ENABLED is off or nothing is live). */}
              {/* "You are now a co-host…" · CONFIRM — shows until acknowledged
                  (owner 2026-09-28). Renders nothing for everyone else. */}
              <CohostWelcome eventId={eventId} userId={user.id} seat={
                  membership?.member_type === 'couple' ? 'host' : supplierSeat ? 'supplier' : coordinatorSeat ? 'coordinator' : limitedHelper ? 'helper' : null
                } />
              {everyPartOff ? <EveryPartOffLine /> : limitedHelper ? <ViewOnlyLine editable={limitedHelper.editable} /> : null}
              {switchedOff && !supplierSeat ? <SwitchedOffLine /> : null}
              {supplierSeat ? <OpenedPartsLine parts={supplierSeat.parts} kind={supplierSeat.kind} /> : null}
              {/* 💾 Whose last-seen data the five main pages keep and show
                  (owner 2026-10-02, DECISION_LOG "LAST-SEEN DATA SHOWS
                  INSTANTLY, THEN REFRESHES"). Context only — the store loads
                  with those pages, never with this layout. */}
              <LastSeenScope userId={user.id} eventId={eventId}>
                {/* 👀 WHO'S HERE — the event's ONE presence channel, joined here so it lives while the person moves
                    between this event's pages (owner 2026-10-29). Home's card reads it; nothing else joins one. */}
                <EventTeamPresence
                  enabled={teamPresenceEnabled() && !supplierSeat && !switchedOff && !everyPartOff}
                  eventId={eventId}
                  me={{ id: user.id, name: firstName(switcherData.displayName), role: teamRole, photo: switcherData.photoUrl ?? null }}
                >
                {/* ⚡ The Home's cover words, from THIS read of the event — its loading screen
                    draws the couple's names at the tap (home-loading-cover.tsx, 2026-10-16). */}
                <HomeCoverWordsProvider
                  eventId={eventId}
                  words={homeCoverWords(
                    withPickedDate(
                      event as { event_type?: string | null; event_date?: string | null; event_date_precision?: string | null; date_candidates?: string[] | null; display_name?: string | null },
                    ),
                  )}
                >
                  {/* 🗂 Inside the same providers as the page, so a page opened on top reads the same context. It portals
                      over the tab, so standing before the page draws nothing in its place. */}
                  <SeatMayChangeProvider host={membership?.member_type === 'couple'} seat={supplierSeat ? { editable: [], proposes: true } : limitedHelper ? { ...limitedHelper, proposes: false } : switchedOff ? { editable: [], proposes: false } : null}>
                    {panel}
                    <EventPanelDoors eventId={eventId} />
                    {children}
                  </SeatMayChangeProvider>
                </HomeCoverWordsProvider>
                </EventTeamPresence>
              </LastSeenScope>
              {/* Live "free this weekend" promo — an OFFER, registered for the END of the page (one notice system,
                  owner approved 14 Nov 2026). Self-gates to null when PROMO_FREE_WINDOWS_ENABLED is off or nothing is live. */}
              <PromoFreeWindowBanner />
              <NoticeSlot place="end" className="mt-6" />
            </div>
          </div>
        </main>
      </div>
      </AppRailShell>
      {/*
        ⚓ ONE DOCK, ONE BAR (owner 2026-09-25: *"the bottom nav is not fixed"*;
        Stage D 2026-09-29: *"on mobile mode. we do not want that sub bottom nav
        anymore. we want it to be simple and easy to manage"*). The phone's
        bottom chrome is the five pillars — Home · Guest list · Your Team ·
        Event Hub Maker · More Services — anchored flush to the bottom edge, and
        NOTHING docks above it: the section sub-nav / moment strip that used
        to ride on top is retired, and each pillar picks its own parts inside
        its page. The dock is `tab:hidden`; the rail is the menu from 701 up
        (owner 2026-10-19 — the same `boundary="tab"` the shell above is given).
        `the-phone-has-one-bottom-bar.test.ts` fails if a second row returns.
      */}
      <BottomDock boundary="tab">
        <CustomerBottomNav eventId={eventId} phase={phase} navSlots={navSlots} guestCount={guestCount} seatingEnabled={seatingEnabled} websiteEnabled={websiteEnabled} studioRows={studioRows} storeShell={storeShell} />
      </BottomDock>
      {/* 📤 A host who shot from a seat camera: the phone's Papic shots keep sending here after the camera's ✕ (owner,
          6 Dec 2026). It peeks at this phone's queue, and asks whose shots they are only when some wait. */}
      <PapicSender eventId={eventId} />
      {/*
        📲 THE HOST'S WHOLE APP, PRELOADED (owner 2026-10-02, DECISION_LOG "A
        HOST'S WHOLE APP LOADS ONCE…" / "THE PRELOAD FOLLOWS WHAT THE ACCOUNT
        HAS"). Everyone this layout admits hosts this event (a couple or an
        accepted coordinator — anyone else 404s above), so the host set is this
        event's own menu; a shop they own or staff adds the supplier set. Built
        from what this layout already read — no new query. Idle-only, nothing
        drawn, nothing with Save-Data (`app/_components/app-preload.tsx`).
      */}
      <AppPreload
        {...appPreloadPlan({
          hostEventId: eventId,
          hostMenu: { phase, websiteEnabled, seatingEnabled, studioRows, storeShell },
          hasShop: switcherData.context.hasVendor,
        })}
      />
      {/*
        ⛔ NO FLOATING BUTTON OVER OR IN THE BAR (owner 2026-10-01: *"this will
        be gone, correct? we only have our simple bottom nav?"*; DECISION_LOG
        "THE BOTTOM BAR IS HOME · GUESTS · SUPPLIERS · HUB · MORE"). The couple's
        NAV-2 "Add guest" satellite (`CustomerNavFab`) is deleted, not hidden —
        the Guests page's + lives in its own header. Do not restore it for
        "consistency" with the admin doorway; the vendor doorway lost its FAB
        the same way (2026-09-22).
      */}
    </>
  );
}
