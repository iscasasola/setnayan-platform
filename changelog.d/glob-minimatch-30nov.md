## 2026-11-30 · chore(deps): glob 14 and minimatch 11 via overrides (the last two Dependabot mediums without a Sentry major)

Clears GHSA-3g3m-2fjr-6pw4 (glob ≤ 14.0.1) and GHSA-g3hv-75wg-m249 (minimatch 7–11.0.0). Neither advisory has a fix below the new major, so both overrides cross a major, as the uuid entry already does.

- **Who used them, and how:**
  - `@sentry/bundler-plugin-core`: glob 9, build time, `glob.glob(patterns, {root|absolute|nodir|ignore})`.
  - `archiver-utils`: glob 10, `glob.sync`. The app never calls `archive.glob()`/`.directory()`, so this path never runs here.
  - `@typescript-eslint/typescript-estree`: minimatch 10, lint time, `minimatch(path, pattern, {dot})`.
- **Proof:**
  - Export surfaces diffed: glob 14 ⊇ glob 10, and ⊇ glob 9 minus `default`, which Sentry never touches. minimatch 11 drops only `AST`, `makeRe` and `default`, which no consumer uses.
  - Every call shape above was run on old and new versions against one sample tree: identical results.
  - The zip tests pass (162/162), and `next lint` runs clean.
- **Lockfile:** glob 9.3.5 / 10.5.0 and minimatch 8.0.7 / 9.0.9 / 10.2.5 are gone. minimatch 3.x / 5.x are outside the advisory and untouched.

SPEC IMPACT: None. A lockfile and overrides change; no product, UI or schema change.
