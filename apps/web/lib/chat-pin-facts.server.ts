/**
 * 📌 THE PIN READS — one batch, run beside each chat page's own reads (Supplier Build 3 · lane B, round 2).
 *
 * Every read is the READER'S OWN session: the supplier's RLS, the host's RLS, or a SECURITY DEFINER reader that answers
 * only members of this conversation (`chat_call_time_for`, `chat_coordinator_agree_needed`) — so the couple-only
 * Schedule is never widened to the supplier: they learn one timestamp, never a block. A read that fails drops ITS
 * pin only (logged), never the page.
 *
 * Quote expiry has no scheduler: when the newest quote is sent / viewed and past its Valid until (Manila), the page
 * calls `expire_lapsed_quotes()` once — the database moves it to `expired` and posts the chat line.
 */
import { asksToBePaid } from '@/lib/payment-so-far';
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

import { resolveAppointmentLabel } from './appointments';
import type { BookedMoney } from './booked-money-step.server';
import { mayWriteInChat } from './chat-write-right';
import { mayLookAtPart } from './host-gate';
import { mayAnswerQuotes, mayProposePrice } from './quote-answer-right';
import { fetchDueFeeBills, FEE_BILLS_UNREADABLE } from './booking-fee-disclosure.server';
import { resolveBudgetVisibility } from './budget-visibility';
import { buildPinFacts, type PinFactInputs } from './chat-pin-facts';
import type { PinFact } from './chat-pins';
import { manilaTodayIsoFor } from './quote-valid-until';
import { isQuoteLapsed } from './vendor-proposals';
import { callTimeIsSet } from './supplier-own-times';
import { logQueryError } from './supabase/error-detect';
import { scheduleChangePinned } from './schedule-hand-in-hand';

/** 🗓 How many schedule-change lines one chat read takes — the newest and enough to count the older unanswered ones. */
const SCHEDULE_LINES_READ = 20;

export type ChatPinRead = {
  facts: PinFact[];
  /** The money is masked for this reader ("₱ — hosts only"). */
  masked: boolean;
  /**
   * The database says this reader's amounts are hidden (`chat_money_hidden`) — the stream then reads through the
   * masking readers (`chat_thread_messages_read` · `chat_quotes_read` · `chat_amendments_read` ·
   * `chat_amendment_items_read`), so the amounts never reach the browser from those reads.
   */
  streamMasked: boolean;
  /** The hosts' side: may this reader accept or decline · send a counter or a plan (`lib/quote-answer-right.ts`)? */
  mayAnswerQuotes: boolean;
  mayProposePrice: boolean;
  /** The hosts' side: may this reader write in this chat (`lib/chat-write-right.ts`)? */
  mayWrite: boolean;
  /** The newest quote expired (after this read's own expiry pass): its id, for "Send a new quotation". */
  expiredQuoteId: string | null;
};

/** The newest time this shop asked the hosts for and nobody answered yet. The chat and Today ask here alike. */
export function openTimeAsk(supabase: SupabaseClient, eventId: string, vendorProfileId: string) {
  return supabase
    .from('event_schedule_suggestions')
    .select('suggestion_id, proposed_start_at, created_at')
    .eq('event_id', eventId)
    .eq('vendor_profile_id', vendorProfileId)
    .eq('direction', 'to_host')
    .eq('status', 'open')
    .in('kind', ['new', 'adjust'])
    .not('proposed_start_at', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
}

export async function readChatPinFacts(
  supabase: SupabaseClient,
  args: {
    side: 'vendor' | 'couple';
    eventId: string;
    vendorProfileId: string;
    threadId: string;
    userId: string;
    themName: string;
    supplierName: string;
    /** The page's own `readBookedMoney` — not read twice. */
    bookedMoney: Pick<BookedMoney, 'step' | 'terms'> | null;
    /** The event's day, or null when it has none yet (a year or a month is not a day). */
    eventDay: string | null;
    nowMs?: number;
  },
): Promise<ChatPinRead> {
  const nowMs = args.nowMs ?? Date.now();
  const todayPh = manilaTodayIsoFor(nowMs);
  const booked = Boolean(args.bookedMoney && args.bookedMoney.step.kind !== 'not_booked' && args.bookedMoney.step.kind !== 'unknown');

  const quoteRead = (async () => {
    const q = await supabase
      .from('vendor_proposals')
      .select('proposal_id, status, title, valid_until, valid_until_legacy, updated_at')
      .eq('event_id', args.eventId)
      .eq('vendor_profile_id', args.vendorProfileId)
      .in('status', ['sent', 'viewed', 'accepted', 'expired'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (q.error) {
      logQueryError('chatPins.quote', q.error, { event_id: args.eventId }, 'graceful_degrade');
      return null;
    }
    const row = q.data as {
      proposal_id: string;
      status: string;
      title: string | null;
      valid_until: string | null;
      valid_until_legacy: boolean | null;
      updated_at: string | null;
    } | null;
    if (!row) return null;
    // ⏳ The one lapse rule (`isQuoteLapsed`, N9) — the Quotes panel asks the same.
    if (isQuoteLapsed(row, todayPh)) {
      const { error } = await supabase.rpc('expire_lapsed_quotes', {
        p_event_id: args.eventId,
        p_vendor_profile_id: args.vendorProfileId,
      });
      if (error) logQueryError('chatPins.expire', error, { event_id: args.eventId }, 'graceful_degrade');
      else row.status = 'expired';
    }
    return { proposalId: row.proposal_id, status: row.status, title: row.title, validUntil: row.valid_until, updatedAt: row.updated_at };
  })();

  // 🕕 Cut 5 (2026-11-14): a call time the supplier kept BEFORE the hosts' program exists counts as set, so the pin
  // turns Done. Read beside the shipped RPC (both sides' own RLS reads `supplier_own_times`); a refused read of it is
  // not "set" — the pin keeps what the RPC says.
  // On the hosts' side it is the Schedule's: somebody who may not look at the Schedule gets no pin about it, set or unset.
  const callTimeRead = booked && (args.side === 'vendor' || (await mayLookAtPart(args.eventId, 'schedule')))
    ? Promise.all([
        supabase.rpc('chat_call_time_for', { p_event_id: args.eventId, p_vendor_profile_id: args.vendorProfileId }),
        supabase
          .from('supplier_own_times')
          .select('call_clock')
          .eq('event_id', args.eventId)
          .eq('vendor_profile_id', args.vendorProfileId)
          .maybeSingle(),
        openTimeAsk(supabase, args.eventId, args.vendorProfileId),
      ]).then(([{ data, error }, own, ask]) => {
        if (error) {
          logQueryError('chatPins.callTime', error, { event_id: args.eventId }, 'graceful_degrade');
          return null;
        }
        if (own.error) logQueryError('chatPins.ownCallTime', own.error, { event_id: args.eventId }, 'graceful_degrade');
        // Unread = not asked: the line then says what it said before.
        if (ask.error) logQueryError('chatPins.callTimeAsk', ask.error, { event_id: args.eventId }, 'graceful_degrade');
        const open = ask.error ? null : (ask.data as { suggestion_id: string; proposed_start_at: string; created_at: string } | null);
        const rpcAt = (data as string | null) ?? null;
        const ownCall = own.error ? null : ((own.data as { call_clock: string | null } | null)?.call_clock ?? null);
        return { at: callTimeIsSet(rpcAt, ownCall) ? (rpcAt ?? `own:${ownCall}`) : null, asked: open ? { suggestionId: open.suggestion_id, at: open.proposed_start_at, since: open.created_at } : null };
      })
    : Promise.resolve(null);

  const accessRead = supabase
    .from('event_access_requests')
    .select('request_id, created_at')
    .eq('event_id', args.eventId)
    .eq('vendor_profile_id', args.vendorProfileId)
    .eq('status', 'pending')
    .then(({ data, error }) => {
      if (error) {
        logQueryError('chatPins.access', error, { event_id: args.eventId }, 'graceful_degrade');
        return null;
      }
      return ((data ?? []) as { request_id: string; created_at: string }[]).map((r) => ({ requestId: r.request_id, createdAt: r.created_at }));
    });

  const feeRead =
    args.side === 'vendor'
      ? fetchDueFeeBills(supabase, args.userId, args.vendorProfileId).then((bills) =>
          bills === FEE_BILLS_UNREADABLE
            ? null
            : bills.filter((b) => b.eventId === args.eventId && asksToBePaid(b.sent)).map((b) => ({ orderId: b.orderId, amountPhp: b.amountPhp, dueOn: b.dueOn })),
        )
      : Promise.resolve(null);

  const agreeRead = supabase
    .rpc('chat_coordinator_agree_needed', { p_event_id: args.eventId, p_vendor_profile_id: args.vendorProfileId })
    .then(({ data, error }) => {
      if (error) {
        logQueryError('chatPins.coordinatorAgree', error, { event_id: args.eventId }, 'graceful_degrade');
        return null;
      }
      return data === true ? { since: null } : null;
    });

  // 🗳 Each open topic with who opened it and its filed count (`chat_decision_messages(count)` — one FK, so the bare
  // embed is unambiguous) — the pin reads "Decision · you opened it · 2 filed ›" in ONE request.
  const decisionsRead = supabase
    .from('chat_decision_topics')
    .select('topic_id, title, opened_at, reopened_at, opened_by_user_id, chat_decision_messages(count)')
    .eq('thread_id', args.threadId)
    .is('closed_at', null)
    .order('opened_at', { ascending: true })
    .then(({ data, error }) => {
      if (error) {
        logQueryError('chatPins.decisions', error, { thread_id: args.threadId }, 'graceful_degrade');
        return null;
      }
      type Row = {
        topic_id: string;
        title: string;
        opened_at: string;
        reopened_at: string | null;
        opened_by_user_id: string | null;
        chat_decision_messages: { count: number }[] | null;
      };
      return ((data ?? []) as Row[]).map((d) => ({
        topicId: d.topic_id,
        title: d.title,
        openedAt: d.reopened_at ?? d.opened_at,
        openedByYou: d.opened_by_user_id != null && d.opened_by_user_id === args.userId,
        // A missing aggregate is "not read", never 0 — the pin then shows no number rather than a false "0 filed".
        filedCount: typeof d.chat_decision_messages?.[0]?.count === 'number' ? d.chat_decision_messages[0].count : null,
      }));
    });

  // ✋ Changes the other side asked for, waiting on THIS reader — the change-approval blocker, derived here so its key
  // (`adjustment:<amendment_id>`) is stable and its shows count server-side like every other blocker.
  const changesRead = (async () => {
    const a = await supabase
      .from('proposal_amendments')
      .select('amendment_id, created_at')
      .eq('thread_id', args.threadId)
      .eq('status', 'proposed')
      .neq('raised_by', args.side === 'vendor' ? 'vendor' : 'couple')
      .order('created_at', { ascending: true });
    if (a.error) {
      logQueryError('chatPins.changes', a.error, { thread_id: args.threadId }, 'graceful_degrade');
      return null;
    }
    const rows = (a.data ?? []) as { amendment_id: string; created_at: string }[];
    if (rows.length === 0) return [];
    const it = await supabase
      .from('proposal_amendment_items')
      .select('amendment_id, amount_php')
      .in('amendment_id', rows.map((r) => r.amendment_id));
    const sum = new Map<string, number>();
    if (it.error) logQueryError('chatPins.changeItems', it.error, { thread_id: args.threadId }, 'graceful_degrade');
    for (const r of (it.data ?? []) as { amendment_id: string; amount_php: number | string | null }[]) {
      if (r.amount_php != null) sum.set(r.amendment_id, (sum.get(r.amendment_id) ?? 0) + Number(r.amount_php));
    }
    return rows.map((r) => ({
      amendmentId: r.amendment_id,
      createdAt: r.created_at,
      // A failed line read names no figure rather than a wrong one.
      deltaPhp: it.error ? null : (sum.get(r.amendment_id) ?? null),
    }));
  })();

  // 🔒 Money for a delegate refused Budget & payments is stripped HERE (the supplier always reads its own money).
  const visibilityRead =
    args.side === 'couple' ? resolveBudgetVisibility(supabase, args.eventId, args.userId) : Promise.resolve({ mayRead: true });
  // 🔒 The database's own answer (`chat_money_hidden`) — the SAME predicate the stream's readers mask by, so the pins
  // and the stream cannot disagree about who reads "₱ — hosts only". A failed answer is not "visible": the TS rule
  // above still decides.
  const hiddenRead =
    args.side === 'couple'
      ? supabase
          .rpc('chat_money_hidden', { p_event_id: args.eventId, p_vendor_profile_id: args.vendorProfileId })
          .then(({ data, error }) => {
            if (error) {
              logQueryError('chatPins.moneyHidden', error, { event_id: args.eventId }, 'graceful_degrade');
              return null;
            }
            return data === true;
          })
      : Promise.resolve(false);

  const answerRead = args.side === 'couple' ? mayAnswerQuotes(supabase, args.eventId) : Promise.resolve(true);
  const proposeRead = args.side === 'couple' ? mayProposePrice(supabase, args.eventId, args.vendorProfileId) : Promise.resolve(true);
  const writeRead = args.side === 'couple' ? mayWriteInChat(supabase, args.threadId) : Promise.resolve(true);

  // 🗓 Rule 3 (SCHEDULES HAND-IN-HAND part (b), 12 Nov): the newest schedule-change line in this chat and the supplier's
  // own Seen (`event_supplier_schedule_marks`, their RLS). Supplier side only — the hosts' copy never pins.
  const scheduleRead =
    args.side === 'vendor'
      ? (async () => {
          const [line, mark] = await Promise.all([
            supabase
              .from('chat_messages')
              .select('message_id, created_at, body')
              .eq('thread_id', args.threadId)
              .eq('sender_role', 'system')
              .like('body', 'Schedule changed · %')
              .order('created_at', { ascending: false })
              // The newest, and enough older ones to say "+ N older changes" under it (approved prototype).
              .limit(SCHEDULE_LINES_READ),
            supabase
              .from('event_supplier_schedule_marks')
              .select('seen_at')
              .eq('event_id', args.eventId)
              .eq('vendor_profile_id', args.vendorProfileId)
              .maybeSingle(),
          ]);
          if (line.error || mark.error) {
            logQueryError('chatPins.scheduleChange', line.error ?? mark.error, { thread_id: args.threadId }, 'graceful_degrade');
            return null;
          }
          const rows = (line.data ?? []) as { message_id: string; created_at: string; body: string | null }[];
          const row = rows[0];
          if (!row) return null;
          const seenAt = (mark.data as { seen_at: string | null } | null)?.seen_at ?? null;
          return {
            messageId: row.message_id,
            at: row.created_at,
            body: row.body ?? '',
            seenAt,
            unseen: rows.filter((r) => scheduleChangePinned(r.created_at, seenAt)).length,
          };
        })()
      : Promise.resolve(null);

  // 🗓 📅 What the hosts asked this shop and its answer is given on the client's page: a new date, a meeting.
  const asksRead =
    args.side === 'vendor' && booked
      ? (async () => {
          const [date, meets] = await Promise.all([
            supabase
              .from('event_date_change_answers')
              .select('request_id, due_at, event_date_change_requests!inner(proposed_date, proposed_precision, asked_at, state)')
              .eq('event_id', args.eventId)
              .eq('vendor_profile_id', args.vendorProfileId)
              .eq('answer', 'asked')
              .eq('event_date_change_requests.state', 'open')
              .limit(1),
            supabase
              .from('event_appointments')
              .select('appointment_id, type, custom_label, scheduled_at, updated_at')
              .eq('event_id', args.eventId)
              .eq('vendor_profile_id', args.vendorProfileId)
              .eq('status', 'proposed')
              .eq('initiated_by', 'couple')
              // A time that has gone by is not waited on any more.
              .or(`scheduled_at.is.null,scheduled_at.gte.${new Date(nowMs).toISOString()}`)
              .order('updated_at', { ascending: true }),
          ]);
          if (date.error) logQueryError('chatPins.dateAsk', date.error, { event_id: args.eventId }, 'graceful_degrade');
          if (meets.error) logQueryError('chatPins.meetingAsks', meets.error, { event_id: args.eventId }, 'graceful_degrade');
          type Req = { proposed_date: string; proposed_precision: string; asked_at: string };
          const row = date.error ? null : ((date.data ?? [])[0] as unknown as { request_id: string; due_at: string | null; event_date_change_requests: Req | Req[] } | undefined);
          const req = row ? (Array.isArray(row.event_date_change_requests) ? row.event_date_change_requests[0] : row.event_date_change_requests) : null;
          const precision: 'day' | 'month' | 'year' = req?.proposed_precision === 'month' || req?.proposed_precision === 'year' ? req.proposed_precision : 'day';
          return {
            dateAsk: row && req ? { requestId: row.request_id, day: req.proposed_date, precision, askedAt: req.asked_at, dueAt: row.due_at } : null,
            meetingAsks: ((meets.data ?? []) as Array<{ appointment_id: string; type: string; custom_label: string | null; scheduled_at: string | null; updated_at: string }>).map((m) => ({
              appointmentId: m.appointment_id,
              label: resolveAppointmentLabel(m, {}),
              at: m.scheduled_at,
              askedAt: m.updated_at,
            })),
          };
        })()
      : Promise.resolve({ dateAsk: null, meetingAsks: null });

  const [asks, quote, callTime, accessAsks, feeBills, coordinatorAgree, decisions, visibility, changes, hidden, scheduleChange, mayAnswer, mayPropose, mayWrite] = await Promise.all([
    asksRead,
    quoteRead,
    callTimeRead,
    accessRead,
    feeRead,
    agreeRead,
    decisionsRead,
    visibilityRead,
    changesRead,
    hiddenRead,
    scheduleRead,
    answerRead,
    proposeRead,
    writeRead,
  ]);
  const masked = !visibility.mayRead || hidden === true;

  const inputs: PinFactInputs = {
    side: args.side,
    themName: args.themName,
    supplierName: args.supplierName,
    nowMs,
    todayPh,
    mayAnswer,
    mayWrite,
    mayReadMoney: !masked,
    money: args.bookedMoney ? { step: args.bookedMoney.step, schedule: args.bookedMoney.terms?.schedule ?? [] } : null,
    callTime,
    eventDay: args.eventDay,
    accessAsks,
    feeBills,
    coordinatorAgree,
    quote,
    decisions,
    changes,
    scheduleChange,
    ...asks,
  };
  return {
    facts: buildPinFacts(inputs),
    masked,
    streamMasked: hidden === true,
    mayAnswerQuotes: mayAnswer,
    mayProposePrice: mayPropose,
    mayWrite,
    expiredQuoteId: quote?.status === 'expired' ? quote.proposalId : null,
  };
}
