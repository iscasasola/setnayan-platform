import '@/app/_base-styles/full';
import { MoneyCheck } from './_components/money-check';
import { shopMoneyPeople } from '@/lib/shop-money-people.server';
import { Suspense } from 'react';
import { Arriving } from '@/components/page-enter';
import { getUserRow } from '@/lib/user-row';
import Link from 'next/link';
import { bookedEventIdsOf } from '@/lib/new-inquiry';
import { NoticeSlot } from '@/app/_components/notices/notices';
import { VendorNoticeTop } from './_components/vendor-notice-top';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { after } from 'next/server';
import { tierMayLapse } from '@/lib/vendor-tier-lapse';
import { isStoreShellRequest } from '@/lib/request-platform';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser, loginRedirectPath } from '@/lib/auth';
import { REQUEST_PATH_HEADER, shopConsolePath } from '@/lib/shop-console-path';
import { runLoginGhostingCheck } from '@/lib/ghosting';
import { maybeSweepExpiredCreatorOffers } from '@/lib/creator-offers';
import { maybeSweepPlanGiftEndingNotices } from '@/lib/setnayan-shop-gift.server';
import { maybeSweepVendorCreditWarnings } from '@/lib/vendor-credit-warning.server';
import { maybeRunLockRequestExpiry } from '@/lib/lock-request-expiry';
import { maybeRunDeletionRequestNudge } from '@/lib/deletion-request-nudge';
import { maybeRunBookingEndAsksStep } from '@/lib/booking-end.server';
import { maybeSweepVendorBookingFeeNotifications } from '@/lib/vendor-booking-fees.server';
import { maybeCatchUpAcknowledgedDeposits } from '@/lib/deposit-acknowledged-effects.server';
import { maybeCatchUpHandshakesWithoutFee } from '@/lib/booking-fee-mint.server';
import { maybeRunUnbilledFeeRepair } from '@/lib/unbilled-fee-repair.server';
import { maybeRunTopUpUnlist } from '@/lib/booking-fee-top-up.server';
import { maybeRunSupplierPagePublish } from '@/lib/supplier-page-notice.server';
import { maybeRefillPriceBands } from '@/lib/price-band-refill.server';
import { countUnread } from '@/lib/notifications';
import { deliverDueChatReminders } from '@/lib/chat-reminders.server';
import { countUnreadMessages } from '@/lib/chat';
import { logQueryError } from '@/lib/supabase/error-detect';
import { placeWhoFromSwitcher } from '@/lib/notification-place';
import { UnreadBellBadge } from '@/app/_components/unread-bell-badge';
import { UnreadMessagesBadge } from '@/app/_components/unread-messages-badge';
import { SUPPLIER_CHATS_HREF } from './customers/anchors';
import { AppRailShell } from '@/app/_components/frontdoor/app-rail-shell';
import { VendorRailContext } from './_components/vendor-rail-context';
import { businessProfileChecklist, fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { basicSetupHoldOf } from '@/lib/basic-setup-gate';
import { BasicSetupHold } from './_components/basic-setup-hold';
import { setupFieldData } from '@/lib/setup-before-event';
import { AppPreload } from '@/app/_components/app-preload';
import { appPreloadPlan, hostedEventOf } from '@/lib/app-preload-sets';
import { VendorBottomNav } from './_components/vendor-bottom-nav';
import { BottomDock } from '@/app/_components/nav/bottom-nav';
import { resolveVendorRole, resolveVendorStanding, canManageVendor } from '@/lib/vendor-role';
import { dutyMay } from '@/lib/vendor-duties';
import { readMyShopGroups } from '@/lib/my-shop-groups.server';
import { scopedMemberAvatarRows, supplierAvatarRows } from './_components/supplier-avatar-rows';
import { getNavSlotMap } from '@/lib/nav-registry';
import { PushNotificationRegistrar } from './_components/push-notification-registrar';
import { AccountSwitcher } from '@/app/_components/account-switcher/account-switcher';
import { getSwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import type { SwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { ServerTimer } from '@/lib/server-timing';
import { PromoFreeWindowBannerVendor } from '@/app/_components/promo-free-window-banner-vendor';
import type { VendorDealFacts } from '@/lib/promo-free-windows';
import { readVendorTier } from '@/lib/vendor-feature-gate';
import type { VendorTier } from '@/lib/vendor-tier-caps';
import { GuidedTour } from '@/app/_components/guided-tour';
import { needsTermsAgreement, neverAgreedToTerms } from '@/lib/terms-agreement';
import { TermsReacceptSheet } from '@/app/_components/terms-reaccept/terms-reaccept-sheet';
import { Spotlight } from '@/app/_components/spotlight';
import { completeTour } from '@/lib/tour-actions';
import { OfflineViewerScript } from '@/app/_components/offline-ready/offline-viewer-script';
import { SupplierPanelDoors } from './_components/supplier-panel-doors';
/* 📌 The supplier frame from 701 — the page picker stepping aside for the bar's menu, and the two columns. */
import './_components/supplier-frame.css';
// ✋ Long-press select's look (Memories, the Library wall, the Portfolio) — its own file, loaded where those screens live.
import '@/app/_components/memories/photo-select.css';

/**
 * Vendor dashboard layout — the shop, under the ONE shell.
 *
 * STRUCTURE: `<AppRailShell>` owns the desktop split — the SAME rail this
 * person had on their own account pages, with the shop's own five menus
 * PUSHED IN below their rows through `railContext`. It also owns the sticky
 * top bar, into which this layout hands its own cluster through `topBarSlot`.
 * Below 701 the shell paints nothing at all and `<VendorBottomNav>` is the
 * whole navigation, exactly as before; from 701 the rail's 72-px strip is the
 * menu (the couple's line, `boundary="tab"`, 2026-10-23).
 *
 * ── WHAT WENT, AND WHERE ITS JOB WENT ─────────────────────────────────────
 * `<SidebarShell>` is no longer mounted here, and from 2026-08-15 it does not
 * exist at all. It shed its jobs over three slices and each was re-homed:
 *
 *   · THE DESKTOP `<aside>` + the business identity plaque → the shared rail
 *     (slice 2, 2026-08-14); the shop's name leads the rail's context group.
 *   · THE STICKY HIDE-ON-SCROLL BAR → the shared bar (slice 4, 2026-08-14).
 *   · THE ACCOUNT MENU ON DESKTOP → the top bar's `<AccountSwitcher>`, now at
 *     EVERY width. 🔒 It carries the ONLY Sign out on every vendor screen
 *     (owner 2026-08-13, "sign out lives under the avatar and nowhere else"),
 *     so the `lg:hidden` it used to carry would have stranded every desktop
 *     supplier with no way out and no error to notice.
 *     `vendor-rail-context.test.ts` fails if that class returns.
 *   · `.sn-ambient`, `.sn-vt-page` AND THE `<main>` LANDMARK → the content
 *     wrapper below. See the long note at the JSX — all three fail silently,
 *     and one of them only on a phone.
 *
 * EventSwitcher was retired from this doorway on 2026-06-18 — the unified
 * account panel owns identity + cross-console hopping on all three doorways;
 * going HOME is the rail's job.
 */
export default async function VendorDashboardLayout({
  children,
  rise,
}: {
  children: React.ReactNode;
  /** ⤴ A page reached by a soft tap (the avatar sheet's rows), risen full screen OVER `children` — `@rise/(.)…`
   *  (build-sessions/RISE-AUDIT-2026-11-13.md § H). Null when nothing is risen. */
  rise: React.ReactNode;
}) {
  const user = await getCurrentUser();
  // Keep the page they asked for — a deep link to a chat or a booking must
  // survive the sign-in round trip. It used to be a hard-coded
  // '/vendor-dashboard', so every such link collapsed to Today after login.
  // The middleware stamps the path; `shopConsolePath` keeps it same-origin and
  // inside the console, falling back to Today.
  if (!user) redirect(loginRedirectPath(shopConsolePath((await headers()).get(REQUEST_PATH_HEADER))));
  const supabase = await createClient();
  // The App Store / Play Store shell has no Plan row (lib/store-shell.ts).
  const storeShell = await isStoreShellRequest();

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
    context: { hasVendor: true, vendorName: null, isAdmin: false, canOpenShop: false, shops: [] },
  };

  // Server-render timing (2026-07-01) — one structured stdout line per layout
  // render → log drain. See lib/server-timing.ts.
  const timer = new ServerTimer('vendor-dashboard/layout');

  // Vendor profile (own or via team membership) — drives service-aware nav +
  // the tier/wallet read below. Kicked off on its own (not folded into the
  // big Promise.all) so the tier/wallet queries below can chain directly off
  // it instead of waiting on the whole batch — see the latency note below.
  const vendorProfilePromise = fetchOwnVendorProfile(supabase, user.id).catch(() => null);

  // Sidebar chrome data (proto-shell) — the identity card + footer chips.
  //   • tier      — soft-probed tier_state (not in the shared profile select),
  //                 normalized in VendorSidebarFooter. Fail-soft to null so the
  //                 sidebar never blocks on a probe error.
  //   • vendorId  — carried out so the tier-lapse sweep below can gate on it.
  //
  // ⚠ THE WALLET READ THAT SHARED THIS PROBE IS GONE (2026-08-08). It selected
  // vendor_wallets.purchased_tokens/earned_tokens on EVERY layout render — and
  // this layout re-renders server-side on every sidebar navigation, since it
  // reads cookies via getCurrentUser(). Its last consumer, the sidebar token
  // pill, was deleted 2026-08-07 with the token economy (see the
  // VendorSidebarFooter docblock); the query outlived it by a day, paying a
  // round trip per navigation for a value nothing rendered. Tokens are RETIRED
  // (owner lock 2026-07-21: "token can retire, there should be nothing that
  // needs token anymore"; PRs #4220/#4222/#4223 removed the last writers).
  //
  // PERF FIX (2026-07-01, "sidebar nav feels slow"): this used to `await` the
  // whole chrome Promise.all (below) — which includes getSwitcherData()'s own
  // 3-stage sequential chain (membership batch → events → gallery counts) —
  // before even ISSUING the tier query, then awaited it as a 4th sequential
  // round trip. That serialized an independent read behind the single slowest,
  // unrelated fetch in the layout, on every sidebar click. Chaining off
  // vendorProfilePromise directly lets the probe fire as soon as the vendor
  // profile resolves, overlapping with switcherData's remaining stages instead
  // of queuing behind them — cuts one full round trip off the critical path of
  // every sidebar navigation. That still holds with one query instead of two.
  //
  // The same single-row probe also carries the three facts the vendor deal
  // banner resolves against (verification_state · created_at ·
  // last_verified_at) — one read, not two; see lib/promo-free-windows.ts.
  const tierProbePromise = vendorProfilePromise.then(async (vp) => {
    if (!vp?.vendor_profile_id) {
      return {
        tier: null as VendorTier | 'unread' | null,
        storedTier: null as string | null,
        vendorId: null as string | null,
        dealFacts: null as VendorDealFacts | null,
      };
    }
    const vendorId = vp.vendor_profile_id;
    // 🪪 THE ONE PLAN READER (final check A5-G2-01/02): the same read the gates use, promotion applied, and a refused
    // row is `'unread'` (the rail says "—"), never "Free".
    const read = await readVendorTier(supabase, vendorId);
    return { tier: read.tier, storedTier: read.storedTier, vendorId, dealFacts: read.facts };
  });

  // Sidebar Bookings badge — count of inquiry threads still awaiting the vendor's
  // Accept/Decline (inquiry_status='pending'). Real, RLS-scoped, indexed head
  // count chained off the vendor profile (fires as soon as the id resolves, in
  // parallel with the chrome batch); fail-soft to 0 so the badge simply omits on
  // any error — never fabricated. The Threads badge (unread chat threads) uses
  // the existing countUnreadMessages RPC in the batch below.
  // CYC-14 (16 Nov 2026) + the #7898 audit: the badge counts by the SAME rule as Today's cards (`isNewInquiry`) —
  // pending, unanswered, and its event not already booked — in ONE exact head count (no row cap, no admin client).
  // "Booked" is the database's own `current_vendor_booked_event_ids()` (the RLS helper; EXECUTE is granted to the
  // signed-in role), read in parallel with the shop, so the badge waits on nothing new. A refused booked read only
  // widens the count back to "pending and unanswered" — logged, never a fabricated 0.
  const bookedEventIdsPromise = Promise.resolve(supabase.rpc('current_vendor_booked_event_ids'))
    .then(({ data, error }) => {
      if (error) {
        console.error('[supabase-error] app/vendor-dashboard/layout.tsx · rpc:current_vendor_booked_event_ids', error);
        return [] as string[];
      }
      return bookedEventIdsOf(data);
    })
    .catch(() => [] as string[]);
  const bookingsPendingPromise = Promise.all([vendorProfilePromise, bookedEventIdsPromise])
    .then(async ([vp, booked]) => {
      if (!vp?.vendor_profile_id) return 0;
      let q = supabase
        .from('chat_threads')
        .select('thread_id', { count: 'exact', head: true })
        .eq('vendor_profile_id', vp.vendor_profile_id)
        .eq('inquiry_status', 'pending')
        .eq('kind', 'supplier')
        .is('archived_at', null)
        .is('vendor_first_reply_at', null);
      if (booked.length > 0) q = q.not('event_id', 'in', `(${booked.join(',')})`);
      const { count, error } = await q;
      if (error) console.error('[supabase-error] app/vendor-dashboard/layout.tsx · from:chat_threads.select', error);
      return error ? 0 : count ?? 0;
    })
    .catch(() => 0);

  // 🗂 THE COORDINATOR'S DOOR is no longer read here (THE ONE BUILD, 8 Nov 2026): it fed only the Hub TAB, and the Hub
  // left the bar (owner 7 Nov, "remove hub"). The door is Today's "Events you run" (`lib/events-you-run.server.ts`,
  // read by Today itself) and the client's Hub page — one read fewer on every supplier page.

  // Single parallel batch for all chrome data with no inter-dependency. The
  // nav-registry overrides (getNavSlotMap) used to run sequentially near the
  // bottom of the layout — it has no dependency on anything, so it joins the
  // batch here (2026-07-01 perf) and stops sitting on the critical path.
  const [
    profileRes,
    unreadCount,
    switcherData,
    vendorRole,
    vendorStanding,
    vendorProfile,
    navSlots,
    tierProbe,
    threadsUnread,
    bookingsPending,
  ] =
    await timer.track('chrome', () => Promise.all([
      // ⚡ The render's one read of this row (`lib/user-row.ts`) — the account switcher beside it reads the same promise.
      getUserRow(user.id),
      // ⏰ A due "Remind me" lands in the bell on this render (Unichat H1; cron-free, never throws) — then the count.
      deliverDueChatReminders(supabase, user.id).then(() => countUnread(supabase, user.id)),
      getSwitcherData(user.id).catch((err: unknown) => {
        logQueryError(
          'VendorDashboardLayout (getSwitcherData threw)',
          err instanceof Error ? err : new Error(String(err)),
          { user_id: user.id },
          'graceful_degrade',
        );
        return minimalSwitcherFallback;
      }),
      // Vendor team role for the role-aware nav shell (owner/admin = full nav,
      // agent/viewer = scoped). Resolved here so both the sidebar + bottom-nav
      // render from one source.
      resolveVendorRole(supabase, user.id),
      // 🧑‍🤝‍🧑 The person's supplier role (six roles, owner 19 Nov 2026) — WHICH destinations each role gets. Null
      // (unread) falls back to the rank rule above, which fails closed for everyone but a manager.
      resolveVendorStanding(supabase, user.id).catch(() => null),
      // Vendor profile (own or via team membership) — drives service-aware nav:
      // Repertoire only exists for music acts (owner directive 2026-06-13).
      // Defensive .catch(): nav gating must never crash the layout.
      vendorProfilePromise,
      // Nav registry: admin-managed name+icon overrides, resolved server-side
      // and handed to the (client) vendor nav. Cached via NAV_REGISTRY_TAG,
      // fails open. No dependency → batched here rather than run sequentially.
      getNavSlotMap(),
      tierProbePromise,
      // Threads badge — unread chat threads for this user (existing graceful RPC,
      // already used on the couple chrome). Independent of the vendor profile.
      countUnreadMessages(supabase, user.id),
      // Bookings badge — pending-inquiry count (chained on the vendor profile).
      bookingsPendingPromise,
    ]));
  // ✉ Event Crew and Marketing have no clients: their Chats hold only the groups a host put them in, so the envelope
  // stands only when there is one. A read that failed keeps it, and the page says it couldn't load.
  const showsChats = !vendorStanding || dutyMay(vendorStanding.duty, 'clients') || (await readMyShopGroups().catch(() => null))?.length !== 0;
  const profile = profileRes.data;
  // An Account Manager answers his own clients' payments and can't see the shop's bank: the page names who can.
  const moneyCheckWith = vendorRole === 'agent' && tierProbe.vendorId ? await shopMoneyPeople(tierProbe.vendorId).catch(() => null) : null;
  // 🔁 Asked once when the agreement on record is not to the Terms in force; a failed read is not asked.
  const termsAsk = needsTermsAgreement(profile, { isAnonymous: !!user.is_anonymous });

  /*
    🧑‍🔧 A HELPER'S HUB TAB IS GONE (THE ONE BUILD, 8 Nov 2026 — the Hub left the bar). A scoped teammate gets Today ·
    Clients on every day; the sequential day read that decided their Hub tab (`fetchVendorRoomEvents`) is deleted with
    it — one trip fewer, in single file, on every page a helper opens. Their door to the scanner is Today's next-event
    card and their client's Hub page, both scoped by the per-event grant.
  */
  /*
    ⚠ `showRepertoire` (isMusicVendor) WAS COMPUTED HERE AND IS GONE
    (One Shell slice 2, 2026-08-14). It gated a NESTED 'repertoire' child row,
    and nested children stopped existing when the owner locked the five-page
    IA on 2026-07-12 — so it has been reaching a filter with nothing to filter
    for a month. The music-only rule itself is untouched and still enforced
    where it matters, on the Repertoire surface and in the hub that offers it.
  */

  // 🧰 BASIC SETUP FIRST (owner 2026-10-29: "complete the basic setup of their shop. Which is a must before they can
  // do anything"). ONE decision for the whole tree, from the shop row already read above (no new request): an owner
  // or admin whose `businessProfileChecklist` is not complete is held on the setup — `BasicSetupHold` draws "Finish
  // your basic setup first" on every page but the open ones (`lib/basic-setup-gate.ts`). A helper, an unread row,
  // and a complete shop are never held.
  const setupHold = basicSetupHoldOf({
    // Measured = the shop row in full AND the probe that carries `verification_state` (Today's own "verified" — it
    // draws the six steps only while that is not 'verified', so the hold uses the same word).
    measured: !!vendorProfile && !vendorProfile.legacy_read && tierProbe.dealFacts !== null,
    canManage: canManageVendor(vendorRole),
    verified:
      tierProbe.dealFacts?.verification_state === 'verified' || vendorProfile?.public_visibility === 'verified',
    checklist: vendorProfile ? businessProfileChecklist(vendorProfile) : null,
  });

  // The name the rail's context group announces the shop by. Never blank and
  // never an id — a rail heading reading `s89v-…` is worse than a plain word.
  const vendorSidebarName =
    vendorProfile?.business_name ?? profile?.display_name ?? profile?.email ?? 'Supplier';

  /*
    ⚠ THE IDENTITY PLAQUE'S AVATAR, ITS "Verified vendor" LINE AND THE LOGO
    PRESIGN THAT FED THEM WERE REMOVED HERE (One Shell slice 2, 2026-08-14),
    with the `<SidebarShell>` rail that hosted them. The plaque's real JOB was
    to open the account panel, and that panel is not lost: the top bar's
    `<AccountSwitcher>` below is no longer `lg:hidden`, so the same panel — and
    the only Sign out on this surface — is one press away at every width, which
    is exactly the reachability contract the launcher's rail is held to.
    The shop's name still leads the rail, from the context group's own header.
  */

  // ⚠ THE evaluate_earned_token_expiry SWEEP THAT SAT HERE IS GONE (2026-08-08),
  // together with the wallet read that gated it (see the probe above). It was
  // already a guaranteed no-op twice over: tokens are RETIRED (owner lock
  // 2026-07-21), and `20270406637718_tokens_never_expire.sql` had already
  // extended every live voucher to a 2999 sentinel, so there is no expiry left
  // to evaluate. All it could still do was fire a background write RPC after
  // the response on any vendor holding a stale non-zero earned balance.
  //
  // The post-response `after()` pattern it demonstrated is NOT gone — the tier
  // lapse sweep below is the live user of it, and the ghosting / creator-offer /
  // booking-fee sweeps further down use the same cron-free shape.

  // Login-driven vendor TIER lapse (no cron) — post-response, downgrade-only,
  // idempotent. sweep_vendor_tier_expiry reverts a tier past its tier_expires_at
  // (solo/pro/enterprise → verified-or-free). Deferring to after() keeps it off the render path of a
  // layout that re-renders on every navigation; `supabase` is captured in the
  // closure (holds the access token in memory), so the post-response call still
  // authenticates. Only fired for a sweepable PAID tier — for free/verified it
  // is a guaranteed no-op, so skip the pointless background write. The
  // api_access gate already denies expired access inline; this reconciles
  // tier_state so a lapsed vendor stops reading Pro/Ultra ceilings.
  if (
    tierProbe.vendorId &&
    // 🔑 One list with the SQL (`lib/vendor-tier-lapse.ts`). This line used to be an inline ['pro','enterprise'],
    // so a Solo plan — which the sweep has lapsed since 20271286893359 — was never asked to (Lane G rows 14–15).
    tierMayLapse(tierProbe.storedTier)
  ) {
    const vendorId = tierProbe.vendorId;
    after(async () => {
      await supabase
        .rpc('sweep_vendor_tier_expiry', { p_vendor_id: vendorId })
        .then(() => undefined, () => undefined);
    });
  }

  // 👤 A SMALLER PLAN PAUSES THE EXTRA SEATS (supplier roles d–h (g), owner 21 Nov — overturns ruling 5683) — the same
  // cron-free, post-response, idempotent shape as the lapse sweep above: the visiting shop's seats are set against its
  // LIVE plan (newest pause first; a plan with room brings them back), and a paused seat's clients move for now.
  if (tierProbe.vendorId) {
    const shopId = tierProbe.vendorId;
    after(async () => {
      const { maybeReconcileSeatPauses } = await import('@/lib/seat-pause.server');
      await maybeReconcileSeatPauses(shopId);
    });
  }

  if (profile?.deleted_at) {
    await supabase.auth.signOut();
    redirect('/login?error=Account+deleted');
  }

  // Login-driven ghosting check (no cron) — after the response, once per login
  // (gated inside the helper). Vendor side: nudge if inquiries they received
  // sit unanswered past the threshold.
  after(() => runLoginGhostingCheck(user.id));
  // Expired creator-offer sweep (Creator Economy P1) — CRON-FREE, same pattern:
  // an unanswered discount offer past its window RELEASES the vendor's held reach
  // token (refund). Global + idempotent; any vendor's visit sweeps the fleet.
  after(() => maybeSweepExpiredCreatorOffers().catch(() => {}));
  // "Your credit is about to expire" (owner 2026-08-28: tell them, before the
  // money goes) — CRON-FREE, fleet-wide, and deliberately NOT scoped to the
  // visiting shop. The shops that lose credit are the ones NOT opening this
  // page, so a per-visitor sweep would warn exactly the shops in no danger.
  // Claimed by a conditional UPDATE inside the helper, so one instance sweeps.
  // It cannot live in sweep_vendor_tier_expiry: that runs on the first visit
  // AFTER a term ends, which is the same page load that takes the money.
  after(() => maybeSweepVendorCreditWarnings().catch(() => {}));
  // 🎁 A gifted plan says "ends soon" 7 days and 1 day before it ends (owner 14 Nov 2026) — the same fleet-wide,
  // cron-free shape: the shop that needs telling is the one not opening this page. Once per stage, claimed per gift.
  after(() => maybeSweepPlanGiftEndingNotices().catch(() => {}));
  // PR-H · nudge at 24 hours, close at 48 (owner 2026-08-28). Mounted in BOTH layouts on purpose:
  // the DB compare-and-swap picks exactly one winner per gap window, and an
  // admin-only mount would wait for an admin page view — production is
  // pre-launch-quiet, so a supplier's 7-day fuse would hang on somebody
  // opening /admin. NOT flag-gated: closing a stale request is safe either
  // way, and a gated sweep strands every in-flight request when the flag
  // goes back off.
  after(() => maybeRunLockRequestExpiry().catch(() => {}));
  // S40 — the deletion-handshake reminder. Mounted here AND on the admin
  // layout, same reasoning as the lock-request nudge directly above.
  after(() => maybeRunDeletionRequestNudge().catch(() => {}));
  after(() => maybeRunBookingEndAsksStep().catch(() => {}));
  // Booking-fee notification sweep (CRON-FREE · surfacing layer). Because the
  // fee-charge create path is a parallel lane we must NOT hook, the vendor's
  // "your booking fee is due" notification is DERIVED post-response from the
  // existence of an unpaid vendor_booking_fee order — idempotent + flag-gated
  // inside the helper, so it never double-notifies and no-ops when the fee
  // system is dark.
  after(() => maybeSweepVendorBookingFeeNotifications(user.id).catch(() => {}));

  // Deposit-acknowledge catch-up (CRON-FREE · same shape as the sweep above).
  // A booking this supplier acknowledged that carries no live fee charge is one
  // whose acknowledge effects never ran — the 2026-09-18 first booking was
  // acknowledged through the payment card, which stamped the row and ran
  // nothing. The effects are idempotent, scoped to the caller's own bookings,
  // flag-gated inside, and every run is recorded.
  after(() => maybeCatchUpAcknowledgedDeposits(user.id).catch(() => {}));

  // 💸 The fee is made at the YES since 2026-10-12 (owner #1). A booking this
  // shop agreed to (or whose Locked QR a couple claimed) before that shipped —
  // or whose mint failed mid-way — has no charge, and "no charge" no longer
  // unlocks the event. This makes it, for the signed-in shop's own handshaken
  // bookings only; idempotent like the sweep above.
  after(() => maybeCatchUpHandshakesWithoutFee(user.id).catch(() => {}));

  // 🔴 Unbilled booking-fee repair (CRON-FREE · FLEET-WIDE · claimed).
  // The catch-up directly above heals "a booking with no charge". This heals
  // the OTHER absence: a charge that IS open and owed whose BILL was never
  // raised, because the collector opens the charge through the RPC first and
  // can fail at five points before the order and payment rows exist. It is
  // deliberately NOT scoped to the visiting shop — a supplier who was never
  // billed has been told nothing is owed and has no reason to open this page,
  // so a per-visitor sweep would reach everyone except the shops it is for.
  after(() => maybeRunUnbilledFeeRepair().catch(() => {}));
  after(() => maybeRunTopUpUnlist().catch(() => {}));
  // CTRL-B3 build 5. Dual-mounted like the repair above, and for the same
  // reason: the meter this feeds belongs to SUPPLIERS, so it must not depend
  // on an admin opening one particular screen. `claim_periodic_job` makes the
  // second mount free — whichever surface is loaded first takes the window.
  after(() => maybeRefillPriceBands().catch(() => {}));
  // A supplier's event photo goes on its page once the guests' 7-day notice has passed (owner 2026-10-03). Dual-mounted
  // with the admin layout for the same reason as the two above: it serves suppliers, so it must not wait on an admin.
  after(() => maybeRunSupplierPagePublish().catch(() => {}));

  // Vendor-access gate — canonical rule: a user has access if they own a
  // vendor_profiles row OR sit on any vendor_team_members row. getSwitcherData
  // resolves this via fetchUserRoleSummary internally and surfaces it as
  // context.hasVendor. Matches what the unified AccountSwitcher uses for the
  // "Shop console" target.
  //
  // 🏪 NO SHOP YET → OPEN ONE, never the couple board (supplier gate audit G7, 2026-11-02; owner "Onboarding via
  // creating new account"). A signed-in account with no shop reaches here from `/signup?as=vendor` while signed in and
  // from `accountHomePath('vendor')`; sending it to `/dashboard` dropped a supplier on the couples' screens with no way
  // to the shop set-up. `/open-shop` is that set-up, and it sends anyone who already has a named shop back here, so the
  // two cannot loop.
  //
  // 🔒 ONLY A PROVEN ABSENCE GOES TO THE WIZARD (`the-open-shop-redirect-is-a-proven-absence.test.ts`). A refused role
  // read can ALSO answer `hasVendor: false` (`getDashboardShell`'s fallback) — but it then holds `canOpenShop: false`,
  // which is true only when the shop list was MEASURED (`lib/roles.ts`, fails closed). So `no-vendor` = measured and
  // none; anything unmeasured goes to `/dashboard` as before, never to the create-a-shop wizard.
  const vendorAccess = switcherData.context.hasVendor ? 'vendor' : switcherData.context.canOpenShop ? 'no-vendor' : 'unmeasured';
  if (vendorAccess === 'no-vendor') redirect('/open-shop');
  if (vendorAccess === 'unmeasured') redirect('/dashboard');

  // The supplier's own rows in the account sheet: Settings alone (five tabs, owner 1 Dec 2026 — drawing frame `avatar`:
  // Settings · My Home · Sign out; every other room has its home on a tab). No read — the role is already here.
  const switcherShopRows =
    // FAILS CLOSED (supplier batch walk R6): a role that could not be read is NOT an owner — `resolveVendorRole`
    // already answers 'admin' for a founding owner with no membership row, so null means "not proven", and an
    // unproven person gets the least-privileged sheet (the pages stay gated on their own either way).
    canManageVendor(vendorRole) ? supplierAvatarRows({ storeShell }) : scopedMemberAvatarRows();

  // Top bar — right-aligned utilities cluster. AccountSwitcher pill is
  // mobile-only (lg:hidden); desktop users open the same panel from the
  // SwitcherPlaqueTrigger business plaque in the sidebar header
  // (Plaque-as-Menu, council 2026-07-16).
  /*
    ─── THE SHOP'S OWN TOP-BAR CLUSTER (One top bar, 2026-08-14) ────────────
    Handed to the SHARED bar through `topBarSlot`, which supplies the wordmark,
    the search and "+ Create" this doorway never had. Every control below is
    unchanged, including the AccountSwitcher that carries the ONLY Sign out on
    every vendor screen.

    🔑 IT LEFT `SidebarShell`'s `topBar` SLOT — and that slot no longer exists.
    After slice 2 stood its rail down, that shell kept two jobs: the sticky
    hide-on-scroll bar and the `<main>` carrying `.sn-vt-page`. The shared bar
    took the first (same hide-on-scroll rule, owner 2026-06-15); the content
    wrapper further down took the second, and the shell was deleted on
    2026-08-15.
  */
  const topBar = (
    <div className="flex items-center gap-2">
      {/* The mobile "More" overflow link was removed 2026-07-16 with the /more
          landing it opened — under the 5-page IA the bottom nav already covers
          every hub, and every deeper surface lives as a tab inside its hub. */}
      {/*
        ✉ THE ENVELOPE — MESSAGES, ONE TAP FROM EVERY SUPPLIER PAGE (S-PR0,
        corpus SUPPLIER_DASHBOARD_REDESIGN_2026-10-08 § 1 + § 3 "Shell on every
        page: … envelope (unread badge) · avatar"). The SAME live badge the
        couple's event bar carries (`UnreadMessagesBadge`, not a second one),
        seeded from the `countUnreadMessages` read this layout already makes
        for the phone bar — no new query. It lands on CHATS, the supplier's
        full-screen inbox (`SUPPLIER_CHATS_HREF`, owner 2026-11-06: "Why is it
        still jumping to customer events") — never Customers › Events again.

        🔔 THE BELL STAYS BESIDE IT FOR NOW. The redesign's shell draws the
        envelope and the avatar only, and files the notification list under
        Settings › Notifications › Recent — a page that does not exist until
        S-PR9. Taking the bell away before then would leave an unread
        notification with no badge anywhere, and `one-top-bar.test.ts` holds
        the bell on every signed-in tree. It goes when its new home ships.
      */}
      {/* ✉ NO NUMBER ON THE ENVELOPE (five tabs, owner 1 Dec 2026): the Clients cell keeps the only unread count —
          one count, one place. The envelope is the plain door to Chats. */}
      {showsChats ? (
        <UnreadMessagesBadge
          userId={user.id}
          initialUnread={threadsUnread}
          href={SUPPLIER_CHATS_HREF}
          tour="supplier-messages"
          count={false}
        />
      ) : null}
      <UnreadBellBadge
        userId={user.id}
        initialUnread={unreadCount}
        href="/vendor-dashboard/notifications"
        ariaBaseLabel="Notifications"
        ariaUnreadSuffix="unread"
        who={placeWhoFromSwitcher(switcherData)}
      />
      {/* The SHOP's name, not the person's (the redesign's shell: "SETNAYAN ·
          shop name"). The person is the avatar beside it. */}
      <span className="hidden max-w-[14rem] truncate text-sm text-ink/70 sm:inline" data-supplier-shell-shop="">
        {vendorSidebarName}
      </span>
      {/*
        SIGN OUT USED TO SIT HERE, LOOSE IN THE TOP BAR — retired 2026-08-13
        (Redesign Session 6, "the seam"), the same removal as the admin
        doorway's. Owner: *"sign out lives under the avatar and nowhere else."*
        Still one press away on every vendor screen: the rail's business plaque
        and the mobile AccountSwitcher pill directly below both open the
        account panel, which carries it.
        `app/_components/auth/seam-invariants.test.ts` fails if it returns.
      */}
      {/*
        🔑 NO LONGER `lg:hidden` (One Shell slice 2, 2026-08-14). It was
        mobile-only because desktop opened the same panel from the sidebar's
        business plaque — and that plaque left with the sidebar. This panel
        carries the ONLY Sign out on every vendor screen (owner 2026-08-13:
        "sign out lives under the avatar and nowhere else"), so leaving the
        breakpoint gate here would have stranded every desktop vendor with no
        way to sign out and no error to notice. Matches what the account
        spokes already render at all widths.
      */}
      <AccountSwitcher
        data={switcherData}
        shopRows={switcherShopRows}
        here="shop"
        activeShopId={vendorProfile?.vendor_profile_id ?? null}
      />
    </div>
  );

  timer.flush();

  return (
    <div className="app-surface">
      {/* 📶 Tell the worker who is signed in — any other account's saved event pages are erased (EV3). */}
      <OfflineViewerScript viewer={user.id} />
      {/*
        ── ONE SHELL, SLICE 2 (2026-08-14) ──────────────────────────────────
        The shared front-door rail wraps the vendor tree, carrying this
        person's own rows (their events, their Alaala, their story, their
        shop, HQ) with the shop's own five PUSHED IN underneath. A supplier
        moving between their shop and their own account no longer watches the
        furniture change. Owner 2026-08-13; `ONE_SHELL_PLAN_2026-08-13.md`.

        ⚠ AT WIDTHS BELOW 701 THIS WRAPPER PAINTS NOTHING AT ALL — the app
        variant is inert there by design, and the phone keeps its locked
        bottom-bar grammar. Nothing about this change reaches a phone.
      */}
      <AppRailShell
        /* 🖥 THE SUPPLIER DASHBOARD IS THE DESKTOP SYSTEM FROM 701 (owner 2026-10-22/23, area 3 of "DESKTOP COVERS THE
           WHOLE APP" — prototype `desktop_layouts_2026-10-22.html` family 2: "the same shell as the couple's"). The
           couple's line, handed to the shell AND the dock below: the 72-px strip replaces the phone's bar from 701,
           every Sheet is the 440 right panel from 701. Below 701 nothing moves. */
        boundary="tab"
        /* 📌 FROM 701 THE BAR IS THE PAGE'S PINNED ROW (supplier dashboard v13, owner 2026-10-29 "desktop mode is
           wrong" · "and tablet"; prototype approved). The rail runs the window's full height (≥1100 icon + word, 701–1099
           the 72-px strip) and the ONE bar sits over the content column: the page's search · ⇅ · ＋ (its thumb row, moved
           up) and this layout's own cluster RIGHT — the same bell, ✉ and avatar, not copies. The phone (<701) is
           untouched. 🔒 the-supplier-frame-holds.test.ts */
        pinnedBar={{
          /* ✂ THE PAGE MENU ▾ LEFT (five tabs, owner 1 Dec 2026 — brief § 11.1 "Page ▾ menu: removed entirely"): every
             row it held has a home on a tab. The row stays — the thumb rows' tools and the Hub's ▾ still seat in it —
             so its left is only the Hub's slot (`HubEventMenu` / `EventHubBar` portal into `[data-pin-lead-hub]`). */
          lead: <span className="min-w-0" data-pin-lead-hub="" />,
        }}
        /* FOCUS (owner 2026-09-21): inside the shop the rail is its own menu
           plus one row back to My Home. */
        focus={{ href: '/dashboard', label: 'My Home', caption: 'Home' }}
        railContext={
          /*
            🔴 RAW VALUES ONLY — THIS LAYOUT IS A SERVER COMPONENT.
            It used to build the finished row list here, which meant calling
            `navIconComponent` (a client module) on the server. That throws,
            and from 2026-08-14 to 2026-08-15 it answered every one of a
            supplier's 63 screens with the full-page error card. The rail is a
            client component and resolves its own rows now; these four props
            are the SAME four the phone's bottom bar below already receives.
            Never pass a built `destinations` list back in.
          */
          <VendorRailContext
            shopName={vendorSidebarName}
            role={vendorRole}
            duty={vendorStanding?.duty ?? null}
            navSlots={navSlots}
            bookingsBadge={bookingsPending}
            threadsBadge={threadsUnread}
          />
        }
        topBarSlot={topBar}
        /* ✂ NO "+ Create service card" IN THE BAR (five tabs, owner 1 Dec 2026): the Service cards tab's one main button,
           "Add a service card", is its one home (brief § 11.1). The bar is ✉ · 🔔 · avatar. */
      >
      {/*
        ─── `<SidebarShell>` IS RETIRED (2026-08-15) — ITS LAST THREE JOBS ARE
            HERE ───────────────────────────────────────────────────────────
        Slice 2 stood its rail down and slice 4 handed the sticky bar to the
        shared one, leaving the shell rendering no `<aside>` at any width and
        existing only for what this wrapper now carries. Each of the three
        would have vanished WITHOUT AN ERROR:

         1. `.sn-ambient` — the warm Atelier ground. It sat on the shell's own
            root INSIDE the content column, so it paints over the rail's cream.
            This tree's outer `<div>` sets no background at all, so dropping it
            would have put every one of a supplier's 63 screens on plain white.
            🔑 The admin tree's copy sits on its OUTERMOST div, where the rail's
            own background covers it — the same class, a different job. Not
            interchangeable, so not copied.
         2. `.sn-vt-page` — the ONE element in the app with
            `view-transition-name: sn-page`, which the phone's bottom-nav
            carousel freezes the document around. It wraps at ALL widths, not
            just desktop; losing it leaves the tap animating NOTHING.
         3. THE `<main>` LANDMARK. The shared shell renders a `<div>` in its app
            variant because the host owns the landmark, so this must be a
            `<main>` — a `<div>` here would leave the tree with NONE.

        ⚠ THEY STAY TWO ELEMENTS, NOT ONE TIDY WRAPPER. Merging the ground into
        the named element puts the painted slab inside the view-transition
        snapshot, so the background would SLIDE with the page instead of
        standing still behind it.
      */}
      <div className="sn-ambient min-h-svh">
        <main className="sn-vt-page">
          {/* Pad the bottom on mobile so BottomNav doesn't cover the last
              row of content. The desktop offset is the rail's grid now; what
              is left at every width is the floating thumb row's measured room
              (`--sn-thumb-room`, lib/thumb-room.ts). */}
          <div className="pb-[max(calc(env(safe-area-inset-bottom)+92px),var(--sn-thumb-room,0px))] tab:pb-[var(--sn-thumb-room,0px)]">
            {/* 🔔 The supplier pages' TOP for notices (one notice system, owner approved 14 Nov 2026) — every page but
                Today, whose top sits under the photo (badge-earned-line.tsx). */}
            <VendorNoticeTop />
            {/* Around the panel too: a client or a chat opened on top answers payments as its own page does. */}
            <MoneyCheck who={moneyCheckWith}>
              <BasicSetupHold hold={setupHold} fields={setupHold && vendorProfile ? setupFieldData(vendorProfile) : null}>{children}</BasicSetupHold>
              {/* ⚠ Never bare in this <div>: a late child here has React begin the <div> again (see `Arriving`). */}
              <Arriving>{rise}</Arriving>
              {/* 🚪 A press on a link to a page that opens on top opens it over this screen (`lib/supplier-panels.ts`). */}
              <SupplierPanelDoors />
            </MoneyCheck>
            {/* Live vendor deal — an OFFER, registered for the END of the page (one notice system). Self-gates to null when
                PROMO_FREE_WINDOWS_ENABLED is off or nothing is granting THIS vendor right now. */}
            {/* ⚠ ITS OWN BOUNDARY. This one reads the database, so on a slow read it is a late child of this <div>
                too, and the page need not wait for an offer. */}
            <Suspense fallback={null}>
              <PromoFreeWindowBannerVendor facts={tierProbe.dealFacts} />
            </Suspense>
            <NoticeSlot place="end" className="mt-6 px-4" />
          </div>
        </main>
      </div>
      </AppRailShell>
      {/* Mobile BottomNav — sits outside the rail's content column so it
          doesn't inherit it. The dock carries the shell's line (`boundary="tab"`,
          hidden from 701) — the bar used to dock ITSELF at the default 1024,
          which would draw the phone bar under the strip in the tablet band. */}
      <BottomDock boundary="tab">
        <VendorBottomNav
          role={vendorRole}
          duty={vendorStanding?.duty ?? null}
          navSlots={navSlots}
          bookingsBadge={bookingsPending}
          threadsBadge={threadsUnread}
        />
      </BottomDock>
      {/* 📲 What the account has, preloaded once the page is idle — the supplier
          app, plus the host app when they also host an event (owner 2026-10-02,
          "THE PRELOAD FOLLOWS WHAT THE ACCOUNT HAS"). From the switcher data
          this layout already read; no new query. */}
      <AppPreload {...appPreloadPlan({ hostEventId: hostedEventOf(switcherData.events), hasShop: true })} />
      {/*
        ── THERE IS NO FAB HERE, AND THAT IS DELIBERATE (owner, 2026-09-22:
        "delete fab") ──────────────────────────────────────────────────────
        The vendor doorway carried a NAV-2 floating action — `VendorNavFab`,
        "Check inquiries" → `/vendor-dashboard/bookings` — owner-picked on
        2026-06-21 because answering an inquiry is a supplier's most
        time-sensitive job. That reasoning stands; what changed is where the
        inquiries are. Since the Today desk was renamed to "Needs your answer"
        it IS the list of everything waiting on this shop, at the top of the
        page a supplier lands on. A floating button that jumps to a subset of
        the list you are already reading is a door into the room you are
        standing in.

        🪤 NO DOORWAY HAS ONE NOW. The couple's `CustomerNavFab` went 2026-10-01,
        and the admin's `AdminNavFab` — the last mount of the shared `NavFab`
        primitive — retired with the five-tab admin (owner 13 Nov 2026), so the
        primitive is deleted too. Do not "restore the missing fab".
      */}
      {/* Push notification opt-in banner. Client-only; renders null once the
          vendor has granted push permission or dismissed the prompt. */}
      <PushNotificationRegistrar />
      {/* Vendor welcome tour (W5-B 2026-08-24) — couple, admin and guest each
          had one; the vendor had none. Gated on the tour_seen_keys already
          fetched in this layout's batched users select, mirroring the couple
          and admin layouts (never a second read per render). */}
      {!termsAsk && !(profile?.tour_seen_keys ?? []).includes('vendor_welcome_v1') ? (
        <GuidedTour tourKey="vendor_welcome_v1" completeAction={completeTour} />
      ) : null}
      {/* 🔦 The supplier's spotlight journey — Today → Shop → services → Customers → payday (owner
          2026-10-02). In the layout so it carries across pages. The old welcome above stays off. */}
      {/* It walks a new shop's own set-up, so it starts by itself for the owner only. A teammate still has "Show me around". */}
      {!termsAsk ? <Spotlight tourKey="supplier_spotlight_v1" seenKeys={profile ? (profile.tour_seen_keys ?? []) : null} mayStart={async () => vendorProfile?.user_id === user.id} replay /> : null}
      {/* 🔦 The journey above is THE supplier tour. The seven per-page tours (Shop · Dates · Money · Hub · Today ·
          Clients · Collections) were retired with their mount (W1-B14, owner 16 Nov 2026: delete them). */}
      {/* 🔁 One-time Terms re-ask — a supplier is an account too (lib/terms-agreement.ts `needsTermsAgreement`). */}
      {termsAsk ? <TermsReacceptSheet neverAgreed={neverAgreedToTerms(profile)} /> : null}
    </div>
  );
}
