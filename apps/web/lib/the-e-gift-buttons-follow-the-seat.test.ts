/**
 * THE E-GIFT BUTTONS FOLLOW THE SEAT (26 Dec 2026): Add, Edit and Remove are drawn for the hosts and a working
 * coordinator with Budget & payments; anybody else reads one sentence in their place, and the actions answer the same.
 * The database's half: `tests/db/the-e-gift-methods-take-the-right-hands.db.test.ts`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { budgetVisibilityFor } from './budget-visibility';
import { COORDINATOR_AREAS, type ModeratorPermissions } from './delegate-areas';
import { LIMITED_HELPER_REFUSAL, limitedHelperRefusalWith } from './limited-helper-gate';
import { stripComments } from './strip-comments';

const DIR = join(import.meta.dirname, '../app/dashboard/[eventId]/pabuya');
const read = (f: string) => stripComments(readFileSync(join(DIR, f), 'utf8'));

test('a host and a coordinator with Budget may change them; a coordinator without may not', () => {
  const seat = (budget: 'view' | 'edit' | null) => ({ areas: { ...COORDINATOR_AREAS, budget } }) as unknown as ModeratorPermissions;
  assert.equal(budgetVisibilityFor({ isCoupleMember: true, delegatePermissions: null }).mayRead, true, 'host');
  assert.equal(budgetVisibilityFor({ isCoupleMember: false, delegatePermissions: { areas: COORDINATOR_AREAS } as unknown as ModeratorPermissions }).mayRead, true, 'coordinator');
  assert.equal(budgetVisibilityFor({ isCoupleMember: false, delegatePermissions: seat(null) }).mayRead, false, 'coordinator without Budget');
});

test('a limited helper is told they only read', async () => {
  const client = (helper: boolean) =>
    ({
      rpc: async (fn: string) => ({ data: fn === 'is_limited_helper' ? helper : false, error: null }),
      ownSeatLevel: async () => ({ data: null, error: null }),
    }) as unknown as Parameters<typeof limitedHelperRefusalWith>[0];
  const id = '00000000-0000-4000-8000-000000000001';
  assert.equal(await limitedHelperRefusalWith(client(true), id, null), LIMITED_HELPER_REFUSAL);
  assert.equal(await limitedHelperRefusalWith(client(false), id, null), null);
});

test('the page asks one gate, and hands its answer to every button', () => {
  const gate = read('egift-methods-gate.server.ts');
  assert.match(gate, /limitedHelperRefusal\(eventId, null\)\) \?\? \(await egiftBudgetRefusal\(eventId\)\)/);
  assert.match(gate, /if \(!mayRead\) return EGIFT_METHODS_NEED_BUDGET/);
  assert.match(gate, /rpc\('egift_methods_closed_event_ids'\)[\s\S]*includes\(eventId\) \? EGIFT_METHODS_READ_ONLY : null/, 'the database’s own list is not asked');
  assert.match(read('page.tsx'), /egiftMethodsRefusal\(eventId\)/);
  assert.match(read('page.tsx'), /readOnlyWhy=\{readOnlyWhy\}/);
  const manager = read('_components/pabuya-manager.tsx');
  for (const [name, press] of [['Edit', 'openEdit(m)'], ['Remove', 'rowAction(deleteEgiftMethod'], ['Hide', 'rowAction(setEgiftMethodEnabled']] as const) {
    const shut = manager.indexOf('{readOnlyWhy ? null : (');
    assert.ok(shut > 0 && manager.indexOf(`${press}`, shut) > shut, `${name} is drawn for a reader`);
    assert.equal(manager.slice(0, shut).includes(`onClick={() => ${press}`), false, `${name} is drawn before the gate`);
  }
  assert.match(manager, /\) : readOnlyWhy \? \([\s\S]{0,160}\{readOnlyWhy\}[\s\S]{0,120}onClick=\{openNew\}/, 'Add is drawn for a reader');
});

test('each action gives the same answer before it writes, and the wish list is left as it was', () => {
  const src = read('actions.ts');
  for (const fn of ['saveEgiftMethod', 'deleteEgiftMethod', 'setEgiftMethodEnabled', 'moveEgiftMethod']) {
    const at = src.indexOf(`export async function ${fn}(`);
    const body = src.slice(at, src.indexOf('\nexport async function', at + 10));
    const gate = body.indexOf('await egiftBudgetRefusal(eventId)');
    assert.ok(gate > 0, `${fn} does not ask`);
    assert.ok(gate < body.indexOf(".from('event_egift_methods')"), `${fn} asks after it reads or writes`);
    assert.ok(body.includes("limitedHelperRefusal(formData.get('event_id'), null)"), `${fn} lost the helper's answer`);
    if (fn === 'saveEgiftMethod') assert.ok(body.indexOf('wishListWrite(') < gate, 'a wish now asks for Budget');
  }
});

test('the Maker asks the same question in both places it draws the ways to give', () => {
  const at = (f: string) => stripComments(readFileSync(join(DIR, '../launch', f), 'utf8'));
  const page = at('page.tsx');
  assert.match(page, /egiftReadOnlyP = startAhead\(egiftMethodsRefusal\(eventId\)\)/);
  assert.match(page, /<PabuyaManager\s+eventId=\{eventId\}\s+readOnlyWhy=\{await egiftReadOnlyP\}/);
  assert.match(at('_components/maker-details.tsx'), /readOnlyWhy=\{st\.egiftsReadOnlyWhy\}/);
});

test('the words above the methods are typed by the hosts, and read by the other seats', () => {
  assert.match(read('page.tsx'), /\{isHost \? \(\s*<PabuyaMessageEditor[\s\S]{0,240}\) : event\?\.pabuya_message \? \(\s*<p /);
  assert.match(read('actions.ts'), /error: EGIFT_WORDS_ARE_THE_HOSTS/);
});

test('the registry link is typed by the hosts in the Maker too, and guests see it as before', () => {
  assert.match(stripComments(readFileSync(join(DIR, '../launch/page.tsx'), 'utf8')), /mayTypeRegistry: [^,]*member_type === 'couple',/);
  assert.match(stripComments(readFileSync(join(DIR, '../launch/_components/studio-tools.tsx'), 'utf8')), /\{mayTypeRegistry && registryUrl !== undefined \? \(/);
});
