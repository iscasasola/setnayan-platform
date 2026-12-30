import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveMayaVaultConfig, type MayaConfig } from '@/lib/integration-config';
import { createAdminClient, createMoneyWriterClient } from '@/lib/supabase/admin';
import { insertFaultLog } from '@/lib/telemetry/fault-log';
import { mayaEnvironment, mayaRailState, judgeMayaPayments } from '@/lib/maya-checkout';
import {
  chargeMayaVaultCard,
  createMayaVaultCustomer,
  deleteMayaVaultCard,
  fetchMayaPaymentsByReference,
  fetchMayaVaultCard,
  linkMayaVaultCard,
} from '@/lib/maya-api';
import { cardWords, vaultRedirectUrls } from '@/lib/maya-vault';
import { MAKER_STORE_TOOLS, isMakerPeriod, makerSku, periodOfSku, toolOfSku, type MakerStoreTool } from '@/lib/supplier-store';
import { pendingNotice, type MakerCardRail, type MakerPriceNotice, type MakerSubscription } from '@/lib/maker-subscription';
import { routes } from '@/lib/routes';
import { orderReferenceOfRrn } from '@/lib/maker-renewals';
import { cardIsLeftAlone } from '@/lib/saved-card-holder';
import { readSavedCardHolder } from '@/lib/saved-card-holder.server';

/**
 * lib/maya-vault.server.ts — 💳 the card path's database and Maya wiring (owner 2026-12-01, DECISION_LOG 723109bc ·
 * f22db349; scope specs MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md rev 3 §2.2–§2.6, §4).
 *
 *   · the switch `platform_settings.maya_vault_enabled`, read FAIL-CLOSED, plus the Vault keys → `readMayaVaultGate`;
 *   · the shop's card (`vendor_payment_cards`) and the maker it keeps by card (`vendor_maker_subscriptions`);
 *   · Pay and Save: link the browser's token (3DS while the shop is present), then charge the first period. The charge
 *     is an ordinary `maya_checkouts` row (checkout_id = Maya's payment id, `vault_card_id` set), so the SHIPPED settle
 *     path decides it (app/admin/payments/maya.ts `settleMaya`, Vault keys) and the shipped receipt is sent;
 *   · a settled first payment starts auto-renew (`startMakerSubscriptionForCheckout`).
 *
 * 🔒 No card number, expiry or CVC ever reaches this file — only Maya's one-time token, then its card token. A lib
 * module does not reach into app/: whoever charges here hands the settle back to its caller.
 */

// ── The gate ────────────────────────────────────────────────────────────────

/** The Vault switch, read fail-CLOSED: unreadable = off (everyone pays by hand). */
export async function readMayaVaultSwitch(client: SupabaseClient): Promise<boolean> {
  try {
    const { data, error } = await client.from('platform_settings').select('maya_vault_enabled').eq('id', 1).maybeSingle();
    if (error) {
      console.error('[maya-vault] switch read refused — card payments read as off', error.message);
      return false;
    }
    return (data as { maya_vault_enabled?: boolean | null } | null)?.maya_vault_enabled === true;
  } catch {
    return false;
  }
}

/** The switch as the ADMIN card reads it: on, off, or "could not be read" — never a refused read drawn as Off. */
export async function readMayaVaultSwitchMeasured(client: SupabaseClient): Promise<{ enabled: boolean; readFailed: boolean }> {
  try {
    const { data, error } = await client.from('platform_settings').select('maya_vault_enabled').eq('id', 1).maybeSingle();
    if (error || !data) {
      console.error('[maya-vault] admin switch read refused', error?.message ?? 'no settings row');
      return { enabled: false, readFailed: true };
    }
    return { enabled: (data as { maya_vault_enabled?: boolean | null }).maya_vault_enabled === true, readFailed: false };
  } catch {
    return { enabled: false, readFailed: true };
  }
}

/** Switch + both Vault keys → open. */
export async function readMayaVaultGate(): Promise<{ open: boolean; config: MayaConfig }> {
  const [enabled, config] = await Promise.all([readMayaVaultSwitch(createAdminClient()), resolveMayaVaultConfig()]);
  return { open: mayaRailState({ enabled, publicKey: config.publicKey, secretKey: config.secretKey }).open, config };
}

/** What the Keep-it sheet needs: closed, or open with the endpoint and the Vault PUBLIC key (Maya's browser key). */
export async function readMakerCardRail(): Promise<MakerCardRail> {
  const { open, config } = await readMayaVaultGate();
  return open ? { open: true, endpoint: config.checkoutEndpoint, publicKey: config.publicKey } : { open: false };
}

// ── The shop's makers kept by card (the Toolkit page's read) ───────────────

type SubRow = {
  sub_id: string;
  tool_sku: string;
  period: string;
  auto_renew: boolean;
  agreed_price_php: number | string;
  grace_until: string | null;
  renewal_off_at: string | null;
  vendor_payment_cards: { masked_pan: string | null; card_type: string | null; state: string; added_by: string | null } | null;
};

/**
 * Each maker this shop keeps by card, with its card (safe columns) and any price rise still to come. Null = could not
 * be read (the page then says nothing about renewal rather than a wrong thing). Read with the service client for the
 * shop the caller already resolved.
 */
export async function readShopMakerSubscriptions(
  admin: SupabaseClient,
  vendorProfileId: string,
  nowMs: number = Date.now(),
): Promise<Partial<Record<MakerStoreTool, MakerSubscription>> | null> {
  const [subs, notices, charges] = await Promise.all([
    admin
      .from('vendor_maker_subscriptions')
      .select('sub_id, tool_sku, period, auto_renew, agreed_price_php, grace_until, renewal_off_at, vendor_payment_cards(masked_pan, card_type, state, added_by)')
      .eq('vendor_profile_id', vendorProfileId),
    admin
      .from('vendor_maker_price_notices')
      .select('sku_code, old_price_php, new_price_php, effective_at')
      .gt('effective_at', new Date(nowMs).toISOString()),
    // 🔁 The renewal attempts (PR C): newest first; each subscription keeps the group of its latest renewal.
    admin
      .from('vendor_maker_charges')
      .select('sub_id, renews_order_id, attempt_no, started_by, status, attempted_at, orders!vendor_maker_charges_renews_order_id_fkey(expires_at)')
      .eq('vendor_profile_id', vendorProfileId)
      .order('attempted_at', { ascending: false })
      .limit(40),
  ]);
  if (subs.error || notices.error || charges.error) {
    console.error('[maya-vault] subscriptions read refused', subs.error?.message ?? notices.error?.message);
    return null;
  }
  const allNotices: MakerPriceNotice[] = ((notices.data ?? []) as { sku_code: string; old_price_php: number | string; new_price_php: number | string; effective_at: string }[]).map((n) => ({
    sku: n.sku_code,
    oldPrice: Number(n.old_price_php),
    newPrice: Number(n.new_price_php),
    effectiveAt: n.effective_at,
  }));
  type ChargeRow = { sub_id: string; renews_order_id: string; attempt_no: number; started_by: 'job' | 'supplier'; status: string; attempted_at: string; orders: { expires_at: string | null } | null };
  const triesOf = (subId: string): { tries: MakerSubscription['tries']; from: string | null } => {
    const mine = ((charges.data ?? []) as unknown as ChargeRow[]).filter((c) => c.sub_id === subId);
    const head = mine[0];
    if (!head) return { tries: [], from: null };
    const group = mine.filter((c) => c.renews_order_id === head.renews_order_id);
    if (group.some((c) => c.status === 'paid')) return { tries: [], from: null };
    return {
      tries: group
        .filter((c) => c.status !== 'void')
        .map((c) => ({ attemptNo: c.attempt_no, startedBy: c.started_by, status: c.status, attemptedAt: c.attempted_at }))
        .reverse(),
      from: head.orders?.expires_at ?? null,
    };
  };
  const rows = (subs.data ?? []) as unknown as SubRow[];
  // One card per shop, as a rule: its person is asked about once.
  const people = [...new Set(rows.map((r) => r.vendor_payment_cards?.added_by ?? null))];
  const holders = new Map(await Promise.all(people.map(async (id) => [id, await readSavedCardHolder(admin, vendorProfileId, id)] as const)));
  const out: Partial<Record<MakerStoreTool, MakerSubscription>> = {};
  for (const r of rows) {
    const tool = toolOfSku(r.tool_sku);
    if (!tool || !(MAKER_STORE_TOOLS as readonly string[]).includes(tool) || !isMakerPeriod(r.period)) continue;
    const key = tool as MakerStoreTool;
    const agreed = Number(r.agreed_price_php);
    const periodSku = makerSku(key, r.period);
    const card = r.vendor_payment_cards;
    out[key] = {
      period: r.period,
      autoRenew: r.auto_renew,
      agreedPrice: agreed,
      card: cardWords(card?.card_type, card?.masked_pan),
      cardState: (card?.state as MakerSubscription['cardState']) ?? 'removed',
      holder: holders.get(card?.added_by ?? null),
      graceUntil: r.grace_until,
      renewalOffAt: r.renewal_off_at,
      notice: pendingNotice(allNotices.filter((n) => n.sku === periodSku), agreed, nowMs),
      ...(() => {
        const t = triesOf(r.sub_id);
        return { tries: t.tries, renewingFrom: t.from };
      })(),
    };
  }
  return out;
}

// ── Pay and Save ────────────────────────────────────────────────────────────

/** What the caller does next: send the shop to Maya's 3DS page, settle a charge that needs no 3DS, or say why not. */
export type CardStep =
  | { kind: 'redirect'; url: string }
  | { kind: 'settle'; mayaPaymentId: string; reference: string; cardId: string }
  | { kind: 'linked'; cardId: string }
  | { kind: 'failed'; message: string };

const NOT_CHARGED = 'Nothing was charged.';

function newLinkReference(): string {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return `CL${Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

async function fault(element: string, message: string, payload: Record<string, unknown>): Promise<void> {
  await insertFaultLog({ event_type: 'SUPABASE_SAVE_ERROR', element_name: `Maya Vault — ${element}`, file_path: 'lib/maya-vault.server.ts', error_message: message, payload_snapshot: payload });
}

/** The shop's Maya customer, made once and reused for every card it saves. */
async function shopCustomerId(admin: SupabaseClient, config: MayaConfig, shop: { id: string; name: string; email: string | null }): Promise<string | null> {
  const { data, error } = await admin
    .from('vendor_payment_cards')
    .select('maya_customer_id')
    .eq('vendor_profile_id', shop.id)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) {
    console.error('[maya-vault] shop customer read refused', error.message);
    return null;
  }
  const known = ((data ?? [])[0] as { maya_customer_id?: string } | undefined)?.maya_customer_id;
  if (known) return known;
  const made = await createMayaVaultCustomer(config, { name: shop.name, email: shop.email });
  return made.ok ? made.customerId : null;
}

/** Where Maya sends the shop back after a 3DS page: our return route, which finishes the step. */
function returnPath(params: Record<string, string>): string {
  return `${routes.api.mayaVault.return()}?${new URLSearchParams(params).toString()}`;
}

/**
 * Save a card (and, with `order`, pay its first period). The browser already turned the card into Maya's one-time
 * `paymentTokenId`. Without `order` this is "Use another card" / "Change": the new card replaces the old one on every
 * maker it keeps, once verified.
 */
export async function startCardSave(args: {
  shop: { id: string; name: string; email: string | null };
  userId: string;
  paymentTokenId: string;
  origin: string;
  order: { orderId: string; reference: string; amountPhp: number } | null;
  /** The maker whose page the shop returns to. */
  tool: MakerStoreTool;
}): Promise<CardStep> {
  const { open, config } = await readMayaVaultGate();
  if (!open) return { kind: 'failed', message: `Card payments are not open just now. ${NOT_CHARGED}` };
  const admin = createAdminClient();
  const customerId = await shopCustomerId(admin, config, args.shop);
  if (!customerId) return { kind: 'failed', message: `Maya could not open your card account just now. ${NOT_CHARGED}` };

  const linkRrn = newLinkReference();
  const { data: cardRow, error: insErr } = await admin
    .from('vendor_payment_cards')
    .insert({
      vendor_profile_id: args.shop.id,
      maya_customer_id: customerId,
      // A placeholder until Maya names the card (the column is NOT NULL); replaced in the same step below.
      maya_card_token: `pending:${linkRrn}`,
      state: 'verifying',
      link_rrn: linkRrn,
      first_order_id: args.order?.orderId ?? null,
      added_by: args.userId,
    })
    .select('card_id')
    .maybeSingle();
  if (insErr || !cardRow) {
    await fault('record the card', insErr?.message ?? 'no row', { shop: args.shop.id });
    return { kind: 'failed', message: `Couldn’t save your card just now. ${NOT_CHARGED}` };
  }
  const cardId = (cardRow as { card_id: string }).card_id;

  const linked = await linkMayaVaultCard(config, {
    customerId,
    paymentTokenId: args.paymentTokenId,
    reference: linkRrn,
    redirectUrl: vaultRedirectUrls(args.origin, returnPath({ step: 'link', card: cardId, tool: args.tool })),
  });
  if (!linked.ok) {
    const { error: fErr } = await admin.from('vendor_payment_cards').update({ state: 'failed', updated_at: new Date().toISOString() }).eq('card_id', cardId);
    if (fErr) await fault('mark the card failed', fErr.message, { cardId });
    return { kind: 'failed', message: `Maya did not accept that card. ${NOT_CHARGED}` };
  }
  const { error: tokErr } = await admin
    .from('vendor_payment_cards')
    .update({ maya_card_token: linked.cardToken, masked_pan: linked.maskedPan, card_type: linked.cardType, updated_at: new Date().toISOString() })
    .eq('card_id', cardId);
  if (tokErr) {
    // Without Maya's card token the card can never be charged or removed: stop here (nothing was charged).
    await fault('record the card token', tokErr.message, { cardId });
    return { kind: 'failed', message: `Couldn’t save your card just now. ${NOT_CHARGED}` };
  }
  if (linked.verdict === 'verifying' && linked.verificationUrl) return { kind: 'redirect', url: linked.verificationUrl };
  if (linked.verdict === 'failed') {
    const { error: fErr } = await admin.from('vendor_payment_cards').update({ state: 'failed', updated_at: new Date().toISOString() }).eq('card_id', cardId);
    if (fErr) await fault('mark the card failed', fErr.message, { cardId });
    return { kind: 'failed', message: `Your bank did not confirm that card. ${NOT_CHARGED}` };
  }
  return finishCardLink(cardId, args.origin, args.tool);
}

/**
 * After Maya's 3DS page (or straight away when Maya needs none): ask Maya whether the card is verified, then make it
 * the shop's one card and — when it was saved to pay — charge the first period. Idempotent: a reloaded return finds
 * the card verified and the charge already recorded.
 */
export async function finishCardLink(cardId: string, origin: string, tool: MakerStoreTool): Promise<CardStep> {
  const { config } = await readMayaVaultGate();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('vendor_payment_cards')
    .select('card_id, vendor_profile_id, maya_customer_id, maya_card_token, state, first_order_id')
    .eq('card_id', cardId)
    .maybeSingle();
  if (error || !data) return { kind: 'failed', message: `Couldn’t find that card. ${NOT_CHARGED}` };
  const card = data as { card_id: string; vendor_profile_id: string; maya_customer_id: string; maya_card_token: string; state: string; first_order_id: string | null };
  if (card.state === 'failed' || card.state === 'removed') return { kind: 'failed', message: `That card was not saved. ${NOT_CHARGED}` };

  if (card.state !== 'verified') {
    const now = await fetchMayaVaultCard(config, { customerId: card.maya_customer_id, cardToken: card.maya_card_token });
    if (!now.ok) return { kind: 'failed', message: `Maya could not confirm your card just now. Try again — ${NOT_CHARGED.toLowerCase()}` };
    if (now.verdict !== 'verified') {
      if (now.verdict === 'failed') {
        const { error: fErr } = await admin.from('vendor_payment_cards').update({ state: 'failed', updated_at: new Date().toISOString() }).eq('card_id', cardId);
        if (fErr) await fault('mark the card failed', fErr.message, { cardId });
      }
      return { kind: 'failed', message: `Your bank did not confirm that card. ${NOT_CHARGED}` };
    }
    // One verified card per shop: the old one steps aside, and every maker it kept moves to the new card.
    const stamp = new Date().toISOString();
    const { data: old } = await admin.from('vendor_payment_cards').select('card_id').eq('vendor_profile_id', card.vendor_profile_id).eq('state', 'verified');
    const oldIds = ((old ?? []) as { card_id: string }[]).map((r) => r.card_id).filter((id) => id !== cardId);
    if (oldIds.length) {
      const { error: oErr } = await admin.from('vendor_payment_cards').update({ state: 'removed', removed_at: stamp, updated_at: stamp }).in('card_id', oldIds);
      if (oErr) {
        // The one-verified-card index would refuse the new card anyway: stop before verifying it.
        await fault('retire the old card', oErr.message, { cardId });
        return { kind: 'failed', message: `Couldn’t save your card just now. ${NOT_CHARGED}` };
      }
    }
    const { error: vErr } = await admin.from('vendor_payment_cards').update({ state: 'verified', verified_at: stamp, updated_at: stamp }).eq('card_id', cardId);
    if (vErr) {
      await fault('verify the card', vErr.message, { cardId });
      return { kind: 'failed', message: `Couldn’t save your card just now. ${NOT_CHARGED}` };
    }
    if (oldIds.length) {
      const { error: mErr } = await admin.from('vendor_maker_subscriptions').update({ card_id: cardId, updated_at: stamp }).in('card_id', oldIds);
      if (mErr) await fault('move the makers to the new card', mErr.message, { cardId });
    }
  }

  if (!card.first_order_id) return { kind: 'linked', cardId };
  return chargeFirstPeriod({ config, cardId, customerId: card.maya_customer_id, cardToken: card.maya_card_token, orderId: card.first_order_id, origin, tool });
}

/** Charge the first period on the just-saved card — once. Maya is asked by our reference before any charge. */
async function chargeFirstPeriod(args: { config: MayaConfig; cardId: string; customerId: string; cardToken: string; orderId: string; origin: string; tool: MakerStoreTool }): Promise<CardStep> {
  const admin = createAdminClient();
  const { data: o, error } = await admin.from('orders').select('order_id, user_id, reference_code, requested_total_php, status').eq('order_id', args.orderId).maybeSingle();
  if (error || !o) return { kind: 'failed', message: `Couldn’t read your order. ${NOT_CHARGED}` };
  const order = o as { order_id: string; user_id: string; reference_code: string; requested_total_php: number | string; status: string };
  const amountPhp = Number(order.requested_total_php);
  const reference = order.reference_code;
  if (!(amountPhp > 0) || !['submitted', 'awaiting_payment'].includes(order.status)) {
    return { kind: 'failed', message: `This order is no longer waiting for a payment. ${NOT_CHARGED}` };
  }
  // 🔑 No idempotency header at Maya: look first. A payment already made for this reference is settled, never repeated.
  const prior = await fetchMayaPaymentsByReference(args.config, reference);
  if (prior === 'error') return { kind: 'failed', message: `Maya could not be reached to check your payment. Try again — ${NOT_CHARGED.toLowerCase()}` };
  if (prior.length > 0) {
    const verdict = judgeMayaPayments(prior, { reference, amountPhp });
    if (verdict.kind === 'paid' || verdict.kind === 'pending' || verdict.kind === 'mismatch') {
      const id = 'mayaPaymentId' in verdict ? verdict.mayaPaymentId : null;
      if (id) return { kind: 'settle', mayaPaymentId: id, reference, cardId: args.cardId };
    }
  }
  const charged = await chargeMayaVaultCard(args.config, {
    customerId: args.customerId,
    cardToken: args.cardToken,
    amountPhp,
    reference,
    redirectUrl: vaultRedirectUrls(args.origin, returnPath({ step: 'pay', ref: reference, tool: args.tool })),
    metadata: { order: order.order_id },
  });
  if (!charged.ok) {
    // `no_answer` may have charged — the next look asks Maya by reference before anything else.
    return { kind: 'failed', message: charged.reason === 'no_answer' ? 'Maya did not answer. Check again in a minute — we never charge twice.' : `Your card was not charged. ${NOT_CHARGED}` };
  }
  const { error: recErr } = await createMoneyWriterClient().from('maya_checkouts').insert({
    checkout_id: charged.mayaPaymentId,
    order_id: order.order_id,
    user_id: order.user_id,
    request_reference_number: reference,
    amount_php: Math.round(amountPhp * 100) / 100,
    environment: mayaEnvironment(args.config.checkoutEndpoint),
    vault_card_id: args.cardId,
  });
  if (recErr && (recErr as { code?: string }).code !== '23505') await fault('record the charge', recErr.message, { order: order.order_id });
  if (charged.verificationUrl) return { kind: 'redirect', url: charged.verificationUrl };
  return { kind: 'settle', mayaPaymentId: charged.mayaPaymentId, reference, cardId: args.cardId };
}

/** Is this Maya payment (by id or our reference) a saved-card charge? Then it is settled with the Vault keys. */
export async function vaultCardOfCheckout(hint: { mayaPaymentId?: string | null; reference?: string | null }): Promise<string | null> {
  const admin = createAdminClient();
  if (hint.mayaPaymentId) {
    const { data } = await admin.from('maya_checkouts').select('vault_card_id').eq('checkout_id', hint.mayaPaymentId).maybeSingle();
    const id = (data as { vault_card_id?: string | null } | null)?.vault_card_id;
    if (id) return id;
  }
  if (hint.reference) {
    const { data } = await admin
      .from('maya_checkouts')
      .select('vault_card_id')
      .eq('request_reference_number', hint.reference.toUpperCase())
      .not('vault_card_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1);
    const id = ((data ?? [])[0] as { vault_card_id?: string | null } | undefined)?.vault_card_id;
    if (id) return id;
  }
  return null;
}

/**
 * A saved-card charge settled → the maker renews by itself from now on (frame 7). Written once per shop per maker
 * (upsert on the pair); a later first payment of the same maker (after a pause) turns renewal back on with the new
 * price, card and period. A renewal charge (PR C) finds its row already there.
 */
export async function startMakerSubscriptionForCheckout(hint: { mayaPaymentId?: string | null; reference?: string | null }): Promise<boolean> {
  const admin = createAdminClient();
  let q = admin
    .from('maya_checkouts')
    .select('order_id, amount_php, vault_card_id, status, orders(vendor_profile_id, service_key, status)')
    .eq('status', 'approved')
    .not('vault_card_id', 'is', null);
  if (hint.mayaPaymentId) q = q.eq('checkout_id', hint.mayaPaymentId);
  else if (hint.reference) q = q.eq('request_reference_number', hint.reference.toUpperCase());
  else return false;
  const { data, error } = await q.limit(1);
  if (error) return false;
  const row = ((data ?? [])[0] ?? null) as unknown as {
    amount_php: number | string;
    vault_card_id: string;
    orders: { vendor_profile_id: string | null; service_key: string; status: string } | null;
  } | null;
  const order = row?.orders;
  if (!row || !order?.vendor_profile_id) return false;
  const tool = toolOfSku(order.service_key);
  const period = periodOfSku(order.service_key);
  if (!tool || !(MAKER_STORE_TOOLS as readonly string[]).includes(tool) || !isMakerPeriod(period)) return false;
  const stamp = new Date().toISOString();
  const { error: upErr } = await admin.from('vendor_maker_subscriptions').upsert(
    {
      vendor_profile_id: order.vendor_profile_id,
      tool_sku: makerSku(tool as MakerStoreTool, 'month'),
      period,
      card_id: row.vault_card_id,
      auto_renew: true,
      agreed_price_php: Number(row.amount_php),
      grace_until: null,
      renewal_off_at: null,
      updated_at: stamp,
    },
    { onConflict: 'vendor_profile_id,tool_sku' },
  );
  if (upErr) {
    await fault('start auto-renew', upErr.message, { reference: hint.reference ?? null, mayaPaymentId: hint.mayaPaymentId ?? null });
    return false;
  }
  return true;
}

/** The shop a saved card belongs to (the return route checks the signed-in person may manage it). */
export async function shopOfCard(cardId: string): Promise<string | null> {
  const { data } = await createAdminClient().from('vendor_payment_cards').select('vendor_profile_id').eq('card_id', cardId).maybeSingle();
  return (data as { vendor_profile_id?: string } | null)?.vendor_profile_id ?? null;
}

/** The shop a maker order belongs to, by its reference. */
export async function shopOfReference(reference: string): Promise<string | null> {
  const { data } = await createAdminClient().from('orders').select('vendor_profile_id').eq('reference_code', orderReferenceOfRrn(reference.toUpperCase())).maybeSingle();
  return (data as { vendor_profile_id?: string | null } | null)?.vendor_profile_id ?? null;
}

// ── Turn off · turn back on · remove ───────────────────────────────────────

/** One tap (frame 8): renewal off — open to the end of what was paid, nothing more charged; or back on. */
export async function setMakerRenewal(vendorProfileId: string, tool: MakerStoreTool, on: boolean): Promise<'ok' | 'none' | 'error'> {
  const stamp = new Date().toISOString();
  const { data, error } = await createAdminClient()
    .from('vendor_maker_subscriptions')
    .update({ auto_renew: on, renewal_off_at: on ? null : stamp, updated_at: stamp })
    .eq('vendor_profile_id', vendorProfileId)
    .eq('tool_sku', makerSku(tool, 'month'))
    .select('sub_id');
  if (error) {
    console.error('[maya-vault] renewal switch write refused', error.message);
    return 'error';
  }
  return (data ?? []).length ? 'ok' : 'none';
}

/** Remove card — only once no maker renews on it (scope §4). Maya forgets it; we keep the row, marked removed. */
export async function removeShopCard(vendorProfileId: string): Promise<'ok' | 'renewing' | 'none' | 'error'> {
  const admin = createAdminClient();
  const [{ data: cards, error: cErr }, { data: subs, error: sErr }] = await Promise.all([
    admin.from('vendor_payment_cards').select('card_id, added_by, maya_customer_id, maya_card_token').eq('vendor_profile_id', vendorProfileId).eq('state', 'verified'),
    admin.from('vendor_maker_subscriptions').select('sub_id').eq('vendor_profile_id', vendorProfileId).eq('auto_renew', true),
  ]);
  if (cErr || sErr) {
    console.error('[maya-vault] remove-card read refused', cErr?.message ?? sErr?.message);
    return 'error';
  }
  const card = ((cards ?? [])[0] ?? null) as { card_id: string; added_by: string | null; maya_customer_id: string; maya_card_token: string } | null;
  const renewing = (subs ?? []).length > 0;
  if (!card) return renewing ? 'renewing' : 'none';
  // A card that is not charged any more may go while renewal is on; the makers it kept then stop renewing.
  if (renewing && !cardIsLeftAlone(await readSavedCardHolder(admin, vendorProfileId, card.added_by))) return 'renewing';
  const { config } = await readMayaVaultGate();
  const gone = await deleteMayaVaultCard(config, { customerId: card.maya_customer_id, cardToken: card.maya_card_token });
  if (!gone.ok) return 'error';
  const stamp = new Date().toISOString();
  const { error } = await admin.from('vendor_payment_cards').update({ state: 'removed', removed_at: stamp, updated_at: stamp }).eq('card_id', card.card_id);
  if (error) {
    console.error('[maya-vault] card removal write refused', error.message);
    return 'error';
  }
  if (renewing) {
    const { error: offErr } = await admin.from('vendor_maker_subscriptions').update({ auto_renew: false, renewal_off_at: stamp, updated_at: stamp }).eq('vendor_profile_id', vendorProfileId).eq('auto_renew', true);
    // The removed card is never charged either way (the job asks for a verified one).
    if (offErr) await fault('turn renewal off with the card', offErr.message, { shop: vendorProfileId });
  }
  return 'ok';
}

