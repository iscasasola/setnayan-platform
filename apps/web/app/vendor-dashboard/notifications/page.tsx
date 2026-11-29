import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { readOwnNotifications } from '@/lib/notifications';
import { COUPLE_ONLY_NOTICE_TYPES } from '@/lib/couple-supplier-notices';
import { fetchNotificationEventPlaces } from '@/lib/notification-places';
import { placeWhoFromSwitcher } from '@/lib/notification-place';
import { getSwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { NotificationsView } from './notifications-view';

export const metadata = { title: 'Notifications · Supplier' };

/**
 * /vendor-dashboard/notifications — Settings › Notifications › RECENT (simpler supplier dashboard step 6; prototype
 * SCREENS.notifs). The shipped list (`NotificationsList`) and the shipped `markAllNotificationsRead`, under one
 * "Recent" line — including "Someone else was booked" (`inquiry_displaced`, DECISION_LOG 2026-10-10), whose label now
 * says it in those words. The push switch moved to Settings › Notifications, beside how email reaches you; one row here
 * points there. Reached from the bell, Settings and More's Settings.
 */
export default async function VendorNotificationsPage() {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // 📍 Each row's PLACE: one batch for the rows' events, and the account menu's facts the layout already read.
  // A refused read is said (A6-15), never "Nothing yet.". 📥 The shop's tray: a couple-only kind is the host's (N8).
  const [{ items, unread }, switcherData] = await Promise.all([
    readOwnNotifications(supabase, user.id, 50, COUPLE_ONLY_NOTICE_TYPES),
    getSwitcherData(user.id),
  ]);
  const events = unread ? null : await fetchNotificationEventPlaces(supabase, user.id, items);
  const returnTo = '/vendor-dashboard/notifications';

  return (
    <NotificationsView
      items={items}
      unread={unread}
      places={events ? { events, who: placeWhoFromSwitcher(switcherData) } : null}
      returnTo={returnTo}
    />
  );
}
