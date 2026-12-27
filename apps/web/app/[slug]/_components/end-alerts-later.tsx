'use client';

import { useEffect } from 'react';
import { watchAlertsEnd } from '@/lib/guest-alerts-end';
import { saveGuestPushSubscription } from '../seat/actions/guest-push-actions';

/** 🔕 Ends this phone's guest alerts after a sign-out with no signal, and when they were turned off in the browser (`watchAlertsEnd`). */
export function EndAlertsLater({ eventId }: { eventId: string }) {
  useEffect(() => watchAlertsEnd(eventId, (end) => saveGuestPushSubscription({ end })), [eventId]);
  return null;
}
