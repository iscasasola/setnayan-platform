/** The parents on a christening's invitation (owner 2 Jan 2027): typed names, for the event's own people, and nothing more. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { parentNamesFrom, parentNamesHeading, parentNamesOf } from './parent-names';
import { eventNamesParents, hasParentNames, parentNamesOffered } from './details-your-event';
import { HOME_PARENTS_LINE, SETTINGS_ENTRY } from './menu-settings';
import { parsePrintDetails, serializePrintDetails } from './print-pieces';
import { printDetailsKeysChanged, sanitizeHubDraftPatch } from './hub-draft';
import { ROLE_SETS } from './role-sets';

const src = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));

test('a name is kept as typed: trimmed, an empty box dropped, nothing added; no name is no part', () => {
  assert.deepEqual(parentNamesFrom({ as: 'parents', names: ['  Mara   Villanueva ', '', 'Jose Villanueva', 7] }), { as: 'parents', names: ['Mara Villanueva', 'Jose Villanueva'] });
  for (const none of [null, undefined, 'x', [], {}, { names: 'Mara' }, { as: 'parents', names: ['', '  '] }]) assert.equal(parentNamesFrom(none), null);
  assert.equal(parentNamesFrom({ as: 'hosts', names: ['A'] })!.as, 'parents');
  assert.equal(parentNamesFrom({ names: ['a', 'b', 'c', 'd', 'e'] })!.names.length, 4);
  assert.equal(parentNamesFrom({ names: ['x'.repeat(200)] })!.names[0]!.length, 80);
});
test('one choice for the whole part, and the heading follows the count', () => {
  const head = (as: 'parents' | 'guardians', ...names: string[]) => parentNamesHeading({ as, names });
  assert.deepEqual([head('parents', 'A'), head('parents', 'A', 'B'), head('guardians', 'A'), head('guardians', 'A', 'B')], ['Parent', 'Parents', 'Guardian', 'Guardians']);
});
test('offered where there is a Ninong and a Ninang and no parent role; a wedding keeps its guest list’s parents', () => {
  assert.equal(parentNamesOffered({ offeredRoles: ROLE_SETS.christening!.offeredRoles }), true);
  for (const k of ['wedding', 'wedding_muslim', 'birthday', 'debut', 'generic']) assert.equal(parentNamesOffered({ offeredRoles: ROLE_SETS[k]!.offeredRoles }), false, k);
});
test('every other save of the event’s words carries the names, and an event without them stores nothing new', () => {
  const stored = { parent_names: { as: 'guardians', names: ['Lola Nena Cruz'] }, opening_line: 'Hello' };
  assert.deepEqual(serializePrintDetails({ ...parsePrintDetails(stored), openingLine: 'Hi' }).parent_names, stored.parent_names);
  assert.ok(!('parent_names' in serializePrintDetails(parsePrintDetails({ opening_line: 'Hello' }))));
  assert.ok(!('parent_names' in serializePrintDetails({ ...parsePrintDetails(stored), parentNames: undefined })), 'emptied, they go');
});
test('the draft holds the names alone, and emptied boxes take them off', () => {
  const draft = (v: unknown) => (sanitizeHubDraftPatch({ events: { print_details: { parent_names: v } } })?.events as { print_details?: unknown } | undefined)?.print_details;
  assert.deepEqual(draft({ as: 'parents', names: [' Mara '] }), { parent_names: { as: 'parents', names: ['Mara'] } });
  assert.deepEqual(draft({ as: 'parents', names: [''] }), { parent_names: null });
  const live = { parent_names: { as: 'parents', names: ['Mara'] } };
  assert.deepEqual(printDetailsKeysChanged(live, { parent_names: null }), ['parent_names']);
  assert.deepEqual(printDetailsKeysChanged({}, { parent_names: null }), [], 'none before and none now is no change');
  assert.deepEqual(printDetailsKeysChanged(live, { name_style: 'full' }), []);
});
test('read only for the event’s own people, and drawn above the entourage in both trees', () => {
  const page = src('app/[slug]/page.tsx');
  assert.match(page, /parentNames:\s*ownerCapability \|\| viewerHoldsASeat \|\| session\?\.event_id === event\.event_id\s*\? await loadParentNames\(/);
  assert.equal(page.match(/loadParentNames\(/g)!.length, 1, 'no read before the page knows who is looking');
  const body = src('app/[slug]/_components/site-body.tsx');
  assert.equal(body.match(/\{parentsBlock\((?:true)?\)\}(?:\{entourageShownOn\(pageStage\) \? )?<EntourageSection/g)!.length, 3);
  assert.match(body, /partsOff\.has\('entourage'\)\) \[entourage, parentNames\] = \[\[\], null\]/, 'one on/off for both');
  assert.match(src('app/[slug]/_lib/loaders.ts'), /return parentNamesOffered\(roles\) \? parentNamesOf\(/, 'an event that changed type draws nothing');
});
test('no supplier screen, share text or search reads them, and no copy of an event carries them', () => {
  const readers = new Set<string>();
  const walk = (dir: string) => {
    for (const e of readdirSync(join(__dirname, '..', dir), { withFileTypes: true })) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name) && !/\.test\.|fixture/.test(e.name) && /parent-names'|parent_names/.test(readFileSync(join(__dirname, '..', p), 'utf8'))) readers.add(p);
    }
  };
  for (const d of ['app', 'lib', 'components']) walk(d);
  assert.deepEqual([...readers].sort(), [
    'app/[slug]/_components/parent-names-section.tsx',
    'app/[slug]/_components/site-body.tsx',
    'app/[slug]/_lib/loaders.ts',
    'app/[slug]/page.tsx',
    'app/dashboard/[eventId]/launch/_components/details-your-event-load.tsx',
    'app/dashboard/[eventId]/launch/_components/details-your-event-parts.tsx',
    'app/dashboard/[eventId]/launch/_components/details-your-event.tsx',
    'app/dashboard/[eventId]/website/hub-draft-actions.ts',
    'lib/details-your-event.ts',
    'lib/hub-draft-change-lines.ts',
    'lib/hub-draft-rebase.ts',
    'lib/hub-draft.ts',
    'lib/parent-names-merge.ts',
    'lib/parent-names.ts',
    'lib/print-layout.ts',
    'lib/print-pieces.ts',
  ]);
});
test('a read that failed draws no empty box over the names', () => {
  const facts = src('app/dashboard/[eventId]/launch/_components/details-your-event-facts.ts');
  assert.match(facts, /venue_longitude, print_details'/, 'read with the event’s own row');
  assert.match(facts, /if \(rowRes\.error \|\| !rowRes\.data\) \{[\s\S]{0,160}return null;/);
});

test('the line under "Event settings" names the parents where the event has them, and only there', () => {
  const names = (k: string) => eventNamesParents({ offeredRoles: ROLE_SETS[k]!.offeredRoles });
  assert.deepEqual(['wedding', 'christening', 'birthday', 'debut', 'generic'].map(names), [true, true, false, false, false]);
  assert.match(HOME_PARENTS_LINE, /parents/);
  assert.doesNotMatch(SETTINGS_ENTRY.home.line, /parents/);
  assert.match(src('app/dashboard/[eventId]/_components/home-settings-gear.tsx'), /helper \? HOME_HELPER_SHEET : parents \? \{ line: HOME_PARENTS_LINE/, 'a helper still reads the helper line');
});

test('"Nobody has a role yet" is not said over parents that guests read', () => {
  const held = { parent_names: { as: 'parents', names: ['Mara'] } };
  assert.deepEqual([hasParentNames('christening', held), hasParentNames('christening', {}), hasParentNames('birthday', held), hasParentNames('wedding', held)], [true, false, false, false]);
  for (const f of ['app/dashboard/[eventId]/website/editor/page.tsx', 'lib/home-hub-card.server.ts']) assert.match(src(f), /hasEntourage: entourage(?:Count)? === null \? true : entourage(?:Count)? > 0 \|\| hasParentNames\(profile\.roleSetKey, /, f);
});
