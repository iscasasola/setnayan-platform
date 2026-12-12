/**
 * The person record's help acts — the guard (owner 11 Dec 2026, ADMIN FIND AND HELP ANYONE, rulings 9–13).
 *
 *   · every act has a reason list, a level and an anchor; a reason is required ("Other" needs words);
 *   · every code a handler can land on has a sentence — the page never prints a raw code;
 *   · the typed word for Delete is checked by the SERVER (deleteUser), not only the sheet;
 *   · Suspend / Unsuspend take Help & messages · ESCALATED (ruling 12);
 *   · a large comp WAITS (ruling 13) and the merge runs only after a second admin (ruling 11): the two executors are
 *     reachable only from the approvals dispatcher, which has an arm for each.
 *
 * Run: cd apps/web && pnpm exec tsx --test lib/admin-help/person.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { stripComments } from '../strip-comments';
import {
  ERASE_WORD,
  OTHER_REASON,
  PERSON_ERROR,
  PERSON_OPS,
  PERSON_OP_ANCHOR,
  PERSON_OP_LEVEL,
  PERSON_REASONS,
  PERSON_SAVED,
  cleanNewEmail,
  eraseWordMatches,
  isPersonOp,
  mergeHoldReason,
  mergeRefusalWords,
  parseMergeTarget,
  personErrorWords,
  personReason,
  personSavedWords,
  readCustomerCompPayload,
  readMergePayload,
} from './person';
import { APPROVAL_ACTION_AREA, areaHasEscalated } from '../admin/areas';

const WEB = resolve(__dirname, '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('every act has reasons ending in Other, a level and an anchor', () => {
  assert.equal(PERSON_OPS.length, 4);
  for (const op of PERSON_OPS) {
    assert.ok(isPersonOp(op));
    assert.ok(PERSON_REASONS[op].length >= 2, op);
    assert.equal(PERSON_REASONS[op].at(-1), OTHER_REASON, op);
    assert.ok(PERSON_OP_LEVEL[op], op);
    assert.ok(PERSON_OP_ANCHOR[op], op);
  }
  assert.equal(isPersonOp('person.delete'), false);
  assert.equal(PERSON_OP_LEVEL['person.reset_two_step'], 'escalated');
  assert.equal(PERSON_OP_LEVEL['person.request_merge'], 'escalated');
  assert.equal(PERSON_OP_LEVEL['person.send_sign_in_link'], 'basic');
});

test('a reason is required; Other needs words of its own', () => {
  const op = 'person.change_email';
  assert.equal(personReason(op, null, null), null);
  assert.equal(personReason(op, 'Something typed by hand', null), null);
  assert.equal(personReason(op, 'Lost the old inbox', null), 'Lost the old inbox');
  assert.equal(personReason(op, OTHER_REASON, ''), null);
  assert.equal(personReason(op, OTHER_REASON, '  their   work  email  '), 'Other: their work email');
});

test('a new email is a whole address, cleaned', () => {
  assert.equal(cleanNewEmail('  Maria@Example.COM '), 'maria@example.com');
  for (const bad of ['', 'maria', 'maria@', 'maria@example', 'a b@example.com', null, 42]) {
    assert.equal(cleanNewEmail(bad), null, String(bad));
  }
});

test('the merge target is an S89U ID or an email; the hold reason names the keeper', () => {
  assert.deepEqual(parseMergeTarget('s89u-0123456789'), { by: 'public_id', value: 'S89U-0123456789' });
  assert.deepEqual(parseMergeTarget('Dup@Example.com'), { by: 'email', value: 'dup@example.com' });
  assert.equal(parseMergeTarget('S89E-0123456789'), null);
  assert.equal(parseMergeTarget('nobody'), null);
  assert.equal(mergeHoldReason(' S89U-0123456789 '), 'Merged into S89U-0123456789');
  assert.equal(mergeRefusalWords('ERROR: merge_keeper_suspended'), 'The account to keep is on hold. Lift its hold first.');
  assert.match(mergeRefusalWords('something else'), /Nothing was moved/);
  assert.equal(readMergePayload({ keeper_user_id: 'k' }), null);
  assert.ok(readMergePayload({ keeper_user_id: 'k', keeper_public_id: 'S89U-0123456789', reason: 'Asked by the person' }));
});

test('a customer comp payload is read strictly', () => {
  assert.equal(readCustomerCompPayload({ kind: 'other' }), null);
  assert.equal(
    readCustomerCompPayload({ kind: 'customer_comp', user_id: 'u', scope: 'specific_skus', scoped_skus: [], rationale: 'x' }),
    null,
  );
  const ok = readCustomerCompPayload({
    kind: 'customer_comp',
    user_id: 'u',
    scope: 'all_services',
    scoped_skus: ['ignored'],
    rationale: ' a reason ',
    retail_value_centavos: 5,
  });
  assert.equal(ok?.scoped_skus, null);
  assert.equal(ok?.rationale, 'a reason');
});

test('the typed word for Delete is ERASE, exactly', () => {
  assert.equal(ERASE_WORD, 'ERASE');
  assert.equal(eraseWordMatches(' ERASE '), true);
  assert.equal(eraseWordMatches('erase'), false);
  assert.equal(eraseWordMatches(''), false);
  assert.equal(eraseWordMatches(undefined), false);
});

test('every code a handler lands on has a sentence; the drawing’s saved word is kept', () => {
  const src = read('lib/admin-help/person.server.ts');
  const failed = [...src.matchAll(/fail\('([a-z_]+)'\)/g)].map((m) => m[1]!);
  const ternary = [...src.matchAll(/fail\([^;]*?\?\s*'([a-z_]+)'\s*:\s*'([a-z_]+)'\)/g)].flatMap((m) => [m[1]!, m[2]!]);
  const saved = [...src.matchAll(/saved\(ctx, '([a-z_]+)'\)/g)].map((m) => m[1]!);
  assert.ok(failed.length >= 15, `only ${failed.length} error landings found — the matcher stopped working`);
  assert.ok(saved.length >= 4, `only ${saved.length} saved landings found`);
  assert.ok(ternary.length >= 4, `only ${ternary.length} two-way error landings found`);
  for (const c of [...failed, ...ternary]) assert.ok(PERSON_ERROR[c], `error code ${c} has no sentence`);
  for (const c of saved) assert.ok(PERSON_SAVED[c], `saved code ${c} has no sentence`);
  assert.equal(personSavedWords('email_confirmation_sent'), 'Confirmation sent');
  assert.equal(personSavedWords('two_step_none'), 'No two-step sign-in was set');
  assert.equal(personErrorWords('made_up_code'), null);
  assert.equal(personSavedWords(undefined), null);
});

test('every handler gates on Help & messages at its level before it reads anything', () => {
  const src = read('lib/admin-help/person.server.ts');
  const gate = src.indexOf("adminCanRefusal('help', PERSON_OP_LEVEL[op])");
  assert.ok(gate > 0, 'the area gate is gone');
  assert.ok(gate < src.indexOf("from('users')"), 'the gate must run before the record is read');
  assert.equal(areaHasEscalated('help'), true, 'Help & messages has no Escalated level — the acts cannot be given');
  assert.equal(APPROVAL_ACTION_AREA.approve_account_merge, 'help');
});

test('Delete checks the typed word on the SERVER, before it erases', () => {
  const src = read('app/admin/users/actions.ts');
  const start = src.indexOf('export async function deleteUser(');
  const body = src.slice(start, src.indexOf('\n}', start));
  const check = body.indexOf("eraseWordMatches(formData.get('typed'))");
  assert.ok(check > 0, 'deleteUser no longer checks the typed word');
  assert.ok(check < body.indexOf('eraseUserAccount('), 'the typed word must be checked before the erase');
});

test('Suspend / Unsuspend / Undo take Help & messages · escalated (ruling 12)', () => {
  const src = read('app/admin/users/suspend-actions.ts');
  assert.match(src, /adminCanRefusal\('help', 'escalated'\)/);
  const uses = [...src.matchAll(/await holdGate\(formData\)/g)].length;
  assert.equal(uses, 3, 'every hold act (suspend, unsuspend, undo) goes through the gate');
  assert.doesNotMatch(src.replace(/async function holdGate[\s\S]*?\n}\n/, ''), /requireAdminAction\(\)/);
});

test('the merge and the large customer comp run only from the approvals dispatcher', () => {
  const dispatcher = read('app/admin/approvals/actions.ts');
  assert.ok(dispatcher.includes("row.action_type === 'approve_account_merge'"), 'no dispatcher arm for the merge');
  assert.ok(dispatcher.includes('executeCustomerCompGrant('), 'the comp arm does not run the customer comp');

  const callers = new Map<string, string[]>();
  let scanned = 0;
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      if (entry === 'node_modules' || entry === '.next') continue;
      const abs = join(dir, entry);
      if (statSync(abs).isDirectory()) {
        walk(abs);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(entry) || entry.includes('.test.') || /\.generated\./.test(entry)) continue;
      scanned += 1;
      const rel = abs.slice(WEB.length + 1);
      if (rel === 'lib/admin-help/person.server.ts') continue; // the definitions
      const body = stripComments(readFileSync(abs, 'utf8'));
      for (const fn of ['executeAccountMerge', 'executeCustomerCompGrant']) {
        if (new RegExp(`${fn}\\s*\\(`).test(body) || new RegExp(`import[^;]*${fn}`).test(body)) {
          callers.set(fn, [...(callers.get(fn) ?? []), rel]);
        }
      }
    }
  };
  walk(join(WEB, 'app'));
  walk(join(WEB, 'lib'));
  assert.ok(scanned > 500, `only ${scanned} sources walked — wrong cwd?`);
  assert.deepEqual(callers.get('executeAccountMerge'), ['app/admin/approvals/actions.ts']);
  assert.deepEqual(callers.get('executeCustomerCompGrant'), ['app/admin/approvals/actions.ts']);
});

test('the merge request grants nothing; the executor records both admins', () => {
  const src = read('lib/admin-help/person.server.ts');
  const req = src.slice(src.indexOf('async function requestMerge('), src.indexOf('export async function executeAccountMerge('));
  assert.match(req, /action_type:\s*'approve_account_merge'/);
  assert.doesNotMatch(req, /admin_merge_duplicate_account/, 'filing a merge must not run it');
  const comp = src.slice(src.indexOf('export async function executeCustomerCompGrant('));
  assert.match(comp, /granted_by:\s*input\.initiatedByAdminId/);
  assert.match(comp, /approved_by:\s*input\.confirmingAdminId/);
});

test('the migration adds the merge type, the service-role merge, and the email follow', () => {
  const dir = join(WEB, '..', '..', 'supabase', 'migrations');
  const f = readdirSync(dir).find((n) => n.endsWith('_account_merge_and_email_follow.sql'));
  assert.ok(f, 'the migration is missing');
  const sql = readFileSync(join(dir, f!), 'utf8');
  assert.match(sql, /'approve_account_merge'/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.admin_merge_duplicate_account\(uuid, uuid\) TO service_role/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.admin_merge_duplicate_account\(uuid, uuid\) FROM anon, authenticated/);
  assert.match(sql, /'Merged into ' \|\| btrim\(v_keep_public\)/);
  assert.doesNotMatch(sql, /UPDATE public\.(orders|payments|order_refunds)/, 'money rows must stay with the person who paid');
  assert.match(sql, /AFTER UPDATE OF email ON auth\.users/);
});
