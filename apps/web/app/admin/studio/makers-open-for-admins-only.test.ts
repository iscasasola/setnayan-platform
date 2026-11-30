/**
 * 🛡 THE MAKERS OPEN FOR A SETNAYAN ADMIN AT ANY TIME, AND FOR NOBODY ELSE THROUGH THIS DOOR.
 *
 * Owner, 30 Nov 2026: *"allow admin account to access these makers anytime. Cake maker, Gown maker, shoe maker"* ·
 * *"setnayan Admin accounts. not supplier admin accounts. suppliers need to purchase these"*.
 *
 *   1. Admin › Studio › Makers is a wired Studio tab, and the Studio page asks `requireAdmin()` before it reads a thing.
 *   2. The gate itself: a staff admin profile passes; a supplier's shop admin (an ordinary account) does not, and is
 *      sent Home.
 *   3. The tab grants nothing to any shop: it calls no maker action, and the Cake Maker opens in `preview` (Send is
 *      off, and the send never leaves even if pressed), the Gown Maker without `send`.
 *   4. Suppliers still buy the makers: the Toolkit gate (`readShopSpecialToolOpen`) and `PAID_STORE_TOOLS` carry no
 *      admin bypass.
 *   5. The sample shop invents no price (no cake card) and the Shoe Maker row says it is a prototype, with no door.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';
import { isAdminProfile } from '@/lib/admin/admin-predicate';
import { PAID_STORE_TOOLS } from '@/lib/supplier-store';

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(web, rel), 'utf8'));

const page = read('app/admin/studio/page.tsx');
const surface = read('app/admin/studio/_surfaces/makers-surface.tsx');
const designer = read('app/_components/cake-maker/cake-designer.tsx');

test('1 · Makers is a wired Studio tab behind requireAdmin', () => {
  assert.match(page, /'makers',/, 'makers is one of the Studio TABS');
  assert.match(page, /key: 'makers'[^}]*wired: true/, 'the rail draws the Makers tab, wired');
  assert.match(page, /tab === 'makers' \? \(\s*<MakersSurface \/>/, 'the tab renders the Makers surface');
  const gate = page.indexOf('await requireAdmin()');
  assert.ok(gate > 0, 'the Studio page asks requireAdmin');
  assert.ok(gate < page.indexOf('await searchParams'), 'requireAdmin runs before the page reads anything');
});

test('2 · a staff admin passes; a supplier shop admin does not and goes Home', () => {
  assert.equal(isAdminProfile({ account_type: 'admin' }), true);
  assert.equal(isAdminProfile({ is_internal: true }), true);
  assert.equal(isAdminProfile({ is_team_member: true }), true);
  // A supplier who is the "admin" of their own shop is an ordinary account to Setnayan.
  assert.equal(isAdminProfile({ account_type: 'vendor', is_internal: false, is_team_member: false }), false);
  assert.equal(isAdminProfile({ account_type: 'couple' }), false);
  assert.equal(isAdminProfile(null), false);
  const gate = read('lib/admin/require-admin.ts');
  assert.match(gate, /if \(!gate\.isAdmin\) redirect\(NOT_ADMIN_LANDING\)/, 'requireAdmin sends a non-admin away');
});

test('3 · the tab sends and saves nothing', () => {
  assert.doesNotMatch(surface, /cakeAction|gownAction|cake-call|gown-call/, 'no maker action from the admin tab');
  assert.match(surface, /<CakeDesigner[^>]*\bseed=\{cakeSeed\}[^>]*\bpreview\b/, 'the Cake Maker opens seeded, in preview');
  assert.doesNotMatch(surface, /<GownDesigner[^>]*\bsend=/, 'the Gown Maker opens without send');
  assert.match(designer, /if \(preview \|\| overCap/, 'a preview press never sends');
  assert.match(designer, /\{preview \? \(\s*<ActionButton[^>]*label="Preview: sending is off"[^>]*disabled/, 'preview shows no Send');
});

test('4 · suppliers still buy the makers (no admin bypass in their gate)', () => {
  assert.ok((PAID_STORE_TOOLS as readonly string[]).includes('cake_tool'));
  assert.ok((PAID_STORE_TOOLS as readonly string[]).includes('attire_tool'));
  const gate = read('lib/paid-widget-open.server.ts');
  assert.doesNotMatch(gate, /is_admin|isAdmin|requireAdmin/, 'the Toolkit gate stays a purchase gate');
});

test('5 · the sample shop invents no price; the Shoe Maker is a prototype with no door', async () => {
  const { cakePreviewRead, SHOE_PROTOTYPE_LINE } = await import('./_surfaces/makers-surface');
  const r = cakePreviewRead();
  assert.deepEqual(r.cards, [], 'no cake card, so no price');
  assert.deepEqual(r.photos, []);
  assert.equal(r.guests, null);
  assert.match(SHOE_PROTOTYPE_LINE, /Prototype only/);
  assert.match(surface, /<MakerRow icon=\{Footprints\} title="Shoe Maker" line=\{SHOE_PROTOTYPE_LINE\} id="shoe" \/>/, 'no onOpen on the shoe row');
});
