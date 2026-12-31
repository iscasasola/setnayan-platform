import type { ReactNode } from 'react';
import Link from 'next/link';
import { routes } from '@/lib/routes';
import { redirect } from 'next/navigation';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { endedPlanReadsFree, tierHasLapsed } from '@/lib/vendor-tier-lapse';
import { createClient } from '@/lib/supabase/server';
import { payPath } from '@/lib/pay-path';
import { isBookingFeeEnabled } from '@/lib/booking-fee-gate';
import { countDueVendorFeeOrders } from '@/lib/vendor-booking-fees.server';
import { VENDOR_BOOKING_FEES_PATH } from '@/lib/vendor-booking-fees';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { fetchV2VendorCatalogRead } from '@/lib/v2-catalog';
import { planGiftOf, giftEndsSoon, giftPlanLine, giftEndedLine, portfolioPlanRowLine } from '@/lib/plan-gift';
import { dayAfterWords, offerDayWords, offerFromInvite } from '@/lib/personal-invite-offer';
import { readClaimedTeamInvite } from '@/lib/vendor-invites';
import {
  TIER_CAPS,
  asVendorTier,
  canBuyExtraSeats,
  holdsBoughtExtras,
  type VendorTier,
} from '@/lib/vendor-tier-caps';
import { fetchVendorAiAddonState, isVendorAiAddonActive } from '@/lib/vendor-addon-pricing';
import { fetchDeepSearchRunsPerMonth } from '@/lib/vendor-deep-search-addon';
import { deepSearchAllowanceWords } from '@/lib/deep-search-findings';
import { SEAT_SKU_CODE } from '@/lib/vendor-seats';
import { BRANCH_SKU_CODE } from '@/lib/vendor-branches';
import { PlanSheet, type PlanPick, type SheetPlan } from './plan-sheet';
import { supplierPlanTier } from '@/lib/supplier-plan-offer';
import { changeKind, payToday, planChanges, planDirection, planRowLine, sheetPlans } from '@/lib/plan-sheet';
import { papersProgress } from '@/lib/locks';
import { REQUIRED_DOC_COUNT, countCompleteRequiredSlots, fetchLatestApplication, type DocUploadMap } from '@/lib/vendor-verification';
import { getIapGate } from '@/lib/request-platform';
import { planRenewal } from '@/lib/plan-renewal-words';
import { PlanRows } from './plan-rows';
import { ReadFailedNote } from '../../_components/set-two/read-failed';
import { logQueryError } from '@/lib/supabase/error-detect';
import { startSubscriptionPurchase } from '../actions';
import { PlanChangeNotice } from './plan-change-notice';
import { COUNT_ADDON_KINDS, COUNT_ADDONS, fetchAddOnExtras } from '@/lib/vendor-ultra-addons';
import { PLAN_PERIOD, monthlyTermIsTooShort, termTooShortMessage } from '@/lib/vendor-plan-change-words';
import { formatPhp } from '@/lib/php';
import { createAdminClient } from '@/lib/supabase/admin';
import { downgradeFit } from '@/lib/downgrade-limits';
import { readDowngradeFacts, storageAllowanceBytes } from '@/lib/downgrade-limits.server';
import { readStorageBreakdown } from '@/lib/supplier-storage.server';
import { resolveBookingFeeStanding } from '@/lib/booking-fee-disclosure.server';
import type { BookingFeeStanding } from '@/lib/booking-fee-disclosure';
import { planWord } from '@/lib/vendor-plan-change-words';
import { CapizLight } from '@/app/_components/signature/capiz-light';
import { bookingFeeRow, planGivesLines, planPickLine } from '@/lib/vendor-plan-rows';
import { fetchShopPapicPacks } from '@/lib/vendor-papic-grants';
import { isVendorFeatureGateEnabled } from '@/lib/vendor-feature-gate';
import { ShopNotice } from '../../_components/kit';
import { readAppleShopPlan } from '@/lib/iap/supplier-subscription.server';


/**
 * /vendor-dashboard/subscription — the vendor Plan hub. Self-serve Pro /
 * Enterprise upgrade.
 *
 * Apply-then-pay: the vendor picks a plan + cycle, starts it
 * (create_vendor_subscription), pays our BDO / GCash account with the reference
 * code, and an admin confirms at /admin/subscriptions — which activates the
 * tier.
 *
 * ⚠ THE TOKEN HALF IS GONE (2026-08-07). This page was the unified "Plan &
 * tokens" hub: a wallet panel, a standalone top-up path, and a pack you could
 * fold into the same order. All retired under the owner's 2026-07-21 lock —
 * "token can retire, there should be nothing that needs token anymore". Prod
 * never saw a pack bought or a token spent.
 *
 * PRICING is DB-DRIVEN: the subscription SKUs come from
 * vendor_billing_catalog. The cards show the catalog price; the form posts only
 * sku_code; the RPC re-reads authoritative prices. Cap copy comes from the
 * TIER_CAPS matrix in code (the capability source).
 *
 * Current tier + renewal date are read via a soft-probe (tier_state /
 * tier_expires_at are not in FULL_VENDOR_PROFILE_SELECT).
 */


const NUMBER = new Intl.NumberFormat('en-PH');

/**
 * 📅 RW-30 (walk 13 Nov 2026): ONE date phrasing on this page — "12 Dec 2026", the gift's own words (`offerDayWords`),
 * of the MANILA day. It printed "Dec 11, 2026" (US order, the server's UTC day) beside the gift's "12 Dec 2026" for the
 * same moment: a plan that ends at 00:24 on 12 Dec in Manila is still 11 Dec in UTC.
 */
export function fmtDate(s: string) {
  const ms = Date.parse(s);
  if (!Number.isFinite(ms)) return s;
  const manilaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  return offerDayWords(manilaDay);
}

export type PlanSearch = {
    ordered?: string;
    error?: string;
    cycle?: string;
    /** A plan change that cost nothing -- the shop's own credit covered it. */
    applied?: string;
    /** A scheduled change was called off. */
    kept?: string;
    /** W1-B21: the plan picked on /for-suppliers (`plus` · `pro` · `ultra`, `parseSupplierPlan`) — its row opens. */
    plan?: string;
};

// Self-serve subscription tiers. All three paid tiers (Solo · Pro · Enterprise)
// are buyable — create_vendor_subscription maps solo_/pro_/enterprise_ SKUs to
// their tier and mints an apply-then-pay order. Monthly only since owner
// 2026-11-22 ("no yearly for any supplier subscription"; migration 20271360321657).
type PaidTier = Extract<VendorTier, 'solo' | 'pro' | 'enterprise'>;

const PAID_TIERS: PaidTier[] = ['solo', 'pro', 'enterprise'];


function skuFor(tier: PaidTier): string {
  return `${tier}_vendor_monthly`;
}

/**
 * 🏪 THE PLAN SCREEN, ONE DRAWING FOR TWO SEATS (2026-10-31, DECISION_LOG "SHOP ⚙ — WHAT A SUPPLIER SETS ONCE"): the
 * Plan page (`/vendor-dashboard/subscription`) and the Shop ⚙'s "Plan and billing" fold both mount THIS — never a second
 * plan editor. `embedded` drops the page's own column (the sheet is the column).
 */
export async function PlanScreen({ search, embedded = false }: { search: PlanSearch; embedded?: boolean }) {

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  // Soft-probe tier_state + tier_expires_at + verification_state (none in the
  // shared profile select). verification_state gates the Vendor AI add-on.
  const readTierRow = () =>
    supabase
      .from('vendor_profiles')
      .select('tier_state, tier_expires_at, tier_billing_cycle, verification_state, tier_source')
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .maybeSingle();
  const firstTierRead = await readTierRow();
  let tierRow = firstTierRead.data;
  // 🔎 A REFUSED PLAN READ IS NOT FREE (supplier dashboard audit, 2026-11-17). With `error` dropped, `tierRow` was
  // null, `asVendorTier(undefined)` gave 'free', and a paying shop read "You are on Free · nothing to pay" and
  // "there is nothing to cancel", with every paid row behind a "Get verified" lock. Say it could not load instead.
  if (firstTierRead.error) {
    logQueryError('subscription/plan-screen · vendor_profiles tier read', firstTierRead.error, { vendor_profile_id: profile.vendor_profile_id }, 'graceful_degrade');
    return (
      <Column embedded={embedded}>
        <p role="status" className="text-sm font-medium" style={{ color: 'rgb(var(--color-warn))' }} data-plan-unread="">
          Couldn&apos;t load your plan — nothing has changed. Refresh in a moment to try again.
        </p>
      </Column>
    );
  }
  // ⏳ A PLAN THAT HAS RUN OUT IS ENDED BEFORE THIS SCREEN DRAWS IT (Lane G · Step 0 rows 14–15, 2026-11-10).
  // The layout's lapse sweep runs AFTER the response, so this page — the one that prints the plan and its day —
  // drew the ended plan as current ("You are on Solo · until Oct 19, 2026") on the visit that ended it. When the
  // row says the day has passed, ask the same sweep now and read again. Downgrade-only and idempotent; a refused
  // sweep leaves the first read in place (the layout's after() still runs).
  if (tierHasLapsed(tierRow as { tier_state?: string | null; tier_expires_at?: string | null } | null, Date.now())) {
    const { error: sweepErr } = await supabase.rpc('sweep_vendor_tier_expiry', {
      p_vendor_id: profile.vendor_profile_id,
    });
    if (sweepErr) {
      console.error('[supabase-error] subscription/plan-screen · rpc:sweep_vendor_tier_expiry', sweepErr);
    } else {
      const reread = await readTierRow();
      if (!reread.error && reread.data) tierRow = reread.data;
    }
  }
  // 🔒 A REFUSED SWEEP NEVER DRAWS A PAST DAY AS THE FUTURE (Build 5 row 14 + Lane W, 2026-11-11). If the row still
  // says a plan whose day has passed, read it as the sweep would have written it — Free/Verified, no end day — which
  // is what every gate already enforces. Held by lib/an-ended-plan-never-reads-as-current.test.ts.
  tierRow = endedPlanReadsFree(tierRow, Date.now());
  const currentTier = asVendorTier(
    (tierRow as { tier_state?: string | null } | null)?.tier_state,
  );
  const tierExpiresAt =
    (tierRow as { tier_expires_at?: string | null } | null)?.tier_expires_at ?? null;
  const isVerifiedVendor =
    (tierRow as { verification_state?: string | null } | null)?.verification_state === 'verified';

  // ── A scheduled plan change, and money the shop is holding ────────────────
  // ⚠ ITS OWN QUERY, DELIBERATELY. Naming a column PostgREST does not know
  // refuses the WHOLE select — and the select above also carries
  // `verification_state`, which gates both add-on cards. Folding these two
  // columns in would mean that on any environment running ahead of this
  // migration the plan screen silently loses the current plan, the renewal date
  // AND both add-ons at once. Kept separate, an unmigrated database degrades to
  // "nothing scheduled, no money held", which is the truth there anyway.
  const { data: planChangeRow, error: planChangeErr } = await supabase
    .from('vendor_profiles')
    .select('pending_tier, subscription_credit_php')
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .maybeSingle();
  // L-4 (supplier audit 2026-11-17): a REFUSED read was "nothing scheduled, no money held" — the "Today" figure then
  // ignored held credit and a scheduled change (and its undo) vanished. Unread: no Today figure, and it is said.
  const planChangeUnread = Boolean(planChangeErr);
  if (planChangeUnread) console.error('[supabase-error] plan-screen: pending_tier / credit read', planChangeErr);
  const pendingTier =
    (planChangeRow as { pending_tier?: string | null } | null)?.pending_tier ?? null;
  const heldCreditPhp = Number(
    (planChangeRow as { subscription_credit_php?: number | string | null } | null)
      ?.subscription_credit_php ?? 0,
  );

  // ── 💳 WHAT IS LEFT TO BUY, AND WHAT A SHOP ALREADY BOUGHT (owner 2026-11-14, DECISION_LOG "SIMPLER SUPPLIER PLANS",
  // drawing § 3). The AI chatbot, specialized tools and Ultra's four "+1" add-ons are folded into the plans, so their
  // cards leave this page (what a plan includes is under "What <plan> gives you"). Left: a Deep Search row — since
  // 2026-11-22 NOT a price (DECISION_LOG ✂️ "DEEP SEARCH IS RETIRED" + 🔎 "1 RUN A MONTH"): what the paid plans include,
  // from the admin's monthly number — and, on Ultra, an extra seats and branches row. A shop that bought a chatbot window or an Ultra
  // "+1" before the change keeps it until it runs out (item 11) — said on its own row while it runs.
  const ultraHoldsExtras = holdsBoughtExtras(currentTier);
  const [ultraExtras, aiAddonState, deepSearchRuns, extraSeatsRead] = await Promise.all([
    ultraHoldsExtras ? fetchAddOnExtras(supabase, profile.vendor_profile_id) : Promise.resolve(null),
    fetchVendorAiAddonState(supabase, profile.vendor_profile_id),
    fetchDeepSearchRunsPerMonth(createAdminClient()),
    canBuyExtraSeats(currentTier)
      ? supabase.from('vendor_profiles').select('extra_agent_seats').eq('vendor_profile_id', profile.vendor_profile_id).maybeSingle()
      : Promise.resolve(null),
  ]);
  const aiAddonActive = isVendorAiAddonActive(aiAddonState.expiresAt);
  const extraSeats =
    extraSeatsRead && !extraSeatsRead.error
      ? Number((extraSeatsRead.data as { extra_agent_seats?: number | null } | null)?.extra_agent_seats ?? 0)
      : null;

  // DB prices for the chosen cycle, keyed by sku_code.
  // L-2: the read's outcome is kept — a REFUSED catalogue is not "nothing on sale".
  const { rows: vendorCatalog, ok: catalogRead } = await fetchV2VendorCatalogRead();
  const catalogUnread = !catalogRead;
  // The extra seat and the extra branch (Ultra only) — the rows their purchases CHARGE; unread → no figure.
  const seatPricePhp = vendorCatalog.find((r) => r.sku_code === SEAT_SKU_CODE)?.price_php ?? null;
  const branchPricePhp = vendorCatalog.find((r) => r.sku_code === BRANCH_SKU_CODE)?.price_php ?? null;
  const priceBySku = new Map<string, number>();
  for (const r of vendorCatalog) {
    if (r.offering_type === 'subscription_monthly') {
      priceBySku.set(r.sku_code, r.price_php);
    }
  }

  // Plus (Solo) is shown while its monthly row is on sale. It used to key on `solo_vendor_annual` (the row migration
  // 20270426213000 seeded with the RPC's solo branch); that row retired with every yearly plan (owner 2026-11-22), and
  // the RPC's solo branch has long been live, so the monthly row is now the proof Plus can be bought.
  // L-2 (supplier audit 2026-11-17): an UNREAD catalogue is not proof Solo is unwired — dropping the row then took a
  // Plus shop's own "Plus · your plan" row away. Unread keeps every row; their prices are unread (no figure, no Pay).
  const soloBuyable = priceBySku.has(skuFor('solo')) || catalogUnread || currentTier === 'solo';
  const visibleTiers: PaidTier[] = soloBuyable
    ? PAID_TIERS
    : PAID_TIERS.filter((t) => t !== 'solo');

  // When an order was just started, look up its amount so the pay panel can
  // tell the vendor exactly how much to send. Every reference is now SUB- (a
  // plan) — the TKN- standalone top-up lookup went with the token retirement
  // (owner 2026-07-21), along with the plan/add-on split, because a plan order
  // can no longer carry an add-on.
  let orderedSummary: { amount: number } | null = null;
  // A refused read of the order is said ("We couldn't read the amount"), never a How to pay with no amount in it.
  let orderedUnread = false;
  if (search.ordered) {
    const { data: subRow, error: subRowError } = await supabase
      .from('vendor_subscriptions')
      .select('amount_php')
      .eq('reference_code', search.ordered)
      .maybeSingle();
    if (subRowError) {
      orderedUnread = true;
      logQueryError('vendorPlanScreen.orderedAmount', subRowError, { reference: search.ordered }, 'graceful_degrade');
    } else if (subRow) {
      orderedSummary = { amount: Number(subRow.amount_php ?? 0) };
    }
  }

  // Renewal urgency — within ~14 days of expiry.
  const now = Date.now();
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
  const expiresSoon =
    tierExpiresAt != null &&
    new Date(tierExpiresAt).getTime() - now <= fourteenDaysMs &&
    new Date(tierExpiresAt).getTime() > now;

  const isPaid =
    currentTier === 'solo' ||
    currentTier === 'pro' ||
    currentTier === 'enterprise';

  // Booking-fee doorway (surfacing layer). Flag-gated AND count-gated so nothing
  // shows when the fee system is dark OR the vendor owes nothing ("no fee →
  // nothing shows"). RLS scopes the count to this vendor's own fee orders.
  const bookingFeeDueCount = isBookingFeeEnabled()
    ? await countDueVendorFeeOrders(supabase, user.id, profile.vendor_profile_id)
    : 0;

  // ── THE ROWS' OWN READS (simpler supplier dashboard step 6) ──────────────
  // Two, in one parallel batch, each the shipped reader:
  //   · the booking-fee STANDING for the shop's next Setnayan booking — the same
  //     resolver the Agree forecast uses, so "N of 5 used" and the live schedule
  //     are the numbers the supplier is billed on (silent when the fee is off:
  //     no read at all);
  //   · the plan's paid orders and their receipts — one embedded read.
  const [feeStanding, planOrdersRead] = await Promise.all([
    isBookingFeeEnabled()
      ? resolveBookingFeeStanding(createAdminClient(), {
          vendorProfileId: profile.vendor_profile_id,
          eventId: null,
        }).catch((): BookingFeeStanding => ({ kind: 'unreadable' }))
      : Promise.resolve<BookingFeeStanding>({ kind: 'silent' }),
    supabase
      .from('orders')
      .select('order_id, description, requested_total_php, created_at, receipts!receipts_order_id_fkey(receipt_id)')
      .eq('user_id', user.id)
      .like('service_key', 'vendor_subscription__%')
      .eq('status', 'paid')
      .order('created_at', { ascending: false })
      .limit(6),
  ]);
  if (planOrdersRead.error) logQueryError('subscription: plan receipts', planOrdersRead.error);
  const planReceipts = planOrdersRead.error
    ? null
    : ((planOrdersRead.data ?? []) as Array<{
        order_id: string;
        description: string | null;
        requested_total_php: number | string | null;
        created_at: string;
        receipts: { receipt_id: string } | { receipt_id: string }[] | null;
      }>).map((o) => {
        const r = Array.isArray(o.receipts) ? o.receipts[0] : o.receipts;
        return {
          key: o.order_id,
          title: o.description?.trim() || 'Your plan',
          line: `${fmtDate(o.created_at)} · ${formatPhp(Number(o.requested_total_php ?? 0))}`,
          receiptId: r?.receipt_id ?? null,
        };
      });
  const feeRow = bookingFeeRow(feeStanding, bookingFeeDueCount);

  // Every plan with its catalogue price per cycle — the plan sheet's rows read these.
  const expiresOn = isPaid && tierExpiresAt ? fmtDate(tierExpiresAt) : null;
  // 🔁 The request's Apple gate (store app + StoreKit build + NEXT_PUBLIC_APPLE_IAP_ENABLED): an Apple plan renews by
  // itself, a web plan never does — every renewal line below asks lib/plan-renewal-words.ts with it. A header read.
  const iapGate = await getIapGate();
  const appleSells = iapGate.iap;
  const plans: PlanPick[] = [
    { key: 'free', name: 'Free', price: {}, tooShort: {}, pickLine: planPickLine(currentTier, 'free', expiresOn, appleSells) },
    ...visibleTiers.map((tier) => ({
      key: tier,
      name: planWord(tier),
      // 💰 The catalogue row or nothing (owner 2026-11-13): an unread plan price shows no figure and no Pay button.
      price: ((v) => (v !== undefined && Number.isFinite(v) ? { monthly: v } : {}))(priceBySku.get(skuFor(tier))) as PlanPick['price'],
      tooShort: {
        // 🗓 A month started now vs the plan already held: the picker's copy of create_vendor_subscription's rule.
        monthly: monthlyTermIsTooShort(tierExpiresAt, now) ? termTooShortMessage(tierExpiresAt) : null,
      },
      pickLine: planPickLine(currentTier, tier, expiresOn, appleSells),
    })),
  ];

  // 📋 THE PLAN SHEET (Build 5 · Lane B, Door 2) — the same plans and prices as above, as rows that open in place: what
  // changes (TIER_CAPS) and what you pay today (`payToday`, the plan-change RPC's own arithmetic). The unused value of
  // the current plan is the server's `vendor_unused_plan_value_php` (admin-only, called for THIS shop's own id); a
  // failed read is said on the row ("the exact amount shows on your order"), never guessed.
  const paywallOn = isVendorFeatureGateEnabled();
  const [unusedPhp, papersRead, storeShell, applePlan] = await Promise.all([
    isPaid
      ? (async () => {
          const { data, error } = await createAdminClient().rpc('vendor_unused_plan_value_php', {
            p_vendor_id: profile.vendor_profile_id,
          });
          if (error) {
            logQueryError('subscription/plan-screen · rpc:vendor_unused_plan_value_php', error);
            return null;
          }
          const n = Number(data);
          return Number.isFinite(n) ? n : null;
        })().catch(() => null)
      : Promise.resolve(0),
    isVerifiedVendor
      ? Promise.resolve(null)
      : fetchLatestApplication(supabase, profile.vendor_profile_id)
          .then((a) => ({ done: countCompleteRequiredSlots((a?.doc_uploads ?? {}) as DocUploadMap), of: REQUIRED_DOC_COUNT }))
          .catch((err) => {
            console.error('[supabase-error] subscription/plan-screen · latest application', err);
            return null;
          }),
    Promise.resolve(iapGate.storeShell),
    // 🍎 One channel at a time (owner 22 Nov): who bills this shop's live plan — read for THIS shop's own id.
    readAppleShopPlan(createAdminClient(), profile.vendor_profile_id),
  ]);
  const billedByApple = applePlan.status === 'ok' && applePlan.channel === 'app_store';
  const pickBy = new Map(plans.map((p) => [p.key, p]));
  // 📉 THE LIMITS SHEET (ruling 5683): what the shop has today that a LOWER plan does not hold — read once, only when
  // there is a lower plan to show (Free has none below it).
  const downgradeFacts =
    currentTier === 'free' ? null : await readDowngradeFacts(supabase, createAdminClient(), profile.vendor_profile_id);
  const sheet: SheetPlan[] = sheetPlans(currentTier)
    .filter((t) => t === 'free' || t === 'verified' || (visibleTiers as readonly string[]).includes(t))
    .map((t) => {
      const paid = t === 'solo' || t === 'pro' || t === 'enterprise';
      const pick = paid ? pickBy.get(t) : undefined;
      const price = pick?.price ?? {};
      const kind = changeKind(currentTier, tierExpiresAt, t, now);
      return {
        key: t,
        name: planWord(t),
        line:
          t === currentTier
            ? expiresOn
              ? `Active until ${expiresOn}`
              : isVerifiedVendor || t !== 'free'
                ? `Nothing to pay · ${planRenewal(false).inline}` // Free never renews, on any channel
                : 'Not verified yet · nothing to pay'
            : planRowLine(currentTier, t, paywallOn, expiresOn),
        paid,
        price,
        tooShort: pick?.tooShort ?? {},
        today: planChangeUnread ? {} : Object.fromEntries(
          (Object.entries(price) as [keyof typeof price, number][]).map(([cy, v]) => [
            cy,
            payToday({ kind, price: v, unusedPhp, creditPhp: heldCreditPhp, currentRaw: currentTier, endsOn: expiresOn }),
          ]),
        ),
        pickLine: planPickLine(currentTier, t, expiresOn, appleSells),
        changes: planChanges(currentTier, t, paywallOn),
        fit:
          downgradeFacts && planDirection(currentTier, t) === 'down'
            ? downgradeFit(downgradeFacts, currentTier, t, { paywallOn, storageAllowanceBytes: storageAllowanceBytes(t), now: new Date(now) })
            : null,
      };
    });
  const currentPrice =
    currentTier === 'solo' || currentTier === 'pro' || currentTier === 'enterprise'
      ? priceBySku.get(skuFor(currentTier)) ?? null
      : null;
  const pays =
    currentPrice !== null
      ? `${formatPhp(currentPrice)} ${PLAN_PERIOD.slash}`
      : isPaid
        ? 'paid'
        : 'nothing to pay';
  // 🛍 2026-11-04: the shop buys the couple's Papic packs — the row quotes the smallest one's catalogue price.
  const papicPackPrice = (await fetchShopPapicPacks(createAdminClient()))?.[0]?.pricePhp ?? null;
  const gives = planGivesLines(currentTier, isVendorFeatureGateEnabled());
  const featured = TIER_CAPS[currentTier].editorialFeatures;

  // 🎁 A PLAN SETNAYAN GAVE (prototype supplier_personal_invite_2026-10-23 C1 · C3, owner-approved). While it runs,
  // the answer line names the gift instead of a price nobody pays, and the picker's rows say ₱0 until the day. Once a
  // personal invite's plan gift has ended (the comp lapse wrote the shop back to Free), the line says it ended.
  const gift = planGiftOf(
    {
      tier_state: (tierRow as { tier_state?: string | null } | null)?.tier_state ?? null,
      tier_source: (tierRow as { tier_source?: string | null } | null)?.tier_source ?? null,
      tier_expires_at: tierExpiresAt,
    },
    now,
  );
  const claimedInvite = await (async () => readClaimedTeamInvite(createAdminClient(), profile.vendor_profile_id))().catch(
    (err) => {
      console.error('[supabase-error] subscription · claimed invite', err);
      return null;
    },
  );
  const invited = claimedInvite ? offerFromInvite(claimedInvite) : null;
  const todayDay = new Date(now + 8 * 3_600_000).toISOString().slice(0, 10);
  const giftEnded =
    !gift && !isPaid && invited?.tier && invited.untilDay && invited.untilDay < todayDay
      ? { plan: planWord(invited.tier), untilDay: invited.untilDay }
      : null;

  // 🔓 No portfolio count on any plan since 2026-11-23 — the row says what is on the page and that storage is the limit.
  const photosLine = portfolioPlanRowLine((profile.portfolio_r2_keys ?? []).length);

  // 📏 THE STORAGE METER (owner 2026-11-23 "THE SUPPLIER STORAGE METER COUNTS EVERYTHING THE SHOP OWNS"): Photos &
  // video · Files · Records, from the ONE breakdown read — the limits sheet above already
  // read it (`downgradeFacts.storage`); read again only when it did not (Free has no sheet). A failed read says so.
  const storageRead =
    storageAllowanceBytes(currentTier) === null
      ? null
      : (downgradeFacts?.storage ?? (await readStorageBreakdown(createAdminClient(), profile.vendor_profile_id)));

  // 💳 The rows that replaced the add-on cards (drawing § 3). Deep Search's own route is web-only (lib/store-shell.ts),
  // so the row is not drawn in the store app.
  const deepSearchRow = storeShell
    ? null
    : {
        // An unread number says no number — never a remembered one.
        line: deepSearchAllowanceWords(deepSearchRuns.read ? deepSearchRuns.perMonth : null),
      };
  const seatPrice = seatPricePhp !== null ? formatPhp(seatPricePhp) : null;
  const branchPrice = branchPricePhp !== null ? formatPhp(branchPricePhp) : null;
  const extrasRow = canBuyExtraSeats(currentTier)
    ? {
        line: [
          extraSeats === null ? null : `${NUMBER.format(extraSeats)} extra ${extraSeats === 1 ? 'seat' : 'seats'}`,
          seatPrice && branchPrice
            ? // A seat folds into the plan's renewal, so it bills by the plan's month (#8219); a branch is still its
              // own 28-day order window (`BRANCH_PERIOD_DAYS`, sku-activation), so its word stays until that changes.
              `seat ${seatPrice} ${PLAN_PERIOD.slash} · branch ${branchPrice} / 28 days`
            : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Add a seat on Team, a branch under Where',
      }
    : null;
  // Item 11 — what this shop bought before the fold, while it still runs.
  const bought: { key: string; title: string; line: string }[] = [];
  if (aiAddonActive && aiAddonState.expiresAt) {
    bought.push({ key: 'ai', title: 'AI chatbot, bought', line: `Runs until ${fmtDate(aiAddonState.expiresAt)}, then your plan covers it` });
  }
  if (ultraExtras) {
    for (const k of COUNT_ADDON_KINDS) {
      const n = ultraExtras[k];
      if (n > 0) bought.push({ key: k, title: `${COUNT_ADDONS[k].label} × ${NUMBER.format(n)}, bought`, line: 'Counts on top of your plan until it runs out' });
    }
  }

  return (
    <Column embedded={embedded}>
      <PlanRows
        titled={!embedded}
        tier={currentTier}
        pays={pays}
        expiresOn={expiresOn}
        expiresSoon={expiresSoon}
        isPaid={isPaid}
        notices={
          <>
            {/* A scheduled change, and money the shop is holding — in plain words,
                each shown only when it is true. The date it names is
                `tierExpiresAt`; there is no separate stored effective date. */}
            {planChangeUnread ? (
              <ShopNotice tone="gold" role="status">
                We couldn&rsquo;t load a scheduled plan change or money on your account, so no amount for today is shown.
                Refresh in a moment to try again.
              </ShopNotice>
            ) : null}
            <PlanChangeNotice
              situation={{
                currentTier,
                pendingTier,
                tierExpiresAt,
                creditPhp: heldCreditPhp,
              }}
            />
            {/* 🕯 Capiz light (motion standard § 9 ⑥) — once, when this device first sees a paid plan on. */}
            <CapizLight
              subject={`shop:${profile.vendor_profile_id}`}
              plan={currentTier === 'solo' || currentTier === 'pro' || currentTier === 'enterprise' ? currentTier : null}
              word={`${planWord(currentTier)} unlocked`}
              justNow={Boolean(search.applied)}
            />
            {search.applied && (
              <ShopNotice tone="success" role="status">
                Done — there was nothing to pay. The money already on your account covered it, and your new plan is on now.
              </ShopNotice>
            )}
            {search.kept && (
              <ShopNotice tone="success" role="status">
                Your plan stays as it is. What you paid for the change is on your account and comes off your next bill.
              </ShopNotice>
            )}
            {search.ordered && (
              <ShopNotice tone="success" role="status">
                Order started. Pay with the reference <span className="font-mono font-semibold">{search.ordered}</span> —
                it starts once we confirm the payment.
              </ShopNotice>
            )}
            {billedByApple && !storeShell ? (
              <ShopNotice tone="gold" role="status">
                Your plan is billed by the App Store. Change or cancel it there; once it ends, you can pay here.
              </ShopNotice>
            ) : null}
            {search.error && (
              <ShopNotice tone="gold" role="alert">
                {search.error}
              </ShopNotice>
            )}
          </>
        }
        picker={
          <PlanSheet
            plans={sheet}
            current={currentTier}
            offer={supplierPlanTier(search.plan)}
            cycle="monthly"
            verified={isVerifiedVendor}
            action={startSubscriptionPurchase}
            expiresOn={expiresOn}
            storeShell={storeShell}
            appleSells={appleSells}
            papersProgress={papersProgress(papersRead)}
            pricesUnread={catalogUnread}
            gift={
              gift
                ? {
                    untilShort: offerDayWords(gift.untilDay).replace(/ \d{4}$/, ''),
                    untilFull: offerDayWords(gift.untilDay),
                    // Last week: Pay comes back on the current plan, starting the day after — no forced Free gap.
                    endsSoon: giftEndsSoon(gift),
                    startsShort: dayAfterWords(gift.untilDay),
                  }
                : null
            }
          />
        }
        feeRow={feeRow}
        gives={gives}
        receipts={planReceipts}
        papicPackPrice={papicPackPrice}
        featured={featured}
        gift={gift ? { line: giftPlanLine(gift) } : giftEnded ? { line: giftEndedLine(giftEnded.plan, giftEnded.untilDay) } : null}
        photosLine={photosLine}
        storage={storageRead}
        deepSearch={deepSearchRow}
        appleSells={appleSells}
        extras={extrasRow}
        bought={bought}
      />

      {/* 🎁 YOUR GIFTS moved to Shop › Promote (owner 2026-11-05, DECISION_LOG "SHOP › PROMOTE IS THE HOME OF THE
          SUPPLIER QR CODES, PRINTS AND GIFTS") — one place for every marketing tool. Not linked from here: the Plan is
          what the shop pays Setnayan; gifts are what it gives its couples. 🔒 shop/promote/gifts-live-on-promote.test.ts */}

      {/* ⏱ YOUR UPGRADES moved to Shop › Badges (19 Dec 2026 — the six-tile audit: badge rewards live ONLY on Badges).
          One small link stays, so a supplier who looks for add-on time here is sent to it.
          🔒 shop/each-shop-tile-holds-one-kind.test.ts */}
      <Link href={`${routes.vendorDashboard.shop.badges()}#upgrades`} className="sn-press mt-4 inline-flex min-h-11 items-center gap-0.5 text-sn-base font-semibold text-[rgb(var(--color-link))]" data-plan-badge-rewards-link="">
        Badge rewards
        <ChevronRight aria-hidden className="h-4 w-4" strokeWidth={2} />
        <span className="font-normal text-[color:var(--m-slate-2)]">Badges</span>
      </Link>

      {/* Apply-then-pay payment instructions when a plan order was just
          started. This is the only payment tile on the screen — the token
          top-up path it used to share the page with is retired. */}
      {search.ordered && (
        <div className="sn-tile mt-6 p-6">
          <p className="sn-eye">How to pay</p>
          {orderedUnread ? (
            <ReadFailedNote mark="plan-ordered-amount">We couldn&rsquo;t read the amount for this order right now.</ReadFailedNote>
          ) : null}
          {orderedSummary && orderedSummary.amount > 0 && (
            <div
              className="mt-3 rounded-lg border p-4"
              style={{ borderColor: 'var(--m-line)', background: 'rgba(255,255,255,.72)' }}
            >
              <p className="font-mono text-2xl font-bold text-ink">
                ₱{NUMBER.format(orderedSummary.amount)}
              </p>
            </div>
          )}
          <p className="mt-3 text-sm text-ink/65">
            Put{' '}
            <span className="font-mono font-semibold text-ink">{search.ordered}</span>{' '}
            in the transfer note so we can match it to your account. It activates
            once our team confirms the payment (within 24 hours).
          </p>
          {/* 🔁 TWO `PayBox` TILES SAT HERE AND THEY WERE A THIRD PAYMENT
              SURFACE (removed 2026-09-20). They printed both receiving accounts
              beside their STATIC QR codes — codes carrying NO amount, which is
              the ₱0 scan the owner reported the same day — and offered no way
              to send the proof afterwards, so a shop that paid from this tile
              had nowhere to say so.

              🔑 ONE PAYMENT PROCESS, AND IT IS THE ONE THAT CAN TAKE THE
              MONEY. `/pay/<reference>` mints the code with the figure already
              inside it, shows the account to type instead, and takes the
              screenshot — the same rails the couple's checkout drawer renders
              (app/_components/payment/payment-rails.tsx). Owner, 2026-09-20:
              *"cant we have 1 type of payment process?"* */}
          <Link
            href={payPath(search.ordered)}
            className="button-primary mt-5 inline-flex items-center gap-2"
          >
            Send your payment
            <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden />
          </Link>
          <p className="mt-4 text-[11px] leading-relaxed text-ink/50">
            Setnayan does not hold these funds in escrow — you pay our receiving
            account directly. Your order is credited after our team confirms the
            payment.
          </p>
        </div>
      )}

    </Column>
  );
}


/** The page's own column — or, inside the Shop ⚙'s sheet, none (the sheet is the column). */
function Column({ embedded, children }: { embedded: boolean; children: ReactNode }) {
  return embedded ? (
    <div className="pb-2" data-plan-screen="" data-plan-embedded="">
      {children}
    </div>
  ) : (
    <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10" data-plan-screen="">
      {children}
    </div>
  );
}
