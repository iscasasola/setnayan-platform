/**
 * 🗺 SITE.md — every address the site answers, GENERATED (consolidation plan § 3, owner 8 Dec 2026).
 *
 * Two sources, both read from the code, never typed:
 *   1. the page files: every `app/** /page.tsx` (route groups `(x)` dropped; parallel slots `@x` and intercepting
 *      folders are not addresses; `_private` folders and the `/dev` labs (`page.lab.tsx`) are never built);
 *   2. the forwards: the ONE redirect list (`lib/legacy-redirects.ts`), the admin merged-page forwards
 *      (`lib/admin/admin-pages.ts`) and the `next.config.ts` `redirects()` rows. Each target is computed by the same
 *      function the middleware calls, so the table cannot say one thing while the site does another.
 *
 *   pnpm --filter @setnayan/web site:gen     # writes SITE.md at the repo root
 *   pnpm --filter @setnayan/web site:check   # exits 1 when SITE.md is stale (also held by lib/site-md-is-fresh.test.ts)
 *
 * SITE.md is never hand-edited: change a page or a row, then run site:gen.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { LEGACY_REDIRECT_OLD_PATHS, MOVED_STUB_OLD_PATHS, legacyRedirect } from '../lib/legacy-redirects';
import { ADMIN_MERGED_FORWARDS } from '../lib/admin/admin-pages';
import { stripComments } from '../lib/strip-comments';

const WEB = path.resolve(__dirname, '..');
export const SITE_MD_PATH = path.resolve(WEB, '../../SITE.md');

/** The page file name Next builds (labs are `page.lab.tsx` and never ship). */
const PAGE_FILES = new Set(['page.tsx', 'page.ts', 'page.jsx', 'page.js']);

type PageRow = { address: string; file: string };

/** `app/(shell)/pricing/page.tsx` → `/pricing`; null for a file that is no address of its own. */
export function addressOf(rel: string): string | null {
  const segs = rel.split('/').slice(0, -1);
  const out: string[] = [];
  for (const s of segs) {
    if (s.startsWith('@')) return null; // a parallel slot draws inside another address
    if (/^\(\.{1,3}\)|^\(\.\.\)/.test(s)) return null; // an intercepting route
    if (s.startsWith('_')) return null; // a private folder
    if (/^\(.*\)$/.test(s)) continue; // a route group
    out.push(s);
  }
  if (out[0] === 'dev') return null;
  return `/${out.join('/')}`;
}

function walkPages(dir: string, rel = ''): PageRow[] {
  const rows: PageRow[] = [];
  for (const e of readdirSync(dir).sort()) {
    const full = path.join(dir, e);
    const r = rel ? `${rel}/${e}` : e;
    if (statSync(full).isDirectory()) {
      if (e === 'node_modules') continue;
      rows.push(...walkPages(full, r));
    } else if (PAGE_FILES.has(e)) {
      const address = addressOf(r);
      if (address) rows.push({ address, file: `apps/web/app/${r}` });
    }
  }
  return rows;
}

/** A placeholder in an old address → a sample the list's patterns accept, and back. */
const SAMPLES: readonly (readonly [placeholder: string, sample: string])[] = [
  ['<eventId>', 'S89E-0000000000'],
  ['<type>', 'birthday'],
  ['<slug>', 'maria-and-juan'],
  ['<anything>', 'any-page'],
  ['<YYYY-MM-DD>', '2026-03-04'],
];

function forwardOf(old: string): { to: string; status: number } | null {
  let sample = old;
  for (const [p, s] of SAMPLES) sample = sample.split(p).join(s);
  // The status is the row's own: 308 for the older rows, 307 for the Phase 3 stub rows (the stubs' `redirect()`).
  const hit = legacyRedirect(sample, '');
  if (!hit) return null;
  let to = hit.to;
  for (const [p, s] of SAMPLES) to = to.split(s).join(p);
  return { to, status: hit.status };
}

/** The `source` → `destination` rows of next.config.ts `redirects()`, read from the file. */
function nextConfigRedirects(): { from: string; to: string; status: number }[] {
  const cfg = stripComments(readFileSync(path.join(WEB, 'next.config.ts'), 'utf8'));
  const block = cfg.slice(cfg.indexOf('async redirects()'), cfg.indexOf('async rewrites()'));
  return [...block.matchAll(/source:\s*'([^']+)',\s*destination:\s*'([^']+)',\s*permanent:\s*(true|false)/g)].map((m) => ({
    from: m[1]!,
    to: m[2]!,
    status: m[3] === 'true' ? 308 : 307,
  }));
}

const AREAS: readonly (readonly [label: string, test: (a: string) => boolean])[] = [
  ['Admin', (a) => a === '/admin' || a.startsWith('/admin/')],
  ['Supplier console', (a) => a === '/vendor-dashboard' || a.startsWith('/vendor-dashboard/')],
  ['Host (signed in)', (a) => a === '/dashboard' || a.startsWith('/dashboard/')],
  ['Guest Event Hub and shop pages', (a) => a.startsWith('/[slug]') || a.startsWith('/v/[slug]') || a.startsWith('/u/')],
  ['API pages', (a) => a.startsWith('/api/')],
  ['Public and everything else', () => true],
];

const areaOf = (a: string): string => AREAS.find(([, t]) => t(a))![0];

const cell = (s: string): string => `\`${s.replace(/\|/g, '\\|')}\``;

export function buildSiteMd(): string {
  const pages = walkPages(path.join(WEB, 'app')).sort((a, b) => a.address.localeCompare(b.address) || a.file.localeCompare(b.file));
  const forwards = [
    ...[...LEGACY_REDIRECT_OLD_PATHS, ...MOVED_STUB_OLD_PATHS].map((from) => {
      const f = forwardOf(from);
      return { from, to: f?.to ?? '(computed per request; see lib/legacy-redirects.ts)', status: f?.status ?? 308, source: 'lib/legacy-redirects.ts' };
    }),
    ...[...ADMIN_MERGED_FORWARDS].map(([from, to]) => ({ from, to, status: 307, source: 'lib/admin/admin-pages.ts' })),
    ...nextConfigRedirects().map((r) => ({ ...r, source: 'next.config.ts' })),
  ].sort((a, b) => a.from.localeCompare(b.from));

  const out: string[] = [];
  out.push('# SITE.md: every address the site answers');
  out.push('');
  out.push('> **GENERATED. Never hand-edit.** Run `pnpm --filter @setnayan/web site:gen` after you add, move or remove a page or');
  out.push('> a forward. `pnpm --filter @setnayan/web site:check` (and `apps/web/lib/site-md-is-fresh.test.ts`) fail when this');
  out.push('> file is stale. Generator: `apps/web/scripts/gen-site-md.ts`.');
  out.push('>');
  out.push('> **Pages** come from `apps/web/app/**/page.tsx`: route groups `(x)` are dropped; parallel slots (`@x`), intercepting');
  out.push('> folders, `_private` folders and the `/dev` labs (`page.lab.tsx`, never built) are not addresses.');
  out.push('> **Forwards** come from the one redirect list (`apps/web/lib/legacy-redirects.ts`), the admin merged-page forwards');
  out.push('> (`apps/web/lib/admin/admin-pages.ts`) and `apps/web/next.config.ts`; each target is computed by the function the');
  out.push('> middleware calls. A few older forwards still live as their own lines in `apps/web/middleware.ts` (`/v/*`,');
  out.push('> `/vendor-invite/*`, `/vendors/*`, `/services`, `/add-ons`, `/explore/compare`, the doors and subdomains); they are not');
  out.push('> listed here yet.');
  out.push('');
  out.push(`**${pages.length} pages · ${forwards.length} forwards.**`);
  out.push('');
  out.push('## Pages');
  for (const [label] of AREAS) {
    const rows = pages.filter((p) => areaOf(p.address) === label);
    if (!rows.length) continue;
    out.push('');
    out.push(`### ${label} (${rows.length})`);
    out.push('');
    out.push('| Address | Page file |');
    out.push('|---|---|');
    for (const r of rows) out.push(`| ${cell(r.address)} | ${cell(r.file)} |`);
  }
  out.push('');
  out.push('## Forwards (the address stays alive as a one-hop redirect)');
  out.push('');
  out.push('Placeholders: `<eventId>`, `<slug>`, `<type>`, `<YYYY-MM-DD>`, `<anything>` stand for one path segment (`<anything>`: any depth).');
  out.push('');
  out.push('| Old address | Forwards to | Status | Row lives in |');
  out.push('|---|---|---|---|');
  for (const f of forwards) out.push(`| ${cell(f.from)} | ${cell(f.to)} | ${f.status} | ${cell(f.source)} |`);
  out.push('');
  return out.join('\n');
}

if (require.main === module) {
  const next = buildSiteMd();
  if (process.argv.includes('--check')) {
    let now = '';
    try {
      now = readFileSync(SITE_MD_PATH, 'utf8');
    } catch {
      /* missing = stale */
    }
    if (now !== next) {
      console.error('SITE.md is stale: run `pnpm --filter @setnayan/web site:gen` and commit it.');
      process.exit(1);
    }
    console.log('SITE.md is current.');
  } else {
    writeFileSync(SITE_MD_PATH, next);
    console.log(`wrote SITE.md`);
  }
}
