## 2026-12-21 · feat(makers): the Jewellery Maker is on sale (RING_MAKER_PLAN R5)

Owner, verbatim: *"make ring maker and other makers live"*.

- **Jewellers can get the Ring Maker in the Toolkit** as the *Jewellery Maker*, a maker paid by the month or the year, with the makers' 7-day free trial once per shop. It shows only to shops with an engagement ring, wedding ring, bridal jewellery, bridal headpiece or flower girl tiara card.
- **Set once for your shop**: Shop › Specialized tools › Jewellery Maker opens the jeweller's library: metals with purity and price per gram (dated), stones, shapes, settings, band profiles and finishes, engraving and resizing, a size scale (ISO or the shop's own chart), house rules and the logo on the floor. A shop that has not bought it is sent to the Toolkit item; its saved library is kept.
- **Couples** can now design their rings from the chat ＋ of any shop that holds it.
- Migration `20271388725076_jewellery_maker_on_sale.sql` turns on the two stored catalog rows (`vendor_tool_jewelry_tool`, `vendor_tool_jewelry_tool_year`) and refreshes their description. No amount changes; the prices are the owner's 1 Dec ruling, read from the catalog.
- 🔒 `lib/the-jewellery-maker-is-on-sale.test.ts`; the Toolkit, trial and maker tests now count the Jewellery Maker.

SPEC IMPACT: RING_MAKER_PLAN_2026-12-12 R5 done; the Ring Maker is live.
