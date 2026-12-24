'use client';

/**
 * THE CHAT'S LOCK, AND S10's ONE QUESTION (owner-approved drawing `prototypes/suppliers_simplest_2026-12-02/`, 3 Dec
 * 2026: "Lock this deal (chat) · Book both (the question)").
 *
 * Lock is the only place a booking is made. When this supplier's category ALREADY holds a booking, the press asks
 * once — "Photo & Video already has a booking · Alon Films is booked for Jun 12. Book Habi Photo Co. too?" — with
 * [Not now] [🔒 Book both]. Not now changes nothing; Book both posts the very same `lockDeal` form. With nothing to ask
 * (no booking proved — `bookBothAskOf` returns null) the press locks exactly as it shipped.
 */
import { useState } from 'react';
import { Lock, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ScheduleSheet, SheetFoot } from '@/app/dashboard/[eventId]/schedule/_components/schedule-sheet';
import { BOOK_BOTH_WORDS, type bookBothAskOf } from '@/lib/book-both';
import { lockDeal } from './negotiation-actions';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

export function LockDealButton({
  threadId,
  amendmentId,
  returnPath,
  label,
  ask,
}: {
  threadId: string;
  amendmentId: string;
  returnPath: string;
  /** "Book this deal — ₱12,000", the card's own words. */
  label: string;
  /** S10's question, or null when the category holds no booking. */
  ask: ReturnType<typeof bookBothAskOf>;
}) {
  const [asking, setAsking] = useState(false);
  const fields = (
    <>
      <input type="hidden" name="thread_id" value={threadId} />
      <input type="hidden" name="amendment_id" value={amendmentId} />
      <input type="hidden" name="return_to" value={returnPath} />
    </>
  );
  if (!ask) {
    return (
      <NotThroughForm action={lockDeal}>
        {fields}
        <ActionButton tone="brand" main type="submit" icon={Lock} label={label} />
      </NotThroughForm>
    );
  }
  return (
    <>
      <ActionButton tone="brand" main icon={Lock} label={label} onClick={() => setAsking(true)} aria-haspopup="dialog" data-book-both-open="" />
      <ScheduleSheet
        open={asking}
        onClose={() => setAsking(false)}
        id="book-both-h"
        title="Book both?"
        data="book-both"
        foot={null}
      >
        <p className="text-sn-base font-semibold text-ink" data-book-both-title="">
          {ask.title}
        </p>
        <p className="text-sn-base text-ink/70">{ask.line}</p>
        {/* Book both posts the SAME lock form; Not now only closes — nothing is written, the quote stays in the chat.
            In the body, as Sets' answers are: the sheet pins a body's foot to its edges. */}
        <NotThroughForm action={lockDeal}>
          {fields}
          <SheetFoot>
            <ActionButton tone="neutral" quiet label={BOOK_BOTH_WORDS.notNow} icon={X} onClick={() => setAsking(false)} />
            <ActionButton tone="brand" main type="submit" icon={Lock} label={ask.confirm} />
          </SheetFoot>
        </NotThroughForm>
      </ScheduleSheet>
    </>
  );
}
