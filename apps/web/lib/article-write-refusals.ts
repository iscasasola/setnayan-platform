/**
 * 🕶 WHY A POST OR REPLY WAS REFUSED, in words a person can act on (Articles Stage 1, migration 20271378851984).
 * The database decides; this only names its answer. One map for the reply box and Write a post, so both say the
 * same thing. Pure, so the guard can test it without a database.
 *
 *   · `articles_slow_down`        — over the owner's limit: "Slow down a little" (drawing screen 22). No number is
 *                                   said, because none is typed anywhere: the limit is the owner's setting.
 *   · `articles_rate_limit_unset` — the owner has not set the limit yet, so posting fails closed with a plain reason.
 *   · anything else               — it did not post; try again.
 * Every one keeps the person's words: the screens clear the box only after a post that landed.
 */
export type WriteRefusal = { kind: 'slow' | 'paused' | 'failed'; lead: string; rest: string };

export const SLOW_DOWN: WriteRefusal = {
  kind: 'slow',
  lead: 'Slow down a little.',
  rest: 'You’re posting quickly. Wait a moment, then send again. Your words are kept.',
};

export const POSTING_PAUSED: WriteRefusal = {
  kind: 'paused',
  lead: 'Posting is paused for now.',
  rest: 'Setnayan hasn’t finished setting up posting on Articles. Your words are kept, so you can send them later.',
};

export const DID_NOT_POST: WriteRefusal = {
  kind: 'failed',
  lead: 'That didn’t post.',
  rest: 'Please try again. Your words are kept.',
};

export function writeRefusalFor(message: string | null | undefined): WriteRefusal {
  const m = message ?? '';
  if (m.includes('articles_slow_down')) return SLOW_DOWN;
  if (m.includes('articles_rate_limit_unset')) return POSTING_PAUSED;
  return DID_NOT_POST;
}

/** One line, for a place that shows a single sentence (Write a post's refusal under the form). */
export function writeRefusalLine(r: WriteRefusal): string {
  return `${r.lead} ${r.rest}`;
}

/** The writer's own held words (drawing screen 20). */
export const HELD_TITLE = 'Waiting for review · only you see this';
export const HELD_REASON =
  'It names a supplier and you are Anonymous, so Setnayan takes a quick look before it shows. It never counts toward a supplier’s reviews or badges.';
export const SHOW_WITH_NAME = 'Show it now with my posting name';
export const SENT_FOR_REVIEW = 'Sent for a quick review';
