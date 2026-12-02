/**
 * social-links-box.ts — 🔗 SOCIAL MEDIA IS ONE BOX (owner 2 Dec 2026, verbatim): *"no need for the portfolio samples,
 * no need client reference, but yes on the social media. paste a link. and we auto detect what it is. and add another
 * link."* · *"for the link they can just type and put ',' or just keep adding."*
 *
 * The supplier types or pastes links into ONE box — split by a comma, a space or Enter — and each becomes a row that
 * says which site it is. The STORED SHAPE does not change: `doc_uploads.social_media` stays `{ [platformKey]: link }`,
 * the map `parseSocialLinks` (lib/vendor-verification.ts) reads for the admin desk and every other reader. So one
 * link per site: when a second link for the same site arrives, the NEWEST is kept and the screen says so in one line
 * (never a silent drop).
 *
 * PURE and client-safe. 🔒 app/vendor-dashboard/shop/the-papers-page-is-simple.test.ts
 */
import { SOCIAL_PLATFORM_LABEL, detectSocialPlatform } from '@/lib/vendor-verification';

/** A phone number as people type it: digits with spaces, dashes, dots or brackets, an optional leading +. */
const PHONE = /^\+?[\d\s().-]{7,}$/;

/** True when the text reads as a phone number (a WhatsApp contact), so its spaces are not separators. */
export function looksLikePhone(text: string): boolean {
  const t = text.trim();
  return PHONE.test(t) && t.replace(/\D/g, '').length >= 7;
}

/**
 * Split what was typed or pasted into links. A comma or a new line always separates; a space separates too, except
 * inside a phone number ("+63 917 123 4567" stays one WhatsApp contact).
 */
export function splitLinkInput(raw: string): string[] {
  const out: string[] = [];
  for (const chunk of raw.split(/[,\n\r;]+/)) {
    const c = chunk.trim();
    if (!c) continue;
    if (looksLikePhone(c)) {
      out.push(c);
      continue;
    }
    for (const word of c.split(/\s+/)) if (word.trim()) out.push(word.trim());
  }
  return out;
}

/**
 * Which site one link is for — a `SOCIAL_PLATFORMS` key — or null when it is not a link at all.
 *   · a phone number (`+63 917…`)  → WhatsApp
 *   · a handle (`@name`)          → Telegram
 *   · a link to a known site      → that site (`detectSocialPlatform`)
 *   · any other web address       → Website
 */
export function classifyLink(token: string): string | null {
  const t = token.trim();
  if (!t) return null;
  if (looksLikePhone(t)) return 'whatsapp';
  if (/^@[A-Za-z0-9_.]{2,}$/.test(t)) return 'telegram';
  const known = detectSocialPlatform(t);
  if (known) return known;
  // A web address needs a dot in its host and no spaces: "hello" is not a link, "bloomsbyana.ph" is.
  try {
    const u = new URL(t.includes('://') ? t : `https://${t}`);
    if (!/^https?:$/.test(u.protocol)) return null;
    if (!/\.[a-z]{2,}$/i.test(u.hostname)) return null;
    return 'website';
  } catch {
    return null;
  }
}

/** The person's word for a site key ("Facebook", "Website"). */
export function siteLabel(key: string): string {
  return SOCIAL_PLATFORM_LABEL[key] ?? 'Website';
}

export type AddLinksResult = {
  /** The map to save — same shape as before (`{ [platformKey]: link }`). */
  next: Record<string, string>;
  /** Sites whose earlier link the newer one replaced — said in one quiet line. */
  replaced: string[];
  /** What was typed but is not a link — said in one quiet line, never saved. */
  notLinks: string[];
};

/** Add the typed text to the saved links. Later links win over earlier ones for the same site. */
export function addLinks(current: Readonly<Record<string, string>>, raw: string): AddLinksResult {
  const next: Record<string, string> = { ...current };
  const replaced: string[] = [];
  const notLinks: string[] = [];
  for (const token of splitLinkInput(raw)) {
    const site = classifyLink(token);
    if (!site) {
      notLinks.push(token);
      continue;
    }
    const value = token.slice(0, 500);
    if (next[site] && next[site] !== value && !replaced.includes(site)) replaced.push(site);
    next[site] = value;
  }
  return { next, replaced, notLinks };
}

/** Take one site's link off. */
export function removeLink(current: Readonly<Record<string, string>>, site: string): Record<string, string> {
  const next = { ...current };
  delete next[site];
  return next;
}
