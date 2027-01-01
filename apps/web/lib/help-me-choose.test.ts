/**
 * help-me-choose.test.ts — PR5's Help me choose (owner 2026-10-10 answer 8: "every price picked") and the sheets' pure
 * words: only days EVERY PRICED pick can take are offered; a calendar not set never removes a day; the date the
 * Suppliers page plans on is the draft's until Apply (answer 7).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { daysFreeForPricedPicks, helpMonthOf, noDayWords } from './help-me-choose';
import { buildScheduleMatrix, type MatrixDate } from './schedule-matrix';
import { dateLadder, heldDateLine, placeLadder, savedDateNote, savedDateNoteFor } from './suppliers-fact-sheets';
import type { SupabaseClient } from '@supabase/supabase-js';

const day = (dateKey: string, vendors: Array<[string, 'open' | 'booked' | 'unknown']>): MatrixDate => ({
  dateKey,
  label: dateKey,
  dow: 'Sat',
  categories: [
    {
      category: 'c',
      label: 'C',
      vendors: vendors.map(([key, state], i) => ({ key, name: key, isTopPick: i === 0, state, confirmed: false })),
      covered: true,
      topPickKept: true,
    },
  ],
  coveredCount: 1,
  totalCategories: 1,
  topPicksKept: 1,
  isBest: false,
});

test('a day one PRICED pick cannot take is not offered; an unpriced pick taken does not remove it', () => {
  const dates = [
    day('2026-12-05', [['bituin', 'booked']]),
    day('2026-12-12', [['bituin', 'open'], ['hiraya', 'booked']]),
    day('2026-12-19', [['bituin', 'unknown']]),
  ];
  const kept = daysFreeForPricedPicks(dates, new Set(['bituin'])).map((d) => d.dateKey);
  assert.deepEqual(kept, ['2026-12-12', '2026-12-19'], 'Hiraya is not priced; a calendar not set is not "not available"');
  assert.deepEqual(daysFreeForPricedPicks(dates, new Set()).map((d) => d.dateKey), dates.map((d) => d.dateKey));
});

test('the month compared: the one asked, else the date’s own, never a guess for a year', () => {
  assert.equal(helpMonthOf('2027-01', '2026-12-12', 'day'), '2027-01');
  assert.equal(helpMonthOf(null, '2026-12-12', 'day'), '2026-12');
  assert.equal(helpMonthOf(null, '2026-12-01', 'month'), '2026-12');
  assert.equal(helpMonthOf(null, '2026-01-01', 'year'), null);
  assert.equal(helpMonthOf('2027-13', null, null), null);
  assert.match(noDayWords(2), /every supplier you priced/);
});

test('the matrix reads the calendar truth when given it: refused → booked, no calendar → unknown (never open)', async () => {
  const noAdmin = {} as SupabaseClient; // the truth reader is asked instead — the blocks read must not run
  const m = await buildScheduleMatrix(
    {
      admin: noAdmin,
      eventDate: '2026-12-01',
      precision: 'month',
      picks: [
        { key: 'a', category: 'catering', name: 'A', marketplaceVendorId: 'pa', rank: 1, confirmed: false },
        { key: 'b', category: 'photographer', name: 'B', marketplaceVendorId: 'pb', rank: 1, confirmed: false },
      ],
    },
    {
      truth: async (days) => {
        assert.ok(days.includes('2026-12-05'), 'asked about the month’s Saturdays');
        return new Map([
          ['pa', { set: true, refused: new Set(['2026-12-05']) }],
          ['pb', { set: false, refused: new Set<string>() }],
        ]);
      },
    },
  );
  const dec5 = m.dates.find((d) => d.dateKey === '2026-12-05')!;
  const state = (k: string) => dec5.categories.flatMap((c) => c.vendors).find((v) => v.key === k)!.state;
  assert.equal(state('a'), 'booked');
  assert.equal(state('b'), 'unknown');
  // A blocks read that WOULD answer "no blocks" (every day open) — so only the rule can make an unread truth fail.
  const chain: unknown = new Proxy(function () {}, {
    get: (_t, k) => (k === 'then' ? (ok: (v: unknown) => void) => ok({ data: [], error: null }) : chain),
    apply: () => chain,
  });
  const openBlocks = { from: () => chain, rpc: () => chain } as unknown as SupabaseClient;
  await assert.rejects(
    buildScheduleMatrix(
      { admin: openBlocks, eventDate: '2026-12-01', precision: 'month', picks: [{ key: 'a', category: 'c', name: 'A', marketplaceVendorId: 'pa', rank: 1, confirmed: false }] },
      { truth: async () => null },
    ),
    'an unread calendar is said, never ranked as free',
  );
});

test('the ladders say what is known, and a typed place says it is for guests', () => {
  const rungs = dateLadder({ date: '2026-12-12', precision: 'day', ceremonyTime: '15:00', bookedNames: ['Seda Vertis North'], bookedDay: '2026-12-12' });
  assert.deepEqual(rungs.map((r) => r.on), [true, true, true, true]);
  assert.match(rungs[2]!.note ?? '', /held by Seda Vertis North/);
  // A DRAFTED day that is not the booking's day is not "held by" it (batch-5 walk W2: Seda holds Dec 12, the draft says Dec 19).
  const drafted = dateLadder({ date: '2026-12-19', precision: 'day', ceremonyTime: '15:00', bookedNames: ['Seda Vertis North'], bookedDay: '2026-12-12' });
  assert.equal(drafted[2]!.note ?? null, null, 'a drafted day is said to be held by a booking that holds another day');
  // No known booked day → never claimed.
  assert.equal(dateLadder({ date: '2026-12-12', precision: 'day', ceremonyTime: null, bookedNames: ['Seda Vertis North'], bookedDay: null })[2]!.note ?? null, null);
  assert.match(rungs[3]!.value, /3:00 PM ceremony/);
  assert.deepEqual(dateLadder({ date: '2026-12-01', precision: 'month', ceremonyTime: '13:30', bookedNames: [], bookedDay: null })[3], { key: 'time', on: false, label: 'Time', value: '1:30 PM ceremony, for now' });
  const month = dateLadder({ date: '2026-12-01', precision: 'month', ceremonyTime: null, bookedNames: [], bookedDay: null });
  assert.deepEqual(month.map((r) => r.on), [true, true, false, false]);
  const place = placeLadder({
    city: 'Quezon City',
    slots: [
      {
        slot: 'reception',
        label: 'Reception',
        booked: null,
        choice: {},
        typed: 'Casa Hiraya',
        address: '',
        pin: null,
        columns: { name: 'n', address: 'a', lat: 'la', lng: 'ln' },
      },
    ],
  });
  assert.equal(place[0]!.value, 'Quezon City');
  assert.match(place[1]!.note ?? '', /for guests/);
  // 🗓 The date is the event's at once (owner 2026-11-05, "it shouldn't rely on the hub") — the note never says Apply.
  assert.match(savedDateNote(0), /^Saved — this is your date now/);
  assert.match(savedDateNote(1), /Tell any supplier you added by hand yourself/);
  // 🤝 Only a shop was checked and is told; anyone added by hand hears it from the hosts (walk, 1 Jan 2027).
  const all = ['Tito Boy Band', 'Seda Vertis North'];
  assert.equal(savedDateNoteFor(all, ['Seda Vertis North'], true), 'Saved — Seda Vertis North can do this day and is told it moved. Please tell Tito Boy Band yourself.');
  assert.equal(savedDateNoteFor(all, ['Seda Vertis North'], false), 'Saved — Seda Vertis North can do this day. Please tell Tito Boy Band yourself.', 'a first day has not moved');
  assert.equal(savedDateNoteFor(['Tito Boy Band'], [], true), 'Saved — this is your date now. Please tell Tito Boy Band yourself.');
  assert.equal(savedDateNoteFor(['Seda Vertis North'], ['Seda Vertis North'], true), 'Saved — Seda Vertis North can do this day and is told it moved.');
  assert.equal(savedDateNoteFor([], [], true), savedDateNote(0));
  assert.match(heldDateLine(['Tito Boy Band'], []), /^Tito Boy Band is not on Setnayan, so tell them yourself/);
  assert.doesNotMatch(heldDateLine(['Seda Vertis North'], ['Seda Vertis North']), /tell them yourself/);
  assert.match(dateLadder({ date: '2027-08-14', precision: 'day', ceremonyTime: null, bookedNames: all, bookedShops: ['Seda Vertis North'], bookedDay: '2027-08-14' })[2]!.note!, /^held by Seda Vertis North/);
  // The time is the start of any event that is not a wedding.
  const debut = (at: string | null) => dateLadder({ date: '2027-08-07', precision: 'day', ceremonyTime: at, bookedNames: [], bookedDay: null, timeWord: 'start' })[3]!.value;
  assert.equal(debut(null), 'after the day');
  assert.equal(debut('18:00'), '6:00 PM start');
  for (const n of [0, 1, 3]) assert.doesNotMatch(savedDateNote(n), /Apply|draft/i);
});
