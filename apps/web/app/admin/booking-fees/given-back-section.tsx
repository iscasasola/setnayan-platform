import type { SupabaseClient } from '@supabase/supabase-js';

import { AreaFence } from '@/app/admin/_components/area-fence';
import { TemplateFail, TemplateRow, TemplateRows, TemplateSection } from '@/app/_components/template-rows';
import { FEE_CHOICE_LABEL, readFeeChoice } from '@/lib/booking-fee-given-back';
import { manilaDay } from '@/lib/manila-clock';
import { formatCentavosPhp } from '@/lib/payouts';
import { logQueryError } from '@/lib/supabase/error-detect';
import { GivenBackButtons } from './given-back-buttons';

/**
 * REFUNDED FEES (owner 2 Jan 2027): the whole fee was given back while the booking goes on. The ones without an answer come
 * first; an answer can change until a new bill is paid, and then the fee leaves this list.
 */
const LIMIT = 100;

type Row = {
  charge_id: string;
  vendor_profile_id: string;
  event_id: string | null;
  amount_charged_centavos: number | string;
  given_back_at: string;
  given_back_choice: string | null;
  shop: { business_name: string | null } | null;
  event: { display_name: string | null } | null;
};

export async function GivenBackSection({ admin }: { admin: SupabaseClient }) {
  const { data, error } = await admin
    .from('booking_fee_charges')
    .select(
      'charge_id, vendor_profile_id, event_id, amount_charged_centavos, given_back_at, given_back_choice, shop:vendor_profiles(business_name), event:events(display_name)',
    )
    .not('given_back_at', 'is', null)
    .in('status', ['waived_import', 'pending'])
    .is('booking_ended_at', null)
    .order('given_back_choice', { ascending: true, nullsFirst: true })
    .order('given_back_at', { ascending: false })
    .limit(LIMIT);
  if (error) logQueryError('admin/booking-fees.given-back', error);
  const rows = (data ?? []) as unknown as Row[];
  if (!error && rows.length === 0) return null;
  const open = rows.filter((r) => !r.given_back_choice).length;
  return (
    <TemplateSection
      label="Refunded"
      right={open > 0 ? `${open} to answer` : undefined}
      tip="The whole booking fee was given back and the booking goes on. Say whether the supplier is billed again. Until you answer, they have nothing to pay."
      data="given-back-fees"
    >
      {error ? (
        <TemplateFail retryHref="/admin/booking-fees" data="given-back-fees">
          Couldn&rsquo;t read the refunded fees &mdash; not the same as none.
        </TemplateFail>
      ) : (
        <TemplateRows label="Refunded">
          {rows.map((r) => {
            const choice = readFeeChoice(r.given_back_choice);
            const supplier = r.shop?.business_name ?? 'A supplier';
            const centavos = Number(r.amount_charged_centavos);
            return (
              <TemplateRow
                key={r.charge_id}
                data={r.charge_id}
                stack
                edge={choice ? undefined : 'due'}
                title={`${supplier} · ${formatCentavosPhp(centavos)}`}
                line={`${r.event?.display_name ?? 'An event'} · refunded ${manilaDay(r.given_back_at)}${choice ? ` · ${FEE_CHOICE_LABEL[choice]}` : ''}`}
                right={
                  <AreaFence area="payments" level="escalated" note="side">
                    <GivenBackButtons chargeId={r.charge_id} supplier={supplier} now={choice} />
                  </AreaFence>
                }
              />
            );
          })}
        </TemplateRows>
      )}
    </TemplateSection>
  );
}
