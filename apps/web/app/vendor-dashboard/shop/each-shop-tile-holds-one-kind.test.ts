/**
 * 🗂 EACH SHOP TILE HOLDS ONE KIND OF THING (19 Dec 2026). The 15 Dec audit of the six tiles (owner: *"how about the
 * function of each page? is it in its simplest optimal form?"*) held these back until after 18 Dec; the owner approved
 * doing them then. The owner's "no keep it. but just make sure the interface is proper." (15 Dec) still stands:
 * Promote's "Shop · Promote ▾" row and Badges' "Choose what shows on your Shop" are NOT removed here. Held:
 *
 *   1 · BADGE REWARDS LIVE ONLY ON BADGES — the free booking fee, what each badge gave and "Your upgrades" are drawn
 *       by the Badges page (`BadgeRewards`). Promote › Gifts and Plan each keep one small link there, nothing more.
 *   2 · THE TOOLKIT KEEPS TOOLS — its front draws no Graphs, QR designs or Badges shelf, chip or featured graph, and
 *       counts only what it draws. Graphs are a row on Business, QR designs a row on Promote; each shelf's page keeps
 *       its address and its panel is named for its own tile.
 *   3 · SETTINGS KEEPS SETTINGS — "More tools" is gone from Settings; the same shelves, with the same grant gates, are
 *       the Toolkit's "Shop tools" (search finds them). Team stays a Settings row.
 *   4 · PLAN KEEPS PLAN ROWS — no door to Deep Search or to Team: what the plan includes is said as a fact under
 *       "What <plan> gives you"; Deep Search opens from the Toolkit.
 *   5 · A QR ROW'S WORDS ARE NEVER CUT — My QRs' rows wrap their name and their line.
 *   6 · THE BUSINESS LOADING SCREEN does not print "Business" a second time under its own title.
 *   7 · EVERY TOOL IS STILL REACHABLE — each tool that was in Settings › More tools is in the Toolkit; the old
 *       `?open=tools` door lands there.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { routes } from '@/lib/routes';
import { supplierPanelTitle } from '@/lib/supplier-panels';
import { DEEP_SEARCH_TOOL, SHOP_TOOLS_HREF, shopToolShelves, toolkitShopTools } from './shop-tool-shelves';
import { oldShopDoor } from './_components/shop-sections';

const WEB = join(__dirname, '..', '..', '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const SHOP = 'app/vendor-dashboard/shop';
const PLAN = 'app/vendor-dashboard/subscription/_components';

test('1 · badge rewards are drawn by Badges, and only linked from Promote and Plan', () => {
  const badges = code(`${SHOP}/badges/page.tsx`);
  assert.match(badges, /<BadgeRewards granted=\{granted\} names=\{names\} upgrades=\{upgrades\} \/>/, 'the Badges page lost its Badge rewards');
  const rewards = code(`${SHOP}/_components/badges/badge-rewards.tsx`);
  assert.match(rewards, /id="rewards"/);
  assert.match(rewards, /FREE_FEE_TITLE/, 'the free booking fee is not on Badges');
  assert.match(rewards, /rewardWords\(/, 'what each badge gave is not on Badges');
  assert.match(rewards, /<BadgeUpgradesSection data=\{upgrades\} \/>/, 'Your upgrades is not on Badges');

  const gifts = code(`${SHOP}/promote/_components/shop-gifts-section.tsx`);
  for (const gone of [/FREE_FEE_TITLE/, /freeFeeSummary/, /rewardWords\(/, /title="Badge rewards"/, /<Fold\b/]) assert.doesNotMatch(gifts, gone, `Promote › Gifts still draws badge rewards (${gone})`);
  assert.equal([...gifts.matchAll(/data-shop-gifts-badge-rewards-link/g)].length, 1, 'Promote › Gifts keeps exactly one link to Badges');
  assert.match(gifts, /routes\.vendorDashboard\.shop\.badges\(\) \+ '#rewards'/);
  assert.doesNotMatch(code(`${SHOP}/promote/_components/shop-gifts-data.ts`), /readGrantedRewards|readRewardNames/, 'Promote still reads what the badges gave');

  const plan = code(`${PLAN}/plan-screen.tsx`);
  assert.doesNotMatch(plan, /BadgeUpgradesSection|loadBadgeUpgradesSection/, 'Plan still draws Your upgrades');
  assert.equal([...plan.matchAll(/data-plan-badge-rewards-link/g)].length, 1, 'Plan keeps exactly one link to Badges');
  assert.match(plan, /routes\.vendorDashboard\.shop\.badges\(\)\}#upgrades/);
  // The one write follows its section: starting an upgrade redraws Badges.
  assert.match(code('app/vendor-dashboard/subscription/badge-upgrade-actions.ts'), /revalidatePath\('\/vendor-dashboard\/shop\/badges'\)/);
});

test('2 · the Toolkit keeps tools: graphs are Business’s, QR designs Promote’s, badges the Badges tile’s', () => {
  const screens = code(`${SHOP}/store/_components/store-screens.tsx`);
  const front = screens.slice(screens.indexOf('export function StoreFront'), screens.indexOf('export function StoreShelfScreen'));
  for (const gone of [/StoreQrTile/, /StoreGraphTile/, /StoreBadgeTile/, /SHELF_TITLE\.(qr|graphs|badges)/, /k-graph|k-qr|k-badge/, /isNewGraph/, /New · Recommended/]) {
    assert.doesNotMatch(front, gone, `the Toolkit front still draws something that is not a tool (${gone})`);
  }
  assert.doesNotMatch(screens, /key: 'k-(qr|graph|badge)', label:/, 'the Toolkit front still has a QR designs / Graphs / Badges chip');
  assert.match(screens, /SHELF_HOME_TILE = \{ graphs: 'Business', qr: 'Promote', badges: 'Badges' \}/);
  assert.match(front, /toolkitItems\(listFacts\(d\)\)\.filter\(\(i\) => i\.kind === 'widget' \|\| i\.kind === 'template'\)/, 'the Toolkit counts things it does not draw');
  assert.match(front, /filter\(\(sh\): boolean => !livesOnAnotherTile\(sh\)\)/);

  // Moved, not lost: one row on each tile opens the shelf, whose page keeps its address.
  const business = code(`${SHOP}/business/page.tsx`);
  assert.match(business, /data="business-graphs"[\s\S]{0,200}href=\{routes\.vendorDashboard\.shop\.store\.shelf\('graphs'\)\}/, 'Business has no Graphs row');
  const promote = code(`${SHOP}/promote/_components/promote-rows.tsx`);
  assert.match(promote, /data="promote-qr-designs"[\s\S]{0,200}href=\{routes\.vendorDashboard\.shop\.store\.shelf\('qr'\)\}/, 'Promote has no QR designs row');
  assert.equal(routes.vendorDashboard.shop.store.shelf('graphs'), '/vendor-dashboard/shop/store/graphs');
  assert.equal(routes.vendorDashboard.shop.store.shelf('qr'), '/vendor-dashboard/shop/store/qr');

  // …and its panel is named for the tile it lives on, never "Toolkit".
  assert.equal(supplierPanelTitle('shop/store/[shelf]', { shelf: 'graphs' }), 'Business');
  assert.equal(supplierPanelTitle('shop/store/[shelf]/[item]', { shelf: 'graphs', item: 'reply' }), 'Business');
  assert.equal(supplierPanelTitle('shop/store/[shelf]', { shelf: 'qr' }), 'Promote');
  assert.equal(supplierPanelTitle('shop/store/[shelf]/[item]', { shelf: 'qr', item: 'dates' }), 'Promote');
  assert.equal(supplierPanelTitle('shop/store/[shelf]', { shelf: 'tools' }), 'Toolkit');
  assert.equal(supplierPanelTitle('shop/store'), 'Toolkit');
  assert.equal(supplierPanelTitle('shop/badges'), 'Badges');
  assert.match(code('app/vendor-dashboard/_components/supplier-panel-from-query.tsx'), /<SupplierPanel at=\{open\.key\} byQuery params=\{open\.params\}>/);
});

test('3 · Settings keeps settings: More tools is the Toolkit’s Shop tools', () => {
  const settings = code('app/vendor-dashboard/settings/settings-view.tsx') + code('app/vendor-dashboard/settings/page.tsx') + code('app/vendor-dashboard/settings/settings-rows.ts');
  assert.doesNotMatch(settings, /More tools|more-tools|settings-tool|shopToolShelves|toolkitShopTools/, 'Settings still holds the tools');
  assert.match(settings, /data="settings-team"[^>]*href=\{routes\.vendorDashboard\.team\(\)\}/, 'Team left Settings');

  const screens = code(`${SHOP}/store/_components/store-screens.tsx`);
  assert.match(screens, /<section id=\{SHOP_TOOLS_ANCHOR\}[^>]*data-store-shop-tools="">/, 'the Toolkit front has no Shop tools');
  assert.match(screens, /<StoreDoorRow key=\{t\.href\} href=\{t\.href\} title=\{t\.label\} line=\{t\.sub\} show=\{SHOP_TOOLS_CHIP\.key\} \/>/);
  // Search and the chips find them: a door row carries the Toolkit's own row marks, inside a list inside a block.
  const row = code(`${SHOP}/store/_components/store-views.tsx`);
  assert.match(row, /<li data-store-row="" data-store-name=\{title\} data-store-show=\{show\} data-store-door="">/);
  assert.match(screens, /data-store-block="" data-store-shop-tools-shelf=\{g\.key\}>[\s\S]{0,200}data-store-list=""/);
  assert.match(code(`${SHOP}/store/_components/store-data.ts`), /toolkitShopTools\(\{/, 'the Toolkit does not read its Shop tools');
});

test('4 · Plan keeps plan rows: no door to Deep Search or Team', () => {
  const rows = code(`${PLAN}/plan-rows.tsx`);
  assert.doesNotMatch(rows, /deepSearch\(\)|\/vendor-dashboard\/team|\/vendor-dashboard\/deep-search/, 'Plan still opens Deep Search or Team');
  assert.match(rows, /\{deepSearch \? <DatesRow data="plan-deep-search" title="Deep Search" line=\{deepSearch\.line\} \/> : null\}/, 'what the plan includes for Deep Search is no longer said');
  assert.match(rows, /\{extras \? <DatesRow data="plan-extras" title="Extra seats and branches" line=\{extras\.line\} \/> : null\}/);
  // Deep Search's door is the Toolkit (web only — the store shell refuses its route).
  const web = toolkitShopTools({ hasMoodboardLibraryAccess: false, hasMusicRepertoireAccess: false, storeShell: false }).flatMap((g) => g.tools);
  assert.ok(web.includes(DEEP_SEARCH_TOOL), 'Deep Search has no door in the Toolkit');
  assert.equal(DEEP_SEARCH_TOOL.href, routes.vendorDashboard.deepSearch());
  const app = toolkitShopTools({ hasMoodboardLibraryAccess: false, hasMusicRepertoireAccess: false, storeShell: true }).flatMap((g) => g.tools);
  assert.ok(!app.includes(DEEP_SEARCH_TOOL), 'Deep Search is offered in the store app, where its route is refused');
});

test('5 · a QR row’s words are never cut', () => {
  const list = code(`${SHOP}/qrs/_components/my-qrs-list.tsx`);
  const rows = [...list.matchAll(/<TemplateRow\b/g)].length;
  assert.ok(rows >= 3, 'My QRs lost its rows');
  // Every row says `wrap`, right after its `data` name.
  assert.equal([...list.matchAll(/data=(\{`my-qr-\$\{code\}`\}|"my-qr-[a-z-]+")\s+wrap\b/g)].length, rows, 'a My QRs row is cut with …');
  const row = code('app/_components/template-rows.tsx');
  assert.match(row, /wrap \? '\[overflow-wrap:anywhere\]' : 'truncate'/, 'a wrapping row still truncates its name');
  assert.match(row, /wrap \? 'leading-snug \[overflow-wrap:anywhere\]' : 'truncate'/, 'a wrapping row still truncates its line');
});

test('6 · the Business loading screen names its card "Graphs", not "Business" a second time', () => {
  const loading = code(`${SHOP}/business/loading.tsx`);
  assert.match(loading, /<ToolPinGhost title="Business" \/>/);
  assert.doesNotMatch(loading, /<Ghost known="Business"/, 'the loading screen says Business twice');
  assert.match(loading, /<Ghost known="Graphs" textClassName="sn-eye" \/>/);
  assert.match(code(`${SHOP}/business/page.tsx`), /<span className="sn-eye">Graphs<\/span>/, 'the streaming placeholder still says Business under Business');
});

test('7 · every tool that was in Settings › More tools is in the Toolkit, and the old door lands there', () => {
  const shelves = shopToolShelves(true, true).flatMap((g) => g.tools.map((t) => t.href));
  const tools = toolkitShopTools({ hasMoodboardLibraryAccess: true, hasMusicRepertoireAccess: true, storeShell: false }).flatMap((g) => g.tools.map((t) => t.href));
  for (const h of shelves.filter((h) => h !== '/vendor-dashboard/team')) assert.ok(tools.includes(h), `${h} was lost in the move`);
  assert.equal(tools.length, 12, 'the twelve tools Settings › More tools held');
  assert.equal(new Set(tools).size, tools.length, 'a tool is listed twice');
  assert.equal(SHOP_TOOLS_HREF, '/vendor-dashboard/shop/store#shop-tools');
  assert.equal(oldShopDoor({ open: 'tools' }), SHOP_TOOLS_HREF);
});
