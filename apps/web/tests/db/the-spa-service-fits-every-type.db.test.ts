/**
 * Owner 2026-12-27: "Rename the service". The marketplace's spa service (`bridal_spa`) reads "Spa treatments", not
 * "Bridal spa" — its category reaches a debut and an anniversary as well as a wedding. Replayed migrations.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
before(async () => {
  replay = await createReplayedDb();
});
after(async () => {
  await replay?.db?.close();
});

test('the spa service reads "Spa treatments", under the same key and tile', async () => {
  const r = await replay.db.query<{ name: string; tile: string }>(
    `SELECT s.display_name_en AS name, t.tile_id AS tile
       FROM public.canonical_service_schemas s
       JOIN public.canonical_service_taxonomy t USING (canonical_service)
      WHERE s.canonical_service = 'bridal_spa'`,
  );
  assert.deepEqual(r.rows, [{ name: 'Spa treatments', tile: 'wellness_fitness' }]);
});
