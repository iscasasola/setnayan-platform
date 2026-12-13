/**
 * GUARD — THE REHEARSAL MARKS EVERY TOUR SEEN (dec18 walk, 13 Dec 2026).
 *
 * The rehearsal fixture's hand-kept tour list had fallen 22 keys behind the app, so the Home widgets tour covered the
 * couple's first screen and the walk could not press what was under it. The list stays written out (the staging seed
 * imports the fixture from the repo root, where `@/` does not resolve); this holds it equal to `TOUR_KEYS`.
 *
 * Sabotage (13 Dec, reverted, red): one key removed from `TOURS_SEEN`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOUR_KEYS } from './tours';
import { TOURS_SEEN } from '../tests/rehearsal/fixture';

test('TOURS_SEEN is exactly the app’s TOUR_KEYS', () => {
  assert.deepEqual([...TOURS_SEEN].sort(), [...TOUR_KEYS].sort());
});
