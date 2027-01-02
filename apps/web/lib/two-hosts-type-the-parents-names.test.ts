/** Two hosts type the parents' names at once (owner 18 Oct 2026, two hosts never overwrite each other; the parents, 2 Jan 2027). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { emptyHubDraft, mergeHubDraft, type HubDraft, type HubDraftPatch } from './hub-draft';
import { hubDraftRebaseNeeds, rebaseHubDraftPatch } from './hub-draft-rebase';
import { mergeParentNames, noteWithWhatWas } from './parent-names-merge';
import { parentNameBoxes, parentNamesOf, storedParentNames } from './parent-names';
import { parsePrintDetails, serializePrintDetails } from './print-pieces';
import { sentFromBase } from './sent-from-base';
import { stripComments } from './strip-comments';

const P = (...names: string[]) => ({ as: 'parents' as const, names });
const G = (...names: string[]) => ({ as: 'guardians' as const, names });

/** An event with its live names and its draft; each `screen` is one host's Maker, drawn from what stood when it opened. */
function event(live: unknown, drafted: HubDraft = emptyHubDraft()) {
  let draft = drafted;
  const liveEvents = { print_details: live === null ? null : { parent_names: live } };
  const stands = () => ({ ...(liveEvents.print_details ?? {}), ...((draft.events.print_details as object | undefined) ?? {}) }) as { parent_names?: unknown };
  return {
    stands: () => stands().parent_names ?? null,
    draft: () => draft,
    screen() {
      const from = sentFromBase({ print_details: { parent_names: stands().parent_names ?? null } });
      return (mine: unknown) => {
        const events = { print_details: { parent_names: storedParentNames(mine) } };
        const patch = { events } as unknown as HubDraftPatch;
        const base = { events: from.base(events) };
        const needs = hubDraftRebaseNeeds(draft, patch, base as never);
        const r = rebaseHubDraftPatch(draft, patch, base, { events: needs.columns.includes('print_details') ? liveEvents : {}, canvas: {} });
        draft = mergeHubDraft(draft, r.patch);
        from.landed(events, r.merged.events);
        return r;
      };
    },
  };
}

test('names typed in different boxes both stay, and the second screen is told', () => {
  const e = event(P('Mara Cruz', 'Jose Cruz'));
  const [a, b] = [e.screen(), e.screen()];
  assert.equal(a(P('Mara Santos-Cruz', 'Jose Cruz')).moved, false);
  const r = b(P('Mara Cruz', 'Jose Cruz III'));
  assert.deepEqual(e.stands(), P('Mara Santos-Cruz', 'Jose Cruz III'));
  assert.deepEqual([r.moved, r.was, (r.merged.events!.print_details as { parent_names: unknown }).parent_names], [true, undefined, e.stands()]);
});
test('both fill the first empty box: both names stay', () => {
  for (const live of [null, P('Mara Cruz')]) {
    const e = event(live);
    const [a, b] = [e.screen(), e.screen()];
    const had = live?.names ?? [];
    a(P(...had, 'Ana Lim'));
    b(P(...had, 'Ben Lim'));
    assert.deepEqual(e.stands(), P(...had, 'Ana Lim', 'Ben Lim'));
    a(P(...had, 'Ana Lim')); // the first screen, still on its own list, changes nothing
    assert.deepEqual(e.stands(), P(...had, 'Ana Lim', 'Ben Lim'));
  }
});
test('the same box changed by both: the later save wins, and the line names what was there', () => {
  const e = event(P('Mara', 'Jose'));
  const [a, b] = [e.screen(), e.screen()];
  a(P('Mara Cruz', 'Jose'));
  const r = b(P('Mara Santos', 'Jose'));
  assert.deepEqual(e.stands(), P('Mara Santos', 'Jose'));
  assert.deepEqual([r.moved, r.was], [true, ['Mara Cruz']]);
  assert.equal(noteWithWhatWas('Claire changed this a moment ago — showing the newest.', r.was), 'Claire changed this a moment ago — showing the newest. “Mara Cruz” was there before.');
  assert.equal(noteWithWhatWas('N.', undefined), 'N.');
});
test('one takes a name off while the other changes it: the later save stands and says what it replaced', () => {
  assert.deepEqual(mergeParentNames(P('A', 'B'), P('B'), P('A2', 'B')), { value: P('B'), clashed: true, was: ['A2'] });
  assert.deepEqual(mergeParentNames(P('A', 'B'), P('A2', 'B'), P('B')), { value: P('A2', 'B'), clashed: true, was: [] });
  assert.deepEqual(mergeParentNames(P('A', 'B'), P('B'), P('A', 'B', 'C')), { value: P('B', 'C'), clashed: false, was: [] });
  assert.deepEqual(mergeParentNames(P('A'), null, P('A')), { value: null, clashed: false, was: [] });
});
test('no room for both: the later name stays and the one it replaced is named', () => {
  assert.deepEqual(mergeParentNames(P('A', 'B', 'C'), P('A', 'B', 'C', 'Mine'), P('A', 'B', 'C', 'Theirs')), { value: P('A', 'B', 'C', 'Mine'), clashed: true, was: ['Theirs'] });
});
test('the same name typed by both is one name', () => {
  assert.deepEqual(mergeParentNames(null, P('Ana Lim'), P('Ana Lim')), { value: P('Ana Lim'), clashed: false, was: [] });
});
test('the boxes stand in another order here than in the store: a save with nothing new from elsewhere says nothing', () => {
  const e = event(null);
  const [a, b] = [e.screen(), e.screen()];
  a(P('Ana'));
  assert.equal(b(P('Ben')).moved, true);
  assert.equal(b(P('Ben', 'Ana', 'Carlo')).moved, false); // this screen keeps Ben in its first box
  assert.deepEqual(e.stands(), P('Ben', 'Ana', 'Carlo'));
});
test('Parents or Guardians and the names don’t undo each other, also before the first name', () => {
  for (const live of [P('Lola Nena'), null]) {
    const had = live?.names ?? [];
    const first = event(live);
    const [a, b] = [first.screen(), first.screen()];
    a(G(...had));
    b(P(...had, 'Lolo Ben'));
    assert.deepEqual(first.stands(), G(...had, 'Lolo Ben'));
    const second = event(live);
    const [c, d] = [second.screen(), second.screen()];
    c(P(...had, 'Lolo Ben'));
    d(G(...had));
    assert.deepEqual(second.stands(), G(...had, 'Lolo Ben'));
  }
});
test('"Guardians" before the first name is kept, and draws nothing', () => {
  const held = { parent_names: G() };
  assert.equal(parentNamesOf(held), null);
  assert.deepEqual(serializePrintDetails(parsePrintDetails(held)).parent_names, G());
  assert.match(stripComments(readFileSync(join(__dirname, 'print-set.server.ts'), 'utf8')), /stored\.parentNames\?\.names\.length && parentNamesOffered\(/);
});
test('another print setting in the draft doesn’t hide the live names, and is not touched', () => {
  const e = event(P('Mara'), mergeHubDraft(emptyHubDraft(), { events: { print_details: { name_style: 'full' } } } as HubDraftPatch));
  const a = e.screen();
  const r = a(P('Mara', 'Jose'));
  assert.deepEqual([e.stands(), r.moved], [P('Mara', 'Jose'), false]);
  assert.equal((e.draft().events.print_details as { name_style: string }).name_style, 'full');
});
test('the boxes: each name keeps its box, a new one never lands under the typing', () => {
  assert.deepEqual(parentNameBoxes(['', 'Mine'], ['Theirs', 'Mine']), ['Theirs', 'Mine']);
  assert.deepEqual(parentNameBoxes(['Mine', ''], ['Theirs', 'Mine'], 1), ['Mine', '', 'Theirs']);
  assert.deepEqual(parentNameBoxes(['A', 'B'], ['A2', 'B']), ['A2', 'B']);
  assert.deepEqual(parentNameBoxes(['A', 'B'], ['A2', 'B'], 0), ['A2', 'B']);
  assert.deepEqual(parentNameBoxes(['A', 'B', 'C', ''], ['A', 'B', 'C', 'D'], 3), ['A', 'B', 'C', 'D']);
  assert.deepEqual(parentNameBoxes(['A', 'B'], ['B']), ['', 'B']);
});
test('the Maker sends what it started from and shows what stands', () => {
  const src = stripComments(readFileSync(join(__dirname, '..', 'app/dashboard/[eventId]/launch/_components/details-your-event.tsx'), 'utf8'));
  const editor = src.slice(src.indexOf('export function ParentNamesEditor('), src.indexOf('type GovernedDate'));
  assert.match(editor, /sentFromBase\(\{ print_details: \{ \[PARENT_NAMES_KEY\]: saved \} \}\)/);
  assert.match(editor, /draftFacts\(eventId, events, from, \(e\) =>/);
  assert.match(editor, /show\(next\)/);
  assert.match(editor, /role="status"[\s\S]{0,60}\{elsewhere\}/);
});
