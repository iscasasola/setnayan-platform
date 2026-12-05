## 2026-12-04 · test(guard): the client-module guard answers in seconds, not tens of minutes

`apps/web/lib/a-server-file-never-takes-a-value-from-a-client-module.test.ts` held `pnpm preflight` for tens of minutes on a 4-core machine. Its `isClientModule` regex (`^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*['"]use client['"]`) backtracks: the lazy `[\s\S]*?` may stretch past the first `*/` to any later one when the directive is missing, so the retries grow about 4× per block comment. `lib/hub-draft.ts` took ~25 s a call, and the guard asked again for every server file importing it.

- `isClientModule` is now a linear scan: skip whitespace, `/* … */` and `// …` lines, then look for the quoted directive. It gives the same answer as the old regex on all 8,684 non-test files under `app/`, `lib/` and `components/` (1,940 client modules, 0 differences).
- Each import target is read, checked and comment-stripped once (a per-run `Map`), not once per importer.
- New self-test, `the directive check stays linear`: 15 block comments, then code, then 15 more, with no directive, under 100 ms. Sabotaged with the old regex: RED (10 s). Two more detector cases: line comments before a double-quoted directive, and an unclosed comment.
- The guard's claim, exemptions and population floor are unchanged (2,607 server→client imports resolved, 0 offenders).
- The whole file now runs in about 6 s.

SPEC IMPACT: None
