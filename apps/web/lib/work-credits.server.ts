import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { AFTER_THE_DAY_ADD_COLUMNS, afterTheDayAdds, type AfterTheDayAdds } from '@/lib/after-the-day-adds';
import { formatPapicDayInWords } from '@/lib/papic-window';
import { metLine, WORKED_OUR_EVENT_FIRST, type HostCredit, type HostCreditsFace, type ShopCredit, type ShopCreditDeal } from '@/lib/work-credits';
import { feePesos, afterEventLastDay } from '@/lib/booking-fee-disclosure';
import { forecastForBooking } from '@/lib/booking-fee-disclosure.server';
import { fetchAgreeGiftBasis } from '@/lib/agree-gifts.server';
import { bookingFeeLockServiceKey } from '@/lib/booking-fee-lock';
import { vendorBookingFeePayPath } from '@/lib/vendor-booking-fees';
import { formatRecordedAt } from '@/lib/recorded-at';

/** The shops with an accepted credit on this event, id → name. Null = the read was refused. */
export async function acceptedCredits(admin: SupabaseClient, eventId: string): Promise<Map<string, string> | null> {
  const { data, error } = await admin
    .from('event_work_credits')
    .select('vendor_profile_id, vendor_profiles(business_name)')
    .eq('event_id', eventId)
    .eq('status', 'accepted')
    .order('answered_at', { ascending: true });
  if (error) {
    logQueryError('acceptedCredits', error, { eventId }, 'graceful_degrade');
    return null;
  }
  return new Map(
    ((data ?? []) as unknown as Array<{ vendor_profile_id: string; vendor_profiles: { business_name: string | null } | null }>).map((r) => [
      r.vendor_profile_id,
      r.vendor_profiles?.business_name?.trim() || 'A supplier',
    ]),
  );
}

/** Does the signed-in shop hold an accepted credit here? `supabase` is its OWN session. A refused read opens nothing. */
export async function ownAcceptedCredit(supabase: SupabaseClient, eventId: string, shopId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('event_work_credits')
    .select('credit_id')
    .eq('event_id', eventId)
    .eq('vendor_profile_id', shopId)
    .eq('status', 'accepted')
    .maybeSingle();
  if (error) logQueryError('ownAcceptedCredit', error, { eventId }, 'graceful_degrade');
  return Boolean(data);
}

type EventDays = { event_date: string | null; event_date_precision?: string | null; event_end_date: string | null; archived: boolean | null };
const gateOf = (e: EventDays) => afterTheDayAdds({ eventDate: e.event_date, eventDatePrecision: e.event_date_precision, eventEndDate: e.event_end_date, archived: e.archived });

/**
 * The hosts' group on Suppliers. `supabase` is the viewer's own session, so only a host gets rows. Null = nothing to
 * draw: before the event is over, or after the 30 days with nobody on the list.
 */
export async function readHostCredits(supabase: SupabaseClient, admin: SupabaseClient, eventId: string, isHost: boolean): Promise<HostCreditsFace | null> {
  if (!isHost) return null;
  const [{ data: ev, error: evErr }, { data, error }, { data: mine, error: mineErr }] = await Promise.all([
    admin.from('events').select(AFTER_THE_DAY_ADD_COLUMNS).eq('event_id', eventId).maybeSingle(),
    supabase.from('event_work_credits').select('credit_id, vendor_profile_id, status').eq('event_id', eventId).not('status', 'in', '(removed,booked)').order('asked_at', { ascending: true }),
    supabase.from('vendor_reviews').select('vendor_profile_id').eq('event_id', eventId),
  ]);
  if (evErr || !ev) {
    if (evErr) logQueryError('readHostCredits.event', evErr, { eventId }, 'graceful_degrade');
    return null;
  }
  const gate = gateOf(ev as EventDays);
  if (gate.state === 'no_date' || gate.state === 'not_yet') return null;
  const canAdd = gate.state === 'open';
  const until = canAdd ? formatPapicDayInWords(gate.closesDay) : null;
  if (error) {
    logQueryError('readHostCredits', error, { eventId }, 'graceful_degrade');
    return { canAdd, until, rows: null };
  }
  // A refused read of the reviews only leaves the button on; the review page itself says it was already written.
  if (mineErr) logQueryError('readHostCredits.reviews', mineErr, { eventId }, 'graceful_degrade');
  const rows = (data ?? []) as Array<{ credit_id: string; vendor_profile_id: string; status: HostCredit['status'] }>;
  if (rows.length === 0) return canAdd ? { canAdd, until, rows: [] } : null;
  const { data: shops, error: shopsErr } = await admin.from('vendor_profiles').select('vendor_profile_id, business_name').in('vendor_profile_id', rows.map((r) => r.vendor_profile_id));
  if (shopsErr) {
    logQueryError('readHostCredits.names', shopsErr, { eventId }, 'graceful_degrade');
    return { canAdd, until, rows: null };
  }
  // 💬 A price the shop entered, waiting for the hosts' yes. Read for them here: they never read the booking half itself.
  const { data: asks, error: asksErr } = await admin
    .from('event_work_credit_bookings')
    .select('credit_id, price_centavos')
    .in('credit_id', rows.filter((r) => r.status === 'asked').map((r) => r.credit_id))
    .eq('price_from', 'shop')
    .is('price_confirmed_at', null);
  if (asksErr) logQueryError('readHostCredits.prices', asksErr, { eventId }, 'graceful_degrade');
  const priceAsks = new Map(((asks ?? []) as Array<{ credit_id: string; price_centavos: number | string }>).map((a) => [a.credit_id, Number(a.price_centavos)]));
  const names = new Map(((shops ?? []) as Array<{ vendor_profile_id: string; business_name: string | null }>).map((s) => [s.vendor_profile_id, s.business_name]));
  const reviewed = new Set(((mine ?? []) as Array<{ vendor_profile_id: string }>).map((r) => r.vendor_profile_id));
  return {
    canAdd,
    until,
    rows: rows.map((r) => ({
      creditId: r.credit_id,
      shopId: r.vendor_profile_id,
      name: names.get(r.vendor_profile_id)?.trim() || 'A supplier',
      status: r.status,
      reviewed: reviewed.has(r.vendor_profile_id),
      priceAsk: canAdd ? (priceAsks.get(r.credit_id) ?? null) : null,
    })),
  };
}

type DealRow = {
  credit_id: string;
  met_by: string;
  met_at: string;
  price_centavos: number | string | null;
  price_from: string | null;
  price_confirmed_at: string | null;
  price_doubt_at: string | null;
  pay_by: string | null;
};
type EventRow = EventDays & { event_id: string; display_name: string | null; papic_on: boolean | null; papic_uploads_open: boolean | null };

/** Closes what day 30 ended and finishes what a settled fee could not (`work_credit_tidy`). Null = every shop. */
export async function tidyWorkCredits(admin: SupabaseClient, shopId: string | null): Promise<void> {
  const { error } = await admin.rpc('work_credit_tidy', { p_vendor_profile_id: shopId });
  if (error) logQueryError('tidyWorkCredits', error, { shopId }, 'graceful_degrade');
}

/** Where a waiting booking stands: its bill, and whether the money was sent. */
async function readBill(admin: SupabaseClient, creditId: string): Promise<{ payHref: string | null; sent: boolean; amountCentavos: number | null }> {
  const none = { payHref: null, sent: false, amountCentavos: null };
  const { data: charge, error } = await admin.from('booking_fee_charges').select('charge_id, amount_charged_centavos').eq('work_credit_id', creditId).eq('status', 'pending').maybeSingle();
  if (error) logQueryError('readBill.charge', error, { creditId }, 'graceful_degrade');
  if (!charge) return none;
  const amountCentavos = Number(charge.amount_charged_centavos);
  const { data: order, error: orderErr } = await admin
    .from('orders')
    .select('order_id, payments(status, reference_number, screenshot_url)')
    .eq('service_key', bookingFeeLockServiceKey(charge.charge_id as string))
    .not('status', 'in', '(cancelled,refunded)')
    .maybeSingle();
  if (orderErr) logQueryError('readBill.order', orderErr, { creditId }, 'graceful_degrade');
  if (!order) return { ...none, amountCentavos };
  const payments = (order.payments ?? []) as Array<{ status: string; reference_number: string | null; screenshot_url: string | null }>;
  return {
    payHref: vendorBookingFeePayPath(order.order_id as string),
    sent: payments.some((p) => p.status !== 'rejected' && Boolean(p.reference_number?.trim() || p.screenshot_url?.trim())),
    amountCentavos,
  };
}

/** What the shop reads before it says yes, and while the fee waits. */
async function readDeal(admin: SupabaseClient, shopId: string, e: EventRow, d: DealRow, waiting: boolean, lastDay: string | null): Promise<ShopCreditDeal> {
  const centavos = d.price_centavos === null ? null : Number(d.price_centavos);
  const state: ShopCreditDeal['price']['state'] = d.price_doubt_at ? 'checking' : centavos === null ? 'none' : d.price_from === 'shop' && !d.price_confirmed_at ? 'asked' : 'ready';
  const given = state === 'ready' && centavos !== null && !waiting ? { totalPhp: centavos / 100, eventId: e.event_id } : null;
  const [own, fee, gifts, bill] = await Promise.all([
    admin.rpc('booking_fee_import_is_free', { p_vendor_profile_id: shopId, p_event_id: e.event_id }),
    given ? forecastForBooking(admin, { vendorProfileId: shopId, given }) : null,
    given ? fetchAgreeGiftBasis(admin, { vendorProfileId: shopId, given }) : null,
    waiting ? readBill(admin, d.credit_id) : { payHref: null, sent: false, amountCentavos: null },
  ]);
  if (own.error) logQueryError('readDeal.own', own.error, { shopId }, 'graceful_degrade');
  const off = [e.papic_on === false ? 'Papic is off on this event' : null, e.papic_uploads_open === false ? 'adding photos is off' : null].filter((x): x is string => x !== null);
  const free = fee?.tone === 'good';
  return {
    reason: metLine(d.met_by, formatRecordedAt(d.met_at), own.data === true && free),
    price: { state, text: centavos === null ? null : feePesos(centavos / 100), centavos, fromQuote: d.price_from === 'quote' },
    fee: waiting && bill.amountCentavos !== null ? { tone: 'due', headline: `Booking fee ${feePesos(bill.amountCentavos / 100)}`, detail: afterEventLastDay(lastDay) } : fee,
    lastDay: !waiting && fee && !free ? afterEventLastDay(lastDay) : null,
    gifts,
    papicOff: off.length ? `${off.join(', and ').replace(/^a/, 'A')}. The couple can use your gift once they turn it on.` : null,
    payHref: bill.payHref,
    sent: bill.sent,
  };
}

/** The shop's own credits, newest event first. The rows come from the caller's session; the event's name and day from ours. */
export async function readShopCredits(supabase: SupabaseClient, admin: SupabaseClient, shopId: string): Promise<ShopCredit[] | null> {
  const read = () =>
    supabase
      .from('event_work_credits')
      .select('credit_id, event_id, status')
      .eq('vendor_profile_id', shopId)
      .in('status', ['asked', 'accepted', 'waiting'])
      .order('asked_at', { ascending: false })
      .limit(200);
  let { data, error } = await read();
  if (!error && (data ?? []).some((r) => r.status === 'waiting')) {
    await tidyWorkCredits(admin, shopId);
    ({ data, error } = await read());
  }
  if (error) {
    logQueryError('readShopCredits', error, { shopId }, 'graceful_degrade');
    return null;
  }
  const rows = (data ?? []) as Array<{ credit_id: string; event_id: string; status: ShopCredit['status'] }>;
  if (rows.length === 0) return [];
  const pending = rows.filter((r) => r.status !== 'accepted').map((r) => r.credit_id);
  const [{ data: evs, error: evErr }, { data: deals, error: dealErr }] = await Promise.all([
    admin.from('events').select(`event_id, display_name, papic_on, papic_uploads_open, ${AFTER_THE_DAY_ADD_COLUMNS}`).in('event_id', rows.map((r) => r.event_id)),
    pending.length > 0
      ? admin
          .from('event_work_credit_bookings')
          .select('credit_id, met_by, met_at, price_centavos, price_from, price_confirmed_at, price_doubt_at, pay_by')
          .in('credit_id', pending)
      : { data: [], error: null },
  ]);
  if (evErr) {
    logQueryError('readShopCredits.events', evErr, { shopId }, 'graceful_degrade');
    return null;
  }
  // Unread is not free: such a row says so and offers no yes.
  if (dealErr) logQueryError('readShopCredits.deals', dealErr, { shopId }, 'graceful_degrade');
  const byId = new Map(((evs ?? []) as unknown as EventRow[]).map((e) => [e.event_id, e]));
  const dealOf = new Map(((deals ?? []) as DealRow[]).map((d) => [d.credit_id, d]));
  const all = await Promise.all(
    rows.map(async (r): Promise<ShopCredit | null> => {
      const e = byId.get(r.event_id);
      if (!e) return null;
      const gate = gateOf(e);
      const open = gate.state === 'open';
      // An ask nobody answered in the 30 days is over: it can no longer be accepted, so it is not asked again here.
      if (r.status === 'asked' && !open) return null;
      const d = dealOf.get(r.credit_id);
      const deal =
        r.status === 'accepted' ? null : dealErr ? 'unread' : d ? await readDeal(admin, shopId, e, d, r.status === 'waiting', d.pay_by ?? gate.closesDay) : null;
      return { creditId: r.credit_id, eventId: r.event_id, eventName: e.display_name?.trim() || 'An event', date: e.event_date, status: r.status, open, deal };
    }),
  );
  return all.filter((r): r is ShopCredit => r !== null);
}

/**
 * 🚪 After the last day a shop is added under "They worked our event" FIRST, by whichever button the hosts press: there it
 * is free unless Setnayan connected them, and the older ways would carry a booking fee. Only while the 30 days run, and
 * only for a shop not on that list yet — a real booking made after it goes through as always. Returns what to say, or null.
 */
export async function workedOurEventFirst(admin: SupabaseClient, eventId: string, shopId: string): Promise<string | null> {
  const { data: ev, error } = await admin.from('events').select(AFTER_THE_DAY_ADD_COLUMNS).eq('event_id', eventId).maybeSingle();
  if (error) logQueryError('workedOurEventFirst', error, { eventId }, 'graceful_degrade');
  if (!ev || gateOf(ev as unknown as EventDays).state !== 'open') return null;
  const { data: listed, error: listedErr } = await admin
    .from('event_work_credits')
    .select('credit_id')
    .eq('event_id', eventId)
    .eq('vendor_profile_id', shopId)
    .neq('status', 'removed')
    .maybeSingle();
  if (listedErr) logQueryError('workedOurEventFirst.listed', listedErr, { eventId }, 'graceful_degrade');
  return listed || listedErr ? null : WORKED_OUR_EVENT_FIRST;
}
