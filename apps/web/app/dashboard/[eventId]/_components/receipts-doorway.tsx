import { routes } from '@/lib/routes';
import { RECEIPT_LINE, receiptTitle, type ReceiptAsk } from '@/lib/received-everything';
import { HomeTodayItem } from './home-parts';

/** ✓ After the day: one line for each supplier who waits for the hosts' "Yes, I got everything". A failed read says so. */
export function ReceiptsDoorway({ eventId, read }: { eventId: string; read: readonly ReceiptAsk[] | null }) {
  if (read === null) {
    return <HomeTodayItem href={routes.dashboard.vendors.index(eventId)} tone="warn" words="We couldn’t check whether a supplier is waiting for your yes" tail="Open Suppliers" dataAttr={['data-receipt-ask', 'unread']} />;
  }
  return read.map((r) => (
    <HomeTodayItem key={r.eventVendorId} href={routes.dashboard.vendors.review(eventId, r.eventVendorId)} words={receiptTitle(r.shop)} tail={RECEIPT_LINE} dataAttr={['data-receipt-ask', 'ask']} />
  ));
}
