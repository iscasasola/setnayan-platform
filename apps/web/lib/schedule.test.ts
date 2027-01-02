/**
 * Unit suite for the schedule seed engine — specifically the overlay-aware
 * Tea-ceremony (敬茶) injection for Chinese / Chinese-overlay weddings.
 *
 * The whole point: a couple expresses a Chinese wedding EITHER as the primary
 * rite (`ceremony_type='chinese'`) OR — far more common for Tsinoy couples — as
 * a church/civil PRIMARY plus `secondary_ceremony_type='chinese'`. The seed used
 * to see only the primary column, so the overlay case never got a tea beat.
 * These tests pin both paths AND assert non-Chinese seeds are unchanged.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildScheduleSeed,
  selectSchedulePreviewBlocks,
  type SeedCeremonyType,
  type ScheduleBlockRow,
} from './schedule';
import { chaptersStillToRun } from './run-of-show';

const TEA = 'Tea ceremony (敬茶)';
const EVENT_DATE = '2026-12-12';
const DUMMY_PARENTS = { ceremony: 'ceremony-uuid', reception: 'reception-uuid' };

/** Labels of the ceremony-parent children for a given seed call. */
function ceremonyPartLabels(
  ceremonyType: SeedCeremonyType | null,
  overlay?: { ceremony_type?: string | null; secondary_ceremony_type?: string | null } | null,
): string[] {
  const seed = buildScheduleSeed(ceremonyType, EVENT_DATE, overlay);
  return seed
    .buildChildren(DUMMY_PARENTS)
    .filter((c) => c.parent_key === 'ceremony')
    .map((c) => c.label);
}

test('buildScheduleSeed: chinese PRIMARY rite includes a Tea-ceremony beat', () => {
  const labels = ceremonyPartLabels('chinese', {
    ceremony_type: 'chinese',
    secondary_ceremony_type: null,
  });
  assert.ok(labels.includes(TEA), `chinese primary spine should contain "${TEA}"`);
});

test('buildScheduleSeed: catholic PRIMARY + chinese SECONDARY (overlay) injects the Tea beat', () => {
  const labels = ceremonyPartLabels('catholic', {
    ceremony_type: 'catholic',
    secondary_ceremony_type: 'chinese',
  });
  assert.ok(labels.includes(TEA), `overlay should inject "${TEA}" into the Catholic spine`);
  // The Catholic spine must remain intact — the tea beat is ADDED, not a swap.
  assert.ok(labels.includes('Homily'), 'Catholic liturgy parts must be preserved');
  assert.ok(labels.includes('Vows + ring exchange'), 'Catholic vows must be preserved');
  // Injected right after the vows/ring exchange.
  assert.equal(labels[labels.indexOf('Vows + ring exchange') + 1], TEA);
});

test('buildScheduleSeed: civil PRIMARY + chinese SECONDARY (overlay) injects the Tea beat', () => {
  const labels = ceremonyPartLabels('civil', {
    ceremony_type: 'civil',
    secondary_ceremony_type: 'chinese',
  });
  assert.ok(labels.includes(TEA), `overlay should inject "${TEA}" into the civil spine`);
  assert.ok(labels.includes('Welcome by judge or registrar'), 'civil spine must be preserved');
});

test('buildScheduleSeed: chinese-overlay never DOUBLE-adds the tea beat', () => {
  const labels = ceremonyPartLabels('catholic', {
    ceremony_type: 'catholic',
    secondary_ceremony_type: 'chinese',
  });
  assert.equal(
    labels.filter((l) => l === TEA).length,
    1,
    'exactly one tea beat in the overlay spine',
  );
});

test('buildScheduleSeed: chinese PRIMARY spine never double-adds the tea beat (overlay self-match)', () => {
  // ceremony_type='chinese' makes both isChineseWedding && (NOT isChineseOverlay),
  // so the injection branch must be skipped and the spine keeps its single beat.
  const labels = ceremonyPartLabels('chinese', {
    ceremony_type: 'chinese',
    secondary_ceremony_type: null,
  });
  assert.equal(labels.filter((l) => l === TEA).length, 1, 'exactly one tea beat, no double-add');
});

test('buildScheduleSeed: non-Chinese seed is unchanged (no tea beat, byte-identical to 2-arg call)', () => {
  // No overlay arg — must reproduce the pre-overlay behaviour exactly.
  const labelsNoOverlay = ceremonyPartLabels('catholic');
  assert.ok(!labelsNoOverlay.includes(TEA), 'plain Catholic seed must NOT contain a tea beat');

  // A non-Chinese overlay (e.g. muslim secondary) must also leave the spine alone.
  const labelsMuslimSecondary = ceremonyPartLabels('catholic', {
    ceremony_type: 'catholic',
    secondary_ceremony_type: 'muslim',
  });
  assert.deepEqual(
    labelsMuslimSecondary,
    labelsNoOverlay,
    'non-Chinese overlay must not alter the ceremony parts',
  );

  // The 3-arg call with a null overlay must be byte-identical to the 2-arg call.
  const seed2 = buildScheduleSeed('catholic', EVENT_DATE);
  const seed3 = buildScheduleSeed('catholic', EVENT_DATE, null);
  assert.deepEqual(
    seed3.buildChildren(DUMMY_PARENTS),
    seed2.buildChildren(DUMMY_PARENTS),
    'null overlay must be byte-identical to omitting the overlay arg',
  );
  assert.deepEqual(seed3.topLevel, seed2.topLevel, 'top-level rows must match too');
});

// ── selectSchedulePreviewBlocks — the Overview Schedule section ──────────────
// Pins the four behaviours the card leans on: empty state, upcoming-first,
// past-fallback (never empty while data exists), top-level filtering + the
// "N more" count.

const NOW = new Date('2026-07-10T00:00:00.000Z');

function blk(over: Partial<ScheduleBlockRow>): ScheduleBlockRow {
  return {
    block_id: over.block_id ?? `b-${Math.random()}`,
    public_id: 'S89S-0000000000',
    event_id: 'e-1',
    label: 'Block',
    block_type: 'custom',
    start_at: '2026-12-12T07:00:00.000Z',
    end_at: null,
    location: null,
    notes: null,
    is_public: false,
    sort_order: 0,
    parent_block_id: null,
    created_at: '2026-07-01T00:00:00.000Z',
    run_state: 'upcoming',
    actual_start_at: null,
    actual_end_at: null,
    ...over,
  };
}

test('selectSchedulePreviewBlocks: no blocks → empty state', () => {
  const sel = selectSchedulePreviewBlocks([], NOW);
  assert.equal(sel.isEmpty, true);
  assert.equal(sel.display.length, 0);
  assert.equal(sel.moreCount, 0);
});

test('selectSchedulePreviewBlocks: prefers upcoming, caps at 4, counts the rest', () => {
  const blocks = [
    blk({ block_id: 'past', start_at: '2026-01-01T00:00:00.000Z' }),
    blk({ block_id: 'u1', start_at: '2026-12-12T07:00:00.000Z' }),
    blk({ block_id: 'u2', start_at: '2026-12-12T08:00:00.000Z' }),
    blk({ block_id: 'u3', start_at: '2026-12-12T09:00:00.000Z' }),
    blk({ block_id: 'u4', start_at: '2026-12-12T10:00:00.000Z' }),
    blk({ block_id: 'u5', start_at: '2026-12-12T11:00:00.000Z' }),
  ];
  const sel = selectSchedulePreviewBlocks(blocks, NOW);
  assert.equal(sel.isEmpty, false);
  assert.deepEqual(
    sel.display.map((b) => b.block_id),
    ['u1', 'u2', 'u3', 'u4'],
    'shows only upcoming blocks (past excluded), capped at 4',
  );
  // 6 top-level total − 4 shown = 2 more (the past block + u5).
  assert.equal(sel.moreCount, 2);
});

test('selectSchedulePreviewBlocks: all past → falls back to earliest, never empty', () => {
  const blocks = [
    blk({ block_id: 'p1', start_at: '2025-01-01T00:00:00.000Z' }),
    blk({ block_id: 'p2', start_at: '2025-02-01T00:00:00.000Z' }),
  ];
  const sel = selectSchedulePreviewBlocks(blocks, NOW);
  assert.equal(sel.isEmpty, false);
  assert.deepEqual(sel.display.map((b) => b.block_id), ['p1', 'p2']);
  assert.equal(sel.moreCount, 0);
});

test('selectSchedulePreviewBlocks: once a part was started, the chapters that run or are still to come', () => {
  const at = (h: string) => `2026-12-12T${h}:00.000Z`;
  const late = new Date('2026-12-12T13:00:00.000Z'); // 9 PM at the venue: by the clock only the party is ahead.
  const day = (over: Partial<Record<'cer' | 'toast' | 'rec' | 'party', ScheduleBlockRow['run_state']>>) => [
    blk({ block_id: 'cer', start_at: at('14:00'), run_state: over.cer ?? 'upcoming' }),
    blk({ block_id: 'rec', start_at: at('18:00'), run_state: over.rec ?? 'upcoming' }),
    blk({ block_id: 'toast', parent_block_id: 'rec', start_at: at('18:30'), run_state: over.toast ?? 'upcoming' }),
    blk({ block_id: 'party', start_at: at('22:00'), run_state: over.party ?? 'upcoming' }),
  ];
  const shown = (rows: ScheduleBlockRow[]) => selectSchedulePreviewBlocks(rows, late, chaptersStillToRun(rows)).display.map((b) => b.block_id);
  assert.deepEqual(shown(day({})), ['party'], 'nothing started: the clock decides');
  assert.deepEqual(shown(day({ cer: 'live' })), ['cer', 'rec', 'party']);
  assert.deepEqual(shown(day({ cer: 'done', rec: 'upcoming', toast: 'live' })), ['rec', 'party'], 'a moment that runs keeps its chapter');
  assert.deepEqual(shown(day({ cer: 'done' })), ['rec', 'party'], 'between two parts');
  const last = day({ cer: 'done', rec: 'done', toast: 'done', party: 'done' });
  const over = selectSchedulePreviewBlocks(last, late, chaptersStillToRun(last));
  assert.equal(over.allDone, true, 'every part has run: none is "next"');
  assert.equal(selectSchedulePreviewBlocks(day({}), new Date('2026-12-13T13:00:00.000Z'), null).allDone, false, 'the clock alone never says so');
});

test('selectSchedulePreviewBlocks: nested child blocks are excluded', () => {
  const blocks = [
    blk({ block_id: 'top', start_at: '2026-12-12T07:00:00.000Z' }),
    blk({ block_id: 'child', parent_block_id: 'top', start_at: '2026-12-12T07:15:00.000Z' }),
  ];
  const sel = selectSchedulePreviewBlocks(blocks, NOW);
  assert.deepEqual(sel.display.map((b) => b.block_id), ['top']);
  assert.equal(sel.moreCount, 0);
  assert.equal(sel.isEmpty, false);
});
