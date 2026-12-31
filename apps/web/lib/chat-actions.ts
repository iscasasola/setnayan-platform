'use server';

import { askWasTakenBack } from '@/lib/withdrawn-ask';
import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchThreadById } from './chat';
import { routes } from './routes';
import { CLIENT_IS_NOT_YOURS } from './vendor-duties';
import { mayChangeClient } from './vendor-role';
import { refuseLimitedHelper } from './host-gate';
import { sendChatMessageCore } from './chat-send';
import { isChatRuleRefusal, type ChatRuleRefusal } from './chat-send-refusals';
import { resolveCounterpartyUserIds } from './chat-block';
import { readShopChatPeople } from './chat-shop-people.server';
import { emitNotification } from './notification-emit';
import { supplierThreadPageHref } from '@/lib/upcoming-schedule-door';
import { markThreadNoticesRead } from '@/lib/thread-notices-read.server';
import { isMissingRelationError, logQueryError } from '@/lib/supabase/error-detect';
import { triggerVendorActivityRecompute } from '@/lib/vendor-activity';
import { notifyChapterDroveInquiry } from '@/lib/inquiry-attribution';
import { perkUnlockBody } from '@/lib/perk-unlock-message';
import { isSafeNext } from '@/lib/safe-next';
import { CHAT_PRIVATE_FIELD, privateToListFromForm } from '@/lib/chat-private';
import { CHAT_WHISPER_FIELD, whisperFromForm } from '@/lib/chat-whisper';
import { CHAT_SENT_AS_FIELD, sentAsFromForm } from '@/lib/chat-sent-as';
import { CHAT_VOICE_SECONDS_FIELD, voiceSecondsFromForm } from '@/lib/chat-message-extras';

/**
 * Mark a thread as read for the current user — stamps (or refreshes)
 * chat_thread_reads.last_read_at = now() for (thread_id, auth.uid()). Called on
 * render when a user opens a thread (couple + vendor thread pages) so the
 * Messages-icon unread badge clears for threads they've actually seen.
 *
 * Takes a plain threadId (not FormData) so it can be invoked directly from a
 * server component's render path. NO-OP on ANY error — most importantly when
 * the chat_thread_reads table doesn't exist yet because the owner hasn't pushed
 * migration 20260728000000_chat_thread_reads.sql. Opening a thread must never
 * fail just because read-tracking isn't live; the unread count simply stays
 * stale (reads 0 via the same-migration RPC) until the migration lands. RLS on
 * the table already restricts writes to user_id = auth.uid(); we set user_id
 * explicitly to satisfy the WITH CHECK.
 */
export async function markThreadRead(threadId: string): Promise<void> {
  if (typeof threadId !== 'string' || threadId.length === 0) return;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase
      .from('chat_thread_reads')
      .upsert(
        { thread_id: threadId, user_id: user.id, last_read_at: new Date().toISOString() },
        { onConflict: 'thread_id,user_id' },
      );
    if (error) {
      // Pre-migration (table absent) or a transient RLS/network error — log
      // and move on. Reading a thread is never blocked by read-marker writes.
      logQueryError(
        'markThreadRead',
        error,
        { thread_id: threadId, missing_relation: isMissingRelationError(error) },
        'graceful_degrade',
      );
    } else {
      // 🔔 …and this conversation's chat notices with it (CHAT-06): the bell agrees with the read marker. Only once
      // the marker was written — RLS let THIS user mark THIS thread — so a refused thread clears nothing.
      after(() => markThreadNoticesRead(user.id, threadId));
    }
  } catch (caught) {
    logQueryError(
      'markThreadRead (threw)',
      caught instanceof Error ? caught : new Error(String(caught)),
      { thread_id: threadId },
      'graceful_degrade',
    );
  }
}

/**
 * Decides whether the current user is the couple or the vendor on a thread,
 * then inserts a message tagged with that role. Used by both /dashboard and
 * /vendor-dashboard so message creation is consistent across surfaces.
 */
/** A send the server refused, said back to the composer in words (the JS path has no `return_to` to carry it). */
/** `rule` is set when the refusal is a rule (`CHAT_RULE_REFUSALS`), so the Problems observer does not file it (D7d). */
export type ChatSendRefusal = { ok: false; reason: string; rule?: ChatRuleRefusal };

export async function sendChatMessage(formData: FormData): Promise<void | ChatSendRefusal> {
  const threadId = formData.get('thread_id');
  const body = formData.get('body');
  const returnTo = formData.get('return_to');
  if (typeof threadId !== 'string' || typeof body !== 'string') {
    throw new Error('Invalid input');
  }
  // OPTIONAL file attachment. Absent on the text-only path → the core behaves
  // exactly as before. A zero-byte / non-File entry is treated as "no file".
  const rawAttachment = formData.get('attachment');
  const attachment =
    rawAttachment instanceof File && rawAttachment.size > 0 ? rawAttachment : null;

  // A file the phone already uploaded (`lib/chat-file-prepare.ts` →
  // `/api/upload`): only its ref and name travel here. The core HEADs the
  // stored object and judges its REAL size — never a size sent by the client.
  const rawRef = formData.get('attachment_ref');
  const rawRefName = formData.get('attachment_ref_name');
  const attachmentRef =
    !attachment && typeof rawRef === 'string' && rawRef.trim()
      ? { ref: rawRef.trim(), name: typeof rawRefName === 'string' ? rawRefName : '' }
      : null;

  // 🔒 Private to one person (a face) or several (the 🔒's ticks) — one field per person; parsed here, judged in the core.
  const privateList = privateToListFromForm(formData.getAll(CHAT_PRIVATE_FIELD), null);
  const privateTo = privateList.length > 0 ? privateList : null;

  // 🏪 The supplier's composer says it is the shop's (`lib/chat-sent-as.ts`); the host's says nothing.
  const asSide = sentAsFromForm(formData.get(CHAT_SENT_AS_FIELD));

  const supabase = await createClient();
  // 🤫 A whisper (the host's box, dragged right): the core decides who hears it — the posted list is not read for it.
  const whisper = whisperFromForm(formData.get(CHAT_WHISPER_FIELD));

  // 🎤 A voice note's length, when the mic in the text box sent this (Unichat H1) — only stored with an audio file.
  const voiceSeconds = voiceSecondsFromForm(formData.get(CHAT_VOICE_SECONDS_FIELD));

  const result = await sendChatMessageCore(supabase, { threadId, body, attachment, attachmentRef, privateTo, whisper, asSide, voiceSeconds });
  if (!result.ok) {
    // Empty body is a no-op redirect on web (the textarea simply stays put).
    if (result.code === 'empty') {
      if (isSafeNext(returnTo)) redirect(returnTo);
      return;
    }
    if (result.code === 'unauthenticated') redirect('/login');
    // Attachment problems fail GRACEFULLY (never hit the error boundary): on the
    // no-JS form path we redirect back with an error flag; on the JS path
    // return_to is stripped, so this returns and the composer keeps the user's
    // text + file for a retry.
    // A blocked message (off-platform contact) also fails gracefully — the
    // sender sees why and edits. On the no-JS form path we redirect back with the
    // reason. On the JS path return_to is stripped, so the reason comes BACK to the
    // composer, which says it on the bubble (chat walk, 22 Nov: a quiet return here
    // read as "sent", then a reason-less "Not sent" six seconds later).
    // A refusal that a Try again cannot change (a rule, not a fault) is said the same way.
    // The rules live in ONE list (`lib/chat-send-refusals.ts`); `attachment_failed` is said the same way but stays a fault.
    const rule = isChatRuleRefusal(result.code) ? result.code : null;
    // So is a role that could not be read (`role_unread`): nothing was sent, and trying again may do it.
    if (rule || result.code === 'attachment_failed' || result.code === 'role_unread') {
      if (isSafeNext(returnTo)) {
        redirect(
          `${returnTo}${returnTo.includes('?') ? '&' : '?'}error=1&msg=${encodeURIComponent(result.message)}`,
        );
      }
      return rule ? { ok: false, reason: result.message, rule } : { ok: false, reason: result.message };
    }
    throw new Error(result.message);
  }

  if (isSafeNext(returnTo)) {
    revalidatePath(returnTo);
    redirect(returnTo);
  }
}

// ── Accept-gate vendor actions (CLAUDE.md 2026-06-02) ───────────────────────
// A vendor accepts a pending inquiry (chat opens both ways; the
// reveal_vendor_name_on_thread_accept trigger stamps name_revealed_at) or
// declines it (the couple is told + pointed at alternatives). Only the vendor
// on the thread may respond — a couple calling these fails the vendor check.

/** Back where the answer was pressed, with the reason in words. */
function sayAtTheInquiry(returnTo: FormDataEntryValue | null, threadId: string, msg: string): never {
  const back = isSafeNext(returnTo) ? returnTo : supplierThreadPageHref(threadId);
  redirect(`${back}${back.includes('?') ? '&' : '?'}error=1&msg=${encodeURIComponent(msg)}`);
}
const NOT_ANSWERED = 'That did not go through. Nothing changed — please try again.';
const NOT_WAITING = 'This inquiry is no longer waiting for an answer.';

async function loadVendorThreadForActor(threadId: string, returnTo: FormDataEntryValue | null) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const thread = await fetchThreadById(supabase, threadId);
  if (!thread) throw new Error('Thread not found');

  // The shop's owner, a Shop Manager, or the Account Manager who has this client.
  if (!(await mayChangeClient(supabase, user.id, thread.vendor_profile_id, thread.event_id))) sayAtTheInquiry(returnTo, threadId, CLIENT_IS_NOT_YOURS);
  // The hosts took it back while this page was open: nothing is waiting to be answered.
  if (askWasTakenBack(thread)) sayAtTheInquiry(returnTo, threadId, NOT_WAITING);

  return { supabase, thread };
}

export async function acceptInquiry(formData: FormData) {
  const threadId = formData.get('thread_id');
  const returnTo = formData.get('return_to');
  if (typeof threadId !== 'string') throw new Error('Invalid input');

  // Expected token/tier failures below redirect back with ?error= (the toast
  // bridge surfaces it inline) instead of throwing to the error boundary.
  const fail = (msg: string): never => sayAtTheInquiry(returnTo, threadId, msg);

  const { supabase, thread } = await loadVendorThreadForActor(threadId, returnTo);

  if (thread.inquiry_status !== 'accepted') {
    // ── The inbox is ungated (owner 2026-07-24) ───────────────────────────────
    // Every vendor — free, verified, or paid — can receive AND answer couple
    // inquiries with no tier wall and no weekly cap ("your inbox is never
    // locked"). Accepting an inquiry IS the vendor's answer (a vendor can't reply
    // before accepting), so this is the single enforcement point for "can this
    // vendor answer?" — and it no longer discriminates by tier.
    //
    // We always route to unlock_vendor_event_free, the no-tier-gate variant of
    // unlock_vendor_event (migration 20270917330128) that drops exactly two
    // blocks (the gated original itself was DROPPED on 2026-09-18, migration
    // 20271234094457 — with every vendor routed here it had no caller left)
    // — the TIER_FREE_NO_INAPP raise (free-tier block) and the
    // VERIFIED_WEEKLY_LIMIT raise (10/rolling-week cap) — while preserving every
    // other invariant: the answering-member ownership check (FORBIDDEN), the
    // idempotent per-(vendor,event) unlock, founder-seat comp, and the 0-token
    // unlock row (answering is free — token packs are retired).
    //
    // ANTI-SPAM IS UNTOUCHED. Ungating the *vendor* inbox does not remove the
    // *couple*-side spam protections that keep a bot/sock-puppet flood from ever
    // reaching this point: the inquiry velocity caps + Turnstile in
    // lib/inquiry-gate.ts (NEXT_PUBLIC_INQUIRY_GATE_ENABLED) still limit how many
    // inquiries a couple can open. This change only stops us penalising a vendor
    // for answering the couples who do get through.
    //
    // A re-accept of an already-unlocked (vendor,event) is a no-op. Any RAISE
    // rolls the whole tx back (no phantom unlock); the RPC also ownership-checks
    // the caller (defense-in-depth atop the loadVendorThreadForActor gate above).
    const { error: burnErr } = await supabase.rpc('unlock_vendor_event_free', {
      p_vendor_profile_id: thread.vendor_profile_id,
      p_event_id: thread.event_id,
    });
    if (burnErr) {
      fail('Could not accept right now — please try again in a moment.');
    }

    const { data: answered, error } = await supabase
      .from('chat_threads')
      .update({ inquiry_status: 'accepted', accepted_at: new Date().toISOString() })
      .eq('thread_id', thread.thread_id)
      .is('archived_at', null)
      .select('thread_id');
    if (error) {
      // WHITELIST_DATE_LIMIT — the vendor already holds their plan's number of
      // accepted-but-not-yet-locked clients for THIS couple's date (owner
      // 2026-08-09; enforce_vendor_whitelist_per_date, migration
      // 20271121655918, inert until the owner flips the platform switch).
      //
      // It arrives as a Postgres EXCEPTION, so it must be translated here or the
      // vendor sees a raw error page for a perfectly ordinary "you're at your
      // limit". Every other tier wall in this app reads as a sentence, not a
      // crash. The DB's own message carries the number and the date; we only add
      // the way out, and we deliberately do NOT leak who the other couples are.
      // CHAT_THREAD_SIDE_REFUSED — the database only lets a supplier answer a
      // PENDING inquiry (20271222263716). A stale page on a thread the couple has
      // since set aside must read as a sentence, not an error page.
      if (error.message.includes('CHAT_THREAD_SIDE_REFUSED')) {
        fail(NOT_WAITING);
      }
      if (error.message.includes('WHITELIST_DATE_LIMIT')) {
        fail(
          "You're already pursuing as many clients as one date takes. Lock one in, or decline someone, to free a slot.",
        );
      }
      throw new Error(error.message);
    }
    // No row changed: the couple is told nothing.
    if (!answered?.length) fail(NOT_ANSWERED);
    // The reveal_vendor_name_on_thread_accept trigger stamps name_revealed_at.
    await notifyCoupleOfInquiryOutcome({
      eventId: thread.event_id,
      vendorProfileId: thread.vendor_profile_id,
      threadId: thread.thread_id,
      type: 'inquiry_accepted',
    });
    // Part B — Setnayan Exclusive perk reveal (v2.1 §7.2).
    // After the vendor accepts an inquiry (free), insert one system message per
    // service that carries an exclusive_perk_text, using the admin client so the
    // 'system' sender_role bypasses couple/vendor RLS.
    await revealExclusivePerks({
      threadId: thread.thread_id,
      eventId: thread.event_id,
      vendorProfileId: thread.vendor_profile_id,
    });

    // Accepting IS the vendor's "answer" to an inquiry — refresh their
    // responsiveness/conversion stats (response_rate_pct, inquiry_to_booking_pct)
    // off the request path (cron-free; after() runs post-response).
    after(() => triggerVendorActivityRecompute(thread.vendor_profile_id));

    // Creator Economy PR-C (req #3a) — accepting an ATTRIBUTED thread is the
    // unlock that ticks the creator's "inquiries driven": tell them (in-app
    // only; the type isn't email-allowlisted). Covers BOTH unlock paths — the
    // direct burn and the hold (the hold's vendor_event_unlocks row also lands
    // at accept; its token settles later on genuine reply). Fail-soft, off the
    // request path. The spend_source='lead_unlock' ledger tag is stamped inside
    // the RPCs themselves (migration 20270819553697), never here.
    if (thread.referring_chapter_id) {
      after(() => notifyChapterDroveInquiry(thread));
    }
  }

  if (isSafeNext(returnTo)) {
    revalidatePath(returnTo);
    redirect(returnTo);
  }
  revalidatePath('/vendor-dashboard/messages');
}

export async function declineInquiry(formData: FormData) {
  const threadId = formData.get('thread_id');
  const returnTo = formData.get('return_to');
  const reasonRaw = formData.get('reason');
  const reason =
    typeof reasonRaw === 'string' && reasonRaw.trim().length > 0
      ? reasonRaw.trim().slice(0, 500)
      : null;
  if (typeof threadId !== 'string') throw new Error('Invalid input');

  const { supabase, thread } = await loadVendorThreadForActor(threadId, returnTo);

  if (thread.inquiry_status === 'pending') {
    const { data: answered, error } = await supabase
      .from('chat_threads')
      .update({
        inquiry_status: 'declined',
        declined_at: new Date().toISOString(),
        decline_reason: reason,
      })
      .eq('thread_id', thread.thread_id)
      .is('archived_at', null)
      .select('thread_id');
    if (error?.message.includes('CHAT_THREAD_SIDE_REFUSED')) sayAtTheInquiry(returnTo, threadId, NOT_WAITING);
    if (error) throw new Error(error.message);
    if (!answered?.length) sayAtTheInquiry(returnTo, threadId, NOT_ANSWERED);
    await notifyCoupleOfInquiryOutcome({
      eventId: thread.event_id,
      vendorProfileId: thread.vendor_profile_id,
      threadId: thread.thread_id,
      type: 'inquiry_declined',
      reason,
    });
  }

  if (isSafeNext(returnTo)) {
    revalidatePath(returnTo);
    redirect(returnTo);
  }
  revalidatePath('/vendor-dashboard/messages');
}

/**
 * Notify every couple member of the inquiry outcome. ACCEPTED reveals the
 * vendor's name (trigger), so it's safe to surface business_name + link to the
 * now-open thread. DECLINED keeps the vendor anonymous (no name leak per
 * hybrid-anonymity) and points the couple at alternatives on the Services tab.
 */
async function notifyCoupleOfInquiryOutcome(args: {
  eventId: string;
  vendorProfileId: string;
  threadId: string;
  type: 'inquiry_accepted' | 'inquiry_declined';
  /** Vendor's decline reason (declined only) · surfaced to the couple so the
   *  "no" crosses the wire. */
  reason?: string | null;
}): Promise<void> {
  const admin = createAdminClient();
  const accepted = args.type === 'inquiry_accepted';

  // Named on a yes and on a no: the couple asked this shop by name, and may be waiting for several.
  const { data: shop } = await admin
    .from('vendor_profiles')
    .select('business_name')
    .eq('vendor_profile_id', args.vendorProfileId)
    .maybeSingle();
  const vendorName = shop?.business_name?.trim() || 'A supplier';

  const { data: members } = await admin
    .from('event_members')
    .select('user_id')
    .eq('event_id', args.eventId)
    .eq('member_type', 'couple');

  for (const m of members ?? []) {
    await emitNotification({
      userId: m.user_id,
      type: args.type,
      title: accepted
        ? `${vendorName} accepted your inquiry`
        : `${vendorName} declined your inquiry`,
      body: accepted
        ? 'Your chat is open — send a message to keep planning together.'
        : args.reason
          ? `Why: “${args.reason}” — browse similar suppliers to keep your options open.`
          : 'Browse similar suppliers to keep your options open.',
      // The chat, on a no as well: it holds "See similar suppliers" for the service they asked about.
      relatedUrl: routes.dashboard.messages.detail(args.eventId, args.threadId),
    });
  }
}

// ── Setnayan Exclusive perk reveal (Part B, v2.1 §7.2) ──────────────────────
/**
 * After a vendor's token-pursue succeeds (burn_on_answer / acceptInquiry),
 * fetch all active services this vendor has for the event thread and insert
 * one 'system' chat message per service that carries exclusive_perk_text.
 *
 * The admin client is used (service-role) so the 'system' sender_role can
 * bypass the couple/vendor INSERT RLS that guards chat_messages — the same
 * pattern as the Build 3d-C re-quote nudge (migration 20270101010000).
 *
 * Best-effort: any error is logged and silently swallowed so the accept flow
 * is never blocked by a missing column (pre-migration) or an empty perk set.
 */
async function revealExclusivePerks(args: {
  threadId: string;
  eventId: string;
  vendorProfileId: string;
}): Promise<void> {
  try {
    const admin = createAdminClient();

    // Fetch the vendor's active services that carry a perk.
    // We scope to is_active=true since draft services aren't visible publicly.
    const { data: services } = await admin
      .from('vendor_services')
      .select('vendor_service_id,title,category,exclusive_perk_text')
      .eq('vendor_profile_id', args.vendorProfileId)
      .eq('is_active', true)
      .not('exclusive_perk_text', 'is', null);

    if (!services || services.length === 0) return;

    // Build one system message per service with a perk.
    const messages = services
      .filter(
        (s: { exclusive_perk_text?: string | null }) =>
          typeof s.exclusive_perk_text === 'string' && s.exclusive_perk_text.trim().length > 0,
      )
      .map((s: {
        vendor_service_id: string;
        title: string | null;
        category: string;
        exclusive_perk_text: string;
      }) => {
        // 🔴 THE FALLBACK REACHED A PERSON. Both production cards carry a NULL
        // title, so this fell through to the raw column and a supplier read
        // "live_band" on their own dashboard. Same family as the 187 raw option
        // keys fixed on 2026-08-20 (`1st_birthday`, `ninong`, `cord_yugal`).
        // The missing titles are their own fix; this makes the fallback safe
        // even when one is missing again.
        const label = s.title?.trim() || s.category;
        return {
          thread_id: args.threadId,
          event_id: args.eventId,
          vendor_profile_id: args.vendorProfileId,
          // service-role insert — sender_user_id can be null for system msgs.
          sender_user_id: null as unknown as string,
          sender_role: 'system' as const,
          // lib/perk-unlock-message: plain text (the chat shows system lines
          // as-is, so markdown printed its asterisks), the card's LABEL (never
          // its key), and not the retired "Exclusive" name.
          body: perkUnlockBody(label, s.exclusive_perk_text),
        };
      });

    if (messages.length === 0) return;

    const { error } = await admin.from('chat_messages').insert(messages);
    if (error) {
      // Gracefully degrade — likely a pre-migration column miss. Never block accept.
      console.error('[revealExclusivePerks] insert error (non-blocking):', error.message);
    }
  } catch (caught) {
    console.error(
      '[revealExclusivePerks] threw (non-blocking):',
      caught instanceof Error ? caught.message : String(caught),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────
// UGC safety (Apple App Store Guideline 1.2) — REPORT + BLOCK the chat
// counterparty from the thread menu. Report reuses public.user_reports
// (target_type='user'); Block uses the additive blocked_users table (the
// chat_messages_block_guard RESTRICTIVE policy is the authoritative send
// block — these actions + the composer gating are the in-app surface).
// ─────────────────────────────────────────────────────────────────────────

const CHAT_REPORT_REASONS = new Set([
  'nudity_sexual',
  'violence',
  'hate_harassment',
  'spam',
  'not_my_event',
  'other',
]);

/** couple | vendor | null (not a member) — mirrors sendChatMessage's probe. */
async function resolveThreadRole(
  supabase: Awaited<ReturnType<typeof createClient>>,
  thread: { event_id: string; vendor_profile_id: string },
  userId: string,
): Promise<'couple' | 'vendor' | null> {
  const [coupleCheck, vendorCheck] = await Promise.all([
    supabase
      .from('event_members')
      .select('event_id')
      .eq('event_id', thread.event_id)
      .eq('user_id', userId)
      .eq('member_type', 'couple')
      .maybeSingle(),
    supabase
      .from('vendor_profiles')
      .select('vendor_profile_id')
      .eq('vendor_profile_id', thread.vendor_profile_id)
      .eq('user_id', userId)
      .maybeSingle(),
  ]);
  if (coupleCheck.data) return 'couple';
  if (vendorCheck.data) return 'vendor';
  // 👥 A team member the chat admits (chat gaps, 8 Nov) may block and report from their own seat, too.
  const shop = await readShopChatPeople(createAdminClient(), {
    vendorProfileId: thread.vendor_profile_id,
    eventId: thread.event_id,
  });
  if (shop.userIds.includes(userId)) return 'vendor';
  return null;
}

function safeReturn(returnTo: FormDataEntryValue | null, suffix: string): string | null {
  return isSafeNext(returnTo)
    ? `${returnTo}${returnTo.includes('?') ? '&' : '?'}${suffix}`
    : null;
}

export async function reportUser(formData: FormData) {
  const threadId = formData.get('thread_id');
  const reason = formData.get('reason');
  const details = formData.get('details');
  if (
    typeof threadId !== 'string' ||
    typeof reason !== 'string' ||
    !CHAT_REPORT_REASONS.has(reason)
  ) {
    throw new Error('Invalid report');
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const thread = await fetchThreadById(supabase, threadId);
  if (!thread) {
    // 👥 A group chat is invisible to table reads, so it lands here; `chat_group_head` answers its members only.
    await reportGroupChat(supabase, { threadId, userId: user.id, reason, details });
    returnAfterReport(formData);
    return;
  }
  // Whoever the database lets read this chat may report it. Somebody who helps the hosts stands on their side, so the
  // report names the shop.
  const role = (await resolveThreadRole(supabase, thread, user.id)) ?? 'couple';

  // target_id must be a real user id (target_type='user'). If we somehow can't
  // resolve the counterparty, fail loud rather than store a mis-typed id.
  const targetUserId = (await resolveCounterpartyUserIds(thread, role))[0];
  if (!targetUserId) throw new Error('Could not identify the person to report.');
  const { error } = await supabase.from('user_reports').insert({
    reporter_user_id: user.id,
    event_id: thread.event_id,
    target_type: 'user',
    target_id: targetUserId,
    reason,
    details:
      typeof details === 'string' && details.trim()
        ? details.trim().slice(0, 1000)
        : null,
  });
  if (error) throw new Error(error.message);

  returnAfterReport(formData);
}

function returnAfterReport(formData: FormData) {
  const dest = safeReturn(formData.get('return_to'), 'reported=1');
  if (dest) {
    revalidatePath(dest);
    redirect(dest);
  }
}

/**
 * 🚩 Report an event group chat (owner 2026-12-08). The report names the CONVERSATION, not a person: a group has no one
 * counterparty. `event_id` stays null — hosts can read the reports that name their event, and the person reported may
 * be a host (the database refuses one that names it: `user_reports_group_chat_names_no_event_check`).
 */
async function reportGroupChat(
  supabase: Awaited<ReturnType<typeof createClient>>,
  report: { threadId: string; userId: string; reason: string; details: FormDataEntryValue | null },
) {
  const { data, error: headError } = await supabase.rpc('chat_group_head', { p_thread_id: report.threadId });
  if (headError) throw new Error('Your report was not sent. Try again.');
  if (!((data ?? []) as { is_member: boolean }[])[0]?.is_member) throw new Error('Not a member of this thread');

  const { error } = await supabase.from('user_reports').insert({
    reporter_user_id: report.userId,
    event_id: null,
    target_type: 'group_chat',
    target_id: report.threadId,
    reason: report.reason,
    details:
      typeof report.details === 'string' && report.details.trim() ? report.details.trim().slice(0, 1000) : null,
  });
  if (error) throw new Error('Your report was not sent. Try again.');
}

export async function blockUser(formData: FormData) {
  const threadId = formData.get('thread_id');
  if (typeof threadId !== 'string') throw new Error('Invalid input');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const thread = await fetchThreadById(supabase, threadId);
  if (!thread) throw new Error('Thread not found');
  const role = await resolveThreadRole(supabase, thread, user.id);
  if (!role) throw new Error('Not a member of this thread');

  const counterpartyIds = (await resolveCounterpartyUserIds(thread, role)).filter(
    (id) => id !== user.id,
  );
  if (counterpartyIds.length > 0) {
    const { error } = await supabase.from('blocked_users').upsert(
      counterpartyIds.map((id) => ({
        blocker_user_id: user.id,
        blocked_user_id: id,
      })),
      { onConflict: 'blocker_user_id,blocked_user_id', ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);
  }

  const dest = safeReturn(formData.get('return_to'), 'blocked=1');
  if (dest) {
    revalidatePath(dest);
    redirect(dest);
  }
}

export async function unblockUser(formData: FormData) {
  const threadId = formData.get('thread_id');
  if (typeof threadId !== 'string') throw new Error('Invalid input');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const thread = await fetchThreadById(supabase, threadId);
  if (!thread) throw new Error('Thread not found');
  const role = await resolveThreadRole(supabase, thread, user.id);
  if (!role) throw new Error('Not a member of this thread');

  const counterpartyIds = await resolveCounterpartyUserIds(thread, role);
  if (counterpartyIds.length > 0) {
    const { error } = await supabase
      .from('blocked_users')
      .delete()
      .eq('blocker_user_id', user.id)
      .in('blocked_user_id', counterpartyIds);
    if (error) throw new Error(error.message);
  }

  const dest = safeReturn(formData.get('return_to'), 'unblocked=1');
  if (dest) {
    revalidatePath(dest);
    redirect(dest);
  }
}

/**
 * Archive / un-archive a thread for the CURRENT user (Viber-style · Data
 * Retention Schedule 2026-07-11). Archiving is pure per-user UI state — it
 * DELETES NOTHING. It stamps chat_thread_reads.archived_at (migration
 * 20270714177342) for (thread_id, auth.uid()); the inbox then filters the row
 * out of the active list until a newer message bumps updated_at past
 * archived_at (auto-un-archive). Un-archive simply nulls the marker.
 *
 * Membership is checked via fetchThreadById (RLS-scoped → null if not a member)
 * so a stray thread_id can't stamp a marker on a thread you're not in. The
 * upsert omits last_read_at, so the read-state is preserved on conflict-update.
 *
 * GRACEFUL DEGRADE: the archived_at column is owner-pushed and may not be live
 * yet — on ANY write error we log + still redirect back (archiving must never
 * 500 the inbox before the migration lands; the thread just stays active).
 */
/** A coordinator's or a helper's seat on this event. Not a side of the thread: reporting and blocking stay the two sides' own. */
async function worksForTheHosts(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string, userId: string): Promise<'team' | null> {
  const { data, error } = await supabase
    .from('event_members')
    .select('event_id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .eq('member_type', 'coordinator')
    .maybeSingle();
  if (error) logQueryError('worksForTheHosts', error, { event_id: eventId }, 'graceful_degrade');
  return data ? 'team' : null;
}

async function setThreadArchived(formData: FormData, archived: boolean): Promise<void> {
  const threadId = formData.get('thread_id');
  if (typeof threadId !== 'string' || threadId.length === 0) throw new Error('Invalid input');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const thread = await fetchThreadById(supabase, threadId);
  if (!thread) throw new Error('Thread not found');
  // It is the reader's own list: whoever works for the hosts has one too, of the chats their session can read.
  const role = (await resolveThreadRole(supabase, thread, user.id)) ?? (await worksForTheHosts(supabase, thread.event_id, user.id));
  if (!role) throw new Error('Not a member of this thread');
  // The list draws Archive for whoever may change Suppliers; a chat put away before may always come back.
  if (archived && role !== 'vendor') await refuseLimitedHelper(thread.event_id, 'vendors');

  const { error } = await supabase.from('chat_thread_reads').upsert(
    {
      thread_id: threadId,
      user_id: user.id,
      archived_at: archived ? new Date().toISOString() : null,
    },
    { onConflict: 'thread_id,user_id' },
  );
  if (error) {
    logQueryError(
      archived ? 'archiveThread' : 'unarchiveThread',
      error,
      { thread_id: threadId, missing_relation: isMissingRelationError(error) },
      'graceful_degrade',
    );
  }

  const dest = safeReturn(formData.get('return_to'), archived ? 'archived=1' : 'unarchived=1');
  if (dest) {
    revalidatePath(dest);
    redirect(dest);
  }
}

export async function archiveThread(formData: FormData) {
  await setThreadArchived(formData, true);
}

export async function unarchiveThread(formData: FormData) {
  await setThreadArchived(formData, false);
}
