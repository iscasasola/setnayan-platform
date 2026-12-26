/**
 * A CLOSED CHAT LIST SAYS IT IS CLOSED (25 Dec 2026): never "No chats yet. Tap ✎" to somebody the chats are closed to.
 *
 * Run: npx tsx --test lib/closed-chats-say-so.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { CHATS_NOT_SHARED, CHATS_SWITCHED_OFF, closedChatsWords } from './closed-chats';
import { COORDINATOR_AREAS, levelOfChoice, withArea, type ModeratorPermissions } from './delegate-areas';
import { areaCells, coordinatorSwitchWrites } from './people-with-access';
import { SUPPLIER_SEAT_CHATS } from './supplier-seat';

const seat = (areas: ModeratorPermissions['areas']): ModeratorPermissions => ({ edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false, areas });
const words = (roleSubtype: string | null, permissions: ModeratorPermissions | null) => closedChatsWords({ supplierSeat: null, roleSubtype, permissions });

test('the coordinator: the whole switch closes them, one part Off does not', () => {
  const on = seat({ ...COORDINATOR_AREAS });
  const off = coordinatorSwitchWrites(areaCells(on), false).reduce((p, w) => withArea(p, w.area, levelOfChoice(w.choice)), on);
  assert.equal(words('wedding_planner_external', on), null);
  assert.equal(words('wedding_planner_external', withArea(on, 'vendors', null)), null);
  assert.equal(words('wedding_planner_external', off), CHATS_SWITCHED_OFF);
});

test('a helper: a saved Off closes them, a part nobody set does not; a host is never told so', () => {
  assert.equal(words('viewer', withArea(seat({ vendors: 'view' }), 'vendors', null)), CHATS_NOT_SHARED);
  assert.equal(words('viewer', seat({ vendors: null })), null, 'an empty level nobody pressed');
  assert.equal(words('viewer', seat({ guest_list: 'view' })), null);
  assert.equal(words(null, null), null);
  assert.equal(closedChatsWords({ supplierSeat: 'supplier', roleSubtype: 'wedding_planner_external', permissions: null }), SUPPLIER_SEAT_CHATS.supplier);
});

test('the Chats page says it in the list and in the ✎ sheet', () => {
  const page = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/messages/page.tsx'), 'utf8');
  assert.match(page, /<CoupleChatsEmpty eventId=\{eventId\} closed=\{closed\} \/>/);
  assert.match(page, /\{closed \? \(\s*<p[^>]*>\{closed\}<\/p>/);
});

test('a direct link to a closed chat says so too', () => {
  const page = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/messages/[threadId]/page.tsx'), 'utf8');
  assert.match(page, /if \(!closed\) notFound\(\);\s*return <CoupleChatsEmpty eventId=\{eventId\} closed=\{closed\} \/>/);
});
