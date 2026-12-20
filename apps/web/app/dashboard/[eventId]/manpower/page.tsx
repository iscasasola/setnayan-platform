import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Users, Banknote, BadgeCheck, Clock } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { PostGigDrawer } from './_components/post-gig-drawer';
import type { ManpowerGigRow, ManpowerGigStatus } from '@/app/vendor-dashboard/manpower/actions';
import { cancelGigFromHost } from './host-actions';
import { SubmitButton } from '@/app/_components/submit-button';
import { logQueryError } from '@/lib/supabase/error-detect';
import { PageMasthead } from '@/app/_components/page-masthead';
import { StayForm } from '@/app/_components/stay-form';
import { InfoTip } from '@/app/_components/info-tip';
import { ReadRefusedNotice } from '../_components/read-refused-notice';

// RW-312: the tab reads "Manpower · Setnayan" (the root template adds the brand), like Sponsors.
export const metadata = {
  title: 'Manpower',
};

/**
 * V2 Phase F · Host-side manpower surface.
 *
 * WHY (canonical · CLAUDE.md 2026-05-28 third row § (a) Phase F):
 * the host posts a ₱15k day-of crew gig (e.g., "8-person setup crew for
 * 6 AM call time"). A nearby Setnayan-platform vendor sees the gig in
 * /vendor-dashboard/manpower and accepts via a 2-token handshake. The
 * cash itself NEVER flows through Setnayan — host pays vendor crew direct
 * (cash, GCash, bank). Per RR 16-2023 1% Intermediary Tax exemption,
 * Setnayan has zero BIR 2307 / EWT / OR obligation on this leg.
 *
 * Entry points (orphan-prevention):
 *   1. Tile in /dashboard/[eventId] TILES grid (added in this PR).
 *   2. Direct URL.
 */

type SearchParams = {
  posted?: string;
  cancelled?: string;
  error?: string;
};

const STATUS_LABEL: Record<ManpowerGigStatus, string> = {
  pending: 'Open for suppliers',
  accepted: 'Crew assigned',
  completed: 'Wrapped',
  cancelled: 'Cancelled',
};

const STATUS_STYLE: Record<ManpowerGigStatus, string> = {
  pending: 'bg-warn-50 text-warn-900 ring-warn-300/40',
  accepted: 'bg-success-50 text-success-900 ring-success-300/40',
  completed: 'bg-slate-100 dark:bg-ink/[0.06] text-slate-800 dark:text-ink ring-slate-300/40 dark:ring-ink/20',
  cancelled: 'bg-danger-50 text-danger-900 ring-danger-300/40',
};

function formatPhp(centavos: number): string {
  return `₱${(centavos / 100).toLocaleString('en-PH', {
    maximumFractionDigits: 0,
  })}`;
}

function formatRelative(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleString('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default async function HostManpowerPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { eventId } = await params;
  const sp = await searchParams;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // Verify host access via event_members. RLS on event_members will gate
  // this read · if it returns no rows, the user is not a couple/host.
  const { data: membership, error: membershipError } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .eq('member_type', 'couple')
    .maybeSingle();
  // ⚠ the viewer's membership. Absence DENIES rather than renders.
  if (membershipError) {
    logQueryError('ManpowerPage.membership', membershipError, { eventId }, 'graceful_degrade');
  }

  if (!membership) {
    redirect('/dashboard');
  }

  // Read gigs for this event. The host-reads-own-event RLS policy gates
  // SELECT visibility; the join to vendor_profiles for accepted gigs lets
  // us show the accepting vendor's business name to the host.
  // ⚠ `posted_by_user_id` was DECLARED NOT NULL by 20260704020000 but never
  // landed in prod (that migration's CREATE TABLE IF NOT EXISTS no-op'd against
  // a pre-existing table). Reconciled by 20271011120000. Until then this SELECT
  // 42703'd and the host's gig list was permanently empty — as was the vendor
  // surface, and postManpowerGig()'s INSERT of the same column, which is why
  // prod has 0 gigs.
  const { data: gigsRaw, error: gigsError } = await supabase
    .from('manpower_gigs')
    .select(
      'gig_id, event_id, posted_by_user_id, vendor_profile_id, gig_label, cash_amount_php_centavos, handshake_tokens_consumed, status, posted_at, accepted_at, completed_at, cancelled_at, cancellation_reason, notes, bir_exempt_note',
    )
    .eq('event_id', eventId)
    .order('posted_at', { ascending: false });

  if (gigsError) {
    logQueryError('manpower:hostGigList', gigsError, { eventId });
  }
  const gigs = (gigsRaw ?? []) as ManpowerGigRow[];

  // Look up accepted vendors' business names (single batch read).
  const vendorIds = gigs
    .map((g) => g.vendor_profile_id)
    .filter((id): id is string => Boolean(id));
  const vendorNames = new Map<string, string>();
  if (vendorIds.length > 0) {
    const { data: vendors, error: vendorsError } = await supabase
      .from('vendor_profiles')
      .select('vendor_profile_id, business_name')
      .in('vendor_profile_id', vendorIds);
    // ⚠ the suppliers whose crew this page counts. Refused, the headcount reads as zero
    // ⚠ on a surface somebody plans catering and transport against.
    if (vendorsError) {
      logQueryError('ManpowerPage.vendors', vendorsError, { eventId }, 'graceful_degrade');
    }
    for (const row of vendors ?? []) {
      vendorNames.set(row.vendor_profile_id, row.business_name);
    }
  }

  const pending = gigs.filter((g) => g.status === 'pending');
  const accepted = gigs.filter((g) => g.status === 'accepted');
  const wrapped = gigs.filter(
    (g) => g.status === 'completed' || g.status === 'cancelled',
  );

  // Keeps the shared shell (owner 2026-08-18) — this was a second <main> inside
  // the event layout's own. The full-height paint is KEPT: it is what makes the
  // page read as its own surface, and dropping it would be a visual change
  // nobody asked for.
  //
  // ⚠ A JSX COMMENT CANNOT SIT HERE. `return ( {/* … */} <div> )` is two
  // expressions, not one — it parses as an object literal and the file stops
  // compiling. A note ABOVE the return is the only place it fits.
  return (
    <div
      className="min-h-screen bg-page"
      style={{ color: 'var(--m-ink)' }}
    >
      <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-8 sm:px-6">
        <Link
          href={`/dashboard/${eventId}`}
          // 📐 Design template (rules 1 · 3 · 14): a 44-px way back in the accent, not a 20-px slate link.
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sn-accent"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          Back to event home
        </Link>

        <PageMasthead
          title="Manpower"
        />

        {sp.posted ? (
          <div
            role="status"
            className="mt-6 rounded-md border border-success-300/50 bg-success-50 px-4 py-3 text-sm text-success-900"
          >
            Gig posted. Suppliers near your venue can now accept.
          </div>
        ) : null}
        {sp.cancelled ? (
          <div
            role="status"
            className="mt-6 rounded-md border border-warn-300/50 bg-warn-50 px-4 py-3 text-sm text-warn-900"
          >
            Gig cancelled. The supplier (if assigned) has been notified.
          </div>
        ) : null}
        {sp.error ? (
          <div
            role="alert"
            className="mt-6 rounded-md border border-danger-300/50 bg-danger-50 px-4 py-3 text-sm text-danger-900"
          >
            {decodeURIComponent(sp.error)}
          </div>
        ) : null}

        <div className="mt-6">
          <PostGigDrawer eventId={eventId} />
        </div>

        {/* BIR posture callout — surfaced honestly so the host knows what
            Setnayan does and does not do. Brand voice, no legalese. */}
        {/* 📐 DESIGN TEMPLATE (14 Nov 2026, rules 2 · 7): no tile — the section label, one line, the rest behind ⓘ. */}
        <aside className="mt-6">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">Setnayan note</p>
          <div className="mt-1.5 text-sm text-ink">
            <InfoTip label="The cash amount you set on each gig flows directly from you to the supplier’s crew." labelAs="span" align="start">
              We don’t process the payment, so there’s no Setnayan receipt for this leg. The accepting supplier handles
              their own BIR Form 2307 as the income recipient.
            </InfoTip>
          </div>
        </aside>

        {/* Gigs lists, grouped by status. A2-H5: a refused gig read is said once, never as three empty groups. */}
        {gigsError ? (
          <ReadRefusedNotice what="your posted gigs" className="mt-10" />
        ) : (
        <section className="mt-10 space-y-10">
          <GigGroup
            title="Open for suppliers"
            icon={<Clock className="h-4 w-4" strokeWidth={1.75} />}
            empty="No open gigs. Post one above to start."
            gigs={pending}
            vendorNames={vendorNames}
            allowCancel
            allowComplete={false}
          />
          <GigGroup
            title="Crew assigned"
            icon={<BadgeCheck className="h-4 w-4" strokeWidth={1.75} />}
            empty="No crews are confirmed yet."
            gigs={accepted}
            vendorNames={vendorNames}
            allowCancel
            allowComplete={false}
          />
          <GigGroup
            title="Wrapped"
            icon={<Users className="h-4 w-4" strokeWidth={1.75} />}
            empty="Past gigs will appear here after the event."
            gigs={wrapped}
            vendorNames={vendorNames}
            allowCancel={false}
            allowComplete={false}
          />
        </section>
        )}
      </div>
    </div>
  );
}

function GigGroup({
  title,
  icon,
  empty,
  gigs,
  vendorNames,
  allowCancel,
}: {
  title: string;
  icon: React.ReactNode;
  empty: string;
  gigs: ManpowerGigRow[];
  vendorNames: Map<string, string>;
  allowCancel: boolean;
  allowComplete: boolean;
}) {
  return (
    <div>
      <h2 className="m-display-tight flex items-center gap-2 text-xl">
        {icon}
        {title}
      </h2>
      {gigs.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500 dark:text-ink/60">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {gigs.map((gig) => (
            <li
              key={gig.gig_id}
              className="sn-row p-4"
              style={{ boxShadow: 'var(--m-shadow-sm)' }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-ink">
                    {gig.gig_label}
                  </p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-ink/80">
                    <Banknote
                      className="-mt-0.5 mr-1 inline-block h-4 w-4 text-slate-500 dark:text-ink/60"
                      strokeWidth={1.75}
                    />
                    {formatPhp(gig.cash_amount_php_centavos)} · paid directly to
                    crew
                  </p>
                  {gig.vendor_profile_id ? (
                    <p className="mt-1 text-sm text-slate-700 dark:text-ink/80">
                      Accepted by{' '}
                      <span className="font-medium">
                        {vendorNames.get(gig.vendor_profile_id) ?? 'Supplier'}
                      </span>{' '}
                      · {formatRelative(gig.accepted_at)}
                    </p>
                  ) : null}
                  {gig.notes ? (
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-ink/80">
                      {gig.notes}
                    </p>
                  ) : null}
                  {gig.cancellation_reason ? (
                    <p className="mt-2 text-sm text-danger-700">
                      Cancellation reason: {gig.cancellation_reason}
                    </p>
                  ) : null}
                </div>
                <span
                  className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs ring-1 ${STATUS_STYLE[gig.status]}`}
                >
                  {STATUS_LABEL[gig.status]}
                </span>
              </div>

              {allowCancel ? (
                <StayForm door="manpower.cancelGigFromHost" action={cancelGigFromHost} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="gig_id" value={gig.gig_id} />
                  <input type="hidden" name="event_id" value={gig.event_id} />
                  <label className="flex-1 min-w-[180px]">
                    <span
                      className="sn-eye mb-1"
                      style={{ letterSpacing: '0.2em', fontSize: '11px' }}
                    >
                      Reason
                    </span>
                    <input
                      type="text"
                      name="reason"
                      placeholder="Why are you cancelling?"
                      minLength={4}
                      maxLength={500}
                      required
                      className="w-full rounded-md border border-slate-300 dark:border-ink/20 bg-raised px-3 py-2 text-sm text-slate-900 dark:text-ink placeholder:text-slate-400 dark:placeholder:text-ink/50 focus:border-slate-500 dark:focus:border-ink/35 focus:outline-none"
                    />
                  </label>
                  <SubmitButton
                    pendingLabel="Cancelling…"
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-ink/20 bg-raised px-3 py-2 text-xs font-medium text-danger-700 hover:bg-danger-50"
                  >
                    Cancel gig
                  </SubmitButton>
                </StayForm>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
