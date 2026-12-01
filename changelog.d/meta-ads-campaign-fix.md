## 2026-12-02 · fix(meta-ads): Facebook ads launch instead of failing "Invalid parameter"

On 2026-12-01 every ad the admin Facebook ads engine tried to launch (5 hand-queued sign-up ads + 1 auto boost) went to `failed` with only `Invalid parameter` stored and no campaign on Meta, so nothing could be boosted.

- `createCampaign` now sends `is_adset_budget_sharing_enabled=false`. Meta refuses an ad-set-budget campaign that does not say whether its ad sets share budget; each of ours holds its own lifetime budget.
- Advantage+ audience accepts age controls of at most 25 (min) and exactly 65 (max). `targetingSpec` now sends those controls and passes the preset's own range as `age_range` (Meta's suggestion), so a 21–55 preset is no longer a second refusal.
- A Graph refusal now keeps Meta's reason: `graphErrorText` (`lib/social/graph-error.ts`) joins `message`, `error_user_title`, `error_user_msg` and the codes, so `meta_ads.last_error` says why.

Tests: new `lib/social/graph-error-text.test.ts`; `nothing-spends-until-the-owner-says.test.ts` asserts the campaign field (mutation-checked: removing it turns the test red, 6 tests · 1 fail); `auto-picks-follow-the-rules.test.ts` asserts the age controls and suggestion. 32/32 in the meta-ads + graph-error suites.

SPEC IMPACT: None — behaviour already ruled (owner 2026-11-30: API boosting, auto ads); this makes it work.
