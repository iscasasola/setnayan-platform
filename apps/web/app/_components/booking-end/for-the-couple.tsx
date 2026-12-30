'use client';

import type { ComponentProps } from 'react';
import { cancelBookingAsHost } from '@/app/dashboard/[eventId]/vendors/actions';
import { bookingEndSaid } from '@/lib/booking-end';
import { routes } from '@/lib/routes';
import { BookingEndPanel, EndAskDoor, type BookingEndPresser } from './booking-end';

/** The hosts' press goes through their one cancel action (`booking_end` in the form). */
const press: BookingEndPresser = async (form) => {
  const r = await cancelBookingAsHost(form);
  return r.status === 'booking_end' ? r.outcome : bookingEndSaid(null, '');
};

type Props = Omit<ComponentProps<typeof BookingEndPanel>, 'press' | 'onward'>;
/** An ended booking has its way on, for who may ask: the chat, where their quote asks this shop again, or the Suppliers page. */
export const CoupleBookingEndPanel = (p: Props) => (
  <BookingEndPanel
    {...p}
    press={press}
    onward={p.reader.mayAsk ? { again: `${routes.dashboard.vendors.workspace(p.eventId, p.read.mainLine)}?tab=chat`, find: routes.dashboard.vendors.index(p.eventId) } : null}
  />
);
export const CoupleEndAskDoor = (p: Props) => <EndAskDoor {...p} press={press} />;
