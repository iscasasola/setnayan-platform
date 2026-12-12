import { after } from 'next/server';
import { Eye } from 'lucide-react';

import { PageMasthead } from '@/app/_components/page-masthead';
import { ActionButton } from '@/components/action-button';
import { ReadFailed } from '@/app/admin/_components/read-failed';
import { RecordBack, RecordEmpty, RecordFacts, RecordHead, RecordNote, RecordRow, RecordRows, RecordSection } from '@/app/admin/_components/record-kit';
import { requireAdmin } from '@/lib/admin/require-admin';
import { logAdminDataAccess } from '@/lib/admin-data-access';
import { readViewAsGate } from '@/lib/admin-help/view-as.server';
import { UUID_RE } from '@/lib/admin-help/ops';
import { VIEW_AS_ANCHOR, endsAtWords, viewAsRecordPath } from '@/lib/admin-help/view-as';
import { formatEventDate } from '@/lib/events';
import { formatCount } from '@/lib/format-number';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readTodayShopRow } from '@/lib/supplier-today.server';
import { fetchVendorOverviewData } from '@/lib/vendor-overview';
import { TIER_LABEL, asVendorTier } from '@/lib/vendor-tier-caps';

export const metadata = { title: 'View as · Admin' };

/**
 * 👁 VIEW AS A SUPPLIER (owner 11 Dec 2026, ruling 14; drawing PR #8983 board "supplier", "View as · running"). Never
 * a sign-in as the owner: this admin page shows the console home's essentials — the plan, the bookings coming up, what
 * is waiting on them — through the SHIPPED readers the supplier's Today uses (`readTodayShopRow`,
 * `fetchVendorOverviewData`), called with the service role and this one shop's id.
 *
 * Gated on a LIVE `admin_view_as_sessions` row of THIS admin for THIS shop (`readViewAsGate`); once the time ran out it
 * says so and offers to start again on the record. Read-only: no form, no server action; the only things to press are
 * the way back and the bar's End (admin layout). Each opening is logged as who-viewed-whom against the owner.
 */
export default async function ViewAsSupplierPage({ params }: { params: Promise<{ vendorProfileId: string }> }) {
  const { vendorProfileId } = await params;
  if (!UUID_RE.test(vendorProfileId)) return <NoSuchRecord />;
  const { userId: adminUserId } = await requireAdmin();
  const record = viewAsRecordPath('supplier', vendorProfileId);
  const gate = await readViewAsGate(adminUserId, 'supplier', vendorProfileId);

  if (gate.state !== 'live') {
    return (
      <div className="mx-auto w-full max-w-[760px] px-4 py-6 sm:px-6" data-view-as-page="supplier" data-view-as-state={gate.state}>
        <PageMasthead title="View as" />
        <RecordBack href={record} label="Back to the shop" />
        {gate.state === 'unread' ? (
          <ReadFailed what="the viewing session" />
        ) : (
          <>
            <RecordNote>
              {gate.session ? 'The viewing time ran out, or it was ended.' : 'There is no viewing open for this shop.'} To look again,
              start a new one on the shop.
            </RecordNote>
            <div className="mt-3">
              <ActionButton tone="neutral" icon={<Eye aria-hidden="true" strokeWidth={1.9} />} label="Start again" href={`${record}#${VIEW_AS_ANCHOR}`} />
            </div>
          </>
        )}
      </div>
    );
  }

  const admin = createAdminClient();
  const { data: shopData, error: shopError } = await admin
    .from('vendor_profiles')
    .select('vendor_profile_id, business_name, user_id, services')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (shopError) logQueryError('admin/view-as supplier: shop', shopError);
  if (!shopError && !shopData) return <NoSuchRecord />;
  const shop = (shopData ?? null) as { business_name: string | null; user_id: string | null; services: string[] | null } | null;
  const name = shop?.business_name?.trim() || 'This shop';

  const [shopRow, overview] = await Promise.all([
    readTodayShopRow(admin, vendorProfileId),
    shop ? fetchVendorOverviewData(admin, vendorProfileId, shop.services ?? []).catch(() => null) : Promise.resolve(null),
  ]);

  after(() => {
    if (!shop?.user_id) return;
    return logAdminDataAccess(admin, {
      adminUserId,
      accessedUserId: shop.user_id,
      surface: 'admin_view_as_supplier',
      context: { vendor_profile_id: vendorProfileId, session_id: gate.session.session_id },
    });
  });

  const upcoming = overview?.upcoming ?? [];
  const bookingsRead = overview !== null && overview.bookingsComplete !== false;
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-6 sm:px-6" data-view-as-page="supplier" data-view-as-state="live">
      <PageMasthead title={`View as ${name}`} />
      <RecordBack href={record} label="Back to the shop" />
      <RecordHead
        small="What the owner sees on Today · read-only"
        name={shopError ? 'Couldn’t read the shop' : name}
        line={`Viewing ${endsAtWords(gate.session.ends_at)}`}
      />

      <RecordSection label="Plan">
        {shopRow === null ? (
          <ReadFailed what="the plan" />
        ) : (
          <RecordFacts
            label="Plan"
            items={[
              ['Plan', TIER_LABEL[asVendorTier(shopRow.tierState ?? null)]],
              ['Verified', shopRow.verified ? 'Yes' : 'Not yet'],
            ]}
          />
        )}
      </RecordSection>

      <RecordSection label="Coming up">
        {!bookingsRead ? (
          <ReadFailed what="the bookings" />
        ) : upcoming.length === 0 ? (
          <RecordEmpty>No bookings coming up.</RecordEmpty>
        ) : (
          <RecordRows label="Coming up">
            {upcoming.map((b) => (
              <RecordRow
                key={b.id}
                title={b.eventName}
                line={`${formatEventDate(b.date)}${b.inDays === 0 ? ' · Today' : b.inDays === 1 ? ' · Tomorrow' : ` · In ${b.inDays} days`}`}
              />
            ))}
          </RecordRows>
        )}
      </RecordSection>

      <RecordSection label="Waiting on them">
        {overview === null || overview.deskIncomplete ? (
          <ReadFailed what="what is waiting on them" />
        ) : (
          <RecordFacts
            label="Waiting on them"
            items={[
              ['New on Today', formatCount(overview.whatsNew.length)],
              ['To do', formatCount(overview.ongoing.length)],
              ['New inquiries', overview.inquiries28 === undefined ? 'Couldn’t read' : formatCount(overview.inquiries28)],
              [
                'Booked this month',
                overview.bookedThisMonth === undefined || overview.bookedThisMonth === null ? 'Couldn’t read' : formatCount(overview.bookedThisMonth),
              ],
            ]}
          />
        )}
      </RecordSection>
      <RecordNote>You can only look. Nothing here replies, quotes, edits or pays.</RecordNote>
    </div>
  );
}

/**
 * A wrong or gone address says so in a sentence instead of `notFound()`: this page streams under its section's
 * loading boundary, so a 404 decided here would arrive after an HTTP 200 and a skeleton
 * (`a-route-decides-before-it-streams.test.ts`).
 */
function NoSuchRecord() {
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-6 sm:px-6" data-view-as-page="supplier" data-view-as-state="missing">
      <PageMasthead title="View as" />
      <RecordBack href={'/admin/accounts'} label="Back to People" />
      <RecordNote>There is no such shop.</RecordNote>
    </div>
  );
}
