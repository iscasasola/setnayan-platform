/**
 * A birthday has no Bride's side (owner 2026-09-30, on his birthday event's
 * Guest list: *"why is there groom and bride's side for a simple event"*).
 *
 * The event-type profile's role set decides whether an event has sides
 * (`eventHasSides`, lib/guest-side-question.ts), never a list of type names.
 * On an event without sides the Guest list shows NO side control: no Side
 * column, no "Assign side…" in the bulk bar, no Side filter (desktop or
 * phone), no side sort or grouping, no Side pills in the people picker, and
 * no side branches on the mind map. `guests.side` is still written
 * (SIDELESS_SIDE), because the column is NOT NULL.
 *
 * Each source check is anchored to the specific control, so removing one gate
 * fails its own assertion (the sabotage: delete the `hasSides ?` in front of a
 * control and the matching test goes red).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '../../../../lib/strip-comments';
import { eventHasSides } from '../../../../lib/guest-side-question';
import { resolveRoleSet } from '../../../../lib/role-sets';

const HERE = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));

test('only a wedding role set has sides — simple, generic (birthday) and null (wake) do not', () => {
  assert.equal(eventHasSides(resolveRoleSet('wedding')), true);
  assert.equal(eventHasSides(resolveRoleSet('simple')), false);
  assert.equal(eventHasSides(resolveRoleSet('generic')), false);
  assert.equal(eventHasSides(resolveRoleSet(null)), false);
});

test('the page derives hasSides from the profile and gates the Side filter, sort and people picker', () => {
  const page = src('page.tsx');
  assert.match(page, /const hasSides = eventHasSides\(resolveRoleSet\(guestRoleSetKey\)\)/);
  // ⤷ Maker PR 4f: the filter row is retired; the ONE Sort (list) and the map's
  // arrange dropdown are the side controls now, and Set… ▾'s Side group.
  const screen = src('_components/guests-screen.tsx');
  // ⇅ R4 slice 1: the List's and the Map's Group by are the shared ⇅ (lib/guests-filter.ts), handed `hasSides`.
  const filter = src('../../../../lib/guests-filter.ts');
  assert.equal((filter.match(/if \(v\.key === 'side' && !opts\.hasSides\) continue;/g) ?? []).length, 2, 'Group by offers Side on a sideless event');
  // 3 Nov: the List's ⇅ is the Show & sort sheet, handed `hasSides` the same way.
  assert.match(screen, /<GuestsFilterSheet[\s\S]{0,120}hasSides=\{hasSides\}/, 'the List’s ⇅ is not told whether the event has sides');
  assert.match(src('_components/guests-filter-panel.tsx'), /guestsFilterOptions\('list', filter, \{ hasSides(?:, seats)? \}\)/, 'the sheet does not pass hasSides to the options');
  // …and the Map draws Side only where the event has sides, whatever the shared choice says (`mapGroupOf`).
  assert.match(filter, /if \(f\.group && isMapArrange\(f\.group\) && \(hasSides \|\| f\.group !== 'side'\)\) return f\.group;\s*return hasSides \? 'side' : 'role';/, 'the map arranges by side on a sideless event');
  assert.match(screen, /const arrange: MapArrange = mapGroupOf\(filter, hasSides\);/, 'the map does not ask the shared filter with hasSides');
  assert.match(screen, /\.\.\.\(hasSides\s*\?\s*\(\['bride', 'groom', 'both'\] as GuestSide\[\]\)/, 'Set… offers Side on a sideless event');
  assert.match(page, /hasSides && \(teamRaw === 'bride' \|\| teamRaw === 'groom'\)/, 'a ?team=bride link still filters a sideless event');
  assert.match(page, /!hasSides && sortRaw === 'side'/, 'a ?sort=side link still sorts a sideless event by side');
  assert.match(page, /hasSides \? groupingRaw : groupingRaw\.filter\(\(k\) => k !== 'side'\)/, 'side headings survive on a sideless event');
  assert.match(page, /<AddFromPeopleSheet[\s\S]*?showSides=\{hasSides\}/, 'the people picker asks for a side on a sideless event');
  for (const mount of ['<GuestsScreen']) {
    const at = page.indexOf(mount);
    assert.ok(at >= 0, `${mount} moved; re-anchor`);
    const props = page.slice(at, page.indexOf('/>', at));
    assert.match(props, /hasSides=\{hasSides\}/, `${mount} is not told whether the event has sides`);
  }
});

test('the map has no sides either', () => {
  // ⤷ Maker PR 4f: one canvas (guest-map-canvas.tsx) drawn from `mapTree`,
  // which only grows side branches when the event has sides.
  const lib = src('../../../../lib/guest-roster-view.ts');
  assert.match(lib, /if \(arrange === 'side' && facts\.hasSides\)/, 'the map grows side branches on a sideless event');
});

test('the empty Guest list speaks to any event, not only to a couple', () => {
  const page = src('page.tsx');
  assert.doesNotMatch(page, /the couple[’']s first invite/, 'a birthday is told to add "the couple\'s first invite" again');
  assert.match(page, /'No guests yet\.'/);
});
