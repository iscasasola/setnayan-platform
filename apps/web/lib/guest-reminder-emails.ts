import 'server-only';
import { shownTableRows } from '@/lib/table-auto-name.server';
import { readWhole } from '@/lib/read-whole';
import { knownEventDay } from '@/lib/event-date-words';
import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { wearTheirStandInRoles } from '@/lib/pass-card.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { guestsMaySeeSeatsFor } from '@/lib/guests-may-see-seats';
import { isEmailConfigured, sendEmail } from '@/lib/email';
import { PASSED_AWAY, REPRESENTED_BY, type GuestRole } from '@/lib/guests';
import { guestReplyBy, readGuestReminders } from '@/lib/rsvp-ask';
import { replyFaceOf, replyWindow } from '@/lib/reply-window';
import { resolveProfile } from '@/lib/event-type-profile';
import { guestListIsClosed } from '@/lib/guest-list-closed';
import { hasReplied } from '@/lib/venue-disclosure';
import { buildInvitationUrl } from '@/lib/qr';
import { resolveEventOwnerSlug } from '@/lib/public-event-url';
import { fetchPublicScheduleBlocks } from '@/lib/schedule';
import { fromTheDay, guestsArriveTime } from '@/lib/guests-arrive';
import { loadVenueBookings, resolveEventVenues, firstVenue } from '@/lib/event-venues';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { sanitizeTicks, daysUntil } from '@/lib/guest-checklist';
import { guestChecklistItems } from '@/app/[slug]/_lib/guest-checklist-facts';
import { isSendableEmail, resolveCoupleName, type StdGuestRow } from '@/lib/save-the-date-emails-core';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  GUEST_REMINDER_EMAILS_ON,
  buildGuestReminderEmail,
  dueMilestone,
  reminderEventDates,
  replyByLine,
  todayInZone,
  untickedItems,
  type ReminderMilestone,
} from '@/lib/guest-reminder-emails-core';
import { guestAttireOf, guestNamePartsOf } from '@/lib/attire-rows';
import { someoneStillAsks } from '@/lib/let-in-first';

const REMINDER_EVENT_COLUMNS =
  `event_id, slug, display_name, bride_name, groom_name, timezone, venue_name, venue_address, std_film_ceremony_name, std_film_venue_name, ceremony_venue_address, ceremony_venue_latitude, ceremony_venue_longitude, dress_code_config, role_palette, guest_list_edit_deadline, guest_count_locked_at, rsvp_ask_config, event_type, ${EVENT_CLOCK_COLUMNS}` as const;

/**
 * GUEST REMINDER EMAILS — 30 · 7 · 1 DAYS BEFORE THE EVENT. The sender.
 *
 * 📵 SWITCHED OFF FOR GUESTS 2026-09-29 (`GUEST_REMINDER_EMAILS_ON`, owner: "No
 * email. Either use the qr and link only"). Kept whole, not deleted: the lock
 * table and the renderer are the owner's to turn back on.
 *
 * Owner 2026-09-26 (DECISION_LOG "THE LAST 30 DAYS: EACH GUEST GETS YOUR
 * CHECKLIST"): optional reminder emails at 30 / 7 / 1 days to identified guests
 * who have an email; the couple can switch them off; each links to the guest's
 * own page and lists only the checklist items they have NOT ticked; an
 * unreplied guest gets "Reply by <date>" first. No SMS in V1.
 *
 * ── MECHANISM ──────────────────────────────────────────────────────────────
 * Cron-free, like every other periodic job: `runDailyEmailJobs` claims the
 * `guest-reminder-emails` window every ~6 hours off public traffic
 * (`GUEST_REMINDER_GAP_MS`, declared in the registry). This body then:
 *
 *   1. asks for events whose `event_date` is one of the seven days that could
 *      owe a reminder today (`reminderEventDates`) — one indexed lookup, and
 *      on most days it returns nothing;
 *   2. per event, re-decides the milestone in the EVENT'S OWN calendar
 *      (`events.timezone` → venue coordinates → Manila), reads the couple's
 *      switch from the LIVE `rsvp_ask_config`, and gathers the checklist facts
 *      once (first schedule block, venues, tables, ticks);
 *   3. per guest, claims the lock FIRST — an insert into
 *      `guest_reminder_email_log` keyed (guest, milestone, event date). Two
 *      requests racing the same window both insert; exactly one wins (23505 for
 *      the other), so the same reminder can never go twice. Only then does it
 *      send, and a refused send deletes the lock so a later window retries.
 *
 * ── WHO IS NEVER EMAILED ───────────────────────────────────────────────────
 *   · a guest with no (or a junk) email — the 141 of 146 on one live wedding;
 *     they are the shared link's audience, not this job's;
 *   · a guest marked Passed away, or deleted;
 *   · a guest who DECLINED — "what to wear" to someone who said no is a nudge
 *     nobody asked for;
 *   · a guest with no invite key (`qr_token`) — the email must link THEIR page,
 *     and without a key there is no such page to link;
 *   · a guest whose checklist is fully ticked and who has replied — there is
 *     nothing left to remind them of, so nothing is sent (and no lock claimed,
 *     so a later untick still earns the next milestone).
 *
 * ── THE TWO GATES THAT SEND NOTHING, SILENTLY, ON PURPOSE ─────────────────
 *   · no Resend key → return before touching a lock, so the day the owner keys
 *     Resend the due reminders still go (mirrors `fanOutSaveTheDateEmails`);
 *   · the couple's switch off (`readGuestReminders` false) → that event is
 *     skipped whole. Absent means ON.
 *
 * ⚠ THE EMAIL ALLOWLIST (`lib/notification-emit.ts`) DOES NOT APPLY HERE, and
 * saying so is the point of this paragraph: that allowlist gates emails to
 * ACCOUNTS through `emitNotification`. A guest is not an account. Guest mail
 * goes through `sendEmail` directly, exactly as the save-the-date and the
 * invitation do, and carries the same RFC 8058 List-Unsubscribe header and the
 * same "reply unsubscribe" line. There is no per-guest email opt-out column
 * today (`guests.scan_tracking_opt_out` is about QR scans, not mail) — the
 * couple's switch and the unsubscribe header are the two levers that exist.
 *
 * ── WHAT THE VENUE SAYS ────────────────────────────────────────────────────
 * Directions (the address, the Maps link) are passed to the checklist facts
 * ONLY for a guest who has replied — the same `hasReplied` rule the page uses
 * before it un-withholds the venue (`lib/venue-disclosure.ts`). An unreplied
 * guest's email names the venue and no more.
 */

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/+$/, '');
const EVENTS_MAX_BATCH = 200;
const GUESTS_MAX_BATCH = 1000;
const IANA_TZ = /^[A-Za-z_]+\/[A-Za-z_+-]+(?:\/[A-Za-z_+-]+)?$/;

type ReminderEventRow = {
  event_id: string;
  slug: string | null;
  display_name: string | null;
  bride_name: string | null;
  groom_name: string | null;
  event_date: string | null;
  event_date_precision: string | null;
  timezone: string | null;
  venue_name: string | null;
  venue_address: string | null;
  venue_latitude: number | string | null;
  venue_longitude: number | string | null;
  std_film_ceremony_name: string | null;
  ceremony_venue_address?: string | null;
  ceremony_venue_latitude?: number | string | null;
  ceremony_venue_longitude?: number | string | null;
  std_film_venue_name: string | null;
  dress_code_config: unknown;
  role_palette: unknown;
  guest_list_edit_deadline: string | null;
  guest_count_locked_at: string | null;
  rsvp_ask_config: unknown;
  event_type: string | null;
  event_end_date: string | null;
  launch_mode: string | null;
  manual_phase: string | null;
  std_invitation_launch_date: string | null;
};

type ReminderGuestRow = StdGuestRow & {
  role: GuestRole | null;
  rsvp_status: string | null;
  qr_token: string | null;
  /** 👤 Read for their own Wear (`guestNamePartsOf` · `guestAttireOf`). */
  name_prefix?: string | null;
  attire?: string | null;
  gender?: string | null;
  entry_source?: string | null;
};

const num = (v: number | string | null | undefined): number | null => {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

export type GuestReminderRunSummary = { events: number; scanned: number; sent: number };

export async function runGuestReminderEmails(now: Date = new Date()): Promise<GuestReminderRunSummary> {
  // 📵 Switched off for guests (owner 2026-09-29) — see GUEST_REMINDER_EMAILS_ON.
  if (!GUEST_REMINDER_EMAILS_ON) return { events: 0, scanned: 0, sent: 0 };
  // No Resend key → nothing can send. Return BEFORE any lock is claimed, so the
  // day Resend is keyed the reminders that are due still go out.
  if (!(await isEmailConfigured())) return { events: 0, scanned: 0, sent: 0 };

  const admin = createAdminClient();
  const dates = reminderEventDates(todayInZone(null, now));

  const { data: events, error: eventsErr } = await admin
    .from('events')
    .select(REMINDER_EVENT_COLUMNS)
    .in('event_date', dates)
    .not('slug', 'is', null)
    .limit(EVENTS_MAX_BATCH);
  if (eventsErr) {
    logQueryError('guest-reminder-emails: events.select', eventsErr);
    return { events: 0, scanned: 0, sent: 0 };
  }

  let scanned = 0;
  let sent = 0;
  let touched = 0;
  for (const ev of (events ?? []) as ReminderEventRow[]) {
    try {
      const r = await remindOneEvent(admin, ev, now);
      if (!r) continue;
      touched += 1;
      scanned += r.scanned;
      sent += r.sent;
    } catch (e) {
      console.error('[guest-reminder-emails] event failed:', ev.event_id, e);
    }
  }
  return { events: touched, scanned, sent };
}

async function remindOneEvent(
  admin: ReturnType<typeof createAdminClient>,
  ev: ReminderEventRow,
  now: Date,
): Promise<{ scanned: number; sent: number } | null> {
  // 🔘 THE COUPLE'S SWITCH — read from the LIVE column. Off → this event sends nothing.
  if (!readGuestReminders(ev.rsvp_ask_config)) return null;
  if (!ev.slug || !ev.event_date) return null;
  // 📅 A month or a year holds a stand-in day: a letter that counts down to it would name a day nobody chose.
  if (!knownEventDay(ev.event_date, ev.event_date_precision)) return null;

  // The event's own calendar decides which day it is.
  const lat = num(ev.venue_latitude);
  const lng = num(ev.venue_longitude);
  const tz = IANA_TZ.test((ev.timezone ?? '').trim()) ? (ev.timezone as string).trim() : eventTimezoneFromCoords(lat, lng);
  const today = todayInZone(tz, now);
  const milestone = dueMilestone({ eventDate: ev.event_date, today });
  if (milestone == null) return null;
  const daysLeft = daysUntil({ eventDate: ev.event_date, today }) ?? milestone;

  const { data: guestsRaw, error: guestsErr } = await admin
    .from('guests')
    .select('guest_id, first_name, last_name, name_prefix, display_name, email, role, attire, gender, rsvp_status, qr_token, entry_source')
    .eq('event_id', ev.event_id)
    .is('deleted_at', null)
    // 🕯 Never to a guest the couple marked "Passed away".
    .eq(PASSED_AWAY, false).is(REPRESENTED_BY, null)
    .neq('rsvp_status', 'declined')
    .not('email', 'is', null)
    .not('qr_token', 'is', null)
    .limit(GUESTS_MAX_BATCH);
  if (guestsErr) {
    logQueryError('guest-reminder-emails: guests.select', guestsErr, { event_id: ev.event_id });
    return { scanned: 0, sent: 0 };
  }
  // 🧍 A proxy's checklist says the ROLE's dress code and call time (owner 2026-10-27) — the ticket's own reading.
  const guests = await wearTheirStandInRoles(admin, ((guestsRaw ?? []) as ReminderGuestRow[]).filter((g) => isSendableEmail(g.email) && g.qr_token && !someoneStillAsks([g])));
  if (guests.length === 0) return { scanned: 0, sent: 0 };

  // ── The facts every guest's checklist shares, gathered ONCE per event ──
  const [blocks, bookings, ownerSlug, ticksRes, seatsRes, seatsOpen] = await Promise.all([
    fetchPublicScheduleBlocks(admin, ev.event_id, true),
    loadVenueBookings(admin, ev.event_id),
    resolveEventOwnerSlug(admin, ev.event_id),
    readWhole(() => admin.from('guest_checklist_ticks').select('guest_id, ticks', { count: 'exact' }).eq('event_id', ev.event_id).order('guest_id')),
    readWhole(() => admin.from('event_seat_assignments').select('guest_id, table_id', { count: 'exact' }).eq('event_id', ev.event_id).order('assignment_id')),
    // 🪑 The one seat rule — a reminder names the table only when guests may
    // see their seats (on the day, or early by the couple's switch).
    guestsMaySeeSeatsFor(admin, ev.event_id),
  ]);
  if (ticksRes.error) logQueryError('guest-reminder-emails: guest_checklist_ticks.select', ticksRes.error, { event_id: ev.event_id });
  if (seatsRes.error) logQueryError('guest-reminder-emails: event_seat_assignments.select', seatsRes.error, { event_id: ev.event_id });

  // ⏰ THE guests' arrival (`guestsArriveTime`, 2026-10-19) — the one the ticket, Me and the invitation read.
  const arriveBy = guestsArriveTime(fromTheDay(blocks, knownEventDay(ev.event_date, ev.event_date_precision)));
  const place = firstVenue({ venues: resolveEventVenues(bookings, ev) });
  const venueName = place ? place.name : ev.venue_name;
  const venueAddress = place ? place.address : ev.venue_address;
  const venueLat = place ? place.latitude : lat;
  const venueLng = place ? place.longitude : lng;

  const ticksByGuest = new Map<string, string[]>();
  for (const row of (ticksRes.data ?? []) as { guest_id: string; ticks: unknown }[]) {
    ticksByGuest.set(row.guest_id, sanitizeTicks(row.ticks));
  }

  const tableIdByGuest = new Map<string, string>();
  for (const row of (seatsRes.data ?? []) as { guest_id: string; table_id: string | null }[]) {
    if (row.table_id) tableIdByGuest.set(row.guest_id, row.table_id);
  }
  const tableLabelById = new Map<string, string>();
  const tableIds = [...new Set(tableIdByGuest.values())];
  if (tableIds.length > 0) {
    // 🪑 The name each table SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts); the email's words are unchanged.
    const { data: tables, error: tablesErr } = await shownTableRows(admin, ev.event_id);
    if (tablesErr) logQueryError('guest-reminder-emails: event_tables.select', tablesErr, { event_id: ev.event_id });
    for (const t of (tables ?? []) as { table_id: string; table_label: string; link_group_label: string | null }[]) {
      // The linked group ("VIP Section") over the single table, as the hub card does.
      tableLabelById.set(t.table_id, t.link_group_label ?? t.table_label);
    }
  }

  const coupleName = resolveCoupleName(ev);
  const listClosed = guestListIsClosed({
    lockedAt: ev.guest_count_locked_at,
  });
  // Only a date the host set, still ahead (controller 2026-09-30) — never the default.
  const replyBy = guestReplyBy({ deadline: ev.guest_list_edit_deadline, today });
  // 📬 The couple's reply window, on this event's own clock (lib/reply-window.ts).
  const repliesOpen = replyWindow(ev, now, tz, replyFaceOf(await resolveProfile((ev.event_type ?? '').trim() || 'wedding'))).state === 'open';

  let sent = 0;
  for (const g of guests) {
    try {
      const replied = hasReplied(g.rsvp_status as 'pending' | 'attending' | 'declined' | 'maybe' | null);
      const items = guestChecklistItems({
        role: g.role,
        // 👤 Their own Wear (gender → title → attire, `readerAttire`) and their own arrive-by (`guestArriveBy`).
        person: { ...guestNamePartsOf(g), attire: guestAttireOf(g) },
        dressCodeConfig: ev.dress_code_config ?? null,
        rolePalette: ev.role_palette,
        arriveBy,
        venueName,
        // Directions open only once they have replied — the page's own rule.
        venueAddress: replied ? venueAddress : null,
        venueLatitude: replied ? venueLat : null,
        venueLongitude: replied ? venueLng : null,
        tableLabel: seatsOpen ? (tableLabelById.get(tableIdByGuest.get(g.guest_id) ?? '') ?? null) : null,
      });
      const pending = untickedItems(items, ticksByGuest.get(g.guest_id) ?? []);
      const replyLine = replyByLine({ rsvpStatus: g.rsvp_status, replyBy, today, listClosed, repliesOpen });
      // Nothing left to say → no email, and no lock (an untick later still earns the next one).
      if (pending.length === 0 && !replyLine) continue;

      const sendResult = await sendOne(admin, {
        eventId: ev.event_id,
        guest: g,
        milestone,
        eventDate: ev.event_date,
        build: () =>
          buildGuestReminderEmail({
            guest: g,
            coupleName,
            eventDateIso: ev.event_date as string,
            daysLeft,
            milestone,
            pending,
            replyBy: replyLine,
            pageUrl: buildInvitationUrl({ appUrl: APP_URL, slug: ev.slug as string, qrToken: g.qr_token as string, ownerSlug }),
          }),
      });
      if (sendResult === 'sent') sent += 1;
    } catch (e) {
      console.error('[guest-reminder-emails] guest failed:', g.guest_id, e);
    }
  }
  return { scanned: guests.length, sent };
}

/**
 * Claim the lock, then send. The ORDER is the idempotency: the insert is the
 * only thing two racing windows can both attempt, and the PRIMARY KEY lets one
 * through. 'already' = another run owns this reminder; 'sent'; 'failed' = the
 * lock was released for a later retry.
 */
async function sendOne(
  admin: ReturnType<typeof createAdminClient>,
  input: {
    eventId: string;
    guest: ReminderGuestRow;
    milestone: ReminderMilestone;
    eventDate: string;
    build: () => { subject: string; text: string; html: string; headers: Record<string, string> };
  },
): Promise<'sent' | 'already' | 'failed'> {
  const key = { guest_id: input.guest.guest_id, milestone_days: input.milestone, event_date: input.eventDate };
  const { error: lockErr } = await admin
    .from('guest_reminder_email_log')
    .insert({ ...key, event_id: input.eventId });
  if (lockErr) {
    // 23505 = this guest's reminder for this milestone and date already went —
    // the lock doing its job. Anything else is a dropped reminder and must not
    // stay silent.
    if (lockErr.code !== '23505') {
      logQueryError('guest-reminder-emails: guest_reminder_email_log.insert', lockErr, { guest_id: input.guest.guest_id });
      return 'failed';
    }
    return 'already';
  }

  const mail = input.build();
  const res = await sendEmail({
    to: (input.guest.email ?? '').trim(),
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    headers: mail.headers,
    kind: 'guest-reminder',
  });
  if (res.ok) {
    const { error: stampErr } = await admin
      .from('guest_reminder_email_log')
      .update({ resend_id: res.id })
      .eq('guest_id', key.guest_id)
      .eq('milestone_days', key.milestone_days)
      .eq('event_date', key.event_date);
    if (stampErr) logQueryError('guest-reminder-emails: guest_reminder_email_log.update', stampErr, { guest_id: input.guest.guest_id });
    return 'sent';
  }
  // Send refused (Resend down, 429, address dead) — release the lock so a
  // later window retries. A possible duplicate beats a reminder nobody got.
  const { error: releaseErr } = await admin
    .from('guest_reminder_email_log')
    .delete()
    .eq('guest_id', key.guest_id)
    .eq('milestone_days', key.milestone_days)
    .eq('event_date', key.event_date);
  if (releaseErr) logQueryError('guest-reminder-emails: guest_reminder_email_log.delete', releaseErr, { guest_id: input.guest.guest_id });
  return 'failed';
}
