/**
 * the-comp-banner-says-what-happens.test.ts — a large customer comp WAITS for a second admin, and every word says so.
 *
 * History: owner 16 Nov (DECISION_LOG 75a46e3c (7)) kept the ₱ limit and had the banner say plainly that nobody else
 * checked a customer comp. Owner 11 Dec 2026 (ADMIN FIND AND HELP ANYONE, ruling 13): a comp over that limit now
 * WAITS — `issueCompGrant` files an `approve_comp_grant` request and grants nothing; a different admin approves it on
 * /admin/approvals (`executeCustomerCompGrant`, lib/admin-help/person.server.ts).
 *
 * What would silently undo it:
 *   1. the limit is typed again instead of read from `COMP_GRANT_CO_REVIEW_PESOS` (the rule the owner kept);
 *   2. the over-limit branch writes `comp_grants` itself instead of filing the request;
 *   3. a banner or the form hint says the comp went through at once.
 *
 * Run: cd apps/web && pnpm exec tsx --test lib/the-comp-banner-says-what-happens.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { COMP_GRANT_CO_REVIEW_PESOS } from './rule-constants';

const ACTIONS = join(__dirname, '..', 'app', 'admin', 'users', 'actions.ts');
const body = stripComments(readFileSync(ACTIONS, 'utf8'));
const start = body.indexOf('export async function issueCompGrant(');
const fn = body.slice(start, body.indexOf('\n}', start));
const waitAt = fn.indexOf('if (needsReview) {');
const waitBranch = waitAt >= 0 ? fn.slice(waitAt, fn.indexOf('\n  }\n', waitAt)) : '';

test('the rule is kept, at the owner’s number, read from the one constant', () => {
  assert.ok(start >= 0, 'issueCompGrant was found');
  assert.equal(COMP_GRANT_CO_REVIEW_PESOS, 10_000);
  assert.match(fn, /const needsReview = \(retailValueCentavos \?\? 0\) > COMP_GRANT_CO_REVIEW_PESOS \* 100;/);
  assert.doesNotMatch(body, /10_000 \* 100/);
});

test('over the limit, the comp files a request and grants nothing', () => {
  assert.ok(waitBranch, 'the over-limit branch was found');
  assert.match(waitBranch, /from\('admin_approval_requests'\)/);
  assert.match(waitBranch, /action_type:\s*'approve_comp_grant'/);
  assert.match(waitBranch, /kind:\s*CUSTOMER_COMP_KIND/);
  assert.doesNotMatch(waitBranch, /from\('comp_grants'\)/, 'the over-limit branch grants the comp itself');
  assert.match(waitBranch, /redirect\(/, 'the over-limit branch must END — falling through would grant it');
  // The request is filed BEFORE the grant insert, so no path reaches comp_grants with needsReview true.
  assert.ok(waitAt < fn.indexOf(".from('comp_grants')"), 'the grant insert comes before the wait');
});

test('the words say it waits, and never that it went through at once', () => {
  assert.match(waitBranch, /COMP_GRANT_CO_REVIEW_PESOS/);
  assert.match(waitBranch, /Nothing is granted yet: it waits on Approvals until another admin approves it\./);
  assert.doesNotMatch(body, /Nobody else checks a customer comp yet|co-approval|owner\+spouse|lands V1\.x/i);
});

/** The form's hint under "Retail value (₱)" on the Users surface — it must say what happens. */
const FORM = join(__dirname, '..', 'app', 'admin', 'accounts', '_surfaces', 'users-surface.tsx');
const form = stripComments(readFileSync(FORM, 'utf8'));

test('the comp form hint says the same as the banner', () => {
  const at = form.indexOf('name="retail_value_php"');
  assert.ok(at >= 0, 'anti-vacuity: the retail value field moved');
  const hint = form.slice(at, form.indexOf('</p>', at));
  assert.match(hint, /\{formatCount\(COMP_GRANT_CO_REVIEW_PESOS\)\}/, 'the limit is typed instead of read');
  assert.match(hint.replace(/\s+/g, ' '), /waits for a second admin on Approvals\. Nothing is granted until another admin approves it\./);
  assert.doesNotMatch(form, /still goes through at once|co-approval|get\s+flagged/i);
});
