/**
 * "No disputes — nice work" stood on the supplier's Disputes page while a problem the hosts had reported to Setnayan was
 * open (walk, 31 Dec 2026). Held: the praise is said only when none is open; a read that failed is said, never praised.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const code = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8')).replace(/\s+/g, ' ');

test('the praise is drawn only when no report is open', () => {
  const view = code('app/vendor-dashboard/disputes/_components/disputes-view.tsx');
  const praise = view.indexOf('nice work');
  const gate = view.lastIndexOf('openReports === 0 ? (', praise);
  assert.ok(praise > 0 && gate > 0 && praise - gate < 500, 'the praise is no longer behind the open reports');
  assert.match(view, /openReports === null \?/, 'a read that failed is not said');
});

test('the page asks, and a read that failed is null, never none', () => {
  const page = code('app/vendor-dashboard/disputes/page.tsx');
  assert.match(page, /readOpenReports\(createAdminClient\(\), profile\.vendor_profile_id\)/);
  assert.match(page, /openReports=\{reports\.error \|\| !reports\.complete \? null : reports\.rows\.length\}/);
});
