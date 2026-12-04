import { renderBrandedEmail } from '@/lib/email-template';
import { manilaDayWords } from '@/lib/maker-subscription';

/**
 * 💳 THE 30-DAY PRICE NOTICE (owner 2026-12-01, DECISION_LOG f22db349 "STANDARD SUBSCRIPTION PRACTICE"; drawing specs
 * prototypes/maker_free_trial_card_on_file_2026-12-01 frame 11): sent once per notice to every shop whose maker renews
 * by card on that SKU — "From {day} it is {new}. Your renewal on {day} stays {old}. Turn off renewal any time."
 * Pure: `runMakerPriceNoticeEmails` (lib/maker-price-notice-emails.server.ts) reads, claims and sends. Prices arrive
 * formatted from the notice row (the catalog's own numbers, `lib/php.ts`) — never typed.
 */
export type MakerPriceNoticeEmailParts = {
  name: string | null;
  /** "Cake Maker". */
  maker: string;
  /** "₱…/month" — the new price, formatted. */
  newPrice: string;
  /** "₱…" — what renewals before the change are charged, formatted. */
  oldPrice: string;
  effectiveAt: string;
  /** The shop's next renewal (its term end), when it falls before the change — then it is promised the old price. */
  nextRenewalAt: string | null;
  pageUrl: string;
};

export function buildMakerPriceNoticeEmail(p: MakerPriceNoticeEmailParts): { subject: string; text: string; html: string } {
  const who = (p.name ?? '').trim() || 'there';
  const from = manilaDayWords(p.effectiveAt);
  const subject = `The ${p.maker} price changes on ${from}`;
  const before =
    p.nextRenewalAt && Date.parse(p.nextRenewalAt) < Date.parse(p.effectiveAt)
      ? `Your renewal on ${manilaDayWords(p.nextRenewalAt)} stays ${p.oldPrice}.`
      : `Renewals before then stay ${p.oldPrice}.`;
  const body = [`From ${from} it is ${p.newPrice}. ${before}`, `Turn off renewal any time on the ${p.maker} page.`];
  const greeting = `Hi ${who},`;
  const text = [greeting, '', ...body.flatMap((l) => [l, '']), `Open the ${p.maker}: ${p.pageUrl}`].join('\n');
  const html = renderBrandedEmail({ heading: subject, paragraphs: [greeting, ...body], ctaLabel: `Open the ${p.maker}`, ctaHref: p.pageUrl });
  return { subject, text, html };
}
