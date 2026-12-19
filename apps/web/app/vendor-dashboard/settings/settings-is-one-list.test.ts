/**
 * SETTINGS IS ONE LIST, AND EVERY ROW GOES SOMEWHERE REAL (simpler supplier dashboard step 6; prototype
 * SCREENS.settings · SCREENS.help · SCREENS.more · SHEETS.avatar).
 *
 * Held:
 *   · More tools IS the shop's shelves (`shopToolShelves`): a tool added there appears in it; the grant gates stay
 *     (Moodboard library, Repertoire); "Team & Setnayan" is not doubled (Team is its own Settings row); Deep Search is
 *     withheld in the store shell (the route is refused there). 🗂 The LIST LEFT SETTINGS on 19 Dec 2026 (the six-tile
 *     audit: Settings keeps settings; its tools belong in the Toolkit) — it is the Toolkit's "Shop tools" now
 *     (`toolkitShopTools`), and Settings draws no More tools fold;
 *   · every href on Settings and Help, and every row of the avatar sheet, resolves to a page in this app (no dead row);
 *   · Settings opens from the profile picture for an owner AND a helper — the only door since More left the bar
 *     (owner "Yes to all", 2026-10-21: Today · Customers · Shop · Hub);
 *   · Settings carries NO sign-out (owner 2026-08-13 — the avatar only; `seam-invariants.test.ts` holds the rule);
 *   · the account sheet gets the supplier's rows from the supplier layout only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { shopToolShelves, TOOLS_WITH_OTHERS, toolkitShopTools } from '../shop/shop-tool-shelves';
import { SUPPLIER_HELP_ROWS, SETTINGS_HELP_HREF } from './settings-rows';
import { legacyRedirectTarget } from '@/lib/legacy-redirects';
import { scopedMemberAvatarRows, supplierAvatarRows } from '../_components/supplier-avatar-rows';

const HERE = dirname(fileURLToPath(import.meta.url)); // app/vendor-dashboard/settings
const APP = join(HERE, '..', '..');
const SETTINGS = stripComments(readFileSync(join(HERE, 'page.tsx'), 'utf8') + readFileSync(join(HERE, 'settings-view.tsx'), 'utf8'));
const LAYOUT = stripComments(readFileSync(join(HERE, '..', 'layout.tsx'), 'utf8'));

/** Does `/a/b?x#y` name a page in app/? Route groups `(x)` are skipped through; a `[segment]` matches any one part. */
function isPage(href: string): boolean {
  const parts = (href.split(/[?#]/)[0] ?? '').split('/').filter(Boolean);
  const walk = (dir: string, rest: string[]): boolean => {
    if (!existsSync(dir)) return false;
    const entries = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory());
    if (rest.length === 0) {
      if (existsSync(join(dir, 'page.tsx'))) return true;
      return entries.some((e) => e.name.startsWith('(') && walk(join(dir, e.name), rest));
    }
    const [head = '', ...tail] = rest;
    return entries.some((e) =>
      e.name === head ? walk(join(dir, e.name), tail)
      : e.name.startsWith('(') ? walk(join(dir, e.name), rest)
      : /^\[[^.\]]+\]$/.test(e.name) ? walk(join(dir, e.name), tail)
      : false,
    );
  };
  return walk(APP, parts);
}

const all = (o: { hasMoodboardLibraryAccess: boolean; hasMusicRepertoireAccess: boolean; storeShell: boolean }) =>
  toolkitShopTools(o).flatMap((g) => g.tools.map((t) => t.href));

test('Settings draws no More tools — the list is the Toolkit’s Shop tools (19 Dec 2026)', () => {
  assert.doesNotMatch(SETTINGS, /More tools|more-tools|settings-tool/, 'Settings holds tools again — it keeps settings');
  assert.match(SETTINGS, /data="settings-team"/, 'Team left Settings');
});

test('More tools is the shelves, minus Team, plus (web only) Deep Search — no Manpower (owner 2026-11-09)', () => {
  const shelves = shopToolShelves(true, true).flatMap((g) => g.tools.map((t) => t.href));
  const tools = all({ hasMoodboardLibraryAccess: true, hasMusicRepertoireAccess: true, storeShell: false });
  for (const h of shelves.filter((h) => h !== '/vendor-dashboard/team')) assert.ok(tools.includes(h), `${h} lost from More tools`);
  assert.ok(!tools.includes('/vendor-dashboard/team'), 'Team is doubled — it is its own Settings row');
  assert.ok(!tools.some((h) => /manpower/.test(h)), 'Manpower gigs has a door again (owner 2026-11-09, Lane E: no door for now)');
  assert.ok(tools.includes('/vendor-dashboard/deep-search'));
  // 13 = the prototype's fifteen + "Questions for the couple" (owner 2026-11-04, "Yes, every supplier": every trade
  // writes a question set, so every shop gets the doorway — `lib/questions-for-every-supplier.test.ts`), less Stories
  // and Recaps (owner 2026-11-06, "ONE HOME FOR EVERY PROMOTE TOOL": they live in Shop › Promote › Share your work now),
  // less Reviews (same ruling: read + replied in place on Shop › Page › Reviews and stories).
  // 12 since 2026-11-09: Manpower left (Lane E, owner: "Remove manpower gigs lets not deal with this first").
  assert.equal(tools.length, 12, 'the prototype’s fifteen + Questions for the couple, less Stories, Recaps, Reviews and Manpower, with every grant');
  for (const gone of ['/vendor-dashboard/real-stories', '/vendor-dashboard/recaps', '/vendor-dashboard/reviews']) assert.ok(!tools.includes(gone), `${gone} is still in More tools`);
  assert.ok(!all({ hasMoodboardLibraryAccess: true, hasMusicRepertoireAccess: true, storeShell: true }).includes('/vendor-dashboard/deep-search'));
});

test('the grant gates stay', () => {
  const none = all({ hasMoodboardLibraryAccess: false, hasMusicRepertoireAccess: false, storeShell: false });
  assert.ok(!none.includes('/vendor-dashboard/moodboard-library'));
  assert.ok(!none.includes('/vendor-dashboard/repertoire'));
});

test('a tool added to the shelves reaches the Toolkit’s Shop tools with no edit', () => {
  const extra = { href: '/vendor-dashboard/attributes?probe=1', label: 'Probe', sub: 'probe' };
  TOOLS_WITH_OTHERS.push(extra);
  try {
    assert.ok(all({ hasMoodboardLibraryAccess: false, hasMusicRepertoireAccess: false, storeShell: false }).includes(extra.href));
  } finally {
    TOOLS_WITH_OTHERS.pop();
  }
});

test('every row goes to a real page', () => {
  const hrefs = [
    ...all({ hasMoodboardLibraryAccess: true, hasMusicRepertoireAccess: true, storeShell: false }),
    ...SUPPLIER_HELP_ROWS.map((r) => r.href),
    ...supplierAvatarRows().map((r) => r.href),
    SETTINGS_HELP_HREF,
    ...[...SETTINGS.matchAll(/href="([^"]+)"/g)].map((m) => m[1] ?? ''),
  ];
  // A retired address the one redirect list forwards (consolidation Phase 3, 8 Dec 2026: `/vendor-dashboard/help` →
  // Settings with Help open) goes to a real page when its forward does.
  const lands = (h: string) => {
    const [path = '', search = ''] = h.split('#')[0]!.split(/(?=\?)/);
    const to = legacyRedirectTarget(path, search);
    return isPage(h) || (to !== null && isPage(to));
  };
  const dead = hrefs.filter((h) => !lands(h));
  assert.deepEqual(dead, [], `rows that go nowhere: ${dead.join(', ')}`);
});

test('Settings opens from the profile picture — for an owner, in the app shell, and for a helper', () => {
  for (const rows of [supplierAvatarRows(), supplierAvatarRows({ storeShell: true }), scopedMemberAvatarRows()]) {
    assert.ok(rows.some((r) => r.href === '/vendor-dashboard/settings'), 'an avatar sheet lost Settings — its only door now');
  }
});

test('Settings carries no sign-out; the account sheet carries the supplier rows', () => {
  assert.doesNotMatch(SETTINGS, /auth\/sign-out/);
  assert.match(LAYOUT, /<AccountSwitcher\s+data=\{switcherData\}\s+shopRows=\{switcherShopRows\}[^>]*\/>/);
});
