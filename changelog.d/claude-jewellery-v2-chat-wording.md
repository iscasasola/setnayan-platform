## 2026-12-22 · feat(makers): the chat's jewellery tile and invite follow what the shop makes (Jewellery Maker V2)

Owner, verbatim: *"keep building the next versions of the makers"*. With earrings, necklaces and headpieces under the same tool, a shop that makes more than rings no longer asks couples to "Design a ring".

- **Rings-only shops are unchanged**: the couple's ＋ tile still says *Design a ring*, the shop's says *Ask for a ring design*, and the invite is the same ring invite word for word.
- **Shops that make more pieces**: the couple's tile says *Design jewellery* and names the pieces (e.g. "Rings, earrings and necklaces"); the shop's tile says *Ask for a jewellery design*; the invite card reads *Design your jewellery with us* · Jewellery Maker · *Design your jewellery*. A shop that makes one other piece names it (*Design earrings*, *Design a necklace*, *Design a headpiece*). The maker's own screen title uses the same words.
- Invites already in chats read as before. No migration. No price, fee or rule changes.
- 🔒 `lib/the-jewellery-tile-follows-what-the-shop-makes.test.ts`.
