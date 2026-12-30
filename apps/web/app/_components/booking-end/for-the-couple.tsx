'use client';

import type { ComponentProps } from 'react';
import { cancelBookingAsHost } from '@/app/dashboard/[eventId]/vendors/actions';
import { bookingEndSaid } from '@/lib/booking-end';
import { BookingEndPanel, EndAskDoor, type BookingEndPresser } from './booking-end';

/** The hosts' press goes through their one cancel action (`booking_end` in the form). */
const press: BookingEndPresser = async (form) => {
  const r = await cancelBookingAsHost(form);
  return r.status === 'booking_end' ? r.outcome : bookingEndSaid(null, '');
};

type Props = Omit<ComponentProps<typeof BookingEndPanel>, 'press'>;
export const CoupleBookingEndPanel = (p: Props) => <BookingEndPanel {...p} press={press} />;
export const CoupleEndAskDoor = (p: Props) => <EndAskDoor {...p} press={press} />;
