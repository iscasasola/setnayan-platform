'use server';

/**
 * Locked QR claim. The couple, signed in, picks one of their events and the
 * single-use token is consumed by the atomic, race-safe vendor_claim_locked_qr()
 * RPC — which locks the vendor, freezes the payment plan, and records the
 * downpayment. See migration 20270414692373. On success the couple lands on that
 * event's vendors surface with the new booking already locked in.
 */

import { packageIsOnlyAskedFor } from '@/lib/package-only-asked-for.server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { tellIfThePlacesChange } from '@/lib/place-moved.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openTheCoordinatorsSeatForBooking } from '@/lib/coordinator-grant';
import { mintBookingFeeForBooking } from '@/lib/booking-fee-mint.server';
import { areBookingsOpen } from '@/lib/bookings-open.server';
import { gownLookIdOf } from '@/lib/gown-maker';
import { postGownLookCard } from '@/lib/gown-maker.server';
import { moveScheduleWithDate } from '@/lib/ceremony-time.server';
import { exactDayOf } from '@/lib/schedule-datetime-local';
import { routes } from '@/lib/routes';
import { isDateHeldRefusal } from '@/lib/closed-day';

function backToLock(token: string, status: string): never {
  redirect(`/vendor/lock/${encodeURIComponent(token)}?status=${status}`);
}

/** A code can carry the event's date: the Schedule then stands on it too. The booking stands either way. */
async function scheduleFollowsTheClaim(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string): Promise<void> {
  const { data, error } = await supabase.from('events').select('event_date, event_date_precision').eq('event_id', eventId).maybeSingle();
  const toDay = data ? exactDayOf(data.event_date, data.event_date_precision) : null;
  const shifted = error || !toDay ? null : await moveScheduleWithDate({ supabase, eventId, fromDay: null, toDay });
  if (error || (shifted && !shifted.ok)) console.error('[locked-qr] the schedule did not follow the date:', error?.message ?? (shifted as { error: string }).error);
}

/**
 * Copy the vendor's chosen template contract onto the couple's freshly-locked
 * booking (owner 2026-07: "pick a contract for this process"). Runs once, right
 * after a successful ('ok') claim — the single-use token guarantees no repeat.
 * Uses the admin client because the CLAIMER is the couple, who has no RLS write
 * path into vendor_contracts, and reads the shop's OWN contract only. Self-swallowing: a contract-copy hiccup must never
 * undo the (already-committed) lock. Reuses the same R2 file (no re-upload).
 */
async function materializeLockedContract(
  token: string,
  eventId: string,
  eventVendorId: string,
): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: tok } = await admin
      .from('vendor_locked_qr_tokens')
      .select('source_contract_id, vendor_profile_id, created_by_user_id')
      .eq('token', token)
      .maybeSingle();
    const sourceContractId = (tok as { source_contract_id?: string } | null)?.source_contract_id;
    if (!tok || !sourceContractId) return;
    const t = tok as { vendor_profile_id: string; created_by_user_id: string };

    const { data: src } = await admin
      .from('vendor_contracts')
      .select('title, description, file_url, file_name, file_size_bytes, mime_type')
      .eq('contract_id', sourceContractId)
      .eq('vendor_profile_id', t.vendor_profile_id)
      .maybeSingle();
    if (!src) return;

    await admin.from('vendor_contracts').insert({
      vendor_profile_id: t.vendor_profile_id,
      event_id: eventId,
      event_vendor_id: eventVendorId,
      uploaded_by_user_id: t.created_by_user_id,
      ...(src as Record<string, unknown>),
      status: 'sent_for_signature',
      sent_for_signature_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[locked-qr] materializeLockedContract:', err);
  }
}

export async function claimLockedQr(formData: FormData): Promise<void> {
  const token = String(formData.get('token') ?? '').trim();
  const eventId = String(formData.get('event_id') ?? '').trim();
  if (!token) redirect('/');
  if (!eventId) backToLock(token, 'pick_event');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/signup?as=couple&next=${encodeURIComponent(`/vendor/lock/${token}`)}`);
  }

  // 🚪 DOOR 7b · BOOKINGS CLOSED (owner 2026-11-02, `lib/bookings-open.ts`). A code printed before bookings closed
  // stays unused (single-use, so nothing is lost) — the couple is told why instead of a generic error.
  if (!(await areBookingsOpen())) backToLock(token, 'bookings_closed');

  await tellIfThePlacesChange(eventId);
  const { data, error } = await supabase.rpc('vendor_claim_locked_qr', {
    p_token: token,
    p_event_id: eventId,
  });
  // ✅ A shop that is not verified cannot be booked (`enforce_booking_requires_verified_vendor` raises
  // `vendor_not_verified`) — said by name, not as "something went wrong" (audit G8).
  // 📶 A day one of the shop's team holds for expo mode (`event_vendors_respect_offline_holds` raises `date_held`) reads
  // as the closed-day sentence, as on every other couple door — never who or why, never "something went wrong".
  if (error && isDateHeldRefusal(error.message)) backToLock(token, 'date_held');
  if (error) backToLock(token, /vendor_not_verified/.test(error.message ?? '') ? 'not_verified' : 'error');

  const result = data as { status?: string; event_vendor_id?: string } | null;
  const verdict = result?.status ?? 'error';
  if (verdict === 'ok' || verdict === 'already_claimed') {
    // First successful claim materializes the chosen contract onto the booking.
    if (verdict === 'ok' && result?.event_vendor_id) {
      await materializeLockedContract(token, eventId, result.event_vendor_id);
      // 💸 THE CLAIM COMPLETES A HANDSHAKE, SO IT MAKES THE FEE (audit
      // 2026-10-12 C4 · owner #1). The supplier's printed QR IS their yes. The
      // claim books the row and holds the date but never sets
      // `deposit_acknowledged_at`, so before this no charge was ever made for
      // it — no receipt, no audit trail, and (now that "no charge" is not
      // unlocked) a supplier locked out of their own client. A client who came
      // through the supplier's own QR is an import, so this is
      // `waived_import` unless Setnayan introduced them first. Fail-soft: the
      // claim is committed; the dashboard catch-up re-makes a failed fee.
      try {
        await mintBookingFeeForBooking(createAdminClient(), {
          eventVendorId: result.event_vendor_id,
          door: 'locked_qr_claim',
        });
      } catch (err) {
        console.error('[locked-qr] booking fee mint failed:', err);
      }
    }
    if (verdict === 'ok') await scheduleFollowsTheClaim(supabase, eventId);
    // 🚪 A coordinator booked by this claim gets their seat (the one shared door; idempotent, so `already_claimed`
    // is safe too; a no-op unless the row is BOOKED and a coordinator's).
    await openTheCoordinatorsSeatForBooking(createAdminClient(), { eventVendorId: result?.event_vendor_id, actorUserId: user.id });
    revalidatePath(`/dashboard/${eventId}/vendors`);
    // 👗 A Booked code made from Share a design (drawing gown_maker_way_in_2026-12-03, C6): the shop's look lands in this
    // couple's chat with the shop ("From the shop"), and they land there. Once per chat, so a re-scan is safe. A look
    // that is not this code's shop's, is hidden, or does not post never undoes the booking: Suppliers, as before.
    const lookId = gownLookIdOf(formData.get('gown_look'));
    if (lookId) {
      const admin = createAdminClient();
      const { data: owner } = await admin.from('vendor_locked_qr_tokens').select('vendor_profile_id').eq('token', token).maybeSingle();
      const shop = (owner as { vendor_profile_id?: string } | null)?.vendor_profile_id;
      const threadId = shop ? await postGownLookCard(admin, { vendorProfileId: shop, lookId, eventId, openedBy: user.id }) : null;
      if (threadId) redirect(routes.dashboard.messages.detail(eventId, threadId));
    }
    redirect(`/dashboard/${eventId}/vendors?locked=1`);
  }
  if (verdict === 'package_here') {
    const { data: code } = await createAdminClient().from('vendor_locked_qr_tokens').select('vendor_profile_id').eq('token', token).maybeSingle();
    const shop = (code as { vendor_profile_id?: string } | null)?.vendor_profile_id;
    if (shop && (await packageIsOnlyAskedFor({ eventId, vendorProfileId: shop }))) backToLock(token, 'package_asked');
  }
  // taken | void | invalid | not_your_event | unauthenticated | date_full (A6-71: the first registered claim won the date)
  backToLock(token, verdict);
}
