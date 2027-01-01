import test from 'node:test';
import assert from 'node:assert/strict';
import { byProgramOrder, deriveRunOfShow, pickTriggerNowNext, type RunOfShowBlock } from './run-of-show';

/** The part a button names is the part `advance_schedule_block` starts: by time, a chapter before its moments, then
 * the number, then id. */
const part = (block_id: string, start: string, sort_order: number | null, run_state: RunOfShowBlock['run_state'] = 'upcoming', parent_block_id: string | null | undefined = null): RunOfShowBlock => ({
  block_id, label: block_id, start_at: `2027-03-01T${start}:00Z`, end_at: null, location: null, run_state, actual_start_at: null, sort_order, parent_block_id,
});

test('time comes first, whatever number a moved part kept', () => {
  const parts = [part('a', '15:00', 10, 'live'), part('dinner', '18:00', 20), part('photos', '16:00', 30)];
  assert.equal(deriveRunOfShow(parts).next?.label, 'photos');
  assert.equal(pickTriggerNowNext(parts)?.next?.label, 'photos');
});

test('two chapters at the same time run by their number; a chapter comes before its moment, whose number is its own', () => {
  const parts = [part('z-chapter', '19:00', 40), part('a-chapter', '19:00', 41), part('a-moment', '19:00', 5, 'upcoming', 'z-chapter')];
  assert.deepEqual([...parts].reverse().sort(byProgramOrder).map((p) => p.block_id), ['z-chapter', 'a-chapter', 'a-moment']);
  assert.ok(byProgramOrder(part('a', '19:00', 40), part('b', '19:00', 40)) < 0);
});

test('a field that was not read leaves the read’s order as it is', () => {
  assert.equal(deriveRunOfShow([part('z', '19:00', null), part('a', '19:00', null)]).next?.label, 'z');
  const unread = { ...part('z', '19:00', 9), parent_block_id: undefined };
  assert.equal(deriveRunOfShow([unread, part('a', '19:00', 1)]).next?.label, 'z');
});
