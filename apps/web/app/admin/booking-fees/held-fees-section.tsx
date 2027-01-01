import type { SupabaseClient } from '@supabase/supabase-js';
import { Receipt } from 'lucide-react';

import { AreaFence } from '@/app/admin/_components/area-fence';
import { TemplateFail, TemplateRow, TemplateRows, TemplateSection } from '@/app/_components/template-rows';
import { ActionButton } from '@/components/action-button';
import { manilaDay } from '@/lib/manila-clock';
import { formatCentavosPhp } from '@/lib/payouts';
import { logQueryError } from '@/lib/supabase/error-detect';
import { HeldFeeButtons } from './held-fee-buttons';

/**
 * FEES ON HOLD (owner 30 Dec 2026, "Hold the unpaid fee"): a booking with a confirmed payment ended, and its fee was not paid.
 * Nothing closes one by itself. An admin says whether the booking is really off: then the fee closes; if not, it is due again.
 */
export type HeldFee = {
  chargeId: string;
  supplier: string;
  eventId: string | null;
  /** The fee and its top-up together: one booking, one answer. */
  centavos: number;
  since: string;
  /** Where the payment that has to be checked first is. Null = nothing was sent. */
  paymentHref: string | null;
};

export async function HeldFeesSection({ admin, fees, unread }: { admin: SupabaseClient; fees: readonly HeldFee[]; unread: boolean }) {
  if (fees.length === 0) return null;
  const ids = [...new Set(fees.map((f) => f.eventId).filter((id): id is string => !!id))];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data, error } = await admin.from('events').select('event_id, display_name').in('event_id', ids);
    if (error) logQueryError('admin/booking-fees.held (event names)', error);
    for (const e of (data ?? []) as Array<{ event_id: string; display_name: string | null }>) if (e.display_name) names.set(e.event_id, e.display_name);
  }
  return (
    <TemplateSection
      label="On hold"
      right={`${fees.length} to answer`}
      tip="These bookings ended after the couple had paid the supplier, and the booking fee was not paid. The supplier has nothing to pay until you answer. Nothing here closes by itself."
      data="held-fees"
    >
      {unread ? (
        <TemplateFail retryHref="/admin/booking-fees" data="held-fees">
          Couldn&rsquo;t check whether a payment was sent for these.
        </TemplateFail>
      ) : null}
      <TemplateRows label="On hold">
        {fees.map((f) => (
          <TemplateRow
            key={f.chargeId}
            data={f.chargeId}
            stack
            edge="due"
            title={`${f.supplier} · ${formatCentavosPhp(f.centavos)}`}
            line={`${f.eventId ? (names.get(f.eventId) ?? 'An event') : 'Event deleted'} · on hold since ${manilaDay(f.since)}${f.paymentHref ? '. A payment was sent for this fee. Check it first: confirm or refuse it, then answer here.' : ''}`}
            right={
              f.paymentHref ? (
                <ActionButton tone="ok" icon={<Receipt aria-hidden strokeWidth={1.9} />} label="Check payment" href={f.paymentHref} />
              ) : (
                <AreaFence area="payments" level="escalated" note="side">
                  <HeldFeeButtons chargeId={f.chargeId} supplier={f.supplier} centavos={f.centavos} />
                </AreaFence>
              )
            }
          />
        ))}
      </TemplateRows>
    </TemplateSection>
  );
}
