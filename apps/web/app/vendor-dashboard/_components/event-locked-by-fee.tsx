import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import Link from 'next/link';
import { ArrowLeft, Lock, MessageSquare, Wallet } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import {
  FEE_LOCK_WORDS,
  feeLockCopy,
  VENDOR_FEE_LOCK_TESTID,
  type EventAccessDecision,
  type EventAccessStage,
  type WithheldBriefField,
} from '@/lib/event-access-stage';
import { clientFeeLine } from '@/lib/shop-money-people';
import { VENDOR_BOOKING_FEES_PATH, feePayHref } from '@/lib/vendor-booking-fees';

/**
 * WHAT A LOCKED SCREEN SAYS — never a blank page, never a 404, never a silent
 * empty state.
 *
 * The owner's frame: a locked supplier must always be able to TALK and to PAY.
 * So this panel is not a dead end — it carries the amount, the due date, the
 * pay button, and a link back into the conversation. It is also the ONLY place
 * that tells a supplier a field was WITHHELD rather than empty: every redaction
 * in `redactBriefForStage` is shape-preserving, so without this line a wedding
 * with a withheld timeline renders exactly like a wedding with no timeline.
 *
 * 🔑 THE MEASUREMENT MUST REACH THE RENDER. `withheld` comes straight from the
 * redaction that produced the screen — it is not a second list somebody has to
 * remember to update.
 */
export function EventLockedByFee({
  stage,
  access,
  withheld,
  threadId,
  eventId = null,
  whoPays = null,
  className,
}: {
  stage: EventAccessStage;
  access: EventAccessDecision;
  withheld: readonly WithheldBriefField[];
  /** The couple's thread, so "talk to them" is one click. */
  threadId?: string | null;
  /** The event, so "Message the couple" opens the client's Chat (owner 17 Nov); with none, the thread page. */
  eventId?: string | null;
  /** Who pays the shop's fees, when the reader may not: named in place of the amount and the pay button. */
  whoPays?: string | null;
  className?: string;
}) {
  if (stage === 'unlocked') return null;
  const copy = feeLockCopy({
    stage,
    owed: access.owed,
    withheld,
    reason: access.reason,
  });
  const { headline, detail, cta } = copy;
  // 💳 Straight to this fee's pay page (plan #8939 § 8 item 1), not the list, then the bill.
  const payHref = access.owed ? feePayHref(access.owed) : VENDOR_BOOKING_FEES_PATH;

  // 🔒 A BILLED LOCK (plan #8939 § 8 item 5, drawing E): what is left, one amount, one button straight to the pay page,
  // then a plain list of what opens, then what is open now. One frame with hairline rows; the shipped pieces only.
  // The SAME one section (and one mount marker) as every other lock: only its inside differs.
  const askWho = whoPays && access.owed ? clientFeeLine({ state: 'open', dueOn: null }, whoPays) : null;
  const billedCta = copy.lead && cta ? cta : null;
  const billed = billedCta !== null;
  const billedInner = billedCta ? (
    <>
      <div className="flex items-start gap-sn-3">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-ink/60" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="text-sn-xl font-bold text-ink">{headline}</h2>
          {copy.amountLine && !askWho ? <p className="mt-sn-1 text-sn-lg font-semibold tabular-nums text-ink">{copy.amountLine}</p> : null}
          <p className="mt-sn-1 text-sn-base text-ink/70">{askWho ?? copy.lead}</p>
          {askWho ? null : (
            <div className="mt-sn-3">
              <ActionButton tone="brand" main href={payHref} icon={<Wallet className="h-4 w-4" aria-hidden />} label={billedCta} />
            </div>
          )}
        </div>
      </div>
      {copy.opens && copy.opens.length > 0 ? (
        <div className="mt-sn-4">
          <p className="text-sn-sm font-semibold text-ink/60">{FEE_LOCK_WORDS.opensTitle}</p>
          <ul className="mt-sn-1 divide-y divide-[color:var(--m-line)]">
            {copy.opens.map((row) => (
              <li key={row} className="py-sn-2 text-sn-base text-ink">
                {row}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {copy.openNow ? <p className="mt-sn-3 text-sn-md text-ink/60">{copy.openNow}</p> : null}
      {threadId ? (
        <div className="mt-sn-3">
          <ActionButton
            tone="neutral"
            href={supplierChatHref(eventId, threadId)}
            icon={<MessageSquare className="h-4 w-4" aria-hidden />}
            label="Message the couple"
          />
        </div>
      ) : null}
    </>
  ) : null;

  return (
    <section
      data-testid={VENDOR_FEE_LOCK_TESTID}
      data-fee-lock={billed ? 'billed' : undefined}
      className={billed ? `sn-frame p-sn-4 ${className ?? ''}` : `rounded-2xl bg-[color:var(--m-paper-2)] p-4 sm:p-5 ${className ?? ''}`}
    >
      {billedInner ?? (
      <div className="flex items-start gap-3">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-terracotta" aria-hidden />
        <div className="min-w-0">
          <h2 className="text-[17px] font-bold text-ink">{headline}</h2>
          <p className="mt-1 text-[15px] text-ink/70">{askWho ?? detail}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {cta && !askWho ? (
              <ActionButton tone="brand" main href={payHref} icon={<Wallet className="h-4 w-4" aria-hidden />} label={cta} />
            ) : null}
            {!cta && stage === 'booked_fee_due' && access.reason === 'no_charge' && eventId ? (
              // A7-29: no bill yet, so no Pay — but never a dead end. The yes that confirms the booking is given in the
              // client's chat, so the one button opens it (and the separate "Message the couple" would repeat it).
              <ActionButton
                tone="brand"
                main
                href={`/vendor-dashboard/clients/${eventId}?tab=chat`}
                icon={<MessageSquare className="h-4 w-4" aria-hidden />}
                label="Open the booking to accept it"
              />
            ) : threadId ? (
              <ActionButton
                tone="info"
                href={supplierChatHref(eventId, threadId)}
                icon={<MessageSquare className="h-4 w-4" aria-hidden />}
                label="Message the couple"
              />
            ) : null}
          </div>
        </div>
      </div>
      )}
    </section>
  );
}

/**
 * A WHOLE PAGE that is locked — the six per-event workrooms (mood board, seat
 * plan, production sheet, cocktail, challenge photos, editorial media), the
 * Event Hub console and the per-event Papic desk.
 *
 * 🚨 IT RETURNS A PAGE, NOT A REDIRECT AND NOT A 404. Those surfaces already
 * `redirect()` when the brief refuses, so a locked supplier bounced silently
 * back to the client list would read as "this page is broken" — the exact
 * failure-that-looks-like-something-else class the repo keeps paying for. The
 * supplier is told the amount, the due date and where to pay it, and keeps a
 * way back to the booking (whose money tab and conversation stay open).
 */
export function EventLockedPage({
  eventId,
  gate,
  withheld = [],
  threadId,
  backHref,
  backLabel = 'Back to the booking',
}: {
  eventId: string;
  gate: { stage: EventAccessStage; access: EventAccessDecision };
  withheld?: readonly WithheldBriefField[];
  threadId?: string | null;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <Link
        href={backHref ?? `/vendor-dashboard/clients/${eventId}`}
        className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink/70 hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {backLabel}
      </Link>
      <EventLockedByFee
        stage={gate.stage}
        access={gate.access}
        withheld={withheld}
        threadId={threadId}
        eventId={eventId}
      />
    </section>
  );
}
