/**
 * a-filed-photo-is-never-deleted-or-moved.test.ts — 🔒 THE PORTFOLIO SELECT RULE, HELD ON THE SERVER (owner 3 Dec 2026,
 * DECISION_LOG "OWNER — PORTFOLIO DELETE / MOVE RULE"). A supplier may Delete or Move to group any of their own
 * Portfolio photos, EXCEPT one filed into a client's event files, and the server re-checks every photo — the bar's
 * counts are a courtesy, the phone's list a wish:
 *   1 · a LINKED photo is never deleted or moved: the server reads `event_supplier_files` (grp 'linked', by
 *       `portfolio_ref`) itself, and both plans keep every filed photo (executed against the pure planner too);
 *   2 · ownership is re-checked per photo: every read and write is under `.eq('vendor_profile_id', shopId)`, the plan is
 *       built from what the SERVER read, and the many-photo press runs only behind the shipped owner-only gate;
 *   3 · folded into the shipped `updateVendorProfileField` — no new server action file, no `'use server'` here;
 *   4 · 🗑 (owner 3 Dec 2026, "Delete for good") a filed photo is never deleted from an ALBUM or from STORAGE either:
 *       the album pick is planned against the same filed set, the file delete runs only over what no filed event file
 *       still names, and `shop_album_photos_remove` refuses it again in SQL (tests/db/portfolio-delete-for-good).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  ALBUM_GROUP,
  PAGE_GROUP,
  cardGroup,
  planAlbumDelete,
  planPortfolioDelete,
  planPortfolioMove,
  portfolioFilesToDelete,
  type ShopPhotos,
} from '@/lib/portfolio-select';

const ROOT = process.cwd();
const read = (rel: string) => stripComments(readFileSync(join(ROOT, rel), 'utf8'));
const RUN = read('lib/portfolio-select.server.ts');
const ACTIONS = read('app/vendor-dashboard/actions.ts');

test('1 · the server reads the filed photos itself, and neither plan touches one', () => {
  assert.match(
    RUN,
    /\.from\('event_supplier_files'\)\.select\('portfolio_ref'\)\.eq\('vendor_profile_id', shopId\)\.eq\('grp', 'linked'\)\.in\('portfolio_ref'/,
    'the filed photos are not read on the server, under this shop, by their portfolio_ref',
  );
  assert.match(RUN, /planPortfolioDelete\(shop, ownPicks, filed\)/, 'delete is not planned against the filed photos the server read');
  assert.match(RUN, /planAlbumDelete\(read\.albums, albumPicks, filed\)/, 'an album delete is not planned against the filed photos the server read');
  assert.match(RUN, /planPortfolioMove\(shop, picks, to, filed\)/, 'move is not planned against the filed photos the server read');
  const ref = 'r2://setnayan-media/vendors/s/portfolio/x.jpg';
  const shop: ShopPhotos = { page: [ref], cards: [{ id: 'c', order: [ref] }] };
  const filed = new Set([ref]);
  for (const plan of [
    planPortfolioDelete(shop, [{ id: '1', group: PAGE_GROUP, ref }], filed),
    planPortfolioMove(shop, [{ id: '1', group: PAGE_GROUP, ref }], cardGroup('c'), filed),
    planPortfolioMove(shop, [{ id: '1', group: cardGroup('c'), ref }], PAGE_GROUP, filed),
  ]) {
    assert.deepEqual(plan.done, [], 'a filed photo was planned to change');
    assert.equal(plan.page, null, 'the page list changed for a filed photo');
    assert.equal(plan.cards.size, 0, 'a card changed for a filed photo');
  }
});

test('2 · every read and write is under this shop’s own id', () => {
  // Each `.from(…)` chain, up to the next one: every one of them is bound to this shop.
  const chains = RUN.split('.from(').slice(1);
  const TABLES = ['vendor_profiles', 'vendor_services', 'event_supplier_files', 'vendor_papic_portfolio_photos', 'supplier_page_photo_notices', 'supplier_photo_originals'];
  for (const table of TABLES) {
    const mine = chains.filter((c) => c.startsWith(`'${table}'`));
    assert.ok(mine.length > 0, `${table} is not read`);
    for (const c of mine) assert.match(c.slice(0, 400), /\.eq\('vendor_profile_id', shopId\)/, `${table}: a read or write is not bound to this shop`);
  }
  assert.deepEqual(
    chains.map((c) => c.slice(1, c.indexOf("'", 1))).filter((t) => !TABLES.includes(t)),
    [],
    'the runner touches a table this guard does not hold',
  );
  assert.match(RUN, /\.update\(\{ \.\.\.fields, updated_at[\s\S]{0,120}\.eq\('vendor_service_id', serviceId\)\s*\.eq\('vendor_profile_id', shopId\)\s*\.select\(/, 'a card write is not bound to this shop, or not checked by its rows');
  assert.match(RUN, /commitPortfolio\(supabase, shopId, refs, `portfolio:select:\$\{randomUUID\(\)\}`, seen\)/, 'the page list is not written through the gallery’s own one step');
  assert.match(read('lib/shop-portfolio-commit.server.ts'), /p_vendor_profile_id: shopId, p_refs: refs/, 'the one step is not bound to this shop');
  // Who reads a client's files isn't everybody who moves photos: the server asks, or a filed photo would look free.
  assert.match(RUN, /createAdminClient\(\)\.from\('event_supplier_files'\)\.select\('portfolio_ref'\)/, 'the filed photos are read under the person’s own session');
  assert.match(RUN, /const read = await readShopPhotos\(\s*supabase,\s*shopId,/, 'the plan is not built from what the server read');
});

test('3 · folded into the shipped action, behind the page’s gate — no new server action', () => {
  const at = ACTIONS.indexOf('export async function updateVendorProfileField(');
  assert.ok(at > 0, 'updateVendorProfileField is gone');
  const body = ACTIONS.slice(at, ACTIONS.indexOf('\nexport ', at + 10));
  const gate = body.indexOf('resolveShopPageEditor(supabase, user.id');
  const run = body.indexOf('runPortfolioSelect(supabase, shopId, formData, { mayDelete: pageEditor?.ok === true && pageEditor.manages })');
  assert.ok(gate > 0 && run > gate, 'the many-photo press does not run behind the page’s gate');
  assert.doesNotMatch(readFileSync(join(ROOT, 'lib/portfolio-select.server.ts'), 'utf8'), /^['"]use server['"]/m, 'the runner became a server action file');
  assert.doesNotMatch(
    readFileSync(join(ROOT, 'app/vendor-dashboard/collections/_components/portfolio-select.tsx'), 'utf8'),
    /^['"]use server['"]/m,
    'the select layer became a server action file',
  );
});

test('4 · 🗑 a filed photo is never deleted — not from the page, a card, an album, or storage', () => {
  const ref = 'r2://setnayan-media/vendors/s/portfolio/x.jpg';
  const album = 'r2://setnayan-media/papic/vendor-s/portfolio/ev/a.jpg';
  const filed = new Set([ref, album]);
  // The page and every card: planned against the filed set (test 1). An album photo: the same set.
  const a = planAlbumDelete([{ photoId: 'p', ref: album }], [{ id: '1', group: ALBUM_GROUP, ref: album }], filed);
  assert.deepEqual(a.photoIds, [], 'a filed album photo was planned to be hidden');
  assert.deepEqual(a.kept, ['1']);
  // Storage: a file a filed event file still names is never in the delete list — whatever asked for it.
  const go = portfolioFilesToDelete([{ ref }, { ref: album }], { page: [], cards: [], filed: [...filed], notices: [], albums: [] }, new Set(['p']));
  assert.deepEqual(go, [], 'a file still named by a client’s filed event file was deleted');
  // …and the server reads the filed photos AGAIN after its writes, under this shop, before any file goes.
  assert.match(
    RUN,
    /readStillNamed[\s\S]{0,1200}\.from\('event_supplier_files'\)\.select\('portfolio_ref'\)\.eq\('vendor_profile_id', shopId\)\.eq\('grp', 'linked'\)/,
    'the file delete does not re-read the filed event files',
  );
  assert.match(RUN, /const go = portfolioFilesToDelete\(doomed, named,/, 'the files deleted are not the ones no row still names');
});
