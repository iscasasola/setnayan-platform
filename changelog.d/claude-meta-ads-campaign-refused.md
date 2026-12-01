## 2026-12-01 · fix(meta-ads): campaigns state budget sharing = false; a refusal keeps Meta's real reason

Prod 2026-12-01: six ads failed at campaign creation with `last_error = 'Invalid parameter'` and no campaign id
(nothing reached Meta, nothing spent).

- `createCampaign` (`apps/web/lib/social/meta-ads/graph.ts`) now sends `is_adset_budget_sharing_enabled=false`.
  Each ad set carries its own LIFETIME budget; Meta refuses an ad-set-budget campaign that does not state the field
  (required from Marketing API v24.0; sharing works only with daily budgets, so it is always false here).
- The Graph caller (`apps/web/lib/social/facebook.ts`) keeps `error_user_title` / `error_user_msg` / code / subcode
  via the new pure `lib/social/graph-error.ts` (`describeGraphError`, ≤500 chars), so `last_error` says why.
- Page + ads Graph base moves v21.0 → v24.0. Instagram is untouched.
- Everything is still created PAUSED, lifetime budgets only, `mayActivate()` untouched.
- Test: `lib/social/meta-ads/meta-says-why.test.ts`.

SPEC IMPACT: None
