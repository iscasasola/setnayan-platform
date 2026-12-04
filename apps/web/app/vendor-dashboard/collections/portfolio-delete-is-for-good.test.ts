/**
 * portfolio-delete-is-for-good.test.ts — 🗑 PORTFOLIO DELETE IS FOR GOOD (owner 3 Dec 2026, DECISION_LOG "PORTFOLIO
 * DELETE IS FOR GOOD"; the approved "Delete for good" drawing). Delete is permanent, so:
 *   1 · NOTHING IS DELETED WITHOUT THE CONFIRMATION: the bar's Delete only opens the sheet; the one press that deletes is
 *       the sheet's red "Delete for good"; Keep them, ✕, a tap outside and Back (the Sheet's own close) delete nothing;
 *   2 · the server runs in the owner's order: page + card writes → view counts → album photos hidden → files;
 *   3 · A FILE GOES ONLY THROUGH THE PINNED PATH: `planCleanupDelete` with the row's own scope, then
 *       `executeCleanupDelete` (lib/every-cleanup-delete-is-pinned.test.ts holds the rest of the tree, no new exemption);
 *       a failed delete is caught (an orphan, never an error to the supplier);
 *   4 · an album photo is HIDDEN, never hard-deleted, and its credits_spent is never written — and both functions are
 *       owner-only (executed in tests/db/portfolio-delete-for-good.db.test.ts).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const ROOT = process.cwd();
const read = (rel: string) => stripComments(readFileSync(join(ROOT, rel), 'utf8'));
const LAYER = read('app/vendor-dashboard/collections/_components/portfolio-select.tsx');
const SHEETS = read('app/_components/memories/memories-select-sheets.tsx');
const RUN = read('lib/portfolio-select.server.ts');

/** The body of `export function NAME(` up to the next top-level `export ` or `\nfunction `. */
function bodyOf(src: string, head: string): string {
  const at = src.indexOf(head);
  assert.ok(at >= 0, `${head} is gone`);
  const next = src.slice(at + head.length).search(/\n(export |async function |function )/);
  return next < 0 ? src.slice(at) : src.slice(at, at + head.length + next);
}

test('1 · the bar’s Delete only opens the sheet — the sheet’s “Delete for good” is the only press that deletes', () => {
  const layer = bodyOf(LAYER, 'export function PortfolioSelectLayer(');
  // The bar: every button only opens its sheet.
  assert.match(layer, /onPress: \(\) => !busy && setSheet\(a\.key\)/, 'a bar button does something other than open its sheet');
  // The one call that deletes, and where it sits: the delete sheet's onContinue, nowhere else.
  const runs = [...layer.matchAll(/run\('delete'/g)];
  assert.equal(runs.length, 1, 'Delete is run from more than one place');
  const sheet = layer.slice(layer.indexOf('<BulkDeleteSheet'), layer.indexOf('/>', layer.indexOf('<BulkDeleteSheet')));
  assert.match(sheet, /onContinue=\{\(\) => void run\('delete', null\)\}/, 'the delete runs from somewhere other than the sheet’s confirm');
  assert.match(sheet, /onKeep=\{\(\) => setSheet\(null\)\}/, 'Keep them / ✕ / outside / Back do more than close the sheet');
  assert.match(sheet, /confirm=\{PORTFOLIO_DELETE_CONFIRM\}/, 'the red button does not say “Delete for good”');
  assert.match(sheet, /title=\{portfolioDeleteTitle\}/);
  assert.match(sheet, /count=\{canOf\('delete'\)\.length\}/, 'the sheet’s N is not what Delete really takes');

  // The sheet: onContinue is wired to the red button only; every way out (Keep them, the Sheet's ✕ / outside / Back) is onKeep.
  const bulk = bodyOf(SHEETS, 'export function BulkDeleteSheet(');
  assert.equal([...bulk.matchAll(/onContinue/g)].length, 3, 'onContinue is used somewhere other than the red button (declared · typed · pressed)');
  assert.match(bulk, /<ActionButton tone="danger" main icon=\{Trash2\} label=\{pending \? 'Deleting…' : confirm\}[^>]*onClick=\{onContinue\}/, 'the red confirm is not the one onContinue press');
  assert.match(bulk, /<Sheet open onClose=\{pending \? \(\) => \{\} : onKeep\}/, '✕, a tap outside or Back does more than keep them');
  assert.match(bulk, /label="Keep them"[^>]*onClick=\{onKeep\}/, 'Keep them does more than keep them');
});

test('2 · the server deletes in the owner’s order: page + cards → view counts → albums → files', () => {
  const del = RUN.slice(RUN.indexOf("if (op === 'delete') {"), RUN.indexOf('// MOVE'));
  const at = (needle: string) => {
    const i = del.indexOf(needle);
    assert.ok(i >= 0, `${needle} is not in the delete branch`);
    return i;
  };
  const card = at('await writeCard(');
  assert.ok(at('await writePage(') < card, 'the page is not written first');
  assert.ok(card < at('await removeAlbumPhotos('), 'the albums go before the page and cards');
  assert.ok(at('await removeAlbumPhotos(') < at('await forgetViews('), 'the view counts are forgotten before the albums say which page copies went');
  assert.ok(card < at('await forgetViews('), 'the view counts go before the page and card writes');
  assert.ok(at('await forgetViews(') < at('await deleteStoredFiles('), 'files go before the view counts');
  // Only the photos whose writes landed are forgotten and deleted.
  assert.match(del, /const ownDone = plan\.done\.filter\(\(id\) => !bad\.has\(id\)\)/);
  assert.match(del, /const goneRefs = \[\.\.\.new Set\(ownPicks\.filter\(\(p\) => doneIds\.has\(p\.id\)\)/);
  assert.match(RUN, /rpc\('shop_portfolio_forget_views', \{ p_vendor_profile_id: shopId/);
  assert.match(RUN, /rpc\('shop_album_photos_remove', \{ p_vendor_profile_id: shopId/);
});

test('3 · a file goes only through planCleanupDelete → executeCleanupDelete, never thrown at the supplier', () => {
  assert.match(RUN, /import \{ executeCleanupDelete \} from '@\/lib\/cleanup-delete';/);
  assert.doesNotMatch(RUN, /\b(r2Delete|deletePublicAsset|DeleteObjects?Command|cleanupDelete)\b/, 'a raw or unplanned delete in the runner');
  const one = bodyOf(RUN, 'async function deleteOne(');
  assert.match(
    one,
    /const plan = planCleanupDelete\(ref, scope\);\s*if \(!plan\.ok\) \{[\s\S]*?return false;\s*\}\s*try \{\s*await executeCleanupDelete\(plan\.target\);/,
    'executeCleanupDelete runs on something planCleanupDelete did not prove',
  );
  assert.match(one, /catch \(err\) \{[\s\S]*return false;/, 'a failed delete is not caught (it would reach the supplier as an error)');
  assert.equal([...RUN.matchAll(/executeCleanupDelete\(/g)].length, 1, 'executeCleanupDelete is called outside deleteOne');
  // Every file the runner deletes comes from the list no row still names.
  const files = bodyOf(RUN, 'async function deleteStoredFiles(');
  assert.match(files, /if \(!named\) return;/, 'an unread “still named” check deletes anyway');
  const after = files.slice(files.indexOf('const go = portfolioFilesToDelete('));
  for (const call of ['deleteOne(', 'deleteSupplierPageCopy(']) {
    assert.equal(files.split(call).length, after.split(call).length, `${call} runs on a file outside the “no row names it” list`);
  }
  assert.doesNotMatch(read('lib/every-cleanup-delete-is-pinned.test.ts'), /portfolio-select/, 'the runner earned an exemption from the pinned path');
});

test('4 · an album photo is hidden, never deleted; credits_spent is never written; both functions are owner-only', () => {
  const dir = join(ROOT, '..', '..', 'supabase', 'migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_portfolio_delete_for_good.sql'));
  assert.ok(file, 'the migration is gone');
  const sql = readFileSync(join(dir, file!), 'utf8').replace(/--.*$/gm, '');
  const remove = sql.slice(sql.indexOf('FUNCTION public.shop_album_photos_remove('), sql.indexOf('COMMENT ON FUNCTION public.shop_album_photos_remove'));
  assert.doesNotMatch(remove, /DELETE\s+FROM\s+public\.vendor_papic_portfolio_photos/i, 'an album row is hard-deleted');
  assert.doesNotMatch(remove, /credits_spent\s*=/i, 'the import credit is written back');
  assert.match(remove, /SET hidden_at\s+= NOW\(\)/, 'the album row is not hidden');
  for (const fn of ['shop_portfolio_forget_views', 'shop_album_photos_remove']) {
    const body = sql.slice(sql.indexOf(`FUNCTION public.${fn}(`));
    assert.match(
      body.slice(0, 1600),
      /IF v_owner IS DISTINCT FROM auth\.uid\(\) AND NOT COALESCE\(public\.is_admin\(\), FALSE\) THEN\s*RETURN jsonb_build_object\('status', 'not_owner'\);/,
      `${fn} does not refuse a caller who is not the shop owner`,
    );
    assert.match(sql, new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM PUBLIC, anon;`), `${fn} is open to anon`);
  }
});
