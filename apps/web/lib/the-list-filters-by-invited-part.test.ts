/**
 * the-list-filters-by-invited-part.test.ts — 🎉 "INVITED TO" IN SHOW & SORT (owner 30 Nov 2026: "i need to be able to see
 * everybody who will go to each part and get their individual counts" · "this also applies to the services each
 * supplier sets their chapter to").
 *
 * HOLDS: the filter returns EXACTLY the guests whose effective parts include the pick; the counts follow Show and +1s;
 * the pick lives in the address and counts as one "applied"; a chapter's count is coming guests invited to its parts.
 * Sabotage (30 Nov): `invitedToMatches` returning `true` always → test 1 red; `includes` flipped to `!includes` → red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { effectiveInvitedTo, invitedHeadcount, invitedToMatches } from './guest-invited-to';
import { guestPartsOfChapter } from './guest-chapter-parts';
import { NO_GUESTS_FILTER, applyGuestsFilterPick, guestsFilterApplied, parseGuestsFilter, writeGuestsFilter } from './guests-filter';
import { replyFilterMatches } from './guest-roster-view';

const HERE = dirname(fileURLToPath(import.meta.url));
const g = (id: string, role: string, blocks: string[] | null | undefined, rsvp = 'attending') => ({
  guest_id: id,
  role,
  invited_to_blocks: blocks,
  rsvp_status: rsvp,
  entry_source: null,
  passed_away: false,
  represented_by_guest_id: null,
});
const ROWS = [
  g('a', 'plain_guest', ['ceremony', 'reception']),
  g('b', 'plain_guest', ['reception', 'cocktails', 'after_party']),
  g('c', 'plain_guest', ['ceremony'], 'declined'),
  g('d', 'plain_guest', []), // saved empty = none, as the card draws it
  g('e', 'bride', undefined), // never read → the role's default (all five)
  g('f', 'plain_guest', ['ceremony', 'not_a_part']),
];

test('the filter returns exactly the guests whose effective parts include the pick', () => {
  for (const part of ['ceremony', 'reception', 'cocktails', 'after_party', 'rehearsal_dinner'] as const) {
    const shown = ROWS.filter((r) => invitedToMatches(r, part)).map((r) => r.guest_id);
    const want = ROWS.filter((r) => effectiveInvitedTo(r).includes(part)).map((r) => r.guest_id);
    assert.deepEqual(shown, want);
  }
  assert.deepEqual(ROWS.filter((r) => invitedToMatches(r, 'reception')).map((r) => r.guest_id), ['a', 'b', 'e']);
  assert.deepEqual(ROWS.filter((r) => invitedToMatches(r, 'rehearsal_dinner')).map((r) => r.guest_id), ['e']);
  assert.equal(ROWS.filter((r) => invitedToMatches(r, null)).length, ROWS.length);
  assert.deepEqual(effectiveInvitedTo(ROWS[5]!), ['ceremony'], 'an unknown part is dropped, as on the card');
  assert.deepEqual(effectiveInvitedTo(ROWS[3]!), [], 'a saved empty list is none');
});

test('Show: Coming + Invited to: Reception is who will actually go to the reception', () => {
  const going = ROWS.filter((r) => replyFilterMatches(r as never, 'attending') && invitedToMatches(r, 'reception'));
  assert.deepEqual(going.map((r) => r.guest_id), ['a', 'b', 'e']);
  assert.equal(invitedHeadcount(ROWS, ['reception']), 3);
  assert.equal(invitedHeadcount(ROWS, ['ceremony']), 3, 'a declined guest does not go');
});

test('the pick is in the address, counts as one applied, and Clear all drops it', () => {
  const f = applyGuestsFilterPick(NO_GUESTS_FILTER, 'invited:reception')!;
  assert.equal(f.invited, 'reception');
  assert.equal(guestsFilterApplied(f), 1);
  const qs = writeGuestsFilter(new URLSearchParams(), f);
  assert.equal(qs.get('ginvited'), 'reception');
  assert.equal(parseGuestsFilter(qs).invited, 'reception');
  assert.equal(parseGuestsFilter(new URLSearchParams('ginvited=nonsense')).invited, null);
  assert.equal(applyGuestsFilterPick(f, 'invited:all')!.invited, null);
  assert.equal(NO_GUESTS_FILTER.invited, null);
  assert.equal(writeGuestsFilter(qs, NO_GUESTS_FILTER).has('ginvited'), false);
});

test('a chapter holds the guest parts the owner approved; Prep and added chapters hold none', () => {
  assert.deepEqual(guestPartsOfChapter({ name: 'Ceremony', kind: 'ceremony' }), ['ceremony']);
  assert.deepEqual(guestPartsOfChapter({ name: 'Cocktail + Reception', kind: 'reception' }), ['cocktails', 'reception']);
  assert.deepEqual(guestPartsOfChapter({ name: 'Reception', kind: 'reception' }), ['reception']);
  assert.deepEqual(guestPartsOfChapter({ name: 'After Party', kind: 'after_party' }), ['after_party']);
  assert.equal(guestPartsOfChapter({ name: 'Prep', kind: 'pre_ceremony' }), null);
  assert.equal(guestPartsOfChapter({ name: 'Welcome brunch', kind: 'custom' }), null);
  assert.equal(invitedHeadcount(ROWS, ['cocktails', 'reception']), 3, 'each person once');
});

test('the headline draws the part as "All parts ▾"; each part says who it holds; the list narrows by it', () => {
  // 🎉 Seat plan 2a (item 6): "Invited to" left Show & sort for a chip on the headline.
  const panel = readFileSync(join(HERE, '..', 'app', 'dashboard', '[eventId]', 'guests', '_components', 'guests-filter-panel.tsx'), 'utf8');
  assert.doesNotMatch(panel, /Invited to/, 'the part is back in Show & sort');
  const screen = readFileSync(join(HERE, '..', 'app', 'dashboard', '[eventId]', 'guests', '_components', 'guests-screen.tsx'), 'utf8');
  assert.match(screen, /<PickMenu\s+label="Invited to"\s+value=\{invitedKey \?\? ''\}\s+options=\{partChoices\}\s+onPick=\{\(k\) => pickFilter\(\{ \.\.\.filter, invited: k \|\| null \}\)\}/);
  assert.match(screen, /invitedKeyMatches\(g, invitedKey, invitedModel\)/);
});

test('the header counts are the picked part’s people; the send run and the tab stay whole', () => {
  const screen = readFileSync(join(HERE, '..', 'app', 'dashboard', '[eventId]', 'guests', '_components', 'guests-screen.tsx'), 'utf8');
  // The part's own counts (the batch, 1 Dec 2026, split this so the count line's "to invite" word can read the part's own number).
  assert.match(screen, /const partStats = invitedKey && invitedModel \? rosterStats\(roster\.filter\(\(g\) => invitedKeyMatches\(g, invitedKey, invitedModel\)\)\) : null;/);
  assert.match(screen, /const shownStats = partStats \? \{ \.\.\.partStats, toInvite: stats\.toInvite \} : stats;/);
  // The send run stays whole: "Send N invites" counts the whole list (the place menu's whole-list count retired 1 Dec 2026).
  assert.match(screen, /const sendDoor: ReactNode =\s*stats\.toInvite > 0 && !writesOff/);
  assert.match(screen, /const shown = visible\.filter/);
});
