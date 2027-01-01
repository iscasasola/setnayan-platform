import { InfoTip } from '@/app/_components/info-tip';
import { Handshake } from 'lucide-react';
import { completionStuckReason } from '@/lib/admin/completions-stuck';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { relativeTime } from '@/lib/activity';
import { forceCompleteVendor, upholdNonDelivery } from './actions';
import { SubmitButton } from '@/app/_components/submit-button';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ConsoleTable } from '@/app/admin/_components/console-table';
import { ReadFailed } from '../_components/read-failed';

import Link from 'next/link';
import { settledBookingsOf, type OpenReportRow } from '@/lib/booking-report.server';
import { requireAdmin } from '@/lib/admin/require-admin';
export const metadata = { title: 'Completions · Admin' };

/**
 * /admin/completions — the human backstop for the per-vendor completion handshake
 * (Event Lifecycle Menu §6.1). Surfaces event_vendors rows that are STUCK and
 * can't self-resolve, so an admin can force-complete (unlock the review) or
 * uphold a non-delivery (keep the review frozen, clear the queue):
 *
 *  • disputed — a couple raised a non-delivery dispute; the review gate is frozen
 *    until someone resolves it.
 *  • awaiting_vendor, long after the event — the vendor never marked complete
 *    (the N=30d auto-complete eventually fires read-side, but an admin may act
 *    sooner).
 *  • vendor_marked, unconfirmed for days — the couple is slow to confirm (the
 *    M=7d auto-confirm eventually fires, but a stuck row is visible here).
 *
 * The "stuck" thresholds are computed in JS (PostgREST can't express `now() -
 * interval` in a filter); resolved rows (completion_resolved_at set) are excluded
 * by the query. Auth is enforced at the /admin layout (404 for non-admins); the
 * actions re-gate independently. Reads fail soft; the writes (in actions.ts) are
 * service-role behind requireAdmin().
 */

/* The "stuck" rule lives in lib/admin/completions-stuck.ts, imported below. It
   used to be declared here and NOWHERE else — which is why the queue badge,
   added on 2026-08-19, counted 45 rows while this page listed 1. */

/**
 * The cap on the SOURCE scan, not on the rendered list.
 *
 * ⚠ The two are not the same number and it matters. The rendered "needs
 * attention" list is a JS filter over this scan, so it is always shorter — which
 * means ConsoleTable's own `cap` check (rendered length >= cap) can only fire in
 * the one case where every scanned row was also stuck. The honest disclosure is
 * about the SCAN, so it is stated in `note` whenever the scan filled up. `cap` is
 * passed as well, from this same constant, because a full rendered page is
 * genuinely truncated too. Measuring downstream of the cut would under-report it.
 */
const SOURCE_SCAN_LIMIT = 500;

type EventVendorRow = {
  vendor_id: string;
  event_id: string;
  vendor_name: string | null;
  marketplace_vendor_id: string | null;
  completion_status: string | null;
  service_marked_complete_at: string | null;
  customer_confirmed_received_at: string | null;
  completion_disputed_at: string | null;
};

type AttentionRow = EventVendorRow & {
  eventName: string;
  eventDate: string | null;
  reason: 'disputed' | 'vendor_overdue' | 'awaiting_confirm';
};

const STATUS_TONE: Record<string, string> = {
  disputed: 'bg-danger-100 text-danger-800',
  awaiting_vendor: 'bg-warn-100 text-warn-900',
  vendor_marked: 'bg-sky-100 text-sky-800',
};

/**
 * What the stored word MEANS, for the person reading the row.
 *
 * 🔑 The owner saw `AWAITING_VENDOR` on this screen and asked what it was. The
 * value was rendered straight out of the database and uppercased by CSS, so the
 * badge said what the column holds instead of what is happening. A stored value
 * is not a sentence.
 *
 * Keyed beside STATUS_TONE deliberately: a status with a colour and no words is
 * how this happened, and keeping them adjacent makes the omission visible.
 */
const STATUS_LABEL: Record<string, string> = {
  disputed: 'Couple disputed it',
  awaiting_vendor: 'Supplier has not confirmed',
  vendor_marked: 'Supplier says it is done',
};

const REASON_LABEL: Record<AttentionRow['reason'], string> = {
  disputed: 'Non-delivery dispute',
  vendor_overdue: 'Supplier never marked complete',
  awaiting_confirm: 'Couple hasn’t confirmed',
};

export default async function AdminCompletionsPage() {
  await requireAdmin();
  const admin = createAdminClient();
  const now = Date.now();

  // Pull unresolved rows in the three actionable states; the "stuck" cut happens
  // in JS below. Cap generously — the JS filter trims to what truly needs eyes.
  const { data: listData, error: listError } = await admin
    .from('event_vendors')
    .select(
      'vendor_id, event_id, vendor_name, marketplace_vendor_id, completion_status, service_marked_complete_at, customer_confirmed_received_at, completion_disputed_at',
    )
    .is('completion_resolved_at', null)
    .in('completion_status', ['disputed', 'awaiting_vendor', 'vendor_marked'])
    .limit(SOURCE_SCAN_LIMIT);
  if (listError) {
    logQueryError('AdminCompletionsPage (event_vendors)', listError);
  }
  // NULL, not []: a refused read must stay distinguishable from a real zero. The
  // page used to render its error banner AND "Nothing needs attention — no open
  // disputes and no stuck completions" at the same time, which is a contradiction
  // the second half wins, because it is the one that sounds like an answer.
  const evRows = listData as EventVendorRow[] | null;
  const scanned = evRows ?? [];
  const scanFilled = scanned.length >= SOURCE_SCAN_LIMIT;

  // Resolve event display_name + event_date for the visible rows (one batch).
  const eventIds = Array.from(new Set(scanned.map((r) => r.event_id).filter(Boolean)));
  const { data: eventData, error: eventError } = eventIds.length
    ? await admin.from('events').select('event_id, display_name, event_date').in('event_id', eventIds)
    : { data: [] as Array<{ event_id: string; display_name: string | null; event_date: string | null }>, error: null };
  // 🔑 Without the event date a row cannot be judged overdue, so a refused lookup
  // silently DROPS every overdue row from the list below. Said out loud instead.
  if (eventError) logQueryError('AdminCompletionsPage (events)', eventError);
  const eventMap = new Map<string, { name: string; date: string | null }>();
  for (const e of eventData ?? []) {
    eventMap.set((e as { event_id: string }).event_id, {
      name: ((e as { display_name: string | null }).display_name ?? '').trim() || 'Untitled event',
      date: (e as { event_date: string | null }).event_date ?? null,
    });
  }

  // Resolve the platform vendor name (business_name) when linked; COALESCE to the
  // couple-entered vendor_name otherwise.
  const profileIds = Array.from(
    new Set(scanned.map((r) => r.marketplace_vendor_id).filter((v): v is string => Boolean(v))),
  );
  const { data: profileData, error: profileError } = profileIds.length
    ? await admin.from('vendor_profiles').select('vendor_profile_id, business_name').in('vendor_profile_id', profileIds)
    : { data: [] as Array<{ vendor_profile_id: string; business_name: string | null }>, error: null };
  if (profileError) logQueryError('AdminCompletionsPage (supplier names)', profileError);
  const profileMap = new Map<string, string>();
  for (const p of profileData ?? []) {
    const name = ((p as { business_name: string | null }).business_name ?? '').trim();
    if (name) profileMap.set((p as { vendor_profile_id: string }).vendor_profile_id, name);
  }

  // Compute the attention list — keep disputed always; keep stuck non-disputed.
  const attention: AttentionRow[] = [];
  for (const r of scanned) {
    const ev = eventMap.get(r.event_id);
    const eventDate = ev?.date ?? null;
    const reason = completionStuckReason(r, eventDate, now);
    if (!reason) continue;
    attention.push({
      ...r,
      eventName: ev?.name ?? 'Untitled event',
      eventDate,
      reason,
    });
  }
  // Disputes first, then oldest event first.
  attention.sort((a, b) => {
    if ((a.reason === 'disputed') !== (b.reason === 'disputed')) return a.reason === 'disputed' ? -1 : 1;
    const ad = a.eventDate ? new Date(a.eventDate).getTime() : Infinity;
    const bd = b.eventDate ? new Date(b.eventDate).getTime() : Infinity;
    return ad - bd;
  });

  // Marked complete here while a report about the booking is still open: it is settled on Disputes, and must not be forgotten.
  const { data: openReports, error: openError } = await admin
    .from('vendor_disputes')
    .select('dispute_id, public_id, vendor_profile_id, event_vendor_id, event_id, order:orders!vendor_disputes_order_id_fkey(event_id)')
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .limit(200);
  if (openError) logQueryError('AdminCompletionsPage (open reports)', openError);
  const open = ((openReports ?? []) as unknown as Array<OpenReportRow & { public_id: string; order: { event_id: string | null } | null }>).map((r) => ({ ...r, event_id: r.event_id ?? r.order?.event_id ?? null }));
  const settled = await settledBookingsOf(admin, open);
  const stillOpen = open.filter((r) => settled.get(r.dispute_id) === 'team');
  const stillOpenLine =
    stillOpen.length === 1
      ? 'A report about a booking marked complete here is still open.'
      : `${stillOpen.length} reports about bookings marked complete here are still open.`;

  // `null` when nothing was counted — "0 open disputes" over a refused read is
  // the same lie in a smaller box.
  const disputedCount = evRows ? attention.filter((r) => r.reason === 'disputed').length : null;

  return (
    <div className="mx-auto w-full max-w-6xl xl:max-w-7xl 2xl:max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
      <PageMasthead
        title="Completions"
      />

      <div className="mb-4">
        <InfoTip label="About force-complete" align="start" labelClassName="text-[13px] font-semibold text-ink/70">
          <span className="font-semibold">Force-complete</span> unlocks the couple&apos;s review +
        recommendation (use when the service was delivered and the handshake just stalled).{' '}
        <span className="font-semibold">Uphold non-delivery</span> keeps the review closed (use when
        the supplier genuinely didn&apos;t deliver) and clears the row. Both notify the couple.
        </InfoTip>
      </div>

      {eventError ? (
        <div className="mb-4">
          <ReadFailed what="the event dates, so any row that is only overdue by date may be missing from this list" />
        </div>
      ) : null}

      {stillOpen.length > 0 ? (
        <div role="status" className="mb-4 rounded-lg bg-[var(--sn-warning-soft)] px-4 py-3 text-sn-md text-[color:var(--sn-warning)]" data-reports-still-open={stillOpen.length}>
          <p>{stillOpenLine}</p>
          <Link href="/admin/disputes" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
            {stillOpen.length === 1 ? `Settle ${stillOpen[0]!.public_id} on Disputes` : 'Settle them on Disputes'}
          </Link>
        </div>
      ) : null}

      <ConsoleTable
        rows={evRows === null ? null : attention}
        readPermitted
        readError={listError}
        reads="the stuck completions queue"
        cap={SOURCE_SCAN_LIMIT}
        label="Completions needing attention"
        minWidth="60rem"
        note={
          scanFilled
            ? `The scan behind this list stopped at ${SOURCE_SCAN_LIMIT.toLocaleString()} unresolved rows, so a stuck completion beyond that point is not shown here. This list is a filter over that scan, not over the whole table.`
            : undefined
        }
        rowKey={(r) => r.vendor_id}
        empty={{
          Icon: Handshake,
          title: 'Nothing needs attention',
          blurb:
            'No open disputes, and no handshake stuck long enough to need a human. Rows appear here on their own when a supplier never marks a service complete, when a couple never confirms, or when either side disputes.',
        }}
        columns={[
          {
            header: 'Event',
            cell: (r) => (
              <>
                <p className="font-medium text-ink">{r.eventName}</p>
                {r.eventDate ? (
                  <p className="text-xs text-ink/70" title={r.eventDate}>
                    {relativeTime(r.eventDate)}
                  </p>
                ) : null}
              </>
            ),
          },
          {
            header: 'Supplier',
            cell: (r) => {
              const vendorName =
                (r.marketplace_vendor_id && profileMap.get(r.marketplace_vendor_id)) ||
                (r.vendor_name ?? '').trim() ||
                'Unnamed supplier';
              return (
                <>
                  <p className="font-medium text-ink">{vendorName}</p>
                  {!r.marketplace_vendor_id ? (
                    <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
                      Off-platform
                    </p>
                  ) : null}
                </>
              );
            },
          },
          {
            header: 'Why',
            cell: (r) => <span className="text-ink/80">{REASON_LABEL[r.reason]}</span>,
          },
          {
            header: 'Status',
            hideBelow: 'md',
            cell: (r) => (
              <span
                className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${
                  STATUS_TONE[r.completion_status ?? ''] ?? 'bg-ink/10 text-ink/70'
                }`}
              >
                {/* An unmapped value falls back to the stored word rather than to
                    an empty badge — an absence would be worse than an ugly one. */}
                {STATUS_LABEL[r.completion_status ?? ''] ?? r.completion_status}
              </span>
            ),
          },
          {
            header: 'Marked / event',
            hideBelow: 'lg',
            cell: (r) =>
              r.service_marked_complete_at ? (
                <span className="text-xs text-ink/70" title={r.service_marked_complete_at}>
                  {relativeTime(r.service_marked_complete_at)}
                </span>
              ) : (
                <span className="text-xs text-ink/70">not marked</span>
              ),
          },
          {
            header: 'Resolve',
            // Not a fast button: each outcome opens its own form, and Uphold
            // requires a note because `upholdNonDelivery` refuses to run without
            // one. The shape is decided by what the action demands, never by
            // taste — and ConsoleTable offers no actions API precisely so a
            // caller has to mean it.
            cell: (r) => (
              <div className="flex flex-col gap-2">
                <details className="min-w-[13rem]">
                  <summary className="cursor-pointer select-none text-xs font-medium text-mulberry">
                    Force-complete
                  </summary>
                  <form action={forceCompleteVendor} className="mt-2 space-y-2">
                    <input type="hidden" name="event_id" value={r.event_id} />
                    <input type="hidden" name="vendor_id" value={r.vendor_id} />
                    <textarea
                      name="note"
                      rows={2}
                      placeholder="Why (optional)"
                      className="input-field text-xs"
                      aria-label="Force-complete note"
                    />
                    <SubmitButton pendingLabel="Marking…" className="button-secondary text-xs">
                      Mark as delivered
                    </SubmitButton>
                  </form>
                </details>
                {r.reason === 'disputed' ? (
                  <details className="min-w-[13rem]">
                    <summary className="cursor-pointer select-none text-xs font-medium text-danger-700">
                      Uphold non-delivery
                    </summary>
                    <form action={upholdNonDelivery} className="mt-2 space-y-2">
                      <input type="hidden" name="event_id" value={r.event_id} />
                      <input type="hidden" name="vendor_id" value={r.vendor_id} />
                      <textarea
                        name="note"
                        rows={2}
                        required
                        placeholder="Required — what was decided and why"
                        className="input-field text-xs"
                        aria-label="Uphold note"
                      />
                      <SubmitButton pendingLabel="Applying…" className="button-secondary text-xs">
                        Keep review closed
                      </SubmitButton>
                    </form>
                  </details>
                ) : null}
              </div>
            ),
          },
        ]}
      />

      
    </div>
  );
}
