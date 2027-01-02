import { InfoTip } from '@/app/_components/info-tip';
import { FieldPick } from '@/app/admin/_components/field-pick';
import { ActionButton } from '@/components/action-button';
import { Gavel, SlidersHorizontal, ShieldCheck, PackageCheck } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { relativeTime } from '@/lib/activity';
import { REPORT_NOTE_IS_READ_BY } from '@/lib/force-majeure';
import { resolveDispute } from './actions';
import { SubmitButton } from '@/app/_components/submit-button';
import { ConfirmForm } from '@/app/_components/confirm-form';
import {
  fetchPolicyAcknowledgementsByVendor,
  type PolicyAcknowledgement,
} from '@/lib/vendor-service-payment-schedules.server';
import {
  fetchHandoversByVendor,
  type HandoverEvidenceRow,
} from '@/lib/booking-handovers.server';
import {
  VENDOR_TIERS,
  asVendorTier,
  isPaidSize,
  TIER_LABEL,
  type VendorTier,
} from '@/lib/vendor-tier-caps';
import { PageMasthead } from '@/app/_components/page-masthead';
import { disputesOutcomeLine } from './_components/outcome-line';
import { KpiStatCard } from '@/app/admin/_components/kpi-stat-card';
import { ConsoleTable } from '@/app/admin/_components/console-table';

import { settledBookingsOf } from '@/lib/booking-report.server';
import { requireAdmin } from '@/lib/admin/require-admin';
import { isFullAdmin } from '@/lib/admin/full-admin.server';
import { DepositDisputesSection } from './_components/deposit-disputes-section';
import { PaymentDisputesSection } from './_components/payment-disputes-section';
import { BookingFeeDisputesSection } from './_components/booking-fee-disputes-section';
import {
  QuoteVersionsEvidence,
  fetchQuoteVersionsByVendor,
  type QuoteVersionsByVendor,
} from './_components/quote-versions-evidence';
export const metadata = { title: 'Disputes · Admin' };

/**
 * /admin/disputes — V1 read-only list surface for `public.vendor_disputes`.
 *
 * Why this exists now:
 *  - Iteration 0023 § 3.6 (Disputes & Refunds) called for an admin queue
 *    surface; the underlying schema was locked 2026-05-16 via migration
 *    20260516210000_vendor_payout_model.sql but the UI surface hadn't
 *    landed in app code yet.
 *  - The 5-20 personal/family pilot cohort (per `project_setnayan_pilot_timeline`)
 *    is exercising real BDO/GCash reconciliation. A no-show or refund
 *    dispute filed during pilot needs a visible queue — without one, the
 *    owner only learns about the dispute by tailing Supabase logs.
 *
 * Why read-only:
 *  - V1 MVP. Detail page + resolve actions land in V1.x once the pilot
 *    surfaces the actual resolution-flow shape we need. Until then the
 *    owner reads the queue + updates rows manually via Supabase Studio
 *    if a resolution call has been made off-platform.
 *
 * Why filters live in the URL:
 *  - Matches the established pattern from `/admin/users` (status filter
 *    via `?filter=`) and `/admin/reviews` (filter via `?filter=`). Keeps
 *    filter state shareable + deep-linkable + back-button-friendly with
 *    zero client JS.
 *
 * Auth is enforced at the layout level (`apps/web/app/admin/layout.tsx`
 * calls `notFound()` for non-admins). This page is reached only by admins.
 */

type DisputeRow = {
  dispute_id: string;
  public_id: string;
  vendor_profile_id: string;
  payout_id: string | null;
  order_id: string | null;
  /** The booking it is about, and its event. Null on a report from before bookings were named. */
  event_id: string | null;
  event_vendor_id: string | null;
  /** The order's event, for a report from before bookings were named. */
  order: { event_id: string | null } | null;
  opened_by_user_id: string | null;
  category:
    | 'no_show'
    | 'late_arrival'
    | 'quality_issue'
    | 'communication'
    | 'refund_request'
    | 'other';
  description: string;
  status: 'open' | 'resolved_for_vendor' | 'resolved_for_couple' | 'withdrawn';
  resolved_at: string | null;
  resolution_notes: string | null;
  counts_toward_demotion: boolean;
  vendor_contest: string | null;
  vendor_contested_at: string | null;
  created_at: string;
};

type StatusFilter =
  | 'all'
  | 'open'
  | 'resolved_for_vendor'
  | 'resolved_for_couple'
  | 'withdrawn';

type CategoryFilter =
  | 'all'
  | 'no_show'
  | 'late_arrival'
  | 'quality_issue'
  | 'communication'
  | 'refund_request'
  | 'other';

const STATUS_LABEL: Record<DisputeRow['status'], string> = {
  open: 'Open',
  resolved_for_vendor: 'Resolved · supplier',
  resolved_for_couple: 'Resolved · couple',
  withdrawn: 'Withdrawn',
};

// Glass PR-8 (§ 3.4) — warm-semantic status tones; the stock red-*/warn-*/
// violet-* scales are retired. `resolved_for_couple` uses info-slate
// (--sn-info), the canonical replacement for the retired violet.
const STATUS_TONE: Record<DisputeRow['status'], string> = {
  open: 'bg-[var(--sn-warning-soft)] text-[color:var(--sn-warning)]',
  resolved_for_vendor: 'bg-[var(--sn-success-soft)] text-[color:var(--sn-success)]',
  resolved_for_couple: 'bg-[var(--sn-info-soft)] text-[color:var(--sn-info)]',
  withdrawn: 'bg-ink/10 text-ink/60',
};

const CATEGORY_LABEL: Record<DisputeRow['category'], string> = {
  no_show: 'No-show',
  late_arrival: 'Late arrival',
  quality_issue: 'Quality issue',
  communication: 'Communication',
  refund_request: 'Refund request',
  other: 'Other',
};

const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'resolved_for_vendor', label: 'Resolved · supplier' },
  { value: 'resolved_for_couple', label: 'Resolved · couple' },
  { value: 'withdrawn', label: 'Withdrawn' },
];

const CATEGORY_FILTER_OPTIONS: { value: CategoryFilter; label: string }[] = [
  { value: 'all', label: 'All categories' },
  { value: 'no_show', label: 'No-show' },
  { value: 'late_arrival', label: 'Late arrival' },
  { value: 'quality_issue', label: 'Quality issue' },
  { value: 'communication', label: 'Communication' },
  { value: 'refund_request', label: 'Refund request' },
  { value: 'other', label: 'Other' },
];

type Props = {
  searchParams: Promise<{
    status?: string;
    category?: string;
    fee_dispute?: string;
    /** A8·E-1: what a settle / resolve press did (`disputesOutcomeLine`). */
    settled?: string;
  }>;
};

/** The queue's own cap, passed to ConsoleTable as `cap`. */
const LIST_LIMIT = 200;

/**
 * The STATS scan's cap — a second, separate ceiling this page carries.
 *
 * ⚠ It is not the list's cap and it fails differently. The four numbers in the
 * banner are counts over this scan, so filling it does not shorten a list, it
 * makes every number UNDERSTATED with no visible symptom at all. Disclosed in
 * words beneath the banner rather than through `cap`, which is a list idea.
 */
const STATS_SCAN_LIMIT = 5000;

export default async function AdminDisputesPage({ searchParams }: Props) {
  await requireAdmin();
  const search = await searchParams;
  // Default landing view = open queue. That's the surface the owner reaches
  // for first (what needs attention); resolved + withdrawn are historical.
  const status = normalizeStatusFilter(search.status ?? 'open');
  const category = normalizeCategoryFilter(search.category ?? 'all');

  const admin = createAdminClient();

  // Main list query — uses the dedicated indexes on `vendor_disputes`
  // (vendor_disputes_created_at_idx) so newest-first ordering is cheap.
  let listQuery = admin
    .from('vendor_disputes')
    .select(
      'dispute_id,public_id,vendor_profile_id,payout_id,order_id,event_id,event_vendor_id,order:orders!vendor_disputes_order_id_fkey(event_id),opened_by_user_id,category,description,status,resolved_at,resolution_notes,counts_toward_demotion,vendor_contest,vendor_contested_at,created_at',
    )
    .order('created_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (status !== 'all') listQuery = listQuery.eq('status', status);
  if (category !== 'all') listQuery = listQuery.eq('category', category);
  const { data: listData, error: listError } = await listQuery;
  if (listError) {
    logQueryError('AdminDisputesPage (vendor_disputes)', listError);
  }
  // NULL, not []: a refused read must stay distinguishable from a real zero.
  const listRows = ((listData ?? null) as unknown as DisputeRow[] | null)?.map((r) => ({ ...r, event_id: r.event_id ?? r.order?.event_id ?? null })) ?? null;
  const rows = listRows ?? [];

  // Resolution lookups — one round-trip per FK table, keyed on the
  // unique-IDs in the visible page. The same shape `/admin/reviews` uses.
  const vendorIds = Array.from(
    new Set(rows.map((r) => r.vendor_profile_id).filter(Boolean)),
  );
  const openerIds = Array.from(
    new Set(rows.map((r) => r.opened_by_user_id).filter((v): v is string => Boolean(v))),
  );

  const eventIds = Array.from(new Set(rows.map((r) => r.event_id).filter((v): v is string => Boolean(v))));

  // The vendor-name + opener-user FK lookups both derive from `rows` but not
  // from each other — one parallel batch instead of two serial round-trips
  // (owner perf pass 2026-06-03). An empty id list resolves to {data:[]} with
  // no query (same pattern as vendor-dashboard/bookings).
  const [{ data: vendorData, error: vendorErr }, { data: openerData, error: openerErr }, { data: eventData, error: eventErr }] = await Promise.all([
    vendorIds.length > 0
      ? admin
          .from('vendor_profiles')
          .select('vendor_profile_id, business_name, tier_state')
          .in('vendor_profile_id', vendorIds)
      : Promise.resolve({ data: [], error: null }),
    openerIds.length > 0
      ? admin
          .from('users')
          .select('user_id, display_name, email')
          .in('user_id', openerIds)
      : Promise.resolve({ data: [], error: null }),
    eventIds.length > 0
      ? admin.from('events').select('event_id, display_name').in('event_id', eventIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  // Still open while the booking is already settled: the row says which, so it is not forgotten.
  const settledBookings = await settledBookingsOf(admin, rows.filter((r) => r.status === 'open'));
  if (eventErr) logQueryError('AdminDisputesPage (events)', eventErr);
  const eventMap = new Map((eventData ?? []).map((e) => [e.event_id as string, ((e.display_name as string | null) ?? '').trim() || 'An event without a name']));
  // A8·E-4: a refused name / opener read is said on the row — never "Unnamed supplier" with a "Free" chip.
  if (vendorErr) logQueryError('AdminDisputesPage (suppliers)', vendorErr);
  if (openerErr) logQueryError('AdminDisputesPage (openers)', openerErr);
  const suppliersUnread = Boolean(vendorErr);
  const openersUnread = Boolean(openerErr);

  const vendorMap = new Map<string, string>();
  // Priority-dispute sort — resolve each disputed vendor's tier_state so premium
  // vendors' disputes surface first. Reuses the canonical `tier_state` enum +
  // asVendorTier() normalizer other admin surfaces read (lib/vendor-tier-caps.ts).
  // This is a READ-ONLY ordering concern; nothing here writes back.
  const vendorTierMap = new Map<string, VendorTier>();
  for (const v of vendorData ?? []) {
    vendorMap.set(
      v.vendor_profile_id as string,
      ((v.business_name as string | null) ?? '').trim() || 'Unnamed supplier',
    );
    vendorTierMap.set(
      v.vendor_profile_id as string,
      asVendorTier((v as { tier_state?: string | null }).tier_state),
    );
  }

  // Tier priority rank — index into VENDOR_TIERS (free=0 … custom=highest), so
  // custom > enterprise > pro > solo > verified > free. The comment used to
  // stop at "enterprise", omitting `custom` while the CODE already ranked it —
  // corrected 2026-08-27, behaviour unchanged.
  //
  // ⚖ THIS IS QUEUE ORDERING, NOT A CONCIERGE, AND IT SURVIVES THE 2026-08-27
  // RULING FOR EXACTLY THAT REASON. The owner ruled Custom is a CAPABILITY
  // upgrade, not human attention, and the marketing promises of a "dedicated
  // account manager" and a "named contact" were deleted that day because
  // nothing implemented them. This sort DOES exist and costs nothing, so it
  // stays — but it must never be advertised as a person or as a response time.
  // There is no response-time promise anywhere in this product.
  //
  // A vendor with no resolved
  // profile (e.g. deleted) defaults to 'free' via asVendorTier(undefined).
  // 💾 Owner 2026-11-22 "SAME FEATURES IN EVERY SIZE": every paid size ranks the same (paid first, then Verified, then
  // Free) — Ultra no longer jumps Plus. Kept as a rank so the sort below is unchanged.
  const tierRank = (vendorProfileId: string): number => {
    const t = vendorTierMap.get(vendorProfileId) ?? 'free';
    return isPaidSize(t) ? 2 : VENDOR_TIERS.indexOf(t) > 0 ? 1 : 0;
  };

  // Stable re-order: tier rank DESC, then preserve the DB order the query
  // already applied (created_at DESC). `rows` is server-controlled + capped at
  // 200, so an in-memory sort is cheap and avoids a migration/RPC.
  const sortedRows = rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => {
      const rankDelta = tierRank(b.r.vendor_profile_id) - tierRank(a.r.vendor_profile_id);
      return rankDelta !== 0 ? rankDelta : a.i - b.i;
    })
    .map((x) => x.r);

  // No-Show Downpayment Protection — pull the FROZEN reservation-policy
  // acknowledgements for every vendor in view, keyed by vendor_profile_id. These
  // are the immutable evidence rows a forfeit dispute (esp. category=no_show)
  // is adjudicated against. Admin-only surface (the layout already gates on
  // is_admin), so the service-role read is in-bounds.
  // A8·E-4: null = the read was refused, said on each row ("Couldn't read"), never shown as no evidence.
  let policyAcksByVendor: Map<string, PolicyAcknowledgement[]> | null = null;
  try {
    policyAcksByVendor = await fetchPolicyAcknowledgementsByVendor({
      adminClient: admin,
      vendorProfileIds: vendorIds,
    });
  } catch (e) {
    logQueryError('AdminDisputesPage (policy acknowledgements)', e);
  }

  // Delivery Handover (Wave 4) — delivery + couple-acknowledgement state for
  // every vendor in view, keyed by vendor_profile_id. Surfaced beside a dispute
  // so support can see whether the vendor delivered and whether the couple
  // confirmed receipt. Admin-only surface (layout gates is_admin).
  let handoversByVendor: Map<string, HandoverEvidenceRow[]> | null = null;
  try {
    handoversByVendor = await fetchHandoversByVendor({
      adminClient: admin,
      vendorProfileIds: vendorIds,
    });
  } catch (e) {
    logQueryError('AdminDisputesPage (handovers)', e);
  }

  // 4 Nov 2026 · every version of each supplier's quotes in view, with exact timestamps —
  // a disagreement over what was quoted is settled from the record. null = refused (said).
  let quoteVersionsByVendor: QuoteVersionsByVendor | null = null;
  try {
    quoteVersionsByVendor = await fetchQuoteVersionsByVendor({ adminClient: admin, vendorProfileIds: vendorIds });
  } catch (e) {
    logQueryError('AdminDisputesPage (quote versions)', e);
  }

  const openerMap = new Map<string, { name: string; email: string | null }>();
  for (const u of openerData ?? []) {
    const display = ((u.display_name as string | null) ?? '').trim();
    const email = ((u.email as string | null) ?? '').trim() || null;
    openerMap.set(u.user_id as string, {
      name: display || email || 'Unknown',
      email,
    });
  }

  // Stats banner — current quarter only. We want the banner to read as a
  // pulse check ("what's happened this quarter?") rather than an
  // all-time count that grows monotonically forever.
  const quarterStart = currentQuarterStart();
  const { data: statsData, error: statsError } = await admin
    .from('vendor_disputes')
    .select('status')
    .gte('created_at', quarterStart.toISOString())
    .limit(STATS_SCAN_LIMIT);
  // NULL, not []: the banner's error was never even bound, so a refused read
  // rendered four confident zeros — "no disputes this quarter" on the disputes
  // desk. A wrong number reads as more authoritative than a missing list.
  const statRows = statsData as Array<{ status: DisputeRow['status'] }> | null;
  const countOf = (status: DisputeRow['status']): number | null =>
    statRows ? statRows.filter((r) => r.status === status).length : null;
  const stats = {
    open: countOf('open'),
    resolved_for_vendor: countOf('resolved_for_vendor'),
    resolved_for_couple: countOf('resolved_for_couple'),
    withdrawn: countOf('withdrawn'),
  };
  // The banner is a COUNT, so a truncated scan does not shorten it — it makes it
  // WRONG, which is worse than a truncated list and has no visible symptom.
  const statsTruncated = (statRows?.length ?? 0) >= STATS_SCAN_LIMIT;
  const outcome = disputesOutcomeLine(search.settled, search.fee_dispute);
  // Unread (`null`) keeps the forms: the database still decides, and a refusal is said in words.
  const canSettle = (await isFullAdmin()) !== false;

  return (
    <div className="mx-auto w-full max-w-6xl xl:max-w-7xl 2xl:max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
      <PageMasthead
        title="Disputes"
      />

      {outcome ? (
        <p
          role={outcome.tone === 'warn' ? 'alert' : 'status'}
          data-disputes-outcome={outcome.tone}
          className={
            outcome.tone === 'warn'
              ? 'mb-4 rounded-lg bg-[var(--sn-warning-soft)] px-4 py-3 text-xs text-[color:var(--sn-warning)]'
              : 'mb-4 px-1 text-xs'
          }
          style={outcome.tone === 'ok' ? { color: 'rgb(var(--color-ok))' } : undefined}
        >
          {outcome.text}
        </p>
      ) : null}

      <div className="mb-6">
        <InfoTip label="How to resolve" align="start" labelClassName="text-[13px] font-semibold text-ink/70">
          Use <span className="font-semibold">Resolve</span> on any open row to
        record the outcome (couple / supplier / withdrawn) with a note. The
        opener is notified automatically. A standalone detail page with the
        full evidence trail is the next refresh.
        </InfoTip>
      </div>

      <StatsBanner
        stats={stats}
        quarterStart={quarterStart}
        truncated={statsTruncated}
        scanLimit={STATS_SCAN_LIMIT}
      />

      <FilterStrip status={status} category={category} />

      <div className="mt-4">
        <DisputesTable
          rows={listRows === null ? null : sortedRows}
          readError={listError}
          vendorMap={vendorMap}
          vendorTierMap={vendorTierMap}
          openerMap={openerMap}
          eventMap={eventMap}
          settledBookings={settledBookings}
          policyAcksByVendor={policyAcksByVendor}
          handoversByVendor={handoversByVendor}
          quoteVersionsByVendor={quoteVersionsByVendor}
          suppliersUnread={suppliersUnread}
          openersUnread={openersUnread}
        />
      </div>

      {/* The money questions only Setnayan can answer — every payment through
          one path (owner 2026-08-28; installments H4, 2026-09-11). */}
      <PaymentDisputesSection canSettle={canSettle} />
      <DepositDisputesSection canSettle={canSettle} />
      {/* 🕵️ A supplier questioning OUR booking fee (owner 2026-07-27 grace-first ladder · 2026-11-05). */}
      <BookingFeeDisputesSection result={search.fee_dispute} canSettle={canSettle} />
    </div>
  );
}

/**
 * ⚖ THE LOCAL `StatCell` IS RETIRED, AND ONE THING IS DELIBERATELY LOST WITH IT.
 *
 * StatCell wrapped each label in a TONE — warning for open, success for resolved
 * ·vendor, info for resolved ·couple, neutral for withdrawn. KpiStatCard has no
 * tone, so those four tints are gone. That is a real loss and it is traded on
 * purpose: StatCell took `value: number`, so it could not render "unknown", and
 * this banner's read error was never bound — a refused read printed four
 * confident zeros, which on the disputes desk reads as "no disputes this
 * quarter". KpiStatCard takes `null` and renders an em-dash.
 *
 * The colour was reinforcement; the labels already say Open / Resolved · vendor
 * / Resolved · couple / Withdrawn. The number being true is not reinforcement.
 */
function StatsBanner({
  stats,
  quarterStart,
  truncated,
  scanLimit,
}: {
  stats: {
    open: number | null;
    resolved_for_vendor: number | null;
    resolved_for_couple: number | null;
    withdrawn: number | null;
  };
  quarterStart: Date;
  truncated: boolean;
  scanLimit: number;
}) {
  // The quarter is Manila's (see `currentQuarterStart`): read its month and year on the Manila calendar too.
  const quarterDay = new Date(quarterStart.getTime() + MANILA_OFFSET_MS);
  const quarterLabel = `Q${Math.floor(quarterDay.getUTCMonth() / 3) + 1} ${quarterDay.getUTCFullYear()}`;
  const measured = stats.open !== null;
  return (
    <section
      aria-label="Dispute counts this quarter"
      className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4"
    >
      <KpiStatCard label="Open" value={stats.open} />
      <KpiStatCard label="Resolved · supplier" value={stats.resolved_for_vendor} />
      <KpiStatCard label="Resolved · couple" value={stats.resolved_for_couple} />
      <KpiStatCard label="Withdrawn" value={stats.withdrawn} />
      <p className="col-span-2 mt-1 text-[12px] text-ink/70 sm:col-span-4">
        {!measured
          ? `Counts for ${quarterLabel} could not be read — these are not zero, they are unknown.`
          : truncated
            ? `Counts for ${quarterLabel} (current quarter), scanned to the first ${scanLimit.toLocaleString()} disputes — past that these numbers are an undercount, not a total.`
            : `Counts for ${quarterLabel} (current quarter).`}
      </p>
    </section>
  );
}

function FilterStrip({
  status,
  category,
}: {
  status: StatusFilter;
  category: CategoryFilter;
}) {
  return (
    <form
      method="get"
      action="/admin/disputes"
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3"
      aria-label="Dispute filters"
    >
      <div className="flex items-center gap-2 text-ink/60">
        <SlidersHorizontal aria-hidden className="h-4 w-4" strokeWidth={1.9} />
        <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">Filter</span>
      </div>
      <label className="flex flex-1 flex-col gap-1 text-xs text-ink/60 sm:flex-row sm:items-center sm:gap-2">
        <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">Status</span>
        <FieldPick name="status" label="Status" defaultValue={status} options={STATUS_FILTER_OPTIONS.map((o) => ({ key: o.value, label: o.label }))} />
      </label>
      <label className="flex flex-1 flex-col gap-1 text-xs text-ink/60 sm:flex-row sm:items-center sm:gap-2">
        <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">Category</span>
        <FieldPick name="category" label="Category" defaultValue={category} options={CATEGORY_FILTER_OPTIONS.map((o) => ({ key: o.value, label: o.label }))} />
      </label>
      <ActionButton tone="neutral" type="submit" icon={<SlidersHorizontal aria-hidden />} label="Apply" className="self-start sm:self-auto" />
    </form>
  );
}

/**
 * 🔒 A JUDGEMENT QUEUE — AND THE RESOLVE CELL IS NOT AN EXCEPTION TO THAT.
 *
 * ConsoleTable offers no actions API on purpose, so nothing here can become a
 * fast button. Resolve stays what it already was, and its shape is decided by
 * what `resolveDispute` REFUSES to run without: it throws "Pick a resolution"
 * with no outcome, and throws again unless a non-withdrawn outcome carries
 * notes. So it renders its own confirm-gated form inside its own cell — a
 * deliberate two-step on the queue where being wrong at speed costs most.
 */
function DisputesTable({
  rows,
  readError,
  vendorMap,
  vendorTierMap,
  openerMap,
  eventMap,
  settledBookings,
  policyAcksByVendor,
  handoversByVendor,
  quoteVersionsByVendor,
  suppliersUnread,
  openersUnread,
}: {
  rows: DisputeRow[] | null;
  readError?: { message?: string } | null;
  vendorMap: Map<string, string>;
  vendorTierMap: Map<string, VendorTier>;
  openerMap: Map<string, { name: string; email: string | null }>;
  eventMap: Map<string, string>;
  settledBookings: Map<string, 'hosts' | 'team'>;
  policyAcksByVendor: Map<string, PolicyAcknowledgement[]> | null;
  handoversByVendor: Map<string, HandoverEvidenceRow[]> | null;
  /** null = the read was refused — each row says so rather than showing nothing. */
  quoteVersionsByVendor: QuoteVersionsByVendor | null;
  /** A8·E-4: the supplier-name / opener reads were refused — the rows say so. */
  suppliersUnread: boolean;
  openersUnread: boolean;
}) {
  return (
    <ConsoleTable
      rows={rows}
      readPermitted
      readError={readError}
      reads="the dispute queue"
      cap={LIST_LIMIT}
      label="Disputes"
      minWidth="72rem"
      rowKey={(r) => r.dispute_id}
      empty={{
        Icon: Gavel,
        title: 'No disputes here',
        blurb:
          'A row appears here when a couple says a supplier did not deliver, or when the team upholds that. What a couple sends with “Report a problem” goes to Force majeure. The filters above decide which ones you are looking at.',
      }}
      columns={[
        {
          header: 'Dispute',
          mono: true,
          cell: (r) => (
            <>
              <p className="font-medium text-ink">{r.public_id}</p>
              {settledBookings.has(r.dispute_id) ? (
                <p className="mt-1 max-w-[14rem] font-sans text-sn-sm text-ink" data-booking-settled="">
                  {settledBookings.get(r.dispute_id) === 'hosts' ? 'The hosts say it’s sorted. ' : 'The team marked this booking complete. '}
                  This report is still open.
                </p>
              ) : null}
              {!r.counts_toward_demotion ? (
                <p className="mt-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
                  Excluded from demotion count
                </p>
              ) : null}
            </>
          ),
        },
        {
          header: 'Supplier',
          cell: (r) => (
            <span className="font-medium text-ink">
              <span className="block">
                {vendorMap.get(r.vendor_profile_id) ?? (suppliersUnread ? 'Couldn’t read the supplier' : 'Unnamed supplier')}
              </span>
              {r.event_id ? <span className="block text-sn-sm font-normal text-ink/70">{eventMap.get(r.event_id) ?? 'Couldn’t read the event'}</span> : null}
              {suppliersUnread ? null : <TierChip tier={vendorTierMap.get(r.vendor_profile_id) ?? 'free'} />}
            </span>
          ),
        },
        {
          header: 'Opened by',
          hideBelow: 'md',
          cell: (r) => {
            const opener = r.opened_by_user_id ? openerMap.get(r.opened_by_user_id) : null;
            return opener ? (
              <>
                <p className="text-ink">{opener.name}</p>
                {opener.email && opener.email !== opener.name ? (
                  <p className="text-xs text-ink/70">{opener.email}</p>
                ) : null}
              </>
            ) : (
              <span className="text-ink/70">{openersUnread ? 'Couldn’t read' : '—'}</span>
            );
          },
        },
        {
          header: 'Category',
          cell: (r) => (
            <span className="inline-flex items-center whitespace-nowrap rounded-full bg-ink/5 px-2 py-0.5 text-ink/70 text-[12px] font-bold">
              {CATEGORY_LABEL[r.category]}
            </span>
          ),
        },
        {
          header: 'Description',
          hideBelow: 'lg',
          cell: (r) => {
            const acks = policyAcksByVendor?.get(r.vendor_profile_id) ?? [];
            const handovers = handoversByVendor?.get(r.vendor_profile_id) ?? [];
            return (
              <div className="text-ink/80">
                {r.description.length > 80 ? (
                  <details>
                    <summary className="cursor-pointer">{truncate(r.description, 80)}</summary>
                    <p className="mt-1 whitespace-pre-wrap">{r.description}</p>
                  </details>
                ) : (
                  <p>{r.description}</p>
                )}
                {r.vendor_contest ? (
                  <details className="mt-2">
                    <summary className="inline-flex cursor-pointer select-none items-center gap-1 text-[12px] font-medium text-mulberry">
                      <Gavel aria-hidden className="h-3 w-3" strokeWidth={2} />
                      Supplier&apos;s response
                    </summary>
                    <p className="mt-1.5 whitespace-pre-wrap rounded-lg border border-terracotta/20 bg-terracotta/[0.04] p-2.5 text-[12px] text-ink/80">
                      {r.vendor_contest}
                    </p>
                  </details>
                ) : null}
                {policyAcksByVendor === null ? (
                  <p className="mt-2 text-[12px] text-ink/70">Couldn&rsquo;t read the reservation policy evidence.</p>
                ) : null}
                {handoversByVendor === null ? (
                  <p className="mt-2 text-[12px] text-ink/70">Couldn&rsquo;t read the delivery handovers.</p>
                ) : null}
                {acks.length > 0 ? (
                  <details className="mt-2">
                    <summary className="inline-flex cursor-pointer select-none items-center gap-1 text-[12px] font-medium text-mulberry">
                      <ShieldCheck aria-hidden className="h-3 w-3" strokeWidth={2} />
                      Reservation policy evidence ({acks.length})
                    </summary>
                    <ul className="mt-2 space-y-2">
                      {acks.map((a) => (
                        <PolicyEvidence key={a.ackId} ack={a} />
                      ))}
                    </ul>
                  </details>
                ) : null}
                <QuoteVersionsEvidence
                  groups={quoteVersionsByVendor ? quoteVersionsByVendor.get(r.vendor_profile_id) : null}
                />
                {handovers.length > 0 ? (
                  <details className="mt-2">
                    <summary className="inline-flex cursor-pointer select-none items-center gap-1 text-[12px] font-medium text-mulberry">
                      <PackageCheck aria-hidden className="h-3 w-3" strokeWidth={2} />
                      Delivery handover ({handovers.length})
                    </summary>
                    <ul className="mt-2 space-y-2">
                      {handovers.map((h) => (
                        <HandoverEvidence key={h.handoverId} handover={h} />
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
            );
          },
        },
        {
          header: 'Status',
          cell: (r) => (
            <span
              className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[12px] uppercase tracking-[0.15em] ${STATUS_TONE[r.status]}`}
            >
              {STATUS_LABEL[r.status]}
            </span>
          ),
        },
        {
          header: 'Opened',
          hideBelow: 'md',
          mono: true,
          cell: (r) => (
            <span className="whitespace-nowrap text-ink/70" title={r.created_at}>
              {relativeTime(r.created_at)}
            </span>
          ),
        },
        {
          header: 'Resolve',
          cell: (r) =>
            r.status === 'open' ? (
              <details className="min-w-[12rem]">
                <summary className="flex min-h-11 cursor-pointer select-none items-center text-sm font-medium text-mulberry sm:min-h-0 sm:text-xs">
                  Resolve
                </summary>
                <ConfirmForm
                  action={resolveDispute}
                  title="Apply this resolution?"
                  confirmLabel="Apply resolution"
                  message="This adjudicates the dispute — the decision is final, is recorded in the audit log, and notifies whoever opened it and the supplier. It binds their next step (e.g. the agreed refund, reschedule, or substitute)."
                  className="mt-2 space-y-2"
                >
                  <input type="hidden" name="dispute_id" value={r.dispute_id} />
                  <FieldPick
                    name="resolution"
                    label="Resolution outcome"
                    placeholder="Choose outcome…"
                    required
                    options={[
                      { key: 'resolved_for_couple', label: 'Resolved · couple' },
                      { key: 'resolved_for_vendor', label: 'Resolved · supplier' },
                      { key: 'withdrawn', label: 'Withdrawn' },
                    ]}
                  />
                  <span className="block text-xs text-ink/70">{REPORT_NOTE_IS_READ_BY}</span>
                  <textarea
                    name="resolution_notes"
                    rows={2}
                    placeholder="Decision + rationale (required unless withdrawn)"
                    className="input-field text-xs"
                    aria-label="Resolution notes"
                  />
                  <SubmitButton pendingLabel="Applying…" className="button-secondary text-xs">
                    Apply resolution
                  </SubmitButton>
                </ConfirmForm>
              </details>
            ) : (
              <span className="text-xs text-ink/70" title={r.resolution_notes ?? undefined}>
                {r.resolved_at ? relativeTime(r.resolved_at) : '—'}
              </span>
            ),
        },
      ]}
    />
  );
}

/**
 * No-Show Downpayment Protection — one frozen reservation-policy acknowledgement
 * rendered as immutable forfeit evidence in the admin dispute view. Shows the
 * EXACT terms the couple acknowledged at lock + when, so support adjudicates a
 * forfeit against the snapshot, not the (editable) live vendor template.
 */
function PolicyEvidence({ ack }: { ack: PolicyAcknowledgement }) {
  const p = ack.snapshot;
  const acknowledgedAt = (() => {
    const d = new Date(ack.acknowledgedAt);
    return Number.isNaN(d.getTime())
      ? ack.acknowledgedAt
      : d.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });
  })();
  const amountLabel =
    p?.downpayment_amount_php != null
      ? `₱${Math.round(p.downpayment_amount_php).toLocaleString('en-PH')}`
      : null;
  return (
    <li className="rounded-lg border border-terracotta/20 bg-terracotta/[0.04] p-2.5 text-[12px] text-ink/80">
      <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
        Acknowledged {acknowledgedAt}
      </p>
      <ul className="mt-1 space-y-0.5">
        {p?.downpayment_non_refundable ? (
          <li>
            • Downpayment{amountLabel ? ` (${amountLabel})` : ''} non-refundable
          </li>
        ) : null}
        {p?.no_show_forfeit ? <li>• No-show forfeits the downpayment</li> : null}
        {p?.refund_window_days != null ? (
          <li>• Refundable within {p.refund_window_days} day{p.refund_window_days === 1 ? '' : 's'} of booking</li>
        ) : null}
      </ul>
      {p?.cancellation_terms ? (
        <p className="mt-1 whitespace-pre-wrap border-t border-terracotta/15 pt-1 text-ink/65">
          “{p.cancellation_terms}”
        </p>
      ) : null}
    </li>
  );
}

/**
 * Delivery Handover — one vendor handover rendered as delivery/acknowledgement
 * evidence in the admin dispute view. Shows what was delivered, when, and
 * whether the couple confirmed receipt — so support sees the "did they deliver,
 * did the couple confirm?" trail when adjudicating a quality/no-show dispute.
 */
function HandoverEvidence({ handover }: { handover: HandoverEvidenceRow }) {
  const kindLabel =
    handover.kind === 'gallery_link'
      ? 'Album link'
      : handover.kind === 'file'
        ? 'Sample / proof'
        : handover.kind === 'note'
          ? 'Note'
          : 'All delivered';
  const deliveredAt = fmtPhDate(handover.deliveredAt);
  const ackedAt = fmtPhDate(handover.coupleAcknowledgedAt);
  return (
    <li className="rounded-lg border border-terracotta/20 bg-terracotta/[0.04] p-2.5 text-[12px] text-ink/80">
      <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
        {kindLabel} · delivered {deliveredAt}
      </p>
      {handover.label ? <p className="mt-0.5 text-ink/70">{handover.label}</p> : null}
      <p className="mt-1">
        {handover.status === 'acknowledged' && ackedAt
          ? `Couple confirmed receipt ${ackedAt}.`
          : handover.status === 'disputed'
            ? 'Marked disputed.'
            : 'Awaiting couple confirmation.'}
      </p>
      {handover.kind === 'gallery_link' && handover.payload ? (
        <a
          href={handover.payload}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-0.5 inline-block text-link underline"
        >
          open link
        </a>
      ) : null}
    </li>
  );
}

/**
 * Priority-dispute sort — a compact tier badge under the vendor name so an admin
 * can see at a glance which tier a disputed vendor is on (the queue is ordered
 * enterprise → free, so premium disputes surface first). Tones step up with tier
 * priority; label copy reuses the canonical TIER_LABEL map.
 */
// Glass PR-8 — tones step up with tier priority; violet (enterprise) is
// retired to info-slate (--sn-info, the canonical violet replacement).
const TIER_CHIP_TONE: Record<VendorTier, string> = {
  enterprise: 'bg-[var(--sn-info-soft)] text-[color:var(--sn-info)]',
  pro: 'bg-[var(--sn-success-soft)] text-[color:var(--sn-success)]',
  solo: 'bg-[var(--sn-warning-soft)] text-[color:var(--sn-warning)]',
  verified: 'bg-ink/10 text-ink/70',
  free: 'bg-ink/5 text-ink/55',
};

function TierChip({ tier }: { tier: VendorTier }) {
  return (
    <span
      className={`mt-1 inline-flex w-fit items-center rounded-full px-2 py-0.5 font-mono text-[12px] uppercase tracking-[0.15em] ${TIER_CHIP_TONE[tier]}`}
      title={`Supplier tier · ${TIER_LABEL[tier]}`}
    >
      {TIER_LABEL[tier]}
    </span>
  );
}

function fmtPhDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });
}

// ── Helpers ────────────────────────────────────────────────────────────────

function normalizeStatusFilter(raw: string): StatusFilter {
  switch (raw) {
    case 'all':
    case 'open':
    case 'resolved_for_vendor':
    case 'resolved_for_couple':
    case 'withdrawn':
      return raw;
    default:
      // Stale or malformed `?status=` values fall back to the default landing
      // view (`open`) rather than rejecting — admin URLs get shared around
      // and a friendly fallback beats a hard error.
      return 'open';
  }
}

function normalizeCategoryFilter(raw: string): CategoryFilter {
  switch (raw) {
    case 'all':
    case 'no_show':
    case 'late_arrival':
    case 'quality_issue':
    case 'communication':
    case 'refund_request':
    case 'other':
      return raw;
    default:
      return 'all';
  }
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  // Trim on a space boundary when possible — avoids ugly mid-word cuts on
  // single-line previews.
  const slice = text.slice(0, max);
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > max - 20 ? slice.slice(0, lastSpace) : slice) + '…';
}

const MANILA_OFFSET_MS = 8 * 3_600_000;

/**
 * 🗓 The first instant of the current quarter ON THE MANILA CALENDAR (walk 20 Dec 2026). It used the server's own
 * clock, which is UTC: for the first eight hours of a new quarter in Manila the desk still counted — and named — the
 * old one. Manila has no daylight saving, so the fixed +8 h is exact.
 */
function currentQuarterStart(now = new Date()): Date {
  const manila = new Date(now.getTime() + MANILA_OFFSET_MS);
  const month = manila.getUTCMonth();
  const quarterStartMonth = month - (month % 3);
  return new Date(Date.UTC(manila.getUTCFullYear(), quarterStartMonth, 1) - MANILA_OFFSET_MS);
}
