'use client';

import type { ComponentProps } from 'react';
import { vendorAnswerDateChange } from '@/app/vendor-dashboard/clients/[eventId]/actions';
import { bookingEndSaid, type BookingEndOutcome } from '@/lib/booking-end';
import { BookingEndPanel, EndAskForm, type BookingEndPresser } from './booking-end';

/** The shop's press goes through its one answer action (`booking_end` in the form); it answers instead of landing. */
const press: BookingEndPresser = async (form) =>
  ((await vendorAnswerDateChange(form)) as unknown as BookingEndOutcome | undefined) ?? bookingEndSaid(null, '');

type Props = Omit<ComponentProps<typeof BookingEndPanel>, 'press'>;
export const ShopBookingEndPanel = (p: Props) => <BookingEndPanel {...p} press={press} />;
export const ShopEndAskForm = (p: Props) => <EndAskForm {...p} press={press} />;
