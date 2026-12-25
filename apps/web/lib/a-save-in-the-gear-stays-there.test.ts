/**
 * ⚙ A SAVE MADE IN THE SHOP SETTINGS STAYS THERE. The settings open on several of the shop's pages; a Team save comes
 * back to whichever one it was made on (`gearReturnFrom`), and `saveInPlace` must read that address as "saved here",
 * never follow it. The pages are READ from the tree, so a new page with the ⚙ fails this until it is named.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { inPlaceAnswer, SHOP_GEAR_SCREENS, supplierScreen } from './save-in-place';
import { stripComments } from './strip-comments';

{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    return load.call(this, request, ...rest);
  };
}

const ROOT = join(__dirname, '..', 'app', 'vendor-dashboard');

const pages = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name.startsWith('@') ? [] : pages(join(dir, e.name))) : e.name === 'page.tsx' ? [join(dir, e.name)] : [],
  );

test('every page that opens the Shop settings is a page a save there may stay on', () => {
  const found = pages(ROOT)
    .filter((f) => /shopGearBody(Always)?\(/.test(stripComments(readFileSync(f, 'utf8'))))
    .map((f) => relative(ROOT, f).replace(/\/?page\.tsx$/, ''))
    .sort();
  assert.ok(found.length >= 4, `found only ${found.join(', ')}`);
  assert.deepEqual(found, [...SHOP_GEAR_SCREENS].sort());
});

test('the Team door reads the address a ⚙ save comes back to, and still says a refusal', async () => {
  const { gearReturnFrom } = await import('./gear-return.server');
  const door = stripComments(readFileSync(join(ROOT, '..', '_actions', 'stay-registry', 'supTeam.ts'), 'utf8'));
  assert.match(door, /within: \[supplierScreen\('team'\), supplierScreen\('shop'\), \.\.\.SHOP_GEAR_SCREENS\.map\(supplierScreen\)\]/);
  const words = { within: SHOP_GEAR_SCREENS.map(supplierScreen), refuse: (q: URLSearchParams) => q.get('error') };
  for (const s of SHOP_GEAR_SCREENS) {
    const from = `https://x.test/vendor-dashboard/${s}?gear=1`;
    assert.deepEqual(inPlaceAnswer(gearReturnFrom(from, '/vendor-dashboard/team', 'saved=1', 'team'), words), { ok: true });
    assert.deepEqual(inPlaceAnswer(gearReturnFrom(from, '/vendor-dashboard/team', 'error=No%20such%20person', 'team'), words), { ok: false, error: 'No such person' });
  }
  // A gate's bounce still leaves.
  assert.equal(inPlaceAnswer('/vendor-dashboard', words), 'navigate');
  assert.equal(inPlaceAnswer('/login?next=%2Fvendor-dashboard%2Fprofile', words), 'navigate');
});

test('the two "Who works what" forms say when they saved', () => {
  const view = readFileSync(join(ROOT, 'team', '_components', 'helpers-view.tsx'), 'utf8');
  const services = readFileSync(join(ROOT, 'team', '_components', 'who-works-what-services.tsx'), 'utf8');
  assert.match(view, /<StayForm door="supTeam\.updateVendorTeamMember" action=\{actions\.update\} sayNote/);
  assert.match(services, /<StayForm door="supTeam\.setVendorAgentServices" action=\{action\} sayNote/);
});
