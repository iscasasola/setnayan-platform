/**
 * 📋 STUB ANSWERS — what each redirect-only page answered, captured BEFORE its forward moved into
 * `lib/legacy-redirects.ts` (consolidation Phase 3, PR B, 8 Dec 2026).
 *
 * Each page in `MOVED` is run outside Next with `next/navigation` stood in (`next-navigation-stub.mjs`), for every query
 * in `queriesFor()`: no query, each key the page's own source names (alone, all together, all empty, all repeated) and
 * a few strangers. The middleware's own answer comes first, exactly as on the site: when `adminMergedForward` or
 * `legacyRedirectTarget` already answers an address, the page never ran, so that answer is the one recorded.
 *
 * The result is `lib/legacy-redirects.stub-answers.json`, which `lib/legacy-redirects-moved-stubs.test.ts` holds the
 * list to: same status, same target, for every case. Re-run it against a checkout of the commit BEFORE the move to
 * check the fixture yourself (the pages are gone after it), and diff the output against the fixture:
 *
 *   git worktree add /tmp/before <sha-before-the-move>
 *   cd /tmp/before/apps/web && pnpm exec tsx --import ./scripts/stub-answers/register.mjs \
 *     ./scripts/stub-answers/capture.ts > /tmp/answers.json
 *
 * (copy the `scripts/stub-answers/` folder into that checkout first; it is new in this PR).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

import { legacyRedirectTarget } from '@/lib/legacy-redirects';
import { adminMergedForward } from '@/lib/admin/admin-pages';

const WEB = path.resolve(__dirname, '../..');
const EID = 'S89E-ABCDEFGHIJ';

type Page = { file: string; address: string; params?: Record<string, string> };

const ADMIN = [
  'addons', 'brain', 'compliance', 'connection-logs', 'demo-vendors', 'discount-codes', 'events', 'funnels', 'growth',
  'insights', 'intelligence', 'journal-spotlights', 'menus', 'moodboard-library', 'notifications', 'npc-readiness',
  'offline', 'onboarding', 'operations-hiring', 'patiktok', 'price-bands', 'queues', 'real-stories', 'recaps',
  'referrals', 'reveal-studio', 'seo', 'settings', 'settings/demo-mode', 'social-queue', 'songs', 'spotlight-awards',
  'users', 'vendors', 'venues', 'website',
];
const SUPPLIER = [
  'bookings', 'branches', 'demand', 'earnings', 'events', 'help', 'locked-qr', 'more', 'payment-options', 'performance',
  'proposals', 'recaps', 'team/roles', 'team/roles/inquiries', 'verify',
];
const ADDONS = [
  'monogram-creator', 'landing-page', 'music-creator', 'orders', 'supplies-marketplace', 'rsvp', 'event', 'editorial',
  'no-such-addon',
];

export const MOVED: readonly Page[] = [
  ...ADMIN.map((a) => ({ file: `app/admin/${a}/page.tsx`, address: `/admin/${a}` })),
  ...SUPPLIER.map((s) => ({ file: `app/vendor-dashboard/${s}/page.tsx`, address: `/vendor-dashboard/${s}` })),
  ...['2026-03-04', '1999-12-31', 'not-a-date', '2026-3-4'].map((date) => ({
    file: 'app/vendor-dashboard/calendar/[date]/page.tsx',
    address: `/vendor-dashboard/calendar/${date}`,
    params: { date },
  })),
  ...['library', 'people', 'samahan'].map((s) => ({ file: `app/dashboard/(account)/${s}/page.tsx`, address: `/dashboard/${s}` })),
  { file: 'app/dashboard/[eventId]/progress/page.tsx', address: `/dashboard/${EID}/progress`, params: { eventId: EID } },
  ...ADDONS.map((addon) => ({
    file: 'app/dashboard/[eventId]/studio/[addon]/page.tsx',
    address: `/dashboard/${EID}/studio/${addon}`,
    params: { eventId: EID, addon },
  })),
];

/** The keys a page's own source names: quoted words and `search.x` / `sp.x` reads. */
function keysOf(src: string): string[] {
  const keys = new Set<string>();
  for (const m of src.matchAll(/['"`]([a-z_][a-zA-Z0-9_]{0,30})['"`]/g)) keys.add(m[1]!);
  for (const m of src.matchAll(/\b(?:search|sp)\.([a-zA-Z_][a-zA-Z0-9_]*)/g)) keys.add(m[1]!);
  for (const k of ['default', 'use', 'force', 'next']) keys.delete(k);
  return [...keys].sort();
}

function queriesFor(src: string): string[] {
  const keys = keysOf(src);
  const out = new Set<string>(['', '?', '?utm_source=fb&stranger=1', '?tab=other&seg=other&view=other']);
  for (const k of keys) {
    out.add(`?${k}=1`);
    out.add(`?${k}=`);
  }
  if (keys.length) {
    out.add(`?${keys.map((k) => `${k}=v-${k}`).join('&')}`);
    out.add(`?${keys.map((k) => `${k}=`).join('&')}`);
    out.add(`?${keys.map((k) => `${k}=a&${k}=b`).join('&')}`);
    out.add(`?${keys.map((k) => `${k}=${encodeURIComponent('a b&c/é')}`).join('&')}`);
  }
  // A few values the pages test against (`?left=1`, `?archived=1`, a notice word, a settings tab).
  for (const q of ['?left=1', '?archived=1', '?left=0&archived=1', '?notice=saved_ok', '?notice=Bad-Word', '?tab=compliance',
    '?tab=notifications', '?tab=demo-mode', '?tab=compliance&saved=1', '?tab=notifications&saved=1', '?sai=a%20b']) out.add(q);
  return [...out];
}

/** Next's `searchParams`: a repeated key is an array, every value decoded. */
function nextSearchParams(search: string): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)) {
    const had = out[k];
    out[k] = had === undefined ? v : Array.isArray(had) ? [...had, v] : [had, v];
  }
  return out;
}

export type Answer = { address: string; search: string; status: number; to: string | null; by: 'page' | 'middleware' };

async function answer(page: Page, search: string): Promise<Answer> {
  const path_ = page.address;
  const admin = path_.startsWith('/admin/') ? adminMergedForward(path_, search) : null;
  if (admin) return { address: path_, search, status: 307, to: admin, by: 'middleware' };
  const listed = legacyRedirectTarget(path_, search);
  if (listed) return { address: path_, search, status: 308, to: listed, by: 'middleware' };
  const mod = require(path.join(WEB, page.file));
  try {
    await mod.default({ params: Promise.resolve(page.params ?? {}), searchParams: Promise.resolve(nextSearchParams(search)) });
  } catch (e) {
    const a = (e as { stubAnswer?: { status: number; to: string | null } }).stubAnswer;
    if (a) return { address: path_, search, ...a, by: 'page' };
    throw e;
  }
  throw new Error(`${page.file} answered nothing for ${search}`);
}

async function main() {
  const cases: Answer[] = [];
  for (const page of MOVED) {
    const src = readFileSync(path.join(WEB, page.file), 'utf8');
    for (const search of queriesFor(src)) cases.push(await answer(page, search));
  }
  const sha = execSync('git rev-parse --short HEAD', { cwd: WEB }).toString().trim();
  // The fixture's own shape (`lib/legacy-redirects.stub-answers.json`): one case per line, so a re-run diffs cleanly.
  const about =
    'What each redirect-only page answered BEFORE its forward moved into lib/legacy-redirects.ts (consolidation Phase 3, ' +
    `8 Dec 2026). Captured at ${sha} by scripts/stub-answers/capture.ts. Each case: [address, query, status, target, ` +
    'answered by]. 404 = the page called notFound(). Never hand-edited.';
  const lines = cases.map((c) => `  ${JSON.stringify([c.address, c.search, c.status, c.to, c.by])}`);
  process.stdout.write(
    `{\n "about": ${JSON.stringify(about)},\n "capturedAt": ${JSON.stringify(sha)},\n "pages": ${MOVED.length},\n "cases": [\n${lines.join(',\n')}\n ]\n}\n`,
  );
}
void main();
