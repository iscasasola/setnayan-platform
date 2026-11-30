## 2026-11-30 · chore(deps): @sentry/nextjs 8 → 10 (clears the OpenTelemetry Dependabot alerts)

Clears GHSA-8988-4f7v-96qf (`@opentelemetry/core` 1.30.1) and GHSA-qqmp-wf37-98f9 (`@opentelemetry/instrumentation-{pg,mysql,mysql2,knex,mongoose,tedious}`).

- **Why 10:** every vulnerable `@opentelemetry/*` package came in through `@sentry/node` 8. Sentry 9 still pins the same instrumentations and core 1.x. 10 is the first major on OpenTelemetry 2.x without the per-database instrumentation packages. `pnpm audit` now lists only the low `fast-xml-parser`.
- **No app code change:**
  - The app uses only Sentry's stable API: `init`, `captureException`, `captureMessage`, `addBreadcrumb`, `withScope`, `captureRequestError`, `addIntegration`, `replayIntegration`.
  - The client's lazy `init` options still exist in v10.
  - The `withSentryConfig` options `disableLogger`, `automaticVercelMonitors` and `unstable_sentryWebpackPluginOptions` are deprecated in v10. v10 copies each one into its new `webpack.*` home (`withSentryConfig/deprecatedWebpackOptions.js`), so `next.config.ts` and its guard, `lib/the-build-has-headroom-ci-cannot-prove.test.ts`, stay as they are. Moving them is a follow-up.
- **Checked:** tsc on every file that imports Sentry is clean; the 56 Sentry/telemetry test files pass (436 tests); a production build was run.
- **Docs:** `pnpm.comments["opentelemetry-core-1x-left-alone"]` is marked resolved.

SPEC IMPACT: None. A dependency major with no product, UI or schema change.
