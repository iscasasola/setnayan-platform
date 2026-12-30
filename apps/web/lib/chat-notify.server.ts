import 'server-only';

/**
 * WHO IS TOLD ABOUT A CHAT MESSAGE — the notice the sending code gives after it has checked and saved a message. It takes
 * the sender and the thread from that code, so it is a server step, never an action: a module marked `'use server'`
 * would let a browser call it with values of its own.
 */

import { createAdminClient } from '@/lib/supabase/admin';
import { readShopChatPeople, readThreadHostPeople } from './chat-shop-people.server';
import { chatNoticeSilentFor, readThreadMutes } from './chat-mutes';
import { chatNoticeRecipients } from './chat-shop-people';
import { emitNotification } from './notification-emit';
import { returningClientLine } from '@/lib/client-words';
import { readClientNoun } from '@/lib/client-words.server';
import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import { readCoupleWorkspaceRowId } from '@/lib/couple-chat-door.server';
import { coupleChatHref } from '@/lib/couple-chat-door';
import { CONFIRMED_VENDOR_STATUSES } from '@/lib/events';
import { eventHostHoldsFounderSeat } from '@/lib/entitlements';
import { FOUNDER_INQUIRY_NOTIFICATION_TITLE, FOUNDER_INQUIRY_NOTIFICATION_PREFIX } from '@/lib/founder-seats';
import { teamWhisperTitle } from '@/lib/chat-whisper';
import { ASKED_AGAIN_BODY, ASKED_AGAIN_TITLE } from '@/lib/withdrawn-ask';


export async function notifyOtherParty(args: {
  threadId: string;
  eventId: string;
  vendorProfileId: string;
  senderRole: 'couple' | 'vendor';
  senderUserId: string;
  body: string;
  /**
   * True when the message being sent is the first one in the thread. Only
   * fires for couple-to-vendor direction (a booking inquiry). Used to swap
   * the notification type from chat_message to vendor_inquiry_received.
   */
  isFirstMessage?: boolean;
  /** 🔒 A private message: ONLY these people are told (marked private); nobody else is notified or sees a placeholder. */
  privateTo?: string | readonly string[] | null;
  /** 🤫 The private line is a WHISPER to the co-hosts — its notice says so, with no lock (it is a whisper, not a vault). */
  whisper?: boolean;
  /** Which side the whisper is on (Unichat part E): the hosts' (with their coordinator) or the shop's own team. */
  whisperSide?: 'hosts' | 'team' | null;
}): Promise<void> {
  const admin = createAdminClient();

  // Look up labels for the notification title (event name vs. vendor name).
  const [eventRes, vendorRes] = await Promise.all([
    admin
      .from('events')
      .select('display_name')
      .eq('event_id', args.eventId)
      .maybeSingle(),
    admin
      .from('vendor_profiles')
      .select('business_name, user_id')
      .eq('vendor_profile_id', args.vendorProfileId)
      .maybeSingle(),
  ]);

  const eventName = eventRes.data?.display_name ?? 'your event';
  const vendorName = vendorRes.data?.business_name?.trim() || 'a supplier';
  const preview = args.body.slice(0, 140);
  // 🚪 A host's notice opens where their Messages list opens — the picked supplier on Chat (CHAT-07). Read once, and
  // only when a host is told.
  let coupleRowRead: Promise<string | null> | null = null;
  const coupleRow = () =>
    (coupleRowRead ??= readCoupleWorkspaceRowId(admin, { eventId: args.eventId, vendorProfileId: args.vendorProfileId, threadId: args.threadId }));

  if (args.privateTo) {
    // 👥 One or several (owner, 12 Nov) — each recipient told once, at their own door; nobody else.
    const recipients = typeof args.privateTo === 'string' ? [args.privateTo] : [...args.privateTo];
    // The shop's people (the owner, or a team member who may chat here) read the thread at the supplier's door; a host
    // at the event's.
    const [shopPeople, privateMutes] = await Promise.all([
      readShopChatPeople(admin, { vendorProfileId: args.vendorProfileId, eventId: args.eventId }).then((r) => r.userIds),
      readThreadMutes(admin, args.threadId),
    ]);
    for (const to of recipients) {
      const toShop = vendorRes.data?.user_id === to || shopPeople.includes(to);
      await emitNotification({
        userId: to,
        type: 'chat_message',
        title: args.whisper
          ? args.whisperSide === 'team'
            ? teamWhisperTitle(vendorName)
            : `Whisper · ${eventName}`
          : `🔒 Private message from ${args.senderRole === 'vendor' ? vendorName : eventName}`,
        body: preview,
        eventId: args.eventId,
        relatedUrl: toShop ? supplierChatHref(args.eventId, args.threadId) : coupleChatHref(args.eventId, await coupleRow(), args.threadId),
        silent: chatNoticeSilentFor(privateMutes, to),
      });
    }
    return;
  }

  // WHO is on each side of this conversation (chat gaps, 8 Nov): the shop's people who may chat here
  // (`readShopChatPeople`, the policy's own three branches) and the hosts IN this thread (`readThreadHostPeople`: its
  // live members + the event's coordinators). Read only AFTER the private branch above has returned.
  // 🔕 …and who muted this chat (Unichat "Mute this chat"): their bell row lands, their phone stays quiet.
  const [shop, hostSide, mutes] = await Promise.all([
    readShopChatPeople(admin, { vendorProfileId: args.vendorProfileId, eventId: args.eventId }),
    readThreadHostPeople(admin, { threadId: args.threadId, eventId: args.eventId }),
    readThreadMutes(admin, args.threadId),
  ]);
  const silent = (userId: string) => chatNoticeSilentFor(mutes, userId);
  const told = chatNoticeRecipients({
    senderRole: args.senderRole,
    senderUserId: args.senderUserId,
    shopOwnerUserId: vendorRes.data?.user_id ?? null,
    shopPeople: shop.userIds,
    threadMembers: hostSide.members,
    coordinators: hostSide.coordinators,
  });

  if (args.senderRole === 'couple') {
    // ── 1 · the shop. The OWNER's notice is exactly the one that shipped; the team members who may chat here get the
    // SAME words in the app only (📵 `chat_message_in_app`, never emailed — a first message is
    // `vendor_inquiry_received`, which is app-only already).
    let tellShop: (userId: string, toOwner: boolean) => Promise<void>;
    if (args.isFirstMessage) {
      // First couple-to-vendor message — fire vendor_inquiry_received with a
      // longer preview (200 chars per spec) and a more pointed title.
      // Returning-client enrichment (owner-locked 2026-06-12): when this
      // couple previously CONFIRMED-booked the vendor on a different event,
      // say so in the notification + email. Best-effort — a null lookup
      // (error or simply no prior booking) falls back to the plain copy.
      const priorLocked = await findPriorLockedEventName(
        admin,
        args.eventId,
        args.vendorProfileId,
      );
      // Founder-seat inquiry (owner-locked 2026-07-16): the vendor must get an
      // EXPLICIT signal that this is a founder of the app needing service —
      // and that accepting is token-free. Server-asserted (founder_seats
      // definer helper via the admin client), so it survives the
      // anonymization-until-accept pass below: the founder signal is the one
      // identity fact the owner WANTS revealed pre-accept. Takes precedence
      // over the returning-client copy when both apply.
      const founderSeat = await eventHostHoldsFounderSeat(admin, args.eventId);
      // Anonymization-until-accept (Glass PR-6b · spec 2026-07-15): a first
      // couple→vendor message is a PRE-accept inquiry, so the notification and
      // its email must NOT carry the couple's identity — the title drops
      // `eventName` (the event title, which contains the couple's names).
      //
      // ⚠ THIS COMMENT SAID "the email it triggers via emitNotification's
      // allowlist" FOR MONTHS. THERE IS NO SUCH EMAIL: `vendor_inquiry_received`
      // is a tray notice plus a push, and is NOT on the email allowlist (owner
      // 2026-10-11: "we manage without emails"; declared app-only in
      // lib/couple-supplier-notices.ts, and the guard fails if it is emailed).
      // `eventId` records which event the notice belongs to — the link below
      // is a supplier-side path the emitter cannot read one out of. The
      // couple's message TEXT is NOT
      // scrubbed (edge rule: they may sign their own message — that's their
      // choice). NOTE: the "returning client" enrichment (which names a PRIOR
      // event) is an owner-locked feature (2026-06-12) that deliberately tells
      // the vendor a repeat client is reaching out; it's preserved here and
      // flagged for owner reconciliation against this anonymization pass.
      const title = founderSeat
        ? FOUNDER_INQUIRY_NOTIFICATION_TITLE
        : priorLocked
          ? 'New booking inquiry — a returning client'
          : 'New booking inquiry';
      const body = founderSeat
        ? `${FOUNDER_INQUIRY_NOTIFICATION_PREFIX}${args.body.slice(0, 200)}`
        : priorLocked
          ? // 🔤 The event kind's own word (a debut is not "This couple" — owner, 17 Nov), via `returningClientLine`.
            `${returningClientLine(await readClientNoun(args.eventId, admin), priorLocked)} ${args.body.slice(0, 200)}`
          : args.body.slice(0, 200);
      tellShop = (userId) =>
        emitNotification({
          userId,
          type: 'vendor_inquiry_received',
          silent: silent(userId),
          title,
          body,
          // 🚪 The picked client on its Chat, where the ask is the top band (owner 11 Nov) — not the bare thread page.
          relatedUrl: supplierChatHref(args.eventId, args.threadId),
          eventId: args.eventId,
        });
    } else {
      tellShop = (userId, toOwner) =>
        toOwner
          ? emitNotification({
              userId,
              type: 'chat_message',
              silent: silent(userId),
              title: `New message from ${eventName}`,
              body: preview,
              relatedUrl: supplierChatHref(args.eventId, args.threadId),
            })
          : emitNotification({
              userId,
              type: 'chat_message_in_app',
              silent: silent(userId),
              title: `New message from ${eventName}`,
              body: preview,
              relatedUrl: supplierChatHref(args.eventId, args.threadId),
            });
    }
    if (told.shopOwner) await tellShop(told.shopOwner, true);
    for (const userId of told.shopTeam) await tellShop(userId, false);

    // ── 2 · the OTHER co-hosts in this thread (and the event's coordinators), in the app only. Named by the writer's
    // first name so a host knows which of them spoke.
    if (told.hostsInApp.length > 0) {
      const writer = await admin.from('users').select('first_name, display_name').eq('user_id', args.senderUserId).maybeSingle();
      const w = writer.data as { first_name?: string | null; display_name?: string | null } | null;
      const first = w?.first_name?.trim() || w?.display_name?.trim().split(/\s+/)[0] || (hostSide.coordinators.includes(args.senderUserId) ? 'The coordinator' : 'A co-host');
      for (const userId of told.hostsInApp) {
        await emitNotification({
          userId,
          type: 'chat_message_in_app',
          silent: silent(userId),
          title: `${first} wrote to ${vendorName}`,
          body: preview,
          eventId: args.eventId,
          relatedUrl: coupleChatHref(args.eventId, await coupleRow(), args.threadId),
        });
      }
    }
    return;
  }

  // sender is the shop — the hosts IN this conversation (as it shipped: a host who is not in this thread cannot open
  // it, so is no longer told), and the event's coordinators in the app only.
  for (const userId of told.hostsAsBefore) {
    await emitNotification({
      userId,
      type: 'chat_message',
      silent: silent(userId),
      title: `New message from ${vendorName}`,
      body: preview,
      eventId: args.eventId,
      relatedUrl: coupleChatHref(args.eventId, await coupleRow(), args.threadId),
    });
  }
  for (const userId of told.hostsInApp) {
    await emitNotification({
      userId,
      type: 'chat_message_in_app',
      silent: silent(userId),
      title: `New message from ${vendorName}`,
      body: preview,
      eventId: args.eventId,
      relatedUrl: coupleChatHref(args.eventId, await coupleRow(), args.threadId),
    });
  }
}


/**
 * Returning-client lookup for the inquiry-received notification (owner-locked
 * 2026-06-12: "when an inquiry from an old locked client, we want to notify
 * that this is coming from a client they previously locked"). Predicate =
 * prior CONFIRMED booking (event_vendors.status in CONFIRMED_VENDOR_STATUSES,
 * marketplace_vendor_id = this vendor) on a DIFFERENT event sharing a
 * couple-type event_members member with the inquiry's event — the same
 * (stricter) predicate as the inbox badge RPC (get_returning_client_flags),
 * but run with the admin client since this fires server-side at inquiry time
 * with no vendor session. Returns the most recent prior event's display_name,
 * or null on no match / any error (best-effort — never blocks the inquiry).
 */
async function findPriorLockedEventName(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
  vendorProfileId: string,
): Promise<string | null> {
  try {
    const { data: members } = await admin
      .from('event_members')
      .select('user_id')
      .eq('event_id', eventId)
      .eq('member_type', 'couple');
    const userIds = Array.from(
      new Set((members ?? []).map((m) => m.user_id).filter(Boolean)),
    );
    if (userIds.length === 0) return null;

    const { data: otherMemberships } = await admin
      .from('event_members')
      .select('event_id')
      .in('user_id', userIds)
      .eq('member_type', 'couple')
      .neq('event_id', eventId);
    const otherEventIds = Array.from(
      new Set((otherMemberships ?? []).map((m) => m.event_id).filter(Boolean)),
    );
    if (otherEventIds.length === 0) return null;

    const { data: booked } = await admin
      .from('event_vendors')
      .select('event_id')
      .eq('marketplace_vendor_id', vendorProfileId)
      .in('event_id', otherEventIds)
      .in('status', CONFIRMED_VENDOR_STATUSES as unknown as string[]);
    const bookedEventIds = Array.from(
      new Set((booked ?? []).map((b) => b.event_id).filter(Boolean)),
    );
    if (bookedEventIds.length === 0) return null;

    const { data: priorEvent } = await admin
      .from('events')
      .select('display_name')
      .in('event_id', bookedEventIds)
      .order('event_date', { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle();
    return priorEvent?.display_name?.trim() || null;
  } catch {
    // Best-effort enrichment only — never let it break inquiry delivery.
    return null;
  }
}

/**
 * THE HOSTS ASK AGAIN after taking a waiting inquiry back. The chat keeps its first message, so nothing new is posted there
 * and no message notice goes out: this one does, to the same people a first message reaches. In the app only, no email.
 */
export async function tellShopAskedAgain(args: { threadId: string; eventId: string; vendorProfileId: string; senderUserId: string }): Promise<void> {
  const admin = createAdminClient();
  const [people, mutes] = await Promise.all([
    readShopChatPeople(admin, { vendorProfileId: args.vendorProfileId, eventId: args.eventId }),
    readThreadMutes(admin, args.threadId),
  ]);
  const told = new Set([people.ownerUserId, ...people.userIds]);
  for (const userId of told) {
    if (!userId || userId === args.senderUserId) continue;
    await emitNotification({
      userId,
      type: 'vendor_inquiry_received',
      title: ASKED_AGAIN_TITLE,
      body: ASKED_AGAIN_BODY,
      eventId: args.eventId,
      relatedUrl: supplierChatHref(args.eventId, args.threadId),
      silent: chatNoticeSilentFor(mutes, userId),
      inAppOnly: true,
    });
  }
}
