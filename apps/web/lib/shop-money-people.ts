import { formatCalendarDate } from '@/lib/event-date-words';

/** Who does the shop's money steps, when no name can be read. */
export const SHOP_MONEY_PEOPLE = 'the shop’s owner or a Shop Manager';

const start = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** `my_client_fee_state`'s answer: `open` · `sent` (being checked) · `paid` · `waived` · `none`. */
export type ClientFeeState = { state: string; dueOn: string | null };

/** The booking fee as an Account Manager reads it: where it stands and who pays it. Nothing to do = null. */
export function clientFeeLine(fee: ClientFeeState | null, who: string): string | null {
  if (fee?.state === 'sent') return 'The booking fee is sent and being checked.';
  if (fee?.state !== 'open') return null;
  return `The booking fee is not paid yet${fee.dueOn ? `, due ${formatCalendarDate(fee.dueOn)}` : ''}. ${start(who)} can pay it.`;
}

/** The person the shop's booking fees are billed to, when no name can be read. */
export const SHOP_FEE_PAYER = 'the shop’s owner';

/** After a yes by somebody else: who pays the fee. */
export const whoPaysTheBookingFee = (who: string) => `${start(who)} pays the booking fee, not you.`;

/** Under the fee named on a booking ask, for somebody who may answer the client but not pay for the shop. */
export const whoPaysTheFee = (who: string) => `${start(who)} pays this, not you.`;

/** Above a "did it arrive?" answer: the amount when they gave one. True for the owner and for any teammate. */
export const didItReachTheShop = (pesoText: string | null) => `Did ${pesoText ?? 'it'} reach the shop?`;

/** No way to be paid yet, said to somebody who may not add one. */
export const askForAWayToBePaid = (who: string) => `Your shop hasn’t added a way to be paid yet, so your clients can’t see where to pay. Ask ${who} to add one.`;

/** In place of "Record a refund", for a teammate who may not. */
export const whoRecordsARefund = (who: string) => `${start(who)} records a refund. Ask them.`;
