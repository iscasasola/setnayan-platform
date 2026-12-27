/**
 * 🚫 The chat sends the server refuses BY RULE — not faults (owner ruling 28 Nov, confirmed 29 Nov · D7d).
 *
 * `sendChatMessage` (`lib/chat-actions.ts`) hands these back to the composer as `{ ok: false, reason, rule }`
 * so the bubble says why. A Try again cannot change any of them (off-platform contact, too long, a host's second
 * follow-up before the shop accepted, an unverified shop's file…), so they are not problems: the browser observer
 * (`lib/telemetry/fault-normalize.ts` readActionResult) reads `rule` and does not file them in Admin › Problems.
 *
 * `attachment_failed` (the upload itself broke) is NOT here: it is said back the same way but is still filed.
 *
 * Pure module, one list: `chat-actions.ts` is a 'use server' file and can export only async actions, and the
 * observer runs in the browser, so neither can hold it. `satisfies` keeps every entry a real send error code.
 */
import type { SendMessageError } from './chat-send';

export const CHAT_RULE_REFUSALS = [
  'attachment_invalid',
  'contact_blocked',
  'private_words_only',
  'fee_words_only',
  'plus_unverified',
  'private_recipient',
  'followup_used',
  'not_accepted',
  'declined',
  'too_long',
  'read_only',
  'whisper_refused',
] as const satisfies readonly SendMessageError[];

export type ChatRuleRefusal = (typeof CHAT_RULE_REFUSALS)[number];

const RULES: ReadonlySet<string> = new Set(CHAT_RULE_REFUSALS);

export function isChatRuleRefusal(code: unknown): code is ChatRuleRefusal {
  return typeof code === 'string' && RULES.has(code);
}
