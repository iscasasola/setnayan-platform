/**
 * Memories shows the photos a couple's suppliers took; Download all does not put them in the zips (31 Dec 2026). The page
 * says so, with the number, so nobody believes they have saved everything.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p: string) => stripComments(readFileSync(join(web, p), 'utf8'));

test('the page says the suppliers’ photos are not in the zips, and never reads a failed count as none', () => {
  const page = src('app/dashboard/[eventId]/memories/download-all/page.tsx');
  assert.match(page, /countSupplierFramesLeftOut\(supabase, eventId\)/);
  assert.match(page, /supplierFrames !== 0 \?/, 'an unread count still shows the line');
  assert.match(page, /supplierFrames === null\s*\? 'Photos your suppliers took are not in these zips\.'/);
});

test('it counts only what Memories shows, to the end', () => {
  const s = src('lib/papic-download-all.server.ts');
  const body = s.slice(s.indexOf('export async function countSupplierFramesLeftOut'), s.indexOf('async function openEntry'));
  assert.match(body, /readAllPages\(/);
  assert.match(body, /\.is\('hidden_at', null\)/);
  assert.match(body, /\.eq\('nsfw_checked', true\)/);
  assert.match(body, /\.neq\('consent_basis', 'pending_dpo_ruling'\)/);
  assert.match(body, /linked_vendor_profile_id/, 'the column the gallery hides a supplier by');
  assert.match(body, /if \(hidden\.error \|\| !shots\.complete\) \{[\s\S]*?return null;/);
});
