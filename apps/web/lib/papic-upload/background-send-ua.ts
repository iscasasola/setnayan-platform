// lib/papic-upload/background-send-ua.ts — the ONE reader of the background-send user-agent token.
//
// Client-safe on purpose: no `node:` import, no server module. The page's bridge (`native-send.ts`, reached from the
// 'use client' uploader) and the capture routes read the same words. `background-send.ts` (server: sha-256, the
// landing rules) re-exports both, so a route keeps one import.

/** The token a build with the background-send plugin appends to its user-agent (app 1.1, PR 3). */
export const BACKGROUND_SEND_UA_MARKER = 'SetnayanBackgroundSend/1';

/** Does this user-agent belong to a build whose plugin can finish a send in the background? Version 1 and up. */
export function hasBackgroundSend(ua: string | null | undefined): boolean {
  if (typeof ua !== 'string') return false;
  const m = /(?:^|\s)SetnayanBackgroundSend\/(\d{1,4})(?=\s|$)/.exec(ua);
  return !!m && Number(m[1]) >= 1;
}
