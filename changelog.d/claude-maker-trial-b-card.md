## 2026-12-01 · feat(toolkit): keep a maker by card — saved through Maya Vault, renews by itself (switched off)

Owner rulings (specs DECISION_LOG 723109bc · f22db349), approved drawing
`prototypes/maker_free_trial_card_on_file_2026-12-01` rev 3 frames 5, 7, 8, 11. PR B of three (A: the trial · C: the
renewal job). **Inert until an admin turns on `maya_vault_enabled`** — Maya has not issued the Vault keys yet.

- **Keep it → Card** (frame 5): Monthly or Yearly, then Card (renews by itself) or GCash or BDO (you pay each time).
  The card boxes go **straight from the browser to Maya** (`tokenizeMayaCard`, Vault public key); our server receives
  only Maya's one-time token. The terms ("Today · Then … on the 10th · Renews automatically · Cancel anytime") are said
  before the card is saved. Pay and Save: link the card (3DS while the supplier is here), then charge the first period.
- The charge is an ordinary `maya_checkouts` row (`vault_card_id` set), so the **shipped settle path approves it**, the
  shipped receipt is sent, and the admin desk sees it. Once approved the maker **renews by itself**
  (`vendor_maker_subscriptions`).
- **Paid by card** (frame 7): Runs to · Renews on … for ₱…, the card with Change, **Turn off renewal** (one tap),
  Information "Cancel anytime … No part-month refunds", and **Receipts** (each paid period, opening its receipt).
- **Renewal off** (frame 8): Open to …, Not charged again, Remove card, **Turn renewal back on**.
- **Price notice** (frame 11): a maker price rise in `vendor_billing_catalog` writes a notice effective in 30 days
  (trigger); the page says it and every card subscriber is emailed once (`runMakerPriceNoticeEmails`).
- Admin › Integrations: a **Maya Vault** card — its key pair and the "Suppliers can keep a maker by card" switch
  (intents on `saveMayaConfig`, no new server action). Rotation registry row `maya_vault_keys`.
- CSP `connect-src` allows Maya's two payment hosts (browser tokenisation).
- Migration `20271374141552_maker_card_on_file_and_auto_renew.sql` (not applied by hand; the owner's GO).

SPEC IMPACT: None — builds the approved scope `MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md` §1, §2.2, §2.3, §2.5, §2.6, §5 frames 5, 7, 8, 11.
