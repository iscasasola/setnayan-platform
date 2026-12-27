import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { emitNotification } from '@/lib/notification-emit';
import { logQueryError } from '@/lib/supabase/error-detect';
import { routes } from '@/lib/routes';

/**
 * THE COUPLE HEARS "BOOKED" WHEN THE FEE SETTLES — for a booking whose yes was
 * held back before 9 Dec 2026. Since then (specs DECISION_LOG cb0e43d2 decision
 * 4, option B) the couple is told at the yes itself, so this sends only to a
 * couple member who was never told about this booking.
 *
 * Called by the booking-fee settle hook (`lib/sku-activation.ts`) ONLY when the
 * charge flipped to paid just now, so it sends once. It says nothing about a
 * fee (R12, owner #14): to the couple, the supplier has finished saying yes.
 *
 * Only a PRIMARY lock charge on a booking the supplier AGREED to is a held-back
 * yes; an amendment top-up, or a booking confirmed some other way (a direct
 * lock while the handshake flag is off, a Locked-QR claim — whose couple was
 * told at the time), sends nothing here. Fully fail-soft: the payment approval
 * is committed and must not be undone by a notification.
 */
export async function tellCoupleTheBookingIsConfirmed(
  admin: SupabaseClient,
  chargeId: string,
): Promise<void> {
  try {
    const { data: charge, error } = await admin
      .from('booking_fee_charges')
      .select('event_vendor_id, kind, source, booking_ended_at, work_credit_id')
      .eq('charge_id', chargeId)
      .maybeSingle();
    if (error) {
      logQueryError('couple-booking-confirmed.charge', error, { chargeId });
      return;
    }
    const c = charge as { event_vendor_id?: string | null; kind?: string; source?: string; booking_ended_at?: string | null; work_credit_id?: string | null } | null;
    if (!c?.event_vendor_id || c.kind !== 'primary' || c.source !== 'lock') return;
    // The booking ended before this payment was checked: the money carries over, and nobody said yes to anything.
    if (c.booking_ended_at) return;

    const { data: ev, error: evErr } = await admin
      .from('event_vendors')
      .select('event_id, vendor_name, lock_request_state, archived_at')
      .eq('vendor_id', c.event_vendor_id)
      .maybeSingle();
    if (evErr) {
      logQueryError('couple-booking-confirmed.booking', evErr, { chargeId });
      return;
    }
    const row = ev as {
      event_id?: string | null;
      vendor_name?: string | null;
      lock_request_state?: string | null;
      archived_at?: string | null;
    } | null;
    if (!row?.event_id || row.archived_at || row.lock_request_state !== 'agreed') return;

    const vendorName = row.vendor_name ?? 'Your supplier';
    const { data: members, error: mErr } = await admin
      .from('event_members')
      .select('user_id')
      .eq('event_id', row.event_id)
      .eq('member_type', 'couple');
    if (mErr) {
      logQueryError('couple-booking-confirmed.members', mErr, { chargeId });
      return;
    }
    // ⏳ Since 9 Dec 2026 (decision 4, option B) the couple hears the yes AT the yes. This settle notice is now only for a
    // booking whose yes was held back before that change: a member already told about THIS booking is not told twice.
    // A refused read tells them (a second "said yes" is a smaller wrong than none).
    const workspace = routes.dashboard.vendors.workspace(row.event_id, c.event_vendor_id);
    for (const m of (members ?? []) as Array<{ user_id: string | null }>) {
      if (!m.user_id) continue;
      const { data: told, error: toldErr } = await admin
        .from('notifications')
        .select('notification_id')
        .eq('user_id', m.user_id)
        .eq('type', 'lock_request_agreed')
        .like('related_url', `${workspace}%`)
        .limit(1);
      if (toldErr) logQueryError('couple-booking-confirmed.told', toldErr, { chargeId });
      else if ((told ?? []).length > 0) continue;
      await emitNotification({
        userId: m.user_id,
        type: 'lock_request_agreed',
        title: `${vendorName} said yes`,
        // 🤝 Registered after the event: there is no plan to pay, so the words say what is there.
        body: c.work_credit_id
          ? `${vendorName} is on your event now, and can add their photos. You can leave them a review.`
          : `${vendorName} confirmed your booking. Open the workspace to see your payment plan and how to pay them.`,
        relatedUrl: c.work_credit_id ? workspace : `${workspace}?tab=payments`,
      });
    }
  } catch (e) {
    console.warn(`[couple-booking-confirmed] notify failed for charge ${chargeId}:`, e);
  }
}
