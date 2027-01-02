/**
 * home-follows-the-started-part.test.ts — ▶ HOME NAMES THE PART SCHEDULE NAMES (walk, 1 Jan 2027: on the event day Home
 * said the part whose planned time it was, while Schedule said the part that had been started hours late).
 *
 * Once a part is started, Home's banner, Happening now, Up next and the "on now" figure say the started part, the one
 * after it and the delay, by the same reader as the Schedule's strip (`deriveRunOfShow`). Until then the clock decides,
 * and the same when The Day is not open (`theDayOpen`, the Schedule page's own gate).
 */
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { deriveRunOfShow, driftLabel, partOn, partsAhead, type RunOfShowBlock, type RunState } from '@/lib/run-of-show';
import { homeScheduleFrom, type HomeScheduleBlock } from '@/lib/home-schedule';
import type { RunOfShowDraw } from '@/app/_components/run-of-show-header';

(globalThis as { React?: typeof React }).React = React;
let banner: typeof import('./_components/day-of-mode/banner');
let WhatsHappeningCard: typeof import('./_components/day-of-mode/whats-happening-card').WhatsHappeningCard;
let LiveScheduleCard: typeof import('./_components/day-of-mode/live-schedule-card').LiveScheduleCard;
before(async () => {
  banner = await import('./_components/day-of-mode/banner');
  ({ WhatsHappeningCard } = await import('./_components/day-of-mode/whats-happening-card'));
  ({ LiveScheduleCard } = await import('./_components/day-of-mode/live-schedule-card'));
});

const DAY = '2027-01-01';
const part = (id: string, at: string, run_state: RunState, over: Partial<HomeScheduleBlock> & { start_at?: string } = {}) => ({
  block_id: id, label: id, start_at: `${DAY}T${at}:00.000Z`, end_at: null, location: null, spot: null, parent_block_id: null,
  sort_order: 0, run_state, actual_start_at: null, responsible_vendor_ids: [], time_tba: false, ...over,
});
const day = (states: [RunState, RunState, RunState, RunState]) => [
  part('Arrival', '09:00', states[0]),
  part('Dinner', '10:00', states[1], states[1] === 'live' ? { actual_start_at: '2027-01-01T10:11:00.000Z' } : {}),
  part('Roses', '19:15', states[2]),
  part('Dancing', '21:25', states[3]),
];
// 22:00 in Manila: by the clock the dancing is on.
const nowMs = Date.parse('2027-01-01T14:00:00.000Z');
const facts = (blocks: ReturnType<typeof day>, dayOpen: boolean) =>
  homeScheduleFrom({ blocks: blocks as unknown as HomeScheduleBlock[], tasks: [], openRequests: 0, bookedVendorIds: [], nowMs, tz: 'Asia/Manila', today: DAY, dayOpen });
const draw = (blocks: ReturnType<typeof day>): RunOfShowDraw => {
  const rows = blocks as unknown as RunOfShowBlock[];
  const d = deriveRunOfShow(rows, undefined, 'Asia/Manila');
  return {
    current: d.current, next: d.next, allDone: d.allDone, notStarted: d.notStarted, live: true, ahead: false, startsOnWords: null,
    drift: driftLabel(d.driftMinutes), driftMinutes: d.driftMinutes, empty: false, time: () => '10:00 AM', instant: () => '6:11 PM', later: partsAhead(rows), blocks: rows,
  };
};

test('the "on now" figure: the started part and the ones after it', () => {
  const f = facts(day(['done', 'live', 'upcoming', 'upcoming']), true);
  assert.deepEqual([f.now.map((l) => l.k), f.next.map((l) => l.k), f.then.map((l) => l.k)], [['Dinner'], ['Roses'], ['Dancing']]);
  assert.equal(f.now[0]!.until, undefined, 'a planned end is not when a part that started late ends');
});

test('before anything is started, and when The Day is not open, the clock decides as before', () => {
  assert.deepEqual(facts(day(['upcoming', 'upcoming', 'upcoming', 'upcoming']), true).now.map((l) => l.k), ['Dancing']);
  assert.deepEqual(facts(day(['done', 'live', 'upcoming', 'upcoming']), false).now.map((l) => l.k), ['Dancing']);
});

test('between two parts nothing is on; when every part has run nothing is on and nothing is next', () => {
  const between = facts(day(['done', 'done', 'upcoming', 'upcoming']), true);
  assert.deepEqual([between.now, between.next.map((l) => l.k)], [[], ['Roses']]);
  const over = facts(day(['done', 'done', 'skipped', 'done']), true);
  assert.deepEqual([over.now, over.next, over.then], [[], [], []]);
});

test('a moment that runs leads to its chapter', () => {
  const f = facts([part('Party', '18:00', 'done'), part('Cake', '18:30', 'live', { parent_block_id: 'Party' })] as unknown as ReturnType<typeof day>, true);
  assert.deepEqual([f.now[0]!.k, f.now[0]!.chapterId], ['Cake', 'Party']);
});

test('the banner says the started part, the delay and what is next', () => {
  const line = (blocks: ReturnType<typeof day>) =>
    banner.dayOfBannerLine({ blocks, position: banner.locatePosition(blocks, nowMs + 8 * 3_600_000), now: nowMs + 8 * 3_600_000, started: draw(blocks) });
  assert.match(line(day(['done', 'live', 'upcoming', 'upcoming']))!, /^Right now: Dinner · .*behind.* · Up next: Roses$/);
  assert.equal(line(day(['done', 'done', 'upcoming', 'upcoming'])), 'Between moments · Up next: Roses');
  assert.equal(line(day(['done', 'done', 'done', 'done'])), 'Every moment is done.');
});

test('Happening now and Up next draw the same', () => {
  const html = (blocks: ReturnType<typeof day>) => {
    const started = draw(blocks);
    return [
      renderToStaticMarkup(React.createElement(WhatsHappeningCard, { blocks, started })),
      renderToStaticMarkup(React.createElement(LiveScheduleCard, { eventId: 'e1', blocks, started })),
    ];
  };
  const [now, next] = html(day(['done', 'live', 'upcoming', 'upcoming']));
  assert.match(now!, />Dinner</);
  assert.match(now!, /started 6:11 PM/);
  assert.match(now!, /Up next: Roses/);
  assert.doesNotMatch(next!, />Dinner<|>Arrival</);
  assert.ok(next!.indexOf('>Roses<') > 0 && next!.indexOf('>Dancing<') > next!.indexOf('>Roses<'));
  const [done, left] = html(day(['done', 'done', 'done', 'done']));
  assert.match(done!, /Every moment is done\./);
  assert.match(left!, /Nothing else queued/);
});

test('a part started on another phone asks for the page again, so the figure the server drew follows: once per part', () => {
  const on = (s: Parameters<typeof day>[0]) => partOn(deriveRunOfShow(day(s) as unknown as RunOfShowBlock[]));
  const steps = [on(['upcoming', 'upcoming', 'upcoming', 'upcoming']), on(['live', 'upcoming', 'upcoming', 'upcoming']), on(['done', 'upcoming', 'upcoming', 'upcoming']), on(['done', 'live', 'upcoming', 'upcoming']), on(['done', 'done', 'done', 'done'])];
  assert.equal(new Set(steps).size, steps.length, 'each step of the day reads apart');
  const grid = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/_components/day-of-mode/grid.tsx'), 'utf8'));
  assert.match(grid, /<RestOfThePageFollows drawn=\{partOn\(deriveRunOfShow\(run\)\)\} live=\{partOn\(d\)\} \/>/);
  assert.match(grid, /if \(live === drawn \|\| asked\.current === live\) return;\s*asked\.current = live;\s*router\.refresh\(\);/);
});

test('Home hands the grid the parts with a clock, only while The Day is open, through the Schedule’s own header', () => {
  const at = (...p: string[]) => stripComments(readFileSync(join(process.cwd(), 'app', 'dashboard', '[eventId]', ...p), 'utf8'));
  assert.match(at('page.tsx'), /run=\{\s*todayReads\.theDayOpen\s*\?\s*markPartsBefore\(blocksWithAClock\(dayOfBlocks\), knownDay\)/);
  const grid = at('_components', 'day-of-mode', 'grid.tsx');
  assert.match(grid, /<RunOfShowHeader\s[^>]*initial=\{run\}\s+draw=/);
  for (const c of ['<DayOfModeBanner', '<WhatsHappeningCard', '<LiveScheduleCard']) assert.match(grid, new RegExp(`${c}[^>]*started=\\{started\\}`), c);
});
