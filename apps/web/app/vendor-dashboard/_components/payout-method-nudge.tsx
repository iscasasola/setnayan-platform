/**
 * PayoutMethodNudge — "couples can't see anywhere to pay you" (S19, 2026-09-18).
 *
 * Owner, live on the booking run: "there is no mode to pay the vendor the
 * deposit… the payment modes of the vendor must show." Measured the same day:
 * `vendor_payment_methods` had 0 rows in production — no supplier had ever set
 * one up, so the couple's pay sheet had nothing to show anywhere it was mounted.
 * The fix on the couple's side is a plain sentence; this is the other half: ask
 * the SUPPLIER, at the moment it matters —
 *   • `lock`   — beside "Agree to this booking" (the Overview feed card and the
 *                client page's answer panel), because agreeing is what makes
 *                the deposit the couple's next step;
 *   • `client` — on a booked client's page while their deposit is outstanding.
 *   • `today`  — on the supplier's Today page once they hold ANY upcoming
 *                booking (2026-09-19), so the door is one tap from home.
 *   • the supplier's chat, on an ACCEPTED quote card, uses `lock` — the
 *                couple's next step there is asking to book.
 *
 * Renders NOTHING for `ready` and for `unreadable`: telling a supplier they have
 * no payment method when the read merely failed would be a lie, and the cost of
 * silence is one missed prompt. The decision is `payoutReadinessOf` in
 * lib/deposit-pay-step.ts, which shares its visibility rule with the couple's
 * own fetch — so "a couple can see it" means the same thing on both sides.
 *
 * No hooks and no directive: a sentence and a link. It renders on the server
 * (Overview, client page) and inside the client chat stream alike.
 */
import Link from 'next/link';
import { Wallet } from 'lucide-react';
import { Notice } from '@/app/_components/notices/notices';
import { NOTICE_ACTION } from '@/app/_components/notices/notice-styles';
import { InlineNotice } from '@/app/_components/notices/inline-notice';
import { BY_ITS_OWN_WIDTH } from '@/app/_components/notices/notice-styles';
import type { PayoutReadiness } from '@/lib/deposit-pay-step';
import { askForAWayToBePaid } from '@/lib/shop-money-people';

/**
 * The payment-options surface is Your details › How clients pay you (step 5,
 * 2026-10-14; it was a fold of the My Shop hub). `#pay` is that fold's anchor —
 * the fold opens and comes into view on arrival, so the tap lands ON the place
 * to add GCash or a bank (owner, 2026-09-19: "accessing where to upload payment
 * options feels too deep"). Old `?open=payments` links still forward there.
 */
export const PAYMENT_OPTIONS_HREF = '/vendor-dashboard/profile#pay';

/**
 * THE NUDGE'S WORDS, ONCE. The tile below draws them; the supplier's Today
 * draws the same two strings as one row under "Also waiting" (redesign S-PR1,
 * 2026-10-08) — one source, so the row and the tile can never say two things.
 * `null` when there is nothing to say: a ready shop, or a read that did not
 * happen (`unreadable` renders NOTHING — never "you have no way to be paid").
 */
export function payoutNudgeCopy(
  readiness: PayoutReadiness,
  context: 'lock' | 'client' | 'today',
): { body: string; cta: string } | null {
  if (readiness === 'ready' || readiness === 'unreadable') return null;

  const inReview = readiness === 'in_review';
  const body = inReview
    ? 'Your payment method is waiting for Setnayan’s review. Couples will see it as soon as it is approved.'
    : context === 'lock'
      ? 'Couples pay you directly, and you haven’t added a way to be paid yet. Add your bank, e-wallet or QR so they can send your payment as soon as you agree.'
      : context === 'today'
        ? 'You have bookings, and your couples can’t see anywhere to pay you yet. Add your bank, e-wallet or QR so their payments can reach you.'
        : 'This couple can’t see anywhere to pay you. Add your bank, e-wallet or QR so their payment can reach you.';
  return { body, cta: inReview ? 'View your payment options' : 'Add a payment method' };
}

/**
 * 🔔 Inventory #4 — a To-do that blocks money (one notice system, owner approved 14 Nov 2026): "Couples can't see
 * anywhere to pay you yet ⓘ · Add a payment method · Not now". On Today it queues for the top; "on a client or quote
 * page it stays inline where it is" (prototype §4). The first sentence is the line, the rest is behind the ⓘ.
 * Inline, it lays out by its OWN width (`BY_ITS_OWN_WIDTH`) — in the chat it stands in a narrow thread pane.
 */
export function PayoutMethodNudge({
  readiness,
  context,
  ask = null,
}: {
  readiness: PayoutReadiness;
  context: 'lock' | 'client' | 'today';
  /** Who may add a way to be paid, when the reader may not: the same gap in one line, and whom to ask — no door. */
  ask?: string | null;
}) {
  if (ask) {
    return readiness === 'none' ? (
      <p className="mt-3 text-sm text-ink" data-payout-ask="">
        {askForAWayToBePaid(ask)}
      </p>
    ) : null;
  }
  const copy = payoutNudgeCopy(readiness, context);
  if (!copy) return null;
  const { body, cta } = copy;
  const cut = body.indexOf('. ');
  const notice = {
    kind: 'todo' as const,
    blocking: true,
    noticeKey: `payout-missing:${context}`,
    title: cut > 0 ? body.slice(0, cut) : body,
    detail: cut > 0 ? body.slice(cut + 2) : undefined,
    actions: (
      <Link href={PAYMENT_OPTIONS_HREF} className={NOTICE_ACTION}>
        <Wallet aria-hidden className="h-4 w-4" strokeWidth={1.75} />
        {cta}
      </Link>
    ),
  };
  return context === 'today' ? <Notice {...notice} /> : <InlineNotice {...notice} className={`mt-3 ${BY_ITS_OWN_WIDTH}`} />;
}
