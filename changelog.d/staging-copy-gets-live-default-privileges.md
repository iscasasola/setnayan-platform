## 2026-12-06 · fix(staging): a new staging copy gets production's default privileges before the first migration

A new Supabase project (every preview branch) ships stricter default privileges than production: tables created by `postgres` in `public` get only `Dxtm` for anon, authenticated and service_role, and sequences get nothing. On the final-check copy (25 Nov) that made every grant post-condition migration fail (the column lockdowns, the anon revokes), and every file needing their tables failed behind them. `scripts/staging/apply-migrations-core.ts` now sets production's defaults (`LIVE_DEFAULT_PRIVILEGES_SQL`: tables `arwdDxtm` and sequences `rwU` to the three roles, functions EXECUTE to service_role only) before it applies the first file. It is idempotent and only adds grants.

The stand-in owner sign-in the run inserts now carries `''` in the auth token columns. With NULLs there, the branch's auth admin API answered every user listing with "Database error finding users" (measured 6 Dec), so the test sign-ins could not be managed. Held by `lib/staging-apply-migrations.test.ts`.

SPEC IMPACT: None
