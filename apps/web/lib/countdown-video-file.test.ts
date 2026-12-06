/**
 * GUARD — THE COUNTDOWN VIDEO'S FINISHED FILE (owner, planning session 7 Dec 2026, every rule final):
 *
 *   1 · the upload door only takes a key it could have minted: this event's own folder, a fresh UUID, `.mp4` — never
 *       another event's folder, never a path that climbs out;
 *   2 · the file is kept only until the event's last day ends (Manila) and follows the date: the sweep deletes the day
 *       after, never before, and never on a date that is not a real day;
 *   3 · the "download your copy" reminder goes once, from the day before the last day through that day;
 *   4 · only the lights-and-sounds booking is offered the send, by either spelling the data carries.
 *
 * Each property was sabotaged once and seen red before this shipped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countdownDownloadPath,
  countdownReminderDue,
  countdownVideoFilename,
  countdownVideoKey,
  isCountdownVideoKey,
  isLightsAndSoundBooking,
  planCountdownSweep,
  type CountdownHeldFile,
} from './countdown-video-file';

const EVENT = '11111111-2222-4333-8444-555555555555';
const OTHER = '99999999-2222-4333-8444-555555555555';
const UPLOAD = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

test('1 · the upload door takes only a key it could have minted for this event', () => {
  const key = countdownVideoKey(EVENT, UPLOAD);
  assert.equal(key, `events/${EVENT}/countdown-video/${UPLOAD}.mp4`);
  assert.equal(isCountdownVideoKey(key, EVENT), true);
  assert.equal(isCountdownVideoKey(key, OTHER), false, "another event's file");
  assert.equal(isCountdownVideoKey(`events/${EVENT}/countdown-video/../../${OTHER}/x.mp4`, EVENT), false, 'a climb');
  assert.equal(isCountdownVideoKey(`events/${EVENT}/countdown-video/${UPLOAD}.webm`, EVENT), false, 'not an MP4');
  assert.equal(isCountdownVideoKey(`events/${EVENT}/countdown-video/not-a-uuid.mp4`, EVENT), false, 'not minted');
  assert.equal(isCountdownVideoKey(`events/${EVENT}/countdown-photos/${UPLOAD}.mp4`, EVENT), false, 'the photos folder');
  assert.equal(isCountdownVideoKey(null, EVENT), false);
  assert.equal(isCountdownVideoKey(key, 'not-an-event'), false);
  assert.equal(countdownDownloadPath(EVENT), `/api/countdown-video/${EVENT}`);
  assert.equal(countdownVideoFilename('16:9'), 'countdown-video-16x9.mp4');
  assert.equal(countdownVideoFilename(null), 'countdown-video.mp4');
});

const held = (over: Partial<CountdownHeldFile> = {}): CountdownHeldFile => ({
  event_id: EVENT,
  video_r2_key: countdownVideoKey(EVENT, UPLOAD),
  reminder_sent_at: null,
  event_date: '2026-12-20',
  event_end_date: null,
  event_date_precision: 'day',
  ...over,
});

test('2 · the sweep deletes the day after the last day — never on it, never on a guessed date', () => {
  const on = planCountdownSweep([held()], '2026-12-20');
  assert.equal(on.remove.length, 0, 'the event day itself keeps the file');
  const after = planCountdownSweep([held()], '2026-12-21');
  assert.equal(after.remove.length, 1, 'the day after deletes it');
  assert.equal(after.remind.length, 0, 'and never reminds about a file that is going');

  // A two-day event: the file is kept through the LAST day.
  const twoDay = held({ event_end_date: '2026-12-21' });
  assert.equal(planCountdownSweep([twoDay], '2026-12-21').remove.length, 0);
  assert.equal(planCountdownSweep([twoDay], '2026-12-22').remove.length, 1);

  // The date moved later: the file follows it.
  assert.equal(planCountdownSweep([held({ event_date: '2027-01-10' })], '2026-12-21').remove.length, 0);

  // Not a real day (a month only): nothing is deleted on a guess.
  assert.equal(planCountdownSweep([held({ event_date_precision: 'month' })], '2027-06-01').remove.length, 0);
  assert.equal(planCountdownSweep([held({ event_date: null })], '2027-06-01').remove.length, 0);

  // A key this event could not have minted is never handed to the delete.
  assert.equal(planCountdownSweep([held({ video_r2_key: `events/${OTHER}/countdown-video/${UPLOAD}.mp4` })], '2026-12-21').remove.length, 0);
});

test('3 · the reminder goes once, from the day before the last day through that day', () => {
  assert.equal(countdownReminderDue({ lastDay: '2026-12-20', today: '2026-12-18', alreadySent: false }), false);
  assert.equal(countdownReminderDue({ lastDay: '2026-12-20', today: '2026-12-19', alreadySent: false }), true);
  assert.equal(countdownReminderDue({ lastDay: '2026-12-20', today: '2026-12-20', alreadySent: false }), true);
  assert.equal(countdownReminderDue({ lastDay: '2026-12-20', today: '2026-12-21', alreadySent: false }), false);
  assert.equal(countdownReminderDue({ lastDay: '2026-12-20', today: '2026-12-19', alreadySent: true }), false, 'once');
  assert.equal(countdownReminderDue({ lastDay: null, today: '2026-12-19', alreadySent: false }), false);
  // Across a month line.
  assert.equal(countdownReminderDue({ lastDay: '2027-01-01', today: '2026-12-31', alreadySent: false }), true);

  assert.equal(planCountdownSweep([held()], '2026-12-19').remind.length, 1);
  assert.equal(planCountdownSweep([held({ reminder_sent_at: '2026-12-19T01:00:00Z' })], '2026-12-19').remind.length, 0);
  assert.equal(planCountdownSweep([held()], '2026-12-10').remind.length, 0, 'not yet');
});

test('4 · only the lights-and-sounds booking is offered the send, by either spelling', () => {
  assert.equal(isLightsAndSoundBooking({ category: 'lights_and_sound' }), true);
  assert.equal(isLightsAndSoundBooking({ category_key: 'lights_sound' }), true);
  assert.equal(isLightsAndSoundBooking({ category: 'photographer', category_key: 'photo' }), false);
  assert.equal(isLightsAndSoundBooking({ category: null, category_key: null }), false);
});
