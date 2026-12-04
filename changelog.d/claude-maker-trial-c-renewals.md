## 2026-12-01 · feat(toolkit): a maker kept by card renews on its day — 3 days' grace on a decline, then it pauses

Owner rulings (specs DECISION_LOG f22db349 · 723109bc; final: "A declined renewal gets 3 days' grace with retries on
the next two days, then pauses"). Drawing `prototypes/maker_free_trial_card_on_file_2026-12-01` frames 9, 10. PR C of
three. **Inert while `maya_vault_enabled` is off** — no renewal order is minted and no card is charged.

- **The renewal job** (`runMakerRenewals`): for each maker kept by card whose term ended — checks (the Vault switch,
  Pro or Ultra, a usable catalog price), the price (agreed, or the new one once a 30-day notice is in force; a fall at
  once), ONE renewal order per term (`orders.renews_order_id`, `orders_one_renewal_per_term`), **look before charging**
  (every unknown earlier attempt asked about by its reference — Maya has no idempotency), claim the attempt
  (`vendor_maker_charges`), charge the saved card, judge from Maya's API, settle through the shipped path.
- **On time:** `.github/workflows/maker-renewals.yml` calls `POST /api/cron/maker-renewals` (`CRON_SECRET`) at :05 every
  hour — 00:05 Manila is the first try after a term ends at 00:00. Public traffic is the backstop; one claim.
- **The date holds:** a renewal paid within 3 days of the old end starts at that end (`orders_stamp_maker_term`); paid
  later, it starts at the payment, so paused days are never billed.
- **A decline:** the maker stays open 3 days (`grace_until`, the gate's new OR), the job retries on the next two days,
  one email each (`maker-renewal-emails`), then it pauses. **Try again · Use another card · Pay another way** at any
  point (frames 9, 10); Try again allows 3DS because the supplier is there.
- Maya's webhook stays a hint: a renewal attempt settles through `settleMaya` (Vault keys; the order is read by the
  attempt reference's order) and its charge row follows the verdict.
- Not on Pro or Ultra at renewal → no charge, renewal off, one email (scope assumption carried from rev 2).
- Migration `20271374582595_maker_renewals_charge_saved_cards.sql` (not applied by hand; the owner's GO).

SPEC IMPACT: None — builds the approved scope `MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md` §2.1 (renews_order_id), §2.4, §3 (grace), §4, §5 frames 9, 10.
