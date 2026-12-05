/**
 * meta-conversions.ts — WHAT Setnayan tells Meta about its own ads, and WHEN (owner 5 Dec 2026, DECISION_LOG
 * "Meta learns which ads bring sign-ups — server-side only"). Pure: the rules and the payload, no I/O.
 * The one sender is `lib/meta-conversions.server.ts`.
 *
 * Why: Meta ads optimised for clicks bought ~1,450 clicks and no sign-ups (5 Dec). Meta can only aim at people
 * who sign up if it is told when one does. The 22 Oct 2026 ruling (essential cookies only, no banner, no
 * analytics SDK) stays: this NARROWS it, it does not undo it.
 *
 * 🔒 THE PROMISE, each half held by `essential-cookies-only.test.ts` (3a–3c) and `meta-conversions.test.ts`:
 *   · NOTHING RUNS IN A BROWSER. No Meta script, pixel, cookie or browser storage. Our server sends the note.
 *   · THREE MOMENTS ONLY, each about the person doing it: an account made, an event started, a shop opened.
 *     Never a guest, a name, a phone number, an event's details or a page view.
 *   · ONLY A META-AD ARRIVAL. The first-touch cookie (`lib/signup-source.ts`, set only on a landing that carries
 *     a utm word or fbclid) must say the visit came from a Meta ad. Everyone else is never mentioned to Meta.
 *   · ONLY THE WEB. Never from the phone or desktop app (Apple's App Tracking Transparency would apply there).
 *   · HASHED. The email and our user id leave as SHA-256; Meta can match them, not read them.
 */
import { createHash } from 'node:crypto';
import type { FirstTouch } from '@/lib/signup-source';
import type { ClientShell } from '@/lib/oauth-shell-gate';

export type MetaMoment = 'account_made' | 'event_started' | 'shop_opened';

/** Meta's standard event names, so a campaign can optimise for each without a custom conversion. */
export const META_EVENT_NAME: Record<MetaMoment, 'CompleteRegistration' | 'Lead' | 'SubmitApplication'> = {
  account_made: 'CompleteRegistration',
  event_started: 'Lead',
  shop_opened: 'SubmitApplication',
};

/** The Graph API the sender posts to. Same version as `lib/social/facebook.ts`. */
export const META_GRAPH_BASE = 'https://graph.facebook.com/v24.0';

/** utm_source words that name a Meta placement (lower-cased by `lib/signup-source.ts` already). */
const META_UTM_SOURCES = new Set(['facebook', 'fb', 'instagram', 'ig', 'meta', 'messenger', 'an', 'audience_network']);

/** Did this visit arrive from a Meta ad? Only the first-touch cookie decides; no cookie means no. */
export function cameFromMetaAd(touch: FirstTouch | null): boolean {
  if (!touch) return false;
  if (touch.fbclidPresent) return true;
  return touch.utmSource !== null && META_UTM_SOURCES.has(touch.utmSource);
}

/** All three gates: the sender is configured, the shell is a web browser, and the visit came from a Meta ad. */
export function shouldReportToMeta(input: { configured: boolean; shell: ClientShell; touch: FirstTouch | null }): boolean {
  return input.configured && input.shell === 'web' && cameFromMetaAd(input.touch);
}

/** Meta's normalisation for an email before hashing: trimmed, lower-case. Empty → null. */
export function normaliseEmail(email: string | null | undefined): string | null {
  const e = (email ?? '').trim().toLowerCase();
  return e.includes('@') ? e : null;
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export type MetaServerEvent = {
  event_name: (typeof META_EVENT_NAME)[MetaMoment];
  event_time: number;
  event_id: string;
  action_source: 'website';
  event_source_url: string;
  user_data: {
    em?: string[];
    external_id: string[];
    client_ip_address?: string;
    client_user_agent: string;
  };
};

/**
 * The one event a moment sends. `key` (the account, event or shop id, hashed) makes `event_id` stable, so a
 * retried request is counted once by Meta. Only hashed identifiers, the IP and the browser string go — nothing else.
 */
export function buildMetaEvent(input: {
  moment: MetaMoment;
  key: string;
  userId: string;
  email: string | null | undefined;
  ip: string | null;
  userAgent: string;
  sourceUrl: string;
  nowSeconds: number;
}): MetaServerEvent {
  const email = normaliseEmail(input.email);
  return {
    event_name: META_EVENT_NAME[input.moment],
    event_time: Math.floor(input.nowSeconds),
    // Hashed too: the raw account, event or shop id never leaves (only a stable, unreadable key).
    event_id: `${input.moment}:${sha256Hex(input.key).slice(0, 32)}`,
    action_source: 'website',
    event_source_url: input.sourceUrl,
    user_data: {
      ...(email ? { em: [sha256Hex(email)] } : {}),
      external_id: [sha256Hex(input.userId)],
      ...(input.ip ? { client_ip_address: input.ip } : {}),
      client_user_agent: input.userAgent,
    },
  };
}
