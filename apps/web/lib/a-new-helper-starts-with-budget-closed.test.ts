import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { areaIsSavedOff, COORDINATOR_AREAS, DELEGATE_AREAS, resolveAreaLevel, withArea } from './delegate-areas';
import { isHelperRole, NEW_HELPER_PERMISSIONS } from './new-helper-permissions';
import { stripComments } from './strip-comments';

const src = (f: string) => stripComments(readFileSync(join(process.cwd(), f), 'utf8'));

test('a new helper looks at every part as before, and Budget is Off the way a host’s own press saves it', () => {
  assert.equal(areaIsSavedOff(NEW_HELPER_PERMISSIONS, 'budget'), true);
  assert.deepEqual(NEW_HELPER_PERMISSIONS.hosts_off, ['budget']);
  for (const area of DELEGATE_AREAS) {
    const level = resolveAreaLevel(NEW_HELPER_PERMISSIONS, area);
    if (area === 'budget' || area === 'payments') assert.equal(level, null, area);
    else assert.equal(level, 'view', area);
  }
  const opened = withArea(NEW_HELPER_PERMISSIONS, 'budget', 'view');
  assert.equal(resolveAreaLevel(opened, 'budget'), 'view');
  assert.equal(opened.hosts_off, undefined, 'the host opens it with the same switch');
});

test('only a seat that is being made starts so: a seat already on the event is not written', () => {
  const guest = src('app/dashboard/[eventId]/guests/[guestId]/access-actions.ts');
  assert.match(guest, /level === 'co_host' \? FULL_PERMISSIONS : NEW_HELPER_PERMISSIONS/);
  // The same access pressed again writes nothing (`role_subtype !== kind`).
  assert.match(guest, /if \(seat\.role_subtype !== kind\) \{/);
  const invite = src('app/dashboard/[eventId]/hosts/actions.ts');
  assert.match(invite, /\? \{ \.\.\.PERMISSION_TEMPLATES\[role\], areas: \{ \.\.\.COORDINATOR_AREAS \} \}\s*: isHelperRole\(role\)\s*\? withArea\(PERMISSION_TEMPLATES\[role\], 'budget', null\)/);
  assert.ok(isHelperRole('viewer') && isHelperRole('family_helper') && !isHelperRole('wedding_planner_external') && !isHelperRole('co_host'));
  assert.ok('budget' in COORDINATOR_AREAS, 'a coordinator’s own map is not touched');
});
