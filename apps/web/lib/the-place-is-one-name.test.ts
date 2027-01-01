/**
 * 📍 THE PLACE IS ONE NAME (corporate walk, 31 Dec 2026). The database keeps `venue_name` ("Where") and
 * `std_film_venue_name` ("Name of the place") equal — tests/db/the-place-is-one-name.db.test.ts. A change still in draft
 * sits on the second one only, so the hosts' previews must read it whichever column they ask; everybody else reads the
 * saved row until it is released.
 *
 * Run (from apps/web): npx tsx --test lib/the-place-is-one-name.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveEventVenues } from './event-venues';
import { emptyHubDraft, mergeHubDraft, overlayHubDraftEvent } from './hub-draft';
import { stripComments } from './strip-comments';

const saved = { venue_name: 'Pasig', std_film_venue_name: 'Pasig', display_name: 'Year-end party' };
const none = { ceremony: null, reception: null };
const draftOf = (name: string | null) => mergeHubDraft(emptyHubDraft(), { events: { std_film_venue_name: name ?? '' } });
const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

test('the hosts’ preview reads the drafted place, whichever column a part of the page asks', () => {
  const shown = overlayHubDraftEvent({ ...saved }, draftOf('Glass Garden'));
  assert.deepEqual([shown.venue_name, shown.std_film_venue_name], ['Glass Garden', 'Glass Garden']);
  assert.deepEqual(resolveEventVenues(none, shown).map((v) => v.name), ['Glass Garden']);
});

test('a place taken out in the draft is gone from the preview, not replaced by the saved one', () => {
  const shown = overlayHubDraftEvent({ ...saved }, draftOf(null));
  assert.equal(shown.venue_name, null);
  assert.deepEqual(resolveEventVenues(none, shown), []);
});

test('the saved row is not touched, and a draft about something else leaves the place alone', () => {
  const live = { ...saved };
  overlayHubDraftEvent(live, draftOf('Glass Garden'));
  assert.deepEqual(live, saved, 'guests and suppliers read the saved row until the release');
  const other = overlayHubDraftEvent({ ...saved }, mergeHubDraft(emptyHubDraft(), { events: { special_message: 'Hi' } }));
  assert.equal(other.venue_name, 'Pasig');
  assert.ok(!('venue_name' in overlayHubDraftEvent({ display_name: 'x' }, draftOf('Glass Garden'))), 'a read without the column gains nothing');
});

test('a booked place still wins over both', () => {
  const b = { name: 'Seda Vertis North', address: null, latitude: null, longitude: null } as never;
  assert.deepEqual(resolveEventVenues({ ceremony: null, reception: b }, overlayHubDraftEvent({ ...saved }, draftOf('Glass Garden'))).map((v) => v.name), ['Seda Vertis North']);
});

test('the readers that hold a drafted row ask the box first', () => {
  const details = src('app/dashboard/[eventId]/details/page.tsx');
  assert.equal(details.match(/shownStr\('std_film_venue_name'\) \?\? shownStr\('venue_name'\)/g)?.length, 2);
  assert.doesNotMatch(details, /shownStr\('venue_name'\) \?\?/);
  assert.match(src('app/dashboard/[eventId]/launch/_components/details-your-event-facts.ts'), /if \(drafted && 'std_film_venue_name' in drafted\) row\.venue_name = row\.std_film_venue_name \|\| null;/);
});

test('the Maker’s own page reads the drafted place, name and address, like the names beside them', () => {
  const page = readFileSync(join(__dirname, '..', 'app/dashboard/[eventId]/website/editor/page.tsx'), 'utf8');
  assert.doesNotMatch(page, /\bevent(?: as \{[^}]*\}\))?\.venue_(name|address)\b/, 'a saved place under a drafted one');
  assert.equal((page.match(/\bdrafted(?: as \{[^}]*\}\))?\.venue_name\b/g) ?? []).length, 4);
});
