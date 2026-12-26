/**
 * paid-access-watch.ts — IS EVERY PAID FEATURE THAT IS SWITCHED ON EXPLAINED BY SOMETHING REAL?
 *
 * The rule behind Integrity watch › Paid access. It DETECTS and says so to an admin; it never takes access back and
 * never touches an order. It is pure: `paid-access-watch.server.ts` reads the rows, this file judges them.
 *
 * TWO QUESTIONS
 *   (a) a switch that is on (a plan, an add-on, Setnayan AI, extra seats, a branch, photo credits, a paid order) with
 *       none of the sources below behind it;
 *   (b) an order marked paid whose confirmed payments come to less than it owed.
 *
 * THE LEGITIMATE SOURCES (each has a "stays quiet" test in paid-access-watch.test.ts)
 *   confirmed payment · App Store purchase · Maya's own confirmation · a discount code covering the whole price ·
 *   admin comp · free trial or free first cycle · a badge's free upgrade · a Setnayan gift · a supplier's gift ·
 *   the verification reward · plan credit · internal account · demo and sample rows.
 *   The launch offer and the free windows are worked out when a page is read and never switch anything on, so there is
 *   no stored switch here for them to explain.
 *
 * HONEST STATES
 *   · A source that could not be read is `null`, and the part that needed it is returned in `unchecked`. It is never
 *     judged from half the rows, and never counted as clean.
 *   · "What was owed" is the approval guard's own sum (`orderGrossOwed` + `orderReconciledToPaid`, lib/orders.ts), so
 *     this can never disagree with the desk that approved the order.
 *   · Where the records allow two readings, the quieter one is taken: a false alarm every day teaches people to look away.
 */

import { APP_STORE_CHANNEL_KEY } from '@/lib/iap/products';
import { AI_PLAN_SKUS, AI_PLAN_SKUS_BEFORE_RECUT, planOrderCarriesSetnayanAi } from '@/lib/event-plans';
import { BOOKING_FEE_LOCK_SERVICE_PREFIX } from '@/lib/booking-fee-lock';
import { formatCount } from '@/lib/format-number';
import { MAYA_CHANNEL } from '@/lib/maya-checkout';
import { isVatInclusiveServiceKey, orderGrossOwed, orderReconciledToPaid } from '@/lib/orders';
import {
  SPECIALIZED_TOOLS_ANNUAL_SKU_CODE,
  SPECIALIZED_TOOLS_SKU_CODES,
} from '@/lib/specialized-tools-access';
import { VENDOR_3D_BOOTH_SKU_CODE } from '@/lib/vendor-3d-booth-pricing';
import { VENDOR_AI_ADDON_SKU_CODE } from '@/lib/vendor-addon-pricing';
import { VENDOR_AI_ADVANCED_SKU_CODE } from '@/lib/vendor-ai-level';
import { branchIdFromServiceKey } from '@/lib/vendor-branches';
import {
  shopPapicPackCodeOf,
  VENDOR_PAPIC_PORTFOLIO_PACK_CREDITS,
  VENDOR_PAPIC_PORTFOLIO_PACK_SKU_CODE,
  vendorPortfolioCreditsForFee,
} from '@/lib/vendor-papic-credits';
import { VENDOR_PHOTO_CHALLENGE_SKU_CODE } from '@/lib/vendor-photo-challenge';
import { seatServiceKey } from '@/lib/vendor-seats';
import { purchaseIdFromVendorSubscriptionServiceKey } from '@/lib/vendor-subscription-service-key';
import { COUNT_ADDON_KINDS, countAddOnServiceKey, type CountAddOnKind } from '@/lib/vendor-ultra-addons';

// ── The rows ────────────────────────────────────────────────────────────────

type Num = number | string | null;

export type WatchOrder = {
  order_id: string;
  public_id: string | null;
  reference_code: string | null;
  description: string | null;
  event_id: string | null;
  user_id: string | null;
  vendor_profile_id: string | null;
  service_key: string | null;
  requested_total_php: Num;
  confirmed_total_php: Num;
  voucher_code_applied: string | null;
  voucher_discount_centavos: Num;
  comp_grant_id: string | null;
  trial: boolean | null;
  payment_method_key: string | null;
  created_at: string | null;
};

export type WatchPayment = {
  payment_id: string;
  order_id: string;
  amount_php: Num;
  channel: string | null;
  reference_number: string | null;
  reviewed_by_user_id: string | null;
  reviewed_at: string | null;
};

export type WatchMayaCheckout = { payment_id: string | null; maya_payment_id: string | null; verified_at: string | null };
export type WatchApplePurchase = {
  transaction_id: string | null;
  verified_at: string | null;
  revoked_at: string | null;
  environment: string | null;
};
export type WatchRedemption = { order_id: string; discount_centavos_applied: Num };
export type WatchLedgerRow = {
  order_id: string | null;
  payment_id: string | null;
  event_type: string;
  actor_role: string | null;
  actor_user_id: string | null;
  metadata: Record<string, unknown> | null;
};
export type WatchComp = {
  grant_id: string;
  vendor_profile_id: string | null;
  scope: string | null;
  scoped_skus: string[] | null;
  expiry: string | null;
  revoked_at: string | null;
};
export type WatchEvent = { event_id: string; public_id: string | null; display_name: string | null };
/** What `event_entitlement_facts` said, already narrowed to Setnayan AI: true = explained, null = it did not answer. */
export type WatchEventAnswer = boolean | null;

export type WatchShop = {
  vendor_profile_id: string;
  business_name: string | null;
  user_id: string | null;
  tier_state: string | null;
  tier_expires_at: string | null;
  ai_addon_expires_at: string | null;
  ai_addon_trial_used_at: string | null;
  booth_addon_expires_at: string | null;
  booth_addon_trial_used_at: string | null;
  papic_challenge_expires_at: string | null;
  extra_agent_seats: number | null;
  extra_parent_categories: number | null;
  extra_services_per_leaf: number | null;
  extra_waitlist_acceptances: number | null;
  extra_bookings_per_date: number | null;
};

export type WatchSubscription = {
  purchase_id: string;
  vendor_id: string;
  tier: string | null;
  amount_php: Num;
  credit_applied_php: Num;
  expires_at: string | null;
  reviewed_by: string | null;
  app_store_original_transaction_id: string | null;
};
export type WatchApplePlan = {
  vendor_profile_id: string;
  original_transaction_id: string;
  tier: string | null;
  expires_at: string | null;
  grace_period_expires_at: string | null;
};
export type WatchPlanGift = {
  vendor_profile_id: string;
  plan_tier: string | null;
  plan_starts_at: string | null;
  plan_ends_at: string | null;
  return_tier: string | null;
};
export type WatchPlanAudit = {
  action: string;
  target_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string | null;
  actor_user_id: string | null;
};
export type WatchBadgeUpgrade = {
  vendor_profile_id: string;
  started_choice: string | null;
  started_at: string | null;
  started_period_days: number | null;
};
export type WatchTools = { vendor_profile_id: string; unlock_expires_at: string | null };
export type WatchBranch = {
  branch_id: string;
  parent_vendor_profile_id: string | null;
  branch_label: string | null;
  review_state: string | null;
  reviewed_by: string | null;
};
export type WatchPhotoGrant = {
  grant_id: string;
  event_id: string | null;
  points: number | null;
  source: string;
  order_id: string | null;
};

/** What a paid order for one camera's credits said it buys. */
export type WatchCameraOrder = { order_id: string; points: number | null };
/** Credits a catalogue row gives today, by its code: a credit pack's, or the ones an event plan includes. */
export type WatchCreditPrice = { service_code: string; credits: number | null };
/** Money-in and take-back rows of a shop's own credit wallet. */
export type WatchWalletEntry = {
  entry_id: string;
  vendor_profile_id: string;
  delta: number | null;
  kind: string;
  order_id: string | null;
};
/** Photo credits a supplier holds for one event. */
export type WatchShopEventCredit = {
  grant_id: string;
  vendor_profile_id: string;
  event_id: string | null;
  credits: number | null;
  source: string;
  order_id: string | null;
  booking_fee_charge_id: string | null;
};
export type WatchFeeCharge = {
  charge_id: string;
  vendor_profile_id: string | null;
  event_id: string | null;
  amount_charged_centavos: Num;
  status: string | null;
};

/** Every read this check needs. `null` = that read failed. */
export type PaidAccessRows = {
  orders: WatchOrder[] | null;
  payments: WatchPayment[] | null;
  maya: WatchMayaCheckout[] | null;
  apple: WatchApplePurchase[] | null;
  redemptions: WatchRedemption[] | null;
  ledger: WatchLedgerRow[] | null;
  comps: WatchComp[] | null;
  internalUsers: string[] | null;
  /** Everyone who is on the team now (the admin predicate's three kinds). */
  teamUsers: string[] | null;
  /** Events with Setnayan AI on (samples left out). */
  aiEvents: WatchEvent[] | null;
  /** For the events no order explains: what the entitlement function said. An event missing here was not asked. */
  aiAnswers: ReadonlyMap<string, WatchEventAnswer>;
  /** Bundles whose purchase includes Setnayan AI. */
  aiBundles: readonly string[];
  /** Shops that are not demo shops. */
  shops: WatchShop[] | null;
  subscriptions: WatchSubscription[] | null;
  applePlans: WatchApplePlan[] | null;
  planGifts: WatchPlanGift[] | null;
  planAudits: WatchPlanAudit[] | null;
  /** Shops claimed from an invite — the only ones a pre-made shop's plan can have moved onto. */
  invitedShops: string[] | null;
  badgeUpgrades: WatchBadgeUpgrade[] | null;
  tools: WatchTools[] | null;
  branches: WatchBranch[] | null;
  /** Order-backed or gift-backed photo credits (samples left out). */
  photoGrants: WatchPhotoGrant[] | null;
  /** Grant ids a supplier's gift points at. */
  giftGrantIds: string[] | null;
  cameraOrders: WatchCameraOrder[] | null;
  /** Credit packs, retired ones included. */
  packCredits: WatchCreditPrice[] | null;
  /** Event plans. */
  planCredits: WatchCreditPrice[] | null;
  walletEntries: WatchWalletEntry[] | null;
  shopEventCredits: WatchShopEventCredit[] | null;
  feeCharges: WatchFeeCharge[] | null;
};

// ── The answer ──────────────────────────────────────────────────────────────

export type PaidAccessPart = 'orders' | 'ai' | 'plans' | 'addons' | 'extras' | 'credits' | 'wallets';

/** What each part is, in an admin's words: "Couldn't check <these>". */
export const PAID_ACCESS_PART_WORDS: Readonly<Record<PaidAccessPart, string>> = {
  orders: 'paid orders',
  ai: 'Setnayan AI on events',
  plans: 'supplier plans',
  addons: 'supplier add-ons',
  extras: 'extra seats and branches',
  credits: 'photo credits',
  wallets: 'supplier photo credits',
};
export const PAID_ACCESS_PARTS = Object.keys(PAID_ACCESS_PART_WORDS) as PaidAccessPart[];

export type PaidAccessFinding = {
  /** Stable while the problem stands: part + subject. */
  key: string;
  part: PaidAccessPart;
  kind: 'no_source' | 'short_paid' | 'unconfirmed_payment' | 'discount_no_record' | 'runs_past' | 'wrong_place' | 'too_many';
  subject:
    | { type: 'order'; publicId: string | null; name: string }
    | { type: 'event'; publicId: string | null; name: string }
    | { type: 'shop'; vendorProfileId: string; name: string };
  /** What is switched on. */
  what: string;
  /** Why it is here, in one plain sentence. */
  why: string;
  /** Set only for the money question. */
  money?: { owedPhp: number; confirmedPhp: number };
};

export type PaidAccessReport = { findings: PaidAccessFinding[]; unchecked: PaidAccessPart[] };

// ── Small helpers ───────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
/** Clock slack on an end date: a stamp written seconds after its evidence, a calendar month's odd days. */
const END_SLACK_MS = 3 * DAY_MS;
/** The longest one paid 4-week or monthly cycle can run, and one yearly one. Upper bounds, so rounding is never a flag. */
const CYCLE_CEILING_DAYS = 31;
const YEAR_CEILING_DAYS = 366;

/** The plans nobody pays for. Any other value is a paid one, a name this file has never seen included. */
const FREE_TIERS: ReadonlySet<string> = new Set(['', 'free', 'verified']);
const TIER_WORDS: Readonly<Record<string, string>> = { solo: 'Plus', pro: 'Pro', enterprise: 'Ultra' };

const FREE_LEDGER_KINDS: ReadonlySet<string> = new Set([
  'ai_addon_free_first_cycle',
  'booth_addon_free_first_cycle',
  'booth_addon_free_first5_bookings',
  'papic_challenge_free_first5_bookings',
]);

const num = (v: Num | undefined): number => {
  const n = v === null || v === undefined ? NaN : Number(v);
  return Number.isFinite(n) ? n : 0;
};
const at = (iso: string | null | undefined): number | null => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : null;
};
const live = (iso: string | null | undefined, nowMs: number): boolean => (at(iso) ?? 0) > nowMs;

function groupBy<T>(rows: readonly T[], key: (r: T) => string | null | undefined): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    if (!k) continue;
    const list = out.get(k);
    if (list) list.push(r);
    else out.set(k, [r]);
  }
  return out;
}

const orderName = (o: WatchOrder): string => o.reference_code?.trim() || o.public_id?.trim() || 'Order without a number';
const orderSubjectOf = (o: WatchOrder): PaidAccessFinding['subject'] => ({ type: 'order', publicId: o.public_id, name: orderName(o) });
const shopSubjectOf = (s: WatchShop): PaidAccessFinding['subject'] => ({
  type: 'shop',
  vendorProfileId: s.vendor_profile_id,
  name: s.business_name?.trim() || 'Unnamed supplier',
});

/** What this order owed, by the approval desk's own sum. */
export function owedOnOrder(o: WatchOrder): number {
  return orderGrossOwed({
    requestedTotalPhp: num(o.requested_total_php),
    confirmedTotalPhp: o.confirmed_total_php === null ? null : num(o.confirmed_total_php),
    voucherDiscountPhp: num(o.voucher_discount_centavos) / 100,
    vatInclusive: isVatInclusiveServiceKey(o.service_key),
  });
}

/**
 * The furthest an add-on can honestly run when every cycle behind it is laid end to end, each starting no earlier than
 * the last one ended — the same stacking the activation hooks do.
 */
export function furthestEnd(cycles: readonly { startMs: number; days: number }[]): number | null {
  let end: number | null = null;
  for (const c of [...cycles].sort((a, b) => a.startMs - b.startMs)) {
    end = Math.max(end ?? 0, c.startMs) + c.days * DAY_MS;
  }
  return end;
}

// ── Who confirmed ───────────────────────────────────────────────────────────

/**
 * Everyone whose name on a decision means the team made it: on the team now, or on record as having acted for it. A
 * reviewer's name alone proves nothing — it could be the buyer's — but somebody who has since left did real work.
 */
function everOnTeam(team: readonly string[], ledger: readonly WatchLedgerRow[], audits: readonly WatchPlanAudit[]): Set<string> {
  const out = new Set(team);
  for (const l of ledger) if (l.event_type === 'payment_approved' && l.actor_role === 'admin' && l.actor_user_id) out.add(l.actor_user_id);
  // Only the actions a person on the team takes; the other two can carry the supplier who set them off.
  for (const a of audits) if (TEAM_ONLY_ACTIONS.has(a.action) && a.actor_user_id) out.add(a.actor_user_id);
  return out;
}
const BRANCH_ACCEPTED = 'vendor_branch_accepted';
const TEAM_ONLY_ACTIONS: ReadonlySet<string> = new Set(['vendor_tier_set', 'vendor_sku_comp_issued', BRANCH_ACCEPTED]);

// ── (1) Paid orders ─────────────────────────────────────────────────────────

function checkOrders(r: PaidAccessRows): PaidAccessFinding[] | null {
  const { orders, payments, maya, apple, redemptions, ledger, comps, internalUsers, teamUsers } = r;
  if (!orders || !payments || !maya || !apple || !redemptions || !ledger || !comps || !internalUsers || !teamUsers) return null;

  const internal = new Set(internalUsers);
  const team = new Set(teamUsers);
  const paymentsOf = groupBy(payments, (p) => p.order_id);
  const redemptionOf = new Map(redemptions.map((x) => [x.order_id, x]));
  const compOf = new Map(comps.map((c) => [c.grant_id, c]));
  const mayaSaidPaid = new Set(maya.filter((m) => m.payment_id && m.maya_payment_id && m.verified_at).map((m) => m.payment_id));
  const appleOf = new Map(apple.filter((a) => a.transaction_id).map((a) => [a.transaction_id, a]));
  // An admin's approval outlives the admin's job and account: the ledger row for this payment still says so.
  const adminApproved = new Set(
    ledger.filter((l) => l.event_type === 'payment_approved' && l.actor_role === 'admin').map((l) => l.payment_id),
  );
  const freeOrders = new Set(
    ledger
      .filter((l) => l.event_type === 'service_activated' && FREE_LEDGER_KINDS.has(String(l.metadata?.kind ?? '')))
      .map((l) => l.order_id),
  );

  const confirmed = (p: WatchPayment): boolean => {
    if ((p.reviewed_by_user_id && team.has(p.reviewed_by_user_id)) || adminApproved.has(p.payment_id)) return true;
    if (p.channel === MAYA_CHANNEL) return mayaSaidPaid.has(p.payment_id);
    if (p.channel === APP_STORE_CHANNEL_KEY) {
      const tx = p.reference_number ? appleOf.get(p.reference_number) : undefined;
      // A test purchase moves no money; it only ever unlocks for an internal account, and those are skipped above.
      return Boolean(tx?.verified_at && !tx.revoked_at && tx.environment !== 'Sandbox');
    }
    return false;
  };

  const out: PaidAccessFinding[] = [];
  for (const o of orders) {
    if (o.user_id && internal.has(o.user_id)) continue;
    const base = {
      key: `orders:${o.order_id}`,
      part: 'orders' as const,
      subject: orderSubjectOf(o),
      what: o.description?.trim() || o.service_key || 'Unnamed item',
    };
    const owedPhp = owedOnOrder(o);
    const matched = paymentsOf.get(o.order_id) ?? [];
    const good = matched.filter(confirmed);

    const discount = num(o.voucher_discount_centavos);
    const redemption = redemptionOf.get(o.order_id);
    if (discount > 0 && num(redemption?.discount_centavos_applied) < discount) {
      out.push({
        ...base,
        kind: 'discount_no_record',
        why: redemption
          ? 'The discount on this order is bigger than the one its code gave.'
          : 'This order has a discount, but no discount code was used on it.',
      });
      continue;
    }

    if (owedPhp <= 0) {
      const grant = o.comp_grant_id ? compOf.get(o.comp_grant_id) : undefined;
      const free =
        o.trial === true ||
        Boolean(grant && !grant.revoked_at) ||
        o.payment_method_key === 'grandfathered' ||
        freeOrders.has(o.order_id) ||
        good.length > 0;
      if (!free) {
        out.push({ ...base, kind: 'no_source', why: 'Marked paid at no cost, with no code, trial, gift or approval behind it.' });
      }
      continue;
    }

    const confirmedPhp = good.reduce((sum, p) => sum + num(p.amount_php), 0);
    if (orderReconciledToPaid({ matchedTotalPhp: confirmedPhp, owedPhp })) continue;
    const allPhp = matched.reduce((sum, p) => sum + num(p.amount_php), 0);
    const money = { owedPhp, confirmedPhp };
    if (good.length < matched.length && orderReconciledToPaid({ matchedTotalPhp: allPhp, owedPhp })) {
      out.push({ ...base, kind: 'unconfirmed_payment', money, why: 'A payment is marked confirmed, but nobody on the team, Maya or Apple confirmed it.' });
    } else if (matched.length === 0) {
      out.push({ ...base, kind: 'no_source', money, why: 'Marked paid, but it has no confirmed payment.' });
    } else {
      out.push({ ...base, kind: 'short_paid', money, why: 'Marked paid, but its confirmed payments come to less than it owed.' });
    }
  }
  return out;
}

// ── (2) Setnayan AI on an event ─────────────────────────────────────────────

const AI_SKU = 'SETNAYAN_AI';

/** Event ids an order already explains, so only the rest are asked about one by one. */
export function aiEventsExplainedByOrders(orders: readonly WatchOrder[], aiBundles: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const o of orders) {
    if (!o.event_id || !o.service_key) continue;
    if (o.service_key === AI_SKU || aiBundles.includes(o.service_key) || planOrderCarriesSetnayanAi(o.service_key, o.created_at)) {
      out.add(o.event_id);
    }
  }
  return out;
}

/** Does the entitlement function's answer explain Setnayan AI by itself (a comp, a gift, the host's account, a basket)? */
export function factsExplainSetnayanAi(facts: {
  compSkus: readonly string[];
  hostInternal: boolean;
  founderSeat: boolean;
  basket: readonly { serviceCode: string; status: string }[];
}): boolean {
  if (facts.hostInternal || facts.founderSeat) return true;
  // A supplier's gift of any event plan switches the AI on, Event Plus included.
  const carries = [AI_SKU, ...AI_PLAN_SKUS, ...AI_PLAN_SKUS_BEFORE_RECUT];
  if (facts.compSkus.some((s) => carries.includes(s))) return true;
  return facts.basket.some(
    (b) => (b.status === 'paid' || b.status === 'fulfilled') && (b.serviceCode === AI_SKU || AI_PLAN_SKUS.includes(b.serviceCode)),
  );
}

function checkAi(r: PaidAccessRows): { findings: PaidAccessFinding[]; whole: boolean } | null {
  if (!r.aiEvents || !r.orders) return null;
  const explained = aiEventsExplainedByOrders(r.orders, r.aiBundles);
  const findings: PaidAccessFinding[] = [];
  let whole = true;
  for (const e of r.aiEvents) {
    if (explained.has(e.event_id)) continue;
    const answer = r.aiAnswers.get(e.event_id) ?? null;
    if (answer === null) whole = false;
    if (answer !== false) continue;
    findings.push({
      key: `ai:${e.event_id}`,
      part: 'ai',
      kind: 'no_source',
      subject: { type: 'event', publicId: e.public_id, name: e.display_name?.trim() || 'Unnamed event' },
      what: 'Setnayan AI',
      why: 'It is on, with no paid order, gift or free grant behind it.',
    });
  }
  return { findings, whole };
}

// ── (3) Supplier plans ──────────────────────────────────────────────────────

/** `end`: when this source stops (null = no end); `loose`: the source is real but its end moved for a recorded reason. */
type PlanSource = { tier: string; end: number | null; loose?: boolean };

const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

function checkPlans(r: PaidAccessRows, nowMs: number): PaidAccessFinding[] | null {
  const { shops, subscriptions, applePlans, planGifts, planAudits, invitedShops, internalUsers, orders, teamUsers, ledger } = r;
  if (!shops || !subscriptions || !applePlans || !planGifts || !planAudits || !invitedShops || !internalUsers || !orders) return null;
  if (!teamUsers || !ledger) return null;

  const internal = new Set(internalUsers);
  const team = everOnTeam(teamUsers, ledger, planAudits);
  const invited = new Set(invitedShops);
  const subsOf = groupBy(subscriptions, (s) => s.vendor_id);
  const applePlansOf = groupBy(applePlans, (a) => a.vendor_profile_id);
  const giftsOf = groupBy(planGifts, (g) => g.vendor_profile_id);
  const auditsOf = groupBy(planAudits, (a) => a.target_id);
  const orderedPurchases = new Set(orders.map((o) => (o.service_key ? purchaseIdFromVendorSubscriptionServiceKey(o.service_key) : null)));

  const out: PaidAccessFinding[] = [];
  for (const s of shops) {
    const tier = s.tier_state ?? '';
    if (FREE_TIERS.has(tier)) continue;
    const ends = at(s.tier_expires_at);
    if (s.tier_expires_at && (ends ?? 0) <= nowMs) continue;
    if (s.user_id && internal.has(s.user_id)) continue;

    const sources: PlanSource[] = [];
    const apple = applePlansOf.get(s.vendor_profile_id) ?? [];
    for (const sub of subsOf.get(s.vendor_profile_id) ?? []) {
      const byApple = apple.some((a) => a.original_transaction_id === sub.app_store_original_transaction_id);
      const byCredit = num(sub.amount_php) <= 0 && num(sub.credit_applied_php) > 0;
      if (!(byApple || byCredit || (sub.reviewed_by && team.has(sub.reviewed_by)) || orderedPurchases.has(sub.purchase_id)) || !sub.tier) continue;
      sources.push({ tier: sub.tier, end: at(sub.expires_at), loose: !sub.expires_at });
    }
    for (const a of apple) {
      if (a.tier) sources.push({ tier: a.tier, end: Math.max(at(a.expires_at) ?? 0, at(a.grace_period_expires_at) ?? 0) });
    }
    for (const g of giftsOf.get(s.vendor_profile_id) ?? []) {
      if (!g.plan_starts_at) continue;
      if (g.plan_tier) sources.push({ tier: g.plan_tier, end: at(g.plan_ends_at) });
      // The plan the gift paused comes back with the days it had left, so its own record's end no longer fits.
      if (g.return_tier) sources.push({ tier: g.return_tier, end: null, loose: true });
    }
    for (const a of auditsOf.get(s.vendor_profile_id) ?? []) {
      const m = a.metadata ?? {};
      const to = text(m.to_tier);
      if (to) sources.push({ tier: to, end: at(text(m.to_expires_at)), loose: !('to_expires_at' in m) });
      // A plan held while the shop's papers lapsed resumes with its remaining days.
      const held = text(m.held_tier);
      if (held) sources.push({ tier: held, end: null, loose: true });
    }
    // An invited supplier's pre-made shop hands its plan over and is deleted; the admin's record still names the old one.
    if (invited.has(s.vendor_profile_id)) {
      for (const a of planAudits) {
        if (text(a.metadata?.to_tier) === tier && at(text(a.metadata?.to_expires_at)) === ends) sources.push({ tier, end: ends });
      }
    }

    const mine = sources.filter((x) => x.tier === tier);
    const base = {
      key: `plans:${s.vendor_profile_id}`,
      part: 'plans' as const,
      subject: shopSubjectOf(s),
      what: `Supplier ${TIER_WORDS[tier] ?? tier} plan`,
    };
    if (mine.length === 0) {
      out.push({ ...base, kind: 'no_source', why: 'It is on, with no payment, gift or team decision behind it.' });
    } else if (!mine.some((x) => x.loose || x.end === null || (ends !== null && ends <= x.end + END_SLACK_MS))) {
      out.push({
        ...base,
        kind: 'runs_past',
        why: ends === null ? 'It has no end date, but everything behind it does.' : 'It runs past the last day anything behind it covers.',
      });
    }
  }
  return out;
}

// ── (4) Supplier add-ons with an end date ───────────────────────────────────

type AddOn = {
  id: string;
  what: string;
  keys: readonly string[];
  badgeChoice: string | null;
  end: (s: WatchShop, tools: ReadonlyMap<string, string | null>) => string | null;
  trialUsedAt: (s: WatchShop) => string | null;
};

const ADD_ONS: readonly AddOn[] = [
  {
    id: 'ai',
    what: 'AI assistant add-on',
    keys: [VENDOR_AI_ADDON_SKU_CODE, VENDOR_AI_ADVANCED_SKU_CODE],
    badgeChoice: 'ai_chatbot',
    end: (s) => s.ai_addon_expires_at,
    trialUsedAt: (s) => s.ai_addon_trial_used_at,
  },
  {
    id: 'booth',
    what: '3D Booth add-on',
    keys: [VENDOR_3D_BOOTH_SKU_CODE],
    badgeChoice: '3d_booth',
    end: (s) => s.booth_addon_expires_at,
    trialUsedAt: (s) => s.booth_addon_trial_used_at,
  },
  {
    id: 'challenge',
    what: 'Papic Challenges add-on',
    keys: [VENDOR_PHOTO_CHALLENGE_SKU_CODE],
    badgeChoice: 'photo_challenge',
    end: (s) => s.papic_challenge_expires_at,
    trialUsedAt: () => null,
  },
  {
    id: 'tools',
    what: 'Specialized tools',
    keys: SPECIALIZED_TOOLS_SKU_CODES,
    badgeChoice: null,
    end: (s, tools) => tools.get(s.vendor_profile_id) ?? null,
    trialUsedAt: () => null,
  },
];

function checkAddOns(r: PaidAccessRows, nowMs: number): PaidAccessFinding[] | null {
  const { shops, orders, payments, comps, badgeUpgrades, tools, planAudits, internalUsers } = r;
  if (!shops || !orders || !payments || !comps || !badgeUpgrades || !tools || !planAudits || !internalUsers) return null;

  const internal = new Set(internalUsers);
  const ordersOf = groupBy(orders, (o) => o.vendor_profile_id);
  const paymentsOf = groupBy(payments, (p) => p.order_id);
  const upgradesOf = groupBy(badgeUpgrades, (b) => b.vendor_profile_id);
  const compsOf = groupBy(comps, (c) => c.vendor_profile_id);
  const auditsOf = groupBy(planAudits, (a) => a.target_id);
  const toolsEnd = new Map(tools.map((t) => [t.vendor_profile_id, t.unlock_expires_at]));

  const out: PaidAccessFinding[] = [];
  for (const s of shops) {
    if (s.user_id && internal.has(s.user_id)) continue;
    for (const a of ADD_ONS) {
      const iso = a.end(s, toolsEnd);
      if (!live(iso, nowMs)) continue;

      const cycles: { startMs: number; days: number }[] = [];
      for (const o of ordersOf.get(s.vendor_profile_id) ?? []) {
        if (!o.service_key || !a.keys.includes(o.service_key)) continue;
        // The cycle starts when the payment was confirmed, which can be days after the order was made.
        const startMs = Math.max(at(o.created_at) ?? 0, ...(paymentsOf.get(o.order_id) ?? []).map((p) => at(p.reviewed_at) ?? 0));
        cycles.push({ startMs, days: o.service_key === SPECIALIZED_TOOLS_ANNUAL_SKU_CODE ? YEAR_CEILING_DAYS : CYCLE_CEILING_DAYS });
      }
      const trial = at(a.trialUsedAt(s));
      if (trial !== null) cycles.push({ startMs: trial, days: CYCLE_CEILING_DAYS });
      for (const b of upgradesOf.get(s.vendor_profile_id) ?? []) {
        const startMs = at(b.started_at);
        if (startMs !== null && b.started_choice === a.badgeChoice) cycles.push({ startMs, days: b.started_period_days ?? CYCLE_CEILING_DAYS });
      }
      // A comp records the end it wrote; the audit row stands in when the comp's own row did not save.
      const compEnds: number[] = [];
      let openComp = false;
      for (const c of compsOf.get(s.vendor_profile_id) ?? []) {
        const covers = c.scope === 'all_services' || (c.scoped_skus ?? []).some((k) => a.keys.includes(k));
        if (!covers || c.revoked_at) continue;
        const end = at(c.expiry);
        if (end === null) openComp = true;
        else compEnds.push(end);
      }
      for (const x of auditsOf.get(s.vendor_profile_id) ?? []) {
        const sku = text(x.metadata?.sku);
        const end = at(text(x.metadata?.to_expires_at));
        if (sku && a.keys.includes(sku) && end !== null) compEnds.push(end);
      }
      if (openComp) continue;

      const base = { key: `addons:${a.id}:${s.vendor_profile_id}`, part: 'addons' as const, subject: shopSubjectOf(s), what: a.what };
      if (cycles.length === 0 && compEnds.length === 0) {
        out.push({ ...base, kind: 'no_source', why: 'It is on, with no payment, free cycle or gift behind it.' });
        continue;
      }
      // A comp's end already holds every cycle before it, and a later cycle stacks on top of it.
      const lastComp = Math.max(0, ...compEnds);
      const stacked = furthestEnd(cycles) ?? 0;
      const cover = lastComp > 0 ? Math.max(stacked, lastComp + cycles.reduce((d, c) => d + c.days, 0) * DAY_MS) : stacked;
      if ((at(iso) ?? 0) > cover + END_SLACK_MS) {
        out.push({ ...base, kind: 'runs_past', why: 'It runs past the last day anything behind it covers.' });
      }
    }
  }
  return out;
}

// ── (5) Extra seats, places and branches ────────────────────────────────────

const EXTRA_OF: Readonly<Record<CountAddOnKind, { read: (s: WatchShop) => number | null; what: string }>> = {
  category: { read: (s) => s.extra_parent_categories, what: 'Extra categories' },
  service_card: { read: (s) => s.extra_services_per_leaf, what: 'Extra service cards' },
  waitlist: { read: (s) => s.extra_waitlist_acceptances, what: 'Extra wait list places' },
  booking_per_date: { read: (s) => s.extra_bookings_per_date, what: 'Extra bookings per date' },
};

function checkExtras(r: PaidAccessRows): PaidAccessFinding[] | null {
  const { shops, orders, branches, internalUsers, teamUsers, ledger, planAudits } = r;
  if (!shops || !orders || !branches || !internalUsers || !teamUsers || !ledger || !planAudits) return null;
  const team = everOnTeam(teamUsers, ledger, planAudits);
  const acceptedOnRecord = new Set(planAudits.filter((a) => a.action === BRANCH_ACCEPTED).map((a) => a.target_id));
  const internal = new Set(internalUsers);
  const boughtByKey = new Map<string, number>();
  const paidBranches = new Set<string>();
  for (const o of orders) {
    if (!o.service_key) continue;
    boughtByKey.set(o.service_key, (boughtByKey.get(o.service_key) ?? 0) + 1);
    const branch = branchIdFromServiceKey(o.service_key);
    if (branch) paidBranches.add(branch);
  }

  const out: PaidAccessFinding[] = [];
  const shopOf = new Map(shops.map((s) => [s.vendor_profile_id, s]));
  for (const s of shops) {
    if (s.user_id && internal.has(s.user_id)) continue;
    const extras = [
      { id: 'seat', what: 'Extra team seats', on: s.extra_agent_seats, key: seatServiceKey(s.vendor_profile_id) },
      ...COUNT_ADDON_KINDS.map((k) => ({
        id: k as string,
        what: EXTRA_OF[k].what,
        on: EXTRA_OF[k].read(s),
        key: countAddOnServiceKey(k, s.vendor_profile_id),
      })),
    ];
    for (const x of extras) {
      const on = x.on ?? 0;
      const bought = boughtByKey.get(x.key) ?? 0;
      if (on <= bought) continue;
      out.push({
        key: `extras:${x.id}:${s.vendor_profile_id}`,
        part: 'extras',
        kind: 'no_source',
        subject: shopSubjectOf(s),
        what: x.what,
        why: `${on} on, ${bought} paid for.`,
      });
    }
  }
  for (const b of branches) {
    // A demo shop is not in `shops`; its branches are nobody's money.
    const s = b.parent_vendor_profile_id ? shopOf.get(b.parent_vendor_profile_id) : undefined;
    if (!s || (s.user_id && internal.has(s.user_id))) continue;
    if (paidBranches.has(b.branch_id) || (b.review_state === 'accepted' && ((b.reviewed_by && team.has(b.reviewed_by)) || acceptedOnRecord.has(b.branch_id)))) continue;
    out.push({
      key: `extras:branch:${b.branch_id}`,
      part: 'extras',
      kind: 'no_source',
      subject: shopSubjectOf(s),
      what: `Branch${b.branch_label?.trim() ? ` · ${b.branch_label.trim()}` : ''}`,
      why: 'It is on, but nobody paid for it or accepted it.',
    });
  }
  return out;
}

// ── (6) Photo credits ───────────────────────────────────────────────────────

/** The credit sources that say an order or a supplier's gift is behind them. The rest name themselves. */
export const BACKED_GRANT_SOURCES: readonly string[] = ['topup_order', 'camera_grant', 'plan_included', 'shop_gift'];

/**
 * What an order's own record says it gave. Every credit hook writes the number it granted onto the order's ledger, so
 * this still fits after the catalogue changes; the catalogue answers only for an order whose ledger line did not save.
 * One order can hold several products (a basket), so the highest number per product is added up; a refund and a second
 * approval write the same product twice, which counts once.
 */
function recordedCredits(rows: readonly WatchLedgerRow[], field: string, keep: (m: Record<string, unknown>) => boolean = () => true): number | null {
  const byProduct = new Map<string, number>();
  for (const l of rows) {
    const m = l.metadata;
    const n = m?.[field];
    if (l.event_type !== 'service_activated' || !m || typeof n !== 'number' || !keep(m)) continue;
    const product = text(m.service_key) ?? '';
    byProduct.set(product, Math.max(byProduct.get(product) ?? 0, n));
  }
  return byProduct.size === 0 ? null : [...byProduct.values()].reduce((a, b) => a + b, 0);
}
/** The larger of what the record and the catalogue say. `null` = neither says anything. */
const mostOf = (...ns: (number | null | undefined)[]): number | null => {
  const known = ns.filter((n): n is number => typeof n === 'number');
  return known.length === 0 ? null : Math.max(...known);
};
const creditsByCode = (rows: readonly WatchCreditPrice[]): Map<string, number | null> => new Map(rows.map((x) => [x.service_code, x.credits]));

/** Was this order for that event? The order says; an order whose event was cleared is answered by its ledger. */
function orderWasFor(o: WatchOrder, ledgerRows: readonly WatchLedgerRow[], eventId: string): boolean {
  if (o.event_id) return o.event_id === eventId;
  return ledgerRows.some((l) => l.metadata?.event_id === eventId);
}
const tooMany = (held: number, gave: number | null): string =>
  gave === null ? 'Nothing on its order says it gave photo credits.' : `${formatCount(held)} added, but its order gave ${formatCount(gave)}.`;

function checkCredits(r: PaidAccessRows, eventNames: ReadonlyMap<string, WatchEvent>): PaidAccessFinding[] | null {
  const { photoGrants, orders, giftGrantIds, ledger, cameraOrders, packCredits, planCredits } = r;
  if (!photoGrants || !orders || !giftGrantIds || !ledger || !cameraOrders || !packCredits || !planCredits) return null;
  const orderOf = new Map(orders.map((o) => [o.order_id, o]));
  const ledgerOf = groupBy(ledger, (l) => l.order_id);
  const camerasOf = groupBy(cameraOrders, (c) => c.order_id);
  const packs = creditsByCode(packCredits);
  const plans = creditsByCode(planCredits);
  const gifted = new Set(giftGrantIds);

  const out: PaidAccessFinding[] = [];
  const flag = (g: WatchPhotoGrant, kind: PaidAccessFinding['kind'], why: string) => {
    const e = g.event_id ? eventNames.get(g.event_id) : undefined;
    out.push({
      key: `credits:${g.grant_id}`,
      part: 'credits',
      kind,
      subject: { type: 'event', publicId: e?.public_id ?? null, name: e ? e.display_name?.trim() || 'Unnamed event' : 'Event (couldn’t read its name)' },
      what: 'Photo credits',
      why,
    });
  };

  const bought = new Map<string, WatchPhotoGrant[]>();
  for (const g of photoGrants) {
    if (!BACKED_GRANT_SOURCES.includes(g.source) || (g.points ?? 0) <= 0 || gifted.has(g.grant_id)) continue;
    const o = g.order_id ? orderOf.get(g.order_id) : undefined;
    if (!o) {
      flag(g, 'no_source', g.order_id ? 'Added by an order that is not paid.' : 'Added as bought or gifted, with no order or gift behind them.');
    } else if (!g.event_id || !orderWasFor(o, ledgerOf.get(o.order_id) ?? [], g.event_id)) {
      flag(g, 'wrong_place', 'The order behind them was for a different event.');
    } else {
      const k = `${o.order_id}:${g.source}`;
      bought.set(k, [...(bought.get(k) ?? []), g]);
    }
  }
  for (const grants of bought.values()) {
    const [first] = grants;
    const o = orderOf.get(first?.order_id ?? '');
    if (!first || !o) continue;
    const lines = ledgerOf.get(o.order_id) ?? [];
    // An event plan's line also says whether it carried Setnayan AI; a credit pack's never does.
    const isPlanLine = (m: Record<string, unknown>) => 'setnayan_ai' in m;
    const key = o.service_key ?? '';
    let gave: number | null = null;
    if (first.source === 'topup_order') {
      gave = mostOf(recordedCredits(lines, 'points_granted', (m) => !isPlanLine(m)), packs.get(key));
    } else if (first.source === 'plan_included') {
      gave = mostOf(recordedCredits(lines, 'points_granted', isPlanLine), plans.get(key));
    } else if (first.source === 'camera_grant') {
      const cameras = camerasOf.get(o.order_id);
      // The oldest camera orders kept no number, only that cameras were filled: their amount cannot be judged.
      if (!cameras && lines.some((l) => l.metadata?.kind === 'papic_camera_grant')) continue;
      if (cameras) gave = cameras.reduce((sum, c) => sum + (c.points ?? 0), 0);
    }
    const held = grants.reduce((sum, g) => sum + (g.points ?? 0), 0);
    if (gave !== null && held <= gave) continue;
    flag(grants.reduce((a, b) => ((b.points ?? 0) > (a.points ?? 0) ? b : a)), 'too_many', tooMany(held, gave));
  }
  return out;
}

// ── (7) Photo credits a supplier holds ──────────────────────────────────────

/** Sources and kinds that say an order or a booking is behind them. The rest name themselves. */
export const BACKED_WALLET_KINDS: readonly string[] = ['pack_order', 'reversal'];
export const BACKED_SHOP_EVENT_SOURCES: readonly string[] = ['booking_fee', 'pack_order', 'launch_offer'];

function checkWallets(r: PaidAccessRows): PaidAccessFinding[] | null {
  const { walletEntries, shopEventCredits, feeCharges, orders, ledger, packCredits, shops, internalUsers } = r;
  if (!walletEntries || !shopEventCredits || !feeCharges || !orders || !ledger || !packCredits || !shops || !internalUsers) return null;
  const internal = new Set(internalUsers);
  // A demo shop is not in `shops`; its credits are nobody's money.
  const shopOf = new Map(shops.filter((s) => !(s.user_id && internal.has(s.user_id))).map((s) => [s.vendor_profile_id, s]));
  const orderOf = new Map(orders.map((o) => [o.order_id, o]));
  const ledgerOf = groupBy(ledger, (l) => l.order_id);
  const chargeOf = new Map(feeCharges.map((c) => [c.charge_id, c]));
  const packs = creditsByCode(packCredits);

  const out: PaidAccessFinding[] = [];
  const flag = (s: WatchShop, id: string, what: string, kind: PaidAccessFinding['kind'], why: string) =>
    out.push({ key: `wallets:${id}`, part: 'wallets', kind, subject: shopSubjectOf(s), what, why });
  const NOT_PAID = 'Added by an order that is not paid.';
  const NO_ORDER = 'Added as bought, with no order behind them.';
  const OTHER_SHOP = 'The order behind them was another supplier’s.';

  // A refunded pack leaves its row and writes the same number back out.
  const takenBack = new Set(walletEntries.filter((w) => w.kind === 'reversal').map((w) => w.order_id));
  for (const w of walletEntries) {
    const s = shopOf.get(w.vendor_profile_id);
    const held = w.delta ?? 0;
    if (!s || w.kind !== 'pack_order' || held <= 0 || (w.order_id && takenBack.has(w.order_id))) continue;
    const what = 'Credits in the shop’s wallet';
    const o = w.order_id ? orderOf.get(w.order_id) : undefined;
    if (!o) {
      flag(s, w.entry_id, what, 'no_source', w.order_id ? NOT_PAID : NO_ORDER);
      continue;
    }
    if (o.vendor_profile_id !== w.vendor_profile_id) {
      flag(s, w.entry_id, what, 'wrong_place', OTHER_SHOP);
      continue;
    }
    const code = shopPapicPackCodeOf(o.service_key);
    const gave = mostOf(
      recordedCredits(ledgerOf.get(o.order_id) ?? [], 'shop_papic_wallet_credits_granted'),
      o.service_key === VENDOR_PAPIC_PORTFOLIO_PACK_SKU_CODE ? VENDOR_PAPIC_PORTFOLIO_PACK_CREDITS : null,
      code ? packs.get(code) : null,
    );
    if (gave === null || held > gave) flag(s, w.entry_id, what, 'too_many', tooMany(held, gave));
  }

  for (const g of shopEventCredits) {
    const s = shopOf.get(g.vendor_profile_id);
    const held = g.credits ?? 0;
    if (!s || held <= 0 || !BACKED_SHOP_EVENT_SOURCES.includes(g.source)) continue;
    const what = 'Credits for one event';
    if (g.source === 'launch_offer') {
      // The offer's size is one setting that can change and is not kept with the booking, so only the booking is judged.
      const c = g.booking_fee_charge_id ? chargeOf.get(g.booking_fee_charge_id) : undefined;
      if (!c) flag(s, g.grant_id, what, 'no_source', 'Added by the launch offer, with no booking behind them.');
      else if (c.vendor_profile_id !== g.vendor_profile_id || (c.event_id && c.event_id !== g.event_id)) {
        flag(s, g.grant_id, what, 'wrong_place', 'The booking behind them was another supplier’s or another event’s.');
      }
      continue;
    }
    const o = g.order_id ? orderOf.get(g.order_id) : undefined;
    if (!o) {
      flag(s, g.grant_id, what, 'no_source', g.order_id ? NOT_PAID : NO_ORDER);
      continue;
    }
    const lines = ledgerOf.get(o.order_id) ?? [];
    // A booking fee's credits are sized and placed by its bill, not by the order that paid it.
    const bill =
      g.source === 'booking_fee' && o.service_key?.startsWith(BOOKING_FEE_LOCK_SERVICE_PREFIX)
        ? chargeOf.get(o.service_key.slice(BOOKING_FEE_LOCK_SERVICE_PREFIX.length))
        : undefined;
    if ((bill?.vendor_profile_id ?? o.vendor_profile_id) !== g.vendor_profile_id) {
      flag(s, g.grant_id, what, 'wrong_place', OTHER_SHOP);
      continue;
    }
    if (g.event_id && !(bill?.event_id ? bill.event_id === g.event_id : orderWasFor(o, lines, g.event_id))) {
      flag(s, g.grant_id, what, 'wrong_place', 'The order behind them was for a different event.');
      continue;
    }
    const gave = mostOf(
      recordedCredits(lines, 'vendor_papic_credits_granted', (m) => m.source === g.source),
      bill?.status === 'paid' ? vendorPortfolioCreditsForFee(Math.floor(num(bill.amount_charged_centavos) / 100)) : null,
      g.source === 'pack_order' && o.service_key === VENDOR_PAPIC_PORTFOLIO_PACK_SKU_CODE ? VENDOR_PAPIC_PORTFOLIO_PACK_CREDITS : null,
    );
    if (gave === null || held > gave) flag(s, g.grant_id, what, 'too_many', tooMany(held, gave));
  }
  return out;
}

// ── The whole check ─────────────────────────────────────────────────────────

export function judgePaidAccess(
  rows: PaidAccessRows,
  nowMs: number,
  eventNames: ReadonlyMap<string, WatchEvent> = new Map(),
): PaidAccessReport {
  const ai = checkAi(rows);
  const parts: Record<PaidAccessPart, PaidAccessFinding[] | null> = {
    orders: checkOrders(rows),
    ai: ai?.findings ?? null,
    plans: checkPlans(rows, nowMs),
    addons: checkAddOns(rows, nowMs),
    extras: checkExtras(rows),
    credits: checkCredits(rows, eventNames),
    wallets: checkWallets(rows),
  };
  return {
    findings: PAID_ACCESS_PARTS.flatMap((p) => parts[p] ?? []),
    unchecked: PAID_ACCESS_PARTS.filter((p) => parts[p] === null || (p === 'ai' && ai !== null && !ai.whole)),
  };
}

/** The number a badge may show: every finding, or `null` ("—") when any part could not be checked. Never a partial 0. */
export function paidAccessCount(report: PaidAccessReport | null): number | null {
  if (!report || report.unchecked.length > 0) return null;
  return report.findings.length;
}
