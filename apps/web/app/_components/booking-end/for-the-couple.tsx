'use client';

import type { ComponentProps } from 'react';
import { cancelBookingAsHost } from '@/app/dashboard/[eventId]/vendors/actions';
import { ContactShortlistVendorButton } from '@/app/dashboard/[eventId]/vendors/_components/contact-shortlist-vendor-button';
import { actionButtonClass } from '@/components/action-button';
import { ASK_THIS_SHOP_AGAIN } from '@/lib/cancelled-quote';
import { bookingEndSaid } from '@/lib/booking-end';
import { routes } from '@/lib/routes';
import { BookingEndPanel, EndAskDoor, type BookingEndPresser } from './booking-end';

/** The hosts' press goes through their one cancel action (`booking_end` in the form). */
const press: BookingEndPresser = async (form) => {
  const r = await cancelBookingAsHost(form);
  return r.status === 'booking_end' ? r.outcome : bookingEndSaid(null, '');
};

const AskAgain = ({ eventId, shop }: { eventId: string; shop: string }) => (
  <ContactShortlistVendorButton
    eventId={eventId}
    vendorProfileId={shop}
    askAgain={{}}
    label={ASK_THIS_SHOP_AGAIN}
    pendingLabel="Asking…"
    className={actionButtonClass('neutral', { extra: 'min-h-11' })}
    wrapperClassName=""
  />
);

type Props = Omit<ComponentProps<typeof BookingEndPanel>, 'press' | 'onward'>;
/** An ended booking has its way on, for who may ask: the one ask of a cancelled booking (`contactVendorProfile`; pressed twice it opens the chat and sends nothing new), or the Suppliers page. */
export const CoupleBookingEndPanel = (p: Props) => (
  <BookingEndPanel
    {...p}
    press={press}
    onward={p.reader.mayAsk ? { again: p.read.ask ? <AskAgain eventId={p.eventId} shop={p.read.ask.vendor_profile_id} /> : null, find: routes.dashboard.vendors.index(p.eventId) } : null}
  />
);
export const CoupleEndAskDoor = (p: Props) => <EndAskDoor {...p} press={press} />;
