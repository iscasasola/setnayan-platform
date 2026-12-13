# Apple in-app purchases: the final list for the App Store submission (22 Nov 2026)

**Prices** were read from `platform_retail_catalog_v2.retail_price_php` in production, SELECT only, at
2026-11-22 10:06 UTC. Nobody typed them. Re-measure before you act:

```sql
select service_code, title, retail_price_php, is_active
from platform_retail_catalog_v2
where service_code in ('EVENT_PLUS','COUPLE_WEBSITE_PRO','EVENT_ULTRA','LIVE_STUDIO',
                       'PAPIC_GUEST_150','PAPIC_GUEST_1K','PAPIC_GUEST');
```

**One price everywhere** (owner, 28 Oct and 4 Nov). The App Store price of each product is the Philippine price point
equal to the website figure. The app never shows a typed price; it shows what StoreKit returns.

**Which row decides each price (newest first):**
- **App = web, one price.** The 4 Nov "FINAL PRICE SHEET — ONE PRICE, APPLE AND WEBSITE" row superseded the same
  day's "APP PRICES APPROVED" (app costs more). The 10 Nov "APP STORE EVENT PRO = ₱5,690 — THE SAME AS THE WEB" row
  confirmed it.
- **Event Pro = ₱5,490.** Owner approved #8004 on 21 Nov ("OWNER READ THE THREE MONEY CARDS": Event Pro ₱5,490,
  Ultra ₱9,990, Plus ₱2,990, gift = list price). Production's catalogue still reads ₱5,690 until #8004 is deployed.
- **A gift costs the list price.** Rows: 14 Nov "SINGLE GIFTS STAY, AT LIST PRICE", 17 Nov "Gift prices: regular
  price + 10+1 bundles", 17 Nov "Event Ultra can be bought", 20 Nov "#8004 REVIEW" (Event Pro gift = ₱5,490), 21 Nov
  #8004 approval. These supersede the 4 Nov gift prices (₱90 · ₱449 · …). `gift_price_php` is not a price anywhere.
- **Who may gift:** any shop, Free or Verified. The 14 Nov row superseded "Verified pays the gift price", and the web
  store has no tier gate. An app gift follows the web.

**The code list** is `apps/web/lib/iap/products.ts`.

⚠ **Event Pro timing (controller, 22 Nov: owner's call).** The owner types Event Pro AND Gift · Event Pro as ₱5,490 in
App Store Connect NOW. In-app purchases stay OFF until the new build is approved, and #8004 is live before the switch
is turned on (the submit order below), so no sale ever sees ₱5,490 against a ₱5,690 catalogue. (Each App Store sale is
checked against the catalogue, `appStorePriceMatchesWeb`; a mismatch would be logged as a price fault, the sale still
completing.)

**13 Apple products:** 7 couple + 6 gifts (no `gift_live_watch`).

## Display names: no number in a name (owner, 9 Dec 2026)

Product names must stay true when a size, count or price changes, so no number goes in a name. **Product ids never
change**; only the display names in App Store Connect move. ⚠ **Owner action:** rename each product below in App Store
Connect (every localisation's Display Name). The app already shows the new names, with each Papic pack's size beside
the name (`iapProductLabel`, e.g. "Papic Small · 150 credits"), and the website catalogue gets the same titles by the
migration `papic_packs_are_small_medium_large`.

| Was | Now | Product ids (unchanged) |
|---|---|---|
| Papic 150 · Papic 1000 · Papic 3000 | **Papic Small · Papic Medium · Papic Large** | `papic_pack_150` · `papic_pack_1000` · `papic_pack_3000` |
| Gift · Papic 150 · 1000 · 3000 | **Gift · Papic Small · Gift · Papic Medium · Gift · Papic Large** | `gift_papic_pack_150` · `_1000` · `_3000` |
| Event Plus · Event Pro · Event Ultra | **Event Plus · Event Pro · Event Ultra** (unchanged) | `event_plus` · `event_pro` · `event_ultra` |
| Gift · Event Plus · Pro · Ultra | unchanged | `gift_event_plus` · `gift_event_pro` · `gift_event_ultra` |
| Plus · Pro · Ultra (supplier plans) | **Supplier Plus · Supplier Pro · Supplier Ultra** | `supplier_plus_monthly` · `supplier_pro_monthly` · `supplier_ultra_monthly` |

The 10 + 1 bundles have no Apple product (see below); on the website they read "Papic Small · 10 + 1" etc.
A plan's size (storage, members, cards) is never in its name: it is a separate line read from `TIER_CAPS`
(`apps/web/lib/vendor-tier-caps.ts`), and the supplier plan prices are read from `vendor_billing_catalog`.

## Submit order

1. This PR merges (its migration: Ship's SHIP, then the controller's GO).
2. Build 9 is archived and uploaded (the owner confirms the last uploaded number first; see Build number).
3. The 13 products are in App Store Connect at the prices below and attached to the version; the detach list is done.
4. Submit for review.
5. **#8004 is LIVE** (Event Pro ₱5,490 and its gift in the production catalogue; `GIFT_BUNDLE_EVENT_PRO` = 10 × Event Pro
   by its own migration, or that one bundle is simply not offered in the app).
6. Only then: **switch `NEXT_PUBLIC_APPLE_IAP_ENABLED` on**, after the build is approved.

## Couple products (on sale)

| Product id | Display name | Catalogue code | Price (catalogue) |
|---|---|---|--:|
| `com.setnayan.app.event_plus` | Event Plus | `EVENT_PLUS` | ₱2,990 |
| `com.setnayan.app.event_pro` | Event Pro | `COUPLE_WEBSITE_PRO` | **₱5,490** (21 Nov; catalogue reads ₱5,690 until #8004 deploys) |
| `com.setnayan.app.event_ultra` | Event Ultra | `EVENT_ULTRA` | ₱9,990 |
| `com.setnayan.app.live_watch` | Live Watch | `LIVE_STUDIO` | ₱1,990 |
| `com.setnayan.app.papic_pack_150` | Papic Small | `PAPIC_GUEST_150` | ₱99 |
| `com.setnayan.app.papic_pack_1000` | Papic Medium | `PAPIC_GUEST_1K` | ₱499 |
| `com.setnayan.app.papic_pack_3000` | Papic Large | `PAPIC_GUEST` | ₱999 |

## Supplier gift products (on sale in this build: a shop buys gift stock in the app)

| Product id | Display name | Catalogue code | Price (catalogue list price) |
|---|---|---|--:|
| `com.setnayan.app.gift_event_plus` | Gift · Event Plus | `EVENT_PLUS` | ₱2,990 |
| `com.setnayan.app.gift_event_pro` | Gift · Event Pro | `COUPLE_WEBSITE_PRO` | **₱5,490** (as Event Pro) |
| `com.setnayan.app.gift_event_ultra` | Gift · Event Ultra | `EVENT_ULTRA` | ₱9,990 |
| `com.setnayan.app.gift_papic_pack_150` | Gift · Papic Small | `PAPIC_GUEST_150` | ₱99 |
| `com.setnayan.app.gift_papic_pack_1000` | Gift · Papic Medium | `PAPIC_GUEST_1K` | ₱499 |
| `com.setnayan.app.gift_papic_pack_3000` | Gift · Papic Large | `PAPIC_GUEST` | ₱999 |

⚠ **Owner action: re-point the gift prices.** On 4 Nov the gift price points were set from the old gift price
(₱90 · ₱449 · ₱899 · ₱1,790 · ₱2,690 · ₱5,190). Since 14 Nov a gift costs the list price, so each gift product's
Philippine price point must be changed to the figure in the table above. `gift_event_ultra` must be **created** if
it is not in App Store Connect yet: type Consumable, at ₱9,990.

⚠ **No `gift_live_watch`.** Live Watch is not a gift on the web (gifts are Papic, Plus, Pro and Ultra only), so the
app cannot sell one. Do not create it. If it already exists, detach it.

### How a shop pays in the app: line by line (owner, 22 Nov)

- The in-app gift cart pays **one Apple payment per cart line**. Each line is ONE purchase of its `gift_*` product with
  a **quantity of 1–10** (StoreKit's limit). Face ID once per line. The website cart stays one payment.
- A **10 + 1 bundle** is its gift bought with **quantity 10**. Setnayan delivers the catalogue's `bundle_quantity` (11).
  There are **no Apple products for bundles**, so nothing more to create in App Store Connect.
- Apple charges the product's price × the quantity. A bundle row in the catalogue is already 10 × the list price, so the
  two agree. This needs one Sandbox purchase of quantity 2 or more to confirm that Apple's signed `price` is per unit; if it
  is the total, the "App Store price differs" fault log fires and the gift still lands.
- Only build 9 and later (`SetnayanIAP/3`) is shown the gift store. Build 8 and older still sell the couple products.
- ⚠ **`GIFT_BUNDLE_EVENT_PRO` must become 10 × Event Pro when Event Pro goes to ₱5,490** (#8004 does not change the
  bundle). Until then its paid count is not 10, so the app does not offer that one bundle (single Event Pro gifts are
  unaffected). That is a catalogue change by migration, flagged to Ship, not typed here.

⚠ **Apple price points are not verified here.** Nobody in a session can see Apple's PH price list. In App Store
Connect, with the Philippines as the base country, each figure above must be offered exactly. If one is not, stop and
say which; never pick a nearby point (one price everywhere means the website would change instead).

## Detach in App Store Connect (remove from sale; ids are forever, so never delete or reuse them)

| Product id | Why |
|---|---|
| `com.setnayan.app.papic_credits_100` · `_500` · `_1000` · `_5000` · `_10000` | Replaced by the three Papic packs (3 Nov). Already-paid ones still deliver. |
| `com.setnayan.app.setnayan_ai` · `setnayan_ai_tier_b` · `_tier_c` · `_tier_d` | Setnayan AI comes with Event Plus and Event Pro (4 Nov). Already-paid ones still deliver. |
| `com.setnayan.app.event_hub_pro` | Replaced by `event_pro` (4 Nov). Already-paid ones still deliver. |
| `com.setnayan.app.music_maker` · `com.setnayan.app.patiktok` | Retired (owner, 20 Nov). Already-paid ones still deliver. |
| `com.setnayan.app.gift_music_maker` · `com.setnayan.app.gift_patiktok` | Left with their products (20 Nov). |
| `com.setnayan.app.gift_live_watch` (only if it was created) | Live Watch is not a gift. |
| `com.setnayan.app.papic_thank_you` | The Thank-You Video is free (26 Oct). |
| `com.setnayan.app.mood_board_renders_50` | Mood Board renders retired (26 Oct). |
| `com.setnayan.app.hub_part_*` (11) | Event Pro is sold whole (26 Oct). Never attached to a version. |

## Build number

`CURRENT_PROJECT_VERSION` is now **9** (build 8 was already uploaded). The owner confirms the last uploaded number in
App Store Connect. If it is higher than 8, bump again.
