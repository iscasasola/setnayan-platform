/**
 * Walkthrough round 19 (30 Dec 2026): supplier tools that serve every kind of booking said "wedding" — the Lines
 * library, the booth cards on one booking, and the website's past-work line. They say "event" now.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const V = join(__dirname, '..', 'app/vendor-dashboard');
const read = (p: string) => readFileSync(join(V, p), 'utf8');

const LINES: Array<[file: string, now: string]> = [
  ['lines/_components/lines-view.tsx', 'Every line you write on an event lands here, names blanked. The next event opens already written.'],
  ['lines/_components/lines-view.tsx', 'write your lines on your next event and they land here'],
  ['lines/_components/lines-view.tsx', 'never reused on another event.'],
  ['lines/_components/line-rows.tsx', 'Blanks filled per event: '],
  ['lines/_components/line-rows.tsx', 'it reads the same at every event.'],
  ['clients/[eventId]/_components/booth-poster-card.tsx', 'Design something for <em>this</em> event —'],
  ['clients/[eventId]/_components/booth-studio-card.tsx', 'A few words for <em>this</em> event&rsquo;s guests.'],
  ['website/_components/page-parts.tsx', 'Events you worked on, as their clients told them'],
];

for (const [file, now] of LINES) {
  test(`${file} says "${now}"`, () => assert.ok(read(file).includes(now)));
}

test('none of these files still says "wedding" in these places', () => {
  assert.doesNotMatch(read('lines/_components/lines-view.tsx'), /on a wedding|next wedding|another wedding/);
  assert.doesNotMatch(read('lines/_components/line-rows.tsx'), /per wedding|every wedding/);
  assert.doesNotMatch(read('clients/[eventId]/_components/booth-poster-card.tsx') + read('clients/[eventId]/_components/booth-studio-card.tsx'), /<em>this<\/em> wedding/);
});
