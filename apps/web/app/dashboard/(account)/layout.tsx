import { redirect } from 'next/navigation';
import { AppPreload } from '@/app/_components/app-preload';
import { appPreloadPlan, hostedEventOf } from '@/lib/app-preload-sets';
import { getCurrentUser, loginRedirectPath } from '@/lib/auth';
import { getDashboardShell } from '@/lib/dashboard-shell';
import {
  getSwitcherData,
  type SwitcherData,
} from '@/app/_components/account-switcher/get-switcher-data';
import { AccountSwitcher } from '@/app/_components/account-switcher/account-switcher';
import { placeWhoFromSwitcher } from '@/lib/notification-place';
import { UnreadBellBadge } from '@/app/_components/unread-bell-badge';
import { AppRailShell } from '@/app/_components/frontdoor/app-rail-shell';
import { AccountBarSlot } from '../(launcher)/_components/account-bar-slot';
import { accountBarTabs } from '@/lib/account-bar';
import { accountTabLabels } from '@/lib/account-bar-items';
import { getNavSlotMap } from '@/lib/nav-registry';
import { discoverOpensHere } from '@/lib/request-platform';
import { peopleConnectionsEnabled } from '@/lib/people-connections';
import { dependentPeopleEnabled } from '@/lib/dependent-people-flag';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { waitingRequestCount } from '@/lib/people-roster';
import { accountRailSubRows } from '@/lib/rail-sub-rows-account';
import { SettingsRailContext } from './_components/settings-rail-context';

/**
 * Account-scoped chrome — route group `(account)` (URL-transparent), covering
 * the non-event account SPOKES: profile · people · library (Alaala — the route
 * keeps its /dashboard/library URL; the surface was renamed 2026-07-31) ·
 * setnayan-ai · notifications · year · create-event · api-keys · life-flash ·
 * creator (Storyteller chapters — doorway'd from the launcher Spaces tile +
 * the account menu per the 2026-07-16 creator readiness verdict B4).
 *
 * CHROME-LESS, launcher-consistent (owner 2026-07-13: tapping Profile "goes to a
 * user-home with a side bar … an old menu … not [designed for] the … user
 * home"). The launcher at `/dashboard` is the home (owner 2026-07-09 "splash
 * screen … we do not want side bar and menu bars here"); these surfaces are its
 * spokes. They USED to render the old universal <SidebarShell> (the retired
 * user-home left rail via <AccountSidebar> / <DoorwaySidebarHeader> /
 * <AccountMobileNav>), which resurrected that paradigm every time you opened an
 * account page. This layout now renders the SAME slim top bar as
 * `(launcher)/layout.tsx` — Wordmark (→ home) · notifications bell · account
 * menu — and nothing else. Each spoke page carries its own "Back to home" link
 * and its own `mx-auto max-w-* px-*` container, so hub-and-spoke navigation is
 * self-contained with no persistent side rail.
 *
 * Auth/profile/deleted/vendor gating + the welcome tour stay in the parent
 * `dashboard/layout.tsx` (which already wraps children in `app-surface
 * min-h-dvh`). This layout owns only the top-bar data (unread count + switcher).
 *
 * ── AND, FROM 2026-08-13, THE SHARED RAIL ON DESKTOP ────────────────────────
 * 🔒 THIS DELIBERATELY REVERSES THE OWNER LOCK DESCRIBED TWO PARAGRAPHS ABOVE.
 * The 2026-07-13 ruling that made these spokes chrome-less was SUPERSEDED by
 * the owner on 2026-08-13: *"the sidebar should stay … what you did was jumping
 * back to the old dashboards. so what we want to see the dashboards converted
 * for this desktop view."* `DECISION_LOG.md` 2026-08-13.
 *
 * 🔑 THE OLD PARAGRAPH IS LEFT STANDING ON PURPOSE — it explains why the
 * RETIRED rail was retired, and that reasoning still holds: what came back is
 * not `<SidebarShell>`/`<AccountSidebar>`, it is the front door's own rail, so
 * signing in no longer changes the shape of the site. Deleting the history
 * would invite someone to reinstate the retired one.
 *
 * ── AND, FROM 2026-08-14, THE SHARED TOP BAR (One top bar) ──────────────────
 * The slim bar this layout drew is GONE, and its two controls were not: the
 * bell and the AccountSwitcher are handed to the shared bar through
 * `topBarSlot`, as the same elements, so the only account menu and the only
 * sign-out on these surfaces are exactly where they were, one press from the
 * same corner. What changed is that they now sit in the SAME bar the events
 * board and every wedding carry.
 *
 * 🔑 THE WORDMARK BECAME THE SHARED BAR'S. This layout drew its own `<Wordmark>`
 * linking to /dashboard; the shared bar draws one and points it at /dashboard
 * inside the app. Same word, same destination, one implementation — the point
 * of the owner's 2026-08-14 note, which was that Alaala had a wordmark, the
 * board had a wordmark and a search, and a wedding had neither.
 *
 * ⚠ AND THESE SPOKES GAINED A SEARCH. They had none; the shared bar's palette
 * reaches this person's own events, spaces and account destinations from here
 * too. That is an addition, not a replacement — nothing was removed to make
 * room for it.
 */
export default async function AccountDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect(loginRedirectPath('/dashboard'));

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
  const [{ unreadCount }, switcherData, dependentsControlOn, requestsWaiting, discoverOpen, navSlots] = await Promise.all([
    getDashboardShell(user.id),
    // getSwitcherData never returns null after the 2026-06-17 always-on fix; the
    // .catch guards against any unexpected outer throw so the chrome still paints.
    getSwitcherData(user.id).catch((err: unknown) => {
      // eslint-disable-next-line no-console
      console.error('[Account] switcher data fetch failed:', err);
      return minimalSwitcherFallback;
    }),
    // The People rail's Alaga row follows the page's own gate exactly: the
    // flag AND the privacy control. Skipped (false) when the flag is off.
    dependentPeopleEnabled()
      ? isDataPrivacyControlActive('dependent_minor_profiles')
      : Promise.resolve(false),
    // The People rail's Requests row (owner 2026-09-28: listed while any wait).
    // Null when unreadable — the row then stays, without a number.
    peopleConnectionsEnabled() ? waitingRequestCount(user.id) : Promise.resolve(0),
    // Is `/` a door here, or does the app shell bounce it? (lib/request-platform.ts)
    discoverOpensHere(),
    // 🏷 The admin's words for People / Memories — the bar's and the rail's (`ACCOUNT_TAB_SLOTS`). cache()d: the rail
    // asks the same map. A failed read keeps the code's words.
    getNavSlotMap().catch(() => ({})),
  ]);

  return (
    // `sn-ambient` = the canonical Atelier warm wash (Glass PR-1, 2026-07-15):
    // the account spokes now sit on the SAME canvas as the launcher home they're
    // one click from, instead of the old plain-white background.
    <div className="sn-ambient min-h-dvh">
      <AppRailShell
        /* 📱→🖥 THE ACCOUNT TREE IS A TABLET FROM 701 (owner-approved plan D5, "Account/launcher onto the 701 line",
           2026-11-13): the rail's 72-px strip comes down to 701 and the account bar goes with it — ONE boundary, given
           to the shell AND the dock, as the event tree and the supplier dashboard do. Below 701 nothing moves. */
        boundary="tab"
        /* 🧭 NO FOCUS HERE ANY MORE (2 Dec 2026, "the sidebars did not update like how we updated the bottom navigation
           bars"): the phone keeps Home · People · Memories · Discover on an alaga's page and a group's room (People
           lit), so the rail does too — its four rows stay, and the open tab's own views open UNDER it (owner-approved
           sidebar rule, 2 Dec 2026: `lib/rail-sub-rows.ts`), never swapped for them. It focused on Memories and People
           since 2026-09-21; those two are bar tabs now, and `/dashboard/library` and `/dashboard/people` forward to
           Home's pages. */
        accountAsking={requestsWaiting}
        accountSubRows={accountRailSubRows({
          showConnections: peopleConnectionsEnabled(),
          showDependents: dependentsControlOn,
          requestsWaiting,
          hasShop: switcherData.context.hasVendor,
        })}
        railContext={
          <>
            {/* Profile & settings' six groups, as rows from 701 (plan D5, 2026-11-13) — nothing on any other page. */}
            <SettingsRailContext />
          </>
        }
        topBarSlot={
          <>
            <UnreadBellBadge
              userId={user.id}
              initialUnread={unreadCount}
              href="/dashboard/notifications"
              ariaBaseLabel="Notifications"
              ariaUnreadSuffix="unread"
              who={placeWhoFromSwitcher(switcherData)}
            />
            <AccountSwitcher data={switcherData} />
          </>
        }
      >
        {/* The bar is anchored and FIXED, so without room reserved below it the
            last control on a spoke sits UNDER it. It reserves the dock's MEASURED
            height (+ a breath) — the event tree's rule, `[data-shell-main]` — and
            stops at 701, the dock's own `tab:hidden` line (plan D5). */}
        {/* ↔ `.sn-vt-page` — the bar's page slide moves THIS, the same slide as the event and the shop (owner
            2026-10-24); `while-sliding` names it only while a slide runs (globals.css). */}
        <main
          className="sn-vt-page pb-[max(calc(var(--sn-bottomdock-h,calc(env(safe-area-inset-bottom)+64px))+1.5rem),var(--sn-thumb-room,0px))] tab:pb-[var(--sn-thumb-room,0px)]"
          data-sn-slide="while-sliding"
        >
          {children}
        </main>
        {/* The account bar — rendered by the LAYOUT, not by a page, so it
            survives the tap that uses it. Its tabs are the 2026-10-21 ruling
            (lib/account-bar.ts): Shop only for an OWNER, from the switcher
            context this layout already loaded; Discover only where `/` opens. */}
        <AccountBarSlot
          tabs={accountBarTabs({ discoverOpen })}
          boundary="tab"
          hasShop={switcherData.context.hasVendor}
          asking={requestsWaiting}
          labels={accountTabLabels(navSlots)}
        />
        {/* 📲 What the account has, preloaded once the page is idle — the host app for
            the event they host, the supplier app for a shop (owner 2026-10-02, "THE
            PRELOAD FOLLOWS WHAT THE ACCOUNT HAS"). From the switcher data this layout
            already read; nothing for a guest-only account. */}
        <AppPreload
          {...appPreloadPlan({ hostEventId: hostedEventOf(switcherData.events), hasShop: switcherData.context.hasVendor })}
        />
      </AppRailShell>
    </div>
  );
}
