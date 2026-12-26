import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { bundlesGrantingSku, entitlementFactsFrom, fetchBundleComponents } from '@/lib/entitlements';
import { scanAllPriors } from '@/lib/payment-priors-scan';
import {
  aiEventsExplainedByOrders,
  BACKED_GRANT_SOURCES,
  BACKED_SHOP_EVENT_SOURCES,
  BACKED_WALLET_KINDS,
  factsExplainSetnayanAi,
  judgePaidAccess,
  paidAccessCount,
  type PaidAccessReport,
  type WatchApplePlan,
  type WatchApplePurchase,
  type WatchBadgeUpgrade,
  type WatchBranch,
  type WatchCameraOrder,
  type WatchComp,
  type WatchEvent,
  type WatchEventAnswer,
  type WatchFeeCharge,
  type WatchLedgerRow,
  type WatchMayaCheckout,
  type WatchOrder,
  type WatchPayment,
  type WatchPhotoGrant,
  type WatchPlanAudit,
  type WatchPlanGift,
  type WatchRedemption,
  type WatchShop,
  type WatchShopEventCredit,
  type WatchSubscription,
  type WatchTools,
  type WatchWalletEntry,
} from '@/lib/paid-access-watch';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * paid-access-watch.server.ts — the reads behind Integrity watch › Paid access. SELECT only: nothing here writes.
 *
 * 🔑 EVERY read is paged to its end or it is `null`. A list the database cut short would call a paid order unpaid, and a
 * failed one would call it clean; `scanAllPriors` treats a failure, and a list too long to finish, as "not read".
 *
 * ⏱ THE ORDER OF THE READS. What is switched on is read first, then orders, then what explains them. A purchase that
 * lands while this runs can only add an explanation, so it is never flagged for being new.
 */

const PAGE = 500;
/** Events asked about one by one (only those no order explains). Past this, the part says it could not be checked. */
export const AI_ASK_LIMIT = 200;
const AI_ASK_AT_ONCE = 8;

type Page = PromiseLike<{ data: unknown; error: { message: string } | null }>;

/** Every row of one read, or `null`. `page` must order by a unique column, or two pages could overlap. */
async function readAll<T>(what: string, page: (from: number, to: number) => Page): Promise<T[] | null> {
  try {
    const got = await scanAllPriors<T>(
      async (from, to) => {
        const { data, error } = await page(from, to);
        if (error) return { ok: false, error: error.message };
        // No error and no list is not "no rows".
        return Array.isArray(data) ? { ok: true, rows: data as T[] } : { ok: false, error: 'the read gave no list' };
      },
      { pageSize: PAGE },
    );
    if (got.ok) return got.rows;
    logQueryError(`paid-access-watch (${what})`, { message: got.error });
  } catch (e) {
    logQueryError(`paid-access-watch (${what})`, e);
  }
  return null;
}

/** Ask the entitlement function about the events no order explains. A refused answer stays `null` for that event. */
async function askAboutEvents(admin: SupabaseClient, eventIds: readonly string[]): Promise<Map<string, WatchEventAnswer>> {
  const answers = new Map<string, WatchEventAnswer>();
  const asked = eventIds.slice(0, AI_ASK_LIMIT);
  for (let i = 0; i < asked.length; i += AI_ASK_AT_ONCE) {
    await Promise.all(
      asked.slice(i, i + AI_ASK_AT_ONCE).map(async (eventId) => {
        try {
          const { data, error } = await admin.rpc('event_entitlement_facts', { p_event_id: eventId });
          if (error) logQueryError('paid-access-watch (event_entitlement_facts)', error);
          const facts = error ? null : entitlementFactsFrom(data);
          answers.set(eventId, facts ? factsExplainSetnayanAi(facts) : null);
        } catch (e) {
          logQueryError('paid-access-watch (event_entitlement_facts)', e);
          answers.set(eventId, null);
        }
      }),
    );
  }
  return answers;
}

/** The names of the events a photo-credit finding may name. A name that was not read is said by the rule, not invented. */
async function eventNamesOf(admin: SupabaseClient, ids: readonly string[]): Promise<Map<string, WatchEvent>> {
  const out = new Map<string, WatchEvent>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await admin.from('events').select('event_id, public_id, display_name').in('event_id', ids.slice(i, i + 100));
    if (error) logQueryError('paid-access-watch (event names)', error);
    for (const e of (data ?? []) as WatchEvent[]) out.set(e.event_id, e);
  }
  return out;
}

/** Read everything and judge it. Never throws: whatever could not be read comes back in `unchecked`. */
export async function readPaidAccess(admin: SupabaseClient, nowMs: number): Promise<PaidAccessReport> {
  // 1 · What is switched on.
  const [aiEvents, sampleEvents, shops, tools, branches, allPhotoGrants, walletEntries, shopEventCredits] = await Promise.all([
    readAll<WatchEvent>('events', (a, b) =>
      admin.from('events').select('event_id, public_id, display_name').eq('setnayan_ai_active', true)
        .not('is_sample', 'is', true).order('event_id').range(a, b)),
    readAll<{ event_id: string }>('sample events', (a, b) =>
      admin.from('events').select('event_id').eq('is_sample', true).order('event_id').range(a, b)),
    readAll<WatchShop>('vendor_profiles', (a, b) =>
      admin.from('vendor_profiles')
        .select(
          'vendor_profile_id, business_name, user_id, tier_state, tier_expires_at, ai_addon_expires_at, ai_addon_trial_used_at, booth_addon_expires_at, booth_addon_trial_used_at, papic_challenge_expires_at, extra_agent_seats, extra_parent_categories, extra_services_per_leaf, extra_waitlist_acceptances, extra_bookings_per_date',
        )
        .not('is_demo', 'is', true).order('vendor_profile_id').range(a, b)),
    readAll<WatchTools>('vendor_specialized_tools_access', (a, b) =>
      admin.from('vendor_specialized_tools_access').select('vendor_profile_id, unlock_expires_at')
        .gt('unlock_expires_at', new Date(nowMs).toISOString()).order('vendor_profile_id').range(a, b)),
    readAll<WatchBranch>('vendor_branches', (a, b) =>
      admin.from('vendor_branches').select('branch_id, parent_vendor_profile_id, branch_label, review_state, reviewed_by')
        .eq('branch_subscription_active', true).not('included_in_plan', 'is', true).is('cancelled_at', null)
        .order('branch_id').range(a, b)),
    readAll<WatchPhotoGrant>('papic_event_point_grants', (a, b) =>
      admin.from('papic_event_point_grants').select('grant_id, event_id, points, source, order_id')
        .in('source', [...BACKED_GRANT_SOURCES]).order('grant_id').range(a, b)),
    readAll<WatchWalletEntry>('shop_papic_wallet_entries', (a, b) =>
      admin.from('shop_papic_wallet_entries').select('entry_id, vendor_profile_id, delta, kind, order_id')
        .in('kind', [...BACKED_WALLET_KINDS]).order('entry_id').range(a, b)),
    readAll<WatchShopEventCredit>('vendor_papic_portfolio_credit_grants', (a, b) =>
      admin.from('vendor_papic_portfolio_credit_grants')
        .select('grant_id, vendor_profile_id, event_id, credits, source, order_id, booking_fee_charge_id')
        .in('source', [...BACKED_SHOP_EVENT_SOURCES]).order('grant_id').range(a, b)),
  ]);

  // 2 · The orders that count as paid (the same two statuses every feature gate honours).
  const orders = await readAll<WatchOrder>('orders', (a, b) =>
    admin.from('orders')
      .select(
        'order_id, public_id, reference_code, description, event_id, user_id, vendor_profile_id, service_key, requested_total_php, confirmed_total_php, voucher_code_applied, voucher_discount_centavos, comp_grant_id, trial, payment_method_key, created_at',
      )
      .in('status', ['paid', 'fulfilled']).order('order_id').range(a, b));

  // 3 · What explains them.
  const composition = await fetchBundleComponents(admin);
  const aiBundles = bundlesGrantingSku(composition, 'SETNAYAN_AI');
  const explained = aiEventsExplainedByOrders(orders ?? [], aiBundles);
  const toAsk = orders ? (aiEvents ?? []).map((e) => e.event_id).filter((id) => !explained.has(id)) : [];

  const [
    payments, maya, apple, redemptions, ledger, comps, teamRows, subscriptions, applePlans, planGifts, planAudits,
    inviteRows, badgeUpgrades, stockRows, ownGiftRows, cameraOrders, packRows, planRows, feeCharges,
    aiAnswers,
  ] = await Promise.all([
    readAll<WatchPayment>('payments', (a, b) =>
      admin.from('payments')
        .select('payment_id, order_id, amount_php, channel, reference_number, reviewed_by_user_id, reviewed_at')
        .eq('status', 'matched').order('payment_id').range(a, b)),
    readAll<WatchMayaCheckout>('maya_checkouts', (a, b) =>
      admin.from('maya_checkouts').select('payment_id, maya_payment_id, verified_at')
        .not('payment_id', 'is', null).order('checkout_id').range(a, b)),
    readAll<WatchApplePurchase>('app_store_purchases', (a, b) =>
      admin.from('app_store_purchases').select('transaction_id, verified_at, revoked_at, environment')
        .not('transaction_id', 'is', null).order('transaction_id').range(a, b)),
    readAll<WatchRedemption>('discount_code_redemptions', (a, b) =>
      admin.from('discount_code_redemptions').select('order_id, discount_centavos_applied').order('redemption_id').range(a, b)),
    readAll<WatchLedgerRow>('order_ledger', (a, b) =>
      admin.from('order_ledger').select('order_id, payment_id, event_type, actor_role, actor_user_id, metadata')
        .in('event_type', ['payment_approved', 'service_activated']).order('ledger_id').range(a, b)),
    readAll<WatchComp>('comp_grants', (a, b) =>
      admin.from('comp_grants').select('grant_id, vendor_profile_id, scope, scoped_skus, expiry, revoked_at').order('grant_id').range(a, b)),
    // The same three kinds `isAdminProfile` (lib/admin/admin-predicate.ts) accepts.
    readAll<{ user_id: string; is_internal: boolean | null }>('users', (a, b) =>
      admin.from('users').select('user_id, is_internal')
        .or('is_internal.eq.true,is_team_member.eq.true,account_type.eq.admin').order('user_id').range(a, b)),
    readAll<WatchSubscription>('vendor_subscriptions', (a, b) =>
      admin.from('vendor_subscriptions')
        .select('purchase_id, vendor_id, tier, amount_php, credit_applied_php, expires_at, reviewed_by, app_store_original_transaction_id')
        .eq('status', 'paid').order('purchase_id').range(a, b)),
    readAll<WatchApplePlan>('vendor_app_store_subscriptions', (a, b) =>
      admin.from('vendor_app_store_subscriptions')
        .select('vendor_profile_id, original_transaction_id, tier, expires_at, grace_period_expires_at')
        .order('original_transaction_id').range(a, b)),
    readAll<WatchPlanGift>('setnayan_shop_gifts', (a, b) =>
      admin.from('setnayan_shop_gifts').select('vendor_profile_id, plan_tier, plan_starts_at, plan_ends_at, return_tier')
        .not('plan_starts_at', 'is', null).order('gift_id').range(a, b)),
    readAll<WatchPlanAudit>('admin_audit_log', (a, b) =>
      admin.from('admin_audit_log').select('action, target_id, metadata, created_at, actor_user_id')
        .in('action', ['vendor_tier_set', 'vendor_verification_plan_reward', 'vendor_papers_lapsed', 'vendor_sku_comp_issued', 'vendor_branch_accepted'])
        .order('audit_log_id').range(a, b)),
    readAll<{ claimed_vendor_profile_id: string }>('vendor_invites', (a, b) =>
      admin.from('vendor_invites').select('claimed_vendor_profile_id')
        .not('claimed_vendor_profile_id', 'is', null).order('invite_id').range(a, b)),
    readAll<WatchBadgeUpgrade>('shop_badge_upgrades', (a, b) =>
      admin.from('shop_badge_upgrades').select('vendor_profile_id, started_choice, started_at, started_period_days')
        .not('started_at', 'is', null).order('upgrade_id').range(a, b)),
    readAll<{ pool_grant_id: string }>('shop_gift_stock_entries', (a, b) =>
      admin.from('shop_gift_stock_entries').select('pool_grant_id').not('pool_grant_id', 'is', null).order('entry_id').range(a, b)),
    readAll<{ pool_grant_id: string }>('own_client_gifts', (a, b) =>
      admin.from('own_client_gifts').select('pool_grant_id').not('pool_grant_id', 'is', null).order('own_gift_id').range(a, b)),
    readAll<WatchCameraOrder>('papic_one_orders', (a, b) =>
      admin.from('papic_one_orders').select('order_id, points').order('order_id').order('seat_id').range(a, b)),
    readAll<{ service_code: string; points: number | null }>('papic_pass_tiers', (a, b) =>
      admin.from('papic_pass_tiers').select('service_code, points').order('service_code').range(a, b)),
    readAll<{ service_code: string; included_papic_credits: number | null }>('platform_retail_catalog_v2', (a, b) =>
      admin.from('platform_retail_catalog_v2').select('service_code, included_papic_credits').order('service_code').range(a, b)),
    readAll<WatchFeeCharge>('booking_fee_charges', (a, b) =>
      admin.from('booking_fee_charges').select('charge_id, vendor_profile_id, event_id, amount_charged_centavos, status')
        .order('charge_id').range(a, b)),
    askAboutEvents(admin, toAsk),
  ]);

  const samples = sampleEvents ? new Set(sampleEvents.map((e) => e.event_id)) : null;
  const rows = {
    orders, payments, maya, apple, redemptions, ledger, comps, aiEvents, aiAnswers, aiBundles, shops, subscriptions, applePlans,
    planGifts, planAudits, badgeUpgrades, tools, branches,
    walletEntries, shopEventCredits, cameraOrders, feeCharges,
    packCredits: packRows?.map((p) => ({ service_code: p.service_code, credits: p.points })) ?? null,
    planCredits: planRows?.map((p) => ({ service_code: p.service_code, credits: p.included_papic_credits })) ?? null,
    internalUsers: teamRows?.filter((u) => u.is_internal).map((u) => u.user_id) ?? null,
    teamUsers: teamRows?.map((u) => u.user_id) ?? null,
    invitedShops: inviteRows?.map((i) => i.claimed_vendor_profile_id) ?? null,
    // Without the sample list a sample event's credits would read as a real problem, so the part is not judged.
    photoGrants: allPhotoGrants && samples ? allPhotoGrants.filter((g) => !g.event_id || !samples.has(g.event_id)) : null,
    giftGrantIds: stockRows && ownGiftRows ? [...stockRows, ...ownGiftRows].map((g) => g.pool_grant_id) : null,
  };

  // Names last, and only for what was found.
  const first = judgePaidAccess(rows, nowMs);
  const flagged = new Set(first.findings.filter((f) => f.part === 'credits').map((f) => f.key.slice('credits:'.length)));
  if (flagged.size === 0) return first;
  const ids = (rows.photoGrants ?? []).filter((g) => flagged.has(g.grant_id)).map((g) => g.event_id);
  return judgePaidAccess(rows, nowMs, await eventNamesOf(admin, [...new Set(ids.filter((id): id is string => Boolean(id)))]));
}

/** The page's read — always fresh, once per request. */
export const paidAccessReport = cache((): Promise<PaidAccessReport> => readPaidAccess(createAdminClient(), Date.now()));

/** How long the Work badge may carry a number before it is counted again. The page itself is always live. */
export const PAID_ACCESS_BADGE_SECONDS = 600;

/**
 * The Work badge's number. The badge is drawn on every admin page and this check reads whole tables, so the number is
 * remembered for ten minutes. ⛔ An unfinished count THROWS inside the cache, so "couldn't check" is never remembered
 * as an answer; the badge says it could not count, and the next page asks again.
 */
export async function countPaidAccessForBadge(): Promise<number | null> {
  try {
    return await unstable_cache(
      async () => {
        const n = paidAccessCount(await readPaidAccess(createAdminClient(), Date.now()));
        if (n === null) throw new Error('paid access could not be fully checked');
        return n;
      },
      ['admin-paid-access-count-v2'],
      { revalidate: PAID_ACCESS_BADGE_SECONDS },
    )();
  } catch (e) {
    logQueryError('countPaidAccessForBadge', e);
    return null;
  }
}
