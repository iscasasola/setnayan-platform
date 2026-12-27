## 2026-12-27 · feat(admin): Integrity watch shows paid access with nothing behind it

- New **Paid access** tab on Admin › Integrity watch, with its own row on the Work desk. It lists paid features that are on with no payment, purchase, gift or free grant behind them, and paid orders whose confirmed payments come to less than was owed.
- A payment counts as confirmed by the team only when the person who confirmed it is on the team, or the order's ledger holds the team's approval. Photo credits, on events and in a supplier's wallet, are matched to their order's event or shop and to the number that order gave.
- Look only: it changes no order and no access, and sends no new email.
- A read that fails says "We couldn’t check …", names the part, and shows "—" instead of a count. It never reads as clean.
- The tab row scrolls inside itself on a phone, so five tabs no longer push the page wide.
- No migration. Tests cover each legitimate source staying quiet, each bad case being listed, and each failed read being said.

SPEC IMPACT: None. The payment and access rules are unchanged; this only checks them.
