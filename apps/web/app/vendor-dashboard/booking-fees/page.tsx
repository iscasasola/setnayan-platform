import { asksToBePaid } from '@/lib/payment-so-far';
import { readBillsSent } from '@/lib/payment-so-far.server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser, loginRedirectPath } from '@/lib/auth';
import {
  fetchVendorFeeOrders,
  bucketFeeOrders,
  FEE_ORDERS_UNREADABLE,
  otherShopsWithAFee,
} from '@/lib/vendor-booking-fees.server';
import { sumFeeOrderTotalsPhp } from '@/lib/vendor-booking-fees';
import { BookingFeesBody } from './booking-fees-body';
import { OtherShopFees } from './other-shop-fees';
import { fetchUserRoleSummary } from '@/lib/roles';
import { resolveActiveShopId } from '@/lib/active-shop';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import {
  fetchWaivedFeeCharges, readFeeCarryWaiting,
  FEE_BILLS_UNREADABLE,
} from '@/lib/booking-fee-disclosure.server';
import type { WaivedFeeCharge } from '@/lib/booking-fee-disclosure';
import { FEE_FREE_RULE_IN_APP } from '@/lib/booking-fee-who-words';
import { getLiveBookingFeeSchedule } from '@/lib/booking-fee-settings.server';
import { readLaunchOffer } from '@/lib/launch-offer.server';
import { launchOfferFeesLine } from '@/lib/launch-offer';
import { isBookingFeeEnabled } from '@/lib/booking-fee-gate';
import { readWaivedForPage } from '@/lib/booking-fees-page-reads';

import { canManageVendor, resolveVendorRole, resolveVendorStanding } from '@/lib/vendor-role';
import { RoleLock } from '../_components/role-lock';

export const metadata = { title: 'Booking fees · Supplier' };

/**
 * /vendor-dashboard/booking-fees — the vendor-facing list of their Setnayan
 * booking-fee orders (a tapered rate, NOT a flat one — owner 2026-11-20; the rates, the cap and the minimum are the
 * live schedule's, said on the page by `<BookingFeeLine>` and never typed here: A6-61a, "no price in a comment"
 * wins). Each row links to
 * the same manual-QR pay flow couples use, reachable from the Plan hub
 * doorway. READ-ONLY surfacing: this never mints or mutates a fee — it lists the
 * orders the fee-charge path already created (RLS scopes to the caller's own).
 *
 * Not flag-gated at the page level: a vendor with an outstanding fee must always
 * be able to reach + pay it (deep-link durability). The DOORWAY that advertises
 * this page + the notification sweep ARE flag-gated, so nothing new is surfaced
 * while the fee system is dark.
 */
export default async function VendorBookingFeesPage() {
  const user = await getCurrentUser();
  if (!user) redirect(loginRedirectPath('/vendor-dashboard/booking-fees'));
  const supabase = await createClient();

  // 🔒 Every booking's fee is the shop's money: its owner and its Shop Managers. Somebody else reads who opens it, never
  // "nothing to pay". The free bookings and the fee carried over are read with the server's rights, so they wait for this.
  const role = await resolveVendorRole(supabase, user.id);
  // The list is one shop's: a fee due in another shop of theirs is named, so nobody reads "nothing to pay" over a due day.
  const elsewhere = (async () => otherShopsWithAFee(supabase, user.id, await resolveActiveShopId(supabase, user.id), (await fetchUserRoleSummary(supabase, user.id)).vendorProfiles))().catch(() => []);
  if (role && !canManageVendor(role)) {
    return (
      <section className="mx-auto w-full max-w-xl px-4 pb-32 pt-6 sm:px-6" data-role-locked-page="money_settings">
        <h1 className="sn-h1">Booking fees</h1>
        <RoleLock duty={(await resolveVendorStanding(supabase, user.id).catch(() => null))?.duty ?? null} capability="money_settings" className="mt-4" />
        <OtherShopFees shops={await elsewhere} />
      </section>
    );
  }

  // ⚡ A6-61: the reads that ask nothing of each other go in one batch (design-and-wiring D16); only the waived
  // charges wait, because they need the shop id.
  const profileRead = fetchOwnVendorProfile(supabase, user.id);
  const [read, profile, feeSchedule] = await Promise.all([
    // The bills of the shop they stand in. A shop that could not be read leaves nobody without their bills.
    profileRead.then((p) => fetchVendorFeeOrders(supabase, user.id, p?.vendor_profile_id ?? null)),
    profileRead,
    getLiveBookingFeeSchedule(),
  ]);
  const unreadable = read === FEE_ORDERS_UNREADABLE;
  const orders = unreadable ? [] : read;
  const { due, settled, closed } = bucketFeeOrders(orders);

  // THE FREE BOOKINGS BELONG ON THE FEE LIST TOO (owner 2026-09-20). A waived
  // charge mints no `orders` row, so until now this page — the one place a
  // supplier goes to read their fees — showed nothing at all for the first five
  // and then a bill for the sixth. Unreadable renders nothing, never an implied
  // "you have had no free bookings".
  // 🧾 A6-59 (final check 25 Nov): no shop id is not "no free bookings" — the waived reader answers [] for a missing
  // id, which drew no section at all. A shop that could not be read is said as unread.
  // (With the fee system dark there is nothing to list either way — the reader's own first answer.)
  // A role that was not read is not a yes: the shop-wide lists stay unread, and are said so.
  const waivedRead =
    (await readWaivedForPage(
      role ? profile?.vendor_profile_id : null,
      isBookingFeeEnabled(),
      (id) => fetchWaivedFeeCharges(createAdminClient(), id),
      FEE_BILLS_UNREADABLE,
    )) ?? FEE_BILLS_UNREADABLE;
  const waived: WaivedFeeCharge[] = waivedRead === FEE_BILLS_UNREADABLE ? [] : waivedRead;

  // ♻ Paid on a cancelled booking, waiting for the next fee (owner 2026-12-09, 6). null = could not be read.
  const carryWaiting =
    !isBookingFeeEnabled() || !profile?.vendor_profile_id ? 0 : role ? await readFeeCarryWaiting(createAdminClient(), profile.vendor_profile_id) : null;

  // `null` when ANY due order's total could not be read — the banner then names
  // the count and says the amount is unreadable, instead of printing a sum that
  // silently counted the unreadable one as ₱0.
  // Read with the server's rights, for bills just proven the reader's: the owner and a Shop Manager may each have sent one.
  // What was already sent leaves the sum: a payment we are checking is not one to make.
  const sent = new Map([...(await readBillsSent(createAdminClient(), due, user.id))].flatMap(([id, s]) => (s.sent ? [[id, s.sent] as const] : [])));
  const totalDue = sumFeeOrderTotalsPhp(due.filter((o) => asksToBePaid(sent.get(o.order_id))));

  // The owner's LIVE rate for the fee line below (`feeSchedule`, read in the batch) — null prints no rate, never the
  // code default. 🎁 F-W1-30: the launch offer, said where the supplier reads their fees — from the live settings.
  const launchLine = launchOfferFeesLine(await readLaunchOffer(createAdminClient()).catch(() => null), Date.now());

  return (
    <BookingFeesBody
      orders={unreadable ? null : orders}
      due={due}
      settled={settled}
      closed={closed}
      totalDue={totalDue}
      sent={sent}
      waived={waivedRead === FEE_BILLS_UNREADABLE ? null : waived}
      schedule={feeSchedule}
      launchLine={launchLine}
      carryWaiting={carryWaiting}
      freeRule={FEE_FREE_RULE_IN_APP}
      elsewhere={await elsewhere}
    />
  );
}
