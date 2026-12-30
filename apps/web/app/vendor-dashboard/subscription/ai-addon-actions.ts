'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { payPath } from '@/lib/pay-path';
import { keepFirstTwin, openTwinReference } from '@/lib/one-press-one-order';
import { railForNewOrder } from '@/lib/rail-for-new-order';
import { PAYMENTS_PAUSED_MESSAGE } from '@/lib/payment-channels';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, createMoneyWriterClient } from '@/lib/supabase/admin';
import { orderRowFor, compOrderRowFor, paymentRowFor } from '@/lib/order-mint-identity';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { resolveVendorRoleForProfile, canManageVendor } from '@/lib/vendor-role';
import { TIER_LABEL, isTierAtLeast } from '@/lib/vendor-tier-caps';
import { AI_CHATBOT_SOLD_ON_ITS_OWN } from '@/lib/vendor-ai-level';
import { vendorAddonSkuCode } from '@/lib/vendor-addon-tier-pricing';
import { vendorAutoReplyEnabled } from '@/lib/vendor-autoreply-flag';
import { appendLedger } from '@/lib/ledger';
import {
  VENDOR_AI_ADDON_SKU_CODE,
  VENDOR_AI_ADDON_FALLBACK_PHP,
  resolveVendorAiAddonPricePhp,
  nextVendorAiAddonExpiry,
} from '@/lib/vendor-addon-pricing';
import { revalidateShopPage } from '@/lib/shop-page-cache';
import { manilaTodayISO } from '@/lib/event-board';

/**
 * Vendor AI ("the AI Chatbot") add-on — buy/activate a 28-day cycle.
 *
 * Owner-locked 2026-07-22: a FLAT ₱1,500 / 28-day add-on on the PAID tiers
 * (solo/pro/enterprise, verified only), FREE for the vendor's FIRST cycle
 * (one-time per account). Turns ON the existing flag-dark Auto-Reply Assistant.
 *
 * Two paths, one action:
 *   • FREE first cycle (ai_addon_trial_used_at IS NULL) → direct-activate: an
 *     ATOMIC claim (`UPDATE … WHERE ai_addon_trial_used_at IS NULL`) stamps the
 *     trial + a fresh 28-day window, + a ₱0 'paid' order row for the audit
 *     trail. No payment (payments.amount_php has a > 0 CHECK).
 *   • PAID cycle (trial used) → apply-then-pay: a 'submitted' order + a pending
 *     'payments' row that lands in /admin/payments. On admin approval, the
 *     sku-activation hook (lib/sku-activation.ts · 'vendor_ai_addon') stamps the
 *     entitlement window.
 *
 * ── WHY the tier + price re-check is HERE, server-side ──────────────────────
 * resolveServiceSellability (lib/v2-catalog.ts) only checks the two COUPLE
 * catalogs — a vendor add-on on the orders spine resolves `unknown → ALLOW`. So
 * this action is the ONLY gate: it rejects free/verified + unverified vendors
 * BEFORE pricing, and re-reads the ₱1,500 authoritative price + the SKU's
 * is_active flag from vendor_billing_catalog (mirrors the token-purchase RPC's
 * is_active guard). The client sends only the pay channel — never a price.
 */

export type VendorAiAddonActionState =
  | { status: 'idle' }
  | { status: 'error'; message: string }
  /** Free first cycle activated instantly — the assistant is live now. */
  | { status: 'activated'; message: string }
  /** Paid renewal — an apply-then-pay order was created. */
  | { status: 'ordered'; referenceCode: string; amountPhp: number; message: string };

function err(message: string): VendorAiAddonActionState {
  return { status: 'error', message };
}

/** 'SN' + 8 uppercase hex — matches the branch / couple checkout reference format. */
function generateReferenceCode(): string {
  const arr = new Uint8Array(4);
  crypto.getRandomValues(arr);
  return (
    'SN' +
    Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}


export async function activateVendorAiAddon(
  _prev: VendorAiAddonActionState,
  formData: FormData,
): Promise<VendorAiAddonActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return err('No supplier profile found.');
  const vendorProfileId = profile.vendor_profile_id;

  // Scope the role check to THIS vendor profile (not the user's global-highest
  // role) so an agent/viewer on this shop can't manage its add-on via a role they
  // hold on some other vendor.
  const role = await resolveVendorRoleForProfile(supabase, user.id, vendorProfileId);
  if (!canManageVendor(role)) {
    return err('Only the owner or an admin can manage the Vendor AI add-on.');
  }

  // 💳 FOLDED INTO THE PLANS (owner 2026-11-14, DECISION_LOG "SIMPLER SUPPLIER PLANS" item 3): the chatbot is no
  // longer bought — Pro includes it, Ultra includes the smarter level, and Plus cannot buy it. Its catalogue rows are
  // retired (migration 20271346711828). A window a shop already bought keeps running until it ends. Refused BEFORE
  // the free first cycle below, so no new window — paid or trial — is opened here.
  if (!AI_CHATBOT_SOLD_ON_ITS_OWN) return err(`The AI chatbot is included once your shop is Verified, and the smarter level on ${TIER_LABEL.pro} and ${TIER_LABEL.enterprise}. It is not bought on its own.`);

  // ── Feature-availability gate (defence in depth) ───────────────────────────
  // Vendor AI is a MASTER-FLAG-DARK feature: the assistant only answers couples
  // once NEXT_PUBLIC_VENDOR_AUTOREPLY_V1 is on. Never take money for an add-on
  // that can't run yet — reject here even if the flag flipped off between the
  // card render and this submit. (The card already hides the buy CTA while the
  // flag is off; this is the server-side backstop.)
  if (!vendorAutoReplyEnabled()) {
    return err('Vendor AI isn’t available yet — it’s launching shortly. You won’t be charged.');
  }

  // ── Tier + verification gate (BEFORE pricing) ──────────────────────────────
  // tier_state + verification_state are not in FULL_VENDOR_PROFILE_SELECT — soft
  // probe them together. The add-on is a PAID-tier feature (Solo+), verified only
  // (owner 2026-07-22 · "free for the FIRST cycle on activation + verification").
  const { data: gateRow } = await supabase
    .from('vendor_profiles')
    .select('tier_state, verification_state')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  const tier = (gateRow as { tier_state?: string | null } | null)?.tier_state ?? null;
  const verification =
    (gateRow as { verification_state?: string | null } | null)?.verification_state ?? null;

  if (!isTierAtLeast(tier, 'solo')) {
    return err('Vendor AI is available on the paid plans (Plus, Pro or Ultra). Upgrade to add it.');
  }
  if (verification !== 'verified') {
    return err('Get your shop verified first — Vendor AI unlocks once you’re verified.');
  }

  // ── Add-on state → the price decision ──────────────────────────────────────
  const { data: stateRow } = await supabase
    .from('vendor_profiles')
    .select('ai_addon_trial_used_at')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  const trialUsed =
    (stateRow as { ai_addon_trial_used_at?: string | null } | null)?.ai_addon_trial_used_at != null;

  // Re-read the authoritative price + is_active from the admin-managed catalog — THIS shop's band row (owner
  // 2026-11-04, "DEEP SEARCH AND CHATBOT KEEP TWO PRICES BY PLAN"). A retired row blocks the sale. The ORDER still
  // carries `VENDOR_AI_ADDON_SKU_CODE` (the activation hook's key).
  const { data: skuRow } = await supabase
    .from('vendor_billing_catalog')
    .select('price_php, is_active')
    .eq('sku_code', vendorAddonSkuCode('ai_chatbot_basic', tier))
    .maybeSingle();
  if (skuRow && (skuRow as { is_active?: boolean | null }).is_active === false) {
    return err('Vendor AI is temporarily unavailable. Please try again later.');
  }
  const catalogCyclePricePhp =
    skuRow && (skuRow as { is_active?: boolean | null }).is_active !== false
      ? Number((skuRow as { price_php: number | string }).price_php)
      : null;
  // ⚠ INJECTED AS THE INPUT, never as the final price. resolveVendorAiAddonPricePhp short-circuits to ₱0 on the
  // free first cycle BEFORE it looks at this value, so overwriting `pricePhp` afterwards would silently bill the
  // trial. The tier is re-read server-side above, so a tampered client can never force the cheaper band.
  const cyclePricePhp = catalogCyclePricePhp;
  const pricePhp = resolveVendorAiAddonPricePhp({ trialUsed, cyclePricePhp });
  /** What a cycle costs this vendor once the free first cycle is spent — so no
   *  message below hardcodes ₱1,500, which is wrong for the entry band. */
  const renewalPricePhp = resolveVendorAiAddonPricePhp({ trialUsed: true, cyclePricePhp });
  const peso = (n: number) => '₱' + n.toLocaleString('en-PH');

  // ── FREE first cycle → atomic claim + direct activation ────────────────────
  if (pricePhp <= 0) {
    const admin = createAdminClient();
    const nowIso = new Date().toISOString();
    const newExpiry = nextVendorAiAddonExpiry(null, Date.now());

    // Atomic one-time claim: only succeeds while the trial is still unused, so a
    // double-click / two tabs can never grant two free cycles.
    const { data: claimed, error: claimErr } = await admin
      .from('vendor_profiles')
      .update({ ai_addon_trial_used_at: nowIso, ai_addon_expires_at: newExpiry })
      .eq('vendor_profile_id', vendorProfileId)
      .is('ai_addon_trial_used_at', null)
      .select('vendor_profile_id');

    if (claimErr) {
      return err('Could not activate Vendor AI right now. Please try again.');
    }
    if (!claimed || claimed.length === 0) {
      // Lost the race (another request just claimed the trial) — the caller
      // should re-submit and land on the paid path. Surface it plainly.
      return err(
        `Your free cycle was just used. Refresh to buy the next cycle (${peso(renewalPricePhp)} / 28 days).`,
      );
    }

    // Audit-only ₱0 'paid' order (no payment row — payments.amount_php > 0).
    const referenceCode = generateReferenceCode();
    const { data: orderRow } = await createMoneyWriterClient()
      .from('orders')
      .insert(
        // SEC-4b · F1 — comp mint. `compOrderRowFor` stamps status='paid' +
        // requested/confirmed_total_php=0 and forbids all three, so this path
        // cannot become a non-zero charge. `orderRowFor` deliberately rejects
        // 'paid' (it is the status that skips /admin/payments reconciliation).
        compOrderRowFor(
          { userId: user.id, eventId: null, vendorProfileId },
          {
            service_key: VENDOR_AI_ADDON_SKU_CODE,
            description: 'Vendor AI — AI Chatbot (first cycle · free)',
            reference_code: referenceCode,
            // Stamp the order's window so the renewal-reminder job nudges the vendor
            // before the free cycle lapses (subscriptions_due_for_renewal_reminder
            // reads orders.expires_at).
            expires_at: newExpiry,
          },
        ),
      )
      .select('order_id')
      .maybeSingle();
    if (orderRow) {
      await appendLedger(admin, {
        order_id: (orderRow as { order_id: string }).order_id,
        event_type: 'service_activated',
        actor_user_id: user.id,
        actor_role: 'system',
        amount_centavos: 0,
        metadata: {
          service_key: VENDOR_AI_ADDON_SKU_CODE,
          vendor_profile_id: vendorProfileId,
          kind: 'ai_addon_free_first_cycle',
          expires_at: newExpiry,
        },
      });
    }

    revalidateShopPage(vendorProfileId);
    revalidatePath('/vendor-dashboard/subscription');
    revalidatePath('/vendor-dashboard/shop');
    return {
      status: 'activated',
      message:
        `Vendor AI is on — your free first 28-day cycle is active. After it ends, it’s ${peso(renewalPricePhp)} / 28 days.`,
    };
  }

  // ── PAID cycle → apply-then-pay (activates on admin approval) ───────────────
  // The rail kill switch (lib/rail-for-new-order.ts): never mint an order
  // nobody can pay into. A free grant needs no rail; only a paid mint gets here.
  const channel = await railForNewOrder(supabase, formData.get('channel'));
  if (!channel) return err(PAYMENTS_PAUSED_MESSAGE);
  // ONE PRESS, ONE BILL: a second equal press lands on the unpaid bill the first one made (lib/one-press-one-order.ts).
  const twin = {
    vendorProfileId,
    userId: user.id,
    serviceKey: VENDOR_AI_ADDON_SKU_CODE,
    amountPhp: pricePhp,
    description: 'Vendor AI — AI Chatbot (28-day)',
  };
  const unpaid = await openTwinReference(createAdminClient(), twin);
  if (unpaid) redirect(payPath(unpaid));
  const referenceCode = generateReferenceCode();

  // ── SEC-4b · service-role mint ─────────────────────────────────────────────
  // `orders` + `payments` INSERT are revoked from `authenticated` (migration
  // 20271008178212). service_role bypasses `orders_owner_write`'s
  // `WITH CHECK (user_id = auth.uid())` — RLS's only check on this row.
  //
  // AUTHORIZATION IS UNCHANGED and already adequate: authenticated →
  // `fetchOwnVendorProfile` (server-resolved id) → `resolveVendorRoleForProfile`
  // + canManageVendor (PROFILE-scoped) → `vendorAutoReplyEnabled()` feature
  // backstop → `isTierAtLeast(tier,'solo')` → `verification_state === 'verified'`
  // → the SKU is_active reject. The free-first-cycle branch above keeps its own
  // admin client and its atomic is-null-guarded trial claim, untouched.
  const moneyWriter = createMoneyWriterClient();

  const { data: orderRow, error: oErr } = await moneyWriter
    .from('orders')
    .insert(
      orderRowFor(
        { userId: user.id, eventId: null, vendorProfileId },
        {
          service_key: twin.serviceKey,
          description: twin.description,
          requested_total_php: twin.amountPhp,
          status: 'submitted',
          reference_code: referenceCode,
        },
      ),
    )
    .select('order_id')
    .maybeSingle();
  if (oErr || !orderRow) {
    return err('Could not start the Vendor AI order. Please try again.');
  }
  const orderId = (orderRow as { order_id: string }).order_id;
  const kept = await keepFirstTwin(createAdminClient(), moneyWriter, twin, { orderId, referenceCode });
  if (!kept.keptMine) redirect(payPath(kept.reference));

  const { error: pErr } = await moneyWriter.from('payments').insert(
    paymentRowFor(
      { userId: user.id, verifiedOrderId: orderId },
      {
        amount_php: pricePhp,
        channel,
        reference_number: null,
        screenshot_url: null,
        paid_at: manilaTodayISO(),
      },
    ),
  );
  if (pErr) {
    // Same client that minted it — a mixed-client compensation is how a
    // rollback silently stops rolling back.
    await moneyWriter.from('orders').delete().eq('order_id', orderId);
    return err('Could not start the Vendor AI payment. Please try again.');
  }

  revalidatePath('/vendor-dashboard/subscription');
  // The ONE payment page (owner 2026-08-21): the amount rides inside the QR,
  // and it is the only screen that can take the screenshot and the reference.
  // The old panel just quoted a code and left them to work the rest out.
  redirect(payPath(referenceCode));
}
