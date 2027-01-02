import { manilaDayKey } from '@/lib/manila-clock';
import { Check, Clock, Flag, Info, Send } from 'lucide-react';
import type { ReactNode } from 'react';
import { namesPhrase, openAccounts } from '@/lib/payment-channels';
import { PaymentChannelName } from '@/app/_components/payment/payment-channel-name';
import { payPath } from '@/lib/pay-path';
import { ActionButton } from '@/components/action-button';
import { actionButtonClass } from '@/components/action-button-class';
import { CopyButton } from '@/app/_components/copy-button';
import { PAYMENT_STATUS_LABEL, formatPhp, type OrderRow, type PaymentRow, type PaymentStatus } from '@/lib/orders';
import type { PlatformSettingsRow } from '@/lib/platform-settings';
import { feeOrderDescriptionNow, bookingFeeErrorCopy, isFeeOrderPayable } from '@/lib/vendor-booking-fees';
import { disputeStateLine, type asDisputeStatus } from '@/lib/booking-fee-dispute';
import { SubmitButton } from '@/app/_components/submit-button';
import { DisputeNoteField } from '@/app/_components/dispute-note-field';
import { bookingFeeDispute } from '@/app/_actions/booking-fee-dispute-actions';
import { TOP_UP_WORDS, topUpPayLabel, type TopUpStage } from '@/lib/booking-fee-top-up';
import { formatDueDate } from '@/lib/booking-fee-disclosure';
import { manilaToday } from '@/lib/std-views';
import { PAID_BY_CREDIT } from '@/lib/booking-fee-carry';
import { feeOnHoldWords, BILL_SENT_WORDS, DO_NOT_SEND_AGAIN, paymentRefusedWords, paymentSoFar, paymentSoFarWords, RECEIPT_AGAIN, receiptAskedAgain, REST_WORDS } from '@/lib/payment-so-far';
import { ShopPill } from '../../_components/kit';
import { PartCard, PartFoot, PartList, PartNote, PartPage, PartPin, PartRef, PartRow, PartSec, PartText, PartTop, setTwo } from '../../_components/set-two/parts';
import { MONEY_NOT_OWED, ReadFailedBody } from '../../_components/set-two/read-failed';
import { feeStatusTone, feeStatusWord } from '../booking-fees-body';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

const ROUTE = '/vendor-dashboard/booking-fees/[orderId]';
const COLUMN = 'mx-auto w-full tab:max-w-3xl';

/** The fee could not be read (Honest state · new): the shell and the title stay, and say so. */
export function BookingFeeReadFailed({ orderId }: { orderId: string }) {
  return (
    <PartPage column={COLUMN} mark="booking-fee">
      <PartPin route={ROUTE} params={{ orderId }} title="Booking fee" />
      <ReadFailedBody mark="booking-fee">
        We couldn&rsquo;t load this fee right now. {MONEY_NOT_OWED}
      </ReadFailedBody>
    </PartPage>
  );
}

/**
 * One booking fee to pay, on the November look (owner-approved 21 Nov 2026, supplier pages set two, page 1): the bill's
 * facts in the top block with the amount large; Copy amount and Copy reference; Send your payment → the one payment
 * page, the main button in the thumb zone; the dispute's button inside its own box; the payment log. Drawn from the
 * page's reads (the lab draws it from fixtures). READ-ONLY on the fee.
 */
/** 💳 The bill's one line about paying while Maya is the route (plan #8939 § 8 item 4; drawing C's "QR Ph · Card"). */
export const MAYA_ROUTE_LINE = 'Pay it on the payment page with QR Ph or a card. It moves to paid by itself.';

export function BookingFeeBody({
  orderId,
  order,
  headlineTotal,
  payable,
  foundLine,
  carryLine = null,
  lastDayLine = null,
  givenBackLine = null,
  paidByCredit = false,
  topUp,
  pointer,
  settings,
  disputeStatus,
  disputeViewCount,
  decisionNote,
  canDispute,
  loggedPayments,
  screenshots,
  sentBy = {},
  search,
  mayaOpen = false,
  onHold = false,
  holdUnread = false,
}: {
  orderId: string;
  order: OrderRow;
  headlineTotal: number;
  payable: boolean;
  foundLine: string | null;
  /** ♻ `carryOnTheBill`: the fee, what a cancelled booking's fee already paid of it, and what is left. */
  carryLine?: string | null;
  /** 🤝 A booking registered after the event: the last day to pay (`afterEventLastDay`). */
  lastDayLine?: string | null;
  /** ↩ `givenBackOnTheBill`: the fee was given back, or this is the new bill after that. */
  givenBackLine?: string | null;
  /** ♻ A late credit paid the whole open bill (`billPaidByCredit`): it reads paid, not cancelled. */
  paidByCredit?: boolean;
  /** The booking ended and Setnayan checks that it is off: nothing to pay now (owner 30 Dec 2026). */
  onHold?: boolean;
  /** Whether it is on hold could not be read: nothing is asked for until it can. */
  holdUnread?: boolean;
  topUp: { stage: TopUpStage; dueOn: string | null } | null;
  /** The resolver's own sentence about what the payment page's code carries (`qrWords(...).pointer`). */
  pointer: ReactNode;
  settings: PlatformSettingsRow;
  disputeStatus: ReturnType<typeof asDisputeStatus> | null;
  disputeViewCount: number | null;
  decisionNote: string | null;
  canDispute: boolean;
  loggedPayments: readonly (PaymentRow & { sent_by_other?: boolean })[];
  screenshots: Readonly<Record<string, string>>;
  /** Payments somebody else in the shop sent for this bill: their name, by account. */
  sentBy?: Readonly<Record<string, string>>;
  search: { logged?: string; error?: string; dispute?: string };
  /**
   * 💳 Maya is the route for this fee (`mayaRailOpen`, the pay page's own answer). Then the bill says nothing about a
   * transfer note, a reference to copy or a 24-hour check: Maya answers by itself (plan #8939 § 8 item 4). Absent or
   * false → today's backup-route words, unchanged.
   */
  mayaOpen?: boolean;
}) {
  const totals = { headlineTotal };
  const feeWords = { pointer };
  const dispute = { decision_note: decisionNote };
  const paymentScreenshotMap = screenshots;
  // What was sent or received already. While a payment is being checked the bill asks for nothing; once a part was
  // received it asks for the rest only. Neither has a button: the payment page is closed, or would ask for the full bill.
  const soFar = payable ? paymentSoFar(loggedPayments, totals.headlineTotal) : null;
  // We asked for a clearer receipt: the bill asks for that alone, never for the money again.
  const again = payable && !soFar ? receiptAskedAgain(loggedPayments) : null;
  // The last payment was not confirmed: the bill says why, and is to pay again.
  const refused = payable ? paymentRefusedWords(loggedPayments) : null;
  const covered = soFar !== null && soFar.leftPhp === 0;
  const asksRest = soFar !== null && soFar.sentPhp === 0 && !covered;
  const toSendPhp = asksRest ? soFar.leftPhp : totals.headlineTotal;
  // The pill's word: the same four as the list's (`BILL_SENT_WORDS`), else what the bill's own status says.
  const sent = !isFeeOrderPayable(order.status) ? null : !payable ? (onHold ? 'held' : 'unread') : again ? 'receipt' : soFar && !asksRest ? 'checking' : null;
  const sendLabel = again
    ? BILL_SENT_WORDS.receipt.button
    : topUp
    ? topUpPayLabel(topUp.dueOn, manilaToday())
    : mayaOpen
      ? `Pay ${formatPhp(totals.headlineTotal)}`
      : 'Send your payment';

  return (
    <PartPage column={COLUMN} mark="booking-fee">
      <PartPin
        route={ROUTE}
        params={{ orderId }}
        title={<>Reference {order.reference_code}</>}
        end={
          paidByCredit ? (
            <ShopPill tone="success">{PAID_BY_CREDIT}</ShopPill>
          ) : (
            <ShopPill tone={feeStatusTone(order.status)}>{sent ? BILL_SENT_WORDS[sent].pill : feeStatusWord(order.status)}</ShopPill>
          )
        }
      />

      {/* First on the page: under the payment details it sat below the pinned button, out of sight on a phone. */}
      {onHold ? (
        <PartNote tone="plain" icon={Clock} role="status">
          <span data-fee-on-hold="">{feeOnHoldWords(headlineTotal)}</span>
        </PartNote>
      ) : null}
      {holdUnread && !payable ? (
        <PartNote tone="warn" icon={Info} role="alert">
          <span data-fee-hold-unread="">We couldn’t check this bill just now. Please don’t send anything yet. Open this page again in a moment.</span>
        </PartNote>
      ) : null}
      {soFar ? (
        <PartNote tone={covered ? 'ok' : 'warn'} icon={covered ? Check : Clock} role="status">
          <span data-paid-so-far={covered ? 'covers' : asksRest ? 'received' : 'sent'}>{paymentSoFarWords(soFar)}</span>
        </PartNote>
      ) : null}
      {again ? (
        <PartNote tone="warn" icon={Info} role="status">
          <span data-receipt-again="">
            <strong>{RECEIPT_AGAIN}</strong> {again.notice ? <span className="whitespace-pre-wrap">{again.notice} </span> : null}
            {DO_NOT_SEND_AGAIN}
          </span>
        </PartNote>
      ) : null}
      {refused ? (
        <PartNote tone="warn" icon={Info} role="status">
          <span data-payment-refused="" className="whitespace-pre-wrap">{refused}</span>
        </PartNote>
      ) : null}
      {search.logged === '1' && !soFar && !again && !refused ? (
        <PartNote tone="ok" icon={Check} role="status">
          Payment logged. Our team reconciles within 24 hours and your fee moves to paid — no action needed on your end.
        </PartNote>
      ) : null}
      {/* 🚨 WAS `decodeURIComponent(search.error)` RENDERED DIRECTLY. A fixed code lookup is the difference between
          showing our own sentence and showing whatever a stranger put in a link, on the screen where a supplier sends
          us money. An unknown code renders nothing at all. */}
      {bookingFeeErrorCopy(search.error) ? (
        <PartNote tone="warn" icon={Info} role="alert">
          {bookingFeeErrorCopy(search.error)}
        </PartNote>
      ) : null}

      <div className={setTwo.twoCol}>
        <div className={setTwo.col}>
          <PartTop kicker={<>Order {order.public_id}</>}>
            <p className="mt-1 whitespace-pre-wrap">{feeOrderDescriptionNow(order.description, order.status, { mayaOpen, nothingSent: sent !== 'checking' })}</p>
            {foundLine ? (
              <p data-found-you="" className="mt-1.5 font-bold !text-sn-accent">
                ★ {foundLine}
              </p>
            ) : null}
            {lastDayLine ? (
              <p data-fee-last-day="" className="mt-1.5">
                {lastDayLine}
              </p>
            ) : null}
            {givenBackLine ? (
              <p data-fee-given-back="" className="mt-1.5">
                {givenBackLine}
              </p>
            ) : null}
            {carryLine ? (
              <p data-fee-carry="" className="mt-1.5">
                {carryLine}
              </p>
            ) : null}
            <div className="mt-3">
              <span className={setTwo.kicker}>{payable && !soFar && !again ? 'Amount to send' : 'Booking fee'}</span>
              <div className={setTwo.big}>{formatPhp(totals.headlineTotal)}</div>
            </div>
            {payable && !mayaOpen && !soFar && !again ? (
              <p className="mt-1.5">
                Up for verification — once you pay and we confirm it (within 24 hours), this fee moves to paid
                automatically.
              </p>
            ) : null}
          </PartTop>
          {/* 💸 A top-up may be settled EARLY — before the event day the note and the main button both say so. */}
          {topUp ? (
            <PartNote tone={topUp.stage === 'overdue' ? 'danger' : 'warn'} icon={Clock} role="status">
              <span data-top-up-stage={topUp.stage}>
                <strong>
                  {TOP_UP_WORDS.badge[topUp.stage]}
                  {topUp.dueOn ? ` · the event day, ${formatDueDate(topUp.dueOn)}` : ''}
                </strong>
                <br />
                {topUp.stage === 'held'
                  ? 'Your quote rose, so your booking fee grows by this top-up. Nothing closes before the event day — you may settle it early.'
                  : topUp.stage === 'due_today'
                    ? 'Due today. Nothing closes today; settle it before tomorrow to keep the event open.'
                    : 'Overdue. The event stays closed until it is settled — your chat with the hosts stay open.'}
              </span>
            </PartNote>
          ) : null}
          {order.admin_notes ? (
            <PartCard>
              <h3>Note from Setnayan</h3>
              <p className="!mb-0 whitespace-pre-wrap">{order.admin_notes}</p>
            </PartCard>
          ) : null}

          {asksRest || (payable && !mayaOpen && !soFar && !again) ? (
            <section>
              <PartSec>Payment instructions</PartSec>
              <PartList>
                {/* ⚖ THE COPY VALUE KEEPS ITS CENTAVOS AND IS NEVER ROUNDED. GCash and BDO both accept a centavo
                    amount; rounding either way leaves an admin reconciling a transfer against a number nobody
                    recorded. `.toFixed(2)` is the same two decimals the /pay QR carries in EMV tag 54
                    (lib/pay-amount.ts), so what a supplier PASTES and what their wallet PRE-FILLS are the same. */}
                <PartRow
                  title={<span className="text-[17px] tabular-nums">{formatPhp(toSendPhp)}</span>}
                  sub="Amount to send"
                  end={<CopyButton value={toSendPhp.toFixed(2)} label="Copy" />}
                />
                <PartRow
                  title={<span className="text-[17px]">{order.reference_code}</span>}
                  sub="Reference code"
                  end={<CopyButton value={order.reference_code} label="Copy" />}
                />
              </PartList>
              {/* 🔁 THE SECOND PAYMENT SURFACE THAT SAT HERE IS GONE (2026-09-20) — it printed STATIC QR codes that
                  carry no amount (the ₱0 scan the owner hit on this lane). The facts of the bill stay; sending the
                  money happens on /pay, which mints the code with the figure inside — see "Paying this fee". */}
              <PartText>
                {asksRest ? (
                  REST_WORDS
                ) : (
                  <>
                    Include the <strong>reference code</strong> in your transfer note so we can match it to this fee.
                  </>
                )}
              </PartText>
            </section>
          ) : null}
        </div>

        <div className={setTwo.col}>
          {/* ── SENDING THE MONEY LIVES ON THE ONE PAYMENT PAGE (owner 2026-08-21). ⚖ Nothing is typed there: the receipt is
              uploaded and its reference is read off it (owner 2026-11-17, over the 2026-08-06 typed reference). */}
          {payable && !soFar ? (
            <section>
              <PartSec>{again ? 'Your receipt' : 'Paying this fee'}</PartSec>
              {again ? (
                <PartText>Send the whole receipt of the payment you made. The page opens where you upload it.</PartText>
              ) : mayaOpen ? (
                // 💳 Maya is the route (plan #8939 § 8 item 4, drawing C): QR Ph first, card second; Maya answers by itself.
                <PartText>{MAYA_ROUTE_LINE}</PartText>
              ) : (
                <PartText>
                  {feeWords.pointer} Have your {namesPhrase(openAccounts(settings).map((a) => a.label), 'bank or e-wallet')}{' '}
                  receipt to hand — you upload a screenshot of it there, and we read the rest.
                </PartText>
              )}
              <PartFoot mark="booking-fee-pay" label={again ? 'Send the receipt' : 'Pay this fee'}>
                <ActionButton
                  href={payPath(order.reference_code)}
                  tone="brand"
                  main
                  icon={<Send aria-hidden />}
                  label={sendLabel}
                  className="w-full tab:w-auto"
                />
              </PartFoot>
            </section>
          ) : null}

          {disputeStatus ? (
            <section data-fee-dispute={disputeStatus}>
              <PartSec>Your dispute</PartSec>
              <PartText>{disputeStateLine(disputeStatus, disputeViewCount, dispute.decision_note)}</PartText>
            </section>
          ) : search.dispute === 'error' || search.dispute === 'not_disputable' ? (
            <PartNote tone="warn" icon={Info} role="alert">
              {search.dispute === 'not_disputable'
                ? 'This fee can no longer be disputed here — it is not an open bill.'
                : 'We could not send your dispute just now. Nothing has changed. Please try again.'}
            </PartNote>
          ) : null}

          {canDispute ? (
            <section data-fee-dispute-form="">
              <PartSec>Think this fee is wrong?</PartSec>
              <PartCard>
                <p>If this client did not find you through Setnayan, tell us and we will look at it.</p>
                <NotThroughForm action={bookingFeeDispute} className="space-y-3">
                  <input type="hidden" name="op" value="open" />
                  <input type="hidden" name="order_id" value={order.order_id} />
                  <DisputeNoteField name="What happened?" empty="Optional" fieldName="reason" />
                  <div className="flex justify-end">
                    <SubmitButton pendingLabel="Sending…" className={actionButtonClass('neutral')}>
                      <Flag aria-hidden strokeWidth={1.9} />
                      <span>Dispute this fee</span>
                    </SubmitButton>
                  </div>
                </NotThroughForm>
              </PartCard>
            </section>
          ) : null}

          <section>
            <PartSec>Payment log</PartSec>
            {/* 🧾 RW-37: the bill's own placeholder row is not a payment — it used to read "PAID <today> · PENDING REVIEW". */}
            {loggedPayments.length === 0 ? (
              <PartText>Nothing logged yet.</PartText>
            ) : (
              <PartList>
                {loggedPayments.map((p) => (
                  <PartRow
                    key={p.payment_id}
                    wrap
                    title={
                      <>
                        {formatPhp(p.amount_php)}
                        <PartRef>
                          · <PaymentChannelName settings={settings} channel={p.channel} />
                          {p.reference_number ? ` · ref ${p.reference_number}` : ''}
                        </PartRef>
                      </>
                    }
                    sub={
                      <>
                        Paid {p.paid_at}
                        {p.sent_by_other ? ` · sent by ${sentBy[p.user_id] ?? 'someone in your shop'}` : ''}
                        {p.reviewed_at ? ` · reviewed ${manilaDayKey(p.reviewed_at)}` : ''}
                        {p.screenshot_url && paymentScreenshotMap[p.payment_id] ? (
                          <>
                            {' · '}
                            <a href={paymentScreenshotMap[p.payment_id]} target="_blank" rel="noreferrer" className="text-[rgb(var(--color-link))] underline">
                              Screenshot
                            </a>
                          </>
                        ) : null}
                      </>
                    }
                    end={<ShopPill tone={paymentStatusTone(p.status)}>{PAYMENT_STATUS_LABEL[p.status]}</ShopPill>}
                  />
                ))}
              </PartList>
            )}
          </section>
        </div>
      </div>
    </PartPage>
  );
}

/** A logged payment's status as a pill word in the supplier tokens. */
function paymentStatusTone(status: PaymentStatus): 'warn' | 'success' | 'danger' {
  if (status === 'matched') return 'success';
  if (status === 'rejected') return 'danger';
  return 'warn'; // pending · resubmit_requested — both wait on somebody
}
