/**
 * 🗺 SITE.md IS NEVER STALE (consolidation plan § 3, Phase 3, owner 8 Dec 2026; docs/adr/0004).
 *
 * `SITE.md` (repo root) is generated from the page files and the redirect list by `scripts/gen-site-md.ts`. A PR that
 * adds, moves or removes a page or a forward and does not regenerate it fails here.
 * Fix: `pnpm --filter @setnayan/web site:gen`, then commit SITE.md.
 *
 * SABOTAGE (run 8 Dec 2026): adding a row to SITE.md by hand, or deleting one page file, turns this red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { SITE_MD_PATH, addressOf, buildSiteMd } from '../scripts/gen-site-md';

test('SITE.md matches what the page files and the redirect list say today', () => {
  const now = readFileSync(SITE_MD_PATH, 'utf8');
  assert.ok(now === buildSiteMd(), 'SITE.md is stale: run `pnpm --filter @setnayan/web site:gen` and commit it');
});

test('a route group adds no segment; slots, intercepting folders, private folders and labs are no address', () => {
  assert.equal(addressOf('(shell)/pricing/page.tsx'), '/pricing');
  assert.equal(addressOf('(hub)/page.tsx'), '/');
  assert.equal(addressOf('dashboard/[eventId]/guests/page.tsx'), '/dashboard/[eventId]/guests');
  assert.equal(addressOf('vendor-dashboard/@rise/[...rest]/page.tsx'), null);
  assert.equal(addressOf('dashboard/[eventId]/@panel/(.)schedule/page.tsx'), null);
  assert.equal(addressOf('admin/_components/x/page.tsx'), null);
  assert.equal(addressOf('dev/account-lab/page.tsx'), null);
});
