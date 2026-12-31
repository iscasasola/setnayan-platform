'use server';

// ============================================================================
// app/_components/appointments-actions.ts
//
// Server actions for the two-sided Appointments scheduler (Relationship
// Workspace + Appointments, PR 12). Shared by BOTH entry pages — the vendor's
// Customer Card (/vendor-dashboard/clients/[eventId]) and the couple's Vendor
// Workspace (/dashboard/[eventId]/vendors/[vendorId]/workspace).
//
// AUTHORIZATION IS RLS, NEVER AN ADMIN CLIENT. Every write runs under the
// caller's OWN session client, so the event_appointments policies are the
// boundary: a booked vendor can only touch rows for its own profile on a booked
// event; a couple/host/coordinator can only touch rows on their own event. This
// mirrors suggestScheduleChange / vendorRaiseChangeOrder exactly. The admin
// client appears ONLY to FAN OUT the best-effort notification to the other
// party (resolving recipient user ids across a table the caller can't read) —
// it never authorizes or performs the appointment write.
//
// SINGLE-WINNER: confirm / decline / propose-new update WHERE status='proposed'
// so a race resolves once (the loser updates 0 rows). No RPC/state-machine was
// added — the WHERE precondition is the guard.
// ============================================================================

import { readShopsMainLine } from '@/lib/shops-main-line';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import { emitNotification } from '@/lib/notification-emit';
import { emitShopNotice } from '@/lib/shop-notice.server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { clientChangeRefusal } from '@/lib/vendor-role';
import type { NotificationType } from '@/lib/notifications';
import {
  APPOINTMENT_KIND_LABEL,
  postedKindToStored,
  type AppointmentInitiator,
  type AppointmentKind,
} from '@/lib/appointments';
import {
  encodeJitsiLocation,
  makeJitsiLink,
  parseVirtualLocation,
  virtualHandoff,
  virtualLocationFromForm,
} from '@/lib/virtual-meeting';
import { datetimeLocalToIso } from '@/lib/schedule';
import { revalidationTarget } from '@/lib/return-path';
import { safeNext } from '@/lib/safe-next';
import { routes } from '@/lib/routes';
import { customerCardHref } from '@/lib/upcoming-schedule-door';

/** A refusal is an ANSWER the form keeps under its button (`NotThroughForm`): what was typed stays, nothing moves. */
type Refused = { status: 'error'; message: string };
const refused = (message: string): Refused => ({ status: 'error', message });
const NOT_SAVED = 'We could not save that. Try again.';
const NOT_FOUND = 'This meeting could not be found. Refresh the page.';
const PICK_A_TIME = 'Pick a day and a time for the meeting.';
/** Another screen was first. The page is read again with these words, so the meeting shows how it stands. */
const NO_LONGER_OPEN = 'This meeting was already answered.';
const NO_LONGER_LIVE = 'This meeting is already off, or over.';

function str(v: FormDataEntryValue | null, max = 200): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim().slice(0, max);
  return t.length > 0 ? t : null;
}

/**
 * A posted appointment time → a real instant.
 *
 * Delegates to `datetimeLocalToIso`, which reads an offset-less
 * `datetime-local` value AT THE VENUE. Reading it in the runtime's zone (UTC,
 * on a server action) is what booked a 2 PM site visit and showed it to both
 * parties as 10 PM.
 */
function toIso(v: FormDataEntryValue | null): string | null {
  return typeof v === 'string' ? datetimeLocalToIso(v) : null;
}

function toDuration(v: FormDataEntryValue | null): number | null {
  if (typeof v !== 'string' || v.length === 0) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > 1440) return null;
  return Math.round(n);
}

/** A readable Manila-time label for a confirmed appointment reminder. */
/** The time on the bell itself, and what to do about it: the person reads both before opening anything. */
const askedTime = (iso: string | null): string => `${iso ? `${formatWhenManila(iso)}. ` : ''}Say yes, or pick another time.`;

function formatWhenManila(iso: string | null): string {
  if (!iso) return 'the agreed time';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'the agreed time';
  return new Intl.DateTimeFormat('en-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Manila',
  }).format(d);
}

function safeReturnPath(v: FormDataEntryValue | null): string {
  // Only ever revalidate/redirect to an in-app absolute path — never an
  // attacker-controlled external URL.
  // THE ONE RULE (lib/safe-next.ts) — a bare `startsWith('/')` let `//host`,
  // `/\host` and `/<TAB>/host` through.
  return safeNext(str(v, 300), '/dashboard');
}

/**
 * Best-effort fan-out to the OTHER party. `party='couple'` → every couple
 * member of the event (deep-linked to their vendor workspace); `party='vendor'`
 * → the vendor org's owner account (deep-linked to their Customer Card).
 *
 * `type` defaults to the generic `schedule_suggestion` register (the same "the
 * other side posted something schedule-related, open it" signal the Suggest and
 * change-order flows use). The CONFIRM branch passes `appointment_reminder`
 * instead — that type is ON the email allowlist (lib/notification-emit.ts), so a
 * confirmed meeting reaches the counterparty by branded email even when they're
 * not in the app. Never blocks the appointment write.
 */
async function notifyOtherParty(opts: {
  party: AppointmentInitiator;
  eventId: string;
  vendorProfileId: string | null;
  title: string;
  body: string;
  type?: NotificationType;
}): Promise<void> {
  const notificationType: NotificationType = opts.type ?? 'schedule_suggestion';
  try {
    const admin = createAdminClient();
    if (opts.party === 'couple') {
      let relatedUrl = routes.dashboard.vendors.index(opts.eventId);
      if (opts.vendorProfileId) {
        const { row } = await readShopsMainLine<{ vendor_id: string }>(
          admin,
          { eventId: opts.eventId, vendorProfileId: opts.vendorProfileId },
          'vendor_id',
        );
        const eventVendorId = row?.vendor_id ?? null;
        if (eventVendorId) {
          relatedUrl = `${routes.dashboard.vendors.workspace(opts.eventId, eventVendorId)}?tab=schedule`;
        }
      }
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', opts.eventId)
        .eq('member_type', 'couple');
      for (const m of (members ?? []) as Array<{ user_id: string | null }>) {
        if (!m.user_id) continue;
        await emitNotification({
          userId: m.user_id,
          type: notificationType,
          title: opts.title,
          body: opts.body,
          relatedUrl,
        });
      }
    } else {
      if (!opts.vendorProfileId) return;
      const { data: prof } = await admin
        .from('vendor_profiles')
        .select('user_id')
        .eq('vendor_profile_id', opts.vendorProfileId)
        .maybeSingle();
      const vendorUserId = (prof as { user_id?: string | null } | null)?.user_id ?? null;
      if (vendorUserId) {
        await emitShopNotice({
          vendorProfileId: opts.vendorProfileId,
          eventId: opts.eventId,
          userId: vendorUserId,
          type: notificationType,
          title: opts.title,
          body: opts.body,
          relatedUrl: customerCardHref(opts.eventId, 'schedule'),
        });
      }
    }
  } catch (e) {
    console.error('[appointments] notify failed:', e);
  }
}

/**
 * Resolve the caller's role in THIS relationship. A caller who owns / is a team
 * member of the vendor org (fetchOwnVendorProfile resolves to that profile) is
 * the 'vendor'; anyone else acting on the event is the 'couple'. Purely to set
 * initiated_by truthfully — RLS independently enforces which rows each side may
 * write, so a mis-derived role can never grant access.
 */
async function resolveRole(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  vendorProfileId: string | null,
  eventId: string,
): Promise<AppointmentInitiator | Refused> {
  if (!vendorProfileId) return 'couple';
  const profile = await fetchOwnVendorProfile(supabase, userId);
  if (profile?.vendor_profile_id !== vendorProfileId) return 'couple';
  const refusal = await clientChangeRefusal(supabase, userId, vendorProfileId, eventId);
  if (!refusal) return 'vendor';
  // Somebody who only looks at the shop's clients answers no meeting for the shop. On the event themselves (a host, its
  // coordinator), they answer as what they are there.
  const { data, error } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .in('member_type', ['couple', 'coordinator'])
    .limit(1);
  if (error) logQueryError('appointments.resolveRole', error, { event_id: eventId }, 'graceful_degrade');
  if (data && data.length > 0) return 'couple';
  return refused(refusal);
}

/**
 * proposeAppointment — either side proposes a meeting on a booked relationship.
 * RLS-gated insert (booked vendor ∩ own profile, OR event member); status
 * 'proposed'; initiated_by = the caller's resolved role; proposed_by_user_id =
 * auth.uid(). Notifies the OTHER party best-effort.
 */
export async function proposeAppointment(formData: FormData): Promise<void | Refused> {
  const eventId = str(formData.get('event_id'), 64);
  const vendorProfileId = str(formData.get('vendor_profile_id'), 64);
  const returnPath = safeReturnPath(formData.get('return_path'));
  // In-person or Virtual only — a Virtual meeting is stored as 'video'; nothing
  // new is written as 'voice' (owner 2026-10-28: no calls inside Setnayan).
  const kind = postedKindToStored(formData.get('kind'));
  const type = str(formData.get('type'), 60);
  if (!type) return refused('Pick what the meeting is for.');
  if (!eventId || !kind) return refused(NOT_SAVED);
  // A Virtual meeting is a Jitsi link of ours — made here when the form's is missing or not ours
  // (owner 2026-11-04 "VIRTUAL = JITSI ONLY"). Nothing another app's is ever written.
  const virtualLocation = kind === 'video' ? virtualLocationFromForm(formData) : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Custom meetings require a free-text name.
  const customLabel = type === 'custom' ? str(formData.get('custom_label'), 120) : null;
  if (type === 'custom' && !customLabel) return refused('Give the meeting a name.');

  const initiatedBy = await resolveRole(supabase, user.id, vendorProfileId, eventId);
  if (typeof initiatedBy !== 'string') return initiatedBy;

  const { error } = await supabase.from('event_appointments').insert({
    event_id: eventId,
    vendor_profile_id: vendorProfileId,
    thread_id: str(formData.get('thread_id'), 64),
    kind,
    type,
    custom_label: customLabel,
    location:
      kind === 'in_person'
        ? str(formData.get('location'), 300)
        : virtualLocation,
    scheduled_at: toIso(formData.get('scheduled_at')),
    duration_min: toDuration(formData.get('duration_min')),
    status: 'proposed',
    initiated_by: initiatedBy,
    proposed_by_user_id: user.id,
    note: str(formData.get('note'), 1000),
  });

  // Said, never swallowed: the form keeps what was typed and shows its one plain line.
  if (error) {
    logQueryError('proposeAppointment', error, { event_id: eventId });
    return refused(NOT_SAVED);
  }
  {
    const label = str(formData.get('label'), 120) ?? customLabel ?? type;
    await notifyOtherParty({
      party: initiatedBy === 'vendor' ? 'couple' : 'vendor',
      eventId,
      vendorProfileId,
      title: `Meeting proposed: ${label}`,
      body: askedTime(toIso(formData.get('scheduled_at'))),
    });
  }

  revalidatePath(revalidationTarget(returnPath));
  redirect(returnPath);
}

/**
 * respondAppointment — the COUNTERPARTY confirms / declines / proposes a new
 * time on a 'proposed' row. Single-winner via the status='proposed' WHERE
 * precondition. Only the party who did NOT propose may respond (propose_new
 * flips initiated_by to the responder and keeps the row proposed). Notifies the
 * other side best-effort.
 */
export async function respondAppointment(formData: FormData): Promise<void | Refused> {
  // Withdraw / Cancel meeting ride this export (decision=cancel) instead of an export of their own: every
  // exported server action is one Vercel route (lint-server-action-budget.mjs), and createMeetingRoom needed the slot.
  if (formData.get('decision') === 'cancel') return cancelAppointment(formData);
  const appointmentId = str(formData.get('appointment_id'), 64);
  const eventId = str(formData.get('event_id'), 64);
  const vendorProfileId = str(formData.get('vendor_profile_id'), 64);
  const returnPath = safeReturnPath(formData.get('return_path'));
  const decisionRaw = formData.get('decision');
  const decision =
    decisionRaw === 'confirm' || decisionRaw === 'decline' || decisionRaw === 'propose_new'
      ? decisionRaw
      : null;
  if (!appointmentId || !eventId || !decision) return refused(NOT_FOUND);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const actorRole = await resolveRole(supabase, user.id, vendorProfileId, eventId);
  if (typeof actorRole !== 'string') return actorRole;

  // Read the current row (RLS-scoped) to enforce the counterparty rule + the
  // single-winner precondition, and to build a readable notification label.
  const { data: apptRow, error: readErr } = await supabase
    .from('event_appointments')
    .select('status, initiated_by, type, custom_label, kind, scheduled_at')
    .eq('appointment_id', appointmentId)
    .maybeSingle();
  const appt = apptRow as
    | {
        status: string;
        initiated_by: string | null;
        type: string;
        custom_label: string | null;
        kind: AppointmentKind;
        scheduled_at: string | null;
      }
    | null;
  if (readErr) {
    logQueryError('respondAppointment.read', readErr, { event_id: eventId });
    return refused(NOT_SAVED);
  }
  if (!appt) return refused(NOT_FOUND);
  // Act only on a live proposal you did NOT author.
  if (appt.status !== 'proposed' || appt.initiated_by === actorRole) {
    revalidatePath(revalidationTarget(returnPath));
    return refused(appt.status === 'proposed' ? 'A new time was already sent. The other side answers now.' : NO_LONGER_OPEN);
  }

  const label =
    str(formData.get('label'), 120) ??
    (appt!.type === 'custom' ? appt!.custom_label ?? 'appointment' : appt!.type);

  const now = new Date().toISOString();
  const update: Record<string, unknown> = { updated_at: now };
  if (decision === 'confirm') {
    update.status = 'confirmed';
  } else if (decision === 'decline') {
    update.status = 'cancelled';
  } else {
    // propose_new — carry a fresh time, flip authorship to the responder, and
    // keep the row proposed so the original proposer confirms next.
    const newAt = toIso(formData.get('scheduled_at'));
    if (!newAt) return refused(PICK_A_TIME);
    // 🔑 KEEP WHAT WE ARE ABOUT TO DESTROY. This UPDATE is the only writer of
    // `scheduled_at` after creation, so without the line below the time a
    // meeting moved FROM is gone forever — and the conversation's Decisions
    // view cannot show "moved from Sat 26 Sep to Sun 27 Sep", only the new
    // time, silently, as though it had always said that.
    //
    // Written from `appt!.scheduled_at` — the value read under the same
    // `status='proposed'` precondition that guards this update — so a losing
    // racer, which updates 0 rows, cannot record a move that never happened.
    update.previous_scheduled_at = appt!.scheduled_at;
    update.scheduled_at = newAt;
    update.initiated_by = actorRole;
    update.proposed_by_user_id = user.id;
    update.status = 'proposed';
    const newDuration = toDuration(formData.get('duration_min'));
    if (newDuration) update.duration_min = newDuration;
  }

  const { data: updated, error: writeErr } = await supabase
    .from('event_appointments')
    .update(update)
    .eq('appointment_id', appointmentId)
    .eq('status', 'proposed')
    .select('appointment_id');
  if (writeErr) {
    logQueryError('respondAppointment.write', writeErr, { event_id: eventId });
    return refused(NOT_SAVED);
  }
  // Single-winner: the loser updated 0 rows. Nobody is notified, and the loser is told.
  if (!updated || updated.length === 0) {
    revalidatePath(revalidationTarget(returnPath));
    return refused(NO_LONGER_OPEN);
  }
  const otherParty: AppointmentInitiator = actorRole === 'vendor' ? 'couple' : 'vendor';
  if (decision === 'confirm') {
    // CONFIRM → the appointment_reminder template (PR 12 follow-up MVP): the
    // OTHER party (who proposed) gets a "you're confirmed for X on <date>"
    // notification + branded email. Best-effort — never blocks the write.
    const kindLabel = (APPOINTMENT_KIND_LABEL[appt!.kind] ?? 'Meeting').toLowerCase();
    const when = formatWhenManila(appt!.scheduled_at);
    await notifyOtherParty({
      party: otherParty,
      eventId,
      vendorProfileId,
      type: 'appointment_reminder',
      title: `Appointment confirmed: ${label}`,
      body: `Your ${kindLabel} "${label}" is confirmed for ${when}. Open Schedule in this booking to add it to your calendar, or to join when it starts.`,
    });
  } else {
    const title =
      decision === 'decline' ? `Meeting declined: ${label}` : `New time proposed: ${label}`;
    const body =
      decision === 'propose_new'
        ? askedTime(toIso(formData.get('scheduled_at')))
        : 'If you still want to meet, pick another time.';
    await notifyOtherParty({ party: otherParty, eventId, vendorProfileId, title, body });
  }

  revalidatePath(revalidationTarget(returnPath));
  redirect(returnPath);
}

/**
 * cancelAppointment — either side cancels a proposed or confirmed meeting.
 * RLS scopes the update to the caller's relationship; the status IN (...) guard
 * keeps done/cancelled rows immutable. Notifies the other side best-effort.
 * Reached through respondAppointment with decision=cancel (not exported — see there).
 */
async function cancelAppointment(formData: FormData): Promise<void | Refused> {
  const appointmentId = str(formData.get('appointment_id'), 64);
  const eventId = str(formData.get('event_id'), 64);
  const vendorProfileId = str(formData.get('vendor_profile_id'), 64);
  const returnPath = safeReturnPath(formData.get('return_path'));
  if (!appointmentId || !eventId) return refused(NOT_FOUND);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const actorRole = await resolveRole(supabase, user.id, vendorProfileId, eventId);
  if (typeof actorRole !== 'string') return actorRole;
  const label = str(formData.get('label'), 120) ?? 'appointment';

  const { data: updated, error: writeErr } = await supabase
    .from('event_appointments')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('appointment_id', appointmentId)
    .in('status', ['proposed', 'confirmed'])
    .select('appointment_id');
  if (writeErr) {
    logQueryError('cancelAppointment', writeErr, { event_id: eventId });
    return refused(NOT_SAVED);
  }
  if (!updated || updated.length === 0) {
    revalidatePath(revalidationTarget(returnPath));
    return refused(NO_LONGER_LIVE);
  }
  await notifyOtherParty({
    party: actorRole === 'vendor' ? 'couple' : 'vendor',
    eventId,
    vendorProfileId,
    title: `Meeting cancelled: ${label}`,
    body: 'The other party cancelled this meeting.',
  });

  revalidatePath(revalidationTarget(returnPath));
  redirect(returnPath);
}

export type MeetingRoomResult =
  | { ok: true; href: string; createdAt: string; createdByMe: boolean }
  | { ok: false; error: string };

/**
 * createMeetingRoom — "Create the room" on a Virtual meeting (owner 2026-11-04, DECISION_LOG "ONE BUTTON THAT SAYS
 * WHAT THE ROOM NEEDS"). Records the room as created — who and when — ONCE, and returns the Jitsi link to open.
 *
 *   · WHO: the caller's own session — the event_appointments UPDATE policies already scope the row to the two sides
 *     of the meeting, so an outsider's update matches nothing. The values themselves are the database's
 *     (`tg_event_appointments_room_set_once`: `now()` / `auth.uid()`, frozen after the first press).
 *   · ONCE: a second press is a no-op — the update is filtered on `room_created_at IS NULL`, and the trigger keeps
 *     the first values regardless. Either way the caller gets the room's link back and is sent in.
 *   · A row with no link yet (an older Virtual meeting) gets its Jitsi link made here, in the same update.
 *   · In place: returns state, never redirects; revalidates so a refresh reads "Enter the room".
 */
export async function createMeetingRoom(appointmentId: string, returnPath: string): Promise<MeetingRoomResult> {
  const id = typeof appointmentId === 'string' ? appointmentId.slice(0, 64) : '';
  if (!id) return { ok: false, error: 'This meeting could not be found.' };
  const back = safeReturnPath(returnPath);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sign in again to open the room.' };

  const { data: row } = await supabase
    .from('event_appointments')
    .select('location, kind, status, room_created_at, room_created_by')
    .eq('appointment_id', id)
    .maybeSingle();
  const r = row as {
    location: string | null;
    kind: string;
    status: string;
    room_created_at: string | null;
    room_created_by: string | null;
  } | null;
  if (!r || (r.kind !== 'video' && r.kind !== 'voice')) return { ok: false, error: 'This meeting could not be found.' };
  if (r.status !== 'confirmed') return { ok: false, error: 'The room opens once the meeting is confirmed.' };

  const existing = parseVirtualLocation(r.location);
  const location = existing.value ? r.location : encodeJitsiLocation(makeJitsiLink());

  if (!r.room_created_at) {
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('event_appointments')
      // The trigger replaces both values with now() / auth.uid() — these only say "create it".
      .update({ room_created_at: now, room_created_by: user.id, location, updated_at: now })
      .eq('appointment_id', id)
      .is('room_created_at', null);
    if (error) {
      console.error('[appointments] create meeting room refused', error);
      return { ok: false, error: 'Could not create the room — please try again.' };
    }
  }

  // Read back what the database holds — a racing press by the other side is just "already created".
  const { data: after } = await supabase
    .from('event_appointments')
    .select('location, room_created_at, room_created_by')
    .eq('appointment_id', id)
    .maybeSingle();
  const a = after as { location: string | null; room_created_at: string | null; room_created_by: string | null } | null;
  const handoff = a ? virtualHandoff(parseVirtualLocation(a.location)) : null;
  if (!a || !a.room_created_at || !handoff) {
    return { ok: false, error: 'This meeting can no longer be changed.' };
  }
  revalidatePath(revalidationTarget(back));
  return { ok: true, href: handoff.href, createdAt: a.room_created_at, createdByMe: a.room_created_by === user.id };
}
