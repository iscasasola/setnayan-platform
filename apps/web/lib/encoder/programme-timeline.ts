/**
 * The programme's one timeline, with or without sound.
 *
 * The sound is the clock (`audio-clock.ts`): its quanta come off the audio thread even when the window is covered. But the
 * sound can be away. A browser starts no sound before somebody pressed something on the page (after a reload, say), a
 * laptop can lose its sound device, and a picture that waited for that would never be sent. So when no quantum has come
 * for `STALL_MS`, silence is written up to the wall clock and the picture goes on. When the sound comes, it joins where
 * the timeline is.
 *
 * TWO REASONS FOR LATE QUANTA, told apart by time. After a busy moment in this worker they arrive in one burst, belong
 * where they were, and overtake the silence within milliseconds: until then they are dropped. After a sound that was
 * really stopped they stay behind for good: after `REJOIN_MS` the timeline takes them from where it stands.
 *
 * A SOUND THAT RUNS SLOWLY. On a computer that is too slow the audio thread itself loses time, and the show with it: ten
 * seconds of sound for fifteen of the event. YouTube would run dry. So the timeline is also held to the wall clock, up to
 * what two good clocks differ by; what is missing is written as silence and counted (`lostMs`), and the screen says it.
 *
 * THE SAME SOUND, AFTER ALL. What was written as lost can still come: an overloaded computer hands it over a second or
 * two later, in one burst. Its place is taken, so it is dropped until the show is level with the event again. Without
 * that every overload would leave the show further ahead of the clock, for good.
 *
 * Pure. The worker owns the timer that calls `idle`, and everything `write` and `skip` lead to.
 */

import { AAC_FRAME_SAMPLES, AUDIO_QUANTUM_FRAMES, AUDIO_SAMPLE_RATE } from './audio-clock';

/** No sound for this long: silence is written in its place. */
export const STALL_MS = 250;
/** Sound that has stayed behind the timeline for this long was stopped, not late. */
export const REJOIN_MS = 500;
/** A longer hole (the laptop slept) is stepped over, not filled: filling ten minutes would stop everything else. */
export const MAX_FILL_MS = 2_000;
/** Behind the wall clock by this much, for this long: time was lost. */
export const LOST_MS = 250;
export const LOST_FOR_MS = 1_000;
/** Ahead of the event by this much: sound came whose place was already taken. */
export const AHEAD_MS = 250;
/** After lost time was written as silence: its sound may still come, so less is enough. */
export const LATE_MS = 60;
/** Two healthy clocks differ by far less than one in a thousand. */
const CLOCKS_DIFFER = 0.001;
/** How often the worker calls `idle`. */
export const IDLE_EVERY_MS = 20;
/** Calls of `idle` in a row that saw no quantum: a burst waiting behind the timer is let in first. */
const QUIET_CALLS = 3;

const framesIn = (ms: number) => Math.floor((ms * AUDIO_SAMPLE_RATE) / 1000 / AUDIO_QUANTUM_FRAMES) * AUDIO_QUANTUM_FRAMES;

export type ProgrammeTimeline = {
  /** One quantum off the audio thread, with the thread's own frame count at its first sample. */
  quantum(currentFrame: number, planar: Float32Array, nowMs: number): void;
  /** Every `IDLE_EVERY_MS`. */
  idle(nowMs: number): void;
  /** Is real sound arriving (silence from a camera without a microphone counts: the graph runs)? */
  soundArrives(): boolean;
  /** Milliseconds of silence written because no sound came. */
  filledMs(): number;
  /** Milliseconds the sound fell behind the event because the computer could not keep up. */
  lostMs(): number;
};

export function createProgrammeTimeline({
  startedAtMs,
  write,
  skip,
}: {
  startedAtMs: number;
  /** One quantum on the timeline; `position` is the frame count after it. */
  write: (planar: Float32Array, position: number) => void;
  /** Step over whole sound packets without writing them. */
  skip: (packets: number, position: number) => void;
}): ProgrammeTimeline {
  let position = 0;
  /** Where the wall clock and the timeline last agreed. */
  let anchor = { at: startedAtMs, position: 0 };
  /** The audio thread's count minus ours. */
  let offset: number | null = null;
  let behindSince: number | null = null;
  let quiet = 0;
  let filled = 0;
  let lost = 0;
  /** Where the show should be: it goes with the wall clock, and follows the sound by what two good clocks differ. */
  let level = { at: startedAtMs, position: 0 };
  let lostSince: number | null = null;
  /** Silence written for lost sound that may still come. */
  let mayStillCome = 0;
  let dropping = false;

  const levelAt = (nowMs: number): number => {
    const wentBy = (Math.max(0, nowMs - level.at) * AUDIO_SAMPLE_RATE) / 1000;
    const slow = level.position + wentBy * (1 - CLOCKS_DIFFER);
    const fast = level.position + wentBy * (1 + CLOCKS_DIFFER);
    level = { at: Math.max(level.at, nowMs), position: Math.min(fast, Math.max(slow, position)) };
    return level.position;
  };

  const catchUp = (nowMs: number) => {
    const behind = levelAt(nowMs) - position;
    if (behind < framesIn(LOST_MS)) {
      lostSince = null;
      return;
    }
    lostSince ??= nowMs;
    if (nowMs - lostSince < LOST_FOR_MS) return;
    lostSince = null;
    const missing = Math.floor(behind / AUDIO_QUANTUM_FRAMES) * AUDIO_QUANTUM_FRAMES;
    lost += missing;
    mayStillCome += missing;
    fillTo(position + missing);
    if (offset !== null) offset -= missing; // the next quantum goes on from here
    anchor = { at: nowMs, position };
  };

  /** Has this quantum's place been taken, with the show ahead of the event? Once dropping, until it is level again. */
  const tooLate = (at: number, nowMs: number): boolean => {
    const ahead = at + AUDIO_QUANTUM_FRAMES - levelAt(nowMs);
    dropping = ahead > (dropping ? 0 : framesIn(mayStillCome > 0 ? LATE_MS : AHEAD_MS));
    if (dropping) mayStillCome = Math.max(0, mayStillCome - AUDIO_QUANTUM_FRAMES);
    return dropping;
  };

  const put = (planar: Float32Array) => {
    position += AUDIO_QUANTUM_FRAMES;
    write(planar, position);
  };
  const fillTo = (target: number) => {
    if (target - position > framesIn(MAX_FILL_MS)) {
      const packets = Math.floor((target - position) / AAC_FRAME_SAMPLES);
      position += packets * AAC_FRAME_SAMPLES;
      skip(packets, position);
    }
    while (position + AUDIO_QUANTUM_FRAMES <= target) {
      filled += AUDIO_QUANTUM_FRAMES;
      put(new Float32Array(2 * AUDIO_QUANTUM_FRAMES));
    }
  };

  return {
    quantum(currentFrame, planar, nowMs) {
      quiet = 0;
      if (offset === null) offset = currentFrame - position;
      let at = currentFrame - offset;
      if (at < position) {
        behindSince ??= nowMs;
        if (nowMs - behindSince < REJOIN_MS) return;
        offset = currentFrame - position;
        at = position;
      }
      behindSince = null;
      if (tooLate(at, nowMs)) {
        offset = currentFrame + AUDIO_QUANTUM_FRAMES - position; // the next one takes this one's place
        return;
      }
      if (at > position) fillTo(at);
      if (at !== position) offset = currentFrame - position;
      put(planar);
      anchor = { at: nowMs, position };
    },
    idle(nowMs) {
      quiet += 1;
      const waited = nowMs - anchor.at;
      if (waited >= STALL_MS && (quiet >= QUIET_CALLS || behindSince !== null)) fillTo(anchor.position + framesIn(waited));
      catchUp(nowMs);
    },
    soundArrives: () => offset !== null && behindSince === null && quiet < STALL_MS / IDLE_EVERY_MS,
    filledMs: () => (filled * 1000) / AUDIO_SAMPLE_RATE,
    lostMs: () => (lost * 1000) / AUDIO_SAMPLE_RATE,
  };
}
