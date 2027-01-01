/**
 * ✅ A PLAN TASK THE HOSTS TOOK THE TICK OFF KEEPS THE DAY (`event_checklist_items.unticked_at`), so the app, which ticks
 * a task by itself when the event shows it done, leaves it alone. Ticking it again clears the day.
 * Migration `a_tick_taken_off_by_hand_stays_off`. Each case asserts the values on the row.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
type Row = { status: string; completed: boolean; unticked: boolean };

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

async function task(key: string): Promise<string> {
  const ev = await db.query<{ id: string }>(`INSERT INTO public.events (display_name, event_type) VALUES ('Lab', 'debut') RETURNING event_id AS id`);
  const r = await db.query<{ id: string }>(
    `INSERT INTO public.event_checklist_items (event_id, template_key, title) VALUES ($1, $2, 'Set the budget') RETURNING item_id AS id`,
    [ev.rows[0]!.id, key],
  );
  return r.rows[0]!.id;
}
const read = async (id: string) =>
  (await db.query<Row>(`SELECT status, completed_at IS NOT NULL AS completed, unticked_at IS NOT NULL AS unticked FROM public.event_checklist_items WHERE item_id = $1`, [id])).rows[0]!;
/** The app's own tick: only an open task nobody took a tick off. */
const appTicks = async (id: string) =>
  (await db.query(`UPDATE public.event_checklist_items SET status = 'done' WHERE item_id = $1 AND status = 'pending' AND unticked_at IS NULL RETURNING item_id`, [id])).rows.length;

test('a new task carries no mark, and the app may tick it', async () => {
  const id = await task('set_budget');
  assert.deepEqual(await read(id), { status: 'pending', completed: false, unticked: false });
  assert.equal(await appTicks(id), 1);
  assert.deepEqual(await read(id), { status: 'done', completed: true, unticked: false });
});

test('taken off by hand, it stays off: not by the app, nor by an edit of its words', async () => {
  const id = await task('guest_list');
  await appTicks(id);
  await db.query(`UPDATE public.event_checklist_items SET status = 'pending' WHERE item_id = $1`, [id]);
  assert.deepEqual(await read(id), { status: 'pending', completed: false, unticked: true });
  await db.query(`UPDATE public.event_checklist_items SET title = 'Agree on the budget' WHERE item_id = $1`, [id]);
  assert.equal(await appTicks(id), 0);
  assert.deepEqual(await read(id), { status: 'pending', completed: false, unticked: true });
});

test('ticked again by hand, the mark is gone', async () => {
  const id = await task('lock_theme');
  await appTicks(id);
  await db.query(`UPDATE public.event_checklist_items SET status = 'pending' WHERE item_id = $1`, [id]);
  await db.query(`UPDATE public.event_checklist_items SET status = 'done' WHERE item_id = $1`, [id]);
  assert.deepEqual(await read(id), { status: 'done', completed: true, unticked: false });
});

test('tasks the app ticks in one update share one moment; a tick of its own does not', async () => {
  const [a, b, c] = [await task('book_venue'), await task('book_caterer'), await task('set_budget')];
  await db.query(`UPDATE public.event_checklist_items SET status = 'done' WHERE item_id = ANY($1::uuid[])`, [[a, b]]);
  await appTicks(c);
  const at = new Map((await db.query<{ id: string; at: string }>(`SELECT item_id AS id, completed_at::text AS at FROM public.event_checklist_items WHERE item_id = ANY($1::uuid[])`, [[a, b, c]])).rows.map((r) => [r.id, r.at]));
  assert.equal(at.get(a), at.get(b));
  assert.notEqual(at.get(a), at.get(c));
});
