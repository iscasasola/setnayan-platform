## 2026-12-11 · fix(security): an App Store Sandbox purchase switches a feature on only for an internal account

App Store Sandbox purchases are test purchases: no money moves. On a deployed build they now grant only when the account is internal (`users.is_internal`), which mirrors the Maya sandbox rule in `lib/maya-settle.ts`.

- **New rule:** `lib/iap/sandbox-grant.ts`, with `sandboxMayGrant`, `appleTransactionMayGrant` and `isDeployedBuild`. A deployed build is Vercel production, a Vercel preview, or any `NODE_ENV=production` bundle. Local development and the test suites keep granting Sandbox purchases.
- **Couple and shop-gift purchases** (`lib/iap/fulfil.server.ts`): a Sandbox purchase by an account that is not internal is recorded on its intent row (`environment = 'Sandbox'`). No order is minted, no payment is logged and nothing is activated. The answer is a new `test` outcome, which is settled so the phone finishes it, and the sheet says "This was an App Store test purchase. No money moved, so nothing was added." If an admin later marks the account internal, the next delivery lands.
- **Supplier plans** (`lib/iap/supplier-subscription.server.ts`): a Sandbox period for a shop whose owner is not internal never calls `app_store_supplier_plan_apply` and answers `sandbox_test`. The phone shows the same test line.
- **Sandbox is not refused outright:** App Review and TestFlight both buy in Sandbox against the live server. **The App Store Review demo account must be marked internal**, or the review purchase grants nothing.
- **Tests:** `lib/iap/a-sandbox-purchase-grants-only-for-internal-accounts.test.ts` (the rule and the plan door) and `tests/db/a-sandbox-purchase-grants-only-for-internal-accounts.db.test.ts` (the couple path through confirm and Server Notifications, on the replayed schema).
- No migration, no new server action.

SPEC IMPACT: None. A safety rule under the shipped in-app purchase flow; the App Review account setup note is in the PR.
