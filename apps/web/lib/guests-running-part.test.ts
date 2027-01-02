import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from '@/lib/strip-comments';
import { fetchPublicScheduleBlocks } from './schedule';
import { withTheRunningPart } from './guests-running-part';
import { deriveRunOfShow } from './run-of-show';

/** THE PART THE GUESTS ARE IN: one rule for every read of the guests' schedule. All synthetic. */

type Row = Record<string, unknown>;
const EVENT = 'e1';
// A wall clock in a UTC column: dinner at 6:00 PM today, whatever day this runs on.
// Manila's day: on the server's own day these lines were yesterday's from midnight to 8 AM in Manila.
const today = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
const AT = (hm: string) => `${today}T${hm}:00+00:00`;
/** 6:00 PM in Manila, as the instant it is. */
const SIX = new Date(Date.parse(`${today}T18:00:00+08:00`)).toISOString();

const line = (block_id: string, over: Row = {}): Row => ({
  block_id, public_id: `K${block_id}`, event_id: EVENT, label: block_id, block_type: 'custom', start_at: AT('18:00'), end_at: null,
  location: null, notes: null, is_public: true, sort_order: 0, parent_block_id: null, created_at: AT('01:00'), run_state: 'upcoming',
  actual_start_at: null, actual_end_at: null, time_tba: false, audience: null, visibility: 'couple_visible', ...over,
});

/** The two tables, with the filters these reads use. `asked` counts the reads. */
function db(blocks: Row[], opts: { refuse?: boolean } = {}) {
  const asked: string[] = [];
  const client = {
    from(table: string) {
      let rows: Row[] = table === 'events' ? [{ event_id: EVENT, venue_latitude: null, venue_longitude: null }] : blocks;
      let cols: string[] = [];
      const b: Record<string, unknown> = {
        select: (c: string) => { cols = c.split(',').map((x) => x.trim()); asked.push(`${table}:${c}`); return b; },
        eq: (c: string, v: unknown) => { rows = rows.filter((r) => r[c] === v); return b; },
        neq: (c: string, v: unknown) => { rows = rows.filter((r) => r[c] !== v); return b; },
        is: (c: string, v: unknown) => { rows = rows.filter((r) => (r[c] ?? null) === v); return b; },
        not: (c: string) => { rows = rows.filter((r) => r[c] != null); return b; },
        order: () => b,
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (ok: (v: unknown) => unknown) => {
          if (opts.refuse && cols.length === 1) return Promise.resolve({ data: null, error: { message: 'refused' } }).then(ok);
          return Promise.resolve({ data: rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c]]))), error: null }).then(ok);
        },
      };
      return b;
    },
  };
  return { client: client as unknown as SupabaseClient, asked };
}

const hidden = (over: Row = {}) => line('hidden', { parent_block_id: 'dinner', is_public: false, label: 'Surprise', location: 'Back room', start_at: AT('18:05'), ...over });
const toast = (over: Row = {}) => line('toast', { parent_block_id: 'dinner', start_at: AT('18:30'), ...over });
const day = (dinner: Row, rest: Row[]) => [line('welcome', { start_at: AT('17:00'), run_state: 'done', actual_start_at: AT('09:01'), actual_end_at: AT('10:00') }), line('dinner', dinner), ...rest, line('dance', { start_at: AT('20:00') })];
const page = (rows: Row[]) => fetchPublicScheduleBlocks(db(rows).client, EVENT);

/** What the phones' 30-second answer reads. */
const PHONE = ['block_id', 'label', 'start_at', 'end_at', 'run_state', 'actual_start_at', 'sort_order', 'parent_block_id', 'block_type', 'is_public'];
const phone = (rows: Row[]) =>
  withTheRunningPart(db(rows).client, EVENT, rows.filter((r) => r.is_public).map((r) => Object.fromEntries(PHONE.map((c) => [c, r[c]])) as never));

test('a chapter somebody started, and one with a hidden part running inside it: the same answer, byte for byte', async () => {
  const startedItself = day({ run_state: 'live', actual_start_at: `${SIX.slice(0, 16)}:07.418205+00:00` }, [hidden(), toast()]);
  const partInside = day({}, [hidden({ run_state: 'live', actual_start_at: '2027-01-02T10:07:31.5+00:00' }), toast()]);
  for (const read of [page, phone]) assert.equal(JSON.stringify(await read(partInside)), JSON.stringify(await read(startedItself)));
});

test('Done on the chapter lights the hidden part: guests go on reading the chapter they were reading', async () => {
  const before = day({ run_state: 'live', actual_start_at: '2027-01-02T10:11:40+00:00' }, [hidden(), toast()]);
  const after = day({ run_state: 'done', actual_start_at: '2027-01-02T10:11:40+00:00', actual_end_at: '2027-01-02T10:20:00+00:00' }, [hidden({ run_state: 'live', actual_start_at: '2027-01-02T10:20:00+00:00' }), toast()]);
  for (const read of [page, phone]) assert.equal(JSON.stringify(await read(after)), JSON.stringify(await read(before)));
});

test('nothing of the hidden part leaves: not its name, time, place or start', async () => {
  const out = JSON.stringify(await page(day({}, [hidden({ run_state: 'live', actual_start_at: '2027-01-02T10:07:31.5+00:00' })])));
  for (const secret of ['hidden', 'Surprise', 'Back room', '18:05', '10:07']) assert.ok(!out.includes(secret), secret);
});

test('a public part that runs wins, and then nothing more is asked', async () => {
  const d = db(day({}, [hidden({ run_state: 'live' }), toast({ run_state: 'live', actual_start_at: SIX })]));
  const lines = await fetchPublicScheduleBlocks(d.client, EVENT);
  assert.equal(lines.find((b) => b.block_id === 'dinner')!.run_state, 'upcoming');
  assert.equal(deriveRunOfShow(lines as never).current?.block_id, 'toast');
  assert.equal(d.asked.length, 1);
});

test('a hidden part with no chapter on the guests’ schedule changes nothing', async () => {
  const quiet = JSON.stringify(await page(day({}, [])));
  assert.equal(JSON.stringify(await page([...day({}, []), line('alone', { is_public: false, run_state: 'live' })])), quiet);
  assert.equal(JSON.stringify(await page([...day({}, []), line('backstage', { is_public: false }), hidden({ parent_block_id: 'backstage', run_state: 'live' })])), quiet);
});

test('a refused read leaves the day as it was; a day far off asks nothing', async () => {
  const rows = day({}, [hidden({ run_state: 'live' })]);
  const log = console.error;
  console.error = () => {};
  try {
    assert.deepEqual((await fetchPublicScheduleBlocks(db(rows, { refuse: true }).client, EVENT)).map((b) => b.run_state), ['done', 'upcoming', 'upcoming']);
  } finally {
    console.error = log;
  }
  const far = db([line('dinner', { start_at: '2031-05-05T18:00:00+00:00' }), hidden({ run_state: 'live' })]);
  await fetchPublicScheduleBlocks(far.client, EVENT);
  assert.equal(far.asked.length, 1);
});

test('every server read of what guests see running ends in the one rule', () => {
  const src = (p: string) => stripComments(readFileSync(new URL(p, import.meta.url), 'utf8'));
  assert.match(src('./schedule.ts'), /return withTheRunningPart\(supabase, eventId, withoutSkipped\(/);
  assert.match(src('../app/api/live/run-of-show/[eventId]/route.ts'), /const lines = await withTheRunningPart\(createAdminClient\(\), eventId, withoutSkipped\(data \?\? \[\]\)\);/);
  assert.match(src('../app/_actions/run-of-show.ts'), /forGuests \? await withTheRunningPart\(createAdminClient\(\), eventId, withoutSkipped\(data\)\)/);
  assert.match(src('./event-pulse.server.ts'), /await withTheRunningPart\(admin, eventId, lines/);
  assert.match(src('./guests-running-part.ts'), /\.select\('parent_block_id'\)/);
});
