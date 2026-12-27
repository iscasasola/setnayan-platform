'use client';

/**
 * 🤝 "REGISTER THIS AS A BOOKING" — a shop the couple met on Setnayan, asked after the event (`lib/work-credits.ts`).
 * Everything is read before the yes: why it is a booking, the price, the fee, the last day to pay and the couple's gift.
 * While the fee waits, the same sheet holds the bill. Every rule is the database's (`work_credit_register`).
 */
import { useId, useRef, useState } from 'react';
import { Check, PencilLine, Receipt, Send, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { BookingFeeNotice } from '@/app/_components/booking-fee-notice';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { Sheet } from '@/app/_components/sheet';
import { AgreeGiftPicker } from '@/app/vendor-dashboard/clients/[eventId]/_components/agree-gift-picker';
import type { ShopCredit, ShopCreditDeal } from '@/lib/work-credits';

export type CreditSend = (op: string, r: ShopCredit, more: FormData | null) => void;

export function WorkCreditBooking({ credit, deal, open, busy, said, onClose, onNo, send }: {
  credit: ShopCredit;
  deal: ShopCreditDeal;
  open: boolean;
  busy: boolean;
  said: { ok: boolean; text: string } | null;
  onClose: () => void;
  onNo: () => void;
  send: CreditSend;
}) {
  const titleId = useId();
  const form = useRef<HTMLFormElement>(null);
  const [doubting, setDoubting] = useState(false);
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const waiting = credit.status === 'waiting';
  const ready = deal.price.state === 'ready';
  const fields = (o: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(o)) fd.set(k, v);
    return fd;
  };
  const line = 'mt-3 text-sn-md text-ink';

  return (
    <Sheet open={open} onClose={onClose} labelledById={titleId}>
      <div className="px-4 pb-6" data-credit-booking={credit.status}>
        <h2 id={titleId} className="pr-12 pt-1 text-sn-xl font-semibold text-ink">
          {waiting ? 'Waiting for the booking fee' : 'Register this as a booking'}
        </h2>
        <p className="mt-1 break-words text-sn-md text-ink/70">{credit.eventName}</p>
        {/* The price lines below say the rest themselves; only a refusal, or what to do next, is repeated here. */}
        {said && (!said.ok || waiting) ? (
          <p role={said.ok ? 'status' : 'alert'} className={`mt-2 text-sn-md ${said.ok ? 'text-[rgb(var(--color-ok))]' : 'text-[rgb(var(--color-danger))]'}`}>
            {said.text}
          </p>
        ) : null}
        <p className={line} data-credit-reason="">{deal.reason}</p>

        {deal.price.state === 'none' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send('creditprice', credit, fields({ say: 'shop_set', price }));
            }}
            className="mt-3"
          >
            <FormRows width="short">
              <TypedRow name="The price" value={price} amount centavos required onType={setPrice} onKeep={(t) => setPrice(t)} data="credit-price" />
            </FormRows>
            <p className="mt-1 text-sn-sm text-ink/70">The hosts are asked if this is right. The booking fee is worked out from it.</p>
            <div className="mt-3">
              <ActionButton tone="brand" main icon={Send} label="Send the price" type="submit" disabled={busy || price.trim() === ''} />
            </div>
          </form>
        ) : (
          <p className={line} data-credit-price="">
            Price: <b className="font-semibold tabular-nums">{deal.price.text}</b>
            {deal.price.fromQuote ? ' · your last quote sent before the event ended' : null}
          </p>
        )}
        {deal.price.state === 'asked' ? <p className={line}>The hosts are asked if this is right. We tell you when they answer.</p> : null}
        {deal.price.state === 'checking' ? <p className={line}>Setnayan is checking this price. You can answer once that is done.</p> : null}

        <BookingFeeNotice disclosure={deal.fee} />
        {deal.lastDay ? <p className={line} data-credit-last-day="">{deal.lastDay}</p> : null}

        {!waiting && ready ? (
          <form
            ref={form}
            onSubmit={(e) => {
              e.preventDefault();
              send('creditregister', credit, new FormData(e.currentTarget));
            }}
            className="mt-3"
          >
            {deal.gifts ? (
              <AgreeGiftPicker basis={deal.gifts} afterEvent />
            ) : (
              <p role="alert" className="text-sn-md text-warn">We couldn&rsquo;t read your gifts. Reload the page to try again.</p>
            )}
            {deal.papicOff ? <p className="mb-3 text-sn-md text-ink" data-credit-papic-off="">{deal.papicOff}</p> : null}
            <ActionButton tone="brand" main icon={Check} label="Register this booking" type="submit" disabled={busy || !deal.gifts || !deal.fee} />
            {!deal.fee ? <p role="alert" className="mt-2 text-sn-md text-warn">We couldn&rsquo;t read the booking fee. Reload the page to try again.</p> : null}
          </form>
        ) : null}

        {waiting ? (
          <div className="mt-3">
            {deal.sent ? (
              <p className="text-sn-md text-ink">Payment sent. We check it within 24 hours, then your shop is listed.</p>
            ) : deal.payHref ? (
              <ActionButton tone="brand" main icon={Receipt} label="Pay the booking fee" href={deal.payHref} onClick={onClose} />
            ) : (
              <p className="text-sn-md text-ink">Your bill is being made. Reload the page in a minute.</p>
            )}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {!waiting && ready && deal.price.fromQuote && !doubting ? (
            <ActionButton tone="neutral" quiet icon={PencilLine} label="This price is wrong" disabled={busy} onClick={() => setDoubting(true)} />
          ) : null}
          {deal.sent ? null : <ActionButton tone="neutral" quiet icon={X} label={waiting ? 'Take my name off' : 'We did not work it'} disabled={busy} onClick={onNo} />}
        </div>
        {doubting && deal.price.fromQuote && ready ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send('creditprice', credit, fields({ say: 'shop_wrong', note }));
            }}
            className="mt-3"
          >
            <FormRows>
              <TypedRow name="What is wrong with it?" value={note} long maxLength={500} required openNow onType={setNote} onKeep={(t) => setNote(t)} data="credit-price-doubt" />
            </FormRows>
            <p className="mt-1 text-sn-sm text-ink/70">Setnayan reads this and sets the price. You can answer after that.</p>
            <div className="mt-3">
              <ActionButton tone="brand" main icon={Send} label="Send to Setnayan" type="submit" disabled={busy || note.trim() === ''} />
            </div>
          </form>
        ) : null}
      </div>
    </Sheet>
  );
}
