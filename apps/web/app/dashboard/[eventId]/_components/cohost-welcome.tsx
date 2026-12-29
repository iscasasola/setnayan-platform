import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { CohostWelcomeNotice } from './cohost-welcome-notice';

/**
 * cohost-welcome.tsx — "You are now a co-host for {user name}'s {event name}
 * {event type} event. You have access to the following: … (CONFIRM)".
 *
 * Owner 2026-09-28: when a joined guest is made a co-host "they will get a
 * notification … (CONFIRM)". The database writes that notice the moment the
 * seat goes live (`activate_guest_seats`, migration 20271251336140). This
 * panel is its CONFIRM step: it shows on ANY page of this event for as long as
 * the notice is unread — so a new co-host who opens the event from their Events
 * page, not the bell, still meets it once — and CONFIRM marks it read.
 *
 * CONFIRM acknowledges; it is not a yes/no. The access is already theirs.
 * Server-rendered, no script: it works in a viewer that runs no JavaScript.
 * A refused read renders nothing — the access is real either way; only the
 * announcement is skipped.
 */
/**
 * The one read, cache()d per render — so the event layout can START it beside
 * its other reads (`cohostWelcomeNotice(eventId, user.id)` in its read block)
 * instead of this component asking only after the whole rail has rendered: one
 * database trip less in front of every event page's first paint. Same read,
 * same failure (a refusal → nothing shown), same answer.
 */
export const cohostWelcomeNotice = cache(async (eventId: string, userId: string) => {
  const supabase = await createClient();
  return supabase
    .from('notifications')
    .select('notification_id, title, body')
    .eq('user_id', userId)
    .eq('event_id', eventId)
    .eq('type', 'cohost_added')
    .is('read_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
});

/**
 * A welcome is about the seat it was written for. The hosts may change the seat before the person has pressed "Got it":
 * a co-host's welcome is then not theirs any more, nor a helper's once they are a host.
 */
export const welcomeFitsTheSeat = (title: string, isHost: boolean) =>
  !(isHost ? /^(?:You are now a (?:limited helper|coordinator)|You can now open parts) / : /^You are now a co-host /).test(title);

/** The kind of seat the person holds now, as the event page read it. */
export type WelcomeSeat = 'host' | 'coordinator' | 'supplier' | 'helper' | null;

const SEAT_OPENING = /^(?:You are now a (?:limited helper|coordinator) for|You can now open parts of) /;
const OPENING_FOR = {
  coordinator: 'You are now a coordinator for ',
  supplier: 'You can now open parts of ',
  helper: 'You are now a limited helper for ',
} as const;
/** The words the database writes for a coordinator and a booked supplier (`seat_welcome_words`). */
const HOSTS_CHOOSE = 'The hosts choose what you can see and change. To see it, open Event settings, then Your access.';

/**
 * The welcome in the words of the seat the person holds NOW: written for a limited helper and still waiting when the
 * hosts made them the coordinator, it says coordinator.
 */
export function welcomeForTheSeat(notice: { title: string; body: string | null }, seat: WelcomeSeat): { title: string; body: string | null } {
  if (seat === null || seat === 'host' || !SEAT_OPENING.test(notice.title) || notice.title.startsWith(OPENING_FOR[seat])) return notice;
  return { title: notice.title.replace(SEAT_OPENING, OPENING_FOR[seat]), body: HOSTS_CHOOSE };
}

export async function CohostWelcome({ eventId, userId, seat }: { eventId: string; userId: string; seat: WelcomeSeat }) {
  const { data, error } = await cohostWelcomeNotice(eventId, userId);
  if (error) {
    logQueryError('CohostWelcome', error, { eventId }, 'graceful_degrade');
    return null;
  }
  if (!data) return null;
  const notice = data as { notification_id: string; title: string; body: string | null };
  if (!welcomeFitsTheSeat(notice.title, seat === 'host')) return null;
  const words = welcomeForTheSeat(notice, seat);

  // 🔔 Inventory #19 — a line in the one notice system (the sheet is gone); see cohost-welcome-notice.tsx.
  return <CohostWelcomeNotice notificationId={notice.notification_id} title={words.title} body={words.body} />;
}
