#!/usr/bin/env node
/**
 * lint-route-budget.mjs — THE VERCEL ROUTE SUM, ESTIMATED FROM SOURCE, ON EVERY PR (drafts too), BEFORE ANY BUILD.
 *
 * ── WHY THIS EXISTS (Phase 4 of the consolidation plan, owner 8 Dec 2026) ───────────────────────────────────────
 * Vercel refuses a deployment above 2,048 routes (`too_many_routes`). The exact count is already gated:
 * `check-vercel-route-count.mjs` reads the production build's manifests and fails above its ceiling. But that step
 * lives in the `production build` job, which SKIPS on a draft PR and runs only after a ~7-minute build. On 6 Dec
 * the event-dashboard preview (a5fc2806b, a DRAFT) went to Vercel and was refused at 2,051: nothing had counted it.
 * A preview branch deploys whether CI has looked or not.
 *
 * So this is the same sum, estimated from the source tree in under a second, in the `guards` job (which runs on
 * drafts) and in preflight. It fails at BUDGET (1,950) — about a hundred routes of warning before Vercel's wall —
 * and prints every term, so the PR that crosses it can see where its routes came from.
 *
 * ── THE ESTIMATE (the terms of check-vercel-route-count.mjs, read from source) ──────────────────────────────────
 *   server actions     every export of a "use server" file (countServerActions, lint-server-action-budget.mjs)
 *   dynamic routes     2 per URL with a [segment] (route + .rsc): a page, a route handler or a metadata route, after
 *                      route groups `(x)` and slots `@x` are dropped — one URL counted once
 *   intercepts         1 rewrite per intercepting page (`(.)x`, `(..)x`, `(...)x`)
 *   next.config        1 per `source:` in its headers / redirects / rewrites
 *   fixed              the builder's 20 + Vercel's 3 + CONFIG_FIXED (Next's own manifest rows), as calibrated below
 *
 * CALIBRATION (8 Dec 2026, main @ bd9af9dd8, a full `pnpm build` read by check-vercel-route-count.mjs):
 *
 *                         build (exact)   this estimate
 *   server actions             1,240           1,251   ← source counts every export; the manifest only those used
 *   dynamic routes x2            548             548
 *   headers+redirects+rewrites    27              27   (17 intercept rewrites + 10 next.config rows)
 *   fixed                         23              23
 *   TOTAL                      1,838           1,849   → the estimate reads 11 HIGH, the safe direction
 *
 * So CONFIG_FIXED is 0. The estimate is an EARLY WARNING; the exact, build-measured count still gates in the
 * production build job, at the same 1,950. When the two disagree, that one is right, and the constants here are
 * re-measured in the same PR (`lib/route-budget-guard.test.ts` holds the terms' shape).
 *
 * Over budget? The same remedies as the exact check: reuse a server action instead of exporting a new one (a
 * dispatcher, `op=`), un-export actions nothing imports, move an old address into `lib/legacy-redirects.ts` (a
 * middleware forward is not a route), retire a stub `page.tsx`. Never raise BUDGET toward 2,048 to go green.
 *
 * Usage (from apps/web):
 *   pnpm lint:route-budget
 *   ROUTE_BUDGET=1700 node scripts/lint-route-budget.mjs     # sabotage check: must exit 1
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countServerActions } from './lint-server-action-budget.mjs';
import { stripComments } from './port-controls.mjs';

export const VERCEL_LIMIT = 2048;
export const BUDGET = 1950;
/** check-vercel-route-count.mjs: BUILDER_FIXED (20) + PLATFORM_OVERHEAD (3). */
export const BUILDER_AND_PLATFORM = 23;
/** Rows Next adds to the routes manifest on its own: measured 0 (see CALIBRATION). */
export const CONFIG_FIXED = 0;

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');

/** A page, a route handler, or a metadata route that becomes a URL. */
const ROUTE_FILE = /^(?:page|route|opengraph-image|twitter-image|icon|apple-icon|sitemap)\.(?:tsx?|jsx?|mjs)$/;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}

/**
 * The URL a route file serves, as the routes manifest writes it: route groups and slots dropped, an intercept's
 * marker kept (it is its own route). `app/(hub)/dashboard/[eventId]/page.tsx` → `/dashboard/[eventId]`.
 */
export function urlOf(relFromApp) {
  const parts = relFromApp.split('/');
  const file = parts.pop();
  const segs = parts.filter((s) => !(/^\(.*\)$/.test(s) && !/^\(\.{1,3}\)/.test(s)) && !s.startsWith('@'));
  const leaf = /^page\./.test(file) || /^route\./.test(file) ? [] : [file.replace(/\.[^.]+$/, '')];
  return `/${[...segs, ...leaf].join('/')}`;
}

export const isDynamic = (url) => /\[[^\]]+\]/.test(url);
export const isIntercept = (relFromApp) => relFromApp.split('/').some((s) => /^\(\.{1,3}\)/.test(s));

/** The app tree's terms: dynamic URLs (deduplicated) and intercepting pages. */
export function treeTerms(appDir = join(WEB, 'app')) {
  const dynamic = new Set();
  let intercepts = 0;
  let routeFiles = 0;
  for (const file of walk(appDir)) {
    const rel = relative(appDir, file).split(sep).join('/');
    const name = rel.split('/').pop();
    if (!ROUTE_FILE.test(name) || /\.test\./.test(name)) continue;
    routeFiles++;
    const url = urlOf(rel);
    if (isDynamic(url)) dynamic.add(url);
    if (/^page\./.test(name) && isIntercept(rel)) intercepts++;
  }
  return { routeFiles, dynamic: dynamic.size, dynamicUrls: [...dynamic].sort(), intercepts };
}

/** `source:` rows in next.config's headers / redirects / rewrites (comments stripped). Spread helpers count 1. */
export function configTerms(configPath = join(WEB, 'next.config.ts')) {
  const code = stripComments(readFileSync(configPath, 'utf8'));
  const out = {};
  for (const fn of ['headers', 'redirects', 'rewrites']) {
    const start = code.search(new RegExp(`async\\s+${fn}\\s*\\(\\s*\\)\\s*\\{`));
    if (start < 0) {
      out[fn] = 0;
      continue;
    }
    // the function body: from its `{` to the matching `}`
    let depth = 0;
    let end = start;
    for (let i = code.indexOf('{', start); i < code.length; i++) {
      if (code[i] === '{') depth++;
      else if (code[i] === '}' && --depth === 0) {
        end = i;
        break;
      }
    }
    const body = code.slice(start, end);
    out[fn] = (body.match(/\bsource\s*:/g) || []).length + (body.match(/\.\.\.\s*\w+\(/g) || []).length;
  }
  return out;
}

export function estimate() {
  const actions = countServerActions();
  const tree = treeTerms();
  const config = configTerms();
  const parts = {
    'server actions': actions.total,
    'dynamic routes (x2: route + .rsc)': tree.dynamic * 2,
    'intercept rewrites': tree.intercepts,
    'headers + redirects + rewrites': config.headers + config.redirects + config.rewrites,
    'builder + platform + Next fixed': BUILDER_AND_PLATFORM + CONFIG_FIXED,
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  return { total, parts, actions, tree, config };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const budget = Number(process.env.ROUTE_BUDGET || BUDGET);
  const r = estimate();
  if (r.actions.total === 0 || r.tree.routeFiles < 300 || !existsSync(join(WEB, 'next.config.ts'))) {
    console.error(
      `❌ lint-route-budget: the walk is blind (${r.actions.total} actions, ${r.tree.routeFiles} route files) — the guard is broken, not the budget.`,
    );
    process.exit(1);
  }
  console.log(`Vercel route estimate (from source) — ${r.tree.routeFiles} route files, ${r.tree.dynamic} dynamic URLs`);
  for (const [k, v] of Object.entries(r.parts)) console.log(`  ${String(v).padStart(5)}  ${k}`);
  console.log(`  ${String(r.total).padStart(5)}  ESTIMATE  (budget ${budget} · Vercel refuses above ${VERCEL_LIMIT})`);
  if (r.total > budget) {
    console.error(
      `❌ ${r.total} routes (estimated) — over the budget of ${budget}. Vercel refuses a deploy above ${VERCEL_LIMIT}\n` +
        '   (production 2026-09-23, 2026-09-26, 2026-10-02; the event-dashboard preview at 2,051 on 2026-12-06).\n' +
        '   Reuse a server action (one dispatcher, op=) instead of exporting a new one, un-export actions nothing\n' +
        '   imports, move an old address into lib/legacy-redirects.ts (a middleware forward is not a route), or retire\n' +
        '   a stub page.tsx. Never raise BUDGET toward 2,048 to go green.',
    );
    process.exit(1);
  }
  console.log(`✅ ${r.total} routes (estimated) — ${budget - r.total} under the budget of ${budget}.`);
}
