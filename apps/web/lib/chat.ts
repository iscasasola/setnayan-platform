import type { SupabaseClient } from '@supabase/supabase-js';
import { isMissingRelationError, logQueryError } from '@/lib/supabase/error-detect';
import { readAllPages } from '@/lib/read-all-pages';
import { isNetworkReadFailure, readFailureDetail as unreadFailureDetail, type UnreadReadFailure } from '@/lib/read-retry';
import { CHAT_PRIVATE_RECIPIENT_COLUMN, CHAT_PRIVATE_RECIPIENTS_COLUMN } from '@/lib/chat-private';
import { CHAT_WHISPER_SIDE_COLUMN } from '@/lib/chat-whisper';

/**
 * `'system'` is an AUTOMATED Setnayan message in the thread (e.g. the Build 3d-C
 * re-quote nudge) — rendered as a centered Setnayan note, never "from the
 * couple" or "from the vendor". It is inserted server-side via the service-role
 * admin client (migration 20270101010000 adds the enum value), so it bypasses
 * the couple/vendor RLS INSERT policy, and it deliberately does NOT trip the
 * `sender_role='vendor'` name-reveal trigger.
 */
export type ChatSenderRole = 'couple' | 'vendor' | 'coordinator' | 'system';

/**
 * Accept-gate state per CLAUDE.md 2026-06-02 ("the chat will only reveal when
 * the vendor accepts the inquiry"). A thread starts `pending` (couple's inquiry
 * waiting); the vendor flips it to `accepted` (chat open both ways, name
 * revealed) or `declined` (couple shown alternatives). Pre-migration threads
 * were backfilled to `accepted`.
 */
// Mirrors the public.chat_inquiry_status DB enum. 'displaced' (couple locked
// another vendor in the same hard-single group — REVIVABLE), 'withdrawn' and
// 'expired' are lifecycle-closed states provisioned in 20261126000000; the app
// treats them as closed inquiries (folded out of the active inbox lists).
export type ChatInquiryStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'displaced'
  | 'withdrawn'
  | 'expired';

export type ChatThreadRow = {
  thread_id: string;
  public_id: string;
  event_id: string;
  vendor_profile_id: string;
  created_at: string;
  updated_at: string;
  inquiry_status: ChatInquiryStatus;
  accepted_at: string | null;
  declined_at: string | null;
  decline_reason: string | null;
  // Adaptive Pax Pricing (2026-06-13): the immutable count this inquiry was
  // first quoted against, and the live count pushed to the thread. null on
  // pre-feature threads.
  pax_at_inquiry: number | null;
  pax_current: number | null;
  /**
   * Timestamp of the vendor's first chat_messages INSERT on this thread.
   * Stamped by the `stamp_vendor_first_reply` DB trigger (migration
   * 20270110320018) and defense-in-depth-stamped by sendChatMessage.
   * Null until the vendor sends their first reply. Used to compute
   * avg_response_minutes in lib/vendor-activity.ts.
   */
  vendor_first_reply_at: string | null;
  /**
   * Creator Economy PR-C (migration 20270819553697) — inquiry provenance,
   * PRIVATE to the vendor. `referring_chapter_id` = CTA-click attribution (the
   * chapter whose Book CTA started the thread); `inquiry_source` = the owner's
   * source taxonomy (NULL = Website Inquiry — see lib/inquiry-source.ts);
   * `is_returning` = the returning-customer companion flag. All optional so a
   * pre-migration DB degrades to no chips.
   */
  referring_chapter_id?: string | null;
  inquiry_source?: string | null;
  is_returning?: boolean | null;
  /** The inquirer (thread opener) — powers the vendor-side "creator collab
   *  active" marker (PR-C). Base-table column; optional for older mappers. */
  created_by_user_id?: string | null;
  /**
   * THREAD-level removal marker (migration 20270926679942). Non-NULL when the
   * couple removed the vendor / withdrew the inquiry — the thread + messages are
   * preserved (immutable evidence) but folded OUT of the active list into
   * "Archived", and re-adding the vendor NULLs it to resume the same thread.
   * Distinct from CoupleThreadWithVendor.archived (the per-user Viber marker).
   */
  archived_at: string | null;
  /** 'supplier', or 'group' for a chat with no supplier in it. */
  kind: string;
};

export type CoupleThreadWithVendor = ChatThreadRow & {
  /**
   * Per-user Viber-style archive state for the CURRENT viewer, computed from the
   * embedded chat_thread_reads.archived_at (migration 20270714177342). True when
   * the viewer archived the thread AND no newer message has arrived since (a new
   * message bumps updated_at past archived_at → auto-un-archives). Always false
   * pre-migration — the archive embed graceful-degrades (see fetchCoupleThreads).
   */
  archived: boolean;
  vendor: {
    business_name: string;
    logo_url: string | null;
    public_id: string;
    /**
     * Anonymity surface fields per CLAUDE.md 2026-05-30 refinement row
     * "V2.1 BRIEF AMENDMENT #2 LOCKED · vendor matrix · venue exception
     * locked". Couples viewing the thread list see screen_name (Bark
     * format "Manila Wedding Photographer #4218") for Free + Verified
     * vendors who haven't yet replied · the real business_name for
     * Pro/Enterprise tier vendors · revealed vendors (name_revealed_at
     * stamped post-first-reply) · and venue vendors (services overlap
     * with religious_venue / venue exemption). Resolution lives in
     * `resolveVendorDisplayName(input)` — keep these in lock-step with
     * `VendorAnonymityInput` so the helper accepts the join shape
     * directly.
     */
    screen_name: string | null;
    name_revealed_at: string | null;
    services: string[] | null;
    location_city: string | null;
    /**
     * Phase C tier gate (vendor-tier-caps). `tier_state` enum on
     * vendor_profiles (free | verified | pro | enterprise) drives the
     * day-1 name reveal — Pro/Enterprise (isTrueNameTier) surface the
     * real business_name in the thread list even before name_revealed_at
     * is stamped. Null (pre-migration deploy / missing) → free → hidden.
     */
    tier_state: string | null;
    /**
     * `vendor_profiles.verification_state`. Open-it-up lock (2026-07-22): a
     * VERIFIED vendor's name is never gated — the real business_name surfaces
     * on any tier, so couples always see who they're messaging.
     */
    verification_state: string | null;
  } | null;
};

export type VendorThreadWithEvent = ChatThreadRow & {
  /** See CoupleThreadWithVendor.archived — same per-viewer archive state, vendor side. */
  archived: boolean;
  /**
   * ⚠ ALWAYS NULL IN PRACTICE, ON EVERY VENDOR THREAD. A vendor holds no
   * `events` RLS — not even after accepting (measured in prod 2026-09-08: an
   * accepted thread's vendor had `vendor_is_event_member = 0`) — so PostgREST
   * resolves this embed to null and no accept state changes that.
   *
   * A `maskVendorThreadEvent` mapper used to additionally strip `display_name`
   * and `public_id` here for unaccepted threads (Glass PR-6b ·
   * `Vendor_Inquiry_Anonymization_Spec_2026-07-15`). It was removed with the
   * rest of the mask on the owner's 2026-09-08 ruling — but note that removing
   * it changed NOTHING on screen, because the embed it was stripping was
   * already null. Its own docblock had said as much and called itself a
   * belt-and-braces backstop.
   *
   * 🔑 SO DO NOT READ THE CUSTOMER'S NAME FROM HERE. Surfaces that need it use
   * `fetchInquiryCustomerFacts` (admin-scoped, gated on the caller having
   * proven vendor ownership). Two surfaces spent months rendering "Event"
   * because they trusted this field on an ACCEPTED thread.
   */
  event: {
    display_name: string | null;
    event_date: string | null;
    event_date_precision?: string | null;
    public_id: string | null;
  } | null;
};

export type ChatMessageRow = {
  message_id: string;
  thread_id: string;
  event_id: string;
  vendor_profile_id: string;
  sender_user_id: string | null;
  sender_role: ChatSenderRole;
  body: string;
  created_at: string;
  /** Set when this message announces a vendor proposal (renders as a card). */
  proposal_id?: string | null;
  /**
   * Set when this message announces a schedule/meeting request — renders as an
   * in-thread appointment card (accept / propose-new-time / decline) backed by
   * event_appointments. NULL on every other message. Negotiation auto-reader
   * Phase 1 (migration 20270920827160), gated by NEXT_PUBLIC_CHAT_NEGOTIATION_V1.
   */
  appointment_id?: string | null;
  /**
   * Set when this message announces a discount/inclusion request — renders as an
   * in-thread change-order card (accept / counter / decline) backed by
   * vendor_change_orders. Negotiation Phase 2 (migration 20270921698789), same
   * flag. NULL on every other message.
   */
  change_order_id?: string | null;
  /**
   * Set when this message announces a bundled proposal amendment — renders as an
   * amendment card (current-vs-requested, accept/counter/decline). Negotiation
   * Phase 3 (migration 20270924533987), same flag. NULL on every other message.
   */
  amendment_id?: string | null;
  /**
   * Set when this message offers one of the thread vendor's own services —
   * renders as that supplier's service card (cover photo, showcase clip, price,
   * inclusions) instead of a plain bubble. Migration 20271214894972. NULL on
   * every other message. Unlike the negotiation markers this is NOT behind a
   * flag: the offer control it replaces has shipped since 2026-06-12 and would
   * otherwise keep producing a word in a chip row.
   */
  offered_service_id?: string | null;
  /**
   * 🏷 Set when this message DROPS one of the supplier's own offers into the chat (migration 20271339379038) — it
   * renders as the offer card the hosts apply with one tap (`DroppedOfferCard`), not a plain bubble. NULL on every
   * other message, and NULL again once the offer itself was deleted (the card then says so).
   */
  vendor_offer_id?: number | null;
  /** The drop's own last day (`chat_messages.offer_good_until`); only on a message that drops an offer. */
  offer_good_until?: string | null;
  /**
   * Optional file attachment (chat file sharing, PR 2). All four are NULL on
   * text-only messages. `attachment_url` is the public R2 URL; the renderer
   * shows an <img> thumbnail for image MIMEs and a file chip otherwise.
   */
  attachment_url?: string | null;
  /**
   * Stored-asset ref for a PRIVATE attachment (2026-09-09). Present instead of
   * `attachment_url` on everything sent since. Never rendered directly — the
   * viewer fetches `/api/chat/attachment/<message_id>`, which re-proves thread
   * membership on every request.
   */
  attachment_r2_key?: string | null;
  attachment_name?: string | null;
  attachment_mime?: string | null;
  attachment_size_bytes?: number | null;
  /**
   * 👈 When the sender removed this message's file (the undo ring or Delete for everyone — 2026-11-13, migration
   * 20271342335343). The attachment columns are already cleared; the words stay. Optional so a read before the
   * migration degrades to "never removed".
   */
  file_removed_at?: string | null;
  /**
   * ✏️ When its sender last edited the words (Unichat H1 — migration 20271354347259, `edit_my_chat_message`). The bubble
   * wears a small "edited". Optional so a read before the migration degrades to "never edited".
   */
  edited_at?: string | null;
  /**
   * ↩ When its sender unsent it (`unsend_my_chat_message`). The words and a voice note's file are already gone from
   * the row; everyone draws the quiet "… unsent a message" line in its place.
   */
  unsent_at?: string | null;
  /** 🎤 A VOICE NOTE's length in seconds — set with an audio attachment, NULL on every other message. */
  voice_seconds?: number | null;
  /**
   * 🔒 Set on a PRIVATE message (DECISION_LOG 2026-11-09 🔒): the one person, besides its sender, who can read it — RLS
   * on `chat_messages` returns it to nobody else. NULL = everyone in the thread. The column name lives in ONE place,
   * `CHAT_PRIVATE_RECIPIENT_COLUMN` (lib/chat-private.ts).
   */
  recipient_user_id?: string | null;
  /**
   * 👥 Every recipient of a PRIVATE line (owner, 12 Nov — several people; migration 20271340374819). `recipient_user_id`
   * is always its first entry. NULL = everyone in the thread. Name in ONE place: `CHAT_PRIVATE_RECIPIENTS_COLUMN`.
   */
  recipient_user_ids?: string[] | null;
  /**
   * 🤫 The side a WHISPER is on (Unichat part E, migration 20271354185201): 'hosts' (the hosts + their coordinator) or
   * 'team' (the shop's own people). NULL = not a whisper. Stored so the label never drops off; RLS reads it only to
   * someone on that side now. Name in ONE place: `CHAT_WHISPER_SIDE_COLUMN`.
   */
  whisper_side?: string | null;
  /**
   * TRUE for Auto-Reply Assistant messages (vendor-autoreply Phase 3b,
   * migration 20270822679405). Posted server-side via service_role with
   * sender_role='vendor' + sender_user_id=null; the thread UI renders a
   * visible AI label (§2B — never disguised as a human vendor). Optional so
   * pre-migration rows / the no-is_bot fallback select degrade to "not a bot".
   */
  is_bot?: boolean;
};

const THREAD_SELECT =
  'thread_id,public_id,event_id,vendor_profile_id,created_by_user_id,created_at,updated_at,inquiry_status,accepted_at,declined_at,decline_reason,pax_at_inquiry,pax_current,vendor_first_reply_at,referring_chapter_id,inquiry_source,is_returning,archived_at,kind';

/**
 * Count of message threads with at least one unread message for the current
 * user — drives the unread badge on the Messages icon (the MessageSquare link
 * shipped icon-only in PR #837). Delegates the per-thread "is there a message
 * from someone else newer than my last_read_at?" math to the SQL function
 * `count_unread_message_threads()` (migration 20260728000000_chat_thread_reads.sql),
 * which is SECURITY DEFINER + scoped to the caller via auth.uid().
 *
 * GRACEFUL DEGRADE (mirrors countUnread in lib/notifications.ts): this sits on
 * the dashboard-chrome render path, so a thrown error would crash the whole
 * /dashboard/[eventId]/* subtree. The migration is owner-pushed and may not be
 * applied yet — when the function/table is absent the RPC returns a
 * missing-relation error (42883 undefined_function / PGRST202 etc.). On ANY
 * error we log + return 0 so the deploy is safe before the migration lands; the
 * badge simply reads 0 until the owner pushes it.
 *
 * `userId` is accepted for parity with countUnread + for the log context; the
 * SQL resolves the user from auth.uid() server-side, so it isn't passed to the RPC.
 */
export async function countUnreadMessages(
  supabase: SupabaseClient,
  userId?: string,
): Promise<number> {
  try {
    const { data, error } = await supabase.rpc('count_unread_message_threads');
    if (error) {
      logQueryError(
        'countUnreadMessages',
        error,
        { user_id: userId ?? null, missing_relation: isMissingRelationError(error) },
        'graceful_degrade',
      );
      return 0;
    }
    const n = typeof data === 'number' ? data : Number(data ?? 0);
    return Number.isFinite(n) ? n : 0;
  } catch (caught) {
    // Network / client throw (not a PostgREST error object) — never let the
    // chrome badge take down the dashboard. Log + fall back to 0.
    logQueryError(
      'countUnreadMessages (threw)',
      caught instanceof Error ? caught : new Error(String(caught)),
      { user_id: userId ?? null },
      'graceful_degrade',
    );
    return 0;
  }
}

/**
 * The unread-thread count for the Messages envelope's own re-reads in the browser — `null` when it could not be read.
 *
 * 🔒 `countUnreadMessages` above graceful-degrades to 0, which is right for the server chrome but makes a refused
 * re-read draw a false 0 over a real count. The envelope's poll (`startCountPoll`, lib/tab-return.ts) leaves the drawn
 * count alone on `null`.
 */
export async function readUnreadMessageThreads(
  supabase: SupabaseClient,
  /** 📶 Told WHY a read failed — `network` when it never reached the database (no HTTP answer). The answer is still `null`. */
  onFail?: (why: UnreadReadFailure) => void,
): Promise<number | null> {
  try {
    const { data, error, status } = await supabase.rpc('count_unread_message_threads');
    if (error) {
      // Recorded, then answered "unknown" — the badge keeps what it drew.
      logQueryError('readUnreadMessageThreads', error, { missing_relation: isMissingRelationError(error) }, 'graceful_degrade');
      onFail?.({ network: isNetworkReadFailure(error, status), detail: unreadFailureDetail(error) });
      return null;
    }
    if (data === null || data === undefined) {
      onFail?.({ network: false, detail: 'no answer' });
      return null;
    }
    const n = typeof data === 'number' ? data : Number(data);
    if (!Number.isFinite(n)) onFail?.({ network: false, detail: 'not a number' });
    return Number.isFinite(n) ? n : null;
  } catch (caught) {
    logQueryError('readUnreadMessageThreads (threw)', caught instanceof Error ? caught : new Error(String(caught)), {}, 'graceful_degrade');
    onFail?.({ network: isNetworkReadFailure(caught) || caught instanceof TypeError, detail: unreadFailureDetail(caught) });
    return null;
  }
}

/** Why the envelope's count could not be read — the one shape the bell shares (lib/read-retry.ts). */
export type { UnreadReadFailure } from '@/lib/read-retry';

/**
 * How many COUPLE-authored messages exist on a thread. Feeds chat-send's
 * pre-accept allowance (the inquiry + exactly ONE follow-up while the thread is
 * `pending`) and its "first message = new inquiry" notification swap.
 *
 * WHY the `sender_role` filter is load-bearing: a `pending` thread is NOT
 * couple-only. The Vendor Auto-Reply Assistant posts into a still-pending
 * thread as `sender_role='vendor', is_bot=true, sender_user_id=null`
 * (lib/vendor-autoreply/inbox-hook.ts:227 — scheduled from chat-send's own
 * `after()` on the couple's message), and `'system'` Setnayan notes exist in
 * the enum too. Counting EVERY row on the thread (the shipped behaviour before
 * this helper) let the bot's own answer eat one of the couple's two allowed
 * pre-accept messages — so a bot that asked a clarifying question could strand
 * its own conversation: the couple hit `followup_used` and could not reply.
 * Only couple-authored rows may consume the couple's allowance.
 *
 * Deliberate non-choices:
 *  - `'coordinator'` rows are NOT counted. No coordinator write path reaches a
 *    pending thread today (chat-send resolves senderRole couple|vendor only,
 *    via event_members.member_type='couple'). Wire them in here if that changes.
 *  - No `.eq('is_bot', false)`. Couple rows are never bot, and `is_bot`
 *    (migration 20270822679405) is owner-pushed — fetchMessages already
 *    graceful-degrades for its absence, so filtering on it would risk erroring
 *    this count on an un-migrated DB.
 *  - An errored count still falls through to 0 (gate opens). Pre-existing
 *    behaviour, deliberately unchanged here.
 *
 * KNOWN, ACCEPTED consequence of RA 10173 erasure: this counts rows, so
 * `purgeUserAuthoredChat` (app/admin/users/actions.ts) hard-deleting a leaving
 * user's authored messages lowers the count — and if it reaches 0 on a still-
 * `pending` thread the pre-accept allowance re-opens and the next couple message
 * is re-classified as a new inquiry (re-firing `vendor_inquiry`). That needs a
 * SECOND surviving `event_members` row with `member_type='couple'` on the same
 * event. No SHIPPED APPLICATION PATH creates one: every couple row is written by
 * the event's own creator (create-event / onboarding), co-hosts accepted via
 * /host/accept get `'coordinator'`, and every join / claim path (incl. the
 * `finalize_guest_claim` RPC) writes `'guest'`.
 *
 * Improbable, NOT impossible — do not read the above as a schema invariant:
 *  - UNIQUE(event_id, user_id) (20260512000000_setnayan_base.sql) only stops ONE
 *    user holding two rows. It says nothing about two DIFFERENT users both being
 *    `member_type='couple'` on the same event.
 *  - RLS permits it. `member_can_self_join` WITH CHECK includes
 *    `OR event_id IN (SELECT public.current_couple_event_ids())`
 *    (20261102000000_guest_invite_claim.sql), and `couple_can_update_member` has
 *    a USING over couple events with no WITH CHECK
 *    (20260513040000_fix_rls_infinite_recursion.sql) — so an existing couple
 *    member (or an admin) can INSERT a second couple row, or promote a
 *    guest/coordinator, straight through PostgREST with no app path involved.
 *  - Legacy/seeded rows may already exist. The iteration-0048 backfill
 *    (20260519100000) explicitly ranks "additional rows (rare)" per event.
 *    One-time check: SELECT event_id FROM event_members WHERE
 *    member_type='couple' GROUP BY 1 HAVING count(*) > 1;
 *
 * If multiple couple-type hosts are ever wired up, revisit: erasure must not be
 * allowed to restore a spent allowance. Not defended against here, because the
 * only defence would be a durable non-message counter, and erasure legally wins
 * over a gate counter anyway. Blast radius is one re-fired `vendor_inquiry` plus
 * one restored pre-accept message, which is why this stays documented, not coded.
 */
export async function countCoupleMessages(
  admin: SupabaseClient,
  threadId: string,
): Promise<number> {
  const { count } = await admin
    .from('chat_messages')
    .select('*', { count: 'exact', head: true })
    .eq('thread_id', threadId)
    .eq('sender_role', 'couple');
  return count ?? 0;
}

/**
 * 🗣 The coordinator's lines on a thread (Unichat part E, 20 Nov: "coordinators post like hosts" — the 9 Nov ruling).
 * A coordinator speaks on the HOSTS' side, so their lines share the hosts' pre-accept allowance with the couple's
 * (`countCoupleMessages` + this, in the send core and the page's mirror). The database stamps them 'coordinator'
 * (tg_chat_messages_derive_sender), which is why `countCoupleMessages` alone never saw them.
 */
export async function countCoordinatorMessages(admin: SupabaseClient, threadId: string): Promise<number> {
  const { count } = await admin
    .from('chat_messages')
    .select('*', { count: 'exact', head: true })
    .eq('thread_id', threadId)
    .eq('sender_role', 'coordinator');
  return count ?? 0;
}

/**
 * Compute the current viewer's Viber-style archive state for a thread row that
 * embedded `reads:chat_thread_reads(archived_at)`. RLS scopes the embed to the
 * caller (chat_thread_reads_self_all → user_id = auth.uid()), so `reads` is a
 * 0-or-1-element array of THIS user's marker. Archived ⇔ archived_at set AND no
 * newer message since (updated_at ≤ archived_at); a later message auto-unarchives.
 */
function computeArchived(row: {
  updated_at: string;
  reads?: { archived_at: string | null }[] | null;
}): boolean {
  const reads = row.reads;
  if (!Array.isArray(reads) || reads.length === 0) return false;
  const archivedAt = reads[0]?.archived_at;
  if (!archivedAt) return false;
  return new Date(archivedAt).getTime() >= new Date(row.updated_at).getTime();
}

const COUPLE_VENDOR_EMBED =
  'vendor:vendor_profiles(business_name, logo_url, public_id, screen_name, name_revealed_at, services, location_city, tier_state, verification_state)';

export async function fetchCoupleThreads(
  supabase: SupabaseClient,
  eventId: string,
): Promise<CoupleThreadWithVendor[]> {
  // Try the archive-aware query first (embeds the per-user archived_at marker).
  // GRACEFUL DEGRADE: migration 20270714177342 (chat_thread_reads.archived_at)
  // is owner-pushed and may not be live yet — the embed then errors. On ANY
  // error we retry WITHOUT the archive embed and treat every thread as active,
  // so the Messages page never crashes ahead of the migration.
  const withArchive = await supabase
    .from('chat_threads')
    .select(`${THREAD_SELECT}, ${COUPLE_VENDOR_EMBED}, reads:chat_thread_reads(archived_at)`)
    .eq('event_id', eventId)
    .order('updated_at', { ascending: false });
  if (!withArchive.error) {
    return (withArchive.data ?? []).map((row) => {
      const { reads: _reads, ...rest } = row as Record<string, unknown> & {
        reads?: { archived_at: string | null }[] | null;
      };
      return { ...rest, archived: computeArchived(row as never) } as unknown as CoupleThreadWithVendor;
    });
  }
  logQueryError(
    'fetchCoupleThreads (archive embed)',
    withArchive.error,
    { event_id: eventId, missing_relation: isMissingRelationError(withArchive.error) },
    'graceful_degrade',
  );
  const { data, error } = await supabase
    .from('chat_threads')
    .select(`${THREAD_SELECT}, ${COUPLE_VENDOR_EMBED}`)
    .eq('event_id', eventId)
    .order('updated_at', { ascending: false });
  if (error) throw new Error(`fetchCoupleThreads failed: ${error.message}`);
  return (data ?? []).map((row) => ({ ...(row as object), archived: false })) as unknown as CoupleThreadWithVendor[];
}

/**
 * The thread the picked client's Chat draws for one event — the event's NEWEST thread for this shop, in the SAME order
 * `fetchVendorThreadsDetailed` reads (updated_at desc, thread_id asc), which is how `clients/[eventId]/page.tsx` picks
 * it (`threads.find((t) => t.event_id === eventId)`). The full-screen thread page asks this before forwarding to the
 * client (lib/upcoming-schedule-door.ts `supplierThreadForward`): an older chat on the same event must not forward.
 * A refused read is `null` — the caller then draws the page it was asked for, never a different conversation.
 */
export async function readClientChatThreadId(
  supabase: SupabaseClient,
  vendorProfileId: string,
  eventId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from('chat_threads')
    .select('thread_id')
    .eq('vendor_profile_id', vendorProfileId)
    .eq('event_id', eventId)
    .order('updated_at', { ascending: false })
    .order('thread_id', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) {
    // A refused read keeps the thread page (the caller forwards only on a match) — said, never silent.
    logQueryError('readClientChatThreadId', error, { missing_relation: isMissingRelationError(error) }, 'graceful_degrade');
    return null;
  }
  return (data as { thread_id?: string } | null)?.thread_id ?? null;
}

/**
 * Every thread this shop has, newest first — and whether the read got them ALL.
 *
 * 🔴 IT DID NOT, PAST A THOUSAND. This was one un-ranged SELECT, and PostgREST
 * caps what one request returns (Supabase's documented default is 1000 rows;
 * the setting is project configuration no session can read). A capped read
 * comes back `error: null` with the newest 1000 threads, so a shop with 1,200
 * enquiries was shown 1,000 on My Customers, Bookings, Messages and Clients —
 * the 200 oldest customers simply absent, with nothing on screen to say so
 * (owner, 2026-09-19: "if they have 1000 inquiries, they can still manage all").
 *
 * 🔑 NOW PAGED UNTIL THE SERVER'S OWN EXACT COUNT IS REACHED (`readAllPages`),
 * with `thread_id` as a tie-break so offset pages never overlap. `complete` is
 * false when the count was not reached or a row repeated across a page
 * boundary (a thread that moved mid-read) — the caller says so on screen.
 */
export async function fetchVendorThreadsDetailed(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<{ threads: VendorThreadWithEvent[]; complete: boolean }> {
  const readAll = async (select: string) => {
    // readAllPages carries the error as text; the raw one (with its code) is
    // kept here so the missing-relation fallback below can still classify it.
    let rawError: { message: string; code?: string } | null = null;
    const result = await readAllPages(
      async (from, to) => {
        const { data, error, count } = await supabase
          .from('chat_threads')
          .select(select, { count: 'exact' })
          .eq('vendor_profile_id', vendorProfileId)
          .order('updated_at', { ascending: false })
          .order('thread_id', { ascending: true })
          .range(from, to);
        if (error) rawError = error;
        return {
          rows: (data ?? null) as unknown[] | null,
          error: error ? error.message : null,
          total: count,
        };
      },
      { pageSize: 1000 },
    );
    return { ...result, rawError: rawError as { message: string; code?: string } | null };
  };

  // One row per thread, first sighting kept (newest-first order).
  const dedupe = (rows: unknown[]) => {
    const seen = new Set<string>();
    const out: Record<string, unknown>[] = [];
    for (const r of rows as Record<string, unknown>[]) {
      const id = String(r.thread_id ?? '');
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(r);
    }
    return out;
  };

  // Same archive-aware-with-graceful-degrade shape as fetchCoupleThreads.
  const withArchive = await readAll(
    `${THREAD_SELECT}, event:events(display_name, event_date, event_date_precision, public_id), reads:chat_thread_reads(archived_at)`,
  );
  if (!withArchive.error) {
    const rows = dedupe(withArchive.rows);
    return {
      threads: rows.map((row) => {
        const { reads: _reads, ...rest } = row as Record<string, unknown> & {
          reads?: { archived_at: string | null }[] | null;
        };
        return {
          ...rest,
          archived: computeArchived(row as never),
        } as unknown as VendorThreadWithEvent;
      }),
      complete: withArchive.complete && rows.length === withArchive.rows.length,
    };
  }
  logQueryError(
    'fetchVendorThreads (archive embed)',
    withArchive.rawError ?? { message: withArchive.error },
    {
      vendor_profile_id: vendorProfileId,
      missing_relation: isMissingRelationError(withArchive.rawError),
    },
    'graceful_degrade',
  );
  const plain = await readAll(
    `${THREAD_SELECT}, event:events(display_name, event_date, event_date_precision, public_id)`,
  );
  if (plain.error) throw new Error(`fetchVendorThreads failed: ${plain.error}`);
  const rows = dedupe(plain.rows);
  return {
    threads: rows.map(
      (row) => ({ ...(row as object), archived: false }) as unknown as VendorThreadWithEvent,
    ),
    // 🧾 A6-13 (final check 25 Nov): the archive state did not load, so `archived: false` above is a guess — an archived
    // chat would come back among the active ones as if it were measured. Reported as NOT complete, so a list that
    // renders these says part of it could not load instead of silently un-archiving.
    complete: false,
  };
}

/**
 * Every thread this shop has, newest first. A read that could not prove it
 * reached the end is LOGGED here; a list that renders these should call
 * `fetchVendorThreadsDetailed` and say so on screen instead.
 */
export async function fetchVendorThreads(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<VendorThreadWithEvent[]> {
  const { threads, complete } = await fetchVendorThreadsDetailed(supabase, vendorProfileId);
  if (!complete) {
    logQueryError(
      'fetchVendorThreads (incomplete)',
      { message: `read ${threads.length} threads without reaching the server count` },
      { vendor_profile_id: vendorProfileId },
      'graceful_degrade',
    );
  }
  return threads;
}

/**
 * Returning-client flags for the vendor inbox (owner-locked 2026-06-12:
 * "when an inquiry from an old locked client, we want to notify that this is
 * coming from a client they previously locked").
 *
 * One row per inquiry event whose couple previously CONFIRMED-booked this
 * vendor on a DIFFERENT event (the badge predicate), with that prior event's
 * display name/date and `resync_flat` — the looser prior-UNLOCK predicate
 * under which accepting burns a FLAT 1 token (migration
 * 20261201000000_returning_customer_resync_burn.sql).
 *
 * Batched (one RPC for all pending threads — no N+1) and SECURITY DEFINER on
 * the SQL side: vendor RLS can't read the couple's other-event event_members
 * rows, so a direct query would silently return nothing.
 *
 * GRACEFUL DEGRADE (mirrors countUnreadMessages): the migration may not be
 * applied yet — on ANY error we log + return an empty map so the inbox never
 * crashes; the badge simply doesn't render until the migration lands.
 */
export type ReturningClientFlag = {
  event_id: string;
  prior_event_display_name: string | null;
  prior_event_date: string | null;
  resync_flat: boolean;
};

export async function fetchReturningClientFlags(
  supabase: SupabaseClient,
  vendorProfileId: string,
  eventIds: string[],
): Promise<Map<string, ReturningClientFlag>> {
  const unique = Array.from(new Set(eventIds.filter(Boolean)));
  if (unique.length === 0) return new Map();
  try {
    const { data, error } = await supabase.rpc('get_returning_client_flags', {
      p_vendor_profile_id: vendorProfileId,
      p_event_ids: unique,
    });
    if (error) {
      logQueryError(
        'fetchReturningClientFlags',
        error,
        {
          vendor_profile_id: vendorProfileId,
          missing_relation: isMissingRelationError(error),
        },
        'graceful_degrade',
      );
      return new Map();
    }
    const map = new Map<string, ReturningClientFlag>();
    for (const row of (data ?? []) as ReturningClientFlag[]) {
      if (row?.event_id) map.set(row.event_id, row);
    }
    return map;
  } catch (caught) {
    logQueryError(
      'fetchReturningClientFlags (threw)',
      caught instanceof Error ? caught : new Error(String(caught)),
      { vendor_profile_id: vendorProfileId },
      'graceful_degrade',
    );
    return new Map();
  }
}

/**
 * Phase D — lead trust flag for the masked lead ("informed accept"). Returns
 * whether the couple on this event is an "active planner" (already has ≥1
 * accepted vendor thread = real engagement). Non-PII, positive-only. Mirrors
 * fetchReturningClientFlags' graceful-degrade contract: any error (incl. the RPC
 * not being in prod yet) resolves to false so the masked lead still renders.
 */
export async function fetchLeadTrustActivePlanner(
  supabase: SupabaseClient,
  vendorProfileId: string,
  eventId: string,
): Promise<boolean> {
  if (!eventId) return false;
  try {
    const { data, error } = await supabase.rpc('get_lead_trust_flags' as never, {
      p_vendor_profile_id: vendorProfileId,
      p_event_ids: [eventId],
    } as never);
    if (error || !Array.isArray(data)) return false;
    const row = (data as { event_id: string; active_planner: boolean }[])[0];
    return row?.active_planner === true;
  } catch {
    return false;
  }
}

export async function fetchThreadById(
  supabase: SupabaseClient,
  threadId: string,
): Promise<ChatThreadRow | null> {
  const { data, error } = await supabase
    .from('chat_threads')
    .select(THREAD_SELECT)
    .eq('thread_id', threadId)
    .maybeSingle();
  if (error) throw new Error(`fetchThreadById failed: ${error.message}`);
  return (data ?? null) as ChatThreadRow | null;
}

const MESSAGE_SELECT =
  'message_id,thread_id,event_id,vendor_profile_id,sender_user_id,sender_role,body,created_at,proposal_id,attachment_url,attachment_r2_key,attachment_name,attachment_mime,attachment_size_bytes';

/** ✏️ Unichat H1's three markers on a message (migration 20271354347259) — one string, so both readers ask alike. */
const CHAT_MESSAGE_EXTRAS_SELECT = 'edited_at,unsent_at,voice_seconds';

/** How many messages one read of a chat brings: the most one answer carries. A chat shorter than this is one request. */
export const CHAT_PAGE = 1000;

type MessagePage = PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>;
type MessageQuery = {
  lte: (column: string, value: string) => MessageQuery;
  order: (column: string, o: { ascending: boolean }) => { limit: (n: number) => MessagePage };
};

/** The NEWEST page of a chat, or the newest up to `before` (the time of the first message already on screen; messages
 *  of that same moment come again and `withEarlier` drops them, so none is lost between two pages). */
function onePage(query: unknown, before?: string): MessagePage {
  const q = query as MessageQuery;
  return (before ? q.lte('created_at', before) : q).order('created_at', { ascending: false }).limit(CHAT_PAGE);
}
const oldestFirst = (rows: unknown[] | null): ChatMessageRow[] => ((rows ?? []) as ChatMessageRow[]).slice().reverse();

/** Earlier messages in front of the ones on screen, each once. */
export function withEarlier(earlier: ChatMessageRow[], shown: ChatMessageRow[]): ChatMessageRow[] {
  const have = new Set(shown.map((m) => m.message_id));
  return [...earlier.filter((m) => !have.has(m.message_id)), ...shown];
}

/**
 * The page was drawn again by the server: any message it holds that is not on screen joins, in time order. It only ADDS —
 * a line that came over the live connection after the server read the thread is never dropped, and a row already shown
 * keeps its own copy (an edit may have landed since).
 */
export function withServerDraw(shown: ChatMessageRow[], drawn: ChatMessageRow[]): ChatMessageRow[] {
  const have = new Set(shown.map((m) => m.message_id));
  const missing = drawn.filter((m) => !have.has(m.message_id));
  if (missing.length === 0) return shown;
  return [...shown, ...missing].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** A fresh read of a chat's newest page keeps the earlier messages the reader had opened above it. */
export function withFreshPage(shown: ChatMessageRow[], fresh: ChatMessageRow[]): ChatMessageRow[] {
  const first = fresh[0];
  if (!first || fresh.length < CHAT_PAGE) return fresh;
  const from = Date.parse(first.created_at);
  return withEarlier(shown.filter((m) => Date.parse(m.created_at) <= from), fresh);
}

export async function fetchMessages(
  supabase: SupabaseClient,
  threadId: string,
  before?: string,
): Promise<ChatMessageRow[]> {
  // Bot-label-aware select first (is_bot · migration 20270822679405, vendor
  // autoreply Phase 1; appointment_id · migration 20270920827160, negotiation
  // Phase 1). GRACEFUL DEGRADE (mirrors fetchCoupleThreads): these columns are
  // owner-pushed and may not be live yet — an unknown column errors the whole
  // select, so on ANY error retry WITHOUT them and treat every message as a
  // plain human bubble. The thread page must never crash ahead of a migration.
  // 🔒 The private-message recipient (Lane B's column, Build 3) rides first; until that migration is live the select
  // errors and the next one — exactly today's — answers, so a thread never breaks ahead of the column.
  // 👥 …and the recipient LIST (migration 20271340374819, a private line to several people) rides before that; until it
  // is live the next select — the one-recipient read — answers.
  // ✏️🤫 Both the message extras (Unichat H1, migration 20271354347259: edited · unsent · a voice note's length) and
  // the whisper's side (Unichat E, migration 20271354185201) ride first of all; until both are live, each select
  // below carries only one of them, and the one before them all answers last.
  const withExtrasAndWhisper = await onePage(
    supabase
      .from('chat_messages')
      .select(
        `${MESSAGE_SELECT},is_bot,appointment_id,change_order_id,amendment_id,offered_service_id,${CHAT_PRIVATE_RECIPIENT_COLUMN},${CHAT_PRIVATE_RECIPIENTS_COLUMN},file_removed_at,vendor_offer_id,offer_good_until,${CHAT_MESSAGE_EXTRAS_SELECT},${CHAT_WHISPER_SIDE_COLUMN}`,
      )
      .eq('thread_id', threadId),
    before,
  );
  if (!withExtrasAndWhisper.error) return oldestFirst(withExtrasAndWhisper.data);
  const withExtras = await onePage(
    supabase
      .from('chat_messages')
      .select(
        `${MESSAGE_SELECT},is_bot,appointment_id,change_order_id,amendment_id,offered_service_id,${CHAT_PRIVATE_RECIPIENT_COLUMN},${CHAT_PRIVATE_RECIPIENTS_COLUMN},file_removed_at,vendor_offer_id,offer_good_until,${CHAT_MESSAGE_EXTRAS_SELECT}`,
      )
      .eq('thread_id', threadId),
    before,
  );
  if (!withExtras.error) return oldestFirst(withExtras.data);
  const withWhisper = await onePage(
    supabase
      .from('chat_messages')
      .select(
        `${MESSAGE_SELECT},is_bot,appointment_id,change_order_id,amendment_id,offered_service_id,${CHAT_PRIVATE_RECIPIENT_COLUMN},${CHAT_PRIVATE_RECIPIENTS_COLUMN},file_removed_at,vendor_offer_id,offer_good_until,${CHAT_WHISPER_SIDE_COLUMN}`,
      )
      .eq('thread_id', threadId),
    before,
  );
  if (!withWhisper.error) return oldestFirst(withWhisper.data);
  const withSeveral = await onePage(
    supabase
      .from('chat_messages')
      .select(
        `${MESSAGE_SELECT},is_bot,appointment_id,change_order_id,amendment_id,offered_service_id,${CHAT_PRIVATE_RECIPIENT_COLUMN},${CHAT_PRIVATE_RECIPIENTS_COLUMN},file_removed_at,vendor_offer_id,offer_good_until`,
      )
      .eq('thread_id', threadId),
    before,
  );
  if (!withSeveral.error) return oldestFirst(withSeveral.data);
  const withPrivate = await onePage(
    supabase
      .from('chat_messages')
      .select(`${MESSAGE_SELECT},is_bot,appointment_id,change_order_id,amendment_id,offered_service_id,${CHAT_PRIVATE_RECIPIENT_COLUMN}`)
      .eq('thread_id', threadId),
    before,
  );
  if (!withPrivate.error) return oldestFirst(withPrivate.data);
  const withBot = await onePage(
    supabase
      .from('chat_messages')
      .select(`${MESSAGE_SELECT},is_bot,appointment_id,change_order_id,amendment_id,offered_service_id`)
      .eq('thread_id', threadId),
    before,
  );
  if (!withBot.error) return oldestFirst(withBot.data);
  logQueryError(
    'fetchMessages (is_bot/appointment_id select)',
    withBot.error,
    { thread_id: threadId, missing_relation: isMissingRelationError(withBot.error) },
    'graceful_degrade',
  );
  const { data, error } = await onePage(
    supabase
      .from('chat_messages')
      .select(MESSAGE_SELECT)
      .eq('thread_id', threadId),
    before,
  );
  if (error) throw new Error(`fetchMessages failed: ${error.message}`);
  return oldestFirst(data);
}

/**
 * 🔒 The SAME thread read for a reader whose amounts are hidden (a coordinator without Budget & payments): through
 * `chat_thread_messages_read()` (migration 20271333348826) — the caller's own RLS, every peso figure in a body already
 * "₱ — hosts only" when it leaves the database. Same columns as `fetchMessages`; a refusal throws the same way.
 */
export async function fetchMessagesMasked(supabase: SupabaseClient, threadId: string, before?: string): Promise<ChatMessageRow[]> {
  const base = `${MESSAGE_SELECT},is_bot,appointment_id,change_order_id,amendment_id,offered_service_id,file_removed_at`;
  // ✏️ The message extras ride first; before their migration is live the read as it was answers.
  const withExtras = await onePage(
    supabase.rpc('chat_thread_messages_read', { p_thread_id: threadId }).select(`${base},${CHAT_MESSAGE_EXTRAS_SELECT}`),
    before,
  );
  if (!withExtras.error) return oldestFirst(withExtras.data);
  const { data, error } = await onePage(supabase.rpc('chat_thread_messages_read', { p_thread_id: threadId }).select(base), before);
  if (error) throw new Error(`fetchMessagesMasked failed: ${error.message}`);
  return oldestFirst(data);
}

/**
 * ⏱ ONE CHAT TIME, ONE STRING — on the server AND in the browser (walk 2026-11-01).
 *
 * This used to be `toLocaleTimeString(undefined, …)` / `toLocaleString(undefined, …)`: the RUNNING MACHINE's zone and
 * locale. A chat thread is server-rendered and then hydrated, so the same message time was printed twice, by two
 * machines, and React threw the server's HTML away on every thread:
 *   · WebKit (Safari, every iPhone) joins a date and a time with " at " — "Oct 26 at 6:05 PM" — where Node and
 *     Chromium print "Oct 26, 6:05 PM". Measured on Playwright WebKit vs Node 22 with the same input.
 *   · Production's server runs in UTC; a couple in Manila reads UTC+8. Every browser disagreed with the server there.
 *
 * So the string is BUILT, not left to `toLocaleString`: the zone is Manila (the product's zone — the same choice as
 * `formatLongTimestamp`, `lib/format-date.ts`), the parts come from fixed `en-US` formatters, the date and the time are
 * joined by hand, and ICU's narrow no-break space before AM/PM is normalised. Held by
 * `lib/a-chat-time-reads-the-same-on-every-machine.test.ts`.
 *
 * (`nowMs` is the "today" the same-day rule reads; the default is the clock. Only a server render that straddles
 * Manila's midnight can still differ from its hydration — once a day, for one render.)
 */
const CHAT_TIME_ZONE = 'Asia/Manila';
const CHAT_CLOCK = new Intl.DateTimeFormat('en-US', { timeZone: CHAT_TIME_ZONE, hour: 'numeric', minute: '2-digit' });
const CHAT_DAY_KEY = new Intl.DateTimeFormat('en-CA', { timeZone: CHAT_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const CHAT_MONTH_DAY = new Intl.DateTimeFormat('en-US', { timeZone: CHAT_TIME_ZONE, month: 'short', day: 'numeric' });

export function formatChatTimestamp(iso: string, nowMs: number = Date.now()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const clock = CHAT_CLOCK.format(d).replace(/[\u202f\u00a0]/g, ' ');
  if (CHAT_DAY_KEY.format(d) === CHAT_DAY_KEY.format(new Date(nowMs))) return clock;
  return `${CHAT_MONTH_DAY.format(d)}, ${clock}`;
}
