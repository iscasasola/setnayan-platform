/**
 * events.papic_style takes FLASH (owner 2026-12-05: "Flash replaces Lomo"), still
 * takes LOMO (events that chose it keep it), and still refuses an off-list value.
 * Executed against the full replayed schema.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let eventId: string;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await setAuthUid(db, null);
  const ev = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type) VALUES ('Papic Look Event', 'birthday') RETURNING event_id`,
  );
  eventId = ev.rows[0]!.event_id;
});

after(async () => {
  await db?.close();
});

test('replay applied every migration', () => {
  assert.equal(replay.applied, replay.total);
});

test('every look the engine develops can be stored, and only those', async () => {
  for (const look of ['ORIG', 'RETRO', 'MONO', 'CINE', 'FLASH', 'LOMO']) {
    await db.query(`UPDATE public.events SET papic_style = $1 WHERE event_id = $2`, [look, eventId]);
    const r = await db.query<{ papic_style: string }>(`SELECT papic_style FROM public.events WHERE event_id = $1`, [eventId]);
    assert.equal(r.rows[0]!.papic_style, look);
  }
  await assert.rejects(
    db.query(`UPDATE public.events SET papic_style = 'GLOW' WHERE event_id = $1`, [eventId]),
    /check constraint/i,
  );
});
