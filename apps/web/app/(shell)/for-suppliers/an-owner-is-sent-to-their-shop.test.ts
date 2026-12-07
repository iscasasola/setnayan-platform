/**
 * an-owner-is-sent-to-their-shop.test.ts — /for-suppliers never pitches "Open your shop" to a person who has one.
 *
 * Owner, 8 Dec 2026, on the live page, signed in as a supplier: *"it is asking to open a new shop but this account on
 * the browser already has a shop"*. The hero button, the Free plan card, the closing title and button and the pill that
 * follows the reader all said "Open your shop", and "No card needed." sat under the hero.
 *
 * The rule:
 *   · a signed-in owner of a NAMED shop — the one rule `/open-shop` redirects on (`hasNamedShop`, read off
 *     `vendor_profiles_self`) — gets "Go to your shop" on every button, straight to the Shop console, the close
 *     "Your shop is open." and no "No card needed.";
 *   · signed out, no shop, an unnamed shop, or a read that was refused or threw → exactly today's page;
 *   · the read rides the page's ONE `Promise.all`, never a round trip after it.
 *
 * SABOTAGE (run 7 Dec 2026, see the PR): `readViewerHasShop` believing a refused read (`if (error) return true`, and
 * later dropping the `error ||` check) → RED; the close button typed back to `{OPEN_SHOP}` / "Open your shop" → RED;
 * the following pill sent to `{OPEN_SHOP}` → RED. Restored → green.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hasNamedShop, readViewerHasShop } from '@/lib/viewer-has-shop';
import { SHOP_CONSOLE_HOME } from '@/lib/shop-console-path';
import { OPEN_SHOP_CTA, frontDoor } from '@/app/for-suppliers/_components/supplier-front-data';

const HERE = import.meta.dirname; // app/(shell)/for-suppliers
const APP = join(HERE, '..', '..');
const read = (p: string) => stripComments(readFileSync(p, 'utf8'));
const PAGE = read(join(HERE, 'page.tsx'));
const FRONT = read(join(APP, 'for-suppliers', '_components', 'supplier-front-page.tsx'));

const HREF = { openShop: 'https://www.setnayan.com/open-shop', console: `https://www.setnayan.com${SHOP_CONSOLE_HOME}` };

/** A fake `vendor_profiles_self` read: what the query resolves to, or a throw. */
function reader(answer: { data: { business_name?: string | null }[] | null; error: unknown } | 'throws'): SupabaseClient {
  const fake = {
    from: () => ({
      select: () => ({
        eq: () => (answer === 'throws' ? Promise.reject(new Error('network')) : Promise.resolve(answer)),
      }),
    }),
  };
  return fake as unknown as SupabaseClient;
}

test('an owner never reads "Open your shop": every button says "Go to your shop" and goes to the console', () => {
  const door = frontDoor(true, HREF);
  for (const [k, v] of Object.entries(door)) {
    assert.ok(!(typeof v === 'string' && /open your shop/i.test(v)), `an owner's ${k} says "Open your shop": ${v}`);
  }
  assert.equal(door.cta, 'Go to your shop');
  assert.equal(door.href, HREF.console, 'the owner’s button does not go to their Shop console');
  assert.equal(door.closeTitle, 'Your shop is open.');
  assert.equal(door.freeLine, null, '"No card needed." is pitched to a person who already has a shop');
});

test('a visitor with no shop gets today’s page, word for word', () => {
  assert.deepEqual(frontDoor(false, HREF), {
    cta: 'Open your shop',
    href: HREF.openShop,
    closeTitle: 'Open your shop.',
    closeLede: 'Then make your first service card. Free.',
    freeLine: 'No card needed.',
    todayLine: 'Open your shop. Bring your clients.',
  });
  assert.equal(OPEN_SHOP_CTA, 'Open your shop');
});

test('"has a shop" is true only on a read that SAW a named shop — never on a guess', async () => {
  const named = { business_name: 'Tita Nena’s Catering' };
  assert.equal(await readViewerHasShop(reader({ data: [named], error: null }), 'u1'), true);
  assert.equal(await readViewerHasShop(reader({ data: [{ business_name: null }, named], error: null }), 'u1'), true, 'an owner of two shops, one named');
  assert.equal(await readViewerHasShop(reader({ data: [named], error: null }), null), false, 'signed out');
  assert.equal(await readViewerHasShop(reader({ data: [], error: null }), 'u1'), false, 'no shop');
  assert.equal(await readViewerHasShop(reader({ data: [{ business_name: '   ' }], error: null }), 'u1'), false, 'a never-named shop is still in set-up');
  assert.equal(await readViewerHasShop(reader({ data: [named], error: { message: 'permission denied' } }), 'u1'), false, 'a refused read');
  assert.equal(await readViewerHasShop(reader({ data: null, error: null }), 'u1'), false, 'no data at all');
  assert.equal(await readViewerHasShop(reader('throws'), 'u1'), false, 'a read that threw');
  assert.equal(hasNamedShop({ business_name: ' A ' }), true);
});

test('the component draws every call to act from `frontDoor`, and types none of its own', () => {
  assert.match(FRONT, /const door = frontDoor\(hasShop, \{ openShop: OPEN_SHOP, console: SHOP_CONSOLE \}\);/);
  assert.match(FRONT, /const SHOP_CONSOLE = onSiteHref\(shopConsolePath\(null\), SITE\);/);
  assert.doesNotMatch(FRONT, /Open your shop|No card needed|Your shop is open|Go to your shop/, 'a call-to-act word is typed in the component, so it cannot follow the viewer');
  assert.doesNotMatch(FRONT, /href=\{OPEN_SHOP\}/, 'a button links /open-shop whoever is reading');
  assert.match(FRONT, /<OpenShopFollow href=\{door\.href\} label=\{door\.cta\}/);
  assert.match(FRONT, /\{door\.freeLine \? </);
  assert.match(FRONT, /cta: t === 'free' \? door\.cta : 'Get verified', href: t === 'free' \? door\.href :/);
});

test('the page reads the viewer’s shop inside its ONE Promise.all, the way /open-shop decides', () => {
  const at = PAGE.indexOf('const [p, fee, giftRead, catalog, papicCapture, cardTemplates, hasShop] = await Promise.all([');
  assert.ok(at > 0, 'the page’s one batch no longer hands out `hasShop`');
  const batch = PAGE.slice(at, PAGE.indexOf(']);', at));
  assert.match(batch, /getCurrentUser\(\)[\s\S]*readViewerHasShop\(/, 'the shop read is not in the page’s parallel batch');
  assert.match(batch, /\.catch\(\(\) => false\)/, 'a thrown read must fall back to the page as drawn');
  assert.match(PAGE, /hasShop=\{hasShop\}/);
  const lib = read(join(APP, '..', 'lib', 'viewer-has-shop.ts'));
  assert.match(lib, /\.from\('vendor_profiles_self'\)/, 'the shop is read off the table, not its own projection');
  const open = read(join(APP, 'open-shop', 'page.tsx'));
  assert.match(open, /if \(hasNamedShop\(row\)\) redirect\(/, '/open-shop decides "has a shop" some other way');
});
