import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import PaymentOptionsSurface from '../payment-options/surface';
import { BranchPanel } from '../shop/_components/branch-panel';
import { fetchCorrectionRequests } from '@/lib/vendor-corrections';
import { createAdminClient } from '@/lib/supabase/admin';
import { readShopPageSeat } from '@/lib/shop-page-edit.server';
import { loadDetailsData } from './details-data';
import { DetailsScreen } from './_components/details-screen';
import { shopGearBodyAlways } from '../shop/_components/shop-settings-body';
import { fetchVendorFirstStepsState } from '@/lib/vendor-first-steps.server';
import { readTourSeen } from '@/lib/tour-seen.server';
import { SETUP_TOUR_KEY, shopSetupView } from '@/lib/supplier-setup';
import { displayServiceLabel } from '@/lib/vendors';
import { shopPageLock } from '@/app/vendor-dashboard/_components/shop-page-lock';

export const metadata = { title: 'Your details' };

/**
 * /vendor-dashboard/profile — YOUR DETAILS (simpler supplier dashboard step 5, 2026-10-14).
 *
 * ⏮ RETIRED 2026-07-05, BACK 2026-10-14. It became a redirect into My Shop when the identity fields and the media
 * editors moved onto Shop's tiles. The approved prototype (moment 6) gives the details their own list again —
 * profile picture › Your details, or Shop › Page › the first row — so this address is that list. The editors are the
 * same ones the tiles held (see `details-screen.tsx`); the old `?saved=1` / `?error=` / `?msg=` targets that still
 * point here land on it, and `/verify` (`#docs`), `/payment-options` (`#pay`) and `/branches` (`#where`) forward
 * into its folds.
 */
export default async function YourDetailsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; error?: string; gear?: string; gsec?: string; addpay?: string }>;
}) {
  const shut = await shopPageLock('Your details');
  if (shut) return shut;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  // No shop resolved (or the read failed): back to the dashboard, whose layout tells the two apart — never to
  // /open-shop on a read that might simply have failed (`the-open-shop-redirect-is-a-proven-absence`).
  if (!profile) redirect('/vendor-dashboard');

  // 🔢 ONE CHECKLIST, ONE COUNT (walk W1-B10): the "N of 6" here is Today's "Get your shop live" six — the same rail,
  // the same step-6 record, the same assembly (`shopSetupView`). A verified shop has no rail (Today folds nothing),
  // so neither surface counts; a refused read is said, never guessed.
  const [d, rail, qrSaved, seat] = await Promise.all([
    loadDetailsData(supabase, profile),
    fetchVendorFirstStepsState(supabase, profile).catch(() => undefined),
    readTourSeen(supabase, user.id, SETUP_TOUR_KEY).catch(() => null),
    readShopPageSeat(supabase, user.id),
  ]);
  // The asks already waiting: the owner's own session read them; for a Shop Manager the server reads the gate's shop.
  if (seat.manages && !seat.owned) d.openCorrections = await fetchCorrectionRequests(createAdminClient(), { status: 'open', vendorProfileId: d.vendorId });
  const live =
    rail === undefined
      ? ('unread' as const)
      : rail === null
        ? null
        : shopSetupView({ d, rail, qrSaved, serviceLabel: displayServiceLabel });

  return (
    <DetailsScreen
      d={d}
      seat={seat}
      live={live}
      payBody={seat.manages ? <PaymentOptionsSurface searchParams={searchParams} embedded preloaded={d.pay} /> : null}
      branchBody={<BranchPanel {...d.branch} seat={seat} />}
      gearBody={shopGearBodyAlways(await searchParams)}
    />
  );
}
