import { AI_TIER_SKU, type AiPriceTier } from '@/lib/setnayan-ai-type-pricing';
import { papicPackName } from '@/lib/shop-gifts';

/**
 * 🍎 THE APP STORE PRODUCTS — the ONE file that names them.
 *
 * Owner, 2026-10-18 (DECISION_LOG "IN-APP PURCHASE — THE FIVE DECISIONS"),
 * verbatim: *"Yes — use all five in-app purchase recommendations and start the
 * in-app purchase build."* So:
 *
 *   (1) Sold in the iPhone app first: Papic credits, Event Pro, Live Watch.
 *       Setnayan AI is a second wave; supplier plans stay web-only.
 *       ↳ The second wave (owner 2026-10-23): Setnayan AI, Music Maker, Patiktok,
 *         Thank You and the Mood Board pack — see the end of IAP_PRODUCTS. The Mood Board pack
 *         (`mood_board_renders_50`) was RETIRED with the renders (owner 2026-10-26) — its id is never reused.
 *         The Thank You product (`papic_thank_you`) was RETIRED when the Thank-You Video went free (owner 2026-10-26,
 *         "let us remove thank you from the inapp purchase" → "make it free for now") — listed in
 *         `RETIRED_IAP_PRODUCT_IDS`, never reused.
 *       ↳ The eleven Event Pro PART products (`hub_part_*`, 2026-10-22) were RETIRED before any was sold (owner
 *         2026-10-26, "just have the upgrade Event Pro") — Event Pro is sold whole; their ids are listed in
 *         `RETIRED_IAP_PRODUCT_IDS` and never reused.
 *   (2) Pro is offered in the app ONLY at ✓ Apply.
 *   (3) Pro and Live Watch are ONE purchase for the CURRENT event — a
 *       CONSUMABLE applied to that event, never a subscription and never a
 *       non-consumable (Apple sells a non-consumable once per Apple ID, for
 *       life, so a second event could never buy it).
 *   (4) ⚠ SUPERSEDED 2026-10-28 (DECISION_LOG "ONE PRICE EVERYWHERE = THE APP
 *       STORE PRICE"). Was: App Store price = web ÷ 0.85, rounded UP to Apple's
 *       next point. Now, owner verbatim: *"we make the price in app store and
 *       website same"* · *"we follow apple prices as our price"* — ONE price: the
 *       owner picks the Philippine App Store price point and sets the SAME figure
 *       as the website price in Admin › catalogue. Apple's price points are
 *       Apple's and the catalogue is the admin's — this file types neither.
 *       `appStorePriceMatchesWeb` is the check a sale is held to.
 *   (5) Papic credit packs: 100 · 500 · 1,000 · 5,000 · 10,000.
 *       ↳ ⚠ SUPERSEDED 2026-11-03 (DECISION_LOG "PAPIC IS THREE PACKS"): Papic is sold as THREE packs only —
 *         150 · 1,000 · 3,000 credits (one price on web and in the app — the figures live in the catalogue only). The five
 *         `papic_credits_*` products are RETIRED (`RETIRED_IAP_PRODUCT_IDS`, ids never reused) and three new
 *         `papic_pack_*` products sell the packs. New ids, not a reprice of `papic_credits_1000`, because the
 *         owner retired all five by name.
 *
 * 💰 FINAL PRICE SHEET (owner 2026-11-04, DECISION_LOG "FINAL PRICE SHEET — ONE PRICE, APPLE AND WEBSITE"; *"same price
 * for both"*). The app sells: Event Plus (`event_plus`, new — EVENT_PLUS, Papic credits (catalogue row; 1,000 since owner 2026-11-13) + Setnayan AI) · Event Pro
 * (`event_pro`, new — COUPLE_WEBSITE_PRO, Papic credits (catalogue row; 2,000 since owner 2026-11-13) + everything Plus has) · Papic Small / Medium / Large · Live
 * Watch · Music Maker · Patiktok. RETIRED from sale (ids forever; an already-charged transaction still delivers through
 * `iapProductForDelivery` in lib/iap/products-delivery.ts): `event_hub_pro` (replaced by `event_pro`, owner 2026-11-02)
 * and the four Setnayan AI products (owner 2026-11-04, *"Setnayan ai no separate purchase will be part of event plus and
 * event pro"*).
 *
 * 🔑 NO PRICE LIVES HERE. The app shows the price StoreKit returns
 * (`Product.displayPrice`); the web keeps `platform_retail_catalog_v2`. Two
 * numbers, one item, never side by side (prototype
 * `in_app_purchase_screens_2026-10-17_fable.html`, "Under the sheet").
 *
 * 🔑 THE CREDIT COUNT IS A CLAIM THE SERVER RE-CHECKS. A product's `credits`
 * is what its App Store name promises ("Papic · 500 credits"); the points
 * actually granted come from `papic_pass_tiers` through the existing activation
 * hook. The intent step refuses a Papic product whose tier no longer grants
 * exactly this many (`papicCreditsMatch`), so an admin edit to the ladder can
 * never make the App Store name lie.
 *
 * ⚠ PRODUCT IDS ARE FOREVER. App Store Connect never lets a deleted product id
 * be reused. Rename the display name freely; never edit an id below once it
 * exists in App Store Connect — add a new one.
 */

/**
 * `COUPLE_WEBSITE_PRO_SERVICE_KEY` (lib/couple-website-pro.ts), spelled here
 * because that module reaches the server-only admin client and this one is
 * read by the iPhone app's client sheets. products.test.ts holds the two equal.
 */
const EVENT_HUB_PRO_SERVICE_KEY = 'COUPLE_WEBSITE_PRO';

export type IapProductKind =
  /** Event Pro (COUPLE_WEBSITE_PRO) — and the retired `event_hub_pro` that sold the same code. */
  | 'event-hub-pro'
  /** 💰 Event Plus (owner 2026-11-04): one per event; never sold to an event that already has Pro. */
  | 'event-plus'
  /** 💎 Event Ultra (owner 2026-11-13): one per event; everything in Pro + Live Watch + canvas + 12-month originals (Patiktok left the copy 2026-11-20). */
  | 'event-ultra'
  | 'live-watch'
  | 'papic-credits'
  /** 🍎 23 Oct: one unlock for the CURRENT event, never sold twice. None is on sale now: Setnayan AI and Thank You retired, Music Maker and Patiktok retired 2026-11-20. */
  | 'event-unlock'
  /** 💝 A SHOP's gift (owner 2026-11-04, "they can purchase inside apple as well"): lands in the shop's gift stock exactly
   *  like a web gift — never a couple's purchase. Only `IAP_SUPPLIER_GIFT_PRODUCTS` carry it. */
  | 'supplier-gift';

export type IapProduct = {
  /** The App Store Connect product id. */
  productId: string;
  /** Our catalogue code — the `orders.service_key` the activation path keys on. */
  serviceKey: string;
  kind: IapProductKind;
  /** Apple's type. Every item here is CONSUMABLE (rulings 3 and 5). */
  appleType: 'consumable';
  /** The App Store display name the owner types in App Store Connect. */
  appStoreName: string;
  /** Papic packs: the credits this product's name promises. */
  credits: number | null;
  /**
   * ✦ The RETIRED Setnayan AI products only (owner 2026-10-23, "four consumables, one per web tier"; retired from sale
   * 2026-11-04, still delivered — lib/iap/products-delivery.ts): the web price TIER this product was sold for. All four sell the SAME `SETNAYAN_AI` order (one activation, one ownership), each priced in App Store
   * Connect from its tier's catalogue row (`AI_TIER_SKU`). The server refuses a tier product for an event of another tier.
   */
  aiTier?: Exclude<AiPriceTier, 'E'>;
};

const PREFIX = 'com.setnayan.app.';

/**
 * 📸 THE THREE PAPIC PACKS (owner 2026-11-03): `[credits, catalogue code, App Store name]`. Prices are NOT here — App
 * Store Connect holds Apple's and `platform_retail_catalog_v2` the web's, and they are the same figure (owner 2026-11-04
 * sheet). 🏷 The names carry NO number (owner 9 Dec 2026: a name stays true when a size changes): Papic Small · Medium ·
 * Large, the catalogue's own titles. The product ids keep their credits — an id is never renamed. The size shows beside
 * the name wherever a person reads it (`iapProductLabel`).
 */
const PAPIC_PACKS = [
  [150, 'PAPIC_GUEST_150', 'Papic Small'],
  [1_000, 'PAPIC_GUEST_1K', 'Papic Medium'],
  [3_000, 'PAPIC_GUEST', 'Papic Large'],
] as const;

export const IAP_PRODUCTS: readonly IapProduct[] = Object.freeze([
  /* 💰 Event Plus and Event Pro (owner 2026-11-02 ids, DECISION_LOG "IN THE APP, EVENT PLUS = …"; names and one
     price 2026-11-04). `event_pro` replaces `event_hub_pro` (retired, still delivered — products-delivery.ts). */
  {
    productId: `${PREFIX}event_plus`,
    serviceKey: 'EVENT_PLUS',
    kind: 'event-plus',
    appleType: 'consumable',
    appStoreName: 'Event Plus',
    credits: null,
  },
  {
    productId: `${PREFIX}event_pro`,
    serviceKey: EVENT_HUB_PRO_SERVICE_KEY,
    kind: 'event-hub-pro',
    appleType: 'consumable',
    appStoreName: 'Event Pro',
    credits: null,
  },
  /* 💎 Event Ultra (owner 2026-11-13, DECISION_LOG "EVENT ULTRA APPROVED — BUILD IT"). ⚠ The OWNER must create
     `com.setnayan.app.event_ultra` (consumable, "Event Ultra") in App Store Connect at the price point equal to the
     EVENT_ULTRA catalogue row; until he does, StoreKit returns no price and the app offers nothing (`storeSilent`). */
  {
    productId: `${PREFIX}event_ultra`,
    serviceKey: 'EVENT_ULTRA',
    kind: 'event-ultra',
    appleType: 'consumable',
    appStoreName: 'Event Ultra',
    credits: null,
  },
  {
    productId: `${PREFIX}live_watch`,
    serviceKey: 'LIVE_STUDIO',
    kind: 'live-watch',
    appleType: 'consumable',
    appStoreName: 'Live Watch',
    credits: null,
  },
  ...PAPIC_PACKS.map(
    ([credits, serviceKey, name]): IapProduct => ({
      productId: `${PREFIX}papic_pack_${credits}`,
      serviceKey,
      kind: 'papic-credits',
      appleType: 'consumable',
      appStoreName: name,
      credits,
    }),
  ),
  /*
   * 🗑 NO ONE-PER-EVENT UNLOCKS ARE ON SALE ANY MORE. Music Maker (`music_maker`, PAKANTA) and Patiktok (`patiktok`,
   * PATIKTOK_COMPILER) were the last (owner 2026-10-23, "five more Apple products") and were RETIRED 2026-11-20 (owner,
   * *"Retire Patiktok and Music Maker ( we do not want to serve this anymore)"*) — delivery only, in
   * lib/iap/products-delivery.ts `RETIRED_EVENT_PRODUCTS`. Never re-add them here, never reuse their ids.
   * 🗑 The four Setnayan AI products (`setnayan_ai`, `setnayan_ai_tier_b/c/d`) left sale 2026-11-04 — Setnayan AI comes
   * with Event Plus and Event Pro. They live in lib/iap/products-delivery.ts (delivery only); never re-add them here.
   * 🗑 `papic_thank_you` (PAPIC_ADDON_THANK_YOU) is RETIRED — the Thank-You Video is free for every event (owner
   * 2026-10-26). Kept in `RETIRED_IAP_PRODUCT_IDS`; never re-add it here, never reuse its id.
   */
  /* 🗑 `mood_board_renders_50` ("Mood Board · 50 renders") is RETIRED with Mood Board renders (owner 2026-10-26,
     "mood board render is no longer available. can we delete that?"). Never re-add it, and never reuse its id. */
]);

/**
 * 💝 THE SUPPLIER GIFT PRODUCTS (owner 2026-11-04, *"they can purchase inside apple as well"*): what a SHOP pays, in the
 * iPhone app, for ONE gift into its gift stock — the same stock a web gift lands in (`shop_gift_stock_entries`), given
 * to a couple the same way (Agree / a quote, out when their first payment clears). 📦 The price is the row's LIST price
 * (`retail_price_php`, never typed here; owner 14 Nov "Yes, at list price", 17 Nov "they all pay regular price") — in
 * App Store Connect each is the Philippine price point equal to that figure (build-sessions/APPLE-PRODUCTS-2026-11-22.md).
 * Apple sells a consumable ONE at a time, so the app sells single gifts; the 10 + 1 bundles stay on the web.
 *
 * ⚠ DELIBERATELY NOT IN `IAP_PRODUCTS`, so NOT in `IAP_PRODUCT_IDS` and NOT answered by `iapProductById`: a COUPLE's
 * purchase (event-scoped, coordinator-checked) can never reach a gift product. Only the shop branch of
 * `startAppStorePurchase` sells one (`iapSupplierGiftProductById`), and only the transaction reader delivers one
 * (`iapProductForDelivery`). The catalogue code is `serviceKey`; the ORDER is `vendor_gift__<code>` (`shopGiftServiceKey`).
 * Ids are FOREVER once created in App Store Connect.
 */
export type IapSupplierGiftProduct = IapProduct & { kind: 'supplier-gift' };

/** `kind` is a plain field of `IapProduct`, so comparing it does not narrow the product — this guard does. */
export function isIapSupplierGiftProduct(p: IapProduct): p is IapSupplierGiftProduct {
  return p.kind === 'supplier-gift';
}

export const IAP_SUPPLIER_GIFT_PRODUCTS: readonly IapSupplierGiftProduct[] = Object.freeze([
  ...PAPIC_PACKS.map(
    ([credits, serviceKey, name]): IapSupplierGiftProduct => ({
      productId: `${PREFIX}gift_papic_pack_${credits}`,
      serviceKey,
      kind: 'supplier-gift',
      appleType: 'consumable',
      appStoreName: `Gift · ${name}`,
      credits,
    }),
  ),
  ...(
    [
      ['gift_event_plus', 'EVENT_PLUS', 'Gift · Event Plus'],
      ['gift_event_pro', EVENT_HUB_PRO_SERVICE_KEY, 'Gift · Event Pro'],
      // 💎 Event Ultra as a gift (owner 2026-11-13, "Gifting Ultra: yes"). The OWNER creates it in App Store Connect at the
      // price point equal to the EVENT_ULTRA row's list price; not sellable until the supplier path is.
      ['gift_event_ultra', 'EVENT_ULTRA', 'Gift · Event Ultra'],
      // 🗑 No `gift_live_watch`: Live Watch is not a gift on the web (`ShopGiftKind` is Papic · Plus · Pro · Ultra, and the
      // 17 Nov "Gift prices" row lists only those), so an app gift could never be delivered "exactly like a web gift".
      // Dropped 22 Nov before it was created in App Store Connect.
      // 🗑 `gift_music_maker` (PAKANTA) and `gift_patiktok` (PATIKTOK_COMPILER) left with their products (owner 2026-11-20,
      // "Retire Patiktok and Music Maker") — ids in RETIRED_IAP_PRODUCT_IDS, never reused.
    ] as const
  ).map(
    ([id, serviceKey, name]): IapSupplierGiftProduct => ({
      productId: `${PREFIX}${id}`,
      serviceKey,
      kind: 'supplier-gift',
      appleType: 'consumable',
      appStoreName: name,
      credits: null,
    }),
  ),
]);

/** 💝 The shop gift a product id sells — the ONE lookup the shop branch of the purchase path uses. */
export function iapSupplierGiftProductById(productId: string | null | undefined): IapSupplierGiftProduct | null {
  if (!productId) return null;
  return IAP_SUPPLIER_GIFT_PRODUCTS.find((p) => p.productId === productId) ?? null;
}

/** 💝 The shop gift that sells this catalogue code (`EVENT_PLUS` → `gift_event_plus`) — what the gift sheet offers. */
export function iapSupplierGiftProductForCode(code: string | null | undefined): IapSupplierGiftProduct | null {
  if (!code) return null;
  return IAP_SUPPLIER_GIFT_PRODUCTS.find((p) => p.serviceKey === code) ?? null;
}

/**
 * A pack bought again and again (Papic credits): never refused as "owned", and left out of Restore's list of things
 * switched on (a restored pack is credits already spent or still there, not a feature).
 */
export function iapProductIsRepeatable(product: IapProduct | null | undefined): boolean {
  return product?.kind === 'papic-credits';
}

/**
 * 🗑 App Store products made in App Store Connect and RETIRED — never sold, never asked of StoreKit, never reused
 * (ids are forever). `mood_board_renders_50` predates this list and stays named in comments above.
 */
export const RETIRED_IAP_PRODUCT_IDS: readonly string[] = Object.freeze([
  // The eleven Event Pro parts (`hub_part_<part>`, made 2026-10-22, never attached to a version, never sold) — Event Pro is
  // sold whole (owner 2026-10-26). Plain ids only: the parts table they once mirrored is gone (22 Nov clean-up).
  ...['reveal', 'background', 'photos', 'style', 'motion', 'logo_qr', 'music', 'prints', 'post_event', 'own_scenes', 'address'].map(
    (part) => `${PREFIX}hub_part_${part}`,
  ),
  // The Thank-You Video went free for every event (owner 2026-10-26, "make it free for now").
  `${PREFIX}papic_thank_you`,
  // The Music Maker and Patiktok GIFTS left with their products (owner 2026-11-20, "Retire Patiktok and Music Maker").
  `${PREFIX}gift_music_maker`,
  `${PREFIX}gift_patiktok`,
  // The five `papic_credits_*` products retired 2026-11-03, and `event_hub_pro` + the four Setnayan AI products retired
  // 2026-11-04, are listed in lib/iap/products-delivery.ts (RETIRED_PAPIC_CREDIT_PRODUCT_IDS ·
  // RETIRED_EVENT_PRODUCT_IDS) — they still DELIVER an already-charged transaction, and are kept out of this
  // client-read file for the first-load budget.
]);

/** Every product id, for StoreKit's `Product.products(for:)`. */
export const IAP_PRODUCT_IDS: readonly string[] = IAP_PRODUCTS.map((p) => p.productId);

export function iapProductById(productId: string | null | undefined): IapProduct | null {
  if (!productId) return null;
  return IAP_PRODUCTS.find((p) => p.productId === productId) ?? null;
}

/** The product that sells this catalogue code (`COUPLE_WEBSITE_PRO` → `event_pro`). */
export function iapProductForServiceKey(serviceKey: string): IapProduct | null {
  return IAP_PRODUCTS.find((p) => p.serviceKey === serviceKey) ?? null;
}

/**
 * ✦ The Setnayan AI product for a web price tier. 🗑 Since 2026-11-04 Setnayan AI is NOT sold on its own (it comes with
 * Event Plus and Event Pro), so this answers null for every tier — a page that drew an Apple door from it draws none.
 */
export function iapSetnayanAiProductForTier(tier: AiPriceTier | null | undefined): IapProduct | null {
  if (!tier || tier === 'E') return null;
  return IAP_PRODUCTS.find((p) => p.aiTier === tier) ?? null;
}

/**
 * The catalogue row an Apple price is checked against (ruling 4, one price everywhere) — the product's own code, except a
 * (retired) Setnayan AI tier product being delivered, which is checked against its tier's row (`AI_TIER_SKU`, the one tier → row map the web
 * charges from).
 */
export function iapPriceRowFor(product: IapProduct): string {
  return product.aiTier ? (AI_TIER_SKU[product.aiTier] ?? product.serviceKey) : product.serviceKey;
}

/** The Papic packs, smallest first — the stepper walks exactly these. */
export const IAP_PAPIC_PRODUCTS: readonly IapProduct[] = IAP_PRODUCTS.filter(
  (p) => p.kind === 'papic-credits',
).sort((a, b) => (a.credits ?? 0) - (b.credits ?? 0));

/**
 * How far an App Store sale may sit from the website price and still be "the same price" (ruling 4, as superseded
 * 2026-10-28): ₱0.50.
 *
 * Why that figure: Philippine App Store price points are whole pesos, so two DIFFERENT points are at least ₱1 apart —
 * anything under ₱1 cannot hide a wrong point. What it must absorb is rounding only: Apple reports the price in
 * milli-units and `chargedPhp` rounds it to the centavo, and the catalogue stores centavos. Half a peso is clear of
 * both and strictly below the smallest real gap.
 */
export const APP_STORE_PRICE_TOLERANCE_PHP = 0.5;

/**
 * Is what Apple charged THE website price (ruling 4: one price everywhere)? `webPhp` is what a website buyer pays for
 * the same item — the catalogue row, grossed by the effective VAT rate (0 today). Null when there is nothing to
 * compare (a missing or non-positive figure on either side): a guessed verdict is worse than none.
 */
export function appStorePriceMatchesWeb(
  applePhp: number | null | undefined,
  webPhp: number | null | undefined,
): boolean | null {
  const ok = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
  if (!ok(applePhp) || !ok(webPhp)) return null;
  return Math.abs(applePhp - webPhp) < APP_STORE_PRICE_TOLERANCE_PHP;
}

/**
 * 🏷 A product as a person reads it in the app: its App Store name and, for a Papic pack, its size beside it —
 * "Papic Small · 150 credits", "Gift · Papic Small · 150 credits" (`papicPackName`). Every other product is its name.
 */
export function iapProductLabel(product: Pick<IapProduct, 'appStoreName' | 'credits'>): string {
  return product.credits !== null ? papicPackName(product.appStoreName, product.credits) : product.appStoreName;
}

/**
 * Does the Papic tier still grant exactly what the App Store name promises?
 * `tierPoints` null = the tier is missing or retired → not on sale.
 */
export function papicCreditsMatch(product: IapProduct, tierPoints: number | null): boolean {
  // 💝 A Papic GIFT promises its credits too ("Gift · Papic Small" holds 150).
  if (product.kind !== 'papic-credits' && !(product.kind === 'supplier-gift' && product.credits !== null)) return true;
  return tierPoints !== null && product.credits === tierPoints;
}

/**
 * The payment `channel` and the order's `payment_method_key` of every App Store purchase — ONE spelling, read by
 * the fulfilment (`fulfil.server.ts` `APP_STORE_CHANNEL`) and by Home's "bought in the app" (`where-bought.ts`).
 */
export const APP_STORE_CHANNEL_KEY = 'app_store';
