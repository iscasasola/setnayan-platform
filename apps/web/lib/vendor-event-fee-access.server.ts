import 'server-only';

import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readInChunks } from '@/lib/read-all-pages';
import { bookingFeeLockServiceKey } from '@/lib/booking-fee-lock';
import { readBillsSent, type BillState } from '@/lib/payment-so-far.server';
import {
  eventAccessUnlocked,
  FEE_VOID_STATUSES,
  feeEnforcementFromSources,
  isFeeUnlocksEventEnabled,
  resolveEventAccessStage,
  type BookingFeeChargeFacts,
  type EventAccessDecision,
  type EventAccessStage,
} from '@/lib/event-access-stage';

/**
 * THE READ behind the fee gate — the DB-touching half of
 * `lib/event-access-stage.ts`, which holds the rule and stays pure.
 *
 * ── WHY THE ADMIN CLIENT ────────────────────────────────────────────────────
 * `booking_fee_charges` DOES carry a vendor-side SELECT policy
 * (`booking_fee_charges_vendor_read` · `vendor_profile_id IN
 * current_vendor_profile_ids()`), so a shop OWNER can read their own charges
 * through their own session. A TEAM MEMBER cannot — `current_vendor_profile_ids()`
 * is the team-row resolution and the charge belongs to the profile — and the
 * day-of console has a GRANTEE path where the caller is a crew member acting
 * for the shop. Reading through the caller's session would therefore return
 * ZERO ROWS for those two roles, silently, and RLS denial is indistinguishable
 * from "no fee". Zero rows would UNLOCK (fail open), so nobody would be harmed
 * — but the gate would be inert for exactly the people it is meant to cover.
 * So the read is service-role and scoped in SQL to the `vendorProfileId` the
 * caller already proved, the same shape `vendor-room-reads.ts` uses and for the
 * same reason.
 *
 * 🔒 THIS IS AN AUTHORIZATION READ. It returns a status, an amount and a due
 * date — no event content ever passes through here.
 *
 * ── FAIL OPEN, AND SAY SO ───────────────────────────────────────────────────
 * Every error path returns `{ kind: 'unreadable' }`, which
 * `eventAccessUnlocked` UNLOCKS, and logs through `logQueryError`. A supplier
 * is never locked out of a wedding because a SELECT was refused.
 */

/**
 * IS THE GATE ENFORCED? — the ONE answer, and it is the same answer the DATABASE
 * gives itself.
 *
 * ── WHY THIS IS NOT JUST THE ENV FLAG ───────────────────────────────────────
 * Migration 20271236283573 moved the FIELD rule into SQL, because
 * `get_vendor_event_brief` is SECURITY DEFINER and a supplier could call it
 * straight from their own browser session and read every field the page was
 * hiding. SQL cannot read `NEXT_PUBLIC_FEE_UNLOCKS_EVENT`, so the enforcement
 * got a switch both halves can read: `platform_settings.fee_unlocks_event_enforced`
 * (the `setnayan_ai_paywall_enabled` precedent — non-secret config on the
 * singleton, flipped from the admin console with no redeploy).
 *
 * 🔑 THE INVARIANT, AND IT IS THE WHOLE POINT:
 *        DATABASE ENFORCING  ⇒  APP ENFORCING.
 * `enforced_app = env OR column` and `enforced_db = column`, so the only
 * asymmetry that can exist is the SAFE one — the env flag alone narrows the
 * SCREEN while the RPC still answers in full, exactly the state #5738 shipped.
 * There is no state in which the database withholds a field this app believes
 * it is showing. `lib/event-access-stage.test.ts` executes the implication.
 *
 * ── FAILURE DIRECTION ───────────────────────────────────────────────────────
 * A refused/absent read returns FALSE — not enforced. That is the fail-open
 * direction this whole module takes, and it cannot desynchronise the two halves
 * on its own: both read the same row in the same database through the same
 * PostgREST, and the brief carries `withheld` so a narrowing announces itself to
 * the page regardless (`reconcileStageWithPayload`).
 *
 * Service-role, because the column is config, not the caller's data — and
 * `cache()`d, so one render resolves it once.
 */
export const resolveFeeEnforcement = cache(async (): Promise<boolean> =>
  feeEnforcementFromSources({
    envFlag: isFeeUnlocksEventEnabled(),
    platformSwitch: await readFeeEnforcementSwitch(),
  }),
);

/**
 * `platform_settings.fee_unlocks_event_enforced`, or NULL when it cannot be read
 * — NULL and FALSE are the same answer to `feeEnforcementFromSources`, and the
 * distinction is kept only so the log line above says which happened.
 *
 * Service-role, because the column is platform config and not the caller's data.
 */
async function readFeeEnforcementSwitch(): Promise<boolean | null> {
  try {
    const { data, error } = await createAdminClient()
      .from('platform_settings')
      .select('fee_unlocks_event_enforced')
      .eq('id', 1)
      .maybeSingle();
    if (error) {
      logQueryError('resolveFeeEnforcement.platform_settings', error);
      return null;
    }
    return (
      (data as { fee_unlocks_event_enforced?: boolean | null } | null)
        ?.fee_unlocks_event_enforced ?? null
    );
  } catch {
    // The column not existing yet (a deploy that lands before the migration) is
    // the same answer as NULL: nothing is enforced anywhere.
    return null;
  }
}

/** The charge columns the rule needs. Nothing about the event, by design. */
const CHARGE_SELECT = 'charge_id, event_id, status, kind, amount_charged_centavos, expires_at, booking_ended_at';

type ChargeRow = {
  charge_id: string;
  event_id: string;
  status: string | null;
  kind?: string | null;
  amount_charged_centavos: number | string | null;
  expires_at: string | null;
  booking_ended_at?: string | null;
};

/**
 * The LIVE charge for one (shop × event), plus the `orders` row that bills it.
 *
 * ⚠ A shop can hold more than one charge row on one event over time (a failed
 * attempt does not block a fresh one — see
 * `booking_fee_charges_one_live_per_proposal`). The one that decides access is
 * the one that says money is owed: an unsettled row WINS over a settled one, so
 * a supplier who paid charge A and then had charge B re-derived by an amendment
 * is locked until B is settled too. Ordering by `created_at` alone would let a
 * stale settled row unlock a live bill.
 */
export async function readEventFeeCharge(
  vendorProfileId: string,
  eventId: string,
): Promise<BookingFeeChargeFacts> {
  const map = await readEventFeeCharges(vendorProfileId, [eventId]);
  return map.get(eventId) ?? { kind: 'none' };
}

/**
 * The same read for many events at once — one query for the whole Event Hub
 * list instead of one per row. Chunked (`IN_LIST_CHUNK`) because past ~600 ids
 * a single `in.()` is refused 400, which would make the gate unreadable — and
 * therefore inert — for exactly the busiest shops.
 */
export async function readEventFeeCharges(
  vendorProfileId: string,
  eventIds: readonly string[],
): Promise<Map<string, BookingFeeChargeFacts>> {
  const out = new Map<string, BookingFeeChargeFacts>();
  if (eventIds.length === 0) return out;
  // The gate is inert while the switch is off, so do not spend a query on it.
  if (!(await resolveFeeEnforcement())) {
    for (const id of eventIds) out.set(id, { kind: 'none' });
    return out;
  }

  const admin = createAdminClient();
  const unique = [...new Set(eventIds)];

  // 🎉 An event whose fee an admin waived (owner 13 Dec 2026, migration 20271386054196) owes nothing for ANY shop: read
  // beside the charges, never after them. A refused waiver read waives nothing (the charges decide, as before).
  const [{ rows, error }, waived] = await Promise.all([
    readInChunks<ChargeRow>(unique, (chunk) =>
      admin
        .from('booking_fee_charges')
        .select(CHARGE_SELECT)
        .eq('vendor_profile_id', vendorProfileId)
        .in('event_id', chunk),
    ),
    readWaivedEventIds(admin, unique),
  ]);

  if (error) {
    logQueryError('readEventFeeCharges.booking_fee_charges', error, {
      vendor_profile_id: vendorProfileId,
    });
    // 🚨 One refused chunk poisons the WHOLE answer, not just its own ids. A
    // per-chunk `unreadable` would be right, but the rows we DID read cannot be
    // trusted to be the live ones for ids we never asked about. Unreadable
    // unlocks, so this is the safe direction and it is logged above.
    for (const id of unique) out.set(id, { kind: 'unreadable' });
    return out;
  }

  // Pick the deciding row per event: an unsettled charge beats a settled one.
  const best = new Map<string, ChargeRow>();
  for (const r of rows) {
    // A former booking's voided charge (`cancelled_unbilled`) decides nothing —
    // read as absent, exactly as the SQL gate skips it. Left in, it would read
    // as "no charge" and LOCK over the live charge of a re-booking.
    if (FEE_VOID_STATUSES.has(r.status ?? '')) continue;
    // ⚖ Owner 2026-10-13: a STALE amendment top-up decides nothing either. The
    // re-derive marks a pending delta `expired` when it VOIDS it (the total
    // moved again) — read as owed, it locked a booking over a bill that no
    // longer exists. The SQL gate skips the same rows.
    if (r.kind === 'amendment_delta' && r.status === 'expired') continue;
    // ⚖ Nor does a bill kept open only because the supplier had already sent the money when that booking ended (owner
    // 24 Dec 2026; it carries over once checked). The SQL gate skips the same rows.
    if (r.status === 'pending' && r.booking_ended_at) continue;
    const current = best.get(r.event_id);
    if (!current) {
      best.set(r.event_id, r);
      continue;
    }
    const rLocks = eventAccessUnlocked({
      charge: chargeFacts(r, null),
      enforced: true,
    }).unlocked === false;
    if (rLocks) best.set(r.event_id, r);
  }

  // The bill, so the locked screen's button goes to the right pay page. A
  // waived charge has no order and never will; a refused read here leaves the
  // orderId null, which degrades the CTA to the fees hub rather than the exact
  // bill — the supplier can still pay.
  const orderByCharge = await readFeeOrderIds(admin, [...best.values()].map((r) => r.charge_id));
  // What was already sent, for the bills that lock something: the locked screen then says so and asks for no money.
  const locking = [...best.values()].filter((r) => !eventAccessUnlocked({ charge: chargeFacts(r, null), enforced: true }).unlocked);
  const sent = await readBillsSent(
    admin,
    locking.flatMap((r) => {
      const order = orderByCharge.get(r.charge_id);
      const php = Math.max(0, Number(r.amount_charged_centavos ?? 0)) / 100;
      return order ? [{ order_id: order.orderId, requested_total_php: php, confirmed_total_php: null }] : [];
    }),
    // Said to everybody who works this client, so never with what we wrote to the payer.
    null,
  );

  for (const id of unique) {
    // 🎉 A waived event is settled, with no bill, whatever its charges say (even none: the "no handshake" lock is about
    // a fee that is owed, and nothing is owed here). The SQL gate answers the same (`booking_fee_event_is_waived`).
    if (waived.has(id)) {
      out.set(id, WAIVED_EVENT_FACTS);
      continue;
    }
    const row = best.get(id);
    out.set(id, row ? chargeFacts(row, orderByCharge.get(row.charge_id) ?? null, sent) : { kind: 'none' });
  }
  return out;
}

/** 🎉 How a waived event's fee reads to the gate: settled, ₱0, no bill (the status the SQL backfill writes). */
const WAIVED_EVENT_FACTS: BookingFeeChargeFacts = { kind: 'charge', status: 'waived_import', amountPhp: 0, dueAt: null, orderId: null };

/**
 * The events in `eventIds` whose booking fee an admin waived (`booking_fee_event_waivers`, service role only; owner
 * 13 Dec 2026). The ONE TS reader of that table; the SQL reader is `booking_fee_event_is_waived`. A refused read is
 * logged and waives nothing.
 */
export async function readWaivedEventIds(admin: SupabaseClient, eventIds: readonly string[]): Promise<Set<string>> {
  const out = new Set<string>();
  if (eventIds.length === 0) return out;
  const { rows, error } = await readInChunks<{ event_id: string }>([...new Set(eventIds)], (chunk) =>
    admin.from('booking_fee_event_waivers').select('event_id').in('event_id', chunk),
  );
  if (error) {
    logQueryError('readWaivedEventIds.booking_fee_event_waivers', error);
    return out;
  }
  for (const r of rows) out.add(r.event_id);
  return out;
}

function chargeFacts(row: ChargeRow, order: FeeOrder | null, sent?: ReadonlyMap<string, BillState>): BookingFeeChargeFacts {
  return {
    kind: 'charge',
    status: row.status ?? '',
    amountPhp: Math.max(0, Number(row.amount_charged_centavos ?? 0)) / 100,
    dueAt: row.expires_at,
    orderId: order?.orderId ?? null,
    referenceCode: order?.referenceCode ?? null,
    sent: order ? (sent?.get(order.orderId)?.sent ?? null) : null,
    // 💸 A top-up (`amendment_delta`) is HELD through the event day (owner 2026-11-12) — the rule reads the kind.
    chargeKind: row.kind ?? null,
  };
}

type FeeOrder = { orderId: string; referenceCode: string | null };

async function readFeeOrderIds(
  admin: SupabaseClient,
  chargeIds: readonly string[],
): Promise<Map<string, FeeOrder>> {
  const out = new Map<string, FeeOrder>();
  if (chargeIds.length === 0) return out;
  const keys = chargeIds.map((id) => bookingFeeLockServiceKey(id));
  const byKey = new Map(chargeIds.map((id) => [bookingFeeLockServiceKey(id), id]));
  const { rows, error } = await readInChunks<{ order_id: string; service_key: string; reference_code: string | null }>(
    keys,
    (chunk) => admin.from('orders').select('order_id, service_key, reference_code').in('service_key', chunk),
  );
  // A refused read leaves every orderId null: the locked screen's button falls
  // back to the fees hub instead of the exact bill. Logged, never swallowed —
  // but it must NOT make the gate unreadable, because the CHARGE was read fine
  // and "we could not find your bill's URL" is not "you owe nothing".
  if (error) logQueryError('readEventFeeCharges.orders', error);
  for (const o of rows) {
    const chargeId = byKey.get(o.service_key);
    if (chargeId) out.set(chargeId, { orderId: o.order_id, referenceCode: o.reference_code ?? null });
  }
  return out;
}

export type EventFeeGate = {
  stage: EventAccessStage;
  access: EventAccessDecision;
};

/**
 * THE ONE CALL A SURFACE MAKES. Give it the shop and the event (and whether the
 * shop is booked, which every caller already knows), get back the stage and the
 * decision.
 *
 * `booked` defaults to TRUE because every current caller is already inside a
 * booked-only surface; pass it explicitly where the page renders for a supplier
 * who may only be quoting.
 */
export async function resolveEventFeeGate(
  vendorProfileId: string,
  eventId: string,
  opts?: { booked?: boolean },
): Promise<EventFeeGate> {
  // ⚡ The charge and the switch do not wait on each other — asked together (speed pass 2026-11-14; was one after the other).
  const [charge, enforced] = await Promise.all([readEventFeeCharge(vendorProfileId, eventId), resolveFeeEnforcement()]);
  return resolveEventAccessStage({
    booked: opts?.booked ?? true,
    charge,
    // 🔑 The DB switch counts too, so the page can never believe 'unlocked' while
    // the RPC is narrowing. See `resolveFeeEnforcement`.
    enforced,
  });
}

/** `resolveEventFeeGate` for a list — one query for the whole Event Hub. */
export async function resolveEventFeeGates(
  vendorProfileId: string,
  eventIds: readonly string[],
  opts?: { booked?: boolean },
): Promise<Map<string, EventFeeGate>> {
  const charges = await readEventFeeCharges(vendorProfileId, eventIds);
  const enforced = await resolveFeeEnforcement();
  const out = new Map<string, EventFeeGate>();
  for (const [eventId, charge] of charges) {
    out.set(eventId, resolveEventAccessStage({ booked: opts?.booked ?? true, charge, enforced }));
  }
  return out;
}

/**
 * THE SERVER-ACTION ARM OF THE GATE.
 *
 * 🔑 A UI THAT HIDES A BUTTON IS NOT A GATE. Every per-event supplier action
 * already refuses a shop that is not booked ("You are not booked on this
 * event."); this is the same refusal for a shop that is booked and has not
 * settled the fee, and it says something DIFFERENT, because "not booked" would
 * be a lie a supplier could not act on.
 *
 * Returns the message to refuse with, or `null` when the action may proceed —
 * which is what it returns for a settled fee, for an UNREADABLE fee, and always
 * while the flag is off. Since 2026-10-12 a booked shop with NO charge is
 * refused too (no handshake, no access — the fee is made at the yes).
 */
export const FEE_LOCKED_ACTION_MESSAGE =
  'Settle your Setnayan booking fee to unlock this event. You can pay it under Booking fees — your conversation with the couple stays open.';

export async function eventFeeBlocksAction(
  vendorProfileId: string,
  eventId: string,
): Promise<string | null> {
  const gate = await resolveEventFeeGate(vendorProfileId, eventId);
  return gate.stage === 'unlocked' ? null : FEE_LOCKED_ACTION_MESSAGE;
}
