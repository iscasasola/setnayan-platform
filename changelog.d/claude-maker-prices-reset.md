## 2026-12-01 · feat(catalog): the maker prices are reset, and four more makers are priced (stored off)

Owner, 1 Dec (specs DECISION_LOG f9c3ff81). Migration `20271373136246_maker_prices_reset_and_four_makers_priced.sql` writes each maker's month and year price into `vendor_billing_catalog`. The year is 10× the month. The amounts live in the migration and the ruling, not in code.

- Cake and Attire (gown) get new prices and stay on sale. Shoe gets new prices and stays off.
- New rows, all stored **inactive** because these makers are not built: Bag (`bag_tool`), Stylist for event styling (`styling_tool`), Bouquet (`bouquet_tool`) and Jewellery (`jewelry_tool`). Each has a month row `vendor_tool_<key>` and a year row `vendor_tool_<key>_year`.
- The price write is unconditional on these SKUs. A re-run never turns a row on or off.
- `vendor_maker_sku_months` now knows the four new makers' SKUs (1 month or 12).
- The four new makers are not wired into the Toolkit. Each goes on sale when it ships, by turning its rows on and adding it to `MAKER_STORE_TOOLS`.

New DB test: `tests/db/maker-prices-reset-and-four-makers-priced.db.test.ts`. Sabotage-checked: a `DO NOTHING` upsert, an active Bag row, and a missing year SKU each turn it red.

SPEC IMPACT: None. DECISION_LOG f9c3ff81 already records the prices.
