## 2026-11-30 · feat(ads): Setnayan's own Facebook ads, auto ads included, shipped on hold

Owner 2026-11-30: "add the option to create auto ads as well and target, etc"; "Launch on their own";
"we can plan this and install it and just be on hold until all our settings are correct"; "we have 1 ad
that would run in 30 days". Built from the approved drawing (variant B).

- **Migration `*_meta_ads_dormant.sql`**: `meta_ads_settings` (one row, **ads off, auto off, no ad account,
  no auto budget**; monthly cap ₱30,000 · VAT 12% · split 50/30/20 · 3 at once · 2 test days, all
  admin-editable), `meta_ads` (every ad, manual or auto, boost or always-on up to 30 days) and
  `social_post_engagement` (reactions/comments/shares for the "8 PM posts that did well" rule). All three
  are service-role only: RLS on, no browser grants.
- **`lib/social/meta-ads/`**: `money.ts` (the cap: each ad's whole budget plus VAT is held when it is
  created; ended ads count what Meta really spent plus VAT; re-checked after insert so two creates
  cannot both squeeze past), `plan.ts` (goals → Meta objectives, audiences, the auto-pick rules),
  `graph.ts` (Marketing API calls; everything is created **PAUSED** with a lifetime budget and end date),
  `engine.ts` (launch, A/B test then winner, sync, auto picks, the tick inside `runSocialFlush`).
- **Admin › Studio › Facebook ads**: Ads list with the month's cap and three bucket meters, Pause / Stop /
  Resume / Skip; Auto ads (switch, Stop all, what auto would boost now); Settings (ad account, switches,
  money, split, auto amount and days, audiences from Meta's own search); New ad in five steps.
- **Nothing spends until the owner says**: Meta's ad API is not called until an ad account is saved and
  ads are switched on (which first checks the account is in PHP and active), and nothing goes ACTIVE
  outside the production deployment. Guarded by `nothing-spends-until-the-owner-says.test.ts`.

Not in this PR: the Sunday report that ties shops and events back to an ad (visits are cookie-free, so
it needs its own design); a Boost button on queue rows (New ad picks any published post instead).

SPEC IMPACT: DECISION_LOG.md — three 2026-11-30 rows (auto ads launch on their own inside the cap; built
dormant until settings are correct; one always-on ad up to 30 days), already pushed to the specs repo.
