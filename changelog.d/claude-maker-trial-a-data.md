## 2026-12-01 · feat(toolkit): every maker gets a free 7-day trial — one tap, nothing asked, once per maker per shop

Owner ruling (specs DECISION_LOG 4f25fbd1 · af68afbf · f22db349 · 723109bc), approved drawing
`prototypes/maker_free_trial_card_on_file_2026-12-01` rev 3 (3ec0ab50, "Approve, build it"). PR A of three: the trial.
Paying by card with auto-renew (Maya Vault, `maya_vault_enabled` off) and the renewal job follow in their own PRs.

- **Start 7 days free** on a maker's Toolkit page (Pro or Ultra): one tap, no card, no form. The server mints a ₱0 order
  of the maker's month SKU marked `orders.trial` (`compOrderRowFor`); the maker gate opens it like a paid term.
- **It ends at 00:00 Manila on day 8** (`orders_stamp_maker_term`'s new trial case). The page shows the days left, the
  end day and "Nothing is charged by itself". No pay press while it runs.
- **Once per maker per shop** (`orders_one_trial_per_maker`); a trial can only be a free maker month (CHECK).
- **After it ends the maker is paused**: "Your free trial ended on …", the catalog month and year prices, and
  **Keep it** → a sheet with Monthly or Yearly → the shipped GCash/BDO pay page. Card appears when the Maya card switch
  is turned on (PR B).
- **Two emails** — day 4 and the last day — saying when it pauses and how to keep it (`maker_trials_due_for_email`,
  `runMakerTrialEmails`, every ~6 h on the cron-free runner, locked per order × kind).
- A trial is never sent the "renew" reminder (`subscriptions_due_for_renewal_reminder` skips `trial`).
- Migration `20271373791668_maker_free_trial.sql` (not applied by hand; the pipeline applies it on the owner's GO).
  Ugat joint J76.

SPEC IMPACT: None — builds the approved scope `MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md` §2.1, §4 (trial emails), §5 frames 1, 2, 3, 4, 6.
