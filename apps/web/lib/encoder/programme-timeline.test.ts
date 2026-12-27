import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AUDIO_QUANTUM_FRAMES, AUDIO_SAMPLE_RATE } from './audio-clock';
import { IDLE_EVERY_MS, MAX_FILL_MS, REJOIN_MS, STALL_MS, createProgrammeTimeline } from './programme-timeline';

const Q = AUDIO_QUANTUM_FRAMES;
const ms = (frames: number) => (frames * 1000) / AUDIO_SAMPLE_RATE;
const LOUD = new Float32Array(2 * Q).fill(0.5);

/** A page and its worker: the wall clock, a timer every 20 ms, and an audio thread that can stand still or come late. */
function show() {
  let now = 1_000;
  let position = 0;
  let audioFrame = 5_000 * Q; // the thread was running long before the show
  let owed = 0;
  let held: number[] | null = null;
  const written: { loud: boolean; at: number }[] = [];
  const skipped: number[] = [];
  const line = createProgrammeTimeline({
    startedAtMs: now,
    write: (planar, to) => {
      assert.equal(to, position + Q, 'one quantum after the other, no hole and no step back');
      position = to;
      written.push({ loud: planar[0] !== 0, at: to - Q });
    },
    skip: (packets, to) => {
      assert.equal(to, position + packets * 1024);
      position = to;
      skipped.push(packets);
    },
  });
  const pass = (forMs: number, sound: boolean, timer = true, speed = 1) => {
    for (let t = 0; t < forMs; t += IDLE_EVERY_MS) {
      now += IDLE_EVERY_MS;
      if (sound) {
        owed += (speed * IDLE_EVERY_MS * AUDIO_SAMPLE_RATE) / 1000;
        while (owed >= Q) {
          owed -= Q;
          if (held) held.push(audioFrame);
          else line.quantum(audioFrame, LOUD, now);
          audioFrame += Q;
        }
      }
      if (timer) line.idle(now);
    }
  };
  return {
    line,
    pass,
    written,
    skipped,
    position: () => position,
    elapsed: () => now - 1_000,
    hold: () => (held = []),
    /** Hands over what waited, or the first part of it. */
    release: (part = 1) => {
      const waiting = (held ?? []).splice(0, Math.ceil((held ?? []).length * part));
      if (!held?.length) held = null;
      for (const f of waiting) line.quantum(f, LOUD, now);
    },
    /** The worker takes the sound in order, but slower than it comes: the rest waits. */
    trickle: (forMs: number, speed: number) => {
      held ??= [];
      let take = 0;
      for (let t = 0; t < forMs; t += IDLE_EVERY_MS) {
        pass(IDLE_EVERY_MS, true, false);
        take += (speed * IDLE_EVERY_MS * AUDIO_SAMPLE_RATE) / 1000 / Q;
        for (; take >= 1; take -= 1) line.quantum(held.shift()!, LOUD, now);
        line.idle(now);
      }
    },
    sleep: (forMs: number) => (now += forMs),
  };
}

test('with sound, every quantum is written once and nothing is added', () => {
  const s = show();
  s.pass(60_000, true);
  assert.ok(s.written.every((w) => w.loud));
  assert.ok(Math.abs(ms(s.position()) - 60_000) < 5);
  assert.equal(s.line.filledMs(), 0);
  assert.equal(s.line.soundArrives(), true);
});

test('no sound at all: silence carries the show at the speed of the wall clock', () => {
  const s = show();
  s.pass(STALL_MS - IDLE_EVERY_MS, false);
  assert.equal(s.position(), 0);
  s.pass(10_000, false);
  assert.ok(Math.abs(ms(s.position()) - s.elapsed()) < 5, `${ms(s.position())} of ${s.elapsed()}`);
  assert.ok(s.written.every((w) => !w.loud));
  assert.equal(s.line.soundArrives(), false);
});

test('the sound joins after a press, and the timeline neither jumps nor stops', () => {
  const s = show();
  s.pass(5_000, false);
  s.pass(5_000, true);
  assert.ok(Math.abs(ms(s.position()) - s.elapsed()) < 40);
  assert.ok(s.written.at(-1)!.loud);
  assert.equal(s.line.soundArrives(), true);
});

test('a sound that stood still for a while comes back at the place the show has reached', () => {
  const s = show();
  s.pass(3_000, true);
  s.pass(2_000, false);
  s.pass(REJOIN_MS + 100, true);
  const loudFrom = s.written.length;
  s.pass(5_000, true);
  assert.ok(s.written.slice(loudFrom).every((w) => w.loud));
  assert.ok(Math.abs(ms(s.position()) - s.elapsed()) < 60);
});

test('sound that waited behind a busy worker is written where it belongs, without silence in its place', () => {
  const s = show();
  s.pass(3_000, true);
  s.hold();
  s.pass(1_500, true, false); // the worker did nothing at all, its timer included
  s.line.idle(1_000 + s.elapsed());
  s.release();
  s.pass(3_000, true);
  assert.equal(s.line.filledMs(), 0);
  assert.ok(s.written.every((w) => w.loud));
});

test('a burst that comes after silence was already written overtakes it within the burst', () => {
  const s = show();
  s.pass(3_000, true);
  s.hold();
  s.pass(800, true);
  const filled = s.line.filledMs();
  assert.ok(filled > 0);
  s.release();
  s.pass(3_000, true);
  assert.ok(s.line.filledMs() - filled < 5, 'no more silence once it caught up');
  assert.ok(Math.abs(ms(s.position()) - s.elapsed()) < 40);
});

test('a laptop that slept is stepped over, not filled', () => {
  const s = show();
  s.pass(1_000, true);
  const before = s.written.length;
  s.sleep(600_000);
  s.pass(1_000, false);
  assert.equal(s.skipped.length, 1);
  assert.ok(ms(s.written.slice(before).length * Q) < MAX_FILL_MS);
  assert.ok(Math.abs(ms(s.position()) - s.elapsed()) < 5);
});

test('a computer whose sound loses time: the show stays with the event, and the time is counted', () => {
  for (const speed of [0.3, 0.75, 0.97]) {
    const s = show();
    s.pass(5_000, true);
    s.pass(60_000, true, true, speed);
    assert.ok(Math.abs(ms(s.position()) - s.elapsed()) < 1_000, `${speed}: ${ms(s.position())} of ${s.elapsed()}`);
    const lost = 60_000 * (1 - speed);
    assert.ok(Math.abs(s.line.lostMs() - lost) < 1_000, `${speed}: ${s.line.lostMs()} of ${lost}`);
    s.pass(10_000, true);
    const loud = s.written.length;
    s.pass(5_000, true);
    assert.ok(s.written.slice(loud).every((w) => w.loud), 'the sound is whole again');
  }
});

test('four hours: the audio thread is the clock while it runs, however far the wall clock is off', () => {
  let position = 0;
  const line = createProgrammeTimeline({ startedAtMs: 0, write: (_, to) => (position = to), skip: () => assert.fail() });
  const quanta = (4 * 3_600 * AUDIO_SAMPLE_RATE) / Q;
  for (let i = 0; i < quanta; i += 1) {
    const wall = ms(i * Q) * 1.0002; // the laptop's clocks disagree by 200 ppm: almost three seconds in the end
    line.quantum(i * Q, LOUD, wall);
    if (i % 8 === 0) line.idle(wall);
  }
  assert.equal(position, quanta * Q);
  assert.equal(line.filledMs(), 0);
  assert.equal(line.lostMs(), 0);
});

test('several overloads in a row, their sound handed over late: the show is level with the event after each', () => {
  const s = show();
  s.pass(5_000, true);
  for (const [away, twoParts] of [[1_900, false], [2_400, true], [1_300, false], [5_000, true], [1_900, false]] as const) {
    s.hold();
    s.pass(away, true, false); // the worker gets nothing, its timer included
    s.pass(1_200, true); // the timer again, the sound still waits: silence is written up to the event
    s.release(twoParts ? 0.5 : 1);
    s.pass(60, true);
    if (twoParts) s.release();
    s.pass(2_000, true);
    assert.ok(Math.abs(ms(s.position()) - s.elapsed()) < 100, `${away}: ${ms(s.position())} of ${s.elapsed()}`);
    const from = s.written.length;
    s.pass(20_000, true);
    assert.ok(s.written.slice(from).every((w) => w.loud), 'the sound is whole again');
  }
});

test('lost time counted, then its sound comes after all: it is not added behind the silence', () => {
  const s = show();
  s.pass(5_000, true);
  // A trickle keeps the sound alive while most of it waits: that is lost time, not a stop.
  s.trickle(4_000, 0.4);
  const lost = s.line.lostMs();
  assert.ok(lost > 1_000, `${lost}`);
  const before = ms(s.position()) - s.elapsed();
  s.release();
  assert.ok(ms(s.position()) - s.elapsed() < 100, `${before} then ${ms(s.position()) - s.elapsed()}`);
  s.pass(1_000, true);
  const from = s.written.length;
  s.pass(60_000, true);
  assert.ok(Math.abs(ms(s.position()) - s.elapsed()) < 100, `${ms(s.position())} of ${s.elapsed()}`);
  assert.ok(s.written.slice(from).every((w) => w.loud));
  assert.equal(s.line.lostMs(), lost, 'nothing more is counted');
});

test('sound in uneven steps on a healthy computer is never dropped', () => {
  const s = show();
  for (let i = 0; i < 200; i += 1) {
    s.hold();
    s.pass(20 * (1 + (i % 10)), true, i % 3 !== 0);
    s.release();
    s.pass(40, true);
  }
  assert.ok(s.written.every((w) => w.loud));
  assert.ok(Math.abs(ms(s.position()) - s.elapsed()) < 5);
  assert.equal(s.line.lostMs(), 0);
});
