import { renderBrandedEmail } from '@/lib/email-template';
import { manilaDayWords } from '@/lib/maker-subscription';
import { graceUntilFor, nextTryWords, triedDaysWords, type RenewalAttempt } from '@/lib/maker-renewals';

/**
 * 🔁 THE RENEWAL EMAILS (owner 2026-12-01, DECISION_LOG f22db349; scope §4 "Each declined attempt … the date, when we
 * try next, and the three ways to pay"; drawing frames 9, 10). Pure: lib/maker-renewals.server.ts sends them.
 *   declined   — one per job attempt while tries are left: when we tried, when we try next, open to when.
 *   paused     — the third decline: paused, the three ways to pay.
 *   needs-plan — the shop left Pro or Ultra: no charge, renewal turned off (scope §4 step 1, assumption from rev 2).
 * Amounts arrive formatted (`lib/php.ts`) from the agreed price — never typed.
 */
export type MakerRenewalEmailKind = 'declined' | 'paused' | 'needs-plan';

export type MakerRenewalEmailParts = {
  kind: MakerRenewalEmailKind;
  name: string | null;
  maker: string;
  /** "Visa ·· 4242". */
  card: string;
  /** The end of the term being renewed (ISO). */
  termEnd: string;
  attempts: readonly RenewalAttempt[];
  pageUrl: string;
  price: string;
  /** Nothing was charged and no bank was asked: the reason, in place of the decline (`declined` only). */
  notCharged?: string;
};

const WAYS = 'On the maker page: Try again, Use another card, or Pay another way (GCash or BDO).';

export function buildMakerRenewalEmail(p: MakerRenewalEmailParts): { subject: string; text: string; html: string } {
  const who = (p.name ?? '').trim() || 'there';
  const last = p.attempts[p.attempts.length - 1];
  const triedOn = last ? manilaDayWords(last.attemptedAt) : manilaDayWords(p.termEnd);
  const openTo = manilaDayWords(graceUntilFor(p.termEnd));
  const next = nextTryWords(Date.parse(p.termEnd), p.attempts);
  const lines =
    p.kind === 'declined' && p.notCharged
      ? {
          subject: `Your ${p.maker} needs another card. It is open to ${openTo}`,
          body: [p.notCharged, `Your ${p.maker} stays open to ${openTo}.`, 'On the maker page: Use another card, or Pay another way (GCash or BDO).'],
        }
      : p.kind === 'declined'
      ? {
          subject: `Your card was declined — your ${p.maker} is open to ${openTo}`,
          body: [`We tried ${p.card} on ${triedOn} for ${p.price}. Your bank said no.`, `Your ${p.maker} stays open to ${openTo}.${next ? ` We try again on ${next}.` : ''}`, WAYS],
        }
      : p.kind === 'paused'
        ? {
            subject: `Your ${p.maker} is paused`,
            body: [`We couldn’t charge ${p.card}. We tried on ${triedDaysWords(p.attempts)}.`, 'Pay to open it again. Your designs are kept.', WAYS],
          }
        : {
            subject: `Choose Pro or Ultra to keep your ${p.maker}`,
            body: [`Your ${p.maker} works on Pro or Ultra, so we did not charge ${p.card}. Renewal is off.`, 'Choose Pro or Ultra, then pay for the maker again. Your designs are kept.'],
          };
  const greeting = `Hi ${who},`;
  const text = [greeting, '', ...lines.body.flatMap((l) => [l, '']), `Open the ${p.maker}: ${p.pageUrl}`].join('\n');
  const html = renderBrandedEmail({ heading: lines.subject, paragraphs: [greeting, ...lines.body], ctaLabel: `Open the ${p.maker}`, ctaHref: p.pageUrl });
  return { subject: lines.subject, text, html };
}
