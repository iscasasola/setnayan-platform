'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { payPath } from '@/lib/pay-path';
import { keepFirstTwin, openTwinReference } from '@/lib/one-press-one-order';
import { railForNewOrder } from '@/lib/rail-for-new-order';
import { PAYMENTS_PAUSED_MESSAGE } from '@/lib/payment-channels';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, createMoneyWriterClient } from '@/lib/supabase/admin';
import { orderRowFor, paymentRowFor } from '@/lib/order-mint-identity';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { resolveVendorRoleForProfile, canManageVendor } from '@/lib/vendor-role';
import { fetchShopPapicPacks } from '@/lib/vendor-papic-grants';
import { shopPapicPackServiceKey } from '@/lib/vendor-papic-credits';
import { countNoun, formatCount } from '@/lib/format-number';
import { isVendorPapicCaptureEnabled } from '@/lib/vendor-dayof-flags';
import {
  isShopGiftBundleCode,
  shopGiftKindOf,
  shopGiftPacksFrom,
  shopGiftServiceKey,
  SHOP_GIFT_CART_CODE,
  SHOP_GIFT_MAX_QUANTITY,
} from '@/lib/shop-gifts';
import { fetchShopGiftBundles, fetchShopGiftPacks, fetchShopGiftUnlockRows } from '@/lib/shop-gifts.server';
import { priceCart } from '@/lib/shop-gift-cart';
import { withinMaxPayment } from '@/lib/max-payment';
import { getMaxPaymentPhp } from '@/lib/max-payment.server';
import { formatPhp } from '@/lib/php';
import { manilaTodayISO } from '@/lib/event-board';

/**
 * 🛍 2026-11-04 — THE SHOP BUYS THE COUPLE'S PACKS (owner, "SIX OWNER ANSWERS" (4)). The form names a pack
 * (`pack` = `PAPIC_GUEST_150` · `PAPIC_GUEST_1K` · `PAPIC_GUEST`); its price and credits are READ from the couple
 * catalogue (`fetchShopPapicPacks`), never sent by the client, and the order is keyed
 * `shopPapicPackServiceKey(code)` so the activation hook lands that rung's credits in the shop wallet. The ₱500
 * `vendor_papic_portfolio_pack` is retired and is no longer minted here.
 *
 * Buy ONE Papic credit pack INTO THE SHOP WALLET — apply-then-pay, the same
 * shape every vendor add-on order uses (mirrors booth-addon-actions.ts /
 * photo-challenge-actions.ts). The activation hook (`grantVendorPapicPortfolioPack`,
 * lib/sku-activation.ts) writes the credits to `shop_papic_wallet_entries` on
 * admin approval; this action's whole job is minting the order + payment row
 * correctly so that hook has something to approve.
 *
 * 🔁 A SHOP PURCHASE SINCE 2026-10-23 (owner, option A — one shop wallet). It
 * used to require a booked `event_id` and landed the credits in that ONE
 * event. The order now carries the shop only (`eventId: null`), so there is no
 * "booked on this event" check and no event fee lock to consult: the wallet is
 * spendable on the portfolio or on any event the shop is booked on. An
 * `event_id` posted by an older form is used only to refresh that page.
 *
 * ⚠ SAME NAME ON PURPOSE. The server-action budget is at its ceiling, and the
 * prototype names this export as the anchor; reusing it keeps every guard
 * that lists this file (order-price authority, every-buy-button, closed-rail)
 * pointed at the one place a pack is minted.
 *
 * No tier or verification gate: any shop with an open rail may buy — but only
 * while the owner's Papic switch is on (owner 2026-10-25: "No. Papic needs to
 * be on."). Off ⇒ refused here, not just hidden in the sheet.
 *
 * 🎁 2026-11-04 — THE SAME DOOR BUYS GIFTS (owner, "SUPPLIER GIFTS: BOUGHT IN QUANTITY, KEPT AS STOCK"). `for=gift`
 * mints `vendor_gift__<code>` for `quantity` packs into the shop's GIFT STOCK (`shop_gift_stock_entries`, landed on
 * approval from the `shop_gift_purchases` row written here — `orders` has no quantity). The unit price is the
 * pack's LIST price for every shop (📦 2026-11-14: "we only have the 10+1" — `gift_price_php` is not a price anywhere).
 *
 * 📦 2026-11-14 — BUY 10, GET 1 FREE: `pack` may also name a gift BUNDLE (`GIFT_BUNDLE_*`, an admin-managed catalogue
 * row). Its price, which pack it holds and how many are READ from the catalogue (`fetchShopGiftBundles`); the order is
 * `vendor_gift__<bundle code>` and approval lands `quantity × bundle_quantity` packs. Every shop may buy one (owner's
 * pick 4). Same export, no new server action.
 * One export for both on purpose: the server-action budget is at its ceiling (lint-server-action-budget.mjs).
 *
 * 💎 2026-11-05 — SLICE 2: `for=gift` also buys EVENT PLUS and EVENT PRO (`pack` = `EVENT_PLUS` · `COUPLE_WEBSITE_PRO`),
 * counted in units (`credits_each` = 1). Their list and gift prices are read from the same couple catalogue
 * (`fetchShopGiftUnlockRows`). They are not Papic, so the Papic switch does not gate them.
 */

/*
 * 🛒 2026-11-17 — THE GIFT STORE (owner-approved prototype `gifts-interactive` v16, "build it"): `for=gift_cart` buys
 * ANY MIX of single gifts and 10 + 1 bundles in ONE order, paid once. The form posts `cart` = `CODE:qty,…` — codes and
 * counts only; every price is re-read from the catalogue here (`priceCart`), the order is `vendor_gift__GIFT_CART` and
 * what it bought is its `shop_gift_order_lines` rows (approval lands every line once: `shop_gift_grant_order_lines`).
 *
 * 💳 THE MOST IN ONE PAYMENT (owner 2026-11-17: "We do not allow transactions above 100,000.") — every order minted by
 * this action, cart or not, is refused above `platform_settings.max_payment_php` (`getMaxPaymentPhp`, an admin
 * setting). Server-side, so a hand-made form cannot pass it.
 */

export type BuyVendorPapicPortfolioPackState =
  | { status: 'idle' }
  | { status: 'error'; message: string }
  | { status: 'ordered'; referenceCode: string; amountPhp: number };

function err(message: string): BuyVendorPapicPortfolioPackState {
  return { status: 'error', message };
}

/** 'SN' + 8 uppercase hex — matches every other order's reference format. */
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


export async function buyVendorPapicPortfolioPack(
  _prev: BuyVendorPapicPortfolioPackState,
  formData: FormData,
): Promise<BuyVendorPapicPortfolioPackState> {
  // Only used to refresh the page the form sat on — never to scope the order.
  const fromEventId = String(formData.get('event_id') ?? '').trim();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return err('No supplier profile found.');
  const vendorProfileId = profile.vendor_profile_id;

  // Scoped to THIS vendor profile, not the caller's global-highest role — same
  // reasoning as booth-addon-actions.ts.
  const role = await resolveVendorRoleForProfile(supabase, user.id, vendorProfileId);
  if (!canManageVendor(role)) {
    return err('Only the shop’s owner or a Shop Manager can buy Papic credits.');
  }

  if (String(formData.get('for') ?? '') === 'gift_cart') {
    return mintShopGiftCart(supabase, user.id, vendorProfileId, formData);
  }

  const forGift = String(formData.get('for') ?? '') === 'gift';
  const asked = String(formData.get('pack') ?? '').trim();
  const bundleGift = forGift && isShopGiftBundleCode(asked);
  const admin = createAdminClient();
  // 📦 A bundle names the gift it holds in the catalogue — a Papic pack or (2026-11-17, "10 + 1 bundles for ALL
  // gifts") an Event Plus / Pro / Ultra unlock — so it is resolved first, against every gift on sale.
  const allPacks = bundleGift ? await fetchShopGiftPacks(admin) : null;
  const bundle = bundleGift ? ((await fetchShopGiftBundles(admin, allPacks ?? []))?.find((b) => b.code === asked) ?? null) : null;
  if (bundleGift && !bundle) return err('That bundle is not on sale right now. Please try again later.');
  const askedKind = bundle ? bundle.pack.kind : shopGiftKindOf(asked);
  const unlockGift = forGift && (askedKind === 'event_plus' || askedKind === 'event_pro' || askedKind === 'event_ultra');

  // Owner 2026-10-25: "No. Papic needs to be on." — for Papic packs. Event Plus / Pro / Ultra gifts are not Papic.
  if (!unlockGift) {
    if (!(await isVendorPapicCaptureEnabled())) {
      return err('Papic credit packs are not on sale right now.');
    }
  }

  // Re-read the authoritative price + credits from the admin-managed catalog — the
  // client names a pack, never a price. `null` covers missing/inactive/unreadable.
  const packs = unlockGift ? await fetchShopGiftUnlockRows(admin) : await fetchShopPapicPacks(admin);
  const pack = packs?.find((p) => p.code === (bundle ? bundle.pack.code : asked)) ?? null;
  if (!pack) {
    return err(unlockGift ? 'That gift is not on sale right now. Please try again later.' : 'That Papic pack is not on sale right now. Please try again later.');
  }
  // 🎁 A GIFT order: how many, and the price this shop pays for one (read, never sent).
  const quantity = forGift ? Math.trunc(Number(formData.get('quantity') ?? 1)) : 1;
  if (forGift && (!Number.isInteger(quantity) || quantity < 1 || quantity > SHOP_GIFT_MAX_QUANTITY)) {
    return err(`Choose between 1 and ${SHOP_GIFT_MAX_QUANTITY}.`);
  }
  const giftPack = forGift ? shopGiftPacksFrom([pack])[0] ?? null : null;
  if (forGift && !giftPack) return err('That gift is not on sale right now. Please try again later.');
  // ONE price per gift (the list price), or the bundle's own catalogue price — never a gift price.
  const giftUnit = giftPack
    ? bundle
      ? { centavos: bundle.priceCentavos, basis: 'bundle' as const, packsEach: bundle.quantity }
      : { centavos: giftPack.srpCentavos, basis: 'list' as const, packsEach: 1 }
    : null;
  const pricePhp = giftUnit ? (giftUnit.centavos * quantity) / 100 : pack.pricePhp;

  // 💳 Never one payment above the most (owner 2026-11-17) — the admin setting, read here, not the browser's word.
  const maxPhp = await getMaxPaymentPhp(admin);
  if (!withinMaxPayment(Math.round(pricePhp * 100), maxPhp)) {
    return err(`${formatPhp(maxPhp)} is the most in one payment. Choose fewer.`);
  }

  // The rail kill switch (lib/rail-for-new-order.ts): never mint an order
  // nobody can pay into. A free grant needs no rail; only a paid mint gets here.
  const channel = await railForNewOrder(supabase, formData.get('channel'));
  if (!channel) return err(PAYMENTS_PAUSED_MESSAGE);
  // ONE PRESS, ONE BILL: a second equal press lands on the unpaid bill the first one made (lib/one-press-one-order.ts).
  const twin = {
    vendorProfileId,
    userId: user.id,
    serviceKey: forGift ? shopGiftServiceKey(bundle ? bundle.code : pack.code) : shopPapicPackServiceKey(pack.code),
    amountPhp: pricePhp,
    // The /pay page's title (lib/payable-by-reference.ts reads
    // orders.description) — the pack's own name.
    description: bundle
      ? `Gifts for your clients — ${formatCount(quantity)} × ${bundle.title} (${formatCount(quantity * bundle.quantity)} × ${pack.title})`
      : unlockGift
      ? `Gifts for your clients — ${formatCount(quantity)} × ${pack.title}`
      : forGift
        ? `Gifts for your clients — ${quantity} × ${pack.title} (${formatCount(pack.credits * quantity)} credits)`
        : `${pack.title} — ${formatCount(pack.credits)} credits for your shop`,
  };
  const unpaid = await openTwinReference(admin, twin);
  if (unpaid) redirect(payPath(unpaid));
  const referenceCode = generateReferenceCode();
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
    return err('Could not start the order. Please try again.');
  }
  const orderId = (orderRow as { order_id: string }).order_id;
  const kept = await keepFirstTwin(admin, moneyWriter, twin, { orderId, referenceCode });
  if (!kept.keptMine) redirect(payPath(kept.reference));
  // Takes the just-minted order back when a later write fails. Same client that minted it — a mixed-client
  // compensation is how a rollback silently stops rolling back. A failed undo leaves an unpaid order with no
  // payment behind it; it is logged so somebody sees it, and the customer is told the order did not start.
  const undoOrder = async (why: string) => {
    const { error: undoErr } = await moneyWriter.from('orders').delete().eq('order_id', orderId);
    if (undoErr) console.error(`[shop-pack] could not take back order ${orderId} after ${why}:`, undoErr.message);
  };

  // 🎁 What this gift order bought — approval reads it to land the credits in the gift stock.
  if (forGift && giftUnit) {
    const { error: gErr } = await moneyWriter.from('shop_gift_purchases').insert({
      order_id: orderId,
      vendor_profile_id: vendorProfileId,
      service_code: pack.code,
      gift_kind: giftPack?.kind ?? 'papic',
      quantity,
      // A bundle's one unit is `packsEach` packs: its credits and its packs are both per unit.
      credits_each: pack.credits * giftUnit.packsEach,
      packs_each: giftUnit.packsEach,
      bundle_code: bundle ? bundle.code : null,
      unit_price_php: giftUnit.centavos / 100,
      price_basis: giftUnit.basis,
      created_by: user.id,
    });
    if (gErr) {
      await undoOrder('the gift row failed');
      return err('Could not start the order. Please try again.');
    }
  }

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
    await undoOrder('the payment row failed');
    return err('Could not start the payment. Please try again.');
  }

  revalidatePath('/vendor-dashboard/customers');
  // 🎁 Gifts live on Shop › Promote since 2026-11-05 (they left the Plan page).
  if (forGift) revalidatePath('/vendor-dashboard/shop/promote');
  if (fromEventId) revalidatePath(`/vendor-dashboard/on-the-day/live/${fromEventId}/papic`);
  redirect(payPath(referenceCode));
}

/**
 * 🛒 Mint ONE gift STORE order for the whole cart (prototype v16): one `orders` row, one `shop_gift_order_lines` row
 * per item (its catalogue price snapshotted), one pending `payments` row — then `/pay/<reference>`. Not exported: the
 * one server action above is the door (the server-action budget is at its ceiling).
 */
async function mintShopGiftCart(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  vendorProfileId: string,
  formData: FormData,
): Promise<BuyVendorPapicPortfolioPackState> {
  const admin = createAdminClient();
  const [allPacks, maxPhp, papicOn] = await Promise.all([
    fetchShopGiftPacks(admin),
    getMaxPaymentPhp(admin),
    isVendorPapicCaptureEnabled(),
  ]);
  if (!allPacks) return err('Gifts are not on sale right now. Please try again later.');
  // Owner 2026-10-25: "No. Papic needs to be on." — a Papic single or bundle is off sale while the switch is off.
  const packs = papicOn ? allPacks : allPacks.filter((p) => p.kind !== 'papic');
  const bundles = await fetchShopGiftBundles(admin, packs);
  if (!bundles) return err('Gifts are not on sale right now. Please try again later.');

  const priced = priceCart(formData.get('cart'), packs, bundles, maxPhp);
  if (!priced.ok) {
    return err(
      priced.reason === 'over_max'
        ? `${formatPhp(maxPhp)} is the most in one payment. Take some out and try again.`
        : priced.reason === 'not_on_sale'
          ? 'Something in your order is not on sale right now. Reload and try again.'
          : 'Pick at least one gift.',
    );
  }
  const { summary } = priced;
  const totalPhp = summary.totalCentavos / 100;

  const channel = await railForNewOrder(supabase, formData.get('channel'));
  if (!channel) return err(PAYMENTS_PAUSED_MESSAGE);
  const what = summary.lines
    .map((l) => `${formatCount(l.qty)} × ${l.bundle ? l.bundle.title : l.pack.title}`)
    .join(', ');
  // ONE PRESS, ONE BILL: a second equal press lands on the unpaid bill the first one made (lib/one-press-one-order.ts).
  const twin = {
    vendorProfileId,
    userId,
    serviceKey: shopGiftServiceKey(SHOP_GIFT_CART_CODE),
    amountPhp: totalPhp,
    description: `Gifts for your clients — ${countNoun(summary.tickets, 'ticket', 'tickets')} (${what})`.slice(0, 480),
  };
  const unpaid = await openTwinReference(admin, twin);
  if (unpaid) redirect(payPath(unpaid));
  const referenceCode = generateReferenceCode();
  const moneyWriter = createMoneyWriterClient();

  const { data: orderRow, error: oErr } = await moneyWriter
    .from('orders')
    .insert(
      orderRowFor(
        { userId, eventId: null, vendorProfileId },
        {
          service_key: twin.serviceKey,
          // The /pay page's title (lib/payable-by-reference.ts reads orders.description).
          description: twin.description,
          requested_total_php: twin.amountPhp,
          status: 'submitted',
          reference_code: referenceCode,
        },
      ),
    )
    .select('order_id')
    .maybeSingle();
  if (oErr || !orderRow) return err('Could not start the order. Please try again.');
  const orderId = (orderRow as { order_id: string }).order_id;
  const kept = await keepFirstTwin(admin, moneyWriter, twin, { orderId, referenceCode });
  if (!kept.keptMine) redirect(payPath(kept.reference));
  const undoOrder = async (why: string) => {
    const { error: undoErr } = await moneyWriter.from('orders').delete().eq('order_id', orderId);
    if (undoErr) console.error(`[shop-gift-cart] could not take back order ${orderId} after ${why}:`, undoErr.message);
  };

  // What this order bought, line by line — approval reads these to land each line once.
  const { error: lErr } = await moneyWriter.from('shop_gift_order_lines').insert(
    summary.lines.map((l, i) => ({
      order_id: orderId,
      line_no: i + 1,
      vendor_profile_id: vendorProfileId,
      service_code: l.pack.code,
      gift_kind: l.pack.kind,
      bundle_code: l.bundle ? l.bundle.code : null,
      quantity: l.qty,
      packs_each: l.bundle ? l.bundle.quantity : 1,
      credits_per_pack: l.pack.credits,
      unit_price_php: l.unitCentavos / 100,
      price_basis: l.bundle ? 'bundle' : 'list',
      created_by: userId,
    })),
  );
  if (lErr) {
    await undoOrder('the order lines failed');
    return err('Could not start the order. Please try again.');
  }

  const { error: pErr } = await moneyWriter.from('payments').insert(
    paymentRowFor(
      { userId, verifiedOrderId: orderId },
      {
        amount_php: totalPhp,
        channel,
        reference_number: null,
        screenshot_url: null,
        paid_at: manilaTodayISO(),
      },
    ),
  );
  if (pErr) {
    await undoOrder('the payment row failed');
    return err('Could not start the payment. Please try again.');
  }

  revalidatePath('/vendor-dashboard/shop/promote');
  redirect(payPath(referenceCode));
}
