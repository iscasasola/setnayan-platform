import { after } from 'next/server';
import { ROLE_NOT_READ_TRY_AGAIN, clientMoneyAnswer } from '@/lib/vendor-role';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadPublicAsset } from '@/lib/storage';
import { encodeR2Ref } from '@/lib/uploads';
import {
  CHAT_ATTACHMENT_MIME,
  CHAT_ATTACHMENT_MAX_BYTES,
} from '@/lib/chat-attachment-limits';
import {
  CHAT_FILE_TYPE_REFUSAL,
  CHAT_FILE_UPLOAD_FAILED,
  chatFileLimitFor,
  judgeStoredChatFile,
} from '@/lib/chat-file-rules';
import { R2_BUCKETS, r2Head, type R2BucketName } from '@/lib/r2';
import { cleanupDelete } from '@/lib/cleanup-delete';
import { chatAttachmentScope } from '@/lib/cleanup-delete-scope';
import { triggerVendorActivityRecompute } from '@/lib/vendor-activity';
import { vendorAutoReplyEnabled } from '@/lib/vendor-autoreply-flag';
import { runVendorAutoReply } from '@/lib/vendor-autoreply/inbox-hook';
import { chatContactFilterEnabled } from '@/lib/chat-contact-filter-flag';
import { evaluateMessage, CONTACT_BLOCK_MESSAGE } from '@/lib/chat-contact-filter';
import { fetchThreadById, countCoupleMessages, countCoordinatorMessages } from './chat';
import { notifyOtherParty } from './chat-notify.server';
import { readShopChatPeople, readThreadHostPeople } from './chat-shop-people.server';
import {
  CHAT_WHISPER_SIDE_COLUMN,
  WHISPER_HOSTS_ONLY_MESSAGE,
  WHISPER_NO_COHOSTS_MESSAGE,
  WHISPER_NO_TEAM_MESSAGE,
  WHISPER_TEAM_ONLY_MESSAGE,
  WHISPER_UNREAD_MESSAGE,
  WHISPER_WORDS_ONLY_MESSAGE,
  isOnHostsSide,
  teamSideOf,
  teamWhisperRecipients,
  whisperRecipients,
  whisperSideRefusal,
  type WhisperSide,
} from './chat-whisper';
import { CHAT_PRIVATE_RECIPIENT_COLUMN, CHAT_PRIVATE_RECIPIENTS_COLUMN, PRIVATE_WORDS_ONLY_MESSAGE } from './chat-private';
import type { ChatSentAs } from './chat-sent-as';
import { voiceLength } from './chat-message-extras';
import { CHAT_IS_READ_ONLY, SHOP_SEAT_ONLY_READS, mayWriteInChat } from './chat-write-right';

/**
 * The allowlist and the size ceilings now live in `lib/chat-attachment-limits.ts`
 * — pure and client-safe — because the composer used to keep its own hand-typed
 * copy of both, under a comment admitting it. Re-exported here so every
 * existing importer of this module is unchanged.
 */
export {
  CHAT_ATTACHMENT_MIME,
  CHAT_ATTACHMENT_MAX_BYTES,
} from '@/lib/chat-attachment-limits';

const CHAT_ATTACHMENT_MIME_SET = new Set<string>(CHAT_ATTACHMENT_MIME);

/**
 * The word the database puts in its refusal when a message carries contact
 * details (tg_chat_messages_guard_end_user_write, migration 20271221089848).
 * tests/db/the-chat-cannot-leave-the-app.db.test.ts proves the database's
 * refusal really contains it.
 */
const CHAT_CONTACT_REFUSAL_MARKER = 'CONTACT_BLOCKED';

/**
 * 🗣 Is this login a coordinator of the event? A coordinator posts like a host (DECISION_LOG 9 Nov, held by the controller
 * under owner delegation 20 Nov) and whispers with the hosts (owner, 20 Nov). A refused read is "no" — the line is then
 * refused as not-a-member, never sent as anyone.
 */
async function readIsCoordinator(supabase: SupabaseClient, eventId: string, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('event_members')
    .select('event_id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .eq('member_type', 'coordinator')
    .maybeSingle();
  if (error) console.error('[sendChatMessageCore] coordinator read failed:', error.message);
  return Boolean(data);
}

/** Is this an R2 bucket, or the local dev fallback? See the note at the ref. */
function isR2Bucket(bucket: string): bucket is R2BucketName {
  return (Object.values(R2_BUCKETS) as string[]).includes(bucket);
}

/** Resolved attachment metadata written onto the inserted chat_messages row. */
type ResolvedAttachment = {
  attachment_r2_key: string;
  attachment_name: string;
  attachment_mime: string;
  attachment_size_bytes: number;
};

/**
 * Plain (non-'use server') module holding the shared gating CORE for sending a
 * plain-text chat message. Split out of chat-actions.ts so the SAME gating runs
 * under both the web server action (`sendChatMessage`) and the native-facing
 * JSON endpoint (api/vendor/chat/[threadId]/send) — see the Papic-gallery reuse
 * pattern. The 'use server' file can only export async server actions, so the
 * result types + the client-agnostic core live here.
 *
 * The cycle with chat-actions (this imports notifyOtherParty; chat-actions
 * imports sendChatMessageCore) is safe: every cross-reference is a call-time,
 * not module-eval-time, dependency.
 */

export type SendMessageError =
  | 'empty'
  | 'too_long'
  | 'unauthenticated'
  | 'thread_not_found'
  | 'not_member'
  | 'declined'
  | 'read_only'
  | 'followup_used'
  | 'not_accepted'
  | 'tier_free'
  | 'attachment_invalid'
  | 'attachment_failed'
  | 'contact_blocked'
  | 'private_words_only'
  | 'fee_words_only'
  | 'plus_unverified'
  | 'private_recipient'
  | 'whisper_refused'
  | 'tool_share_refused'
  | 'role_unread'
  | 'insert_failed';

export type SendMessageResult =
  | { ok: true }
  | { ok: false; code: SendMessageError; message: string };

/**
 * The gating + insert + notify CORE for a plain-text chat message, shared by the
 * web `sendChatMessage` server action and the native-facing JSON endpoint.
 * Single source of truth for the accept-gate, the couple one-follow-up rule, and
 * the FREE-vendor tier gate — so native never re-implements any of it. The
 * caller passes its OWN RLS-scoped client (cookie-based on web, bearer-scoped on
 * native); every check runs under that session.
 *
 * Returns a discriminated result instead of throwing/redirecting, so each caller
 * maps it to its own surface (the action throws/redirects; the route returns
 * JSON). The empty-body case is a result, not an error — the action treats it as
 * a no-op redirect.
 */
export async function sendChatMessageCore(
  supabase: SupabaseClient,
  input: {
    threadId: string;
    body: string;
    attachment?: File | null;
    /**
     * A file the phone already PUT to R2 through `/api/upload` (big files cannot
     * ride a server action — see `lib/chat-file-rules.ts` § 5). The server HEADs
     * the object and judges ITS real size and type; the client's claim is never
     * read. Ignored when `attachment` is also given.
     */
    attachmentRef?: { ref: string; name: string } | null;
    /**
     * 🔒 PRIVATE TO ONE PERSON (DECISION_LOG 2026-11-09 🔒): the recipient's auth uid, or absent/null for everyone. A
     * private message is WORDS ONLY and its recipient must be a party to this thread; only they are notified, and the
     * auto-reply is never woken by one. Who can READ it is the database's rule (RLS), not this function's.
     */
    privateTo?: string | readonly string[] | null;
    /**
     * 🤫 A WHISPER (DECISION_LOG 2026-11-19 "MESSAGE ⇄ WHISPER APPROVED"): a host's line for the co-hosts in this chat
     * only. WHO hears it is decided HERE, from the thread's own rows (`whisperRecipients`) — `privateTo` is ignored, so
     * the browser can never name the shop. No co-host to hear it, or a sender who is not a host → REFUSED, never sent
     * to everyone.
     */
    whisper?: boolean;
    /**
     * 🏪 THE SCREEN'S SIDE (owner, 11 Nov — `lib/chat-sent-as.ts`). `'vendor'` = typed in the supplier's chat: the
     * message speaks for the SHOP even when the sender is also a host of this event. Absent = the old derivation
     * (couple first). The database re-checks it (`chat_messages.sent_as`, migration 20271338442002).
     */
    asSide?: ChatSentAs | null;
    /**
     * 🎤 A VOICE NOTE's length in seconds (Unichat H1), as the recording phone measured it — display only, clamped by
     * the caller (`voiceSecondsFromForm`) and again by the column's CHECK. It is stored ONLY when the file that
     * arrived is audio; an audio file with no length is not a voice note and is refused like any unsupported type.
     */
    voiceSeconds?: number | null;
  },
): Promise<SendMessageResult> {
  const trimmed = input.body.trim();
  // An OPTIONAL attachment rides alongside — or instead of — the text body. A
  // message is valid with body OR attachment OR both. Native callers pass no
  // attachment, so this stays a pure text send for them.
  const hasAttachment = input.attachment instanceof File && input.attachment.size > 0;
  const storedRef =
    !hasAttachment && input.attachmentRef && typeof input.attachmentRef.ref === 'string' && input.attachmentRef.ref
      ? input.attachmentRef
      : null;
  if (trimmed.length === 0 && !hasAttachment && !storedRef) {
    return { ok: false, code: 'empty', message: 'Message can’t be empty.' };
  }
  if (trimmed.length > 4000) {
    return { ok: false, code: 'too_long', message: 'Message too long — max 4,000 characters' };
  }
  // Validate the file envelope up front (cheap, fail-fast) — the actual R2
  // upload waits until AFTER every membership/accept-gate check passes so we
  // never upload bytes for a message that would be rejected anyway.
  if (hasAttachment) {
    const file = input.attachment as File;
    const mime = file.type || '';
    if (!CHAT_ATTACHMENT_MIME_SET.has(mime)) {
      return {
        ok: false,
        code: 'attachment_invalid',
        message: CHAT_FILE_TYPE_REFUSAL,
      };
    }
    // 🔒 THE OWNER'S LIMITS, JUDGED ON WHAT ARRIVED (2026-10-28, CHAT FILES):
    // video ≤ 50 MB, document/photo ≤ 20 MB — after the phone compressed it
    // (`lib/chat-file-prepare.ts`). Never trust the client: this is the refusal.
    const limit = chatFileLimitFor(mime);
    if (file.size > limit.maxBytes) {
      return {
        ok: false,
        code: 'attachment_invalid',
        message: limit.tooLargeMessage,
      };
    }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, code: 'unauthenticated', message: 'Sign in again to send this message.' };
  }

  const thread = await fetchThreadById(supabase, input.threadId);
  if (!thread) {
    return { ok: false, code: 'thread_not_found', message: 'Thread not found' };
  }

  // Determine the user's role on this thread.
  const [coupleCheck, vendorCheck] = await Promise.all([
    supabase
      .from('event_members')
      .select('event_id')
      .eq('event_id', thread.event_id)
      .eq('user_id', user.id)
      .eq('member_type', 'couple')
      .maybeSingle(),
    supabase
      .from('vendor_profiles')
      .select('vendor_profile_id')
      .eq('vendor_profile_id', thread.vendor_profile_id)
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  // 👥 THE SHOP'S TEAM SPEAKS TOO (chat gaps, 8 Nov). The owner is the quick check above; anybody else on the shop
  // side is asked of the SAME three branches `chat_messages_member_insert` admits (owner/admin team members, and a
  // member below admin on an event their assigned service serves) — `readShopChatPeople`, never wider than RLS. The
  // block guard (`chat_pair_is_blocked`) already counts the whole team, and the database still has the final say.
  let shopPeople: { ownerUserId: string | null; userIds: string[]; measured: boolean } | null = null;
  const shopPeopleRead = async () => {
    shopPeople ??= await readShopChatPeople(createAdminClient(), {
      vendorProfileId: thread.vendor_profile_id,
      eventId: thread.event_id,
    });
    return shopPeople;
  };
  // 👀 A view-only helper reads this chat and does not write in it — said in words; the insert refuses it too.
  const asSide = input.asSide ?? null;
  // From the shop's own screen: whoever could not be found out is told to try again, never that they are nobody here.
  if (asSide === 'vendor' && !vendorCheck.data && (vendorCheck.error || !(await shopPeopleRead()).measured)) {
    return { ok: false, code: 'role_unread', message: ROLE_NOT_READ_TRY_AGAIN };
  }
  if (!(await mayWriteInChat(supabase, thread.thread_id))) {
    return { ok: false, code: 'read_only', message: asSide === 'vendor' ? SHOP_SEAT_ONLY_READS : CHAT_IS_READ_ONLY };
  }
  let senderRole: 'couple' | 'vendor';
  let senderIsCoordinator = false;
  if (asSide === 'vendor') {
    // 🏪 Typed in the shop's chat: the shop speaks — never the host this same login also is.
    if (vendorCheck.data || (await shopPeopleRead()).userIds.includes(user.id)) {
      senderRole = 'vendor';
    } else {
      return { ok: false, code: 'not_member', message: 'Not a member of this thread' };
    }
  } else if (coupleCheck.data) {
    senderRole = 'couple';
  } else if (vendorCheck.data) {
    senderRole = 'vendor';
  } else if ((await shopPeopleRead()).userIds.includes(user.id)) {
    senderRole = 'vendor';
  } else if (await readIsCoordinator(supabase, thread.event_id, user.id)) {
    // 🗣 The event's coordinator posts like a host (9 Nov ruling, upheld 20 Nov) and whispers WITH the hosts (owner,
    // 20 Nov: "host and coordinator can whisper to each other") — on the hosts' side, so the gates below treat the line
    // as that side's. The database stamps the row 'coordinator' (tg_chat_messages_derive_sender), admits it only while
    // they ARE a coordinator here (chat_messages_member_insert → current_thread_ids), and re-judges a whisper's side.
    senderRole = 'couple';
    senderIsCoordinator = true;
  } else {
    return { ok: false, code: 'not_member', message: 'Not a member of this thread' };
  }
  // 👀 A shop role that only reads its clients' chats (Helper, Event Crew, Marketing) doesn't write as the shop.
  const mayWrite = senderRole === 'vendor' && !vendorCheck.data ? await clientMoneyAnswer(supabase, user.id, thread.vendor_profile_id) : 'yes';
  if (mayWrite === 'unread') return { ok: false, code: 'role_unread', message: ROLE_NOT_READ_TRY_AGAIN };
  if (mayWrite === 'no') {
    // Somebody who helps in the shop and is on the event itself speaks, on the hosts' side, as what they are there.
    if (asSide === 'vendor' || !(await readIsCoordinator(supabase, thread.event_id, user.id))) {
      return { ok: false, code: 'read_only', message: SHOP_SEAT_ONLY_READS };
    }
    senderRole = 'couple';
    senderIsCoordinator = true;
  }

  // 💸 WORDS ONLY ON A NEW INQUIRY WHILE A BOOKING-FEE TOP-UP IS OVERDUE (owner 2026-11-12, booking-fee top-up rules;
  // prototype "booked clients are unaffected"): on a thread where the shop is NOT booked, an unsettled top-up past its
  // event day (from any of the shop's events) keeps its message to words — a file is refused, said in the lock's own
  // words. Only the SHOP side, only with a file; a booked client, a held top-up or a failed read refuses nothing.
  if (senderRole === 'vendor' && (hasAttachment || storedRef)) {
    const { readWordsOnlyTopUp } = await import('./booking-fee-top-up.server');
    const owed = await readWordsOnlyTopUp(
      thread.vendor_profile_id,
      thread.event_id,
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date()),
    );
    if (owed) {
      const { TOP_UP_WORDS } = await import('./booking-fee-top-up');
      return { ok: false, code: 'fee_words_only', message: TOP_UP_WORDS.toolGated(owed.amountPhp) };
    }
    // 🪪 A FILE FROM THE SHOP IS A ＋ TOOL (Photos & files) — it needs a verified shop (UNICHAT ＋ P1, owner 21 Nov).
    // Plain words always send; a refused read refuses the file ("couldn't check"), never lets it through.
    const { shopPlusGate } = await import('./shop-plus-gate.server');
    const { plusGateRefusal } = await import('./shop-plus-gate');
    const unverified = plusGateRefusal(await shopPlusGate(supabase, thread.vendor_profile_id));
    if (unverified) return { ok: false, code: 'plus_unverified', message: unverified };
  }

  // 🧰 A TOOL SHARE IS A ＋ TOOL TOO ("Share from your widgets", DECISION_LOG 2026-11-23 dee66686). The card is the line's
  // exact words (`lib/chat-tool-share.ts`), so the words are checked HERE, at the server — hiding the picker's row is
  // not a check: the shop must be verified AND hold the tool (the Store's own rule, `readShareableTools`). A refused
  // read refuses ("couldn't check"), never lets a share of a tool the shop may not have through.
  if (senderRole === 'vendor') {
    const { toolShareFromLine, SHARE_NOT_HELD, SHARE_NOT_CHECKED } = await import('./chat-tool-share');
    const shared = toolShareFromLine(trimmed);
    if (shared) {
      const admin = createAdminClient();
      const { shopPlusGate } = await import('./shop-plus-gate.server');
      const { plusGateRefusal } = await import('./shop-plus-gate');
      const unverified = plusGateRefusal(await shopPlusGate(supabase, thread.vendor_profile_id));
      if (unverified) return { ok: false, code: 'tool_share_refused', message: unverified };
      const shop = await admin.from('vendor_profiles').select('services').eq('vendor_profile_id', thread.vendor_profile_id).maybeSingle();
      if (shop.error || !shop.data) return { ok: false, code: 'tool_share_refused', message: SHARE_NOT_CHECKED };
      const { readShareableTools } = await import('./supplier-store.server');
      const held = await readShareableTools(admin, thread.vendor_profile_id, ((shop.data as { services?: string[] | null }).services ?? []) as string[]);
      if (!held.tools.includes(shared)) return { ok: false, code: 'tool_share_refused', message: held.unread ? SHARE_NOT_CHECKED : SHARE_NOT_HELD };
    }
  }

  // 🔒 PRIVATE TO ONE PERSON — yourself is everyone; a file is refused (owner, 9 Nov: "private messages are just words.
  // everything else is public."); the recipient must be one of this thread's parties: a host of the event or the shop.
  // 👥 SEVERAL PEOPLE (owner, 12 Nov — "PRIVATE MESSAGES — TWO DOORS, SEVERAL PEOPLE"): one id or a list, yourself left out.
  // 🤫 A WHISPER names nobody itself: the list is the hosts in this chat now, the sender and every shop login left out.
  // It runs BEFORE the private list is read, and replaces it — so no posted `private_to` can widen a whisper.
  let whisperTo: string[] | null = null;
  let whisperSide: WhisperSide | null = null;
  if (input.whisper) {
    if (hasAttachment || storedRef) {
      return { ok: false, code: 'whisper_refused', message: WHISPER_WORDS_ONLY_MESSAGE };
    }
    if (senderRole === 'vendor') {
      // 🏪 THE TEAM'S WHISPER (owner, 19 Nov: "supplier whispers to co suppliers on the chat. and coordinators and hosts
      // do not see it"): the shop's own people who may chat here, the sender left out. Never a host or a coordinator.
      const [shop, hostPeople] = await Promise.all([
        shopPeopleRead(),
        readThreadHostPeople(createAdminClient(), { threadId: thread.thread_id, eventId: thread.event_id }),
      ]);
      if (!shop.measured || !hostPeople.measured) {
        return { ok: false, code: 'whisper_refused', message: WHISPER_UNREAD_MESSAGE };
      }
      // 🧭 The ONE team rule, every host of the event taken out: a host whispers as a host, whatever their shop role
      // (controller ruling on #8060, 20 Nov) — the order `chat_whisper_side_of` judges in.
      const team = teamSideOf({ teamUserIds: shop.userIds, eventHostIds: hostPeople.eventHosts });
      if (!team.includes(user.id)) {
        return { ok: false, code: 'whisper_refused', message: WHISPER_TEAM_ONLY_MESSAGE };
      }
      whisperTo = teamWhisperRecipients({ teamUserIds: team, senderUserId: user.id });
      whisperSide = 'team';
      // 🛑 Nobody to hear it is a REFUSAL — never a line to everyone, the hosts included.
      if (whisperTo.length === 0) {
        return { ok: false, code: 'whisper_refused', message: WHISPER_NO_TEAM_MESSAGE };
      }
    } else {
      // 🤫 THE HOSTS' WHISPER: the hosts in this chat now AND the event's coordinators (owner, 20 Nov), the sender and
      // every shop login left out. A host must hold a seat here; a coordinator is in every supplier chat of the event.
      const [hostPeople, shop] = await Promise.all([
        readThreadHostPeople(createAdminClient(), { threadId: thread.thread_id, eventId: thread.event_id }),
        shopPeopleRead(),
      ]);
      // ⚠ The read of who is here FAILED: say so. Never "no co-host is in this chat" — that is a failure shown as emptiness.
      if (!hostPeople.measured || !shop.measured) {
        return { ok: false, code: 'whisper_refused', message: WHISPER_UNREAD_MESSAGE };
      }
      const teamSide = teamSideOf({ teamUserIds: shop.userIds, eventHostIds: hostPeople.eventHosts });
      // 🧭 The page's own test (`isOnHostsSide`), so the box never offers what this refuses.
      const onHostsSide =
        (senderIsCoordinator || Boolean(coupleCheck.data)) &&
        isOnHostsSide({ viewerId: user.id, hostMemberIds: hostPeople.members, coordinatorIds: hostPeople.coordinators, teamSideIds: teamSide });
      if (!onHostsSide) {
        return { ok: false, code: 'whisper_refused', message: WHISPER_HOSTS_ONLY_MESSAGE };
      }
      whisperTo = whisperRecipients({
        hostMemberIds: hostPeople.members,
        coordinatorIds: hostPeople.coordinators,
        shopUserIds: teamSide,
        senderUserId: user.id,
      });
      whisperSide = 'hosts';
      // 🛑 Nobody to hear it is a REFUSAL. Falling through would send a whisper to everyone, the supplier included.
      if (whisperTo.length === 0) {
        return { ok: false, code: 'whisper_refused', message: WHISPER_NO_COHOSTS_MESSAGE };
      }
    }
  }
  const privateList = (
    whisperTo ?? (input.privateTo == null ? [] : typeof input.privateTo === 'string' ? [input.privateTo] : [...input.privateTo])
  ).filter((id, i, all) => Boolean(id) && id !== user.id && all.indexOf(id) === i);
  const privateTo = privateList.length > 0 ? privateList : null;
  if (privateTo) {
    if (hasAttachment || storedRef) {
      return { ok: false, code: 'private_words_only', message: PRIVATE_WORDS_ONLY_MESSAGE };
    }
    const partyAdmin = createAdminClient();
    // The shop side is the owner AND the team members who may chat here (a host can reply privately to a team member);
    // the event side is its hosts and its coordinators (the strip's faces). The database re-judges each against THIS
    // thread's members (tg_chat_messages_private_is_between_members) — this is the words the sender sees.
    const [eventSide, shop] = await Promise.all([
      partyAdmin
        .from('event_members')
        .select('user_id')
        .eq('event_id', thread.event_id)
        .in('user_id', privateTo)
        .in('member_type', ['couple', 'coordinator']),
      shopPeopleRead(),
    ]);
    const onEventSide = new Set(((eventSide.data ?? []) as { user_id: string }[]).map((r) => r.user_id));
    for (const to of privateTo) {
      const asHost = { data: onEventSide.has(to) ? to : null };
      const asShop = { data: shop.userIds.includes(to) ? to : null };
      if (!asHost.data && !asShop.data) {
        return { ok: false, code: 'private_recipient', message: 'That person is not in this chat — your message was not sent.' };
      }
    }
  }

  // Iteration 0028 follow-up — count existing messages on this thread so we
  // can distinguish the FIRST couple-to-vendor message (a booking inquiry)
  // from a subsequent reply in an ongoing conversation. The count runs via
  // the admin client below; here we just record whether the recipient should
  // see a "new inquiry" alert instead of the generic "new message" one.
  const admin = createAdminClient();
  let isFirstMessage = false;
  // COUPLE-authored messages on this thread BEFORE this insert. Both consumers
  // want the SAME number: the "first message = new inquiry" notification swap
  // and the pre-accept one-follow-up gate are both about what the COUPLE has
  // said so far. (The previous unfiltered count asserted "while pending only
  // the couple can post" — that invariant is FALSE: the Vendor Auto-Reply
  // Assistant posts into a pending thread as sender_role='vendor'/is_bot, so
  // its own reply consumed one of the couple's two allowed messages. See
  // countCoupleMessages' docstring for the full reasoning.)
  let priorMessageCount = 0;
  if (senderRole === 'couple') {
    // 🗣 The hosts' side shares ONE allowance: the couple's lines and the coordinator's (Unichat part E, 20 Nov).
    const [coupleLines, coordinatorLines] = await Promise.all([
      countCoupleMessages(admin, thread.thread_id),
      countCoordinatorMessages(admin, thread.thread_id),
    ]);
    priorMessageCount = coupleLines + coordinatorLines;
    isFirstMessage = priorMessageCount === 0;
  }

  // Accept-gate (CLAUDE.md 2026-06-02) — a couple→vendor chat only opens both
  // ways once the vendor accepts. The couple may post their FIRST message (the
  // inquiry) into a pending thread, PLUS exactly ONE follow-up nudge while they
  // wait (inquiry-followthrough 2026-06-16) — so the couple can add a detail or
  // gently bump a quiet vendor without forcing the chat open. Everything after
  // that waits for acceptance. The vendor still cannot post until they have
  // accepted (accept-gate semantics unchanged). Defense-in-depth — the UI hides
  // the composer past the follow-up; this also guards the no-JS form path.
  if (senderRole === 'couple') {
    if (thread.inquiry_status === 'declined') {
      return {
        ok: false,
        code: 'declined',
        message: 'This supplier declined the inquiry — browse similar suppliers instead.',
      };
    }
    // Allow the inquiry (priorMessageCount 0) and ONE follow-up (count 1).
    // A second follow-up (count ≥ 2) re-disables until the vendor accepts.
    if (thread.inquiry_status === 'pending' && priorMessageCount >= 2) {
      return {
        ok: false,
        code: 'followup_used',
        message:
          'You’ve sent a follow-up — waiting for the supplier to accept before you can keep chatting.',
      };
    }
  } else if (thread.inquiry_status !== 'accepted') {
    return { ok: false, code: 'not_accepted', message: 'Accept the inquiry first to reply.' };
  }

  // Inbox ungated (owner 2026-07-24) — the former FREE-vendor tier gate here
  // (tierCaps(tier).chat === 'none' → 'tier_free') has been REMOVED so a vendor
  // on ANY tier, verified or not, can answer a couple in-app once the thread is
  // accepted ("your inbox is never locked"). The parallel accept-side gate
  // (the former unlock_vendor_event's TIER_FREE_NO_INAPP raise — that function
  // was DROPPED 2026-09-18 once nothing called it) is bypassed by routing
  // acceptInquiry to unlock_vendor_event_free (see lib/chat-actions.ts). This is
  // purely the answering path; couple-side spam is still held back upstream by
  // the inquiry velocity caps + Turnstile (lib/inquiry-gate.ts) — untouched here.

  // Chatroom blocked-rules — off-platform-contact filter
  // (NEXT_PUBLIC_CHAT_CONTACT_FILTER_ENABLED · default OFF). Deterministic, ₱0,
  // no-LLM. When ON, a message that shares a phone number (in any disguised
  // form), an email / social link / @handle, or a blocklisted app-name /
  // euphemism / solicitation is BLOCKED here — before we upload any attachment
  // or insert anything — and the attempt is recorded (METADATA ONLY: categories
  // + hit_count + sender/context, NEVER the text, per the 2026-06-22 owner-locked
  // admin-no-chat-read invariant). Runs for BOTH couple + vendor; system/bot
  // messages never reach this core. OFF ⇒ this block is skipped entirely and the
  // send is byte-identical to before the filter existed. Attachment-only sends
  // have an empty trimmed body → evaluateMessage returns not-blocked.
  if (chatContactFilterEnabled() && trimmed.length > 0) {
    const evaluation = evaluateMessage(trimmed);
    if (evaluation.blocked) {
      // Record the blocked attempt off the request path (best-effort · never
      // throws). Service-role client so it lands regardless of the moderator-only
      // RLS; a pre-migration table miss is logged and swallowed.
      const categories = evaluation.categories;
      const hitCount = evaluation.matched.length;
      after(async () => {
        try {
          const { error: flagErr } = await admin.from('chat_message_flags').insert({
            message_id: null,
            thread_id: thread.thread_id,
            event_id: thread.event_id,
            vendor_profile_id: thread.vendor_profile_id,
            sender_user_id: user.id,
            sender_role: senderRole,
            categories,
            hit_count: hitCount,
            outcome: 'blocked',
          });
          if (flagErr) {
            console.error('[sendChatMessageCore] contact-block record failed (non-blocking):', flagErr.message);
          }
        } catch (caught) {
          console.error(
            '[sendChatMessageCore] contact-block record threw (non-blocking):',
            caught instanceof Error ? caught.message : String(caught),
          );
        }
      });
      return { ok: false, code: 'contact_blocked', message: CONTACT_BLOCK_MESSAGE };
    }
  }

  // All gates passed — NOW upload the attachment (if any) to R2. Public URL is
  // acceptable for v1 (matches the vendor-handover proof-image precedent);
  // signed-URL access control is a tracked follow-up. On any upload failure we
  // return a graceful result (never throw) so the caller can surface it.
  let attachment: ResolvedAttachment | null = null;
  if (hasAttachment) {
    const file = input.attachment as File;
    // The `chat/` prefix routes to the PRIVATE bucket — see the note on
    // ResolvedAttachment above, and the rule in lib/bucket-routing.ts. The
    // helper is still named uploadPublicAsset (it is the one server-side
    // uploader); what makes an object private is the bucket it lands in, not
    // the function that put it there.
    //
    // 🔒 PER SENDER: `chat/<thread>/<the sender's own uid>/`. The database
    // accepts an attachment from a signed-in session ONLY under that folder
    // (tg_chat_messages_guard_end_user_write, migration 20271221089848), so a
    // row can never name the other party's file — and erasure, which deletes
    // the files behind the rows a person authored, can never be pointed at
    // somebody else's. Change this prefix and every attachment is refused.
    const up = await uploadPublicAsset({
      pathPrefix: `chat/${thread.thread_id}/${user.id}`,
      file,
      allowedMime: CHAT_ATTACHMENT_MIME,
      maxBytes: CHAT_ATTACHMENT_MAX_BYTES,
    });
    if (!up.ok) {
      console.error('[sendChatMessageCore] attachment upload failed:', up.error);
      return {
        ok: false,
        code: 'attachment_failed',
        message: CHAT_FILE_UPLOAD_FAILED,
      };
    }
    // ⚠ THE DEV FALLBACK CANNOT CARRY A CHAT FILE ANY MORE. With no R2
    // credentials the uploader writes to Supabase Storage and hands back a
    // public URL. That used to be stored here so a local checkout could show
    // the file; the database now refuses anything but a thread-files ref
    // (a stored URL is exactly the door out it closes), so the send would fail
    // at the insert with a message nobody could act on. Say so here instead.
    // Production always has R2.
    if (!isR2Bucket(up.bucket)) {
      console.error(
        '[sendChatMessageCore] chat files need R2 — the Supabase Storage fallback URL cannot be stored on a message',
      );
      return {
        ok: false,
        code: 'attachment_failed',
        message: CHAT_FILE_UPLOAD_FAILED,
      };
    }
    attachment = {
      // The REF, never the URL. `up.publicUrl` still resolves for a public
      // bucket and would look completely fine here — storing it is exactly the
      // defect being fixed, so it is deliberately unused.
      attachment_r2_key: encodeR2Ref(up.bucket, up.key),
      attachment_name: file.name.slice(0, 255),
      attachment_mime: file.type,
      attachment_size_bytes: file.size,
    };
  } else if (storedRef) {
    // A file the phone already PUT to R2 (`/api/upload`, which signs the
    // content-length). 🔑 MEASURED, NOT CLAIMED: the object's real size and type
    // come from an R2 HEAD, and the owner's limits are judged on THOSE
    // (`judgeStoredChatFile`, lib/chat-file-rules.ts). Over the limit → the
    // sender's own fresh object is deleted, so a refused file is not kept.
    const ref = storedRef.ref.trim();
    const own = `r2://${R2_BUCKETS.threadFiles}/`;
    const key = ref.startsWith(own) ? ref.slice(own.length) : '';
    let head: { size: number; contentType: string | null } | null = null;
    if (key) {
      try {
        head = await r2Head({ bucket: R2_BUCKETS.threadFiles, key });
      } catch (caught) {
        console.error(
          '[sendChatMessageCore] chat file HEAD failed:',
          caught instanceof Error ? caught.message : String(caught),
        );
        head = null;
      }
    }
    const verdict = judgeStoredChatFile({
      ref,
      name: storedRef.name ?? '',
      threadId: thread.thread_id,
      userId: user.id,
      head,
      allowedMime: CHAT_ATTACHMENT_MIME,
    });
    if (!verdict.ok) {
      if (verdict.discard) {
        try {
          await cleanupDelete(ref, chatAttachmentScope(thread.thread_id));
        } catch (caught) {
          console.error(
            '[sendChatMessageCore] refused chat file could not be removed:',
            caught instanceof Error ? caught.message : String(caught),
          );
        }
      }
      return {
        ok: false,
        code: verdict.message === CHAT_FILE_UPLOAD_FAILED ? 'attachment_failed' : 'attachment_invalid',
        message: verdict.message,
      };
    }
    attachment = verdict.attachment;
  }

  // 🎤 An audio file is a voice note or it is nothing: the recorder in the text box always sends its length with it.
  const isAudio = (attachment?.attachment_mime ?? '').startsWith('audio/');
  const voiceSeconds = isAudio && typeof input.voiceSeconds === 'number' && input.voiceSeconds >= 1 ? Math.round(input.voiceSeconds) : null;
  if (isAudio && voiceSeconds === null) {
    if (attachment) {
      try {
        await cleanupDelete(attachment.attachment_r2_key, chatAttachmentScope(thread.thread_id));
      } catch (caught) {
        console.error('[sendChatMessageCore] refused audio file could not be removed:', caught instanceof Error ? caught.message : String(caught));
      }
    }
    return { ok: false, code: 'attachment_invalid', message: CHAT_FILE_TYPE_REFUSAL };
  }
  // Its own literal, like the side below, so the send path's column scan still sees what is written.
  const voicePayload =
    voiceSeconds !== null
      ? {
          voice_seconds: voiceSeconds,
        }
      : {};

  // sender_user_id / sender_role are NOT sent. This insert runs under the
  // caller's own RLS-scoped session, and `authenticated` holds no INSERT
  // privilege on either column — naming one is a hard permission failure, not
  // a silent ignore. The database derives both from auth.uid() in
  // tg_chat_messages_derive_sender (migration 20271132839561), which resolves
  // membership with the same three branches `senderRole` was derived from
  // above. `senderRole` is still computed here because the gates below it —
  // the accept-gate, the couple follow-up rule, the notify fan-out — all
  // branch on it; it just no longer decides what lands in the row.
  // 🏪 The screen's side (owner, 11 Nov) — the database honours it only if this sender holds it, and never names a
  // recipient. Written as its own literal so the send path's column scan (chat-sender-not-forgeable) still sees it.
  // 🗣 A coordinator holds no side to ask for — the database names them 'coordinator' (a 'couple' ask would be refused).
  const sidePayload = asSide && !senderIsCoordinator
    ? {
        sent_as: asSide,
      }
    : {};
  const { error } = await supabase.from('chat_messages').insert({
    thread_id: thread.thread_id,
    event_id: thread.event_id,
    vendor_profile_id: thread.vendor_profile_id,
    body: trimmed,
    ...(attachment ?? {}),
    // One person keeps the shipped column; several go in the list (recipient_user_id = its first, set by the database).
    ...(privateTo ? (privateTo.length === 1 ? { [CHAT_PRIVATE_RECIPIENT_COLUMN]: privateTo[0] } : { [CHAT_PRIVATE_RECIPIENTS_COLUMN]: privateTo }) : {}),
    // 🤫 The side rides WITH the line, so its label never drops off (the database re-judges it).
    ...(whisperSide && privateTo ? { [CHAT_WHISPER_SIDE_COLUMN]: whisperSide } : {}),
    ...sidePayload,
    ...voicePayload,
  });
  if (error) {
    // The database screens the text with the same rules as the check above
    // (migration 20271221089848) and refuses with this marker. It fires here
    // only when the app-side check is switched off — so the sender still gets
    // the words that tell them what to change, not "try again".
    if (error.message.includes(CHAT_CONTACT_REFUSAL_MARKER)) {
      return { ok: false, code: 'contact_blocked', message: CONTACT_BLOCK_MESSAGE };
    }
    // 🤫 The database refused a whisper's SIDE (the people changed between the page and Send): plain words, never the
    // raw WHISPER_* code (#8071 ruling).
    const sideRefused = whisperSideRefusal(error.message, whisperSide);
    if (sideRefused) {
      console.error('[sendChatMessageCore] whisper side refused:', error.message);
      return { ok: false, code: 'whisper_refused', message: sideRefused };
    }
    // Never surface raw Postgres/PostgREST text to the client (constraint/RLS
    // internals). Log it server-side for observability; return friendly copy.
    console.error('[sendChatMessageCore] message insert failed:', error.message);
    return { ok: false, code: 'insert_failed', message: 'Couldn’t send your message. Please try again.' };
  }

  // vendor_first_reply_at — stamp the thread when the vendor sends their first
  // message. The DB trigger `stamp_vendor_first_reply` (migration 20270110320018)
  // does this atomically on every chat_messages INSERT where sender_role='vendor'
  // and the thread's vendor_first_reply_at IS NULL, so this application-level
  // path is defense-in-depth only. It is intentionally a best-effort UPDATE
  // that never blocks the send — if the column doesn't exist yet (pre-migration)
  // or the RLS policy denies the write, we log and continue.
  if (senderRole === 'vendor' && !thread.vendor_first_reply_at) {
    const adminForStamp = createAdminClient();
    const { error: stampErr } = await adminForStamp
      .from('chat_threads')
      .update({ vendor_first_reply_at: new Date().toISOString() })
      .eq('thread_id', thread.thread_id)
      .is('vendor_first_reply_at', null); // idempotent: only stamps first reply
    if (stampErr) {
      // Non-fatal — DB trigger covers this path. Log for observability.
      console.warn('[sendChatMessageCore] vendor_first_reply_at stamp skipped:', stampErr.message);
    }

    // The vendor's FIRST reply just landed — this is the exact moment
    // avg_response_minutes / response_rate_pct become (re)computable. Refresh
    // vendor_activity_stats off the request path (cron-free per the no-pollers
    // lock; after() runs post-response). Fire-and-forget: the wrapper swallows
    // its own errors so a stale stat never blocks the send.
    after(() => triggerVendorActivityRecompute(thread.vendor_profile_id));
  }

  // Vendor Auto-Reply Assistant (Phase 3b · NEXT_PUBLIC_VENDOR_AUTOREPLY_V1,
  // default OFF): a couple message may earn an instant AI front-desk reply when
  // THIS vendor opted in via vendor_bot_config. Runs off the request path via
  // after() and is fail-closed inside runVendorAutoReply — a bot failure can
  // never block, delay, or error the human message that just landed above.
  // LOOP-GUARD: only senderRole==='couple' schedules it; the bot's own posts
  // land as sender_role='vendor' via the service-role client (not through this
  // core), so neither the bot nor the vendor can ever re-trigger it.
  // 🔒 A private message never wakes it — the auto-reply answers the shared chat only.
  if (senderRole === 'couple' && !privateTo && vendorAutoReplyEnabled()) {
    after(() => runVendorAutoReply({ threadId: thread.thread_id, senderRole }));
  }

  // Notify the OTHER party. The couple side notifies the vendor user;
  // the vendor side notifies every couple member on the event. Use the
  // admin client so the lookup bypasses RLS without leaking auth scope.
  await notifyOtherParty({
    threadId: thread.thread_id,
    eventId: thread.event_id,
    vendorProfileId: thread.vendor_profile_id,
    senderRole,
    senderUserId: user.id,
    // Attachment-only messages have no text — give the notification a sensible
    // preview instead of an empty string. (A message that reaches this point has
    // already passed the contact filter, so trimmed is safe to preview.)
    body: trimmed || (voiceSeconds !== null ? `🎤 Voice note · ${voiceLength(voiceSeconds)}` : attachment ? '📎 Sent an attachment' : ''),
    isFirstMessage: isFirstMessage && !privateTo,
    whisper: whisperTo !== null,
    whisperSide,
    privateTo,
  });

  return { ok: true };
}
