import { getCurrentUser } from '@/lib/auth';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { redirect } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { displayUrlsForPrivateStoredAssets } from '@/lib/uploads';
import { disputeEvidencePolicy } from '@/lib/r2-client-ref';
import { sweepEscalateStaleFlags } from '@/lib/force-majeure';
import { PageMasthead } from '@/app/_components/page-masthead';
import { AccessUnread } from '../_components/hosts-only-page';
import { DISPUTES_KEPT_WHY, HostsKeepThis } from '../_components/hosts-keep-this';
import { ReadRefusedNotice } from '../_components/read-refused-notice';
import { eventMemberTypeOnce } from '@/lib/event-membership-once';
import { logQueryError } from '@/lib/supabase/error-detect';
import { FlagCard, NewFlagForm, type EventVendorRow, type FlagRow } from './_components/dispute-parts';

export const metadata = { title: 'Disputes' };

/** The only words this page prints for `?error=` (A2-S1). Unknown keys read as the plain fallback. */
const DISPUTE_ERROR_COPY: Record<string, string> = {
  upload_failed: 'Couldn’t upload that photo. Try a smaller image (JPG, PNG or WEBP), then file again.',
  save_failed: 'Couldn’t file that — nothing was changed. Try again.',
};

type Props = {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ filed?: string; error?: string; supplier?: string }>;
};

export default async function CoupleDisputesPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  const search = await searchParams;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // A dispute is filed and read by the hosts alone (the table says so too): anybody else is told whose page this is,
  // never "No disputes on record" and never a form that is refused.
  const member = await eventMemberTypeOnce(supabase, eventId, user.id);
  if (member.error) return <AccessUnread title="Disputes" />;
  if ((member.data as { member_type?: string } | null)?.member_type !== 'couple') {
    return <HostsKeepThis title="Disputes" kicker="Disputes" why={DISPUTES_KEPT_WHY} />;
  }

  // Per the no-cron lock (PR #47, 2026-05-14): every couple pageview
  // sweeps stale `open` / `under_review` flags past their 7-day window.
  // Uses the admin client because RLS restricts UPDATE to admins.
  await sweepEscalateStaleFlags(createAdminClient());

  const [flagsRes, vendorsRes] = await Promise.all([
    supabase
      .from('force_majeure_flags')
      .select(
        'flag_id, public_id, event_vendor_id, flag_type, description, evidence_urls, status, resolution_notes, auto_resolve_at, resolved_at, created_at',
      )
      .eq('event_id', eventId)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('event_vendors')
      .select('vendor_id, vendor_name, status')
      .eq('event_id', eventId)
      // …and a supplier whose booking ended: the report about it stands after the end.
      .or(`status.in.(${[...BOOKED_EVENT_VENDOR_STATUSES, 'shortlisted'].join(',')}),lock_agreed_at.not.is.null`)
      .order('vendor_name', { ascending: true }),
  ]);

  // A2-G15: a refused read is never "No disputes on record" / "Existing flags (0)". The error reaches the render.
  const flagsRefused = Boolean(flagsRes.error);
  const vendorsRefused = Boolean(vendorsRes.error);
  if (flagsRes.error) logQueryError('CoupleDisputesPage.flags', flagsRes.error, { eventId }, 'graceful_degrade');
  if (vendorsRes.error) logQueryError('CoupleDisputesPage.vendors', vendorsRes.error, { eventId }, 'graceful_degrade');
  const flags = (flagsRes.data ?? []) as FlagRow[];
  const vendors = (vendorsRes.data ?? []) as EventVendorRow[];

  // Build a lookup so flag rows can show the affected vendor's name.
  const vendorById = new Map<string, EventVendorRow>(
    vendors.map((v) => [v.vendor_id, v]),
  );

  // Pre-resolve every flag's evidence URLs. Legacy http(s) URLs pass through
  // unchanged; new r2:// refs get a 24h presigned GET. The map is keyed by
  // flag_id so `<FlagCard>` can look up the resolved hrefs without
  // smuggling secrets back through React state.
  const evidenceUrlMap: Record<string, string[]> = {};
  await Promise.all(
    flags.map(async (f) => {
      if (!f.evidence_urls?.length) return;
      // 🔒 Evidence lives in the PRIVATE thread-files bucket; signed only from
      // THIS event's `events/<id>/disputes/` folder (the uploader's own).
      evidenceUrlMap[f.flag_id] = await displayUrlsForPrivateStoredAssets(
        f.evidence_urls,
        disputeEvidencePolicy(eventId),
      );
    }),
  );

  return (
    <section className="sn-col space-y-6">
      <PageMasthead
        titleNode={
          <span>
            <span>
              <AlertTriangle aria-hidden className="h-5 w-5" strokeWidth={1.75} />
            </span>
            Disputes
          </span>
        }
      />

      {search.filed ? (
        <p
          role="status"
          className="rounded-md border border-success-300/60 bg-success-50/80 px-4 py-3 text-sm text-success-900"
        >
          Flag filed. We&rsquo;ll be in touch — track its status below.
        </p>
      ) : null}
      {search.error ? (
        <p
          role="alert"
          className="rounded-md border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-sm text-terracotta-700"
        >
          {/* A2-S1: fixed words only; a crafted ?error= cannot put text on the page. */}
          {DISPUTE_ERROR_COPY[search.error] ?? DISPUTE_ERROR_COPY.save_failed}
        </p>
      ) : null}

      {vendorsRefused ? <ReadRefusedNotice what="your booked suppliers" /> : null}
      <NewFlagForm eventId={eventId} vendors={vendors} about={typeof search.supplier === 'string' ? search.supplier : null} />

      <section aria-labelledby="existing-flags" className="space-y-3">
        <h2
          id="existing-flags"
          className="sn-eye"
        >
          {flagsRefused ? 'Your disputes' : `Your disputes (${flags.length})`}
        </h2>
        {flagsRefused ? (
          <ReadRefusedNotice what="your disputes" />
        ) : flags.length === 0 ? (
          <div className="sn-row border-dashed p-8 text-center text-sm text-ink/70">
            No disputes on record. Open one above if something goes
            wrong with a supplier.
          </div>
        ) : (
          <ul className="space-y-3">
            {flags.map((f) => (
              <FlagCard
                key={f.flag_id}
                flag={f}
                vendor={vendorById.get(f.event_vendor_id ?? '') ?? null}
                resolvedEvidenceUrls={evidenceUrlMap[f.flag_id] ?? null}
              />
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

