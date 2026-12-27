/**
 * 💬 MESSAGE THE COORDINATOR — the guest's words, limits and refusals, in ONE place (pure: the route, the guest's
 * sheet and the tests all read it).
 *
 * The Event Hub day template, owner-approved 8 Dec 2026 (drawing PR #8894, PLAN §5.3): "an in-app message, reusing Ask
 * the hosts. No call button." · "An event with no coordinator: does the same row message the hosts? — Yes." · the
 * sheet's failure is "Not sent · tap to try again" (PLAN §3, the Message the coordinator row).
 *
 * Who it goes to is the database's one rule, `guest_day_message_goes_to(event)` (migration 20271382547823) — the page
 * reads it for the door's words and the writer routes by it. Nothing here decides it.
 */
import { DAY_REQUEST_BODY_MAX } from './day-requests';
import type { NotificationType } from './notifications';

/** The in-app notice the writer (`guest_send_day_message`, SQL) leaves each coordinator or host — named here so the
 *  app states the one type it is (the DB test holds the writer to it). In-app only: never on the email allowlist. */
export const GUEST_DAY_MESSAGE_NOTICE: NotificationType = 'guest_day_message';

/** Who the guest's message reaches — `guest_day_message_goes_to`'s two answers. */
export type DayMessageTo = 'coordinator' | 'hosts';

/** The table's CHECK and the writer's own limit (240) — one number. */
export const DAY_MESSAGE_MAX = DAY_REQUEST_BODY_MAX;

/** Read a value from the database (or anywhere) as one of the two answers; anything else is not a door. */
export function asDayMessageTo(v: unknown): DayMessageTo | null {
  return v === 'coordinator' || v === 'hosts' ? v : null;
}

/** The door's words, on Live and on Details. */
export function dayMessageDoorLabel(to: DayMessageTo): string {
  return to === 'coordinator' ? 'Message the coordinator' : 'Message the hosts';
}

export const DAY_MESSAGE_COPY = {
  placeholder: 'Write your message',
  send: 'Send',
  sending: 'Sending…',
  /** After a send: the answer comes back the way the coordinator's notices already reach a guest (the pinned line). */
  sent: (to: DayMessageTo, onTheHub = true) =>
    `Sent. ${to === 'coordinator' ? 'The coordinator' : 'The hosts'} will see it now. A reply shows at the top of ${onTheHub ? 'this page' : 'your Event Hub'}.`,
  failed: 'Not sent · tap to try again',
  blocked: 'Messages are turned off for you at this event.',
  rateLimited: 'You’ve sent a few already. Try again in a little while.',
  notLive: 'Messages open on the day itself.',
  keepItSweet: 'Please keep it kind.',
  /** This browser's pass is to another event: nothing was sent (review 1, B1). */
  otherEvent: 'Open your own invitation link to message this event.',
} as const;

export type DayMessageError =
  | 'unauthorized'
  | 'other_event'
  | 'bad_request'
  | 'bad_body'
  | 'keep_it_sweet'
  | 'not_live'
  | 'blocked'
  | 'rate_limited'
  | 'save_failed';

/** The writer's `daymsg:*` refusals, as the route answers them. Anything unknown is a failed save, never a success. */
export function dayMessageErrorFor(message: string | null | undefined): { error: DayMessageError; status: number } {
  const m = message ?? '';
  if (m.includes('daymsg:blocked')) return { error: 'blocked', status: 403 };
  if (m.includes('daymsg:rate_limited')) return { error: 'rate_limited', status: 429 };
  if (m.includes('daymsg:bad_body')) return { error: 'bad_body', status: 400 };
  if (m.includes('daymsg:unknown_guest')) return { error: 'unauthorized', status: 401 };
  if (m.includes('daymsg:other_event')) return { error: 'other_event', status: 409 };
  return { error: 'save_failed', status: 500 };
}

/** The sheet's line for a refusal the route sent back. A failure never reads as sent. */
export function dayMessageLineFor(error: string | null | undefined): string {
  switch (error) {
    case 'blocked':
      return DAY_MESSAGE_COPY.blocked;
    case 'rate_limited':
      return DAY_MESSAGE_COPY.rateLimited;
    case 'not_live':
      return DAY_MESSAGE_COPY.notLive;
    case 'keep_it_sweet':
      return DAY_MESSAGE_COPY.keepItSweet;
    case 'other_event':
      return DAY_MESSAGE_COPY.otherEvent;
    default:
      return DAY_MESSAGE_COPY.failed;
  }
}

/** One phone notice owed for a bell row the writer already wrote. */
export type DayMessageNotice = { userId: string; title: string; body: string | null; relatedUrl: string | null };

/**
 * The writer's `notified` rows (`guest_send_day_message` returns the notices it wrote: user and link, plus the one
 * title and body), read as the phone notices the route owes. A row that is not a user id and a link is skipped —
 * the bell row exists either way; only its phone twin is lost, never a wrong person rung.
 */
export function dayMessageNoticesOf(data: unknown): DayMessageNotice[] {
  const d = (data ?? {}) as { notified?: unknown; title?: unknown; body?: unknown };
  const title = typeof d.title === 'string' && d.title ? d.title : null;
  if (!title || !Array.isArray(d.notified)) return [];
  const body = typeof d.body === 'string' ? d.body : null;
  const out: DayMessageNotice[] = [];
  for (const row of d.notified as unknown[]) {
    const r = (row ?? {}) as { user_id?: unknown; related_url?: unknown };
    if (typeof r.user_id !== 'string' || !r.user_id) continue;
    out.push({ userId: r.user_id, title, body, relatedUrl: typeof r.related_url === 'string' ? r.related_url : null });
  }
  return out;
}
