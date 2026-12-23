## 2026-12-23 · feat(bouquet-maker): the Bouquet Maker goes on sale (plan B3)

Owner, verbatim: *"Put Bouquet on sale"*.

- **Florists can get the Bouquet Maker in the Toolkit**, a maker paid by the month or the year, with the 7-day free
  trial every maker has, while their shop is on Pro or Ultra. It shows only to shops with a Bridal bouquet, Florals,
  Garden wedding florist or Beach wedding florist card (`BOUQUET_KINDS`, read from the owner's ruled list).
- **Set once for your shop**: Shop › Your widgets › Bouquet Maker opens the florist's library and its own prices. A shop
  that has not bought it is sent to the Toolkit item; its saved library is kept.
- **Brides** can now design their bouquet from the chat ＋ of any florist that holds it and has set it up.
- Migration `20271390968424_bouquet_maker_on_sale.sql` turns on the two stored catalog rows (`vendor_tool_bouquet_tool`,
  `vendor_tool_bouquet_tool_year`) and refreshes their description. No amount is written or changed; the prices are the
  owner's 1 Dec ruling, read from the catalog.
- 🔒 The Bouquet Maker's "not on sale" guards now pin it on sale; the Toolkit, trial and maker tests count it.

SPEC IMPACT: BOUQUET_MAKER_PLAN_2026-12-22 B3 done; the Bouquet Maker is live.
