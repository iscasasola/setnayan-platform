/**
 * 🪪 WALKTHROUGH 3 (30 Nov 2026): A PERSON WITH NO NAME READS "Someone" TO OTHERS — NEVER "Someone —", NEVER "S—".
 *
 * testnayan2 has no name. Its person node carries the stored stand-in "Someone —", which `visible_connection_names`
 * returns as if it were a name, and People printed it raw ("Someone —"); the Home People card made initials from it
 * ("S— Someone"). The other side's one no-name word is `ROSTER_UNNAMED` (`lib/no-name.ts`) — never the email prefix the
 * account's OWN Home heading may use (RA 10173: another person reads names only).
 *
 * Properties:
 *   1 · the stand-in is no name, and the roster's own fallback is `ROSTER_UNNAMED`;
 *   2 · the roster passes every resolved name (and a declared name) through `realNameOrNull` before it is shown;
 *   3 · the Home People card makes no initials from the placeholder — the neutral mark instead.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ROSTER_UNNAMED, realNameOrNull } from './no-name';
import { unihomeInitials } from './unihome';

const src = (f: string) => readFileSync(join(__dirname, f), 'utf8');

test('1 · the stored stand-in is no name; the roster falls back to the one word', () => {
  for (const standIn of ['Someone —', 'Someone', ' — ', 'someone -']) assert.equal(realNameOrNull(standIn), null, standIn);
  assert.equal(realNameOrNull('Ana Reyes'), 'Ana Reyes');
  assert.equal(ROSTER_UNNAMED, 'Someone');
});

test('2 · the roster never shows a resolved or declared name without asking realNameOrNull', () => {
  const s = src('people-roster.ts');
  assert.match(s, /const label = realNameOrNull\(r\.display_name\);\s*\n\s*if \(label\) names\.set\(r\.person_id, label\);/, 'the RPC name is shown raw again');
  assert.match(s, /iDeclared \? realNameOrNull\(r\.declared_name\) : null\) \?\? ROSTER_UNNAMED/, 'a declared name is shown raw again');
});

test('3 · the Home People card makes no letters from the placeholder', () => {
  assert.equal(unihomeInitials(realNameOrNull('Someone —') ?? ''), '·');
  assert.equal(unihomeInitials(realNameOrNull(ROSTER_UNNAMED) ?? ''), '·');
  assert.equal(unihomeInitials(realNameOrNull('Ana Reyes') ?? ''), 'AR');
  // 🏠 My Home, simpler (2 Dec 2026): the People faces left Home (People has its own page), so Home reads no roster.
  // If faces come back here, their initials must go through realNameOrNull as the pure checks above hold.
  assert.doesNotMatch(src('unihome.server.ts'), /getPeopleRoster/, 'People faces are back on Home — their initials must go through realNameOrNull');
});
