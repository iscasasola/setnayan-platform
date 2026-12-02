import { renderBrandedEmail } from '@/lib/email-template';
import { trialDayWords, trialDaysLeft } from '@/lib/supplier-store';

/**
 * 🆓 THE MAKER TRIAL'S TWO EMAILS (owner 2026-12-01, DECISION_LOG 723109bc; drawing specs
 * prototypes/maker_free_trial_card_on_file_2026-12-01 frame 3): on day 4 and on the last day, each saying when it pauses
 * and how to keep it. Nothing is charged by itself — the trial asked for no card. Pure: `runMakerTrialEmails`
 * (lib/maker-trial-emails.server.ts) does the read, the lock and the send.
 *
 * Prices arrive already formatted from the catalog read (`lib/php.ts`); a price that could not be read is left out of
 * the sentence, never written as ₱0.
 */

export type MakerTrialEmailKind = 'trial-3d' | 'trial-last';
export const MAKER_TRIAL_EMAIL_KINDS: readonly MakerTrialEmailKind[] = ['trial-3d', 'trial-last'];

export type MakerTrialEmailParts = {
  kind: MakerTrialEmailKind;
  /** The shop owner's display name; "there" when blank. */
  name: string | null;
  /** "Cake Maker". */
  maker: string;
  /** The trial's end (ISO instant, 00:00 Manila on day 8). */
  endsAt: string;
  /** "₱…/month" and "₱…/year", formatted from the catalog; null = not read or not on sale. */
  monthPrice: string | null;
  yearPrice: string | null;
  /** Absolute address of the maker's Toolkit page. */
  keepUrl: string;
};

export type MakerTrialEmail = { subject: string; text: string; html: string };

function keepWords(monthPrice: string | null, yearPrice: string | null): string {
  if (monthPrice && yearPrice) return `To keep it, pay ${monthPrice} or ${yearPrice}, by GCash or BDO.`;
  if (monthPrice) return `To keep it, pay ${monthPrice}, by GCash or BDO.`;
  return 'To keep it, pay monthly or yearly, by GCash or BDO.';
}

export function buildMakerTrialEmail(p: MakerTrialEmailParts, now: Date = new Date()): MakerTrialEmail {
  const who = (p.name ?? '').trim() || 'there';
  const day = trialDayWords(p.endsAt);
  const left = trialDaysLeft(p.endsAt, now.getTime());
  const greeting = `Hi ${who},`;
  const lines =
    p.kind === 'trial-3d'
      ? {
          subject: `Your free trial ends on ${day}`,
          heading: `Your free trial ends on ${day}`,
          body: [
            `${left === 1 ? '1 day' : `${left} days`} left on your ${p.maker}. ${keepWords(p.monthPrice, p.yearPrice)}`,
            'Nothing is charged by itself. If you don’t pay, it pauses and your designs are kept.',
          ],
        }
      : {
          subject: 'Last day of your free trial',
          heading: 'Last day of your free trial',
          body: [`Your ${p.maker} pauses on ${day} until you pay. ${keepWords(p.monthPrice, p.yearPrice)}`, 'Nothing is charged by itself. Your designs are kept.'],
        };
  const text = [greeting, '', ...lines.body.flatMap((l) => [l, '']), `See how to keep it: ${p.keepUrl}`].join('\n');
  const html = renderBrandedEmail({
    heading: lines.heading,
    paragraphs: [greeting, ...lines.body],
    ctaLabel: 'See how to keep it',
    ctaHref: p.keepUrl,
    footnote: `Your free trial of the ${p.maker} runs to ${day}.`,
  });
  return { subject: lines.subject, text, html };
}
