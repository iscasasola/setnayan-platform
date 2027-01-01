/**
 * GUARD — THE SHOP FACE IS THE FIVE-TAB DRAWING (owner 1 Dec 2026; drawing `prototypes/supplier_five_tabs_2026-12-01/`
 * frames shop · shop-new · shop-fail, specs bd61aa71; brief § 4.3 and § 11). RE-AIMED from the 23 Nov Store-drawing
 * cover (Storage row · logo + View shop · Toolkit · Share · Promote · Promote/QR sheets): every door it held is still
 * reachable, each from its ONE home — the storage meter on Plan (`/subscription`, its `StorageMeter`), Toolkit and
 * Promote on their tiles, My QRs inside Promote.
 *
 *   1. The page edited in place, in the drawn order: cover · logo · name ✎ · seal · where ✎ · About ✎ · dashed slots.
 *   2. Change cover is the shipped `CoverPhotoMenu`; the logo is the picker, then the shipped `LogoPhotoMenu`.
 *   3. Each ✎ opens the shipped /profile editor (`ProfileChecklistEditor`) in a Sheet; About saves through Your page's
 *      own action. Nothing re-coded.
 *   4. The seal is status only — never a button or a link.
 *   5. The gaps come from `businessProfileChecklist`; each slot vanishes once filled.
 *   6. ONE main button (View my page) and a quiet Share; six tiles, one Lucide icon each, each to its one home.
 *   7. Gone from the face: storage bar · plan chip · badges · analytics · makers · services · the cover ⚙.
 *   8. Storage lives on Plan, honest when unread (the meter itself is unchanged).
 *
 * Sabotage: put the Storage row back (7 red) · make the seal a link (4 red) · a second main button (6 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { storageMeter } from '@/lib/supplier-store';
import { SHOP_TOOL_HREF } from './_components/shop-sections';

const COVER = stripComments(readFileSync(join(import.meta.dirname, '_components/shop-cover.tsx'), 'utf8'));
const PAGE = stripComments(readFileSync(join(import.meta.dirname, 'page.tsx'), 'utf8'));
const FACE = COVER.slice(COVER.indexOf('export function ShopFace'), COVER.indexOf('function LogoFace'));

test('1 · the page edited in place, in the drawn order', () => {
  const at = ['data-shop-cover=""', 'data-tour="shop-logo"', 'data-shop-name=""', 'data-shop-seal=', 'data-shop-where=""', 'data-shop-about=', '<Slot ', 'data-shop-numbers=""', 'data-shop-view-row=""', 'data-shop-tools=""'].map((k) => FACE.indexOf(k));
  assert.ok(at.every((n) => n >= 0), `the face lost a part: ${at.join(',')}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b), 'the face is not in the drawn order');
});

test('2 · Change cover is the shipped CoverPhotoMenu; the logo the picker, then LogoPhotoMenu', () => {
  assert.match(FACE, /data-shop-change-cover=""/);
  assert.match(FACE, /<CoverPhotoMenu coverUrl=\{d\.coverUrl\} facts=\{seat\.owned \? d\.uploadFacts : null\}/);
  assert.match(FACE, /<PhotoPickLabel[\s\S]{0,120}data="shop-logo"/);
  assert.match(FACE, /<LogoPhotoMenu logoUrl=\{d\.logoUrl\} logoItem=\{logoItem\} logoFields=\{d\.fields\} isVerified=\{d\.isVerified\} \/>/);
});

test('3 · each ✎ opens the shipped /profile editor in a Sheet; About saves through Your page’s action', () => {
  assert.match(FACE, /<ProfileChecklistEditor[\s\S]{0,200}asks=\{d\.asks\}/);
  assert.match(COVER, /<ShopDoorScreen title=\{title\} onClose=\{onClose\} data=\{`shop-\$\{data\}`\} half>/, 'a face sheet is not the shared Sheet');
  const parts = stripComments(readFileSync(join(import.meta.dirname, '_components/shop-face-parts.tsx'), 'utf8'));
  assert.match(parts, /await applyVendorPageDraft\(null, fd\)/);
  assert.match(parts, /fd\.append\('field', 'microsite_about'\)/);
  assert.match(FACE, /<AboutEditor vendorId=\{d\.uploadFacts\.vendorProfileId\} initial=\{d\.about \?\? ''\}/);
  for (const k of ['name', 'details', 'about']) assert.match(FACE, new RegExp(`openSheet\\('${k}'\\)`), `no ✎ opens ${k}`);
});

test('4 · the seal is status only — never a button or a link', () => {
  const seal = FACE.slice(FACE.indexOf('data-shop-seal="verified"') - 200, FACE.indexOf('data-shop-seal="not-yet"') + 200);
  assert.doesNotMatch(seal, /<a |<Link |<button|onClick/, 'the Verified seal became a door');
});

test('5 · the gaps come from the checklist; each slot vanishes once filled', () => {
  assert.match(FACE, /const gaps = seat\.manages \? d\.checklist\.filter\(\(i\) => !i\.ok && i\.key !== 'logo'\) : \[\];/);
  assert.match(PAGE, /const checklist = businessProfileChecklist\(profile\);/);
  assert.match(FACE, /\{d\.about === '' && seat\.page \? <Slot word="Add a short About"/, 'the About slot shows over a refused read or written words');
});

test('6 · ONE main button and a quiet Share; six tiles, each to its one home', () => {
  assert.equal((FACE.match(/\bmain\b(?=[\s\n]*icon)/g) ?? []).length, 2, 'View my page is drawn once (live or waiting) — and nothing else is main');
  assert.match(FACE, /tone="neutral" quiet icon=\{<Share[\s\S]{0,60}label="Share"/);
  const tiles = [...FACE.matchAll(/<ToolTile href=\{SHOP_TOOL_HREF\.(\w+)\} icon=\{(\w+)\} word="(\w+)"/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(tiles, [
    ['business', 'BarChart3', 'Business'],
    ['promote', 'Megaphone', 'Promote'],
    ['toolkit', 'Puzzle', 'Toolkit'],
    ['badges', 'Award', 'Badges'],
    ['plan', 'Crown', 'Plan'],
    ['settings', 'Settings', 'Settings'],
  ]);
  assert.deepEqual(SHOP_TOOL_HREF, {
    business: '/vendor-dashboard/shop/business',
    promote: '/vendor-dashboard/shop/promote',
    toolkit: '/vendor-dashboard/shop/store',
    badges: '/vendor-dashboard/shop/badges',
    plan: '/vendor-dashboard/subscription',
    settings: '/vendor-dashboard/settings',
  });
});

test('7 · gone from the face: storage, plan chip, badges, analytics, makers, services, the cover ⚙', () => {
  for (const gone of [/StorageRow|data-shop-storage|data-shop-plan-chip/, /ShopBadgeRow|data-shop-cover-badge|nextBadge/, /OneAnalyticsSection/, /ShopMakers|ShopTemplates/, /VendorServicesManager|ShopBundles|data-shop-service-add/, /data-shop-cover-gear|ShopSettings\b/, /FairSweepNotice/]) {
    assert.doesNotMatch(COVER + PAGE, gone, `${gone} is back on the Shop face`);
  }
});

test('7b · the photos couples shared land under the tiles, streamed, and draw nothing when none wait', () => {
  // Controller, 1 Dec (Today #8623 opens `/vendor-dashboard/shop#couple-photos`): the Approve list keeps its landing.
  assert.match(PAGE, /answers=\{\s*<Suspense fallback=\{null\}>\s*<CouplePhotosToAnswer \/>/);
  assert.ok(FACE.indexOf('{answers}') > FACE.indexOf('data-shop-tools=""'), 'the answers list sits above the six tiles');
  const list = stripComments(readFileSync(join(import.meta.dirname, '_components/couple-photos-list.tsx'), 'utf8'));
  assert.match(list, /id="couple-photos"/, 'the #couple-photos door has nothing to land on');
});

test('8 · storage lives on Plan, honest when unread', () => {
  const plan = stripComments(readFileSync(join(import.meta.dirname, '../subscription/_components/plan-rows.tsx'), 'utf8'));
  assert.match(plan, /<StorageMeter tier=\{tier\} read=\{storage\} \/>/);
  assert.deepEqual(storageMeter('pro', { status: 'unread' }), { kind: 'unread' });
  assert.equal(storageMeter('pro', null).kind, 'unread');
});
