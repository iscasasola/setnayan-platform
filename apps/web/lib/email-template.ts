// Branded HTML email layout (iteration 0028).
//
// `lib/email.ts` sendEmail() is plain-text by default; pass the output of
// renderBrandedEmail() as the optional `html` body to send a multipart email
// whose HTML half is brand-styled (Setnayan wordmark, the v2.1 "premium-calm"
// paper palette, a single mulberry CTA). Plain-text stays the canonical
// fallback for clients that don't render HTML.
//
// Email clients strip <style> + CSS variables, so everything here is INLINE
// hex (mirrored from the --m-* tokens in globals.css) on table layout — the
// only combination that renders consistently across Gmail / Apple Mail /
// Outlook. Keep it dependency-free (no React, no MJML): a pure string builder.

import { BRAND_TAGLINE } from './brand-constants';

// Palette — inline hex mirror of the canonical --m-* tokens (globals.css).
const C = {
  bg: '#F4F2EC', // --m-paper-2  (outer canvas)
  card: '#FBFBFA', // --m-paper   (card surface)
  ink: '#1E2229', // --m-ink      (headings)
  slate: '#4F535B', // --m-slate   (body copy)
  faint: '#898D94', // --m-slate-3 (footnote)
  line: '#E2DED4', // --m-line     (hairlines)
  mulberry: '#1E2229', // --m-mulberry (wordmark + button)
  gold: '#C5A059', // --m-orange   (accent rule)
} as const;

/** Minimal HTML-escape for interpolated text (names, copy). */
function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export type BrandedEmailParts = {
  /** Bold headline at the top of the message body. */
  heading: string;
  /** One or more body paragraphs (plain text — escaped + wrapped in <p>). */
  paragraphs: string[];
  /** Primary button label. */
  ctaLabel: string;
  /** Primary button destination (a Setnayan URL — not escaped as text). */
  ctaHref: string;
  /** Optional small print under the button. */
  footnote?: string;
  /**
   * The "why you got this" line at the very bottom. Defaults to the Papic
   * gallery line this template has always printed; a mail sent to somebody
   * who never started a gallery (a couple's GUEST) passes its own true reason.
   */
  footer?: string;
  /**
   * Labelled facts, rendered as small two-column tables between the paragraphs
   * and the button — "Host · Ana Reyes", "Papic — 500 credits · ₱245.00". Each
   * section gets an optional small-caps title. Every string is escaped.
   */
  sections?: BrandedEmailSection[];
  /**
   * Who the mail is FOR. 'admin' swaps the bottom line for one that is true of
   * an alert to Setnayan's own team: no "wedding" (a desk that reconciles
   * seventeen event types), "suppliers" not "vendors", and the reason line is
   * ADMIN_EMAIL_FOOTER — not the Papic-gallery line every mail used to inherit,
   * which told an admin they had "started a Papic gallery for your event".
   * An explicit `footer` still wins over the audience default.
   */
  audience?: 'admin';
};

export type BrandedEmailSection = {
  title?: string;
  rows: ReadonlyArray<{ label: string; value: string; strong?: boolean }>;
};

/**
 * The customer-facing brand line under every mail. Owner, 2026-09-30, picking
 * option "1": *"Plan, share and relive every celebration"* — Setnayan serves
 * every event type, and is more than planning (Papic, Live Studio, Patiktok,
 * Music Maker, the Event Hub Maker, Setnayan AI). It was "Filipino wedding
 * planning + verified vendors". Pinned by `anniversary-emails.test.ts`
 * (SHARED_CHROME_LINE). 2026-10-22: "celebration" → "event", the house word —
 * owner 2026-10-22 (relayed by the controller, choosing "Change to 'every event'"; DECISION_LOG "TAGLINE SAYS EVENT").
 */
export const EMAIL_TAGLINE = `Setnayan · ${BRAND_TAGLINE}`;
/**
 * 🔒 THE ADMIN BRAND LINE — the customer line, from HQ. Owner, 2026-09-30: no
 * "wedding" (the desk sees every event type), never "vendor".
 * `admin-payment-alert-says-who.test.ts` holds both words out of it.
 */
export const ADMIN_EMAIL_TAGLINE = `Setnayan HQ · ${BRAND_TAGLINE}`;
/** Why an admin got the mail — the owner's own sentence. */
export const ADMIN_EMAIL_FOOTER = "You're receiving this because you're a Setnayan admin.";

/**
 * Render a branded HTML email body. Pure + side-effect-free; the caller pairs
 * it with a plain-text `text` body in sendEmail().
 */
export function renderBrandedEmail(parts: BrandedEmailParts): string {
  const { heading, paragraphs, ctaLabel, ctaHref, footnote } = parts;
  const isAdmin = parts.audience === 'admin';
  const footer =
    parts.footer ??
    (isAdmin
      ? ADMIN_EMAIL_FOOTER
      : "You're receiving this because you started Papic Memories for your event.");
  const tagline = isAdmin ? ADMIN_EMAIL_TAGLINE : EMAIL_TAGLINE;
  const sections = (parts.sections ?? [])
    .filter((sec) => sec.rows.length > 0)
    .map((sec) => {
      const title = sec.title
        ? `<div style="margin:0 0 6px;font-family:Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:${C.faint};">${esc(sec.title)}</div>`
        : '';
      const rows = sec.rows
        .map(
          (r) =>
            `<tr><td style="padding:6px 12px 6px 0;border-top:1px solid ${C.line};font-size:14px;line-height:1.45;color:${C.slate};vertical-align:top;">${esc(
              r.label,
            )}</td><td align="right" style="padding:6px 0;border-top:1px solid ${C.line};font-size:14px;line-height:1.45;color:${C.ink};vertical-align:top;${r.strong ? 'font-weight:700;' : ''}">${esc(
              r.value,
            )}</td></tr>`,
        )
        .join('');
      return `<div style="margin:0 0 18px;">${title}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid ${C.line};">${rows}</table></div>`;
    })
    .join('');
  const body = paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${C.slate};">${esc(
          p,
        )}</p>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:${C.bg};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${C.card};border:1px solid ${C.line};border-radius:16px;overflow:hidden;">
        <tr><td style="padding:28px 32px 0;">
          <div style="font-family:Georgia,'Times New Roman',serif;font-size:18px;letter-spacing:0.22em;color:${C.mulberry};font-weight:600;">SETNAYAN</div>
          <div style="height:3px;width:40px;background:${C.gold};border-radius:2px;margin-top:10px;"></div>
        </td></tr>
        <tr><td style="padding:22px 32px 8px;">
          <h1 style="margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.3;color:${C.ink};font-weight:600;">${esc(
            heading,
          )}</h1>
          ${body}
          ${sections}
        </td></tr>
        <tr><td style="padding:8px 32px 4px;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:8px;background:${C.mulberry};">
            <a href="${ctaHref}" style="display:inline-block;padding:12px 24px;font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${esc(
              ctaLabel,
            )}</a>
          </td></tr></table>
        </td></tr>
        ${
          footnote
            ? `<tr><td style="padding:14px 32px 0;"><p style="margin:0;font-size:13px;line-height:1.5;color:${C.faint};">${esc(
                footnote,
              )}</p></td></tr>`
            : ''
        }
        <tr><td style="padding:24px 32px 28px;">
          <hr style="border:none;border-top:1px solid ${C.line};margin:0 0 14px;">
          <p style="margin:0;font-size:12px;line-height:1.5;color:${C.faint};">${esc(tagline)}<br>${esc(footer)}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}
