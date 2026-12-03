/**
 * 🪪 A SEAT ITS OWN PERSON HAS LINKED WEARS THEIR PROFILE'S NAME — ON THE PAGES A GUEST SEES TOO.
 *
 * Owner 2026-12-03, on his own seat at another couple's event: the Event Hub greeted his account "Not Fred? Switch
 * account" — the name the couple typed — while the 2026-09-30 rule says a linked row shows the profile's name, and
 * the 2026-09-21 rule makes the profile the one place a person is known (*"Fred can be a nickname only, but the real
 * name is still the profile"*). Only the host's guest list obeyed it; every guest page read the typed row.
 *
 * Two halves: the overlay itself (pure), and every guest-facing read that prints a seat's name asks the event's
 * linked names. A new guest page that prints a typed name for a linked seat must be added to READERS, or it fails.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { wearProfileNames } from './formal-name';

const PROFILE = {
  name_prefix: 'Mr.',
  first_name: 'Indalecio',
  middle_name: 'Sacdalan',
  last_name: 'Casasola',
  name_suffix: 'II',
};

test('a linked row wears all five profile parts; the nickname the couple typed stays theirs', () => {
  const [fred] = wearProfileNames(
    [{ guest_id: 'g1', first_name: 'Fred', last_name: 'Guest', name_prefix: null, middle_name: null, name_suffix: null, display_name: 'Fred' }],
    { g1: { name: PROFILE } },
  );
  assert.equal(fred!.first_name, 'Indalecio');
  assert.equal(fred!.last_name, 'Casasola');
  assert.equal(fred!.name_suffix, 'II');
  assert.equal(fred!.display_name, 'Fred', 'the couple’s "Shown as" is their label and is never overwritten');
});

test('an unlinked row, and a row with no id, are returned exactly as typed', () => {
  const rows = [
    { guest_id: 'g2', first_name: 'Maria', last_name: 'Santos' },
    { guest_id: null, first_name: 'TBA', last_name: null },
  ];
  assert.deepEqual(wearProfileNames(rows, { g1: { name: PROFILE } }), rows);
  assert.deepEqual(wearProfileNames(rows, {}), rows, 'a failed linked read degrades to the typed names');
});

const READERS: ReadonlyArray<{ file: string; why: string }> = [
  { file: 'app/[slug]/_lib/loaders.ts', why: 'the viewer’s own row ("Not … ?", greeting, pass), their +1 seats, the entourage, the march' },
  { file: 'app/[slug]/_lib/held-pass-name.ts', why: '"This browser also holds …’s invitation"' },
  { file: 'app/[slug]/find-seat/page.tsx', why: 'the seat finder’s greeting and party line' },
  { file: 'app/[slug]/seat/page.tsx', why: 'the seat pass and who sits at the table' },
];

const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

for (const { file, why } of READERS) {
  test(`${file} asks the event’s linked profile names (${why})`, () => {
    const src = stripComments(readFileSync(join(process.cwd(), file), 'utf8'));
    assert.match(src, /linkedProfileNamesForEvent\(|linkedNamesOnce\(/, `${file} no longer reads the linked names`);
  });
}

test('the Event Hub loader overlays the own row, the +1 seats, the entourage AND the march — four places, not one', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/[slug]/_lib/loaders.ts'), 'utf8'));
  const uses = (src.match(/wearProfileNames\(/g) ?? []).length;
  assert.ok(uses >= 4, `expected ≥ 4 overlays in the hub loader, found ${uses}`);
});
