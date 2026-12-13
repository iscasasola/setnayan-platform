/**
 * signup-source.ts — which ad brought a NEW account (owner 30 Nov 2026: "count sign-ups per Facebook ad").
 * Pure and edge-safe: the middleware stamps the cookie, the sign-up doors read it
 * (`lib/signup-source.server.ts` writes the one row, `signup_sources`).
 *
 * 🔒 WHAT IS KEPT: the three utm words (lower-cased, [a-z0-9_-], 64 characters) and whether a Facebook click id was
 * present — a boolean. The click id's VALUE is never read into anything. No IP, no user agent, no URL.
 * 🔒 FIRST TOUCH, SHORT-LIVED: the cookie is set only on a landing that carries a utm word or fbclid, never
 * overwritten by a later one, and lives 7 days. A visit with none of them sets nothing (organic stays cookie-free).
 */
export const FIRST_TOUCH_COOKIE = 'sn_first_touch';
/** How long the first-touch cookie lives. /privacy and /cookies read it, so the policy cannot drift from the cookie. */
export const FIRST_TOUCH_DAYS = 7;
export const FIRST_TOUCH_MAX_AGE_SECONDS = 60 * 60 * 24 * FIRST_TOUCH_DAYS;

export type FirstTouch = {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  fbclidPresent: boolean;
};

function word(raw: string | null | undefined): string | null {
  const v = (raw ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 64);
  return v === '' ? null : v;
}

/** The first touch a landing URL carries, or null when it carries none. */
export function firstTouchFromSearch(search: URLSearchParams): FirstTouch | null {
  const t: FirstTouch = {
    utmSource: word(search.get('utm_source')),
    utmMedium: word(search.get('utm_medium')),
    utmCampaign: word(search.get('utm_campaign')),
    fbclidPresent: (search.get('fbclid') ?? '') !== '',
  };
  return t.utmSource || t.utmMedium || t.utmCampaign || t.fbclidPresent ? t : null;
}

/** `source|medium|campaign|0/1` — the cookie's whole value (the words cannot contain `|`). */
export function encodeFirstTouch(t: FirstTouch): string {
  return [t.utmSource ?? '', t.utmMedium ?? '', t.utmCampaign ?? '', t.fbclidPresent ? '1' : '0'].join('|');
}

/** Reads the cookie back, re-cleaning every part (a hand-edited cookie is data, not trust). */
export function decodeFirstTouch(raw: string | null | undefined): FirstTouch | null {
  if (!raw) return null;
  const parts = raw.split('|');
  if (parts.length !== 4) return null;
  const t: FirstTouch = {
    utmSource: word(parts[0]),
    utmMedium: word(parts[1]),
    utmCampaign: word(parts[2]),
    fbclidPresent: parts[3] === '1',
  };
  return t.utmSource || t.utmMedium || t.utmCampaign || t.fbclidPresent ? t : null;
}
