import { getCurrentUser, loginRedirectPath } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readOpenReports } from '@/lib/vendor-overview-desk-reads';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { canManageVendor, resolveVendorRole } from '@/lib/vendor-role';
import { ToolFail, ToolPage, ToolPin } from '../_components/tool-page';
import { DisputesView, type DisputeRow } from './_components/disputes-view';
import { keepParamsFrom } from '../_components/list-pager';
import { paginate } from '@/lib/paginate';
import { readVendorDisputes } from '@/lib/vendor-disputes-read';

export const metadata = { title: 'Disputes · Supplier' };

/**
 * /vendor-dashboard/disputes — "Stand up for yourself" mediation.
 *
 * Every dispute a couple files against you is reviewed by a NEUTRAL Setnayan
 * team BEFORE it can touch your rating. An unreviewed dispute never counts
 * toward demotion (migration 20270413204817) — the team looks at the record
 * first. This surface lets you:
 *   • SEE every dispute filed against your shop + its current status.
 *   • CONTEST an open dispute — write your side of the story; the team reads it
 *     when they adjudicate.
 *   • TRACK the outcome once the team rules.
 *
 * Reads are RLS-scoped: vendor_disputes_self_read lets you read only disputes
 * against your own profile (or ones you opened). The one admin read is HOW MANY reports to Setnayan are open about
 * this shop (never what was written): the empty page must not praise over one.
 */

type Props = {
  searchParams: Promise<{ dpage?: string; [key: string]: string | string[] | undefined }>;
};

export default async function VendorDisputesPage({ searchParams }: Props) {
  const search = await searchParams;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect(loginRedirectPath('/vendor-dashboard/disputes')); // A6-65

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) {
    return (
      <ToolPage name="disputes">
        <ToolPin route="/vendor-dashboard/disputes" title="Disputes" />
        <p className="mt-3 text-[15px] text-[color:var(--m-slate-2)]">
          Set up your supplier profile first. If a couple ever raises a concern
          about a booking, it&rsquo;ll show up here — and a neutral Setnayan team
          reviews it before it can affect your standing.
        </p>
      </ToolPage>
    );
  }

  // The database gives this list to the owner and Shop Managers only. Anybody else reads an empty one, which must never be
  // drawn as "No disputes".
  const role = await resolveVendorRole(supabase, user.id).catch(() => null);
  if (!role || !canManageVendor(role)) {
    return (
      <ToolPage name="disputes">
        <ToolPin route="/vendor-dashboard/disputes" title="Disputes" />
        {role ? (
          <div className="mt-3 space-y-1 text-sn-base text-ink" data-disputes-closed="">
            <p>This list is for the shop&rsquo;s owner and Shop Managers.</p>
            <p>A report about one of your own clients is on that client&rsquo;s page.</p>
          </div>
        ) : (
          <ToolFail data="disputes-role" title="Couldn’t read your role just now" line="Nothing was changed." retryHref="/vendor-dashboard/disputes" />
        )}
      </ToolPage>
    );
  }

  // RLS-scoped: only disputes filed against this vendor's profile (or opened by
  // this user). No admin client — the vendor's own session is enough.
  // Read to the END (`readVendorDisputes`), then drawn 20 at a time through the
  // shared pager. It was `.limit(200)`: the 201st dispute could not be seen,
  // so it could not be contested.
  // The hosts' open reports to Setnayan are another record, and stand on Today. Only how many there are is asked here, so
  // the empty page never says "nice work" over one.
  const [disputeRead, reports] = await Promise.all([
    readVendorDisputes<DisputeRow>(supabase, profile.vendor_profile_id),
    readOpenReports(createAdminClient(), profile.vendor_profile_id),
  ]);
  if (reports.error) logQueryError('VendorDisputesPage.openReports', new Error(reports.error), { vendor_profile_id: profile.vendor_profile_id }, 'graceful_degrade');
  const incomplete = !disputeRead.complete;
  const rows = disputeRead.rows;
  const disputesPage = paginate(rows, search.dpage);

  return (
    <DisputesView
      rows={rows}
      incomplete={incomplete}
      paged={disputesPage}
      openReports={reports.error || !reports.complete ? null : reports.rows.length}
      keepParams={keepParamsFrom(search, ['dpage'])}
    />
  );
}
