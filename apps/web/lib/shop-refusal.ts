import { logQueryError } from '@/lib/supabase/error-detect';

/** Refusals the database opens with a code and then says in a sentence — the sentence is what the shop reads. */
const CODED_SENTENCE = /^(?:service_on_hold|VENDOR_SERVICE_MARKETING_CONTENT_ONLY):\s*/;

/**
 * What a shop reads when a save was refused. A refusal the database wrote as a sentence for people ("Set a starting
 * price before you publish this card…") is said as it is. Anything else names a table, a rule or a lost connection: it
 * goes to the log, and the shop reads that it did not save. It does not promise that nothing changed: some saves are
 * more than one write. Where an earlier write already landed, `someRefused` says so.
 */
export function shopRefusal(
  callSite: string,
  error: { message?: string | null } | null | undefined,
  /** A save that is one step may promise more: see `NOTHING_CHANGED`. */
  otherwise = 'That did not save. Please try again.',
): string {
  logQueryError(callSite, error);
  const raw = (error?.message ?? '').trim();
  const coded = CODED_SENTENCE.test(raw);
  const said = raw.replace(CODED_SENTENCE, '');
  if (coded && said) return `${said.charAt(0).toUpperCase()}${said.slice(1)}${/[.!?]$/.test(said) ? '' : '.'}`;
  if (/^[A-Z][^_"{}<>]* [^_"{}<>]*[.!?]$/.test(said)) return said;
  return otherwise;
}

/** For a save the database writes whole or not at all. */
export const NOTHING_CHANGED = 'That did not save, and nothing was changed. Please try again.';

/** A later write of the same save was refused, so part of it is saved. The reason goes to the log. */
export function someRefused(callSite: string, error: { message?: string | null } | null | undefined): string {
  logQueryError(callSite, error);
  return 'Some of this did not save. Check it and try again.';
}
