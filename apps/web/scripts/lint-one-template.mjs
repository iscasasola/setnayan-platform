#!/usr/bin/env node
/**
 * lint-one-template.mjs — EVERY PAGE SITS IN ONE OF THE FIVE TEMPLATES.
 *
 * The consolidation audit § 4.1 (6 Dec 2026; the plan answered by the owner 8 Dec) names five page templates, one
 * layout each, and every `page.tsx` sits in exactly one:
 *   T-Public · T-Host · T-Supplier · T-Guest · T-Admin.
 * Phase 8 moves about 175 old-look screens onto them. Until then this guard stops the map from growing new holes.
 *
 * Counted, one per page file (`app/**\/page.tsx`, labs and app/dev exempt):
 *   1 · a page in no template: not inside a template's route group (GROUP_TEMPLATE — `(shell)` is T-Public,
 *       `(hub)` is T-Host) and in an area nobody placed (TEMPLATE_OF below is the one list; placing a new top-level
 *       area is a line here, reviewed like any other);
 *   2 · a T-Host or T-Admin page that does not wear `PageMasthead` (CLAUDE.md § 3 "Page title": every page), read
 *       in the page itself or in a module it imports directly. Not asked of a page that draws nothing of its own
 *       (a redirect, a slot clearer, a bare re-export) or of a pop-up route (`@slot`, `(.)intercept`) — those are
 *       Sheet / RiseScreen surfaces with their own title. The masthead's SHAPE is `lint:masthead`'s job; this one
 *       only asks that it is there.
 *
 * Phase 4 of the consolidation plan (owner, 8 Dec 2026): a RATCHET at the day it was switched on — the committed
 * `one-template.baseline.txt` freezes today's pages, and only a NEW one fails. Mechanism: `lint-no-card.mjs`'s,
 * shared through `scripts/lib/file-ratchet.mjs`.
 * A true exception (a page headerless by a dated owner ruling): `// one-template-ok: <why>` on its default export.
 *
 * Usage (from apps/web):
 *   pnpm lint:one-template
 *   node scripts/lint-one-template.mjs --update-baseline     # Ship only, and only to LOWER counts
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { stripComments } from './port-controls.mjs';
import { WEB_ROOT, fileRatchet, isEntry } from './lib/file-ratchet.mjs';

/**
 * The one list: an address's first segment (or, where an area is split, its first two) → its template. From the
 * consolidation audit § 4.1, and SITE.draft's area column where § 4.1 is silent. Longest prefix wins.
 */
export const TEMPLATE_OF = {
  // T-Admin
  admin: 'T-Admin',
  // T-Host — the event dashboard and the host's own flows
  dashboard: 'T-Host',
  onboarding: 'T-Host',
  pay: 'T-Host',
  receipts: 'T-Host',
  proposals: 'T-Host',
  'site-editor': 'T-Host',
  host: 'T-Host',
  'panood/control': 'T-Host',
  'samahan/chat': 'T-Host',
  // T-Supplier
  'vendor-dashboard': 'T-Supplier',
  'open-shop': 'T-Supplier',
  claim: 'T-Supplier',
  vendor: 'T-Supplier',
  creators: 'T-Supplier',
  // T-Guest — the Event Hub and what a guest opens from it
  '[slug]': 'T-Guest',
  papic: 'T-Guest',
  'panood/program': 'T-Guest',
  'panood/cam': 'T-Guest',
  wall: 'T-Guest',
  live: 'T-Guest',
  i: 'T-Guest',
  u: 'T-Guest',
  // T-Public — the doorway, the free tools, sign-in, help
  '': 'T-Public',
  samahan: 'T-Public',
  'papic/try': 'T-Public',
  panood: 'T-Public',
  '3d_plan': 'T-Public',
  about: 'T-Public',
  'acceptable-use': 'T-Public',
  alaala: 'T-Public',
  articles: 'T-Public',
  budget: 'T-Public',
  cookies: 'T-Public',
  'demo-capture': 'T-Public',
  download: 'T-Public',
  explore: 'T-Public',
  features: 'T-Public',
  'for-coordinators': 'T-Public',
  'for-suppliers': 'T-Public',
  'forgot-password': 'T-Public',
  'guest-list': 'T-Public',
  help: 'T-Public',
  join: 'T-Public',
  login: 'T-Public',
  marketplace: 'T-Public',
  'mood-board': 'T-Public',
  'our-story': 'T-Public',
  pa3d: 'T-Public',
  pakanta: 'T-Public',
  palogo: 'T-Public',
  pawebsite: 'T-Public',
  pricing: 'T-Public',
  privacy: 'T-Public',
  refunds: 'T-Public',
  'reset-password': 'T-Public',
  sample: 'T-Public',
  schedule: 'T-Public',
  'seat-plan': 'T-Public',
  'setnayan-ai': 'T-Public',
  signup: 'T-Public',
  start: 'T-Public',
  suppliers: 'T-Public',
  terms: 'T-Public',
  tl: 'T-Public',
  tour: 'T-Public',
  v: 'T-Public',
  'vendor-invite': 'T-Public',
  'web-only': 'T-Public',
};

/** A route group IS a template's layout: a page inside one is in that template, whatever its address. */
export const GROUP_TEMPLATE = {
  '(shell)': 'T-Public',
  '(hub)': 'T-Host',
};

/** The templates whose pages wear PageMasthead. */
export const MASTHEAD_TEMPLATES = new Set(['T-Host', 'T-Admin']);

/** `app/(hub)/dashboard/[eventId]/page.tsx` → segments as the address reads them (groups and slots dropped). */
export function addressOf(relFromWeb) {
  return relFromWeb
    .replace(/^app\//, '')
    .split('/')
    .slice(0, -1)
    .filter((s) => !(/^\(.*\)$/.test(s) && !/^\(\.{1,3}\)/.test(s)) && !s.startsWith('@'));
}

/** The template an address sits in, or null when its area is in no template. */
export function templateOf(relFromWeb) {
  const segs = addressOf(relFromWeb);
  // `/` is the front door — the doorway for a guest of the site — whichever group draws it.
  if (segs.length === 0) return TEMPLATE_OF[''];
  for (const seg of relFromWeb.split('/')) if (seg in GROUP_TEMPLATE) return GROUP_TEMPLATE[seg];
  const two = segs.slice(0, 2).join('/');
  if (segs.length >= 2 && two in TEMPLATE_OF) return TEMPLATE_OF[two];
  const one = segs[0] ?? '';
  return one in TEMPLATE_OF ? TEMPLATE_OF[one] : null;
}

/** A pop-up route: a parallel slot or an intercept. It is a Sheet / RiseScreen, not a page with a masthead. */
export const isPopUpRoute = (relFromWeb) => relFromWeb.split('/').some((s) => s.startsWith('@') || /^\(\.{1,3}\)/.test(s));

/** Does the page draw anything of its own? A redirect, `return null` or a bare re-export does not. */
export function drawsSomething(code) {
  return /<[A-Za-z][\w.]*[\s/>]/.test(code);
}

/** The local modules a page imports or re-exports (relative or `@/`), resolved to files. */
export function importedFiles(code, fileAbs) {
  const out = [];
  for (const m of code.matchAll(/\bfrom\s*['"]((?:\.{1,2}\/|@\/)[^'"]+)['"]/g)) {
    const spec = m[1];
    const base = spec.startsWith('@/') ? join(WEB_ROOT, spec.slice(2)) : join(dirname(fileAbs), spec);
    for (const cand of [base, `${base}.tsx`, `${base}.ts`, join(base, 'index.tsx'), join(base, 'index.ts')]) {
      if (existsSync(cand) && statSync(cand).isFile()) {
        out.push(cand);
        break;
      }
    }
  }
  return out;
}

/** Does this page wear PageMasthead — itself, or a module it imports directly? */
export function wearsMasthead(code, fileAbs) {
  if (/\bPageMasthead\b/.test(code)) return true;
  return importedFiles(code, fileAbs).some((f) => /\bPageMasthead\b/.test(stripComments(readFileSync(f, 'utf8'))));
}

/** The finding for one page file, if any: `{ lineNumber, text }[]` (zero or one). */
export function templateFindings(source, relFromWeb, fileAbs = join(WEB_ROOT, relFromWeb)) {
  const code = stripComments(source);
  const lines = source.split('\n');
  const at = lines.findIndex((l) => /export\s+default/.test(l));
  const lineNumber = at >= 0 ? at + 1 : 1;
  const template = templateOf(relFromWeb);
  if (!template) {
    const area = addressOf(relFromWeb)[0] ?? '';
    return [{ lineNumber, text: `${relFromWeb}: area "/${area}" is in no template (TEMPLATE_OF in lint-one-template.mjs)` }];
  }
  if (!MASTHEAD_TEMPLATES.has(template) || isPopUpRoute(relFromWeb) || !drawsSomething(code)) return [];
  if (wearsMasthead(code, fileAbs)) return [];
  return [{ lineNumber, text: `${relFromWeb}: a ${template} page without PageMasthead` }];
}

export const guard = fileRatchet({
  name: 'lint:one-template',
  baselineFile: 'one-template.baseline.txt',
  what: 'a page outside the five templates, or a Host / Admin page without PageMasthead',
  scanDirs: ['app'],
  extensions: ['page.tsx', 'page.ts'],
  hitsIn: (source, rel) => templateFindings(source, rel),
  // Only files named exactly page.tsx / page.ts, and never inside a private `_folder` (Next serves neither).
  skip: (rel) => !/(?:^|\/)page\.tsx?$/.test(rel) || rel.split('/').some((s) => s.startsWith('_')),
  inlineOk: 'one-template-ok',
  minFiles: 400,
  annotation:
    'A page outside the five templates (T-Public · T-Host · T-Supplier · T-Guest · T-Admin), or a Host / Admin page without PageMasthead. Place a new area in TEMPLATE_OF; give the page its PageMasthead.',
  fix: [
    '1. A new top-level address: place its area in ONE template — a line in TEMPLATE_OF (lint-one-template.mjs),',
    '   named in the PR body (consolidation audit § 4.1 says which template holds what).',
    '2. A Host or Admin page: wear `PageMasthead` (`app/_components/page-masthead.tsx`), as its siblings do.',
    '3. A pop-up is a route under `@slot` / `(.)intercept`, drawn by Sheet or RiseScreen — not a page.',
  ],
});

if (isEntry(import.meta.url)) process.exit(guard.main());
