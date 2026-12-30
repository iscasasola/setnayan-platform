import { CircleCheck, FilePlus2, Send, Undo2 } from 'lucide-react';
import { GuestCountAskFields } from '@/app/_components/guest-count-ask-fields';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';
import { SupplierSubmit } from '@/app/vendor-dashboard/_components/supplier-submit';
import { ActionButton } from '@/components/action-button';
import { TEMPLATE_MONEY, TEMPLATE_SUBLINE } from '@/app/_components/template-rows';
import { formatCount } from '@/lib/format-number';
import { supplierChangeOrderHref } from '@/lib/chat-plus';
import { formatPhp } from '@/lib/php';
import type { PaxSurchargeProposal } from '@/lib/pax';
import { CLIENT_IS_NOT_YOURS } from '@/lib/vendor-duties';
import { vendorWithdrawChangeOrder } from '../../../clients/[eventId]/actions';
import { acceptPaxSurcharge, declinePaxSurcharge } from '../pax-actions';

const signed = (n: number) => `${n > 0 ? '+' : '−'}${formatPhp(Math.abs(n))}`;

const LINE = `mt-1 ${TEMPLATE_SUBLINE}`;

/**
 * 👥 THE GUEST COUNT CHANGED, for the shop. A booked total never moves by itself (owner 2026-11-21): the shop sends the
 * difference and the couple answers, or the shop holds its price. With no agreed number nothing can be charged by itself:
 * a booking's own "Propose a change" is the road, and before a booking a changed quote says it.
 */
export function GuestCountChange({ change: p, threadId, eventId, mayAnswer, returnPath }: {
  change: PaxSurchargeProposal;
  threadId: string;
  eventId: string;
  mayAnswer: boolean;
  returnPath: string;
}) {
  const live = <><span className="font-semibold">{formatCount(p.livePax)}</span> guests</>;
  const per = p.block > 1 ? `each ${formatCount(p.block)} added guests` : 'each added guest';
  return (
    // It needs an answer, so it is the one thing here that may wear a frame (rule 2): the warm surface.
    <div className="rounded-[var(--m-r-lg)] bg-[color:var(--m-paper-2)] p-4" data-guest-count-change={p.state}>
      <p className="text-sn-lg font-semibold text-ink">Guest count changed — {p.label}</p>
      {p.state === 'waiting' && p.waiting ? (
        <>
          <p className={LINE}>
            You sent <span className={`whitespace-nowrap ${TEMPLATE_MONEY}`}>{signed(p.waiting.deltaPhp)}</span> for {formatCount(p.waiting.pax)} guests. The couple has not answered yet.
          </p>
          {p.waiting.pax === p.livePax ? null : <p className={LINE}>They are at {live} now: take it back to send a new one.</p>}
        </>
      ) : p.state === 'no_number' ? (
        <>
          <p className={LINE}>Now {live}. No guest number was agreed.</p>
          <p className={LINE}>Propose a change if the price should follow the guests.</p>
        </>
      ) : p.state === 'not_booked' ? (
        <>
          <p className={LINE}>Now {live}{p.quoteBasePax === null ? '. No guest number was agreed.' : `, and your price covers ${formatCount(p.quoteBasePax)}.`}</p>
          <p className={LINE}>Send a changed quote if the price should follow the guests.</p>
        </>
      ) : (
        <>
          <p className={LINE}>Now {live}, and the agreed price covers {formatCount(p.quoteBasePax ?? 0)}.</p>
          <p className={LINE}>
            At {formatPhp(p.ratePhp)} for {per}{p.agreedBefore === 0 ? null : <>, with {formatPhp(p.agreedBefore)} agreed before</>}, the difference is{' '}
            <span className={`whitespace-nowrap ${TEMPLATE_MONEY}`}>{signed(p.delta)}</span>.
          </p>
          <p className={LINE}>The total changes only when the couple says yes.</p>
        </>
      )}
      {!mayAnswer ? (
        <p className="mt-3 text-sm text-ink" data-guest-count-who="">
          {CLIENT_IS_NOT_YOURS}
        </p>
      ) : p.state === 'waiting' && p.waiting ? (
        <NotThroughForm action={vendorWithdrawChangeOrder} className="mt-3">
          <input type="hidden" name="event_id" value={eventId} />
          <input type="hidden" name="change_order_id" value={p.waiting.changeOrderId} />
          <input type="hidden" name="return_to" value={returnPath} />
          <SupplierSubmit tone="neutral" icon={<Undo2 aria-hidden strokeWidth={1.9} />} label="Take it back" pendingLabel="Taking it back…" className="!min-h-11" />
        </NotThroughForm>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {p.state === 'ask' ? (
            <NotThroughForm action={acceptPaxSurcharge}>
              <GuestCountAskFields eventVendorId={p.eventVendorId} threadId={threadId} livePax={p.livePax} deltaPhp={p.delta} />
              {/* Rule 3 · outlined — the composer's Send stays the screen's one filled button. */}
              <SupplierSubmit tone="ok" icon={<Send aria-hidden strokeWidth={1.9} />} label={`Send to the couple · ${signed(p.delta)}`} pendingLabel="Sending…" className="!min-h-11" />
            </NotThroughForm>
          ) : null}
          {/* A booked quote cannot be changed: a booking changes through its change order. */}
          {p.state === 'no_number' ? <ActionButton tone="ok" icon={<FilePlus2 aria-hidden strokeWidth={1.9} />} label="Propose a change" href={supplierChangeOrderHref(eventId)} className="!min-h-11" /> : null}
          <NotThroughForm action={declinePaxSurcharge}>
            <input type="hidden" name="event_vendor_id" value={p.eventVendorId} />
            <input type="hidden" name="thread_id" value={threadId} />
            <SupplierSubmit
              tone="neutral"
              icon={p.state === 'ask' ? <Undo2 aria-hidden strokeWidth={1.9} /> : <CircleCheck aria-hidden strokeWidth={1.9} />}
              label={p.state === 'ask' ? 'Hold price' : 'Keep the price'}
              pendingLabel="Holding…"
              className="!min-h-11"
            />
          </NotThroughForm>
        </div>
      )}
    </div>
  );
}
