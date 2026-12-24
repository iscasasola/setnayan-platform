/**
 * Admin walk at 390 px, 24 Dec 2026: the review and report desks name the person, the shop and the event, in words.
 *   · Reviews: one unclaimed shop put an empty id in the people lookup, the whole lookup failed, nothing said so, and
 *     every reviewer on the page read "Unknown user".
 *   · User reports: a reported event or profile was its raw id; one long link ran the page past the screen.
 *   · Approvals: a request with no badge of its own printed its stored code.
 *   · Integrity watch opened on an empty Reviews tab while the flags Work had counted sat on another.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { APPROVAL_ACTIONS, approvalActionBadge, approvalActionLabel } from '@/lib/admin-approvals';

const src = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));

test('Reviews: an unclaimed shop never breaks the people lookup, and a refused one is said', () => {
  const page = src('app/admin/reviews/page.tsx');
  assert.match(page, /\.map\(\(v\) => v\.user_id\)\.filter\(\(id\): id is string => Boolean\(id\)\)/);
  for (const k of ['suppliers', 'people', 'events']) assert.match(page, new RegExp(`unread\\.${k} = Boolean\\(error\\)`));
  assert.doesNotMatch(page, /'Unknown user'/);
});

test('Reviews: the admin reads words written for an admin, and no internal names', () => {
  const page = src('app/admin/reviews/page.tsx');
  assert.doesNotMatch(page, /SELF_REVIEW_SIGNAL_LABEL|admin_audit_log|payload<|Would-be|even with bypass/);
  assert.doesNotMatch(page, /(_id|_at)\??\.slice\(0, (8|10)\)/, 'a raw id or a UTC date is back');
});

test('User reports: the reported event or profile is a name you can open, and a long link wraps', () => {
  const page = src('app/admin/user-reports/page.tsx');
  assert.match(page, /r\.target_type === 'event' \? r\.target_id : null\]\)\.filter\(isUuid\)/);
  assert.match(page, /r\.target_type === 'user_profile' \? r\.target_id : null\]\)\.filter\(isUuid\)/);
  assert.match(page, /\[overflow-wrap:anywhere\]">\s*“\{r\.details\}”/);
});

test('Approvals: no request prints its stored code, and the words are plain', () => {
  const union = readFileSync(join(process.cwd(), 'lib/admin-approvals.ts'), 'utf8');
  const types = [...(union.match(/export type ApprovalActionType =[\s\S]*?;\n/)?.[0] ?? '').matchAll(/^\s*\| '(\w+)'/gm)].map((m) => m[1]!);
  assert.ok(types.length > 10);
  for (const t of types) {
    assert.doesNotMatch(approvalActionBadge(t), /_/, `${t} shows its code as a badge`);
    assert.doesNotMatch(approvalActionLabel(t), /_|SKU/, `${t} shows its code as a label`);
  }
  for (const a of APPROVAL_ACTIONS) assert.doesNotMatch(a.description, /§|RLS|is_admin|escalation|flag/);
});

test('Integrity watch opens on the tab that has something waiting', () => {
  const page = src('app/admin/integrity-watch/page.tsx');
  assert.match(page, /find\(\(\[, n\]\) => n === null \|\| n > 0\)/);
  assert.match(page, /search\.tab \? normalizeTab\(search\.tab, pricesEnabled\) : normalizeTab\(waitingTab, pricesEnabled\)/);
  assert.ok(page.indexOf('waitingTab') < page.indexOf(".from('integrity_flags')\n    .select(\n"), 'the tab is chosen after its rows are read');
});
