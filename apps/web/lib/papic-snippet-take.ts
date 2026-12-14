/**
 * 🎬 A SNIPPET PRESS RECORDS, AND A CLIP IS NEVER EMPTY (owner 14 Dec 2026, on an iPhone: "When I go to Snippet and
 * press the shutter … it still takes a photo momentarily and does not shift to snippet right away", and "That
 * recording came back empty — try again").
 *
 * The rules the guest camera's clip recorder keeps (app/papic/guest/_components/papic-guest-capture.tsx). Pure, so
 * they are executed in a test.
 *
 *   · A TAP in Snippet starts a clip that runs until the next tap; only a real HOLD (`SNIPPET_HOLD_MS`) stops it on
 *     letting go. The old line was the photo shutter's 260 ms, which an ordinary, deliberate tap on an iPhone often
 *     crosses — so the tap that started the clip stopped it again as the finger lifted: before the microphone had
 *     answered (the take was dropped, nothing recorded) or a few frames after (an empty clip).
 *   · No clip is shorter than `MIN_CLIP_MS`: a stop asked for sooner waits, with the REC state kept, until the
 *     recorder has run that long (`clipStopWait`). A recorder stopped within its first frames hands back nothing on
 *     iOS Safari.
 *   · The recorder hands its data over every `CLIP_TIMESLICE_MS`, is asked for the rest before it stops, and a final
 *     slice that arrives after `stop` (an engine that fires it late) is waited for, up to `LATE_DATA_MS`.
 *   · The container is MP4 where the browser records it (iOS Safari records nothing else), else WebM.
 */

/** In Snippet, a press held at least this long is a HOLD: letting go stops the clip. A shorter press is a TAP. */
export const SNIPPET_HOLD_MS = 600;

/** The shortest clip: a stop asked for sooner waits until the recorder has run this long. */
export const MIN_CLIP_MS = 1000;

/** The recorder hands over what it has recorded this often, so a stop never finds the whole clip unsent. */
export const CLIP_TIMESLICE_MS = 1000;

/** After `stop`, how long a recorder that has handed over nothing yet is given for its final slice. */
export const LATE_DATA_MS = 400;

/** Did letting go of a Snippet press (that STARTED a clip) mean "stop"? Only after a real hold. */
export function snippetReleaseStops(downAtMs: number, upAtMs: number): boolean {
  if (!downAtMs) return false;
  return upAtMs - downAtMs >= SNIPPET_HOLD_MS;
}

/**
 * How long a stop must wait so the clip reaches `MIN_CLIP_MS`. `startedAtMs` is when the recorder started (0 when it
 * has not started yet — the caller drops that take instead). 0 = stop now.
 */
export function clipStopWait(startedAtMs: number, nowMs: number, minMs: number = MIN_CLIP_MS): number {
  if (!startedAtMs) return 0;
  return Math.max(0, startedAtMs + minMs - nowMs);
}

/** The container to record: MP4 first (iOS Safari), then WebM; '' = let the browser choose. */
export function pickClipMimeType(isTypeSupported: ((type: string) => boolean) | undefined): string {
  if (!isTypeSupported) return '';
  for (const type of ['video/mp4', 'video/webm']) {
    try {
      if (isTypeSupported(type)) return type;
    } catch {
      /* an engine that throws on the question answers no */
    }
  }
  return '';
}

/** The pieces a take collected, as one clip (null when it holds nothing — an honest "came back empty"). */
export function clipOf(chunks: readonly Blob[], type: string): Blob | null {
  const parts = chunks.filter((c) => c && c.size > 0);
  if (parts.length === 0) return null;
  const clip = new Blob(parts, { type });
  return clip.size > 0 ? clip : null;
}
