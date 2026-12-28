import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { emitNotification } from '@/lib/notification-emit';
import { sendVendorGhostWarningEmail } from '@/lib/vendor-email-triggers';
import { logQueryError } from '@/lib/supabase/error-detect';
import { formatCount } from '@/lib/format-number';
import { routes } from '@/lib/routes';
import { knownEventDay } from '@/lib/event-date-words';
import { CONFIRMED_VENDOR_STATUSES } from '@/lib/events';
import { inquiriesStillWaiting } from '@/lib/new-inquiry';
import { readInChunks } from '@/lib/read-all-pages';

/**
 * Login-driven ghosting check (owner directive 2026-06-07 — NO cron).
 *
 * Runs lazily, once per login, from the dashboard layouts via Next's after() (post-response, so it never delays a
 * render). It looks for inquiries that have sat unanswered past the threshold:
 *   • the ones this person SENT as a host    → nudge them toward alternatives.
 *   • the ones this person's shops RECEIVED  → nudge them to reply (response-rate hygiene).
 * One account can host and own a shop, so one login asks both sides, whichever page opened first.
 *
 * "Unanswered" is the one rule of `lib/new-inquiry.ts` (28 Dec 2026): a supplier's chat, pending, not withdrawn, not
 * answered and not booked.
 *
 * 🔔 AN INQUIRY IS TOLD ONCE per person and side (`waiting_inquiry_told`), and the 7-day email once per shop, event and
 * day (`booking_week_email_told`). The row is written FIRST — its key lets one of two pages win — and is taken out
 * again when the notice could not be sent. An inquiry that stops waiting loses its rows (a trigger on chat_threads), so
 * one that waits again is told again; a day that is moved is a new row, so it is told for the new day.
 *
 * `last_ghost_check_at` (migration 20260909000000) only saves reads: one check per login. Whatever failed left no row
 * behind, so the next login asks again.
 * Everything is service-role + fail-soft — a hiccup never affects the page. 🔒 lib/an-inquiry-is-told-once.test.ts
 */

const GHOST_THRESHOLD_HOURS = 48;
const WEEK_MS = 7 * 24 * 3600 * 1000;

type Admin = ReturnType<typeof createAdminClient>;
type Side = 'host' | 'shop';

function must<T>(what: string, res: { data: T | null; error: { message: string } | null }): T {
  if (res.error || res.data === null) throw new Error(`${what}: ${res.error?.message ?? 'no answer'}`);
  return res.data;
}

const WAITING_COLUMNS = 'thread_id, event_id, vendor_profile_id, inquiry_status, vendor_first_reply_at, kind, archived_at';
type WaitingThread = {
  thread_id: string;
  event_id: string;
  vendor_profile_id: string | null;
  inquiry_status: string | null;
  vendor_first_reply_at: string | null;
  kind: string | null;
  archived_at: string | null;
};

/** This person's inquiries on one side that have waited past the threshold and still wait. THROWS on a refused read. */
async function waitingTooLong(admin: Admin, by: 'event_id' | 'vendor_profile_id', ids: string[], now: Date): Promise<string[]> {
  if (ids.length === 0) return [];
  const before = new Date(now.getTime() - GHOST_THRESHOLD_HOURS * 3600 * 1000).toISOString();
  const threads = await readInChunks(ids, (part) =>
    admin
      .from('chat_threads')
      .select(WAITING_COLUMNS)
      .in(by, part)
      .eq('kind', 'supplier')
      .eq('inquiry_status', 'pending')
      .is('archived_at', null)
      .lt('created_at', before),
  );
  if (threads.error) throw new Error(`waiting inquiries: ${threads.error.message}`);
  const rows = (threads.rows ?? []) as WaitingThread[];
  const events = [...new Set(rows.map((t) => t.event_id))];
  if (events.length === 0) return [];
  const booked = await readInChunks(events, (part) =>
    admin.from('event_vendors').select('event_id, marketplace_vendor_id').in('event_id', part).in('status', CONFIRMED_VENDOR_STATUSES as unknown as string[]),
  );
  if (booked.error) throw new Error(`booked lines: ${booked.error.message}`);
  return inquiriesStillWaiting(rows, (booked.rows ?? []) as { event_id: string; marketplace_vendor_id: string | null }[]).map((t) => t.thread_id);
}

/** Writes "told" for these inquiries and gives back the ones nobody had told this person before. */
async function claimInquiries(admin: Admin, userId: string, side: Side, threadIds: string[]): Promise<string[]> {
  if (threadIds.length === 0) return [];
  const rows = must(
    'told inquiries',
    await admin
      .from('waiting_inquiry_told')
      .upsert(threadIds.map((thread_id) => ({ thread_id, user_id: userId, side })), { onConflict: 'thread_id,user_id,side', ignoreDuplicates: true })
      .select('thread_id'),
  );
  return (rows as { thread_id: string }[]).map((r) => r.thread_id);
}

async function tellWaiting(admin: Admin, userId: string, side: Side, threadIds: string[]): Promise<void> {
  const fresh = await claimInquiries(admin, userId, side, threadIds);
  const n = fresh.length;
  if (n === 0) return;
  let landed = false;
  const onRow = () => {
    landed = true;
  };
  if (side === 'host') {
    await emitNotification({
      userId,
      type: 'inquiry_no_response',
      title: n === 1 ? 'A supplier hasn’t replied yet' : `${n} of your inquiries haven’t been answered`,
      body: 'Some inquiries are still waiting on a supplier reply. Find similar suppliers in Suppliers › Find so your plans keep moving.',
      relatedUrl: routes.dashboard.index(),
      onRow,
    });
  } else {
    await emitNotification({
      userId,
      type: 'inquiry_awaiting_reply',
      title: n === 1 ? 'An inquiry is awaiting your reply' : `${formatCount(n)} inquiries are awaiting your reply`,
      body: 'Couples are waiting to hear from you. Answering keeps your response rate high — one answer covers all your services for that wedding.',
      relatedUrl: routes.vendorDashboard.messages.index(),
      onRow,
    });
  }
  if (landed) return;
  // Not told after all: take our own rows out again, so the next login asks once more.
  const { error } = await admin.from('waiting_inquiry_told').delete().eq('user_id', userId).eq('side', side).in('thread_id', fresh);
  if (error) logQueryError('ghosting:giveBackInquiries', error, { userId, side });
  throw new Error('the alert was not written');
}

async function hostSide(admin: Admin, userId: string, now: Date): Promise<void> {
  const members = must('host seats', await admin.from('event_members').select('event_id').eq('user_id', userId).eq('member_type', 'couple')) as { event_id: string }[];
  await tellWaiting(admin, userId, 'host', await waitingTooLong(admin, 'event_id', members.map((m) => m.event_id), now));
}

async function shopSide(admin: Admin, userId: string, now: Date): Promise<void> {
  const profiles = must('shops', await admin.from('vendor_profiles').select('vendor_profile_id').eq('user_id', userId)) as { vendor_profile_id: string }[];
  const vpIds = profiles.map((p) => p.vendor_profile_id);
  if (vpIds.length === 0) return;
  // Each half answers for itself: a refused one never keeps the other from being asked.
  const halves = await Promise.allSettled([
    waitingTooLong(admin, 'vendor_profile_id', vpIds, now).then((ids) => tellWaiting(admin, userId, 'shop', ids)),
    tellBookingsThisWeek(admin, userId, vpIds, now),
  ]);
  const failed = halves.find((h): h is PromiseRejectedResult => h.status === 'rejected');
  if (failed) throw failed.reason;
}

/**
 * Confirmed-booking ghost warning (Phase B · 2026-06-19): any confirmed booking whose event is within the next 7 days
 * — the vendor needs to confirm they're ready. Only from a day the hosts chose, never from a month's first day.
 */
async function tellBookingsThisWeek(admin: Admin, userId: string, vpIds: string[], now: Date): Promise<void> {
  // events.event_date is a DATE — compare against date-only strings so the 7-day window is inclusive on both ends with
  // no timestamp boundary ambiguity.
  const todayDate = now.toISOString().slice(0, 10);
  const sevenDaysOutDate = new Date(now.getTime() + WEEK_MS).toISOString().slice(0, 10);
  // ⚠ `marketplace_vendor_id`, NOT `vendor_profile_id` — public.event_vendors has no `vendor_profile_id`; the
  // marketplace-vendor link is `marketplace_vendor_id` (the same column every other vendor-side read uses). Naming the
  // wrong one in the select or the .in() filter 42703s the whole query, and this email then reaches nobody.
  const { data: confirmed, error: confirmedError } = await admin
    .from('event_vendors')
    .select(
      // ⚠ THE FOREIGN KEY IS NAMED ON PURPOSE. A bare `events!inner` is AMBIGUOUS: PostgREST finds two ways to reach
      // `events` from `event_vendors` — the direct `event_vendors_event_id_fkey`, and a many-to-many through
      // `event_build_picks` — and refuses the whole query with PGRST201 rather than guessing.
      'event_id, marketplace_vendor_id, status, event:events!event_vendors_event_id_fkey!inner(event_id, event_date, event_date_precision)',
    )
    .in('marketplace_vendor_id', vpIds)
    .in('status', ['contracted', 'deposit_paid'])
    .gte('event.event_date', todayDate)
    .lte('event.event_date', sevenDaysOutDate);
  if (confirmedError) {
    logQueryError('ghosting:upcomingConfirmedBookings', confirmedError, { userId, vendorProfileCount: vpIds.length });
    throw new Error(`bookings this week: ${confirmedError.message}`);
  }
  type Day = { event_date: string | null; event_date_precision: string | null };
  const upcoming = (confirmed ?? []) as unknown as Array<{ event_id: string | null; marketplace_vendor_id: string | null; event: Day | Day[] | null }>;
  // De-dup per (vendor_profile, event) so a multi-service vendor on one wedding gets a single warning for that event.
  const seen = new Set<string>();
  let failed: string | null = null;
  for (const row of upcoming) {
    const event = Array.isArray(row.event) ? row.event[0] : row.event;
    const day = knownEventDay(event?.event_date, event?.event_date_precision);
    const eventId = row.event_id;
    const vpId = row.marketplace_vendor_id;
    if (!day || !eventId || !vpId || seen.has(`${vpId}:${eventId}`)) continue;
    seen.add(`${vpId}:${eventId}`);
    const mark = { vendor_profile_id: vpId, event_id: eventId, event_date: day };
    const claim = await admin.from('booking_week_email_told').upsert(mark, { onConflict: 'vendor_profile_id,event_id,event_date', ignoreDuplicates: true }).select('event_id');
    if (claim.error) {
      failed = claim.error.message;
      continue;
    }
    if ((claim.data ?? []).length === 0) continue; // told for this day already
    const sent = await sendVendorGhostWarningEmail(vpId, eventId).catch((e: unknown) => ({ ok: false as const, reason: 'send_failed' as const, error: String(e) }));
    if (sent.ok) continue;
    failed = sent.error ?? sent.reason;
    console.error('[ghosting] vendor ghost-warning email failed:', failed);
    const { error: backError } = await admin.from('booking_week_email_told').delete().match(mark);
    if (backError) logQueryError('ghosting:giveBackBooking', backError, { userId });
  }
  if (failed) throw new Error(`the 7-day email was not sent: ${failed}`);
}

export async function runLoginGhostingCheck(userId: string): Promise<void> {
  try {
    const admin = createAdminClient();

    // Gate: only run once per login.
    const { data: u } = await admin
      .from('users')
      .select('last_login_at, last_ghost_check_at')
      .eq('user_id', userId)
      .maybeSingle();
    const lastLoginAt = u?.last_login_at as string | null | undefined;
    if (!lastLoginAt) return; // never logged-in-stamped yet
    const lastCheckAt = u?.last_ghost_check_at as string | null | undefined;
    if (lastCheckAt && new Date(lastCheckAt) >= new Date(lastLoginAt)) {
      return; // already checked for this login
    }

    const now = new Date();
    const sides = await Promise.allSettled([hostSide(admin, userId, now), shopSide(admin, userId, now)]);
    for (const side of sides) if (side.status === 'rejected') console.error('[ghosting] not told, asked again at the next login:', side.reason);

    // Mark this login as checked (idempotent across the rest of this session).
    await admin
      .from('users')
      .update({ last_ghost_check_at: new Date(lastLoginAt).toISOString() })
      .eq('user_id', userId);
  } catch (e) {
    // Lazy, best-effort — never let a ghosting hiccup affect the dashboard.
    console.error('[ghosting] login check failed:', e);
  }
}
