import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '../../../lib/strip-comments';

/** Hub › Crew › "Your team on this event": who each row is, what they do in the shop, and whether they are on. */
const src = (f: string) => stripComments(readFileSync(join(process.cwd(), 'app/vendor-dashboard/on-the-day', f), 'utf8'));
const PAGE = src('page.tsx');
const BODY = PAGE.slice(PAGE.indexOf('async function crewBody('), PAGE.indexOf('async function readCrew('));
const LIST = src('_components/access-grants.tsx');

test('1 · a row is the person’s name, else their email, else none: never one word for two people', () => {
  assert.match(BODY, /name: m\.display_name\?\.trim\(\) \|\| m\.email\?\.trim\(\) \|\| null,/);
  assert.doesNotMatch(BODY, /Teammate/);
  assert.match(LIST, /name=\{m\.name \?\? m\.roleLabel\}/);
  // Said once above the rows, not on each of them.
  assert.equal(LIST.split('load every name just now').length - 1, 1);
});

test('2 · the names are read past RLS only after the role is known to manage the shop', () => {
  assert.match(BODY, /if \(role && !canManageVendor\(role\)\) \{\s*return/);
  assert.ok(BODY.indexOf('!canManageVendor(role)') < BODY.indexOf('enrichTeamWithUsers(createAdminClient(), onTheTeam)'));
  assert.match(BODY, /if \(teamRows == null \|\| roleNames == null \|\| grantRows == null \|\| grantRows\.error\)/);
});

test('3 · somebody taken off the team is not listed; a seat waiting for the plan says so', () => {
  assert.match(BODY, /teamRows\.filter\(\(m\) => !m\.deactivated_at \|\| m\.paused_by_plan_at\)/);
  assert.match(LIST, /'waiting for plan'/);
});

test('4 · on and off are both said in words, with the shop’s own role name', () => {
  assert.match(LIST, /on \? 'can open this event' : 'not switched on'/);
  assert.match(BODY, /roleLabel: chatRoleOf\(roleNames, m\.duty,/);
});
