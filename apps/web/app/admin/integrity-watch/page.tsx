import { ConfirmForm } from '@/app/_components/confirm-form';
import { InfoTip } from '@/app/_components/info-tip';
import {
  Star,
  Store,
  Users,
  Coins,
  RefreshCw,
  ShieldAlert,
  EyeOff,
  X,
  Check,
  KeyRound,
} from 'lucide-react';
import Link from 'next/link';
import { PageMasthead } from '@/app/_components/page-masthead';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { relativeTime } from '@/lib/activity';
import {
  resolveIntegrityFlag,
  rescanReviewsForFraud,
  rescanGhostListings,
  rescanUnderDeclaredLocks,
} from './actions';
import {
  REVIEW_FRAUD_REASON_LABEL,
  type ReviewFraudDetail,
} from '@/lib/review-fraud-scoring';
import {
  GHOST_LISTING_REASON_LABEL,
  type GhostListingDetail,
} from '@/lib/ghost-listing-scoring';
import {
  PLAUSIBILITY_REASON_LABEL,
  type PlausibilityDetail,
} from '@/lib/plausibility-scoring';
import { plausibilityScannerEnabled } from '@/lib/plausibility-scanner-flag';
import { FormFlash } from '@/app/_components/forms/form-flash';
import { SubmitButton } from '@/app/_components/submit-button';
import { ActionButton } from '@/components/action-button';
import { PillLink, PillTrack } from '@/app/_components/pill-track';
import { LinkPickMenu } from '@/app/_components/link-pick-menu';
import { TemplateEmpty, TemplateSection } from '@/app/_components/template-rows';
import { actionButtonClass } from '@/components/action-button-class';

import { requireAdmin } from '@/lib/admin/require-admin';
import { PAID_ACCESS_PARTS, paidAccessCount } from '@/lib/paid-access-watch';
import { countPaidAccessForBadge, paidAccessReport } from '@/lib/paid-access-watch.server';
import { PaidAccessTab, partsInWords } from './_components/paid-access-tab';
import { PickedTabInView } from './_components/picked-tab-in-view';
export const metadata = { title: 'Integrity watch · Admin' };
export const dynamic = 'force-dynamic';

/**
 * /admin/integrity-watch — Setnayan moderator queue for the review-fraud +
 * ghost-listing integrity signals (migration 20270412000042 · table
 * integrity_flags). Two tabs:
 *
 *   · Reviews  — vendor_reviews rows scored by lib/review-fraud-screener.ts
 *     (velocity/burst · rating anomaly · reviewer device cluster). Populated by
 *     an after() task on every review submit — NO cron.
 *   · Listings — vendor_profiles rows scored by lib/ghost-listing-detector.ts
 *     (no logo · no active services · never answered · long dormant · duplicate
 *     identity). Populated by the "Rescan listings" action.
 *   · Paid access — paid features that are on with nothing real behind them, and
 *     paid orders whose confirmed payments come up short. Worked out live from
 *     the orders themselves (lib/paid-access-watch.ts), so it keeps no flag rows
 *     and has nothing to rescan or dismiss. Look only.
 *
 * Detect-and-review ONLY: resolving a flag records a verdict; the only action
 * that touches a subject is "Pause shop" (takes a confirmed ghost off every list),
 * always an explicit admin click. A review flag NEVER auto-deletes the review.
 *
 * Auth is enforced at the layout level (app/admin/layout.tsx → notFound() for
 * non-admins), same as every other /admin surface.
 */

type FlagStatus = 'open' | 'dismissed' | 'confirmed_fraud' | 'listing_hidden';

type FlagRow = {
  id: number;
  public_id: string;
  kind: 'review_fraud' | 'ghost_listing' | 'inquiry_concentration' | 'price_underdeclaration';
  subject_vendor_id: string;
  subject_review_id: string | null;
  score: number;
  reason: string;
  detail:
    | ReviewFraudDetail
    | GhostListingDetail
    | PlausibilityDetail
    | Record<string, unknown>;
  status: FlagStatus;
  resolution_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
};

/** inquiry_concentration reason labels (detect_inquiry_concentration). */
const INQUIRY_CONCENTRATION_REASON_LABEL: Record<string, string> = {
  sock_puppet_concentration: 'Linked accounts targeting one supplier',
};

type Tab = 'reviews' | 'listings' | 'inquiries' | 'prices' | 'access';
type StatusFilter = 'open' | 'confirmed' | 'dismissed' | 'all';

const STATUS_LABEL: Record<FlagStatus, string> = {
  open: 'Open',
  dismissed: 'Dismissed',
  confirmed_fraud: 'Confirmed fraud',
  listing_hidden: 'Shop paused',
};
const STATUS_TONE: Record<FlagStatus, string> = {
  open: 'bg-warn-100 text-warn-900',
  dismissed: 'bg-ink/10 text-ink/60',
  confirmed_fraud: 'bg-terracotta/10 text-terracotta-700',
  listing_hidden: 'bg-terracotta/10 text-terracotta-700',
};

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'confirmed', label: 'Actioned' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'all', label: 'All' },
];

function normalizeTab(raw: string | undefined, pricesEnabled: boolean): Tab {
  if (raw === 'listings') return 'listings';
  if (raw === 'inquiries') return 'inquiries';
  // 'prices' only resolves when the scanner flag is on — while dark the tab is
  // unreachable and the page behaves exactly as before.
  if (raw === 'prices' && pricesEnabled) return 'prices';
  if (raw === 'access') return 'access';
  return 'reviews';
}
function normalizeStatus(raw: string | undefined): StatusFilter {
  return (['open', 'confirmed', 'dismissed', 'all'] as const).includes(
    raw as StatusFilter,
  )
    ? (raw as StatusFilter)
    : 'open';
}

/** Score tone: higher = more suspicious. */
function scoreTone(s: number): string {
  if (s >= 70) return 'bg-terracotta/10 text-terracotta-700';
  if (s >= 55) return 'bg-warn-100 text-warn-900';
  return 'bg-ink/10 text-ink/60';
}

function reasonLabel(kind: FlagRow['kind'], reason: string): string {
  const map =
    kind === 'review_fraud'
      ? REVIEW_FRAUD_REASON_LABEL
      : kind === 'ghost_listing'
        ? GHOST_LISTING_REASON_LABEL
        : kind === 'price_underdeclaration'
          ? PLAUSIBILITY_REASON_LABEL
          : INQUIRY_CONCENTRATION_REASON_LABEL;
  return map[reason] ?? reason;
}

/** "1 review", "3 reviews". */
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Compact non-PII evidence chips from the detail JSONB. */
function evidenceChips(row: FlagRow): string[] {
  const d = row.detail as Record<string, unknown>;
  const chips: string[] = [];
  if (row.kind === 'review_fraud') {
    const rd = d as unknown as ReviewFraudDetail;
    if (rd.burst?.others_in_window)
      chips.push(
        `${plural(rd.burst.others_in_window, 'other review')} in ${rd.burst.window_hours} hours`,
      );
    if (rd.anomaly?.delta != null && rd.anomaly.vendor_mean != null)
      chips.push(
        `rating off norm by ${rd.anomaly.delta.toFixed(1)} (mean ${rd.anomaly.vendor_mean.toFixed(1)})`,
      );
    if (rd.linkage?.peer_reviewer_count)
      chips.push(`shares a device with ${plural(rd.linkage.peer_reviewer_count, 'reviewer')}`);
    // 🛡 Owner 2026-11-23 (DECISION_LOG b89e2420 D): the flag HOLDS the review — off the shop's page and its counts —
    // until Dismiss releases it (migration 20271361301072). Confirm keeps it held.
    if (row.status === 'open' || row.status === 'confirmed_fraud')
      chips.push('held off the shop page until you dismiss this');
  } else if (row.kind === 'ghost_listing') {
    const gd = d as unknown as GhostListingDetail;
    if (gd.has_logo === false) chips.push('no logo');
    if (gd.active_service_count === 0) chips.push('no active services');
    if (gd.unanswered)
      chips.push(`${plural(gd.inbound_message_count, 'message')}, no replies`);
    if (gd.dormant_days > 120) chips.push(`dormant ${gd.dormant_days}d`);
    if (gd.duplicate_of_count) chips.push(`same as ${plural(gd.duplicate_of_count, 'other listing')}`);
  } else if (row.kind === 'price_underdeclaration') {
    // Non-PII: this lock's own figure + this vendor's own reference aggregates.
    const pd = d as unknown as PlausibilityDetail;
    const peso = (n: number) => `₱${Math.round(n).toLocaleString('en-PH')}`;
    chips.push(`lock ${peso(pd.lock_price_php)}`);
    const t = pd.tiers ?? ({} as PlausibilityDetail['tiers']);
    if (t.self_consistency?.fired && t.self_consistency.refPhp != null)
      chips.push(
        `${t.self_consistency.severity}% below own median (${peso(t.self_consistency.refPhp)})`,
      );
    if (t.inclusion_floor?.fired && t.inclusion_floor.refPhp != null)
      chips.push(
        `${t.inclusion_floor.severity}% below stated inclusion worth (${peso(t.inclusion_floor.refPhp)})`,
      );
    if (t.category_median?.fired)
      // Internal corroboration only — never surfaced to couples/vendors.
      chips.push(`internal: ${t.category_median.severity}% below category band`);
  } else {
    // inquiry_concentration — one linked identity-cluster spraying this vendor.
    const id = d as {
      cluster_label?: string;
      distinct_accounts?: number;
      window_days?: number;
    };
    if (id.distinct_accounts)
      chips.push(`${id.distinct_accounts} linked accounts → this supplier`);
    if (id.window_days) chips.push(`within ${id.window_days}d`);
    if (id.cluster_label) chips.push(`cluster ${id.cluster_label}`);
  }
  return chips;
}

export default async function AdminIntegrityWatchPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    status?: string;
    scanned?: string;
    flagged?: string;
    error?: string;
  }>;
}) {
  await requireAdmin();
  const search = await searchParams;
  const pricesEnabled = plausibilityScannerEnabled();
  const status = normalizeStatus(search.status);
  const admin = createAdminClient();

  // Open counts per tab (for the tab badges). One batched read. A8·F-24: a refused count is `null` and the badge
  // says "—", which is not the same as no badge (= none open).
  const openCount = (kind: string) =>
    admin.from('integrity_flags').select('id', { count: 'exact', head: true }).eq('kind', kind).eq('status', 'open');
  // Paid access is worked out live only on its own tab; the others show the number the Work badge remembers.
  const [revRes, lisRes, inqRes, priRes, openAccess] = await Promise.all([
    openCount('review_fraud'),
    openCount('ghost_listing'),
    openCount('inquiry_concentration'),
    // Only counted when the scanner is enabled (dark otherwise).
    pricesEnabled ? openCount('price_underdeclaration') : Promise.resolve({ count: 0, error: null }),
    search.tab === 'access' ? paidAccessReport().then(paidAccessCount) : countPaidAccessForBadge(),
  ]);
  const countOrNull = (r: { count: number | null; error: unknown }) => (r.error ? null : r.count);
  const openReviews = countOrNull(revRes);
  const openListings = countOrNull(lisRes);
  const openInquiries = countOrNull(inqRes);
  const openPrices = countOrNull(priRes);

  // With no tab asked for, open the first one that has something waiting: Work sends you here for "2 waiting", and the
  // page used to answer "No flags" from Reviews while both sat on another tab. A count that could not be read moves
  // nobody.
  const waitingTab = (
    [
      ['reviews', openReviews],
      ['listings', openListings],
      ['inquiries', openInquiries],
      ['prices', openPrices],
      ['access', openAccess],
    ] as const
  ).find(([, n]) => n === null || n > 0)?.[0];
  const tab = search.tab ? normalizeTab(search.tab, pricesEnabled) : normalizeTab(waitingTab, pricesEnabled);
  const kind =
    tab === 'reviews'
      ? 'review_fraud'
      : tab === 'listings'
        ? 'ghost_listing'
        : tab === 'prices'
          ? 'price_underdeclaration'
          : 'inquiry_concentration';

  let listQuery = admin
    .from('integrity_flags')
    .select(
      'id, public_id, kind, subject_vendor_id, subject_review_id, score, reason, detail, status, resolution_notes, reviewed_at, created_at',
    )
    .eq('kind', kind)
    .order('score', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(200);

  if (status === 'open') listQuery = listQuery.eq('status', 'open');
  else if (status === 'dismissed') listQuery = listQuery.eq('status', 'dismissed');
  else if (status === 'confirmed')
    listQuery = listQuery.in('status', ['confirmed_fraud', 'listing_hidden']);

  // Paid access has no flag rows: it draws its own report.
  const accessReport = tab === 'access' ? await paidAccessReport() : null;
  const { data: listData, error: listError } = accessReport ? { data: null, error: null } : await listQuery;
  if (listError) logQueryError('AdminIntegrityWatchPage (integrity_flags)', listError);
  const rows = (listData ?? []) as FlagRow[];

  // Resolve vendor business names for the visible page.
  const vendorIds = Array.from(new Set(rows.map((r) => r.subject_vendor_id)));
  const { data: vendorData } = vendorIds.length
    ? await admin
        .from('vendor_profiles')
        .select('vendor_profile_id, business_name')
        .in('vendor_profile_id', vendorIds)
    : { data: [] as { vendor_profile_id: string; business_name: string | null }[] };
  const vendorName = new Map<string, string>();
  for (const v of vendorData ?? []) {
    vendorName.set(
      v.vendor_profile_id,
      ((v.business_name as string | null) ?? '').trim() || 'Unnamed supplier',
    );
  }

  // Inquiries have no rescan — they're raised by the cron-free fraud-cluster
  // sweep, not an on-demand backfill.
  const hasRescan = tab !== 'inquiries' && tab !== 'access';
  const rescanAction =
    tab === 'reviews'
      ? rescanReviewsForFraud
      : tab === 'prices'
        ? rescanUnderDeclaredLocks
        : rescanGhostListings;
  const rescanLabel =
    tab === 'reviews'
      ? 'Rescan reviews'
      : tab === 'prices'
        ? 'Rescan prices'
        : 'Rescan listings';

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-8 pt-2 sm:px-6">
      {/* The page starts at its content. 🔒 THE RESCAN CONTROL IS NOT THE
          PAGE NAME — it is the only way to re-run the screening from this
          screen, so it sits in the page body beside the ⓘ.
          ⚖ The sentence survives: it says what each of the three tabs
          actually scores, and — on Inquiries — that THE VENDOR IS THE VICTIM.
          Reading that queue the other way round would get an innocent shop
          punished.
          📐 ADMIN CLEAN PORT (owner "ok", 19 Nov 2026 — reposition only): the status chips are one dropdown, the
          closing paragraph moved behind the section's ⓘ, the empty line is the template's. Same reads, same actions. */}
      <PageMasthead title="Integrity watch" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1">
          <InfoTip label="How the screening works" align="start" labelClassName="text-[13px] font-semibold text-ink/70">
            Deterministic integrity screening. <span className="font-medium">Reviews</span>{' '}
          scores every submitted review on velocity/burst, rating anomaly, and
          shared-device reviewer clusters; <span className="font-medium">Listings</span>{' '}
          flags placeholder / abandoned / duplicate marketplace listings;{' '}
          <span className="font-medium">Inquiries</span> flags a linked identity-cluster
          spraying one supplier with fake inquiries (the supplier is the victim —
          never penalized);{' '}
          <span className="font-medium">Paid access</span> checks {partsInWords(PAID_ACCESS_PARTS)}, and lists
          what is on with no payment, gift or free grant behind it. Credits recorded as given by the team are taken at
          their word, and any other paid item is not checked here. Detect-and-review only — resolving records a verdict; a
          review flag never auto-deletes the review, and a shop is only paused
          on an explicit click. Demo suppliers are excluded.
          </InfoTip>
        </span>
        {hasRescan ? (
          <form action={rescanAction}>
            <SubmitButton className={actionButtonClass('neutral')} pendingLabel="Rescanning…">
              <RefreshCw aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />{' '}
              {rescanLabel}
            </SubmitButton>
          </form>
        ) : null}
      </div>

      {search.error ? (
        <div className="mb-4">
          <FormFlash tone="error">{search.error}</FormFlash>
        </div>
      ) : null}
      {search.scanned !== undefined && (
        <div className="mb-4">
          <FormFlash tone="success">
            Scan done: {plural(Number(search.scanned) || 0, tab === 'reviews' ? 'review' : tab === 'prices' ? 'booking' : 'listing')} checked,{' '}
            {plural(Number(search.flagged) || 0, 'new flag')}. Anything new is listed below.
          </FormFlash>
        </div>
      )}

      {/* Tabs — the app's ONE pill selector (owner 2026-10-08: "adjust all pill selectors to this"). Still links to
          the same addresses; the picked one now says `aria-current="page"` (it said nothing), which is how the
          sliding thumb finds it. On a phone the icons step aside and the row scrolls, so nothing pushes the page wide. */}
      <PillTrack className="mb-4 max-w-full overflow-x-auto [scrollbar-width:none]" data-integrity-tabs="">
        <PillLink on={tab === 'reviews'} href="/admin/integrity-watch?tab=reviews" aria-current={tab === 'reviews' ? 'page' : undefined} className="flex-none gap-1.5 px-2 tab:px-3">
          <Star aria-hidden className="hidden h-3.5 w-3.5 tab:block" strokeWidth={2} /> Reviews
          {openReviews === null ? ' · —' : openReviews ? ` · ${openReviews}` : ''}
        </PillLink>
        <PillLink on={tab === 'listings'} href="/admin/integrity-watch?tab=listings" aria-current={tab === 'listings' ? 'page' : undefined} className="flex-none gap-1.5 px-2 tab:px-3">
          <Store aria-hidden className="hidden h-3.5 w-3.5 tab:block" strokeWidth={2} /> Listings
          {openListings === null ? ' · —' : openListings ? ` · ${openListings}` : ''}
        </PillLink>
        <PillLink on={tab === 'inquiries'} href="/admin/integrity-watch?tab=inquiries" aria-current={tab === 'inquiries' ? 'page' : undefined} className="flex-none gap-1.5 px-2 tab:px-3">
          <Users aria-hidden className="hidden h-3.5 w-3.5 tab:block" strokeWidth={2} /> Inquiries
          {openInquiries === null ? ' · —' : openInquiries ? ` · ${openInquiries}` : ''}
        </PillLink>
        {pricesEnabled && (
          <PillLink on={tab === 'prices'} href="/admin/integrity-watch?tab=prices" aria-current={tab === 'prices' ? 'page' : undefined} className="flex-none gap-1.5 px-2 tab:px-3">
            <Coins aria-hidden className="hidden h-3.5 w-3.5 tab:block" strokeWidth={2} /> Prices
            {openPrices === null ? ' · —' : openPrices ? ` · ${openPrices}` : ''}
          </PillLink>
        )}
        <PillLink on={tab === 'access'} href="/admin/integrity-watch?tab=access" aria-current={tab === 'access' ? 'page' : undefined} className="flex-none gap-1.5 px-2 tab:px-3">
          <KeyRound aria-hidden className="hidden h-3.5 w-3.5 tab:block" strokeWidth={2} /> Paid access
          {openAccess === null ? ' · —' : openAccess ? ` · ${openAccess}` : ''}
        </PillLink>
      </PillTrack>
      <PickedTabInView picked={tab} />

      {accessReport ? (
        <PaidAccessTab report={accessReport} />
      ) : (
      <TemplateSection
        label="Flags"
        data="integrity-flags"
        tip={
          <>
            This desk watches for made-up reviews, shops that look active but never
            answer, and one shop taking a suspicious share of another&rsquo;s enquiries
            {pricesEnabled ? ', plus prices declared lower than they were charged' : ''}.
            It only ever flags for a person to look at &mdash; it never acts on its own,
            and the evidence it keeps never identifies anybody.
          </>
        }
        right={
          <LinkPickMenu
            label="Status"
            value={status}
            dataAttr="data-integrity-status"
            options={STATUS_FILTERS.map((f) => ({
              key: f.value,
              label: f.label,
              href: `/admin/integrity-watch?tab=${tab}&status=${f.value}`,
            }))}
          />
        }
      >

      {listError && (
        <FormFlash tone="error">
          Flags couldn&apos;t load right now. We&apos;ve logged the issue — refresh
          in a moment.
        </FormFlash>
      )}

      {listError ? null : rows.length === 0 ? (
        <TemplateEmpty data="integrity-flags">
          No flags in this view.
          {tab === 'listings'
            ? ' Use “Rescan listings” to sweep the marketplace.'
            : tab === 'inquiries'
              ? ' Linked-account inquiry sprays surface here automatically (shadow mode) once device-fingerprint capture is on.'
              : tab === 'prices'
                ? ' Use “Rescan prices” to sweep couple-confirmed locks for implausibly low declared prices. Couple-confirmation stays the anchor — this is a second layer for triage only, never an automated penalty.'
                : ' Reviews are screened automatically on submit — use “Rescan reviews” to backfill historical ones.'}
        </TemplateEmpty>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => {
            const name = vendorName.get(r.subject_vendor_id) ?? 'Supplier';
            const chips = evidenceChips(r);
            return (
              <li
                key={r.id}
                className="bg-surface py-4 border-t border-ink/10"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${STATUS_TONE[r.status]}`}
                  >
                    {STATUS_LABEL[r.status]}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${scoreTone(r.score)}`}
                  >
                    Score {r.score}/100
                  </span>
                  <span className="text-[12px] text-ink/45 tabular-nums">{r.public_id}</span>
                  <span className="text-[12px] text-ink/50">{relativeTime(r.created_at)}</span>
                </div>

                <p className="text-sm text-ink/85">
                  <span className="font-medium">{name}</span>
                  {' · '}
                  <span className="text-ink/60">{reasonLabel(r.kind, r.reason)}</span>
                </p>

                {chips.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {chips.map((c, i) => (
                      <span
                        key={i}
                        className="rounded-full bg-ink/[0.05] px-2 py-0.5 text-[12px] text-ink/65"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}

                {r.status !== 'open' && r.resolution_notes && (
                  <p className="mt-3 text-xs text-ink/55">
                    {r.resolution_notes}
                    {r.reviewed_at ? ` · ${relativeTime(r.reviewed_at)}` : ''}
                  </p>
                )}

                {r.status === 'open' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <ConfirmForm
                      action={resolveIntegrityFlag}
                      // Only Pause shop asks first (admin phone walk, 24 Dec 2026); a verdict and Dismiss go straight through.
                      askOnValue="hide_listing"
                      title="Pause this shop?"
                      confirmLabel="Pause shop"
                      message={`${name} leaves every list and takes no new bookings, and is told so. Couples who already booked keep their bookings. The flag closes, with your note on it. Unpause any time on Verify.`}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input type="hidden" name="flag_id" value={r.id} />
                      <input
                        type="text"
                        name="note"
                        placeholder="Optional note…"
                        maxLength={500}
                        className="min-h-11 min-w-0 flex-1 rounded-[var(--m-r-md)] border border-ink/15 bg-white/70 px-3 text-[14px] text-ink placeholder:text-ink/40 sm:w-48 sm:flex-none"
                      />
                      {r.kind === 'review_fraud' ? (
                        <ActionButton tone="danger" type="submit" formName="action" value="confirm_fraud" icon={<ShieldAlert aria-hidden />} label="Confirm fraud" />
                      ) : r.kind === 'ghost_listing' ? (
                        <ActionButton tone="danger" type="submit" formName="action" value="hide_listing" icon={<EyeOff aria-hidden />} label="Pause shop" />
                      ) : r.kind === 'price_underdeclaration' ? (
                        // price_underdeclaration: confirm the under-declaration
                        // (VERDICT only — records the flag; never adjusts the
                        // price, penalizes the vendor, or touches the lock).
                        <ActionButton tone="danger" type="submit" formName="action" value="confirm_fraud" icon={<ShieldAlert aria-hidden />} label="Confirm under-declaration" />
                      ) : (
                        // inquiry_concentration: confirm the ATTACK (verdict only —
                        // never touches the victim vendor). No "hide listing".
                        <ActionButton tone="danger" type="submit" formName="action" value="confirm_fraud" icon={<ShieldAlert aria-hidden />} label="Confirm attack" />
                      )}
                      <ActionButton tone="neutral" type="submit" formName="action" value="dismiss" icon={<X aria-hidden />} label="Dismiss" />
                    </ConfirmForm>
                    <Link
                      // The supplier's own admin page (2026-10-01). /edit bounced
                      // every CLAIMED shop to the unfiltered list, losing it.
                      href={`/admin/vendors/${r.subject_vendor_id}`}
                      className="text-xs font-medium text-ink/55 underline-offset-2 hover:underline"
                    >
                      Open supplier →
                    </Link>
                  </div>
                )}
                {r.status !== 'open' && (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-success-700">
                    <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Resolved
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      </TemplateSection>
      )}
    </div>
  );
}
