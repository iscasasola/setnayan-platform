## 2026-12-01 · feat(toolkit): the makers are paid by the month or the year, on Pro or Ultra only

The owner ruled on 1 Dec (specs DECISION_LOG 2026-12-01, e3d4af51) that the Cake Maker and the Attire (Gown) Maker are no longer a one-time Toolkit purchase. Each is now a subscription, paid by the month or by the year, and opens only while the shop is on Pro or Ultra. Prices are read from the catalog only.

- **Catalog** (migration `20271372611358_makers_are_monthly_or_yearly_on_pro_or_ultra`):
  - The month row keeps its SKU (`vendor_tool_<tool>`) and loses its "one-time" wording.
  - A new year row is added for each maker (`vendor_tool_<tool>_year`).
  - The owner's amounts are written beside a citation of the ruling.
  - The Shoe Maker's two rows are added INACTIVE, because it is not built yet.
- **Term:** one calendar month on the Manila calendar, the same rule as the supplier plans (`vendor_plan_term_end`). A year is 12 such months.
  - When a maker order becomes paid, `orders_stamp_maker_term` writes `orders.expires_at` once.
  - A renewal paid while a term is still running starts when that term ends. A renewal paid after it ends starts at the payment.
  - Nothing renews by itself.
- **Gate:** `vendor_store_tool_open` opens a maker when a paid term covers now and the shop is on Pro or Ultra (`vendor_maker_plan_open`). Plus no longer opens a maker.
  - Song bank, Papic challenge and 3D plan are unchanged.
  - Admins still open every maker free from Studio › Makers.
- **Toolkit:**
  - A maker shows its price per month and per year, with "Pay for a month" as the main button and "Pay for a year" beside it.
  - While a term runs, the maker reads "Runs to <date>" and offers "Add a month" and "Add a year".
  - Below Pro, it shows the Pro-or-Ultra notice and the See plans button.
  - The words come from `lib/supplier-store.ts` and `lib/special-tools.ts`; the plan table gets a new `TIER_CAPS[tier].makers` entry.
- **Reminder:** the existing 7-day renewal email (`subscriptions_due_for_renewal_reminder`) now names the maker and links to its Toolkit page. This is not a new email.
- **iPhone app:** a maker cannot be bought inside the app. The Toolkit's buy buttons are `data-web-only`, and `/pay` refuses a non-booking-fee order in the store shell.
- **Nobody is grandfathered:** prod had 0 orders for either maker SKU on 1 Dec.
- **Guards:** `lib/makers-are-monthly-or-yearly.test.ts` and `tests/db/makers-are-monthly-or-yearly-on-pro-or-ultra.db.test.ts`. Three sabotage checks were each seen red.

SPEC IMPACT: None new. This builds DECISION_LOG 2026-12-01 e3d4af51 as ruled. The corpus should mark that row as built once this is live.
