/**
 * one-place-is-one-save.test.ts — two hosts at once: one sets the ceremony while the other saves the reception, and one
 * renames one of the couple while the other renames the other. Both stand (the owner's "two hosts never overwrite").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { splitStoredName } from './details-your-event';
import { emptyHubDraft, mergeHubDraft } from './hub-draft';
import { rebaseHubDraftPatch } from './hub-draft-rebase';
import { peopleNow, placesToSend, sentFromBase } from './sent-from-base';
import { stripComments } from './strip-comments';
import { coupleNameColumns, storedPersonName, type NameOrder } from './typed-names';

const code = (f: string) => stripComments(readFileSync(join(__dirname, '../app/dashboard/[eventId]/launch/_components', f), 'utf8'));
const cols = (p: string) => ({ name: `${p}_name`, address: `${p}_address`, lat: `${p}_lat`, lng: `${p}_lng` });
const SLOTS = [{ slot: 'ceremony', columns: cols('c') }, { slot: 'reception', columns: cols('r') }];
const place = (name: string, lat = 14) => ({ name, address: `${name} street`, pin: { lat, lng: 121 } });
const OPENED = { ceremony: place('San Agustin'), reception: place('Lake House') };

test('one place is changed: only that place is sent, its name, address and pin together', () => {
  for (const [mine, theirs, col] of [['reception', 'ceremony', 'r'], ['ceremony', 'reception', 'c']] as const) {
    const { events } = placesToSend(SLOTS, { ...OPENED, [mine]: place('Garden', 15) }, OPENED, () => false);
    assert.deepEqual(events, { [`${col}_name`]: 'Garden', [`${col}_address`]: 'Garden street', [`${col}_lat`]: 15, [`${col}_lng`]: 121 }, `${theirs} was sent though nobody touched it here`);
  }
  assert.deepEqual(placesToSend(SLOTS, OPENED, OPENED, () => false).events, {});
  assert.deepEqual(Object.keys(placesToSend(SLOTS, { ...OPENED, ceremony: place('Garden') }, OPENED, () => true).events), ['c_name', 'c_address'], 'a shop’s pin is the shop’s');
});

const NAMES = { a: { first: 'Claire', last: 'Cruz' }, b: { first: 'Indalecio', last: 'Reyes' } };
type Names = typeof NAMES;
const columns = (n: Names, order: NameOrder) => ({ ...coupleNameColumns(n.a, n.b, order) });
/** Both opened NAMES; `theirs` is in the draft when `mine` is saved. */
function save(mine: Names, theirs: Names, order: NameOrder = 'a-first', theirOrder: NameOrder = order) {
  const current = mergeHubDraft(emptyHubDraft(), { events: columns(theirs, theirOrder) });
  const r = rebaseHubDraftPatch(current, { events: columns(mine, order) }, { events: columns(NAMES, 'a-first') }, { events: {}, canvas: {} });
  const e = mergeHubDraft(current, r.patch).events;
  return { bride: e.bride_name, groom: e.groom_name, line: e.display_name, moved: r.moved, merged: r.merged.events ?? {} };
}

test('each host renames one of the two: both names stand, and the line of the two names holds both', () => {
  const a = { ...NAMES, a: { first: 'Clara Maria', last: 'Cruz' } };
  const b = { ...NAMES, b: { first: 'Dale', last: 'Reyes' } };
  for (const r of [save(a, b), save(b, a)]) {
    assert.deepEqual([r.bride, r.groom, r.line], ['Clara Maria Cruz', 'Dale Reyes', 'Clara Maria & Dale']);
    assert.equal(r.moved, true);
  }
  // A surname only: the other host's line stands.
  assert.deepEqual(save({ ...NAMES, a: { first: 'Claire', last: 'Santos' } }, b).line, 'Claire & Dale');
  // The other host turned the order round meanwhile.
  assert.equal(save(a, NAMES, 'a-first', 'b-first').line, 'Indalecio & Clara Maria');
});

test('the same name changed by both: the later save stands', () => {
  const r = save({ ...NAMES, a: { first: 'Clara', last: 'Cruz' } }, { ...NAMES, a: { first: 'Clarisse', last: 'Cruz' } });
  assert.deepEqual([r.bride, r.line], ['Clara Cruz', 'Clara & Indalecio']);
});

test('nobody else saved: nothing is said, and the save is what was typed', () => {
  const r = save({ ...NAMES, a: { first: 'Clara', last: 'Cruz' } }, NAMES);
  assert.deepEqual([r.line, r.moved], ['Clara & Indalecio', false]);
});

test('the screen shows what stands, but never over a name typed since; a refused save is still part of the next', () => {
  const sent = columns({ ...NAMES, a: { first: 'Clara', last: 'Cruz' } }, 'a-first');
  const from = { groom_name: 'Dale Reyes' };
  const clara = { first: 'Clara', last: 'Cruz' };
  const show = (b: Names['b']) => peopleNow([clara, b], sent, from, storedPersonName, splitStoredName);
  assert.deepEqual(show(NAMES.b), [clara, { first: 'Dale', last: 'Reyes' }]);
  assert.deepEqual(show({ first: 'Indal', last: 'Reyes' }), [clara, { first: 'Indal', last: 'Reyes' }]);

  const kept = sentFromBase({ bride_name: 'Claire Cruz' });
  assert.deepEqual(kept.base({ bride_name: 'Clara Cruz' }), { bride_name: 'Claire Cruz' });
  assert.equal(kept.same({ bride_name: 'Claire Cruz' }), false, 'typed back while a save is under way: that is a change');
  assert.deepEqual(kept.base({ bride_name: 'Clara Cruz' }), { bride_name: 'Claire Cruz' }, 'not landed: the base did not move');
  kept.landed({ bride_name: 'Clara Cruz' }, { groom_name: 'Dale Reyes' });
  assert.deepEqual(kept.base({}), { bride_name: 'Clara Cruz', groom_name: 'Dale Reyes' });
  assert.equal(kept.same({ bride_name: 'Clara Cruz', groom_name: 'Dale Reyes' }), true, 'showing what stands sends nothing');
});

test('both name editors say what they started from; both places’ editors send one place', () => {
  assert.match(code('studio-event-name.tsx'), /studioDraftKeep\(eventId, 'events:names', cols, from\)/);
  assert.equal((code('studio-event-name.tsx').match(/studioDraftKeep\(eventId, 'events:names'/g) ?? []).length, 1);
  assert.match(code('studio-info.tsx'), /if \(from\) fd\.set\(MERGE_BASE_FIELD, JSON\.stringify\(\{ events: from\.base\(events\) \}\)\);/);
  const details = code('details-your-event.tsx');
  assert.match(details, /if \(from\.same\(events\)\) return;[\s\S]{0,120}draftFacts\(eventId, events, from,/);
  assert.match(details, /placesToSend\(typedSlots, values, kept\.current,/);
  assert.match(details, /cityValue !== keptCity\.current\) events\.std_film_venue_city = cityValue;/);
  assert.match(code('studio-venues.tsx'), /studioDraftKeep\(eventId, `venue-\$\{s\.slot\}`, \{/);
});
