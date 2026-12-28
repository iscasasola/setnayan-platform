import { formatCount } from '@/lib/format-number';
import { REQUEST_SOURCE } from '@/lib/request-key';

/** What a host reads when they try to give something to somebody who is still asking to join. */

export const LET_IN_CHECK_FAILED = 'We couldn’t check the guest list just now — nothing was changed. Please try again.';

/** `thing` finishes the sentence ("give them access"); without it the sentence says why. */
export function letInFirstWords(howMany: number, thing?: string): string {
  if (howMany > 1) return 'They are all still asking to join. Let them in first — nothing was changed.';
  return thing ? `Let them in first, then ${thing}.` : 'They are still asking to join. Let them in first.';
}

/** The longest a name may be in these lines: a phone shows two lines of a message, and the advice must stay on them. */
const NAME_FITS = 20;
const fits = (name: string) => {
  const letters = Array.from(name);
  return letters.length > NAME_FITS ? `${letters.slice(0, NAME_FITS - 1).join('').trimEnd()}…` : name;
};

/** After a pick of many: the others are done, and it says who still asks ("" when nobody was left out). */
export function leftOutWords(names: readonly string[]): string {
  if (names.length === 0) return '';
  const who = names.length === 1 ? `${fits(names[0]!)} is` : `${formatCount(names.length)} people are`;
  return `${who} still asking to join. Let them in first.`;
}

/** What a save of many says: how many it reached and what they got, the rest as `note`, then who still asks. */
export function savedForWords(picked: number, leftOut: readonly string[], got: string | null, note?: string): string {
  const n = picked - leftOut.length;
  const said = note ?? (got && n > 0 ? `${formatCount(n)} ${n === 1 ? 'guest' : 'guests'} · ${got}` : '');
  return leftOut.length === 0 ? said : [said.replace(/\.$/, ''), leftOutWords(leftOut)].filter(Boolean).join('. ');
}

export function someoneStillAsks(rows: readonly { entry_source?: unknown }[]): boolean {
  return rows.some((r) => r.entry_source === REQUEST_SOURCE);
}
