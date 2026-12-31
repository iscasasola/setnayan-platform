import { feeOnHoldWords, asksToBePaid, BILL_SENT_WORDS, type BillSent } from '@/lib/payment-so-far';
import { Check, Info, ReceiptText } from 'lucide-react';
import { ORDER_STATUS_LABEL, formatPhp, type OrderRow, type OrderStatus } from '@/lib/orders';
import { feeOrderDescriptionNow, feeOrderTotalPhp, isFeeOrderPayable, vendorBookingFeePayPath } from '@/lib/vendor-booking-fees';
import type { WaivedFeeCharge } from '@/lib/booking-fee-disclosure';
import { carryWaitingLine } from '@/lib/booking-fee-carry';
import { chargeIdFromBookingFeeLockServiceKey } from '@/lib/booking-fee-lock';
import type { BookingFeeSchedule } from '@/lib/booking-fee';
import { WaivedFeeRows } from '@/app/_components/booking-fee-notice';
import { BookingFeeLine } from '@/app/_components/booking-fee-line';
import { InfoTip } from '@/app/_components/info-tip';
import { FEE_FREE_DETAIL, FEE_FREE_RULE } from '@/lib/booking-fee-who-words';
import { OtherShopFees } from './other-shop-fees';
import { ShopPill, type ShopPillTone } from '../_components/kit';
import { PartList, PartNote, PartPage, PartPin, PartRef, PartRow, PartSec, PartText } from '../_components/set-two/parts';
import { MONEY_NOT_OWED, ReadFailedNote } from '../_components/set-two/read-failed';

const ROUTE = '/vendor-dashboard/booking-fees';

/** A bill's status as a pill WORD in the supplier tokens — never colour alone (supplier pages set two, page 1). */
export function feeStatusTone(status: OrderStatus): Exclude<ShopPillTone, 'action' | 'gold'> {
  if (status === 'awaiting_payment' || status === 'submitted') return 'warn';
  if (status === 'paid' || status === 'fulfilled') return 'success';
  return 'ink';
}

/** What the pill says. A bill nobody has paid is "To pay"; one with money on its way has words of its own (`BILL_SENT_WORDS`). */
export function feeStatusWord(status: OrderStatus): string {
  return isFeeOrderPayable(status) ? 'To pay' : ORDER_STATUS_LABEL[status];
}

function fmtDate(s: string) {
  return new Date(s).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });
}

/**
 * Booking fees — the list, on the November look (owner-approved 21 Nov 2026, supplier pages set two, page 1), drawn
 * from the page's reads (the lab draws it from fixtures). Due · Paid · Closed, then Waived; each row opens its fee.
 * Every amount is the order's own and every fee sentence is the live schedule's (`BookingFeeLine`) — nothing is typed.
 *
 *   `orders: null`  — the fee orders could not be read (the shipped words, plus Try again in place);
 *   `waived: null`  — the waived fees could not be read (Honest state · new): said in their place, never a missing
 *                     section that reads as "you had no free bookings".
 */
export function BookingFeesBody({
  orders,
  due,
  settled,
  closed,
  totalDue,
  waived,
  schedule,
  launchLine,
  freeRule,
  carryWaiting = 0,
  sent = new Map(),
  elsewhere = [],
}: {
  orders: readonly OrderRow[] | null;
  due: readonly OrderRow[];
  settled: readonly OrderRow[];
  closed: readonly OrderRow[];
  /** null = the total could not be read. */
  totalDue: number | null;
  waived: readonly WaivedFeeCharge[] | null;
  schedule: BookingFeeSchedule | null;
  launchLine: string | null;
  /** #8086: the in-app free rule the empty state's fee line carries. */
  freeRule?: string;
  /** ♻ Centavos paid on a cancelled booking, waiting for the next fee. null = could not be read, and is said. */
  carryWaiting?: number | null;
  /** What was already sent for a due bill (`readBillsSent`). */
  sent?: ReadonlyMap<string, BillSent>;
  /** Their other shops with a fee to pay. */
  elsewhere?: ReadonlyArray<{ id: string; name: string }>;
}) {
  // A bill whose payment we are checking is not one to pay: it has its own heading and no part in the total.
  const checking = due.filter((o) => sent.get(o.order_id) === 'checking');
  // A booking that ended: its bill waits for Setnayan's answer, and nothing is to pay meanwhile.
  const onHold = due.filter((o) => sent.get(o.order_id) === 'held');
  const toPay = due.filter((o) => asksToBePaid(sent.get(o.order_id)));
  const unsure = toPay.some((o) => sent.get(o.order_id) === 'unread');
  const carryLine = carryWaiting === null ? null : carryWaitingLine(carryWaiting);
  // A fee an earlier one paid is not a waiver, so it has its own heading.
  const nothingOwed = [
    { title: 'Paid by a fee that carried over', charges: waived?.filter((c) => c.reason === 'carry') ?? [] },
    { title: 'Waived — nothing owed', charges: waived?.filter((c) => c.reason !== 'carry') ?? [] },
  ];
  // A bill a late credit paid in full is listed there, once; its closed order would read as cancelled.
  const paidByCredit = new Set(nothingOwed[0]?.charges.map((c) => c.chargeId));
  return (
    <PartPage column="mx-auto w-full tab:max-w-3xl" mark="booking-fees">
      <PartPin route={ROUTE} title="Booking fees" />

      {launchLine ? (
        <PartText>
          <span data-fees-launch-offer="">{launchLine}</span>
        </PartText>
      ) : null}

      <PartText>
        <span data-fees-own-clients="">
          <InfoTip label={FEE_FREE_RULE} ariaLabel="About free bookings">
            {FEE_FREE_DETAIL}
          </InfoTip>
        </span>
      </PartText>

      {carryLine ? (
        <PartNote tone="ok" icon={Check}>
          <span data-fees-carry="">{carryLine}</span>
        </PartNote>
      ) : carryWaiting === null ? (
        <ReadFailedNote mark="booking-fees-carry">
          We couldn&rsquo;t check for a fee carried over from a cancelled booking. If you have one, it still comes off your next fee.
        </ReadFailedNote>
      ) : null}

      <OtherShopFees shops={elsewhere} />

      {toPay.length > 0 ? (
        <PartNote tone="warn" icon={ReceiptText}>
          You have{' '}
          <strong>
            {toPay.length} unpaid {toPay.length === 1 ? 'fee' : 'fees'}
          </strong>
          {totalDue === null ? (
            <> — we couldn&rsquo;t load the total. Open each one below for the exact amount.</>
          ) : (
            <>
              {' '}
              totalling <strong>{formatPhp(totalDue)}</strong>.
            </>
          )}
          {unsure ? <> {BILL_SENT_WORDS.unread.line}</> : null}
        </PartNote>
      ) : null}

      {orders === null ? (
        <ReadFailedNote mark="booking-fees">
          <strong>We couldn&rsquo;t load your booking fees right now.</strong> {MONEY_NOT_OWED} Refresh in a moment.
        </ReadFailedNote>
      ) : orders.length === 0 ? (
        <PartNote tone="plain" icon={ReceiptText}>
          <strong>Nothing to pay yet.</strong>{' '}
          <BookingFeeLine fee={schedule} leadStyle={{ color: 'rgb(var(--color-ink))' }} freeRule={freeRule} /> A free booking fee ticket pays
          your next fee by itself.
        </PartNote>
      ) : (
        <>
          <FeeGroup title="Due" tone="warn" orders={toPay} sent={sent} unpaid />
          <FeeGroup title="Being checked" tone="warn" orders={checking} sent={sent} />
          <FeeGroup title="On hold" orders={onHold} sent={sent} say={(o) => feeOnHoldWords(feeOrderTotalPhp(o))} />
          <FeeGroup title="Paid" tone="ok" orders={settled} />
          <FeeGroup title="Closed" orders={closed.filter((o) => !paidByCredit.has(chargeIdFromBookingFeeLockServiceKey(o.service_key) ?? ''))} />
        </>
      )}

      {/* THE FREE BOOKINGS, PRICED — outside the orders branch on purpose: a shop with no bill at all still has free
          bookings worth naming. An unread list is SAID (Honest state · new), never a section that is simply absent. */}
      {waived === null ? (
        <>
          <PartSec>Waived — nothing owed</PartSec>
          <ReadFailedNote mark="booking-fees-waived">
            We couldn&rsquo;t load your waived fees just now.
            {orders !== null ? ' Your other fees above are correct.' : null}
          </ReadFailedNote>
        </>
      ) : waived.length > 0 ? (
        nothingOwed.map((g) =>
          g.charges.length > 0 ? (
            <section key={g.title}>
              <PartSec>{g.title}</PartSec>
              <div className="px-3 pt-2 tab:px-0">
                <WaivedFeeRows charges={g.charges} />
              </div>
            </section>
          ) : null,
        )
      ) : null}
    </PartPage>
  );
}

function FeeGroup({ title, tone, orders, sent, say, unpaid = false }: { title: string; tone?: 'warn' | 'ok'; orders: readonly OrderRow[]; sent?: ReadonlyMap<string, BillSent>; say?: (o: OrderRow) => string; unpaid?: boolean }) {
  const said = (o: OrderRow) => {
    const at = sent?.get(o.order_id);
    return at ? BILL_SENT_WORDS[at].pill : null;
  };
  if (orders.length === 0) return null;
  return (
    <section>
      <PartSec tone={tone}>{title}</PartSec>
      <PartList>
        {orders.map((o) => (
          <PartRow
            key={o.order_id}
            href={vendorBookingFeePayPath(o.order_id)}
            mark={o.order_id}
            title={
              <>
                {formatPhp(feeOrderTotalPhp(o))}
                <PartRef>{o.reference_code}</PartRef>
              </>
            }
            sub={say ? say(o) : `${feeOrderDescriptionNow(o.description, o.status, { nothingSent: unpaid }) || 'Setnayan booking fee'} · ${fmtDate(o.created_at)}`}
            end={<ShopPill tone={feeStatusTone(o.status)}>{said(o) ?? feeStatusWord(o.status)}</ShopPill>}
          />
        ))}
      </PartList>
    </section>
  );
}
