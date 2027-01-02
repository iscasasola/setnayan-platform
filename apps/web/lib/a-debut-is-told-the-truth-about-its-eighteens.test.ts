/**
 * 🌹 A DEBUT IS TOLD WHAT IS THERE (2 Jan 2027). Its set-up said "18 Roses · Candles · Treasures are guest roles"; the
 * role list of a debut has none of them. And principal sponsors are a wedding's: their page sends any other event to
 * its guest list, never on a row that was not read.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { limitLineFor } from './event-needs';
import { ROLE_SETS } from './role-sets';
import { stripComments } from './strip-comments';

test('the debut line promises guest roles only once the debut has them', () => {
  const has = ['debut_rose', 'debut_candle', 'debut_treasure'].every((r) => (ROLE_SETS['debut']?.offeredRoles ?? []).some((x) => x === r));
  assert.equal(/are guest roles/.test(limitLineFor('debut')!), has);
  assert.equal(has, true);
});

test('the sponsors page is a wedding’s', () => {
  const page = stripComments(readFileSync(join(__dirname, '../app/dashboard/[eventId]/sponsors/page.tsx'), 'utf8'));
  assert.match(page, /\.select\('event_type, /);
  assert.match(page, /if \(eventType && eventType !== 'wedding'\) redirect\(`\/dashboard\/\$\{eventId\}\/guests`\);/);
});
