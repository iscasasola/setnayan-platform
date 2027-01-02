import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  BOOKING_END_CHAT,
  BOOKING_END_COLUMNS,
  bookingEndSaid,
  policyTermLines,
  waitsForAnswer,
  type BookingEndAsk,
  type BookingEndOutcome,
  type BookingEndRead,
  type BookingEndSide,
} from './booking-end';
import { agreedTotalNow, fetchChangeLinesByVendor } from './agreed-total-and-its-changes';
import { isBookedStatus } from './booked-status';
import { bookingFeeLockServiceKey } from './booking-fee-lock';
import { postThreadSystemLine } from './chat-system-line.server';
import { manilaDay } from './manila-clock';
import { emitAdminNotice, emitNotification } from './notification-emit';
import { DAILY_GAP_MS, runClaimedJob } from './periodic-jobs';
import { mayAnswerQuotes } from './quote-answer-right';
import { routes } from './routes';
import { readReportPeople } from './shop-notice.server';
import { createAdminClient } from './supabase/admin';
import { logQueryError } from './supabase/error-detect';
import type { PolicySnapshot } from './vendor-service-payment-schedules';
import { formatPhp } from './php';
import { VENDOR_BOOKING_FEES_PATH, vendorBookingFeePayPath } from './vendor-booking-fees';
import { notifyWaitlistIfBookingReleased } from './vendor-waitlist';
import { tellIfThisBookingIsAPlace } from '@/lib/place-moved.server';

type Client = SupabaseClient;
type EndLines = { main_line: string; lines: string[]; event_id: string; shop: string | null };

/**
 * One booking as the person sees it, or null when it could not be read (then no button is offered).
 *
 * The ask is read on the caller's own session, so the table's rules decide who sees one. The rest is read with the service
 * client, for the booking the caller has already proven is theirs. `may` = this person may ask for their side; `decides` =
 * the shop's owner or a Shop Manager, who alone get the question after a full refund.
 */
export async function readBookingEnd(
  supabase: Client,
  args: { eventVendorId: string; may: boolean; decides?: boolean },
): Promise<BookingEndRead | null> {
  const admin = createAdminClient();
  const failed = (what: string, error: { message: string; code?: string }) => {
    logQueryError(`readBookingEnd.${what}`, error, { event_vendor_id: args.eventVendorId }, 'graceful_degrade');
    return null;
  };
  const found = await admin.rpc('booking_end_lines', { p_event_vendor_id: args.eventVendorId }).maybeSingle();
  if (found.error) return failed('lines', found.error);
  const b = found.data as EndLines | null;
  if (!b) return { mainLine: args.eventVendorId, ask: null, mayAsk: false, terms: [], refundQuestion: false, booked: false };

  const [ask, refusal, row, ack, quote, gift] = await Promise.all([
    supabase.from('booking_end_asks').select(BOOKING_END_COLUMNS).eq('event_vendor_id', b.main_line).order('asked_at', { ascending: false }).limit(1).maybeSingle(),
    admin.rpc('booking_end_refusal', { p_main_line: b.main_line, p_lines: b.lines }),
    admin.from('event_vendors').select('status, archived_at').eq('vendor_id', b.main_line).maybeSingle(),
    admin.from('event_vendor_policy_acknowledgements').select('policy_snapshot_json').in('event_vendor_id', b.lines).order('acknowledged_at', { ascending: false }).limit(1).maybeSingle(),
    b.shop
      ? admin.from('vendor_proposals').select('rendered_terms').eq('event_id', b.event_id).eq('vendor_profile_id', b.shop).eq('status', 'accepted').order('resolved_at', { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    admin.from('event_vendors').select('vendor_id').in('vendor_id', b.lines).not('setnayan_gift_confirmed_at', 'is', null).limit(1),
  ]);
  for (const [what, r] of Object.entries({ ask, refusal, row, ack, quote, gift })) if (r.error) return failed(what, r.error);
  const line = row.data as { status: string; archived_at: string | null } | null;
  const last = ask.data as BookingEndAsk | null;
  const mayAsk = args.may && refusal.data === null && last?.state !== 'open';
  let refundQuestion = false;
  if (mayAsk && args.decides && !last) {
    const gaveAll = await everythingGivenBack(admin, b);
    if (gaveAll === null) return null;
    refundQuestion = gaveAll;
  }
  // What was paid on an ended booking is asked on the caller's own session: the database gives them to whoever may read them.
  let ended: BookingEndRead['ended'] = null;
  if (last && (last.state === 'agreed' || last.state === 'ended_by_setnayan')) {
    const facts = await supabase.rpc('booking_end_facts', { p_ask_id: last.ask_id });
    if (facts.error) logQueryError('readBookingEnd.facts', facts.error, { ask_id: last.ask_id }, 'graceful_degrade');
    const f = facts.data as { paid_php: number } | null;
    if (f) {
      // What the shop gave back stands beside it, before the end or after. Unread, nothing is said about the money.
      const back = await admin.from('event_vendor_refunds').select('amount_php').in('event_vendor_id', b.lines).is('removed_at', null);
      if (back.error) logQueryError('readBookingEnd.back', back.error, { ask_id: last.ask_id }, 'graceful_degrade');
      else ended = { paidPhp: Number(f.paid_php), backPhp: centavosOf(back.data) / 100 };
    }
  }
  const quoteTerms = ((quote.data as { rendered_terms: string | null } | null)?.rendered_terms ?? '').trim();
  const terms = policyTermLines((ack.data as { policy_snapshot_json: PolicySnapshot } | null)?.policy_snapshot_json);
  return {
    mainLine: b.main_line,
    ask: last,
    mayAsk,
    terms: quoteTerms && !terms.includes(quoteTerms) ? [...terms, quoteTerms] : terms,
    refundQuestion,
    booked: Boolean(line && !line.archived_at && isBookedStatus(line.status)),
    giftGiven: (gift.data ?? []).length > 0,
    ended,
  };
}

const centavosOf = (rows: unknown): number => ((rows ?? []) as Array<{ amount_php: number | string }>).reduce((n, r) => n + Math.round(Number(r.amount_php) * 100), 0);

/** Was everything the couple paid given back, and has nobody answered "is this booking over?" yet? Null = not read. */
async function everythingGivenBack(admin: Client, b: EndLines): Promise<boolean | null> {
  const [paid, back, said] = await Promise.all([
    admin.from('event_vendor_payments').select('amount_php').in('vendor_id', b.lines).not('vendor_confirmed_at', 'is', null).is('payment_refused_at', null),
    admin.from('event_vendor_refunds').select('amount_php').in('event_vendor_id', b.lines).is('removed_at', null),
    admin.from('booking_refund_question_answers').select('event_vendor_id').eq('event_vendor_id', b.main_line).maybeSingle(),
  ]);
  const bad = paid.error ?? back.error ?? said.error;
  if (bad) {
    logQueryError('readBookingEnd.refund', bad, { event_vendor_id: b.main_line }, 'graceful_degrade');
    return null;
  }
  const given = centavosOf(back.data);
  return !said.data && given > 0 && given >= centavosOf(paid.data);
}

/* ── the presses ─────────────────────────────────────────────────────────── */

const REFUSED = '42501';

/**
 * One press of either side: ask, take back, agree, refuse, or "No, it stands" after a full refund. The database decides who
 * may and what it comes to; this says it in words, tells the other side in the app and writes one line in their chat.
 */
export async function runBookingEnd(supabase: Client, formData: FormData, side: BookingEndSide): Promise<BookingEndOutcome> {
  const text = (k: string) => { const v = formData.get(k); return typeof v === 'string' ? v.trim() : ''; };
  const press = text('booking_end');
  const askId = text('ask_id');
  const reason = text('reason').slice(0, 1000);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return bookingEndSaid(null, '');

  if (press === 'agree') await tellIfThisBookingIsAPlace((await readAsk(createAdminClient(), askId))?.event_vendor_id);
  const call = () => {
    switch (press) {
      case 'ask': return supabase.rpc('booking_end_ask', { p_event_vendor_id: text('vendor_id'), p_reason: reason });
      case 'take_back': return supabase.rpc('booking_end_take_back', { p_ask_id: askId });
      case 'agree': return supabase.rpc('booking_end_answer', { p_ask_id: askId, p_agree: true });
      case 'refuse': return supabase.rpc('booking_end_answer', { p_ask_id: askId, p_agree: false, p_reason: reason });
      case 'refund_stands': return supabase.rpc('booking_end_refund_stands', { p_event_vendor_id: text('vendor_id') });
      default: return null;
    }
  };
  const sent = call();
  if (!sent) return bookingEndSaid(null, '');
  const { data, error } = await sent;
  if (error) {
    if (error.code === REFUSED) return bookingEndSaid('not_yours', '');
    logQueryError('runBookingEnd', error, { press });
    return bookingEndSaid(null, '');
  }
  if (press === 'refund_stands') return bookingEndSaid('refund_stands', '');
  const env = data as { result: string; ask_id?: string; day_is_free?: boolean };
  const admin = createAdminClient();
  const a = await readAsk(admin, env.ask_id ?? askId);
  const names = a ? await sides(a) : null;
  const other = names ? (side === 'couple' ? names.shop : names.eventName) : side === 'couple' ? 'The shop' : 'The hosts';
  if (a && names) {
    const [chat, notice] = ((): [string, { title: string; body: string } | null] => {
      const me = side === 'couple' ? names.eventName : names.shop;
      switch (env.result) {
        case 'asked': return [BOOKING_END_CHAT.asked, { title: `${me} asked to end the booking`, body: `Read why and answer by ${manilaDay(a.answer_until)}. The booking stands until then.` }];
        case 'taken_back': return [BOOKING_END_CHAT.taken_back, { title: `${me} took back the ask to end the booking`, body: 'The booking stands.' }];
        case 'with_setnayan': return [BOOKING_END_CHAT.refused, { title: `${me} didn’t agree to end the booking`, body: 'Setnayan looks at it now. The booking stands until then.' }];
        case 'ended': return [BOOKING_END_CHAT.agreed, { title: `The booking of ${names.eventName} with ${names.shop} ended`, body: 'Both sides agreed. What was paid is settled between the two sides.' }];
        default: return ['', null];
      }
    })();
    if (notice) {
      // An ended booking is told to both sides; every other step to the side that waits.
      const to: BookingEndSide[] = env.result === 'ended' ? ['couple', 'shop'] : [side === 'couple' ? 'shop' : 'couple'];
      await tellSides(admin, a, names, to, { ...notice, answered: env.result !== 'asked' }, user.id);
      await postThreadSystemLine(admin, { eventId: a.event_id, vendorProfileId: a.vendor_profile_id, body: chat });
    }
    if (env.result === 'with_setnayan') await tellDesk(admin, a.ask_id, names);
    if (env.result === 'ended') await afterEnding(a, env.day_is_free === true);
  }
  // "The day is free again" is said to the shop only: it is their calendar.
  return bookingEndSaid(env.result, other, side === 'shop' && env.day_is_free === true);
}

/** Setnayan's decision on an ask, on the admin's own session (the database asks who they are). */
export async function decideBookingEnd(supabase: Client, args: { askId: string; ended: boolean; reason: string }): Promise<{ result: string }> {
  if (args.ended) await tellIfThisBookingIsAPlace((await readAsk(createAdminClient(), args.askId))?.event_vendor_id);
  const { data, error } = await supabase.rpc('booking_end_decide', { p_ask_id: args.askId, p_ended: args.ended, p_reason: args.reason });
  if (error) {
    logQueryError('decideBookingEnd', error, { ask_id: args.askId });
    return { result: error.code === REFUSED ? 'not_yours' : 'failed' };
  }
  const env = data as { result: string; day_is_free?: boolean };
  if (env.result !== 'ended' && env.result !== 'stands') return env;
  const admin = createAdminClient();
  const a = await readAsk(admin, args.askId);
  if (!a) return env;
  const names = await sides(a);
  const about = `The booking of ${names.eventName} with ${names.shop}`;
  await tellSides(admin, a, names, ['couple', 'shop'], {
    title: env.result === 'ended' ? `${about} ended` : `${about} stands`,
    body: `Setnayan looked at it: ${args.reason}`,
    answered: true,
  }, null);
  await postThreadSystemLine(admin, { eventId: a.event_id, vendorProfileId: a.vendor_profile_id, body: BOOKING_END_CHAT[env.result === 'ended' ? 'ended_by_setnayan' : 'stands'] });
  if (env.result === 'ended') await afterEnding(a, env.day_is_free === true);
  return env;
}

export type DeskEndAsk = {
  ask: BookingEndAsk;
  eventName: string;
  shop: string;
  eventDate: string | null;
  terms: string[];
  /** Null = could not be read. */
  money: { agreedPhp: number | null; paidPhp: number; backPhp: number } | null;
};

/**
 * The asks Setnayan has to answer, oldest first, for the Force majeure page alone, behind its `requireAdmin`. The amounts are
 * read only for who decides (`may.money`). Null = could not be read.
 */
export async function readEndAsksOnTheDesk(may: { money: boolean }): Promise<DeskEndAsk[] | null> {
  // The server's client, behind the page's own admin check: everybody who works the desk reads what its count says.
  const admin = createAdminClient();
  const { data, error } = await admin.from('booking_end_asks').select(BOOKING_END_COLUMNS).eq('state', 'open').not('with_setnayan_at', 'is', null).order('with_setnayan_at', { ascending: true }).limit(100);
  if (error) {
    logQueryError('readEndAsksOnTheDesk', error, {}, 'graceful_degrade');
    return null;
  }
  return Promise.all(
    ((data ?? []) as unknown as BookingEndAsk[]).map(async (ask): Promise<DeskEndAsk> => {
      const [read, names, event, found] = await Promise.all([
        readBookingEnd(admin, { eventVendorId: ask.event_vendor_id, may: false }),
        sides(ask),
        admin.from('events').select('event_date').eq('event_id', ask.event_id).maybeSingle(),
        admin.rpc('booking_end_lines', { p_event_vendor_id: ask.event_vendor_id }).maybeSingle(),
      ]);
      const about = {
        ask,
        eventName: names.eventName,
        shop: names.shop,
        eventDate: (event.data as { event_date: string | null } | null)?.event_date ?? null,
        terms: read?.terms ?? [],
      };
      if (!may.money) return { ...about, money: null };
      const lines = (found.data as EndLines | null)?.lines ?? [ask.event_vendor_id];
      const [main, changes, paid, back] = await Promise.all([
        admin.from('event_vendors').select('total_cost_php').eq('vendor_id', ask.event_vendor_id).maybeSingle(),
        fetchChangeLinesByVendor(admin, ask.event_id),
        admin.from('event_vendor_payments').select('amount_php').in('vendor_id', lines).not('vendor_confirmed_at', 'is', null).is('payment_refused_at', null),
        admin.from('event_vendor_refunds').select('amount_php').in('event_vendor_id', lines).is('removed_at', null),
      ]);
      const bad = found.error ?? main.error ?? (changes.error ? { message: changes.error } : null) ?? paid.error ?? back.error;
      if (bad) logQueryError('readEndAsksOnTheDesk.money', bad, { ask_id: ask.ask_id }, 'graceful_degrade');
      const agreedPhp = agreedTotalNow((main.data as { total_cost_php: number | string | null } | null)?.total_cost_php, lines.flatMap((id) => changes.byVendor.get(id) ?? []));
      return {
        ...about,
        money: bad ? null : { agreedPhp, paidPhp: centavosOf(paid.data) / 100, backPhp: centavosOf(back.data) / 100 },
      };
    }),
  );
}

/* ── the day-3 step ──────────────────────────────────────────────────────── */

/** An ask nobody answered in 3 days goes to Setnayan's desk; one whose event day came is closed. It ends no booking. */
export async function runBookingEndAsksStep(): Promise<{ moved: number }> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('booking_end_asks_step');
  if (error) {
    logQueryError('runBookingEndAsksStep', error, {});
    return { moved: 0 };
  }
  const rows = (data ?? []) as Array<{ ask_id: string; moved: 'day_came' | 'booking_gone' | 'with_setnayan' }>;
  for (const r of rows) {
    if (r.moved === 'booking_gone') continue;
    try {
      const a = await readAsk(admin, r.ask_id);
      if (!a) continue;
      const names = await sides(a);
      const late = r.moved === 'with_setnayan';
      await tellSides(admin, a, names, ['couple', 'shop'], {
        title: `The ask to end the booking of ${names.eventName} with ${names.shop}`,
        body: late ? 'Nobody answered in 3 days. Setnayan looks at it now. The booking stands until then.' : 'The day has come, so the ask is closed.',
        answered: true,
      }, null);
      if (!late) continue;
      await postThreadSystemLine(admin, { eventId: a.event_id, vendorProfileId: a.vendor_profile_id, body: BOOKING_END_CHAT.with_setnayan });
      await tellDesk(admin, a.ask_id, names);
    } catch (e) {
      console.error('[booking-end] a notice of the day-3 step failed:', e);
    }
  }
  return { moved: rows.length };
}

export async function maybeRunBookingEndAsksStep(): Promise<void> {
  await runClaimedJob('booking-end-asks', DAILY_GAP_MS, async () => (await runBookingEndAsksStep()).moved);
}

/* ── who is told ─────────────────────────────────────────────────────────── */

type Ask = Pick<BookingEndAsk, 'ask_id' | 'event_id' | 'event_vendor_id' | 'vendor_profile_id' | 'asked_side' | 'answer_until'>;
type Names = { eventName: string; shop: string; shopPeople: string[] };

async function readAsk(admin: Client, askId: string): Promise<Ask | null> {
  if (!askId) return null;
  const { data, error } = await admin.from('booking_end_asks').select(BOOKING_END_COLUMNS).eq('ask_id', askId).maybeSingle();
  if (error) logQueryError('booking-end: the ask', error, { ask_id: askId }, 'graceful_degrade');
  return (data as unknown as Ask | null) ?? null;
}

async function sides(a: Ask): Promise<Names> {
  const [who, shop] = await Promise.all([
    readReportPeople({ vendorProfileId: a.vendor_profile_id, eventId: a.event_id }),
    createAdminClient().from('vendor_profiles').select('business_name').eq('vendor_profile_id', a.vendor_profile_id).maybeSingle(),
  ]);
  return { eventName: who.eventName, shop: (shop.data as { business_name: string | null } | null)?.business_name?.trim() || 'The shop', shopPeople: [...who.people] };
}

/** In the app only. For the shop: the owner, the Shop Managers and whoever has the client; for the event: its hosts. */
async function tellSides(admin: Client, a: Ask, names: Names, to: BookingEndSide[], n: { title: string; body: string; answered: boolean }, except: string | null): Promise<void> {
  try {
    const { data: hosts, error } = to.includes('couple')
      ? await admin.from('event_members').select('user_id').eq('event_id', a.event_id).eq('member_type', 'couple')
      : { data: [], error: null };
    if (error) logQueryError('booking-end: the hosts', error, { event_id: a.event_id }, 'graceful_degrade');
    const list = [
      ...((hosts ?? []) as Array<{ user_id: string }>).map((h) => ({ userId: h.user_id, url: `${routes.dashboard.vendors.workspace(a.event_id, a.event_vendor_id)}?tab=details` })),
      ...(to.includes('shop') ? names.shopPeople : []).map((userId) => ({ userId, url: `${routes.vendorDashboard.clients.detail(a.event_id)}?tab=details` })),
    ];
    const told = new Set<string | null>([except]);
    for (const p of list) {
      if (told.has(p.userId)) continue;
      told.add(p.userId);
      await emitNotification({ userId: p.userId, type: n.answered ? 'change_order_answered' : 'change_order_proposed', title: n.title, body: n.body, relatedUrl: p.url, eventId: a.event_id, inAppOnly: true });
    }
  } catch (e) {
    console.error('[booking-end] a notice failed:', e);
  }
}

async function tellDesk(admin: Client, askId: string, names: Names): Promise<void> {
  try {
    const { data: admins } = await admin.from('users').select('user_id').or('is_internal.eq.true,is_team_member.eq.true');
    for (const u of (admins ?? []) as Array<{ user_id: string }>)
      await emitAdminNotice({
        userId: u.user_id,
        type: 'force_majeure_filed',
        title: `Is this booking over? ${names.eventName} with ${names.shop}`,
        body: 'The two sides did not agree. Read what they wrote and decide whether the booking ends.',
        relatedUrl: `${routes.admin.forceMajeure.index()}#booking-end-${askId}`,
      });
  } catch (e) {
    console.error('[booking-end] the desk was not told:', e);
  }
}

/** The people who waited for this day hear of it, when it is really free. */
async function afterEnding(a: Ask, freed: boolean): Promise<void> {
  if (!freed) return;
  await notifyWaitlistIfBookingReleased(a.event_vendor_id).catch((e: unknown) => console.error('[booking-end] waitlist failed:', e));
}

/**
 * Setnayan answered that a booking is not off, so its unpaid fee is due again: one notice in the app to whoever may see fee
 * amounts (the owner and the Shop Managers), with the day. Its link is the bill's own, so the daily "fee due" email is not sent on top.
 */
export async function tellShopFeeIsDueAgain(admin: Client, chargeId: string, afterRefund = false): Promise<void> {
  try {
    const [charge, order] = await Promise.all([
      admin.from('booking_fee_charges').select('vendor_profile_id, event_id, amount_charged_centavos, expires_at').eq('charge_id', chargeId).maybeSingle(),
      admin.from('orders').select('order_id, requested_total_php, confirmed_total_php').eq('service_key', bookingFeeLockServiceKey(chargeId)).maybeSingle(),
    ]);
    const c = charge.data as { vendor_profile_id: string; event_id: string | null; amount_charged_centavos: number | string; expires_at: string | null } | null;
    if (charge.error || !c) return logQueryError('tellShopFeeIsDueAgain', charge.error ?? { message: 'no such charge' }, { charge_id: chargeId }, 'graceful_degrade');
    const o = order.data as { order_id: string; requested_total_php: number | string | null; confirmed_total_php: number | string | null } | null;
    const [shop, seats, event] = await Promise.all([
      admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', c.vendor_profile_id).maybeSingle(),
      admin.from('vendor_team_members').select('user_id').eq('vendor_profile_id', c.vendor_profile_id).in('role', ['owner', 'admin']).is('deactivated_at', null),
      c.event_id ? admin.from('events').select('display_name').eq('event_id', c.event_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    ]);
    const people = new Set([shop.data as { user_id: string | null } | null, ...((seats.data ?? []) as Array<{ user_id: string | null }>)].flatMap((p) => p?.user_id ?? []));
    const amount = formatPhp(Number(o?.confirmed_total_php ?? o?.requested_total_php ?? Number(c.amount_charged_centavos) / 100));
    const who = (event.data as { display_name: string | null } | null)?.display_name?.trim();
    for (const userId of people)
      await emitNotification({
        userId,
        type: 'order_quoted',
        title: afterRefund ? `You have a new bill of ${amount} for your booking fee` : `Your booking fee of ${amount} is due again`,
        body: afterRefund
          ? `Setnayan gave your earlier payment back${who ? ` for ${who}` : ''}. Pay this bill by ${manilaDay(c.expires_at)}.`
          : `Setnayan checked${who ? ` the booking of ${who}` : ' the booking'}: it isn’t off. Pay the fee by ${manilaDay(c.expires_at)}.`,
        relatedUrl: o ? vendorBookingFeePayPath(o.order_id) : VENDOR_BOOKING_FEES_PATH,
        inAppOnly: true,
      });
  } catch (e) {
    console.error('[booking-end] the shop was not told that its fee is due again:', e);
  }
}

/* ── the shop's client page ──────────────────────────────────────────────── */

export type ShopBookingEnd = { lineId: string; category: string | null; read: BookingEndRead | null };

/**
 * Every booking this shop has or had on one event that can be ended or was asked about, each by its main line. The caller has
 * proven the shop. Null = the list itself could not be read.
 */
export async function readShopBookingEnds(
  supabase: Client,
  args: { eventId: string; vendorProfileId: string; may: boolean; decides: boolean },
): Promise<ShopBookingEnd[] | null> {
  const [lines, asks] = await Promise.all([
    createAdminClient().from('event_vendors').select('vendor_id, category, status, archived_at, package_role, event_vendor_package_id').eq('event_id', args.eventId).eq('marketplace_vendor_id', args.vendorProfileId),
    supabase.from('booking_end_asks').select('event_vendor_id').eq('event_id', args.eventId).eq('vendor_profile_id', args.vendorProfileId),
  ]);
  const error = lines.error ?? asks.error;
  if (error) {
    logQueryError('readShopBookingEnds', error, { event_id: args.eventId }, 'graceful_degrade');
    return null;
  }
  type Line = { vendor_id: string; category: string | null; status: string; archived_at: string | null; package_role: string | null; event_vendor_package_id: string | null };
  const asked = new Set(((asks.data ?? []) as Array<{ event_vendor_id: string }>).map((a) => a.event_vendor_id));
  const mine = ((lines.data ?? []) as Line[]).filter(
    (l) => asked.has(l.vendor_id) || (!l.archived_at && ['contracted', 'deposit_paid'].includes(l.status) && !(l.event_vendor_package_id && l.package_role !== 'anchor')),
  );
  return Promise.all(mine.map(async (l) => ({ lineId: l.vendor_id, category: l.category, read: await readBookingEnd(supabase, { eventVendorId: l.vendor_id, may: args.may, decides: args.decides }) })));
}

/* ── the hosts' Today ────────────────────────────────────────────────────── */

export type ShopEndAsk = { askId: string; eventVendorId: string; shop: string; answerUntil: string };

/** The asks by a shop that wait for a host's yes or no: only for a host. Null = could not be read. */
export async function readEndAsksForHosts(supabase: Client, eventId: string): Promise<ShopEndAsk[] | null> {
  const { data, error } = await supabase
    .from('booking_end_asks')
    .select(BOOKING_END_COLUMNS)
    .eq('event_id', eventId).eq('asked_side', 'shop').eq('state', 'open').is('with_setnayan_at', null)
    .order('asked_at', { ascending: true });
  if (error) {
    logQueryError('readEndAsksForHosts', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const rows = ((data ?? []) as unknown as BookingEndAsk[]).filter((a) => waitsForAnswer(a, 'couple', Date.now()));
  if (rows.length === 0 || !(await mayAnswerQuotes(supabase, eventId))) return [];
  const shops = await createAdminClient().from('vendor_profiles').select('vendor_profile_id, business_name').in('vendor_profile_id', rows.map((a) => a.vendor_profile_id));
  const names = new Map(((shops.data ?? []) as Array<{ vendor_profile_id: string; business_name: string | null }>).map((s) => [s.vendor_profile_id, s.business_name?.trim()]));
  return rows.map((a) => ({ askId: a.ask_id, eventVendorId: a.event_vendor_id, shop: names.get(a.vendor_profile_id) || 'A supplier', answerUntil: a.answer_until }));
}
