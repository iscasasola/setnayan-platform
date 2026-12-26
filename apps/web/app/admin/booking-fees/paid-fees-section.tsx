import type { SupabaseClient } from '@supabase/supabase-js';

import { AreaFence } from '@/app/admin/_components/area-fence';
import { Badge } from '@/app/_components/badge';
import { TemplateEmpty, TemplateFail, TemplateRow, TemplateRows, TemplateSection } from '@/app/_components/template-rows';
import { carryCentavos } from '@/lib/booking-fee-carry';
import { manilaDay } from '@/lib/manila-clock';
import { formatCentavosPhp } from '@/lib/payouts';
import { logQueryError } from '@/lib/supabase/error-detect';
import { BookingOffButton } from './booking-off-button';

/**
 * ♻ PAID FEES — where an admin confirms a booking is off (owner 24 Dec 2026), so its paid fee comes off that supplier's
 * open bill (owner 25 Dec 2026), or their next one. A booking cancelled before the couple paid carries over by itself and never shows here.
 *
 * Bookings already cancelled come first: those are the ones waiting on us. The rest are listed because a booking the
 * couple has paid on cannot be cancelled in the app, so "it is off" reaches us through a dispute or a message.
 */
const LIMIT = 100;

type PaidRow = {
  charge_id: string;
  event_id: string | null;
  vendor_profile_id: string;
  amount_charged_centavos: number | string | null;
  carried_in_centavos: number | string | null;
  paid_at: string | null;
  booking_ended_at: string | null;
};

export async function PaidFeesSection({ admin }: { admin: SupabaseClient }) {
  const { data, error } = await admin
    .from('booking_fee_charges')
    .select('charge_id, event_id, vendor_profile_id, amount_charged_centavos, carried_in_centavos, paid_at, booking_ended_at')
    .eq('status', 'paid')
    .eq('kind', 'primary')
    .is('carried_over_at', null)
    .is('badge_reward_id', null)
    .or('amount_charged_centavos.gt.0,carried_in_centavos.gt.0')
    .order('booking_ended_at', { ascending: true, nullsFirst: false })
    .order('paid_at', { ascending: false })
    .limit(LIMIT);
  if (error) logQueryError('admin/booking-fees.paid', error);
  const rows = (data ?? []) as PaidRow[];

  const names = new Map<string, string>();
  const events = new Map<string, string>();
  if (rows.length > 0) {
    const eventIds = [...new Set(rows.map((r) => r.event_id).filter((id): id is string => !!id))];
    const [shops, evs] = await Promise.all([
      admin.from('vendor_profiles').select('vendor_profile_id, business_name').in('vendor_profile_id', [...new Set(rows.map((r) => r.vendor_profile_id))]),
      eventIds.length > 0 ? admin.from('events').select('event_id, display_name').in('event_id', eventIds) : { data: [], error: null },
    ]);
    // Names are best-effort: a refused read costs the row its NAME, not the row.
    if (shops.error) logQueryError('admin/booking-fees.paid (supplier names)', shops.error);
    if (evs.error) logQueryError('admin/booking-fees.paid (event names)', evs.error);
    for (const v of (shops.data ?? []) as Array<{ vendor_profile_id: string; business_name: string | null }>)
      if (v.business_name) names.set(v.vendor_profile_id, v.business_name);
    for (const e of (evs.data ?? []) as Array<{ event_id: string; display_name: string | null }>)
      if (e.display_name) events.set(e.event_id, e.display_name);
  }

  return (
    <TemplateSection
      label="Paid fees"
      tip="If a booking is off, confirm it here and the fee the supplier paid comes off the bill they have open, or their next one. No cash is sent back. A booking cancelled before the couple paid carries over by itself and does not show here."
      data="paid-fees"
    >
      {error ? (
        <TemplateFail retryHref="/admin/booking-fees" data="paid-fees">
          Couldn&rsquo;t read the paid fees &mdash; not the same as none.
        </TemplateFail>
      ) : rows.length === 0 ? (
        <TemplateEmpty data="paid-fees">No paid booking fee yet.</TemplateEmpty>
      ) : (
        <TemplateRows label="Paid fees">
          {rows.map((r) => {
            const supplier = names.get(r.vendor_profile_id) ?? 'A supplier';
            const paid = carryCentavos(r.amount_charged_centavos) + carryCentavos(r.carried_in_centavos);
            const event = r.event_id ? events.get(r.event_id) : null;
            return (
              <TemplateRow
                key={r.charge_id}
                data={r.charge_id}
                stack
                edge={r.booking_ended_at ? 'due' : undefined}
                title={`${supplier} · ${formatCentavosPhp(paid)}`}
                line={`${event ?? 'Event deleted'}${r.paid_at ? ` · paid ${manilaDay(r.paid_at)}` : ''}`}
                right={
                  <>
                    {r.booking_ended_at ? <Badge tone="wait">Booking cancelled</Badge> : null}
                    <AreaFence area="payments" level="escalated" note="side">
                      <BookingOffButton chargeId={r.charge_id} supplier={supplier} />
                    </AreaFence>
                  </>
                }
              />
            );
          })}
        </TemplateRows>
      )}
    </TemplateSection>
  );
}
