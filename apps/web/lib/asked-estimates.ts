/**
 * lib/asked-estimates.ts: once the shop asks for an estimated amount, that payment is a real one. It takes the day the
 * shop asked for, stops saying "Estimated" and may be overdue; the payments nobody asked for stay estimates.
 *
 * An ask names no payment of the plan, so it is matched by its amount: what of it no later payment has answered, against
 * the first payment still open for that much. An ask for another amount changes no payment of the plan.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { isMissingRelationError, logQueryError } from './supabase/error-detect';
import { plainStepLabel, stepOpenPhp, type PaymentSeqState, type StepperInstallment } from './vendor-service-payment-schedules';

export type OpenAsk = { event_vendor_id: string; amount_php: number | string | null; due_date: string | null; created_at: string };

const cents = (php: number | string | null) => Math.round((Number(php) || 0) * 100);

/** The asks still waiting for money: a payment logged after an ask answers the oldest one first. */
function waitingAsks(asks: readonly OpenAsk[], payments: readonly PaymentSeqState[]) {
  const open = [...asks].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)).map((a) => ({ ...a, left: cents(a.amount_php) }));
  for (const p of payments) {
    if (!p.logged_at || p.refused) continue;
    let money = cents(p.amount_php ?? 0);
    for (const a of open) {
      if (money <= 0) break;
      if (a.left <= 0 || Date.parse(a.created_at) > Date.parse(p.logged_at)) continue;
      const taken = Math.min(a.left, money);
      a.left -= taken;
      money -= taken;
    }
  }
  return open.filter((a) => a.left > 0);
}

/** The steps, with each estimate the shop has asked for turned into a payment due on the day it asked for. */
export function withAsks(steps: StepperInstallment[], asks: readonly OpenAsk[], payments: readonly PaymentSeqState[]): StepperInstallment[] {
  const waiting = asks.length > 0 ? waitingAsks(asks, payments) : [];
  if (waiting.length === 0) return steps;
  return steps.map((s) => {
    if (!s.estimated || s.state !== 'due') return s;
    const at = waiting.findIndex((a) => a.left === cents(stepOpenPhp(s)) || cents(a.amount_php) === cents(s.amount_php));
    if (at < 0) return s;
    const [ask] = waiting.splice(at, 1);
    // The estimate's own rule for its day ("2 weeks before the event") goes with the estimate.
    return { ...s, label: plainStepLabel(s.label), due_date: ask!.due_date, due_anchor: undefined, authored: undefined, estimated: false, asked: true };
  });
}

/** The open asks on these bookings. A refused read is no ask: the amounts then stay "Estimated", never due. */
export async function readAsks(client: SupabaseClient, bookingIds: readonly string[]): Promise<Map<string, OpenAsk[]>> {
  const by = new Map<string, OpenAsk[]>();
  for (let i = 0; i < bookingIds.length; i += 100) {
    const { data, error } = await client
      .from('vendor_payment_asks')
      .select('event_vendor_id, amount_php, due_date, created_at')
      .in('event_vendor_id', bookingIds.slice(i, i + 100))
      .eq('status', 'open');
    if (error && !isMissingRelationError(error)) logQueryError('readAsks', error, {}, 'graceful_degrade');
    for (const a of (error ? [] : (data ?? [])) as OpenAsk[]) by.set(a.event_vendor_id, [...(by.get(a.event_vendor_id) ?? []), a]);
  }
  return by;
}
