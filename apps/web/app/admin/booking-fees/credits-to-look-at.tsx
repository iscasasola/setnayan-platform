import { Fragment } from 'react';
import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import { TEMPLATE_SUBLINE, TemplateEmpty, TemplateFail, TemplateRow, TemplateRows, TemplateSection } from '@/app/_components/template-rows';
import { AreaFence } from '@/app/admin/_components/area-fence';
import { logQueryError } from '@/lib/supabase/error-detect';
import { formatCentavosPhp } from '@/lib/payouts';
import { formatRecordedAt } from '@/lib/recorded-at';
import { creditReasons, creditTrouble, type CreditLookRow } from '@/lib/work-credits';
import { tidyWorkCredits } from '@/lib/work-credits.server';
import { CreditPriceForm } from './credit-price-form';
import { LookedAtButton } from './looked-at-button';

const day = (iso: string) => formatRecordedAt(iso) ?? 'on an unread day';

/**
 * 🤝 CREDITS TO LOOK AT — a shop credited as "They worked our event" whose event had already met it on Setnayan before
 * the credit was asked, with what came first and when. Where Setnayan connected them the booking rule decides by itself,
 * so only a price or a booking somebody must look at is here. Being listed blocks nobody, charges nothing, tells nobody;
 * "Looked at" takes the line off this list.
 */
export async function CreditsToLookAt({ admin }: { admin: SupabaseClient }) {
  await tidyWorkCredits(admin, null);
  const { data, error } = await admin.rpc('work_credits_to_look_at');
  if (error) logQueryError('admin/booking-fees.credits', error);
  const rows = (data ?? []) as CreditLookRow[];

  const shopName = new Map<string, string>();
  const eventName = new Map<string, string>();
  if (rows.length > 0) {
    const [shops, events] = await Promise.all([
      admin.from('vendor_profiles').select('vendor_profile_id, business_name').in('vendor_profile_id', [...new Set(rows.map((r) => r.vendor_profile_id))]),
      admin.from('events').select('event_id, display_name').in('event_id', [...new Set(rows.map((r) => r.event_id))]),
    ]);
    if (shops.error) logQueryError('admin/booking-fees.credits.shops', shops.error);
    if (events.error) logQueryError('admin/booking-fees.credits.events', events.error);
    for (const s of shops.data ?? []) shopName.set(s.vendor_profile_id as string, (s.business_name as string | null)?.trim() || 'A supplier');
    for (const e of events.data ?? []) eventName.set(e.event_id as string, (e.display_name as string | null)?.trim() || 'An event');
  }

  return (
    <TemplateSection
      label="Credits to look at"
      tip="Hosts can name a shop that worked their event for 30 days after it. These are the ones where the event and the shop had already met on Setnayan before that."
      data="credits"
    >
      {error ? (
        <TemplateFail retryHref="/admin/booking-fees" data="credits">
          Couldn&rsquo;t read the credits &mdash; not the same as none.
        </TemplateFail>
      ) : rows.length === 0 ? (
        <TemplateEmpty data="credits">No credit to look at.</TemplateEmpty>
      ) : (
        <>
          <p className={`py-1 ${TEMPLATE_SUBLINE}`} data-credits-note="">
            Listed only. Being listed charges nothing, stops nobody and tells nobody.
          </p>
          <AreaFence area="prices_promos" level="basic">
          <TemplateRows label="Credits to look at">
            {rows.map((r) => (
              <Fragment key={r.credit_id}>
                <TemplateRow
                  data={r.credit_id}
                  wrap
                  title={
                    <Link href={`/admin/vendors/${r.vendor_profile_id}`} className="underline decoration-ink/25 underline-offset-4">
                      {shopName.get(r.vendor_profile_id) ?? 'A supplier'} · {eventName.get(r.event_id) ?? 'An event'}
                    </Link>
                  }
                  line={
                    <span className="tabular-nums" data-credit-why="">
                      {r.status === 'accepted' ? 'Credit accepted, asked' : r.status === 'booked' ? 'Booked, asked' : 'Credit asked'} {day(r.asked_at)}
                      {creditTrouble(r, formatCentavosPhp) ? ` · ${creditTrouble(r, formatCentavosPhp)}` : ''} · before it: {creditReasons(r, day, formatCentavosPhp).join(' · ') || 'nothing on record'}
                    </span>
                  }
                  right={r.price_doubt_at && r.status === 'asked' ? undefined : <LookedAtButton creditId={r.credit_id} />}
                />
                {/* Under the words, never beside them: on a phone the box left them one letter wide. */}
                {r.price_doubt_at && r.status === 'asked' ? (
                  <li className="pb-3">
                    <AreaFence area="prices_promos" level="escalated">
                      <CreditPriceForm creditId={r.credit_id} pesos={r.price_centavos == null ? '' : String(Number(r.price_centavos) / 100)} />
                    </AreaFence>
                  </li>
                ) : null}
              </Fragment>
            ))}
          </TemplateRows>
          </AreaFence>
        </>
      )}
    </TemplateSection>
  );
}
