import '@/app/_base-styles/full';
import { AdminPowersProvider } from '@/app/admin/_components/area-fence';
import { getAdminPowersFor } from '@/lib/admin/can.server';
import { getUserRow } from '@/lib/user-row';
import { WorkSectionLink } from '@/app/admin/_components/work-section-link';
import { WORK_SECTIONS } from '@/lib/admin/work-sections';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { maybeRunLockRequestExpiry } from '@/lib/lock-request-expiry';
import { maybeRunDeletionRequestNudge } from '@/lib/deletion-request-nudge';
import { maybeRunBookingEndAsksStep } from '@/lib/booking-end.server';
import { maybeRunUnbilledFeeRepair } from '@/lib/unbilled-fee-repair.server';
import { maybeRunTopUpUnlist } from '@/lib/booking-fee-top-up.server';
import { maybeRunSupplierPagePublish } from '@/lib/supplier-page-notice.server';
import { maybeRunSupplierStorageMeasure } from '@/lib/supplier-storage-measure.server';
import { maybeRefillPriceBands } from '@/lib/price-band-refill.server';
import { createClient } from '@/lib/supabase/server';
import { runSocialFlush } from '@/lib/social/flush';
import { runAdminDigestFlush } from '@/lib/admin/digest-flush';
import { maybeRecomputeSpotlightAwards } from '@/lib/spotlight-awards';
import { maybeRunFraudClusterSweep } from '@/lib/fraud-cluster-sweep';
import { runSeoPeriodicJobs } from '@/lib/seo/seo-cron-jobs';
import { maybeRunRetentionSweep } from '@/lib/retention-sweep';
import { maybeRunVendorDossierRetention } from '@/lib/vendor-dossier-retention';
import { maybeRunFaceDataRetention } from '@/lib/face-data-retention';
import { maybeRunChatFileExpiry } from '@/lib/chat-file-expiry-sweep';
import { maybeRunPapicCloseSelfieErase } from '@/lib/face-selfie-erase';
import { maybeRunCountdownVideoSweep } from '@/lib/countdown-video-sweep';
import { maybeRunFaceRescan } from '@/lib/face-rescan';
import { maybeRunVendorIdentityRetention } from '@/lib/vendor-identity-retention';
import { maybeRunPapicFullResDrop } from '@/lib/papic-fullres-drop';
import { maybeRunPapicNsfwRescreen } from '@/lib/papic-nsfw-rescreen-sweep';
import { maybeRunGuestDeletedShotSweep } from '@/lib/guest-deletes-own-shot.server';
import { maybeRunPapicUploadSweep } from '@/lib/papic-upload-sweep';
import { maybeRunVenueProbeSweep } from '@/lib/venue-check-sweep';
import { maybeRunDriveCopyRetry } from '@/lib/papic-drive-copy-retry';
import { maybeRunAnonDraftSweep } from '@/lib/anon-draft-sweep';
import { maybeRunPhotoDeliveryDrain } from '@/lib/photo-delivery-drain';
import { maybeRunEmailDeliveryCheck } from '@/lib/email-delivery.server';
import { maybeRunBadgeRewardSweep } from '@/lib/badge-earned.server';
import { maybeReleaseReceivedHolds } from '@/app/admin/payments/received-auto';
import { approvePaymentCore } from '@/app/admin/payments/approve-payment.server';
import { getCurrentUser, loginRedirectPath } from '@/lib/auth';
import { requireAdmin } from '@/lib/admin/require-admin';
import { countUnread } from '@/lib/notifications';
import { placeWhoFromSwitcher } from '@/lib/notification-place';
import { UnreadBellBadge } from '@/app/_components/unread-bell-badge';
import { logQueryError } from '@/lib/supabase/error-detect';
import { GuidedTour } from '@/app/_components/guided-tour';
import { needsTermsAgreement, neverAgreedToTerms } from '@/lib/terms-agreement';
import { TermsReacceptSheet } from '@/app/_components/terms-reaccept/terms-reaccept-sheet';
import { completeTour } from '@/lib/tour-actions';
import { AppRailShell } from '@/app/_components/frontdoor/app-rail-shell';
import { AdminRailContext } from './_components/admin-rail-context';
import { AdminCommandPalette } from './_components/admin-command-palette';
import { AdminSearchBox } from './_components/admin-search-box';
import { ViewAsBar } from './_components/view-as-bar';
import { fetchAdminRows } from '@/lib/admin-map/admin-row-index';
import { fetchLearnedPicks } from '@/lib/admin-search-memory';
import { AdminBottomNav } from './_components/admin-bottom-nav';
import { AdminModeToggle } from './_components/admin-mode-toggle';
import { ADMIN_MODE_COOKIE, readAdminMode } from '@/lib/admin/admin-mode';
import { cookies } from 'next/headers';
import { AdminPinnedRow, AdminThumbRow } from './_components/admin-tab-rows';
import { ADMIN_SETUP_PAGES } from '@/lib/admin/admin-pages';
import { TriangleAlert, Clock } from 'lucide-react';
import { getNavSlotMap } from '@/lib/nav-registry';
import {
  getAdminQueueDigest,
  deriveQueueUrgency,
  type AdminQueueCounts,
  type AdminQueueDigest,
} from '@/lib/admin/queue-counts';
import { AccountSwitcher } from '@/app/_components/account-switcher/account-switcher';
import { getSwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import type { SwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { formatCount } from '@/lib/format-number';

/* 🏷 F-A-20 (admin walk, round 2): every admin tab reads "X · Admin". The admin pages name themselves "X · Admin", and
   the site's own template then added "· Setnayan" ("Work · Admin · Setnayan"), while a page with no title read
   "Setnayan HQ · Setnayan". Under the console the template is the page's own words, and a page with none reads "Admin". */
// The selfie clean-up works for up to 40 s behind the answer (lib/face-selfie-erase.ts), and it is not the only job there.
export const maxDuration = 300;

export const metadata = { title: { absolute: 'Admin', template: '%s' } };

/**
 * Admin layout — the console, under the ONE shell (slice 3, 2026-08-14).
 *
 * Owner, 2026-08-13, over three YouTube screenshots in which the left rail
 * never leaves: *"the sidebar should stay. look at here as we navigate around.
 * what you did was jumping back to the old dashboards. so what we want to see
 * the dashboards converted for this desktop view."* `DECISION_LOG.md`
 * 2026-08-13 · `ONE_SHELL_PLAN_2026-08-13.md` § 2, slice 3.
 *
 * STRUCTURE: `<AppRailShell>` owns the desktop split — the SAME rail a signed-in
 * person saw on the front door and on their own account pages, carrying their
 * events, their Alaala, their story, their shop and HQ. The console's own six
 * menus PUSH IN BELOW those rows through the `railContext` slot
 * (`admin-rail-context.tsx`); nothing above them is swapped out. Below 1024 the
 * shell paints nothing at all and `<AdminBottomNav>` is the whole navigation,
 * exactly as before — the phone's bottom-bar grammar is locked.
 *
 * ── WHAT WENT, AND WHERE ITS JOB WENT ─────────────────────────────────────
 * `<SidebarShell>` + `<AdminSidebar>` + `<DoorwaySidebarHeader>` are no longer
 * mounted here. Three things they quietly owned had to be re-homed rather than
 * assumed, because each would have vanished without an error:
 *
 *  1. THE STICKY TOP BAR + the owner-locked hide-on-scroll rule (2026-06-15) —
 *     briefly `<AdminStickyTopBar>`; from 2026-08-14 THE SHARED BAR owns it,
 *     for all five signed-in trees at once. That component is RETIRED, and its
 *     three responsibilities went with the job rather than being assumed: the
 *     sticky position, the frost, and the `shell-topbar` hide hook the Vendors
 *     takeover injects a rule against (it was two event pages until 2026-08-21,
 *     when the Guests page's unscoped hide was removed). See
 *     `front-door-shell.tsx`.
 *  2. `.sn-vt-page` ON THE CONTENT — the mobile bottom-nav page slide names
 *     exactly one element (`view-transition-name: sn-page`) and freezes the
 *     rest. `NavSlideController` treats `/admin` as a base tab, so losing the
 *     name would have left the tap running a transition that animates NOTHING.
 *     It is on the content wrapper below.
 *  3. THE ACCOUNT MENU ON DESKTOP — it used to be the HQ plaque in the sidebar
 *     header, with the top bar's `<AccountSwitcher>` marked `lg:hidden` as the
 *     mobile twin. The header is gone, so the pill is now shown AT EVERY WIDTH.
 *     🔒 It is the only route to sign-out on this doorway (the loose top-bar
 *     sign-out was retired 2026-08-13, "sign out lives under the avatar and
 *     nowhere else"), so leaving it `lg:hidden` would have stranded it.
 *
 * ⚠ NOT re-homed, because it did not need to be: the `--m-sidebar-*` tokens
 * and the collapse key belonged to the old panel. The rail has its own width
 * behaviour (a 72px icon strip between 1024 and 1280) and its own row grammar.
 *
 * EventSwitcher was retired from this doorway on 2026-06-18 — the unified
 * account panel owns identity + cross-console hopping on all three doorways,
 * consistent with the customer doorway; going HOME is the rail's job.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect(loginRedirectPath('/admin'));
  const supabase = await createClient();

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
    context: { hasVendor: false, vendorName: null, isAdmin: true, canOpenShop: false, shops: [] },
  };

  const [{ data: profile }, unreadCount, switcherData] = await Promise.all([
    // ⚡ The render's one read of this row (`lib/user-row.ts`) — the account switcher beside it reads the same promise.
    getUserRow(user.id),
    countUnread(supabase, user.id),
    getSwitcherData(user.id).catch((err: unknown) => {
      logQueryError(
        'AdminLayout (getSwitcherData threw)',
        err instanceof Error ? err : new Error(String(err)),
        { user_id: user.id },
        'graceful_degrade',
      );
      return minimalSwitcherFallback;
    }),
  ]);

  // Shared admin gate (lib/admin/require-admin.ts · council fix #1): login
  // redirect when signed out, Home when signed in but not admin (Batch 0 · L1,
  // A8 + D6: a 404 stranded the person and filled Problems with not_found). The same cache()'d
  // gate is called by admin PAGES directly, because a layout alone is not a
  // safe auth boundary in front of the service-role client.
  await requireAdmin();

  // The things INSIDE pages — price rows today — so the search can land on one.
  // Plain data only: it crosses the Server→Client boundary to the palette, which
  // is why this is a list of strings and not the catalog objects.
  //
  // ⚠ AFTER THE ADMIN CHECK, NEVER BEFORE IT. This is a service-role read of the
  // whole retail catalog; running it above the gate meant a signed-out request
  // did the work before being turned away. It changed no outcome — the gate
  // still refused — but doing privileged work for a stranger is the wrong
  // default to leave lying around.
  // The box's rows and what it has learned from the admin's own picks (ASK-BRAIN), read side by side.
  const [paletteRows, learnedPicks] = await Promise.all([fetchAdminRows(), fetchLearnedPicks()]);

  // Social auto-publish flush — cron-free: dispatch piggybacks on admin
  // traffic via after(). Fire-and-forget; the 10-min throttle inside
  // runSocialFlush makes this effectively free, and it never throws.
  after(() => runSocialFlush().catch(() => {}));
  // Morning-digest flush (cron-free, throttled, single-claim, OFF by default).
  // Also hooked on the public /explore page so it fires when no admin is around.
  after(() => runAdminDigestFlush().catch(() => {}));
  // Spotlight Awards monthly recompute — cron-free: fires AT MOST once per
  // period per instance on the first admin page view of a new month, then
  // short-circuits. Idempotent (UPSERT) + never throws. The admin "Run now"
  // button is the manual fallback if no admin visits.
  after(() => maybeRecomputeSpotlightAwards().catch(() => {}));
  // Fraud cluster sweep (fake-inquiry protection) — CRON-FREE: refresh the
  // identity-cluster matview + raise concentration WATCH flags (shadow mode).
  // Fired from ADMIN traffic so the heavy matview REFRESH never rides an
  // end-user request; daily DB claim + device-fingerprint gate inside. Never throws.
  after(() => maybeRunFraudClusterSweep().catch(() => {}));
  // PR-H · nudge at 24 hours, close at 48 (owner 2026-08-28). Mounted in BOTH layouts on purpose:
  // the DB compare-and-swap picks exactly one winner per gap window, and an
  // admin-only mount would wait for an admin page view — production is
  // pre-launch-quiet, so a supplier's 7-day fuse would hang on somebody
  // opening /admin. NOT flag-gated: closing a stale request is safe either
  // way, and a gated sweep strands every in-flight request when the flag
  // goes back off.
  after(() => maybeRunLockRequestExpiry().catch(() => {}));
  // S40 — the deletion-handshake reminder. Mounted here AND on the vendor
  // layout, same reasoning as the lock-request nudge directly above: an
  // admin-only mount would leave a supplier's reminder waiting on somebody
  // opening /admin.
  after(() => maybeRunDeletionRequestNudge().catch(() => {}));
  after(() => maybeRunBookingEndAsksStep().catch(() => {}));
  // 🔴 The booking fee is the only revenue path, and it could open without ever
  // being billed: the collector opens the charge through the RPC first and can
  // fail at five later points, leaving a `pending` charge with no `orders` row
  // — a supplier shown nothing owed, and no screen anywhere saying so.
  // Mounted here AND on the vendor layout, same reasoning as the two above; the
  // DB claim picks one winner per window. Flag-gated inside.
  after(() => maybeRunUnbilledFeeRepair().catch(() => {}));
  after(() => maybeRunTopUpUnlist().catch(() => {}));
  // CTRL-B3 build 5. Dual-mounted like the repair above, and for the same
  // reason: the meter this feeds belongs to SUPPLIERS, so it must not depend
  // on an admin opening one particular screen. `claim_periodic_job` makes the
  // second mount free — whichever surface is loaded first takes the window.
  after(() => maybeRefillPriceBands().catch(() => {}));
  // SEO health audit + Google Search Console pull — CRON-FREE: admin traffic +
  // a daily DB claim (replaces the retired /api/cron/seo-{health,gsc}). Both
  // feed /admin/seo; a skipped day only leaves the dashboard a day stale.
  after(() => runSeoPeriodicJobs().catch(() => {}));
  // Weekly destructive ops sweeps (data-retention chat purge + Papic full-res
  // drop) — CRON-FREE: admin traffic + a WEEKLY DB claim (replaces the last two
  // Vercel crons). Both keep their own safety (legal-hold exclusion / kill-switch
  // + per-run limit); the routes are retained as manual/curl triggers. Never throws.
  after(() => maybeRunRetentionSweep().catch(() => {}));
  // Deep Search dossier TTL (RA 10173 storage-limitation) — CRON-FREE: admin
  // traffic + a WEEKLY DB claim. Purges web-research dossiers past 180 days.
  after(() => maybeRunVendorDossierRetention().catch(() => {}));
  // Guest face data (RA 10173 · SPI) — CRON-FREE: admin traffic + a WEEKLY DB
  // claim. Deletes the vector, the enrollment row and the source selfie three
  // months after the event ENDS, the period the NPC pack declares and nothing
  // enforced. Fails closed on any unreadable date; switching it off makes it a
  // DRY RUN, not a no-op.
  after(() => maybeRunFaceDataRetention().catch(() => {}));
  // Chat files 90 days after the event (owner 2026-10-28). OFF until
  // CHAT_FILE_EXPIRY_ENABLED=true — a dry run until then; see the module.
  after(() => maybeRunChatFileExpiry().catch(() => {}));
  // ⏳ The Event Ultra countdown video is kept only until the event day ends (owner, 7 Dec 2026) — an hourly claim,
  // also carried by the home page; the couple is reminded in the app the day before. Never throws.
  after(() => maybeRunCountdownVideoSweep().catch(() => {}));
  // 🧽 The face-tagging selfie ends when the event's Papic closes, twelve hours
  // after the event (owner 2026-09-30) — tags stay. CRON-FREE: a ~30-min DB
  // claim, carried by admin AND public traffic so a quiet console cannot hold a
  // guest's selfie past its close. Never throws.
  after(() => maybeRunPapicCloseSelfieErase().catch(() => {}));
  // 🔁 The ONE face rescan after an event ends (owner 2026-09-30, "2. a"): every
  // photo against every registered selfie, before Papic closes. Sliced — a
  // photo cap + a time budget per ~5-min claim; resumable. Never throws.
  after(() => maybeRunFaceRescan().catch(() => {}));
  // A supplier's raw identity uploads (RA 10173) — CRON-FREE: admin traffic + a
  // WEEKLY DB claim. Deletes government ID / selfie / bank proof / portfolio 90
  // days after the approve-reject decision. DTI, BIR 2303 and the Mayor's Permit
  // are retained SEVEN YEARS and are deliberately untouched, as is the decision
  // record itself.
  after(() => maybeRunVendorIdentityRetention().catch(() => {}));
  after(() => maybeRunPapicFullResDrop().catch(() => {}));
  // Papic NSFW re-screen heal — CRON-FREE: admin traffic + a ~20-min DB claim.
  // screenCapture() is fail-open + fire-and-forget, and its per-event healer only
  // runs from two COUPLE-SIDE after() sites — so a capture whose first screen
  // dropped, on an event no couple revisits, would stay 'unscreened' (dark on
  // every guest-facing surface) forever. This heals those globally without a
  // couple visit. Bounded (≤25 events/sweep) + 15-min grace so an in-flight
  // screen is never re-run; never throws.
  after(() => maybeRunPapicNsfwRescreen().catch(() => {}));
  // Papic save-first (2026-10-23): pieces a phone PUT straight to R2 and never
  // recorded are removed — staging keys only, after the phone's own TTL + a day.
  after(() => maybeRunPapicUploadSweep().catch(() => {}));
  // A guest deleted their own photo and one of its files would not go, or arrived after (owner 2026-12-25).
  after(() => maybeRunGuestDeletedShotSweep().catch(() => {}));
  // Live Watch venue check (2026-11-05): a test upload whose phone left mid-run
  // never deleted itself — anything under venue-check/ older than 15 min goes.
  after(() => maybeRunVenueProbeSweep().catch(() => {}));
  // Autonomous Drive-copy retry (Papic storage PR-4) — CRON-FREE: admin traffic +
  // a DAILY DB claim. Re-drives failed Google-Drive copies with exponential
  // back-off up to a ceiling and surfaces what's stranded past it, so a transient
  // Drive failure is retried (not silently lost) and the full-res drop stops
  // deferring those raws forever. Non-destructive; never throws.
  after(() => maybeRunDriveCopyRetry().catch(() => {}));
  // Daily cleanup of abandoned anonymous-draft accounts + their events (RA 10173
  // data-minimization) — anon-onboarding hardening PR-3. No-op until the feature
  // flag is on and a draft ages past the TTL. Own legal-hold + is_anonymous
  // re-confirm inside; never throws.
  after(() => maybeRunAnonDraftSweep().catch(() => {}));
  // "Release to Drive" drainer (gap audit) — CRON-FREE: admin traffic + a ~10-min
  // DB claim. The click-time after() drain is bounded (240 uploads), so a bigger
  // release stalls with a still-'running' job and no advancer. This keeps stalled
  // deliveries moving without a user click; bounded per invocation. Never throws.
  after(() => maybeRunPhotoDeliveryDrain().catch(() => {}));
  // Email delivery check (2026-09-18) — CRON-FREE: admin traffic + a ~10-min DB
  // claim. Asks Resend what became of each accepted email (delivered, bounced,
  // …) and writes it to email_deliveries, which the home strip and the
  // Notifications tab read. Bounded (20 per run); never throws.
  after(() => maybeRunEmailDeliveryCheck().catch(() => {}));
  // 🏅 Badge rewards (owner 2026-11-15) — the backstop for a reward whose count moved but whose after() was lost.
  // CRON-FREE: admin traffic + a ~daily DB claim; bounded (150 shops per run); never throws.
  after(() => maybeRunBadgeRewardSweep().catch(() => {}));
  // A supplier's event photo goes on its page once the guests' 7-day notice has passed (owner 2026-10-03) —
  // CRON-FREE, dual-mounted with the supplier layout; hourly claim; never throws.
  after(() => maybeRunSupplierPagePublish().catch(() => {}));
  // 📏 What every supplier's records weigh, for the storage meter — once a Manila night from 03:00, cron-free (no
  // pg_cron), dual-mounted with the homepage; the claim keeps it to one run a night. Never throws.
  after(() => maybeRunSupplierStorageMeasure().catch(() => {}));
  // 💳 BDO matches that happened by themselves (owner 2026-11-17, "Hold 30 min, then pay"): once a hold's
  // 30-minute Undo window is over, the SAME approvePaymentCore a Match press runs. CRON-FREE, 5-min claim.
  after(() => maybeReleaseReceivedHolds(approvePaymentCore).catch(() => {}));

  // Setup — admin-of-admin under the avatar (admin reorg v7: Team · Switches & delivery · Business, keys & privacy ·
  // Help). A page another PR is still building (Team, #7585) has no address yet and is not drawn.
  const avatarRows = ADMIN_SETUP_PAGES.flatMap((p) => (p.href ? [{ key: p.key, href: p.href, label: p.label }] : []));

  // Role badge — warm info-slate for the Internal marker (Glass PR-1,
  // 2026-07-15: violet retired; admin's identity is the ShieldCheck + "HQ"
  // label, not a colour fork — gold is the only decorative colour).
  // Emoji retired: screen readers read it aloud and it renders inconsistently.
  const badge = profile?.is_internal
    ? {
        label: 'Internal',
        tone: 'bg-[var(--sn-info-soft)] text-[var(--sn-info)]',
        dot: 'bg-[var(--sn-info)]',
      }
    : profile?.is_team_member
      ? {
          label: 'Team member',
          tone: 'bg-success-100 text-success-800',
          dot: 'bg-success-600',
        }
      : { label: 'Setnayan Team', tone: 'bg-ink/10 text-ink/70', dot: null };

  // Nav registry + live queue digest (count + oldest-open age per Work queue).
  // Fails open to {}. cache()'d, so the /admin/work command center shares this
  // exact fetch in the same request. Counts feed the badge number; urgency
  // feeds the badge TONE (red only when actually overdue) + the topbar pill.
  const [navSlots, digest, powers] = await Promise.all([
    getNavSlotMap(),
    getAdminQueueDigest().catch(() => ({}) as AdminQueueDigest),
    getAdminPowersFor(user.id),
  ]);
  const queueCounts: AdminQueueCounts = Object.fromEntries(
    Object.entries(digest).map(([k, v]) => [k, v.count]),
  );
  const urgency = deriveQueueUrgency(digest, Date.now());
  // ➕ FOCUS | FULL (owner approved 14 Nov 2026 — `lib/admin/admin-mode.ts`): the person's own mode, Focus unless they
  // chose Full. Focus has no bottom nav and no thumb row; its ask box is the Focus list's own.
  const mode = readAdminMode((await cookies()).get(ADMIN_MODE_COOKIE)?.value);

  // Top bar — right-aligned utilities cluster. AccountSwitcher pill is
  // mobile-only (lg:hidden); desktop users open the same panel from the
  // SwitcherPlaqueTrigger HQ plaque in the sidebar header (Plaque-as-Menu,
  // council 2026-07-16). The overdue/due-soon escalation pill leads the
  // cluster so a breach is visible on EVERY admin page, not just when the
  // eye is on the Work nav group.
  /*
    ─── HQ'S OWN TOP-BAR CLUSTER (One top bar, 2026-08-14) ──────────────────
    Handed to the SHARED bar through `topBarSlot`, which supplies the wordmark,
    the search and "+ Create" this doorway never had. Every control below is
    unchanged — the SLA escalation pill, the bell, the environment badge, the
    display name and the AccountSwitcher carrying the only Sign out here.

    ⚠ THE SLA PILL AND THE ENVIRONMENT BADGE EXIST ON THIS SURFACE AND NOWHERE
    ELSE. That is exactly why the shared bar takes a SLOT rather than building
    a "standard" cluster of its own: a shell that rebuilt the common parts
    would have dropped both without a diff line to show for it.
  */
  const topBar = (
    <div className="flex min-w-0 items-center gap-3 sm:gap-2">
      <AdminModeToggle mode={mode} />
      {/* SLA escalation pills — semantic red/warn classes (council fix #12:
          same color family per urgency state as the sidebar badges + overview
          tiles; the stock Untitled-UI hexes are retired). The ::before inset
          extends the small pill's hit area toward the 44px floor without
          changing its visual size (fix #15). A third branch surfaces DEGRADED
          counts (fix #3): a failed digest used to render pixel-identical to a
          clear day — no pill, no badges — so an outage read as "all clear". */}
      {urgency.overdue > 0 ? (
        <WorkSectionLink
          section={WORK_SECTIONS.overdue}
          className="fd-urgency sn-hit relative inline-flex min-w-0 items-center gap-1 rounded-full bg-red-100 px-2 max-[379px]:[&>svg]:hidden sm:gap-1.5 sm:px-2.5 py-1 text-xs font-semibold text-red-800 transition-opacity hover:opacity-90"
          aria-label={`${urgency.overdue} ${urgency.overdue === 1 ? 'queue is' : 'queues are'} overdue — show them`}
        >
          <TriangleAlert aria-hidden className="h-3.5 w-3.5" strokeWidth={2.25} />
          <span className="truncate">{urgency.overdue}<span className="max-sm:hidden"> overdue</span></span>
        </WorkSectionLink>
      ) : urgency.dueSoon > 0 ? (
        <WorkSectionLink
          section={WORK_SECTIONS.dueSoon}
          className="fd-urgency relative inline-flex min-w-0 items-center gap-1 rounded-full bg-warn-100 px-2 max-[379px]:[&>svg]:hidden sm:gap-1.5 sm:px-2.5 py-1 text-xs font-semibold text-warn-800 transition-opacity before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] hover:opacity-90"
          aria-label={`${urgency.dueSoon} ${urgency.dueSoon === 1 ? 'queue is' : 'queues are'} due soon — show them`}
        >
          <Clock aria-hidden className="h-3.5 w-3.5" strokeWidth={2.25} />
          <span className="truncate">{urgency.dueSoon}<span className="max-sm:hidden"> due soon</span></span>
        </WorkSectionLink>
      ) : urgency.unknownCount > 0 ? (
        <WorkSectionLink
          section={WORK_SECTIONS.unread}
          className="fd-urgency relative inline-flex min-w-0 items-center gap-1 rounded-full bg-ink/10 px-2 max-[379px]:[&>svg]:hidden sm:gap-1.5 sm:px-2.5 py-1 text-xs font-semibold text-ink/70 transition-opacity before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] hover:opacity-90"
          aria-label={`${formatCount(urgency.unknownCount)} queue ${urgency.unknownCount === 1 ? 'count is' : 'counts are'} unavailable — show them`}
        >
          <TriangleAlert aria-hidden className="h-3.5 w-3.5" strokeWidth={2.25} />
          <span className="sm:hidden">?</span>
          <span className="truncate max-sm:hidden">Queue counts unavailable</span>
        </WorkSectionLink>
      ) : null}
      <UnreadBellBadge
        userId={user.id}
        initialUnread={unreadCount}
        href="/admin/settings?tab=notifications"
        ariaBaseLabel="Notifications"
        ariaUnreadSuffix="unread"
        who={placeWhoFromSwitcher(switcherData)}
      />
      <span
        className={`fd-role inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em] ${badge.tone}`}
      >
        {badge.dot ? (
          <span
            aria-hidden
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${badge.dot}`}
          />
        ) : null}
        {badge.label}
      </span>
      {/* F-A-24 (admin walk 13 Nov 2026): the name is not drawn here — the account pill beside it already says it, so
          the header showed it twice. */}
      {/*
        SIGN OUT USED TO SIT HERE, LOOSE IN THE TOP BAR — retired 2026-08-13
        (Redesign Session 6, "the seam"). Owner: *"sign out lives under the
        avatar and nowhere else."* It is still one press away on every admin
        screen: the AccountSwitcher pill right below opens the account panel,
        which carries it. Putting it back here would make the admin the one
        doorway where signing out is a different gesture than everywhere else —
        and a control this irreversible should be in exactly one place, found
        the same way every time.
        `app/_components/auth/seam-invariants.test.ts` fails if it returns.
      */}
      {/*
        🔒 SHOWN AT EVERY WIDTH SINCE 2026-08-14 (One Shell slice 3). This was
        `lg:hidden`, because on desktop the same panel opened from the HQ plaque
        in the old sidebar header. That header is not mounted any more — the
        shared rail has no account menu in its app variant, by design (the
        surfaces it wraps keep their own). Left `lg:hidden`, the ONLY route to
        sign out on this doorway would have disappeared on desktop, with the
        console otherwise looking perfectly fine.
        `admin-rail-context.test.ts` fails if the class comes back.
      */}
      {/* Admin-of-admin lives here, under the avatar (owner 13 Nov 2026; Setup since the 17 Nov reorg —
          `lib/admin/admin-pages.ts` ADMIN_SETUP_PAGES). A row whose page another slice is still building has no address and is not drawn. */}
      <AccountSwitcher data={switcherData} here="admin" adminRows={avatarRows} />
    </div>
  );

  // 🔁 Asked once when the agreement on record is not to the Terms in force; a failed read is not asked.
  const termsAsk = needsTermsAgreement(profile, { isAnonymous: !!user.is_anonymous });

  return (
    // `app-surface` keeps the app typeface (Hanken) for the CONTENT — the rail
    // deliberately unsets it and keeps the front door's face, which is the
    // chrome-vs-content answer slice 0 settled (`ONE_SHELL_PLAN` § 5, #3).
    // `sn-ambient` is the warm Atelier wash the old shell painted on its own
    // root; the rail sits inside it and paints its own cream, exactly as on the
    // launcher. Dropping it would have left the console on plain white.
    <div className="app-surface sn-ambient min-h-dvh">
      {/* 👁 View as is running (owner 11 Dec 2026, rulings 8 · 14 · 26): the dark bar, in the flow above everything, on
          every admin page until End or the time runs out. Draws nothing when no session is open. */}
      <ViewAsBar adminUserId={user.id} />
      {/* ⌘K / Ctrl-K anywhere in the admin. Mounted ONCE at the shell rather
          than per page, so the shortcut works on all 108 of them and there is
          only ever one overlay in the tree. It renders null until opened, so
          the cost while closed is a keydown listener.

          A SHORTCUT, NEVER THE ONLY DOOR: everything it reaches is also
          browsable at /admin/more ("All surfaces"). If a destination is ever
          reachable only by typing, that is a bug in the menu. */}
      <AdminCommandPalette rows={paletteRows} learned={learnedPicks} />
      <AppRailShell
        /* FOCUS (owner 2026-09-21): inside the console the rail is its own menu
           plus one row back to My Home. */
        focus={{ href: '/dashboard', label: 'My Home', caption: 'Home' }}
        railContext={
          <AdminRailContext
            navSlots={navSlots}
            queueCounts={queueCounts}
            overdue={urgency.overdue}
            dueSoon={urgency.dueSoon}
            unreadable={urgency.unknownCount}
            workTotal={urgency.totalOpen}
          />
        }
        topBarSlot={topBar}
        /* The admin's own search — the shared palette looks through the person's
           OWN events, which is not what somebody standing in HQ is asking for. */
        searchSlot={<AdminSearchBox />}
        /*
          🔴 HQ MAKES NOTHING, AND THAT IS FROM THE RECORD, NOT FROM TASTE.
          Owner 2026-08-26 asked what HQ's create button should say. Measured
          across every admin action ever logged — 65 of them — only NINE created
          anything (4 taxonomy nodes, 3 demo suppliers, 1 schema stub, 1 ceremony
          type). Thirty-one were price edits. HQ is where you answer and adjust.

          And its real primary action is already in this bar: the overdue /
          due-soon pill, which is the one thing that should pull the eye. A gold
          "+ Create" beside it would be a second loud button competing with it,
          for a job done four times a year.
        */
        createSlot={null}
      >
        {/* `sn-vt-page` → `view-transition-name: sn-page`. During the mobile
            bottom-nav carousel slide (NavSlideController, which lists `/admin`
            among its base tabs) ONLY this element slides; the rail and the
            fixed pill live in the `root` snapshot, which the stylesheet
            freezes. It used to ride on SidebarShell's <main>; carrying it here
            is what keeps the slide from becoming a transition that animates
            nothing at all.

            Pad the bottom on mobile so the FLOATING BottomNav pill (12px float
            + ~64px bar + 16px breathing + the device's home-indicator inset)
            doesn't cover the last row of content — a fixed pb-20 under-reserved
            on safe-area devices (council fix #4). The desktop offset is the
            shell's grid now, so there is no padding math left here. */}
        <div className="sn-vt-page pb-[calc(env(safe-area-inset-bottom)+92px+var(--sn-thumb-room,0px))] lg:pb-0">
          {/* What this admin may decide: a button outside it is drawn disabled, with the reason (`AreaFence`). */}
          <AdminPowersProvider powers={{ isOwner: powers.isOwner, scopes: powers.scopes }}>
            {/* T2 — `Page · View ▾` and the tab's ⚙, at the top of every admin page (owner 13 Nov 2026). */}
            <AdminPinnedRow queueCounts={queueCounts} focus={mode === 'focus'} />
            {children}
          </AdminPowersProvider>
        </div>
      </AppRailShell>
      {/* Mobile BottomNav — auto-hides at lg via lg:hidden inside the
          BottomNav primitive. Sits outside the shell so it doesn't
          inherit the desktop content column. */}
      {mode === 'full' ? (
        <AdminBottomNav
          navSlots={navSlots}
          queueCounts={queueCounts}
          overdue={urgency.overdue}
          dueSoon={urgency.dueSoon}
          unreadable={urgency.unknownCount}
          workTotal={urgency.totalOpen}
        />
      ) : null}
      {/* T6 — the thumb row: this tab's search (the console's one search panel) and its ＋, phone only.
          The Payment-requests FAB that sat here is retired with the old strip (Place map: "the Next card is the
          payment that needs you"); Money › To confirm is that list now, one tap from the bar. */}
      {mode === 'full' ? <AdminThumbRow /> : null}
      {!termsAsk && !(profile?.tour_seen_keys ?? []).includes('admin_welcome_v1') ? (
        <GuidedTour tourKey="admin_welcome_v1" completeAction={completeTour} />
      ) : null}
      {/* 🔁 One-time Terms re-ask — an admin is an account too (lib/terms-agreement.ts `needsTermsAgreement`). */}
      {termsAsk ? <TermsReacceptSheet neverAgreed={neverAgreedToTerms(profile)} /> : null}
    </div>
  );
}
