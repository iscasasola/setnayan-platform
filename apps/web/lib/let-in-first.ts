import { REQUEST_SOURCE } from '@/lib/request-key';

/** What a host reads when they try to give something to somebody who is still asking to join. */

export const LET_IN_CHECK_FAILED = 'We couldn’t check the guest list just now — nothing was changed. Please try again.';

/** `thing` finishes the sentence ("give them access"); without it the sentence says why. */
export function letInFirstWords(howMany: number, thing?: string): string {
  if (howMany > 1) return 'Someone here is still asking to join. Let them in first — nothing was changed.';
  return thing ? `Let them in first, then ${thing}.` : 'They are still asking to join. Let them in first.';
}

export function someoneStillAsks(rows: readonly { entry_source?: unknown }[]): boolean {
  return rows.some((r) => r.entry_source === REQUEST_SOURCE);
}
