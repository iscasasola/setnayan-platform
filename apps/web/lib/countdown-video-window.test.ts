/**
 * GUARD — WHEN THE EVENT ULTRA COUNTDOWN VIDEO IS OPEN, AND THE PHOTO LIST'S RULES (owner, planning session 7 Dec 2026):
 *
 *   1 · it opens ONE CALENDAR MONTH before the event date (clamped to the shorter month), Manila's today, and follows
 *       the date when it moves — no stored deadline;
 *   2 · only a real DAY counts (`event_date_precision = 'day'`); a month or a year is "no date";
 *   3 · the file is kept until the event's LAST day ends (`event_end_date` when later — the builder's call), never on a
 *       guess;
 *   4 · photos: date taken, oldest first, undated after; never twice; never past 60; the couple's own order is kept once
 *       they drag; only this event's photos are allowed;
 *   5 · the save's body is checked field by field — a malformed or oversized list is refused, not trimmed.
 *
 * Each property was sabotaged once and seen red before this shipped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countdownVideoFileExpired,
  countdownVideoLastDay,
  countdownVideoOpensOn,
  countdownVideoWindow,
} from './countdown-video-window';
import {
  addCountdownPhotos,
  cleanCountdownPhotos,
  countdownRefAllowed,
  moveCountdownPhoto,
  prefillCountdownPhotos,
  sortByTakenAt,
  type CountdownPhoto,
} from './countdown-video-photos';
import { COUNTDOWN_PHOTOS_ASKED } from './countdown-video';

const EV = '11111111-2222-3333-4444-555555555555';
const media = (key: string) => `r2://setnayan-media/${key}`;

test('1 · it opens one calendar month before the date, clamped to the shorter month', () => {
  assert.equal(countdownVideoOpensOn('2027-06-20'), '2027-05-20');
  assert.equal(countdownVideoOpensOn('2027-01-15'), '2026-12-15');
  assert.equal(countdownVideoOpensOn('2027-03-31'), '2027-02-28');
  assert.equal(countdownVideoOpensOn('2028-03-30'), '2028-02-29', 'a leap February is not clamped to the 28th');
  assert.equal(countdownVideoOpensOn('2027-05-31'), '2027-04-30');
  assert.equal(countdownVideoOpensOn(null), null);
  assert.equal(countdownVideoOpensOn('soon'), null);
});

test('1 · the window follows today and the date: not yet · open · ended', () => {
  const at = (today: string, eventDate = '2027-06-20') =>
    countdownVideoWindow({ eventDate, precision: 'day', today }).state;
  assert.equal(at('2027-05-19'), 'not-yet');
  assert.equal(at('2027-05-20'), 'open', 'the opening day itself is open');
  assert.equal(at('2027-06-20'), 'open', 'the event day itself is open');
  assert.equal(at('2027-06-21'), 'ended');
  // The date moves → both lines move with it, nothing stored.
  assert.equal(at('2027-06-21', '2027-07-04'), 'open');
  assert.equal(at('2027-06-01', '2027-07-04'), 'not-yet');
  const w = countdownVideoWindow({ eventDate: '2027-06-20', precision: 'day', today: '2027-01-01' });
  assert.deepEqual(w, { state: 'not-yet', opensOn: '2027-05-20', lastDay: '2027-06-20' });
});

test('2 · only a real day counts — a month or a year is "no date"', () => {
  for (const precision of ['month', 'year', null, undefined]) {
    assert.equal(countdownVideoWindow({ eventDate: '2027-06-01', precision, today: '2027-05-20' }).state, 'no-date');
  }
  assert.equal(countdownVideoWindow({ eventDate: null, precision: 'day', today: '2027-05-20' }).state, 'no-date');
});

test('3 · the file is kept until the LAST day ends; a date that is no longer a set day closes it', () => {
  assert.equal(countdownVideoLastDay('2027-06-20', '2027-06-21'), '2027-06-21');
  assert.equal(countdownVideoLastDay('2027-06-20', '2027-06-19'), '2027-06-20', 'an end before the start is not the last day');
  assert.equal(countdownVideoLastDay('2027-06-20', null), '2027-06-20');
  const exp = (today: string, precision = 'day') =>
    countdownVideoFileExpired({ eventDate: '2027-06-20', eventEndDate: '2027-06-21', precision, today });
  assert.equal(exp('2027-06-21'), false, 'a two-day event loses its file after day one');
  assert.equal(exp('2027-06-22'), true);
  // Controller review of #8846 (9 Dec 2026): a date that is no longer a set day CLOSES the file — no day to keep it to.
  assert.equal(exp('2027-06-01', 'month'), true, 'a month-only date keeps a file (and its supplier link) forever');
});

const P = (ref: string, takenAt: string | null = null): CountdownPhoto => ({ ref: media(ref), takenAt });

test('4 · date taken, oldest first; undated after, in the order they came', () => {
  const sorted = sortByTakenAt([P('c'), P('b', '2020-02-01T00:00:00Z'), P('d'), P('a', '2019-01-01T00:00:00Z')]);
  assert.deepEqual(sorted.map((p) => p.ref), ['a', 'b', 'c', 'd'].map(media));
});

test('4 · never twice, never past 60, and the couple’s own order is kept once they drag', () => {
  const list = [P('x', '2021-01-01T00:00:00Z')];
  const added = addCountdownPhotos(list, [P('x'), P('w', '2020-01-01T00:00:00Z')], false);
  assert.deepEqual(added.map((p) => p.ref), ['w', 'x'].map(media), 'sorted in by date, the repeat dropped');
  const kept = addCountdownPhotos(list, [P('w', '2020-01-01T00:00:00Z')], true);
  assert.deepEqual(kept.map((p) => p.ref), ['x', 'w'].map(media), 'a hand-ordered list was re-sorted');
  const full = Array.from({ length: COUNTDOWN_PHOTOS_ASKED }, (_, i) => P(`f${i}`));
  assert.equal(addCountdownPhotos(full, [P('one-more')], false).length, COUNTDOWN_PHOTOS_ASKED);
  assert.deepEqual(moveCountdownPhoto([P('a'), P('b'), P('c')], 0, 2).map((p) => p.ref), ['b', 'c', 'a'].map(media));
  assert.deepEqual(moveCountdownPhoto([P('a'), P('b')], 0, 5).map((p) => p.ref), ['a', 'b'].map(media));
});

test('4 · only this event’s photos: its Papic library, its Story gallery, or a photo its Hub already shows', () => {
  const hub = [media('events/other/hub.jpg')];
  assert.ok(countdownRefAllowed(media(`papic/event-${EV}/seat-s1/countdown/a.jpg`), EV, []), 'a countdown upload (the Papic library)');
  assert.ok(countdownRefAllowed(media(`papic/event-${EV}/seat-s1/b.jpg`), EV, []), 'any photo in this event’s Papic library');
  assert.ok(!countdownRefAllowed(media(`events/${EV}/countdown-photos/a.jpg`), EV, []), 'the retired countdown-only folder');
  assert.ok(!countdownRefAllowed(media('papic/event-someone-else/seat-s1/countdown/a.jpg'), EV, []), 'another event’s library');
  assert.ok(countdownRefAllowed(media(`editorial/${EV}/gallery/b.jpg`), EV, []));
  assert.ok(countdownRefAllowed(hub[0]!, EV, hub));
  assert.ok(!countdownRefAllowed(media('papic/event-someone-else/seat-s1/a.jpg'), EV, []));
  assert.ok(!countdownRefAllowed(media(`papic/event-${EV}/../../x.jpg`), EV, []));
  assert.ok(!countdownRefAllowed(`r2://setnayan-thread-files/papic/event-${EV}/seat-s1/a.jpg`, EV, []), 'a private file reached the canvas');
  assert.ok(!countdownRefAllowed('https://example.com/a.jpg', EV, []));
  const cleaned = cleanCountdownPhotos(
    [{ ref: media(`papic/event-${EV}/seat-s1/countdown/a.jpg`), takenAt: 'nonsense' }, { ref: media('stranger.jpg') }, 'x', null],
    EV,
    [],
  );
  assert.deepEqual(cleaned, [{ ref: media(`papic/event-${EV}/seat-s1/countdown/a.jpg`), takenAt: null }]);
  assert.deepEqual(cleanCountdownPhotos('not a list', EV, []), []);
});

test('4 · the first grid is the Hub’s photos, then the Story gallery’s — no repeats, media only, at most 60', () => {
  const pre = prefillCountdownPhotos([media('h1'), media('h2'), 'https://x/y.jpg'], [media('h2'), media('g1')]);
  assert.deepEqual(pre.map((p) => p.ref), ['h1', 'h2', 'g1'].map(media));
  assert.ok(pre.every((p) => p.takenAt === null));
  const many = Array.from({ length: 80 }, (_, i) => media(`m${i}`));
  assert.equal(prefillCountdownPhotos(many, []).length, COUNTDOWN_PHOTOS_ASKED);
});

test('5 · the save’s body is checked field by field — refused, never trimmed', async () => {
  const { parseCountdownSetup } = await import('./countdown-video-photos');
  const ok = parseCountdownSetup({
    photos: [{ ref: media('a'), takenAt: '2020-01-01T00:00:00Z' }, { ref: media('b') }],
    orderedByHand: true,
    caption: '  Ready   na  ',
    shape: '4:3',
  });
  assert.ok(ok);
  assert.deepEqual(ok.photos, [
    { ref: media('a'), takenAt: '2020-01-01T00:00:00.000Z' },
    { ref: media('b'), takenAt: null },
  ]);
  assert.equal(ok.caption, 'Ready na');
  assert.equal(ok.captionTooLong, false);
  assert.equal(ok.orderedByHand, true);
  assert.equal(parseCountdownSetup({ photos: [], shape: '16:9', caption: '' })?.caption, null, 'an empty line was given words');
  const tooMany = Array.from({ length: COUNTDOWN_PHOTOS_ASKED + 1 }, (_, i) => ({ ref: media(`p${i}`) }));
  assert.equal(parseCountdownSetup({ photos: tooMany, shape: '16:9' }), null, 'a list past 60 was trimmed, not refused');
  assert.equal(parseCountdownSetup({ photos: [{ ref: media('a') }, { ref: media('a') }], shape: '16:9' }), null);
  assert.equal(parseCountdownSetup({ photos: [{ ref: 7 }], shape: '16:9' }), null);
  assert.equal(parseCountdownSetup({ photos: [] }), null, 'a missing shape passed');
  assert.equal(parseCountdownSetup(null), null);
  assert.equal(parseCountdownSetup({ photos: [], shape: '16:9', caption: 'x'.repeat(41) })?.captionTooLong, true);
});
