import { logQueryError } from '@/lib/supabase/error-detect';

/** Refusals the database opens with a code and then says in a sentence — the sentence is what the shop reads. */
const CODED_SENTENCE = /^(?:service_on_hold|VENDOR_SERVICE_MARKETING_CONTENT_ONLY):\s*/;

/**
 * What a shop reads when a save was refused. A refusal the database wrote as a sentence for people ("Set a starting
 * price before you publish this card…") is said as it is. Anything else names a table, a rule or a lost connection: it
 * goes to the log, and the shop reads that nothing was saved.
 */
export function shopRefusal(callSite: string, error: { message?: string | null } | null | undefined): string {
  logQueryError(callSite, error);
  const raw = (error?.message ?? '').trim();
  const coded = CODED_SENTENCE.test(raw);
  const said = raw.replace(CODED_SENTENCE, '');
  if (coded && said) return `${said.charAt(0).toUpperCase()}${said.slice(1)}${/[.!?]$/.test(said) ? '' : '.'}`;
  if (/^[A-Z][^_"{}<>]* [^_"{}<>]*[.!?]$/.test(said)) return said;
  return 'That did not save. Nothing was changed. Please try again.';
}
