import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { deriveRunOfShow, type RunOfShowBlock, type RunState } from '@/lib/run-of-show';
import { programTiles, tilesAsItRuns } from '@/lib/day-program-tiles';
import { stripComments } from '@/lib/strip-comments';

const src = (f: string) => stripComments(readFileSync(join(import.meta.dirname, f), 'utf8'));
const part = (block_id: string, label: string, at: string, run_state: RunState): RunOfShowBlock =>
  ({ block_id, label, start_at: `2027-01-02T${at}:00+00:00`, end_at: null, location: null, run_state, actual_start_at: null, sort_order: 1, parent_block_id: null }) as RunOfShowBlock;
const run = (first: RunState) => deriveRunOfShow([part('a', 'Ceremony', '16:30', first), part('b', 'Dinner', '18:00', 'upcoming')], new Date('2027-01-02T07:00:00Z'), 'Asia/Manila');

test('the tiles say what runs at this moment, not what ran when the page was opened', () => {
  const opened = [{ key: 'now', ...programTiles(run('upcoming')).now, href: '#schedule' }, { key: 'next', ...programTiles(run('upcoming')).next }, { key: 'coming', value: '15/23', word: 'coming (RSVP)' }];
  assert.deepEqual(opened.map((t) => [t.value, t.word]), [['—', 'now'], ['4:30 PM', 'next · Ceremony'], ['15/23', 'coming (RSVP)']]);
  const started = tilesAsItRuns(opened, run('live'));
  assert.deepEqual(started.map((t) => [t.value, t.word]), [['4:30 PM', 'now · Ceremony'], ['6:00 PM', 'next · Dinner'], ['15/23', 'coming (RSVP)']]);
  assert.equal((started[0] as { href?: string }).href, '#schedule');
  assert.equal(tilesAsItRuns(opened, null), opened, 'a piece drawn alone keeps what it was handed');
});

test('the tiles, the dark clock and the card ask one program, and an unread one is not mounted', () => {
  assert.match(src('_components/event-day-body.tsx'), /return programUnread \? page : <DayProgram eventId=\{eventId\} blocks=\{blocks\}>\{page\}<\/DayProgram>;/);
  assert.match(src('_components/floor-clock.tsx'), /const blocks = useDayProgram\(\)\?\.blocks \?\? given;/);
  assert.match(src('_components/event-hub-bar.tsx'), /tilesAsItRuns\(given, useDayProgram\(\)\)/);
  assert.match(src('_components/day-run-of-show.tsx'), /const run = useDayProgram\(\);\s*return run \? <Drawn run=\{run\} \/> :/);
  assert.equal(src('_components/day-program.tsx').match(/<RunOfShowHeader/g)?.length, 1, 'one channel for the page');
});
