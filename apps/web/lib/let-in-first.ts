import { formatCount } from '@/lib/format-number';
import { REQUEST_SOURCE } from '@/lib/request-key';

/** What a host reads when they try to give something to somebody who is still asking to join. */

export const LET_IN_CHECK_FAILED = 'We couldn’t check the guest list just now — nothing was changed. Please try again.';

/** `thing` finishes the sentence ("give them access"); without it the sentence says why. */
export function letInFirstWords(howMany: number, thing?: string): string {
  if (howMany > 1) return 'They are all still asking to join. Let them in first — nothing was changed.';
  return thing ? `Let them in first, then ${thing}.` : 'They are still asking to join. Let them in first.';
}

/** After a pick of many: the others are done, and whoever still asks is named ("" when nobody was left out). */
export function leftOutWords(names: readonly string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return `${names[0]} is still asking to join, so nothing was changed for them. Let them in first.`;
  const who = names.length <= 3 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : `${names.slice(0, 2).join(', ')} and ${formatCount(names.length - 2)} more`;
  return `${who} are still asking to join, so nothing was changed for them. Let them in first.`;
}

/** What a save of many says: how many it reached and what they got, the rest as `note`, then whoever still asks, by name. */
export function savedForWords(picked: number, leftOut: readonly string[], got: string | null, note?: string): string {
  const n = picked - leftOut.length;
  const said = note ?? (got && n > 0 ? `${formatCount(n)} ${n === 1 ? 'guest' : 'guests'} · ${got}` : '');
  return leftOut.length === 0 ? said : [said.replace(/\.$/, ''), leftOutWords(leftOut)].filter(Boolean).join('. ');
}

export function someoneStillAsks(rows: readonly { entry_source?: unknown }[]): boolean {
  return rows.some((r) => r.entry_source === REQUEST_SOURCE);
}
