import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient, createMoneyWriterClient } from '@/lib/supabase/admin';
import { orderRowFor } from '@/lib/order-mint-identity';
import { insertFaultLog } from '@/lib/telemetry/fault-log';
import { logQueryError } from '@/lib/supabase/error-detect';
import { sendEmail } from '@/lib/email';
import { formatPhp } from '@/lib/php';
import { routes } from '@/lib/routes';
import { MAKERS } from '@/lib/makers';
import { renewalUnsubscribeHeaders } from '@/lib/subscription-renewal-emails';
import { chargeMayaVaultCard, fetchMayaPaymentsByReference } from '@/lib/maya-api';
import { judgeMayaPayment, judgeMayaPayments, mayaEnvironment } from '@/lib/maya-checkout';
import { cardWords, vaultRedirectUrls } from '@/lib/maya-vault';
import { readMayaVaultGate } from '@/lib/maya-vault.server';
import { manilaDayWords, renewalPrice, type MakerPriceNotice } from '@/lib/maker-subscription';
import { isMakerPeriod, isMakerStoreTool, makerSku, toolOfSku, type MakerPeriod, type MakerStoreTool } from '@/lib/supplier-store';
import { attemptReference, graceUntilFor, jobMayAttempt, nextTryWords, type ChargeOutcome, type RenewalAttempt } from '@/lib/maker-renewals';
import { buildMakerRenewalEmail, type MakerRenewalEmailKind } from '@/lib/maker-renewal-emails';
import type { MayaConfig } from '@/lib/integration-config';
import { cardNotChargedWords, type SavedCardHolder } from '@/lib/saved-card-holder';
import { readSavedCardHolder } from '@/lib/saved-card-holder.server';
import { emitNotification } from '@/lib/notification-emit';

/**
 * lib/maker-renewals.server.ts — 🔁 THE RENEWAL CHARGE (owner 2026-12-01, DECISION_LOG f22db349 · 723109bc; scope specs
 * MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md rev 3 §4 steps 1–7; drawing frames 9, 10).
 *
 * Card subscriptions only (`vendor_maker_subscriptions.auto_renew`). For each one whose latest maker term has ended:
 *   1 · checks — the Vault switch (off → no charge), Pro or Ultra (not → renewal off + an email), a usable catalog price;
 *   2 · the price — the agreed price, unless a rise is in force (`renewalPrice`);
 *   3 · the renewal order, ONCE (`orders_one_renewal_per_term`; a second run reuses it);
 *   4 · LOOK BEFORE CHARGING — every earlier attempt still unknown is asked about by its reference; a success there is
 *       settled and nothing new is charged (Maya has no idempotency header);
 *   5 · whose card is it (`readSavedCardHolder`): not the owner's of today nor a Shop Manager's → no charge, grace, one notice;
 *       then claim the attempt (`vendor_maker_charges`, status sending, unique per order × attempt), THEN charge;
 *   6 · judge from Maya's answer — paid → the shipped settle path (`deps.settle`, Vault keys), which approves, receipts
 *       and stamps the next term from the old end; declined → grace (3 days), one email; unknown → no second charge.
 *
 * Inert while `maya_vault_enabled` is off: step 1 stops every subscription before any order or charge.
 * A lib module does not reach into app/: the settle is handed in by the callers (app/admin/payments/maker-renewals.ts).
 */

export type RenewalDeps = {
  /** The shipped settle path (app/admin/payments/maya.ts `settleMaya`). */
  settle: (hint: { mayaPaymentId?: string | null; reference: string; claimedPaid?: boolean }) => Promise<{ outcome: string }>;
  origin: string;
};

export type RenewalResult =
  | { kind: 'not_due' }
  | { kind: 'closed'; why: 'rail_off' | 'no_card' | 'no_plan' | 'no_price' | 'read_failed' | 'not_their_card' }
  | { kind: 'waiting' }
  | { kind: 'paid' }
  | { kind: 'declined' }
  | { kind: 'redirect'; url: string }
  | { kind: 'unverifiable' };

type Sub = {
  sub_id: string;
  vendor_profile_id: string;
  tool_sku: string;
  period: string;
  card_id: string;
  agreed_price_php: number | string;
  grace_until: string | null;
  auto_renew: boolean;
  vendor_payment_cards: { state: string; added_by: string | null; maya_customer_id: string; maya_card_token: string; masked_pan: string | null; card_type: string | null } | null;
  vendor_profiles: { user_id: string; business_name: string | null; users: { email: string | null; display_name: string | null } | null } | null;
};

const SUB_COLS =
  'sub_id, vendor_profile_id, tool_sku, period, card_id, agreed_price_php, grace_until, auto_renew, vendor_payment_cards(state, added_by, maya_customer_id, maya_card_token, masked_pan, card_type), vendor_profiles(user_id, business_name, users(email, display_name))';

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/+$/, '');

function makerTitle(tool: MakerStoreTool): string {
  const m = MAKERS.find((x) => x.tool === tool);
  return m ? (m.toolkitTitle ?? m.title) : 'maker';
}

function newReference(): string {
  const a = new Uint8Array(4);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Every card subscription due now. Run by the cron route (00:05 Manila + hourly) and the traffic backstop. */
export async function runMakerRenewals(deps: RenewalDeps, nowMs: number = Date.now()): Promise<{ scanned: number; paid: number; declined: number }> {
  const gate = await readMayaVaultGate();
  // 🔒 Switch off (or a Vault key missing): nothing is minted, nothing is charged. The page offers "Pay another way".
  if (!gate.open) return { scanned: 0, paid: 0, declined: 0 };
  const admin = createAdminClient();
  const { data, error } = await admin.from('vendor_maker_subscriptions').select(SUB_COLS).eq('auto_renew', true).limit(500);
  if (error) {
    logQueryError('maker-renewals: subscriptions', error, {});
    return { scanned: 0, paid: 0, declined: 0 };
  }
  let paid = 0;
  let declined = 0;
  const subs = (data ?? []) as unknown as Sub[];
  for (const sub of subs) {
    try {
      const r = await renewOne(admin, gate.config, sub, 'job', deps, nowMs);
      if (r.kind === 'paid') paid += 1;
      if (r.kind === 'declined') declined += 1;
    } catch (e) {
      await insertFaultLog({ event_type: 'SUPABASE_SAVE_ERROR', element_name: 'Maker renewal', file_path: 'lib/maker-renewals.server.ts', error_message: e instanceof Error ? e.message : String(e), payload_snapshot: { sub: sub.sub_id } });
    }
  }
  return { scanned: subs.length, paid, declined };
}

/** "Try again" (frames 9, 10): the supplier is here, so Maya may ask for 3DS. Never charges twice (step 4 first). */
export async function retryMakerRenewal(vendorProfileId: string, tool: MakerStoreTool, deps: RenewalDeps): Promise<RenewalResult> {
  const gate = await readMayaVaultGate();
  if (!gate.open) return { kind: 'closed', why: 'rail_off' };
  const admin = createAdminClient();
  const { data, error } = await admin.from('vendor_maker_subscriptions').select(SUB_COLS).eq('vendor_profile_id', vendorProfileId).eq('tool_sku', makerSku(tool, 'month')).maybeSingle();
  if (error) return { kind: 'closed', why: 'read_failed' };
  if (!data) return { kind: 'not_due' };
  return renewOne(admin, gate.config, data as unknown as Sub, 'supplier', deps, Date.now());
}

async function renewOne(admin: SupabaseClient, config: MayaConfig, sub: Sub, by: 'job' | 'supplier', deps: RenewalDeps, nowMs: number): Promise<RenewalResult> {
  const tool = toolOfSku(sub.tool_sku);
  if (!tool || !isMakerStoreTool(tool) || !isMakerPeriod(sub.period)) return { kind: 'not_due' };
  const period: MakerPeriod = sub.period;
  const nowIso = new Date(nowMs).toISOString();

  // ── The latest paid term of this maker (month or year, never a trial).
  const { data: terms, error: tErr } = await admin
    .from('orders')
    .select('order_id, expires_at')
    .eq('vendor_profile_id', sub.vendor_profile_id)
    .in('service_key', [makerSku(tool, 'month'), makerSku(tool, 'year')])
    .in('status', ['paid', 'fulfilled'])
    .eq('trial', false)
    .not('expires_at', 'is', null)
    .order('expires_at', { ascending: false })
    .limit(1);
  if (tErr) return { kind: 'closed', why: 'read_failed' };
  const latest = ((terms ?? [])[0] ?? null) as { order_id: string; expires_at: string } | null;
  if (!latest) return { kind: 'not_due' };
  const termEndMs = Date.parse(latest.expires_at);

  if (termEndMs > nowMs) {
    // Paid another way (or already renewed): a renewal order of an older term is stale — cancelled — and grace is over.
    const { error: staleErr } = await createMoneyWriterClient()
      .from('orders')
      .update({ status: 'cancelled' })
      .eq('vendor_profile_id', sub.vendor_profile_id)
      .eq('status', 'awaiting_payment')
      .not('renews_order_id', 'is', null)
      .neq('renews_order_id', latest.order_id);
    if (staleErr) logQueryError('maker-renewals: cancel a stale renewal order', staleErr, { sub: sub.sub_id });
    if (sub.grace_until) {
      const { error: gErr } = await admin.from('vendor_maker_subscriptions').update({ grace_until: null, updated_at: nowIso }).eq('sub_id', sub.sub_id);
      if (gErr) logQueryError('maker-renewals: clear grace', gErr, { sub: sub.sub_id });
    }
    return { kind: 'not_due' };
  }

  // ── 1 · Checks.
  const card = sub.vendor_payment_cards;
  if (!card || card.state !== 'verified') return { kind: 'closed', why: 'no_card' };
  const { data: planOpen, error: pErr } = await admin.rpc('vendor_maker_plan_open', { p_vendor_profile_id: sub.vendor_profile_id });
  if (pErr) return { kind: 'closed', why: 'read_failed' };
  if (planOpen !== true) {
    // Assumption carried from rev 2 (scope §4 step 1): not on Pro or Ultra → no charge, renewal off, one email.
    if (by === 'job') {
      const { error: offErr } = await admin.from('vendor_maker_subscriptions').update({ auto_renew: false, renewal_off_at: nowIso, updated_at: nowIso }).eq('sub_id', sub.sub_id);
      if (offErr) logQueryError('maker-renewals: renewal off (no plan)', offErr, { sub: sub.sub_id });
      await emailShop(sub, tool, 'needs-plan', { termEnd: latest.expires_at, attempts: [] });
    }
    return { kind: 'closed', why: 'no_plan' };
  }

  // ── 2 · The price.
  const sku = makerSku(tool, period);
  const [{ data: cat, error: cErr }, { data: notes, error: nErr }] = await Promise.all([
    admin.from('vendor_billing_catalog').select('price_php, is_active').eq('sku_code', sku).maybeSingle(),
    admin.from('vendor_maker_price_notices').select('sku_code, old_price_php, new_price_php, effective_at').eq('sku_code', sku),
  ]);
  const catRow = cat as { price_php?: number | string | null; is_active?: boolean | null } | null;
  const catalog = !cErr && catRow && catRow.is_active === true ? Number(catRow.price_php) : null;
  const notices: MakerPriceNotice[] = nErr
    ? []
    : ((notes ?? []) as { sku_code: string; old_price_php: number | string; new_price_php: number | string; effective_at: string }[]).map((n) => ({
        sku: n.sku_code,
        oldPrice: Number(n.old_price_php),
        newPrice: Number(n.new_price_php),
        effectiveAt: n.effective_at,
      }));
  const price = nErr ? null : renewalPrice({ agreed: Number(sub.agreed_price_php), catalog, notices, nowMs });
  if (price === null) {
    await insertFaultLog({ event_type: 'SUPABASE_SAVE_ERROR', element_name: 'Maker renewal — no usable price', file_path: 'lib/maker-renewals.server.ts', error_message: `${sku} is inactive, unpriced or unread; no charge`, payload_snapshot: { sub: sub.sub_id } });
    return { kind: 'closed', why: 'no_price' };
  }

  // ── 3 · The renewal order, once.
  // Billed to the shop's owner of today, whoever pressed first; the amount and the day are the same.
  const ownerId = sub.vendor_profiles?.user_id;
  if (!ownerId) return { kind: 'closed', why: 'read_failed' };
  const order = await renewalOrder(admin, sub, latest, ownerId, sku, price, tool);
  if (!order) return { kind: 'closed', why: 'read_failed' };
  if (order.status === 'paid' || order.status === 'fulfilled') return { kind: 'paid' };

  // ── 4 · Look before charging.
  const { data: rows, error: aErr } = await admin
    .from('vendor_maker_charges')
    .select('charge_id, attempt_no, started_by, status, attempted_at, rrn, maya_payment_id, amount_php')
    .eq('renews_order_id', latest.order_id)
    .order('attempt_no', { ascending: true });
  if (aErr) return { kind: 'closed', why: 'read_failed' };
  const charges = (rows ?? []) as { charge_id: string; attempt_no: number; started_by: 'job' | 'supplier'; status: string; attempted_at: string; rrn: string; maya_payment_id: string | null; amount_php: number | string }[];
  for (const c of charges.filter((x) => x.status === 'sending' || x.status === 'unverifiable' || x.status === 'needs_customer')) {
    const list = await fetchMayaPaymentsByReference(config, c.rrn);
    if (list === 'error') return { kind: 'unverifiable' };
    if (list.length === 0) {
      // Maya never saw it: that attempt charged nothing.
      await markCharge(admin, c.charge_id, 'void', null, 'Maya has no payment for this reference.');
      continue;
    }
    const verdict = judgeMayaPayments(list, { reference: c.rrn, amountPhp: Number(c.amount_php) });
    if (verdict.kind === 'paid') {
      await recordCheckout(sub, order, c.rrn, verdict.mayaPaymentId, Number(c.amount_php), config);
      const settled = await deps.settle({ mayaPaymentId: verdict.mayaPaymentId, reference: c.rrn });
      if (settled.outcome === 'approved' || settled.outcome === 'already') {
        await markCharge(admin, c.charge_id, 'paid', verdict.mayaPaymentId, null);
        return { kind: 'paid' };
      }
      return { kind: 'unverifiable' };
    }
    if (verdict.kind === 'closed') await markCharge(admin, c.charge_id, 'declined', verdict.mayaPaymentId, `Maya: ${verdict.status}`);
    else if (c.status !== 'needs_customer') return { kind: 'waiting' };
  }
  const attempts: RenewalAttempt[] = charges.map((c) => ({ attemptNo: c.attempt_no, startedBy: c.started_by, status: c.status === 'sending' || c.status === 'unverifiable' ? 'void' : c.status, attemptedAt: c.attempted_at }));

  // ── 5 · Whose card, then claim, then charge. Asked at every charge, "Try again" too.
  const holder = await readSavedCardHolder(admin, sub.vendor_profile_id, card.added_by);
  if (holder.standing === 'unread') return { kind: 'closed', why: 'read_failed' };
  if (holder.standing !== 'ok') {
    await startGrace(admin, sub, latest.expires_at, nowIso);
    if (by === 'job' && nowMs < Date.parse(graceUntilFor(latest.expires_at))) await tellOwnerOfTheCard(admin, sub, tool, holder, latest.expires_at);
    return { kind: 'closed', why: 'not_their_card' };
  }
  if (by === 'job' && !jobMayAttempt({ termEndMs, nowMs, attempts: charges.map((c) => ({ attemptNo: c.attempt_no, startedBy: c.started_by, status: c.status, attemptedAt: c.attempted_at })).filter((a) => a.status !== 'void') })) {
    return { kind: 'waiting' };
  }
  const attemptNo = (charges[charges.length - 1]?.attempt_no ?? 0) + 1;
  const rrn = attemptReference(order.reference, attemptNo);
  const { data: claim, error: claimErr } = await admin
    .from('vendor_maker_charges')
    .insert({ sub_id: sub.sub_id, vendor_profile_id: sub.vendor_profile_id, renews_order_id: latest.order_id, order_id: order.orderId, attempt_no: attemptNo, rrn, amount_php: price, started_by: by, status: 'sending' })
    .select('charge_id')
    .maybeSingle();
  if (claimErr || !claim) {
    // 23505 = another run holds this attempt (the claim working as meant); anything else is a refused write.
    if (claimErr && claimErr.code !== '23505') logQueryError('maker-renewals: claim the attempt', claimErr, { sub: sub.sub_id, attemptNo });
    return { kind: 'waiting' };
  }
  const chargeId = (claim as { charge_id: string }).charge_id;

  const charged = await chargeMayaVaultCard(config, {
    customerId: card.maya_customer_id,
    cardToken: card.maya_card_token,
    amountPhp: price,
    reference: rrn,
    redirectUrl: vaultRedirectUrls(deps.origin, `${routes.api.mayaVault.return()}?${new URLSearchParams({ step: 'pay', ref: rrn, tool }).toString()}`),
    metadata: { order: order.orderId, attempt: String(attemptNo) },
  });

  // ── 6 · Judge.
  let outcome: ChargeOutcome;
  if (!charged.ok) {
    outcome = charged.reason === 'no_answer' || charged.reason === 'bad_answer' ? 'unverifiable' : 'declined';
    await markCharge(admin, chargeId, outcome, null, `Maya: ${charged.reason}`);
  } else {
    await recordCheckout(sub, order, rrn, charged.mayaPaymentId, price, config);
    const verdict = judgeMayaPayment(charged.payment, { reference: rrn, amountPhp: price });
    if (verdict.kind === 'paid') {
      const settled = await deps.settle({ mayaPaymentId: charged.mayaPaymentId, reference: rrn });
      outcome = settled.outcome === 'approved' || settled.outcome === 'already' ? 'paid' : 'unverifiable';
    } else if (charged.verificationUrl) {
      outcome = 'needs_customer';
    } else if (verdict.kind === 'closed') {
      outcome = 'declined';
    } else {
      outcome = 'unverifiable';
    }
    await markCharge(admin, chargeId, outcome, charged.mayaPaymentId, verdict.kind === 'mismatch' ? verdict.reason : null);
    if (outcome === 'needs_customer' && by === 'supplier' && charged.verificationUrl) return { kind: 'redirect', url: charged.verificationUrl };
  }
  if (outcome === 'paid') return { kind: 'paid' };
  if (outcome === 'unverifiable') return { kind: 'unverifiable' };

  // Declined (or 3DS demanded with nobody there): grace starts at the term's end; one email per job attempt.
  await startGrace(admin, sub, latest.expires_at, nowIso);
  if (by === 'job') {
    const all = [...attempts.filter((a) => a.status !== 'void'), { attemptNo, startedBy: by, status: 'declined', attemptedAt: nowIso }];
    await emailShop(sub, tool, nextTryWords(termEndMs, all) ? 'declined' : 'paused', { termEnd: latest.expires_at, attempts: all });
  }
  return { kind: 'declined' };
}

/** Grace, once per renewal: it counts from the term's end, so a second start could only write the same day. */
async function startGrace(admin: SupabaseClient, sub: Sub, termEnd: string, nowIso: string): Promise<void> {
  if (sub.grace_until) return;
  const { error } = await admin.from('vendor_maker_subscriptions').update({ grace_until: graceUntilFor(termEnd), updated_at: nowIso }).eq('sub_id', sub.sub_id);
  if (error) logQueryError('maker-renewals: start grace', error, { sub: sub.sub_id });
}

/** The owner hears once per renewal that the saved card was left alone, and why: in the app, and by the email they get anyway. */
async function tellOwnerOfTheCard(admin: SupabaseClient, sub: Sub, tool: MakerStoreTool, holder: SavedCardHolder, termEnd: string): Promise<void> {
  const ownerId = sub.vendor_profiles?.user_id;
  if (!ownerId) return;
  const relatedUrl = routes.vendorDashboard.shop.store.item('tools', tool);
  const title = `Your ${makerTitle(tool)} needs another card`;
  const { data, error } = await admin.from('notifications').select('notification_id').eq('user_id', ownerId).eq('related_url', relatedUrl).eq('title', title).gte('created_at', termEnd).limit(1);
  if (error) return logQueryError('maker-renewals: was the owner told', error, { sub: sub.sub_id });
  if ((data ?? []).length) return;
  const card = sub.vendor_payment_cards;
  const why = cardNotChargedWords(holder, cardWords(card?.card_type, card?.masked_pan));
  let written = false;
  await emitNotification({
    userId: ownerId,
    type: 'vendor_status_change',
    title,
    body: `${why} It stays open to ${manilaDayWords(graceUntilFor(termEnd))}. Use another card or pay another way.`,
    relatedUrl,
    inAppOnly: true,
    onRow: () => {
      written = true;
    },
  });
  // Told in the app first: without that row the next hour would send the email again.
  if (written) await emailShop(sub, tool, 'declined', { termEnd, attempts: [], notCharged: why });
}

/** The renewal order for this term: reused when it exists (the unique index makes a race mint only one). */
async function renewalOrder(
  admin: SupabaseClient,
  sub: Sub,
  latest: { order_id: string },
  ownerId: string,
  sku: string,
  price: number,
  tool: MakerStoreTool,
): Promise<{ orderId: string; reference: string; status: string } | null> {
  const find = async () => {
    const { data } = await admin.from('orders').select('order_id, user_id, reference_code, status, requested_total_php').eq('renews_order_id', latest.order_id).neq('status', 'cancelled').maybeSingle();
    return data as { order_id: string; user_id: string | null; reference_code: string; status: string; requested_total_php: number | string } | null;
  };
  const found = await find();
  if (found) {
    // The price moved since it was minted (a rise came into force, or a fall): the order follows before any charge.
    if (found.status === 'awaiting_payment' && Number(found.requested_total_php) !== price) {
      const { error: pErr } = await createMoneyWriterClient().from('orders').update({ requested_total_php: price }).eq('order_id', found.order_id).eq('status', 'awaiting_payment');
      // The charge must never be a different amount from the order: a refused re-price stops here (no charge).
      if (pErr) {
        logQueryError('maker-renewals: re-price the renewal order', pErr, { order: found.order_id });
        return null;
      }
    }
    // Made while somebody else was the owner, or billed to whoever bought first: the open bill follows the owner of today.
    if (found.status === 'awaiting_payment' && found.user_id !== ownerId) {
      const { error: oErr } = await createMoneyWriterClient().from('orders').update({ user_id: ownerId }).eq('order_id', found.order_id).eq('status', 'awaiting_payment');
      if (oErr) {
        logQueryError('maker-renewals: bill the owner of today', oErr, { order: found.order_id });
        return null;
      }
    }
    return { orderId: found.order_id, reference: found.reference_code, status: found.status };
  }
  const reference = newReference();
  const { data, error } = await createMoneyWriterClient()
    .from('orders')
    .insert(
      orderRowFor(
        { userId: ownerId, eventId: null, vendorProfileId: sub.vendor_profile_id },
        { service_key: sku, description: `${makerTitle(tool)} — renewal`, requested_total_php: price, status: 'awaiting_payment', reference_code: reference, renews_order_id: latest.order_id },
      ),
    )
    .select('order_id, reference_code, status')
    .maybeSingle();
  if (!error && data) {
    const d = data as { order_id: string; reference_code: string; status: string };
    return { orderId: d.order_id, reference: d.reference_code, status: d.status };
  }
  if ((error as { code?: string } | null)?.code === '23505') {
    const again = await find();
    return again ? { orderId: again.order_id, reference: again.reference_code, status: again.status } : null;
  }
  return null;
}

/** The charge as a Maya "checkout" row, so the shipped settle path, receipt and admin desk find it. */
async function recordCheckout(sub: Sub, order: { orderId: string }, rrn: string, mayaPaymentId: string, amountPhp: number, config: MayaConfig): Promise<void> {
  const owner = sub.vendor_profiles?.user_id;
  if (!owner) return;
  const { error } = await createMoneyWriterClient().from('maya_checkouts').insert({
    checkout_id: mayaPaymentId,
    order_id: order.orderId,
    user_id: owner,
    request_reference_number: rrn,
    amount_php: Math.round(amountPhp * 100) / 100,
    environment: mayaEnvironment(config.checkoutEndpoint),
    vault_card_id: sub.card_id,
  });
  if (error && (error as { code?: string }).code !== '23505') logQueryError('maker-renewals: record checkout', error, { order: order.orderId });
}

async function markCharge(admin: SupabaseClient, chargeId: string, status: string, mayaPaymentId: string | null, reason: string | null): Promise<void> {
  const { error } = await admin
    .from('vendor_maker_charges')
    .update({ status, ...(mayaPaymentId ? { maya_payment_id: mayaPaymentId } : {}), reason: reason?.slice(0, 500) ?? null, updated_at: new Date().toISOString() })
    .eq('charge_id', chargeId);
  if (error) logQueryError('maker-renewals: record the attempt', error, { charge: chargeId, status });
}

async function emailShop(sub: Sub, tool: MakerStoreTool, kind: MakerRenewalEmailKind, at: { termEnd: string; attempts: RenewalAttempt[]; notCharged?: string }): Promise<void> {
  const to = sub.vendor_profiles?.users?.email;
  if (!to) return;
  const card = sub.vendor_payment_cards;
  const email = buildMakerRenewalEmail({
    kind,
    name: sub.vendor_profiles?.users?.display_name ?? null,
    maker: makerTitle(tool),
    card: cardWords(card?.card_type, card?.masked_pan),
    termEnd: at.termEnd,
    attempts: at.attempts,
    notCharged: at.notCharged,
    pageUrl: `${APP_URL}${routes.vendorDashboard.shop.store.item('tools', tool)}`,
    price: formatPhp(Number(sub.agreed_price_php)),
  });
  const res = await sendEmail({ to, subject: email.subject, text: email.text, html: email.html, headers: renewalUnsubscribeHeaders() }).catch(() => null);
  if (!res || !(res as { ok?: boolean }).ok) logQueryError('maker-renewals: email', { message: 'send failed' } as never, { sub: sub.sub_id, kind });
}

/**
 * The webhook branch (scope §4 step 7): Maya's webhook is a hint, settled by `settleMaya` with the Vault keys; when it
 * was a renewal attempt, its charge row follows the verdict so the page and the next run read the truth.
 */
export async function noteRenewalSettle(hint: { reference?: string | null; mayaPaymentId?: string | null }, outcome: string): Promise<void> {
  const status = outcome === 'approved' || outcome === 'already' ? 'paid' : outcome === 'closed' ? 'declined' : null;
  if (!status) return;
  const admin = createAdminClient();
  let q = admin.from('vendor_maker_charges').update({ status, updated_at: new Date().toISOString() }).in('status', ['sending', 'unverifiable', 'needs_customer']);
  if (hint.reference) q = q.eq('rrn', hint.reference.toUpperCase());
  else if (hint.mayaPaymentId) q = q.eq('maya_payment_id', hint.mayaPaymentId);
  else return;
  const { error } = await q;
  if (error) logQueryError('maker-renewals: note settle', error, { reference: hint.reference ?? null });
}
