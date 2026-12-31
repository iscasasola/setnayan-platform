'use server';

// ============================================================================
// app/_components/negotiation-actions.ts
//
// Negotiation auto-reader Phase 1 — turn a chat message into a SCHEDULE REQUEST.
// The couple/vendor taps the "set up this meeting" chip under a message the
// reader flagged (lib/chat-negotiation-detect.ts); this action inserts an
// event_appointments row (the EXISTING propose→confirm/decline/propose-new
// machine, migration 20270713200000) AND posts a chat_messages card pointing at
// it (chat_messages.appointment_id, migration 20270920827160) so it renders
// inline in the thread. The counterparty then Accepts / Proposes-new-time /
// Declines via the existing respondAppointment action.
//
// AUTHORIZATION IS RLS. The appointment insert + card insert run under the
// caller's OWN session client, so the event_appointments / chat_messages
// policies are the boundary (event member OR booked vendor on the thread). The
// admin client is used ONLY to fan out the best-effort notification. Gated
// behind NEXT_PUBLIC_CHAT_NEGOTIATION_V1 — a no-op when the flag is off.
// ============================================================================

import { knownEventDay } from '@/lib/event-date-words';
import { agree } from '@/lib/client-words';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openTheCoordinatorsSeatForBooking } from '@/lib/coordinator-grant';
import { fetchThreadById } from '@/lib/chat';
import { emitNotification } from '@/lib/notification-emit';
import { emitShopNotice } from '@/lib/shop-notice.server';
import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import { chatNegotiationEnabled } from '@/lib/chat-negotiation-flag';
import { bookVendorAtChatLock } from '@/lib/chat-lock-booking.server';
import { CLOSED_DAY_COUPLE_MESSAGE } from '@/lib/closed-day.server';
import { VENDOR_NOT_VERIFIED_COUPLE_MESSAGE } from '@/lib/vendor-verification';
import { BOOKINGS_CLOSED_COUPLE_MESSAGE } from '@/lib/bookings-open';
import { datetimeLocalToIso } from '@/lib/schedule';
import { postedKindToStored } from '@/lib/appointments';
import { virtualLocationFromForm } from '@/lib/virtual-meeting';
import {
  signedAmount,
  AMENDMENT_ITEM_KINDS,
  type AmendmentItemKind,
} from '@/lib/proposal-amendments';
import { dealLockReadiness, dealLockRefusal } from '@/lib/deal-lock-readiness';
import { revalidationTarget } from '@/lib/return-path';
import { formatCount } from '@/lib/format-number';
import { isSafeNext } from '@/lib/safe-next';
import { demoBookingRefusal } from '@/lib/demo-scope';
import { askRefusal, LOCK_REFUSAL_WORDS } from '@/lib/supplier-locks';
import { acceptClaimChangeQuote } from '@/lib/supplier-purchase-change.server';
import { plusGateRefusal } from '@/lib/shop-plus-gate';
import { shopPlusGate } from '@/lib/shop-plus-gate.server';
import { routes } from '@/lib/routes';
import { mayChangeClient } from '@/lib/vendor-role';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { floorFlagOf, floorFlagWords } from '@/lib/change-floor';
import { pickChatBooking, type ChatBookingRow } from '@/lib/chat-booking';

/**
 * A refusal is an ANSWER the form keeps under its button (`NotThroughForm`, `heardOrLeft`): the words stay until the next
 * press and what was typed is kept. It never travels in the address, where the page's toast said it for a few seconds.
 */
type Refused = { status: 'error'; message: string };
const refused = (message: string): Refused => ({ status: 'error', message });
const NOT_SENT = 'We could not send that. Try again.';
const NOT_OPEN_YET = 'You can send this once the inquiry is accepted.';
const ALREADY_ANSWERED = 'This was already answered.';
const notBookedWords = (role: 'couple' | 'vendor'): string =>
  role === 'vendor' ? 'You can send a deal once the hosts have booked you.' : 'Book this supplier first to send quote changes.';
const NOT_YOURS_TO_SEND = 'Only the hosts, or the shop’s owner and managers, can send this.';

function str(v: FormDataEntryValue | null, max: number): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim().slice(0, max);
  return t.length > 0 ? t : null;
}

function safeReturn(v: FormDataEntryValue | null): string | null {
  const p = str(v, 300);
  return isSafeNext(p) ? p : null; // THE ONE RULE (lib/safe-next.ts)
}

/**
 * Create a schedule request from a chat message. Inserts a 'proposed'
 * event_appointments row and posts a chat_messages card linking to it. No-op
 * (redirect back) when the flag is off, the thread isn't accepted, or the caller
 * isn't a member. Best-effort notification to the other party.
 */
export async function createScheduleRequestFromChat(formData: FormData): Promise<void | Refused> {
  const threadId = str(formData.get('thread_id'), 64);
  const back = safeReturn(formData.get('return_to'));
  const dest = back ?? '/dashboard';

  if (!chatNegotiationEnabled() || !threadId) redirect(dest);

  // In-person or Virtual only — Virtual is stored as 'video'; nothing new is
  // written as 'voice' (owner 2026-10-28: no calls inside Setnayan).
  const kind = postedKindToStored(formData.get('kind'));
  // A picked DATE (yyyy-mm-dd) + a TIME slot (HH:MM), combined at Manila (+08:00).
  const date = str(formData.get('date'), 10);
  const time = str(formData.get('time'), 5);
  const title = str(formData.get('title'), 120);
  const shapeOk =
    !!date && !!time && /^\d{4}-\d{2}-\d{2}$/.test(date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  if (!kind || !shapeOk) return refused('Pick a day and a time for the meeting.');
  // Read at the VENUE. The offset used to be typed in right here, which meant
  // three copies of it across the appointment paths and one form that never
  // got one at all.
  const scheduledIso = datetimeLocalToIso(`${date}T${time}:00`);
  if (!scheduledIso) return refused('Pick a day and a time for the meeting.');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const thread = await fetchThreadById(supabase, threadId);
  // Schedule requests only make sense on an OPEN (accepted) relationship.
  if (!thread || thread.inquiry_status !== 'accepted') return refused(NOT_OPEN_YET);

  // The caller's side of this conversation. RLS independently enforces write access, so a mis-derived role can never
  // grant access — this only stamps initiated_by truthfully.
  const role = await sideOfThread(supabase, thread, user.id);
  if (!role) return refused(NOT_YOURS_TO_SEND);

  // A Virtual meeting is a Jitsi link of ours — made here when the form's is missing or not ours
  // (owner 2026-11-04 "VIRTUAL = JITSI ONLY"). Nothing another app's is ever written.
  const virtualLocation = kind === 'video' ? virtualLocationFromForm(formData) : null;

  // Window rule (owner 2026-07-24): a meeting must fall between TODAY and the day
  // BEFORE the event. Compare Manila calendar dates as strings (tz-correct, no
  // clock math). Server-authoritative — the client date input also bounds it.
  const todayManila = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(
    new Date(),
  );
  const { data: evRow } = await supabase
    .from('events')
    .select('event_date, event_date_precision')
    .eq('event_id', thread.event_id)
    .maybeSingle();
  const ev = evRow as { event_date?: string | null; event_date_precision?: string | null } | null;
  // Only a chosen day closes the calendar for meetings.
  const eventDate = knownEventDay(ev?.event_date, ev?.event_date_precision);
  // 🪪 A ＋ tool needs a verified shop — the SHOP's side only; a couple asking for a meeting is never gated.
  if (role === 'vendor') {
    const refusal = plusGateRefusal(await shopPlusGate(supabase, thread.vendor_profile_id));
    if (refusal) return refused(refusal);
  }
  if ((date as string) < todayManila) return refused('Pick a meeting date from today onward.');
  if (eventDate && (date as string) >= eventDate) {
    return refused('Meetings must be scheduled before the event day.');
  }

  const label = title ?? 'Meeting';

  // Insert the appointment (RLS-scoped) and read back its id for the card FK.
  const { data: appt, error: apptErr } = await supabase
    .from('event_appointments')
    .insert({
      event_id: thread.event_id,
      vendor_profile_id: thread.vendor_profile_id,
      thread_id: thread.thread_id,
      kind,
      type: 'custom',
      custom_label: label,
      location: virtualLocation,
      scheduled_at: scheduledIso,
      status: 'proposed',
      initiated_by: role,
      proposed_by_user_id: user.id,
    })
    .select('appointment_id')
    .maybeSingle();
  if (apptErr || !appt) {
    console.error('[negotiation] appointment insert failed:', apptErr?.message);
    return refused(NOT_SENT);
  }
  const appointmentId = (appt as { appointment_id: string }).appointment_id;

  // Post the in-thread card. body satisfies the 1-4000 char CHECK and is the
  // graceful fallback if the card ever renders before the appointment loads.
  // sender_user_id / sender_role omitted — `authenticated` holds no INSERT
  // privilege on either (migration 20271132839561); the DB derives both from
  // auth.uid() and resolves the SAME role `role` was derived from above.
  const { error: cardErr } = await supabase.from('chat_messages').insert({
    thread_id: thread.thread_id,
    event_id: thread.event_id,
    vendor_profile_id: thread.vendor_profile_id,
    body: `📅 Meeting request: ${label}`,
    appointment_id: appointmentId,
  });
  if (cardErr) {
    // The appointment exists; only the card failed. Log + continue (the
    // appointment is still visible on the Schedule surface).
    console.error('[negotiation] appointment card insert failed:', cardErr.message);
  }

  // Notify the OTHER party best-effort (admin client only fans out; it never
  // authorized the writes above). Never blocks the request.
  try {
    const admin = createAdminClient();
    if (role === 'couple') {
      const { data: prof } = await admin
        .from('vendor_profiles')
        .select('user_id')
        .eq('vendor_profile_id', thread.vendor_profile_id)
        .maybeSingle();
      const vendorUserId = (prof as { user_id?: string | null } | null)?.user_id ?? null;
      if (vendorUserId) {
        await emitShopNotice({
          vendorProfileId: thread.vendor_profile_id,
          eventId: thread.event_id,
          userId: vendorUserId,
          type: 'schedule_suggestion',
          title: `Meeting requested: ${label}`,
          body: 'Open the chat to accept, propose a new time, or decline.',
          relatedUrl: supplierChatHref(thread.event_id, thread.thread_id),
        });
      }
    } else {
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', thread.event_id)
        .eq('member_type', 'couple');
      for (const m of (members ?? []) as Array<{ user_id: string | null }>) {
        if (!m.user_id || m.user_id === user.id) continue;
        await emitNotification({
          userId: m.user_id,
          type: 'schedule_suggestion',
          title: `Meeting requested: ${label}`,
          body: 'Open the chat to accept, propose a new time, or decline.',
          relatedUrl: routes.dashboard.messages.detail(thread.event_id, thread.thread_id),
        });
      }
    }
  } catch (e) {
    console.error('[negotiation] notify failed:', e);
  }

  if (back) {
    revalidatePath(revalidationTarget(back));
    redirect(back);
  }
  redirect(dest);
}

// ============================================================================
// Phase 2 — DISCOUNT + INCLUSION requests as in-chat CHANGE ORDERS.
//
// A discount/inclusion message the reader flagged becomes a couple-raised (or
// vendor-countered) vendor_change_orders row (the existing propose→accept/
// decline machine + single-winner RPCs, migration 20270320861005) posted inline
// via chat_messages.change_order_id (migration 20270921698789). The counterparty
// Accepts (settles the signed delta into the budget ledger) / Declines /
// Counters (raises the opposite-role change order). Change orders require a
// BOOKED vendor (an event_vendors row) — a request before booking no-ops with an
// error flag. All writes run under the caller's OWN session (RLS + the RPCs are
// the boundary); the admin client only fans out notifications.
// ============================================================================

type ThreadRole = { userId: string; thread: NonNullable<Awaited<ReturnType<typeof fetchThreadById>>>; role: 'couple' | 'vendor' };

/**
 * Which side of this conversation is the caller on? A host of the event, or the SHOP: its owner, its managers, or
 * the Account Manager who has this client (`mayChangeClient`, the database's own line). Other staff are neither, and the
 * page draws them no button (`canAnswer`).
 */
async function sideOfThread(
  supabase: Awaited<ReturnType<typeof createClient>>,
  thread: { event_id: string; vendor_profile_id: string },
  userId: string,
): Promise<'couple' | 'vendor' | null> {
  const [coupleCheck, forTheShop] = await Promise.all([
    supabase
      .from('event_members')
      .select('event_id')
      .eq('event_id', thread.event_id)
      .eq('user_id', userId)
      .eq('member_type', 'couple')
      .maybeSingle(),
    mayChangeClient(supabase, userId, thread.vendor_profile_id, thread.event_id),
  ]);
  return coupleCheck.data ? 'couple' : forTheShop ? 'vendor' : null;
}

/** Load the thread + resolve the caller's role, or null if unauthenticated /
 *  not an accepted thread / not a member. */
async function loadThreadRole(
  supabase: Awaited<ReturnType<typeof createClient>>,
  threadId: string,
): Promise<ThreadRole | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const thread = await fetchThreadById(supabase, threadId);
  if (!thread || thread.inquiry_status !== 'accepted') return null;
  const role = await sideOfThread(supabase, thread, user.id);
  if (!role) return null;
  return { userId: user.id, thread, role };
}

/**
 * The booking (event_vendors row) this conversation is about, `null` when there is none, or `'unread'` when it could not
 * be read — which is never said as "not booked".
 *
 * The hosts read it with their own session. A supplier's session reads no `event_vendors` row at all, so for the
 * supplier it is read here on the server — after `loadThreadRole` has proved the shop on this conversation is theirs,
 * for this conversation's event and shop only, and only its id leaves. A supplier's change is for a booking that is made.
 * There can be several rows: `pickChatBooking` picks the same one for both sides.
 */
async function resolveEventVendorId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  { thread, role }: ThreadRole,
  /** The quotation the deal changes. */
  quoteId: string | null,
): Promise<{ id: string | null } | 'unread'> {
  const booking = (role === 'vendor' ? createAdminClient() : supabase)
    .from('event_vendors')
    .select('vendor_id, service_id, package_role, status, created_at')
    .eq('event_id', thread.event_id)
    .eq('marketplace_vendor_id', thread.vendor_profile_id)
    .is('archived_at', null);
  const [rows, quote] = await Promise.all([
    role === 'vendor' ? booking.in('status', [...BOOKED_EVENT_VENDOR_STATUSES]) : booking,
    quoteId === null
      ? { data: null, error: null }
      : supabase.from('vendor_proposals').select('service_card_ids').eq('proposal_id', quoteId).maybeSingle(),
  ]);
  if (rows.error || quote.error) {
    console.error('[negotiation] booking read failed:', (rows.error ?? quote.error)?.message);
    return 'unread';
  }
  const cards = (quote.data as { service_card_ids: string[] | null } | null)?.service_card_ids ?? [];
  return { id: pickChatBooking((rows.data ?? []) as ChatBookingRow[], cards) };
}

/** Best-effort notification to the party who did NOT act. */
async function notifyChangeCounterparty(
  ctx: ThreadRole,
  title: string,
  kind: 'raised' | 'accepted' | 'declined',
): Promise<void> {
  const { thread, role } = ctx;
  const verb =
    kind === 'raised' ? 'sent a request' : kind === 'accepted' ? 'accepted' : 'declined';
  try {
    const admin = createAdminClient();
    if (role === 'couple') {
      // notify the vendor
      const { data: vp } = await admin
        .from('vendor_profiles')
        .select('user_id')
        .eq('vendor_profile_id', thread.vendor_profile_id)
        .maybeSingle();
      const vendorUserId = (vp as { user_id?: string | null } | null)?.user_id ?? null;
      if (vendorUserId) {
        await emitShopNotice({
          vendorProfileId: thread.vendor_profile_id,
          eventId: thread.event_id,
          userId: vendorUserId,
          type: 'schedule_suggestion',
          title: `Couple ${verb}: ${title.slice(0, 60)}`,
          body: 'Open the chat to respond.',
          relatedUrl: supplierChatHref(thread.event_id, thread.thread_id),
        });
      }
    } else {
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', thread.event_id)
        .eq('member_type', 'couple');
      for (const m of (members ?? []) as Array<{ user_id: string | null }>) {
        if (!m.user_id || m.user_id === ctx.userId) continue;
        await emitNotification({
          userId: m.user_id,
          type: 'schedule_suggestion',
          title: `Supplier ${verb}: ${title.slice(0, 60)}`,
          body: 'Open the chat to respond.',
          relatedUrl: routes.dashboard.messages.detail(thread.event_id, thread.thread_id),
        });
      }
    }
  } catch (e) {
    console.error('[negotiation] change notify failed:', e);
  }
}

/** respondChangeRequestFromChat — the counterparty accepts / declines. */
async function respondChangeRequestFromChat(formData: FormData): Promise<void> {
  const threadId = str(formData.get('thread_id'), 64);
  const changeOrderId = str(formData.get('change_order_id'), 64);
  const back = safeReturn(formData.get('return_to'));
  const dest = back ?? '/dashboard';
  const decisionRaw = formData.get('decision');
  const decision = decisionRaw === 'accept' || decisionRaw === 'decline' ? decisionRaw : null;
  if (!chatNegotiationEnabled() || !threadId || !changeOrderId || !decision) redirect(dest);

  const supabase = await createClient();
  const ctx = await loadThreadRole(supabase, threadId);
  if (!ctx) redirect(dest);

  // The single-winner RPCs enforce counterparty ownership + idempotency.
  const { error } =
    decision === 'accept'
      ? await supabase.rpc('accept_change_order', { p_change_order_id: changeOrderId })
      : await supabase.rpc('decline_change_order', {
          p_change_order_id: changeOrderId,
          p_reason: str(formData.get('reason'), 500),
        });
  if (error) {
    console.error('[negotiation] change respond failed:', error.message);
    const why = floorFlagWords(floorFlagOf(error.message), 'accept', ctx.role === 'vendor' ? 'shop' : 'hosts');
    if (back) redirect(`${back}${back.includes('?') ? '&' : '?'}error=1${why ? `&msg=${encodeURIComponent(why)}` : ''}`);
    redirect(dest);
  }

  const { data: co } = await supabase
    .from('vendor_change_orders')
    .select('title')
    .eq('change_order_id', changeOrderId)
    .maybeSingle();
  await notifyChangeCounterparty(ctx, (co as { title?: string } | null)?.title ?? 'Request', decision === 'accept' ? 'accepted' : 'declined');

  if (back) {
    revalidatePath(revalidationTarget(back));
    redirect(back);
  }
  redirect(dest);
}

// ============================================================================
// Phase 3 — BUNDLED PROPOSAL AMENDMENTS.
//
// One request that lists MANY items (discount / add-on / freebie / specialized
// request) shown against the current proposal. Backed by proposal_amendments +
// proposal_amendment_items (migration 20270924533987), state machine via a
// status='proposed' precondition update (single-winner, like appointments). The
// counterparty accepts / counters / declines the whole bundle; the vendor stamps
// accepted 'request' items delivered (checklist). Requires a BOOKED vendor
// (event_vendors row). Ledger settlement is a follow-up (see the migration).
// ============================================================================

type AmendmentItemInput = { kind: AmendmentItemKind; label: string; amount_php: number | null };

/** Parse + validate the client-serialized item bundle (a JSON string). */
function parseAmendmentItems(raw: FormDataEntryValue | null): AmendmentItemInput[] | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 20) return null;
  const out: AmendmentItemInput[] = [];
  for (const it of parsed) {
    if (!it || typeof it !== 'object') return null;
    const kind = (it as { kind?: unknown }).kind;
    const label = (it as { label?: unknown }).label;
    const amount = (it as { amount?: unknown }).amount;
    if (typeof kind !== 'string' || !(AMENDMENT_ITEM_KINDS as readonly string[]).includes(kind)) {
      return null;
    }
    if (typeof label !== 'string' || label.trim().length === 0) return null;
    const mag = typeof amount === 'number' ? amount : Number(amount);
    out.push({
      kind: kind as AmendmentItemKind,
      label: label.trim().slice(0, 200),
      amount_php: signedAmount(kind as AmendmentItemKind, Number.isFinite(mag) ? mag : null),
    });
  }
  return out;
}

/** Latest live proposal for the thread's (event, vendor) — its total is the
 *  "current" baseline the amendment is shown against. Null if none, 'unread' if it could not be read. */
async function latestProposal(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  vendorProfileId: string,
): Promise<{ proposalId: string; totalCentavos: number } | null | 'unread'> {
  const { data, error } = await supabase
    .from('vendor_proposals')
    .select('proposal_id, total_centavos')
    .eq('event_id', eventId)
    .eq('vendor_profile_id', vendorProfileId)
    .in('status', ['sent', 'viewed', 'accepted'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error('[negotiation] quotation read failed:', error.message);
    return 'unread';
  }
  if (!data) return null;
  const row = data as { proposal_id: string; total_centavos: number };
  return { proposalId: row.proposal_id, totalCentavos: row.total_centavos };
}

/** Write an amendment and its items (RLS-scoped). Returns the amendment_id, or null with nothing left open. */
async function writeAmendment(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ctx: ThreadRole,
  eventVendorId: string,
  baseProposalId: string | null,
  items: AmendmentItemInput[],
  note: string | null,
): Promise<string | null> {
  const { thread, role, userId } = ctx;
  const { data, error } = await supabase
    .from('proposal_amendments')
    .insert({
      event_id: thread.event_id,
      event_vendor_id: eventVendorId,
      vendor_profile_id: thread.vendor_profile_id,
      thread_id: thread.thread_id,
      base_proposal_id: baseProposalId,
      raised_by: role,
      proposed_by_user_id: userId,
      note,
      status: 'proposed',
    })
    .select('amendment_id')
    .maybeSingle();
  if (error || !data) {
    console.error('[negotiation] amendment insert failed:', error?.message);
    return null;
  }
  const amendmentId = (data as { amendment_id: string }).amendment_id;

  const { error: itemsErr } = await supabase.from('proposal_amendment_items').insert(
    items.map((it, idx) => ({
      amendment_id: amendmentId,
      event_id: thread.event_id,
      vendor_profile_id: thread.vendor_profile_id,
      item_kind: it.kind,
      label: it.label,
      amount_php: it.amount_php,
      sort_order: idx,
    })),
  );
  if (itemsErr) {
    console.error('[negotiation] amendment items insert failed:', itemsErr.message);
    await takeBackAmendment(amendmentId);
    return null;
  }
  return amendmentId;
}

/**
 * Withdraw a deal this request has just written and shown to nobody. Whoever raised a deal cannot change it from their
 * session, so the server does it, for that one new id only.
 */
async function takeBackAmendment(amendmentId: string): Promise<void> {
  const { error } = await createAdminClient()
    .from('proposal_amendments')
    .update({ status: 'withdrawn', updated_at: new Date().toISOString() })
    .eq('amendment_id', amendmentId)
    .eq('status', 'proposed');
  if (error) console.error('[negotiation] taking back an unshown deal failed:', error.message);
}

/** Post a written amendment's card in the conversation and tell the other side. */
async function postAmendment(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ctx: ThreadRole,
  amendmentId: string,
  fallbackBody: string,
): Promise<void> {
  const { thread } = ctx;

  // sender_user_id / sender_role omitted — derived in the DB from auth.uid()
  // (migration 20271132839561); `authenticated` cannot write either column.
  const { error: cardErr } = await supabase.from('chat_messages').insert({
    thread_id: thread.thread_id,
    event_id: thread.event_id,
    vendor_profile_id: thread.vendor_profile_id,
    body: fallbackBody,
    amendment_id: amendmentId,
  });
  if (cardErr) console.error('[negotiation] amendment card insert failed:', cardErr.message);

  await notifyChangeCounterparty(ctx, 'Deal', 'raised');
}

/**
 * 🔒 THE SUPPLIER LOCKED THIS QUOTATION (FINAL RULINGS 2026-11-09) — the hosts' counter-offer is refused BEFORE anything
 * is written. The database
 * refuses the insert too (`proposal_amendments_respect_the_lock`); this is the half that says why.
 */
async function quoteLockedWords(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ctx: ThreadRole,
  base: { proposalId: string } | null,
): Promise<string | null> {
  if (ctx.role !== 'couple' || !base) return null;
  return (await askRefusal(supabase, 'quote', base.proposalId)) === 'quote_locked' ? LOCK_REFUSAL_WORDS.quote_locked : null;
}

/** createAmendmentFromChat — raise a bundled amendment. */
export async function createAmendmentFromChat(formData: FormData): Promise<void | Refused> {
  const threadId = str(formData.get('thread_id'), 64);
  const back = safeReturn(formData.get('return_to'));
  const dest = back ?? '/dashboard';
  if (!chatNegotiationEnabled() || !threadId) redirect(dest);

  const items = parseAmendmentItems(formData.get('items'));
  const note = str(formData.get('note'), 2000);
  if (!items) return refused('Add at least one item, with a name.');

  const supabase = await createClient();
  const ctx = await loadThreadRole(supabase, threadId);
  if (!ctx) return refused(NOT_YOURS_TO_SEND);

  const base = await latestProposal(supabase, ctx.thread.event_id, ctx.thread.vendor_profile_id);
  if (base === 'unread') return refused(NOT_SENT);
  const booking = await resolveEventVendorId(supabase, ctx, base?.proposalId ?? null);
  if (booking === 'unread') return refused(NOT_SENT);
  if (!booking.id) return refused(notBookedWords(ctx.role));
  const locked = await quoteLockedWords(supabase, ctx, base);
  if (locked) return refused(locked);

  const n = items.length;
  const amendmentId = await writeAmendment(supabase, ctx, booking.id, base?.proposalId ?? null, items, note);
  if (!amendmentId) return refused(NOT_SENT);
  await postAmendment(supabase, ctx, amendmentId, `🧾 Deal — ${formatCount(n)} item${n === 1 ? "" : "s"}`);

  if (back) {
    revalidatePath(revalidationTarget(back));
    redirect(back);
  }
  redirect(dest);
}

/** respondAmendmentFromChat — the counterparty accepts / declines the bundle. */
export async function respondAmendmentFromChat(formData: FormData): Promise<void | Refused> {
  const threadId = str(formData.get('thread_id'), 64);
  const amendmentId = str(formData.get('amendment_id'), 64);
  const back = safeReturn(formData.get('return_to'));
  const dest = back ?? '/dashboard';
  const decisionRaw = formData.get('decision');
  const decision = decisionRaw === 'accept' || decisionRaw === 'decline' ? decisionRaw : null;
  if (!chatNegotiationEnabled() || !threadId || !amendmentId || !decision) redirect(dest);

  const supabase = await createClient();
  const ctx = await loadThreadRole(supabase, threadId);
  if (!ctx) return refused(NOT_YOURS_TO_SEND);

  // Single-winner + counterparty: only a 'proposed' amendment the actor did NOT
  // raise may be resolved. RLS scopes the row to this relationship.
  const { data: updated, error: answerErr } = await supabase
    .from('proposal_amendments')
    .update({
      status: decision === 'accept' ? 'accepted' : 'declined',
      decline_reason: decision === 'decline' ? str(formData.get('reason'), 500) : null,
      updated_at: new Date().toISOString(),
    })
    .eq('amendment_id', amendmentId)
    .eq('status', 'proposed')
    .neq('raised_by', ctx.role)
    .select('amendment_id');

  if (updated && updated.length > 0) {
    // 🔒 AN APPROVED CLAIM CHANGE IS LOCKABLE (DECISION_LOG 2026-11-13): when the couple accepts a supplier's claim-door
    // change, the quote staged beside it becomes their accepted quote, so Lock can book it. A no-op for any other Deal.
    if (decision === 'accept' && ctx.role === 'couple') {
      await acceptClaimChangeQuote(createAdminClient(), {
        amendmentId,
        eventId: ctx.thread.event_id,
        shopId: ctx.thread.vendor_profile_id,
        coupleUserId: ctx.userId,
      }).catch((e: unknown) => console.error('[negotiation] claim quote accept failed:', e));
    }
    await notifyChangeCounterparty(ctx, 'Deal', decision === 'accept' ? 'accepted' : 'declined');
  } else {
    if (answerErr) {
      console.error('[negotiation] deal answer failed:', answerErr.message);
      return refused(NOT_SENT);
    }
    if (back) revalidatePath(revalidationTarget(back));
    return refused(ALREADY_ANSWERED);
  }

  if (back) {
    revalidatePath(revalidationTarget(back));
    redirect(back);
  }
  redirect(dest);
}

/** counterAmendmentFromChat — decline the current bundle AND raise a new one. */
export async function counterAmendmentFromChat(formData: FormData): Promise<void | Refused> {
  const threadId = str(formData.get('thread_id'), 64);
  const originalId = str(formData.get('amendment_id'), 64);
  const back = safeReturn(formData.get('return_to'));
  const dest = back ?? '/dashboard';
  if (!chatNegotiationEnabled() || !threadId || !originalId) redirect(dest);

  const items = parseAmendmentItems(formData.get('items'));
  const note = str(formData.get('note'), 2000);
  if (!items) return refused('Add at least one item, with a name.');

  const supabase = await createClient();
  const ctx = await loadThreadRole(supabase, threadId);
  if (!ctx) return refused(NOT_YOURS_TO_SEND);

  const base = await latestProposal(supabase, ctx.thread.event_id, ctx.thread.vendor_profile_id);
  if (base === 'unread') return refused(NOT_SENT);
  const booking = await resolveEventVendorId(supabase, ctx, base?.proposalId ?? null);
  if (booking === 'unread') return refused(NOT_SENT);
  if (!booking.id) return refused(notBookedWords(ctx.role));
  const locked = await quoteLockedWords(supabase, ctx, base);
  if (locked) return refused(locked);

  // The counter is written first, and the original is closed after it, so a write that fails leaves the original open.
  // One winner: only a 'proposed' deal the other side raised is closed here. If somebody answered it meanwhile, the
  // counter is taken back before anybody is shown it.
  const amendmentId = await writeAmendment(supabase, ctx, booking.id, base?.proposalId ?? null, items, note);
  if (!amendmentId) return refused(NOT_SENT);
  const { data: declined, error: declineErr } = await supabase
    .from('proposal_amendments')
    .update({ status: 'declined', decline_reason: 'Countered', updated_at: new Date().toISOString() })
    .eq('amendment_id', originalId)
    .eq('event_id', ctx.thread.event_id)
    .eq('vendor_profile_id', ctx.thread.vendor_profile_id)
    .eq('status', 'proposed')
    .neq('raised_by', ctx.role)
    .select('amendment_id');
  if (declineErr || !declined || declined.length === 0) {
    if (declineErr) console.error('[negotiation] closing the original failed:', declineErr.message);
    await takeBackAmendment(amendmentId);
    if (back) revalidatePath(revalidationTarget(back));
    return refused(declineErr ? NOT_SENT : ALREADY_ANSWERED);
  }
  const n = items.length;
  await postAmendment(supabase, ctx, amendmentId, `🧾 Counter deal — ${formatCount(n)} item${n === 1 ? "" : "s"}`);

  if (back) {
    revalidatePath(revalidationTarget(back));
    redirect(back);
  }
  redirect(dest);
}

/** markAmendmentItemDelivered — the VENDOR stamps an accepted 'request' item
 *  done (checklist). */
export async function markAmendmentItemDelivered(formData: FormData): Promise<void | Refused> {
  const threadId = str(formData.get('thread_id'), 64);
  const itemId = str(formData.get('item_id'), 64);
  const back = safeReturn(formData.get('return_to'));
  const dest = back ?? '/dashboard';
  if (!chatNegotiationEnabled() || !threadId || !itemId) redirect(dest);

  const supabase = await createClient();
  const ctx = await loadThreadRole(supabase, threadId);
  if (!ctx || ctx.role !== 'vendor') return refused(NOT_YOURS_TO_SEND);

  // Only a 'request' item on an ACCEPTED amendment, not already delivered.
  const { data: stamped, error } = await supabase
    .from('proposal_amendment_items')
    .update({ delivered_at: new Date().toISOString() })
    .eq('item_id', itemId)
    .eq('item_kind', 'request')
    .is('delivered_at', null)
    .select('item_id');
  if (error) {
    console.error('[negotiation] item delivered failed:', error.message);
    return refused(NOT_SENT);
  }
  if (!stamped || stamped.length === 0) {
    if (back) revalidatePath(revalidationTarget(back));
    return refused('This was already marked, or is no longer part of the deal.');
  }

  if (back) {
    revalidatePath(revalidationTarget(back));
    redirect(back);
  }
  redirect(dest);
}

// ============================================================================
// Customer "Lock this deal" — Option A: the LOCK **IS** the booking
// (owner 2026-07-24). Only the COUPLE locks. On lock we:
//   1. Advance the real event_vendors row into 'contracted' at the NEGOTIATED
//      total (event_vendors.total_cost_php = the accepted Deal's new total) and
//      collect the Booking Fee on that exact number — via the SHARED lock
//      core `bookVendorAtChatLock`, which reuses the SAME verified-gate
//      (isMarketplaceVendorBookable + the event_vendors_require_verified_before_
//      lock DB trigger) and the SAME collectBookingFeeAtLock the vendor-page
//      finalize uses. So the chat price and the charged base are identical by
//      construction, and a later vendor-page finalize (or vice-versa) is a no-op
//      (the booking-fee ledger is deduped per vendor×event).
//   2. Freeze the accepted Deal (proposal_amendments.locked_at → card "Locked")
//      + write the frozen total onto the thread (agreed_price_centavos +
//      locked_at + locked_by_user_id) — the payment-session read point.
//
// An UNVERIFIED marketplace vendor can't be locked via chat either — the couple
// sees a friendly message (no lock, no charge). Off-platform threads (no
// marketplace event_vendors link) still record the price, fire no fee, don't
// crash. RLS + the DB trigger scope every write to the caller's relationship.
// ============================================================================

export async function lockDeal(formData: FormData): Promise<void> {
  const threadId = str(formData.get('thread_id'), 64);
  const amendmentId = str(formData.get('amendment_id'), 64);
  const back = safeReturn(formData.get('return_to'));
  const dest = back ?? '/dashboard';
  if (!chatNegotiationEnabled() || !threadId || !amendmentId) redirect(dest);

  const supabase = await createClient();
  const ctx = await loadThreadRole(supabase, threadId);
  // Only the customer (couple) locks.
  if (!ctx || ctx.role !== 'couple') redirect(dest);

  // Load the accepted amendment + its base proposal total + items → new total.
  const { data: amRow } = await supabase
    .from('proposal_amendments')
    .select('amendment_id, status, base_proposal_id, event_id, vendor_profile_id, thread_id')
    .eq('amendment_id', amendmentId)
    .maybeSingle();
  const am = amRow as {
    status?: string;
    base_proposal_id?: string | null;
    event_id?: string | null;
    vendor_profile_id?: string | null;
    thread_id?: string | null;
  } | null;
  if (!am || am.status !== 'accepted') redirect(dest);
  // 🔒 THE DEAL MUST BE THIS CONVERSATION'S. The form names both ids; RLS lets a
  // couple read every amendment on their event, so without this a Deal struck
  // with one supplier could be frozen onto another supplier's thread — and
  // booked at that price. The price is now written on the service role below,
  // so this binding is what keeps it honest.
  if (
    am.event_id !== ctx.thread.event_id ||
    am.vendor_profile_id !== ctx.thread.vendor_profile_id ||
    (am.thread_id != null && am.thread_id !== threadId)
  ) {
    redirect(dest);
  }
  // 🧪 A REAL EVENT NEVER BOOKS A DEMO SHOP — a chat Deal is a booking (owner 2026-11-06, lib/demo-scope.ts).
  // Refused before ANY write; the trigger `refuse_demo_cross_booking` is the backstop on the booking tables.
  const demoRefusal = await demoBookingRefusal(createAdminClient(), {
    eventId: ctx.thread.event_id,
    vendorProfileId: ctx.thread.vendor_profile_id,
  });
  if (demoRefusal) {
    if (back) redirect(`${back}${back.includes('?') ? '&' : '?'}error=1&msg=${encodeURIComponent(demoRefusal)}`);
    redirect(dest);
  }

  const [{ data: items }, baseTotal] = await Promise.all([
    supabase
      .from('proposal_amendment_items')
      .select('amount_php')
      .eq('amendment_id', amendmentId),
    (async () => {
      if (!am.base_proposal_id) return null;
      const { data } = await supabase
        .from('vendor_proposals')
        .select('total_centavos')
        .eq('proposal_id', am.base_proposal_id)
        .maybeSingle();
      return (data as { total_centavos?: number } | null)?.total_centavos ?? null;
    })(),
  ]);
  const itemAmounts = ((items ?? []) as Array<{ amount_php: number | string | null }>).map((i) => ({
    amount_php: i.amount_php == null ? null : Number(i.amount_php),
  }));
  // ── NO PRICE, NO LOCK ────────────────────────────────────────────────────
  // A Deal struck before the supplier sent a formal quote has no base total, so
  // it has no price to freeze and nothing to book. This path used to skip the
  // booking and STILL stamp the Deal, freeze the thread at a NULL price and tell
  // the supplier "Deal locked" — both people were told it was locked while
  // nobody was booked and no price was saved. Refuse before ANY write, with a
  // sentence the couple can act on. The card hides the button in the same
  // case; this is the backstop for a stale page or a replayed form.
  const readiness = dealLockReadiness(baseTotal, itemAmounts);
  if (!readiness.lockable) {
    if (back) {
      redirect(
        `${back}${back.includes('?') ? '&' : '?'}error=1&msg=${encodeURIComponent(dealLockRefusal(readiness.reason))}`,
      );
    }
    redirect(dest);
  }
  const newTotal = readiness.totalPhp; // pesos — a real, non-negative total
  const agreedCentavos = readiness.centavos;

  // ── Option A: the chat lock IS the booking ───────────────────────────────
  // Advance the real event_vendors row at the negotiated total THROUGH the
  // shared lock core (verified-gate + collectBookingFeeAtLock). Only when we
  // have a marketplace event_vendors row — the negotiated number is guaranteed
  // by the NO PRICE, NO LOCK refusal above, so the fee can only ever fire on the
  // exact price we also freeze onto the thread below (parity by construction). resolveEventVendorId
  // matches event_vendors.marketplace_vendor_id = thread.vendor_profile_id, so
  // that resolved row's marketplace link IS ctx.thread.vendor_profile_id.
  const failBack = (msg: string): never => {
    if (back) {
      redirect(`${back}${back.includes('?') ? '&' : '?'}error=1&msg=${encodeURIComponent(msg)}`);
    }
    redirect(dest);
  };
  const booking = await resolveEventVendorId(supabase, ctx, am.base_proposal_id ?? null);
  // A booking we could not read is not "no booking": freezing the price then would record a deal nobody was asked for.
  if (booking === 'unread') failBack('We could not book this deal just now — please try again.');
  const eventVendorId = booking === 'unread' ? null : booking.id;
  // ── DID THIS PRESS BOOK ANYBODY, OR ONLY ASK? ────────────────────────────
  // Under PR-H (live) the usual answer is ASK. The supplier must not then be
  // told "Couple accepted: Deal locked" on top of "A couple wants to book you"
  // — two contradictory messages from one press, one of which is false.
  let askedNotBooked = false;
  if (eventVendorId) {
    const outcome = await bookVendorAtChatLock(supabase, createAdminClient(), {
      eventId: ctx.thread.event_id,
      eventVendorId,
      marketplaceVendorId: ctx.thread.vendor_profile_id,
      agreedTotalPhp: newTotal,
    });
    // 🚪 A coordinator booked from the chat gets their seat (the one shared door; a no-op when the press only ASKED
    // or was refused — it reads the row's status itself).
    await openTheCoordinatorsSeatForBooking(createAdminClient(), { eventVendorId, actorUserId: ctx.userId });
    // Refuse the lock (no price freeze, no Deal stamp) when the vendor can't be
    // booked — surface a friendly reason instead of a raw error.
    if (outcome.status === 'not_verified') {
      failBack(VENDOR_NOT_VERIFIED_COUPLE_MESSAGE);
    }
    if (outcome.status === 'bookings_closed') {
      failBack(BOOKINGS_CLOSED_COUPLE_MESSAGE);
    }
    if (outcome.status === 'date_closed') {
      failBack(CLOSED_DAY_COUPLE_MESSAGE);
    }
    if (outcome.status === 'outside_window') {
      failBack(outcome.message);
    }
    if (outcome.status === 'hard_single_blocked') {
      failBack(
        'You already booked another supplier in this category. Switch them from the supplier page first, then book this deal.',
      );
    }
    if (outcome.status === 'error') {
      failBack('We could not book this deal just now — please try again.');
    }

    // ── THE PRICE MUST HAVE LANDED BEFORE WE CALL IT FROZEN ──────────────────
    // Every outcome that writes `event_vendors.total_cost_php` now reports
    // whether the row actually matched. If it did not, we must NOT stamp the
    // Deal and freeze the thread — the card would say "🔒 Deal locked — price
    // frozen" while `/budget`, which reads that column, still showed the old
    // figure. Telling the couple the truth and letting them retry is the whole
    // point of the change; a silent divergence between the money they will pay
    // and the money they are shown is the failure this repo keeps producing.
    //
    // 'no_marketplace_link' carries no `priceLanded` because there is no booking
    // row to write — an off-platform supplier has no budget line either, so the
    // thread freeze IS the whole record and falling through is correct.
    if ('priceLanded' in outcome && !outcome.priceLanded) {
      failBack(
        'We could not apply the agreed price to this booking — nothing has changed. Please try again, or open the supplier from your suppliers page.',
      );
    }

    // 'no_marketplace_link' | 'booked' | 'already_booked' → fall through to
    // freeze the price + stamp the Deal.
    //
    // PR-H · 'requested' | 'already_requested' FALL THROUGH TOO, and that is the
    // decision rather than an oversight. The frozen price and the Deal stamp are
    // records of what the two of them AGREED IN THE THREAD; the handshake
    // changes who books, not whether they shook on a number. Blocking the freeze
    // would make the couple re-negotiate the same figure after the supplier says
    // yes — and `vendor_agree_to_lock` books off `event_vendors.total_cost_php`,
    // which this path has already written.
    if (outcome.status === 'already_requested') askedNotBooked = true;
    if (outcome.status === 'requested') {
      askedNotBooked = true;
      // Tell the supplier they have been ASKED. They are in this thread, so they
      // will likely see the message — but the answer card lives on their
      // Overview, and "likely" is not a delivery mechanism for a 7-day fuse.
      // Fail-soft: the request is recorded and a notification hiccup must not
      // undo it.
      try {
        const admin = createAdminClient();
        const [{ data: vProfile }, { data: evtRow }] = await Promise.all([
          admin
            .from('vendor_profiles')
            .select('user_id')
            .eq('vendor_profile_id', ctx.thread.vendor_profile_id)
            .maybeSingle(),
          admin
            .from('events')
            .select('display_name')
            .eq('event_id', ctx.thread.event_id)
            .maybeSingle(),
        ]);
        const vendorUserId = (vProfile as { user_id: string | null } | null)?.user_id ?? null;
        if (vendorUserId) {
          const who = (evtRow as { display_name: string } | null)?.display_name ?? 'A couple';
          await emitShopNotice({
            vendorProfileId: ctx.thread.vendor_profile_id,
            userId: vendorUserId,
            holderUrl: routes.vendorDashboard.clients.detail(ctx.thread.event_id),
            type: 'lock_request_received',
            title: `${who} ${agree(who, 'wants', 'want')} to book you`,
            body: `${who} ${agree(who, 'has', 'have')} asked you to take their booking at the price you agreed. You have 48 hours to agree or decline — if nobody answers, the request closes and they will look elsewhere.`,
            relatedUrl: routes.vendorDashboard.index(),
            eventId: ctx.thread.event_id,
          });
        }
      } catch (e) {
        console.error(
          `[lockDeal] lock_request_received notify failed for thread_id=${threadId}:`,
          e,
        );
      }
    }
  }

  const now = new Date().toISOString();

  // Stamp the Deal (single-winner: only an accepted, not-yet-locked one).
  await supabase
    .from('proposal_amendments')
    .update({ locked_at: now })
    .eq('amendment_id', amendmentId)
    .eq('status', 'accepted')
    .is('locked_at', null);

  // Freeze the price onto the thread — the payment session reads this.
  //
  // 🔒 ON THE SERVICE ROLE, scoped by the thread this request has just PROVED
  // is the couple's (loadThreadRole → role 'couple', above) and only after the
  // accepted-amendment, price and booking checks. Since 20271222263716 a browser
  // session can no longer write these three columns at all — before it, a couple
  // could PATCH /rest/v1/chat_threads and "lock" their own thread at any price.
  // The event_id filter pins the write to the same row the proof was about.
  const { error: freezeError } = await createAdminClient()
    .from('chat_threads')
    .update({
      agreed_price_centavos: agreedCentavos,
      locked_at: now,
      locked_by_user_id: ctx.userId,
    })
    .eq('thread_id', threadId)
    .eq('event_id', ctx.thread.event_id);
  if (freezeError) {
    console.error(`[lockDeal] price freeze failed for thread_id=${threadId}:`, freezeError.message);
    failBack('We could not record the agreed price just now — please try again.');
  }

  // ⚠ ONLY WHERE A DEAL WAS ACTUALLY LOCKED. On the handshake path the supplier
  // has already had the accurate `lock_request_received` notice above; sending
  // "Couple accepted: Deal locked" beside it announced a booking that does not
  // exist and that they still have 48 hours to decline.
  if (!askedNotBooked) {
    await notifyChangeCounterparty(ctx, 'Deal locked', 'accepted');
  }

  if (back) {
    revalidatePath(revalidationTarget(back));
    redirect(back);
  }
  redirect(dest);
}
