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
 * Pure. The worker owns the timer that calls `idle`, and everything `write` and `skip` lead to.
 */

import { AAC_FRAME_SAMPLES, AUDIO_QUANTUM_FRAMES, AUDIO_SAMPLE_RATE } from './audio-clock';

/** No sound for this long: silence is written in its place. */
export const STALL_MS = 250;
/** Sound that has stayed behind the timeline for this long was stopped, not late. */
export const REJOIN_MS = 500;
/** A longer hole (the laptop slept) is stepped over, not filled: filling ten minutes would stop everything else. */
export const MAX_FILL_MS = 2_000;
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
      if (at > position) fillTo(at);
      if (at !== position) offset = currentFrame - position;
      put(planar);
      anchor = { at: nowMs, position };
    },
    idle(nowMs) {
      quiet += 1;
      const waited = nowMs - anchor.at;
      if (waited < STALL_MS || (quiet < QUIET_CALLS && behindSince === null)) return;
      fillTo(anchor.position + framesIn(waited));
    },
    soundArrives: () => offset !== null && behindSince === null && quiet < STALL_MS / IDLE_EVERY_MS,
    filledMs: () => (filled * 1000) / AUDIO_SAMPLE_RATE,
  };
}
