/** "Saved" is shown for a save, never for an answer that says no. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { saveLanded } from './saved-or-refused';

test('an answer that says no is not a save', () => {
  for (const no of [false, { ok: false, error: 'x' }, { status: 'error', message: 'x' }, { status: 'not_signed_in' }, { status: 'date_will_lock' }, { status: 'race_lost' }, { error: 'x' }, { ok: undefined }]) {
    assert.equal(saveLanded(no), false, JSON.stringify(no));
  }
  for (const yes of [undefined, null, true, 'id', { ok: true }, { status: 'ok' }, { status: 'lock_requested' }, { error: null }, {}, { elsewhere: undefined }]) {
    assert.equal(saveLanded(yes), true, JSON.stringify(yes));
  }
});

test('the shared save beat asks before it says "Saved"', () => {
  const hook = readFileSync(join(import.meta.dirname, '../components/sd-loader/use-save-loader.ts'), 'utf8');
  assert.match(hook, /if \(opts\?\.showDone === false \|\| !saveLanded\(result\)\) hide\(\);\s*else complete\(\);/);
});

test('a refused change is said in plain words beside its button', () => {
  const web = join(import.meta.dirname, '../app/dashboard/[eventId]/vendors');
  const actions = readFileSync(join(web, 'actions.ts'), 'utf8');
  for (const name of ['raiseChangeOrder', 'respondChangeOrder', 'withdrawChangeOrder', 'acknowledgeHandover']) {
    const own = actions.slice(actions.indexOf(`export async function ${name}`)).slice(20).split('\nexport ')[0]!;
    assert.ok(!/message: \w*(error|Err)\w*\.message/.test(own), `${name} says the database's own words`);
  }
  const sheet = readFileSync(join(web, '[vendorId]/workspace/_components/change-order-trail.tsx'), 'utf8');
  const foot = sheet.slice(sheet.indexOf('foot={'), sheet.indexOf('<form id="co_form"'));
  assert.match(foot, /role="alert"/);
});
