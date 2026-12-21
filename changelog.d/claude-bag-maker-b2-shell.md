## 2026-12-21 · feat(bag-maker): the Bag Maker in the app — shell, designer, matching and copies (plan B2–B4)

Owner, 21 Dec 2026: "make ring maker and other makers live".

- New maker `bag` in the registry (`lib/makers.ts`), sold in the Toolkit as `bag_tool` (a month or a year, Pro or
  Ultra, like every maker) and shown only to shops with a "Bridal bags & clutches" card. Its two stored price rows stay
  OFF in this change, so the Toolkit says "Price not set yet" to bag shops until the switch-on PR.
- Shop › Your widgets › Bag Maker: the shop ticks the shapes, materials, closures, hardware, straps and details it
  makes, the sizes it sews and how many entourage copies it takes, and types its own prices (empty = not priced).
- In the chat: the bride's ＋ › "Design a bag" and the shop's ＋ › For your service › "Ask for a bag design" (invite
  card). The designer draws the bag in 3D (the approved B4 prototype, ported) on a stand or in a hand, open or shut,
  with every copy side by side; Basic, Complete and Expert levels; her Mood Board colours first; "Match my gown"
  (colour, fabric and lace only, from her own gown design in this event); named copies for the entourage; a Check step
  whose blocking rules stop Send.
- The design lands as a card. The bride sees her rows and "Your bag maker prices this design in the chat" — never a
  price. The shop sees the same rows and Make a quote, prefilled from its own list; parts it has not priced are named
  in the note, never guessed.
- Admin › Studio › Makers opens the Bag Maker on the sample shop, sending nothing.
- Migration: the bridal bags "Style" list gains Box, Frame purse, Half-moon, Top-handle, Bucket and Mini crossbody;
  new tables `vendor_bag_makers` (one row per shop) and `bag_designs` (no price column), both with RLS.
- Her sent bag designs are in her personal data export.

SPEC IMPACT: None (implements BAG_MAKER_PLAN_2026-12-12 B2–B4 as written; decisions listed in the PR).
