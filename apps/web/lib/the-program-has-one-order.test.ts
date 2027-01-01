import test from 'node:test';
import assert from 'node:assert/strict';
import { byProgramOrder, deriveRunOfShow, pickTriggerNowNext, type RunOfShowBlock } from './run-of-show';

/** The part a button names is the part `advance_schedule_block` starts: by time, then the chapter's own number, then id. */
const part = (block_id: string, start: string, sort_order: number | null, run_state: RunOfShowBlock['run_state'] = 'upcoming'): RunOfShowBlock => ({
  block_id, label: block_id, start_at: `2027-03-01T${start}:00Z`, end_at: null, location: null, run_state, actual_start_at: null, sort_order,
});

test('time comes first, whatever number a moved part kept', () => {
  const parts = [part('a', '15:00', 10, 'live'), part('dinner', '18:00', 20), part('photos', '16:00', 30)];
  assert.equal(deriveRunOfShow(parts).next?.label, 'photos');
  assert.equal(pickTriggerNowNext(parts)?.next?.label, 'photos');
});

test('two parts at the same time run by their number, never by their id', () => {
  const parts = [part('z-chapter', '19:00', 40), part('a-moment', '19:00', 41)];
  assert.equal(deriveRunOfShow([...parts].reverse()).next?.label, 'z-chapter');
  assert.ok(byProgramOrder(part('a', '19:00', 40), part('b', '19:00', 40)) < 0);
  // Without numbers, the order they were read in stays (the read is ordered by time, then number).
  assert.equal(deriveRunOfShow([part('z', '19:00', null), part('a', '19:00', null)]).next?.label, 'z');
});
