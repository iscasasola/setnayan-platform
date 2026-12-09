/**
 * route-budget-guard.test.ts — `lint:route-budget` estimates the Vercel route sum from source with the terms the
 * exact build check counts, and both fail at the same line (Phase 4 of the consolidation plan, owner 8 Dec 2026).
 *
 * Calibrated on main @ bd9af9dd8: a full build measured 1,838 (check-vercel-route-count.mjs), this estimate 1,849 —
 * dynamic routes, intercept rewrites and next.config rows matched exactly; only the server actions differ (source
 * counts every export, the manifest only those used), so the estimate reads high.
 *
 * 🛡 Sabotage, both directions (watched before this shipped, and in the PR body): with the budget set one under
 * today's estimate the CLI went red (exit 1); a new dynamic page (`app/zz/[id]/page.tsx`, +2 routes) moved the
 * estimate by exactly 2, and removing it moved it back.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BUDGET, VERCEL_LIMIT, configTerms, estimate, isDynamic, isIntercept, urlOf } from '../scripts/lint-route-budget.mjs';

test('a route file is read as the URL the routes manifest writes', () => {
  assert.equal(urlOf('(hub)/dashboard/[eventId]/page.tsx'), '/dashboard/[eventId]');
  assert.equal(urlOf('vendor-dashboard/@rise/(.)team/page.tsx'), '/vendor-dashboard/(.)team', 'a slot drops, an intercept stays');
  assert.equal(urlOf('api/guests/[id]/route.ts'), '/api/guests/[id]');
  assert.equal(urlOf('[slug]/opengraph-image.tsx'), '/[slug]/opengraph-image', 'a metadata route is a route');
  assert.equal(isDynamic('/dashboard/[eventId]'), true);
  assert.equal(isDynamic('/[[...rest]]'), true);
  assert.equal(isDynamic('/pricing'), false);
  assert.equal(isIntercept('papic/@rise/(.)pool/page.tsx'), true);
  assert.equal(isIntercept('(shell)/pricing/page.tsx'), false, 'a route group is not an intercept');
});

test('next.config rows: one per `source:`, one per spread helper, comments stripped', () => {
  const dir = mkdtempSync(join(tmpdir(), 'route-budget-'));
  const cfg = join(dir, 'next.config.ts');
  writeFileSync(
    cfg,
    [
      'const c = {',
      '  async headers() { return [{ source: "/(.*)", headers: [] }, ...extraRules(env)]; },',
      '  // { source: "/commented-out" }',
      '  async redirects() { return [{ source: "/a", destination: "/b", permanent: false }]; },',
      '  async rewrites() { return [{ source: "/k", destination: "/k.html" }, { source: "/v", destination: "/v.html" }]; },',
      '};',
    ].join('\n'),
  );
  assert.deepEqual(configTerms(cfg), { headers: 2, redirects: 1, rewrites: 2 });
});

test('the estimate sees the real tree, and today sits under the budget', () => {
  const r = estimate();
  assert.ok(r.actions.total > 1000, `only ${r.actions.total} server actions — the walk has gone blind`);
  assert.ok(r.tree.routeFiles > 300, `only ${r.tree.routeFiles} route files — the walk has gone blind`);
  assert.ok(r.tree.dynamic > 150, `only ${r.tree.dynamic} dynamic URLs`);
  assert.ok(r.total <= BUDGET, `the estimate is ${r.total}, over the budget of ${BUDGET}`);
});

test('one line for both checks, with room under Vercel’s wall', () => {
  const exact = /export const CEILING = (\d+);/.exec(readFileSync(join(process.cwd(), 'scripts/check-vercel-route-count.mjs'), 'utf8'));
  assert.equal(Number(exact?.[1]), BUDGET, 'the build-measured ceiling and the source budget must fail at the same line');
  assert.ok(VERCEL_LIMIT - BUDGET >= 50, 'the budget must leave real warning before Vercel refuses the deploy');
});
