import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { isAdminNotice } from '@/lib/admin/admin-notices-stay-in-the-app';
import { recordDelivery } from '@/lib/email-delivery.server';
import {
  ADMIN_EMAIL_FOOTER,
  renderBrandedEmail,
  type BrandedEmailSection,
} from '@/lib/email-template';
import { isAnyPushConfigured, sendPushForNotice } from '@/lib/push-send.server';
import { pushDecision } from '@/lib/push-levels';
import { pushRsvpReply } from '@/lib/rsvp-push.server';
import { isPlaceholderEmail } from '@/lib/anon-onboarding';
import type { NotificationType } from '@/lib/notifications';
import { notificationEmailReason } from '@/lib/notification-email-reason';
import { eventIdFromRelatedUrl } from '@/lib/notification-event-id';
import { coupleSupplierEventSections } from '@/lib/couple-supplier-notices';
import { logQueryError } from '@/lib/supabase/error-detect';
import { REPLAY_GROUP_WINDOW_MS, alreadyRangForReplay, offlineReplayNow } from '@/lib/supplier-offline/replay-notices';
import { routes } from '@/lib/routes';

// 📱 WHICH NOTICE REACHES A PHONE, AND WHEN, IS NOT DECIDED HERE: every type has one
// level in lib/push-levels.ts (owner 2026-10-31, "Yes, add them" — Urgent · Normal ·
// Low + quiet hours), and `pushDecision` below is the one gate. Mentions further
// down of why a type "does not buzz" are that type's reason for being Low.

// ---------------------------------------------------------------------------
// EMAIL allowlist (Notification Foundation · Phase A · 2026-06-19).
//
// THE BUG this fixes: previously emitNotification() emailed the recipient on
// EVERY notification type whenever RESEND_API_KEY was set, using one generic
// untemplated plaintext body. Couples + vendors got a spammy email for every
// in-app signal (kwento flash counts, informational badges, etc.). 0028 only
// ever specified email for the transactional set.
//
// Email fires ONLY for types in here.
// Everything else stays in-app/push-only (NO email). Gating to an allowlist
// can only REDUCE sends — it never emails a type that wasn't already being
// emailed — so this is a backward-safe, additive-direction change.
//
// Membership = the 0028 transactional templates + the clearly-transactional
// money/booking/account events, restricted to types that exist in the union
// today. Deliberately EXCLUDED because no such notification type exists in the
// code (they're sent via other paths or aren't emitted at all): a standalone
// `payment_instructions` type (instructions go out via the checkout email
// path, not emitNotification) and `wedding_day_reminder` (day-of mode 0031 is
// cron-free and emits no notification). "new vendor message" IS `chat_message`
// (a phone notice is lib/push-levels.ts). The two NEW Phase-A types listed here
// (vendor_status_change, dispute_resolved) are transactional and belong on the
// allowlist now even though Phase A doesn't yet emit them — Phase B wires the
// emit sites.
const EMAIL_ENABLED_TYPES: ReadonlySet<NotificationType> = new Set([
  // Payments + orders (0028 transactional core).
  'order_quoted',
  'order_paid',
  // Admin-side, and the reason this list exists: without it the alert is a tray
  // badge only, so "you have been paid" reaches nobody who is not already
  // looking at the console. This type covers BOTH the order submission and the
  // payment-proof notification.
  'order_awaiting_reconciliation',
  'payment_matched',
  'payment_rejected',
  // An order the buyer no longer has any way to see MUST reach them off-app —
  // its event is gone, so there is no screen left to notice a tray badge on.
  'order_cancelled',
  'payment_resubmit_requested',
  'payment_refunded',
  /*
    🔑 THE NOTIFICATION AND THE ALLOWLIST ARE TWO HALVES OF ONE MECHANISM;
    HAVING ONE IS INDISTINGUISHABLE FROM HAVING NEITHER. The couple are at their
    own reception when their guests' shared Papic pot runs dry — a tray badge
    reaches nobody who is not already at a console, which is precisely nobody
    here. The guests being refused cannot fix it and will not raise it.
    Transactional (it is their money and their celebration), so deliberately NOT
    in MARKETING_GATED_EMAIL_TYPES below — that set suppresses unless
    `marketing_opt_in` is TRUE, a NOT NULL DEFAULT FALSE column, and it has
    silenced a money notice for everybody once already.
  */
  'papic_pool_spent',
  // Account + security.
  'security_alert',
  'vendor_status_change',
  // Bookings + vendor relationship.
  // ⛔ `rsvp_received` WAS HERE until 2026-10-31 — the owner asked what an email
  // per RSVP costs us, and moved it to the phone (lib/push-levels.ts). Do not put it back without his word.
  'inquiry_accepted',
  'booking_confirmed',
  'review_received',
  // 🏅 Owner 2026-11-15 (DECISION_LOG "SUPPLIER BADGES, SEALS AND REWARDS"): "a new badge_earned
  // notification/email via emitNotification" — his word for this email.
  'badge_earned',
  // Disputes.
  'dispute_filed',
  'dispute_resolved',
  // New vendor/couple message (the canonical "new_vendor_message").
  'chat_message',
  /*
    A SHOP HAS KEPT A DATE FOR THIS COUPLE — email, not just the tray.
    The three "a slot opened" waitlist paths already email every couple waiting
    on a date; this is the ONE waitlist event that told nobody, and it is the
    time-critical half: `max_waitlist_acceptances` lets the shop pick somebody
    else, so a couple who never hears loses a date that was being held for them.
    Transactional, so deliberately NOT in MARKETING_GATED_EMAIL_TYPES.
  */
  'waitlist_picked',
  /*
    THE SHOP IS ABOUT TO LOSE MONEY IT ALREADY PAID FOR, AND THE WHOLE POINT IS
    TO REACH SOMEBODY WHO IS NOT IN THE APP. A shop drifting toward a lapse is
    by definition one that is not opening its dashboard, so an in-app-only
    notice would land for exactly the suppliers who do not need it.

    ⚠ Transactional — their own balance, their own money — so deliberately NOT
    in MARKETING_GATED_EMAIL_TYPES. That set suppresses unless
    `users.marketing_opt_in = TRUE`, which is NOT NULL DEFAULT FALSE, and
    putting a transactional type in it silenced all six lock_request_* types for
    every user (see the note on that set). `credit-warning-emails.test.ts`
    asserts NON-membership for exactly that reason.
  */
  'vendor_credit_expiring',
  /*
    🎁 A SETNAYAN PLAN GIFT ENDS IN 7 DAYS / 1 DAY. OWNER'S WORD, 14 Nov 2026 (DECISION_LOG "A GIFTED SUPPLIER PLAN
    SAYS 'ENDS SOON' 7 DAYS BEFORE AND AGAIN 1 DAY BEFORE": "an in-app notice + email 7 days before … and again 1
    day before"). Transactional — the shop's own plan — so NOT marketing-gated. Two per gift, ever.
  */
  'vendor_plan_gift_ending',
  // Payment lifecycle (Phase 2 PR-B, 2026-06-20). The transactional money
  // signals the couple should get an email for: their payment plan is ready
  // (info_sent), a payment was confirmed by the vendor, and the plan cleared.
  // payment_logged is deliberately EXCLUDED — it is the vendor-facing "couple
  // logged a payment" notice and stays in the app. (The original note called
  // it the "in-app/push register"; it was never on the push list either.)
  'payment_info_sent',
  'payment_confirmed',
  'payment_cleared',
  // Vendor lifecycle Phase 3→4 spine (2026-06-20). The couple confirming a
  // vendor's service is a transactional close-of-booking signal that also
  // invites the vendor to add a moment to the couple's editorial — worth an
  // email (same booking-relationship register as booking_confirmed / review_received).
  'completion_accepted',
  // Vendor → couple suggestion (Phase 3b delivery polish, 2026-06-30). A 1:1
  // vendor suggesting a buyable Studio add-on is high-signal + actionable — the
  // couple should hear about it even when they're not in the app. (Sibling
  // mood_board_share stays in-app-only; this earns email because it's a
  // paid-service nudge the couple acts on, not an informational fan-out.)
  'vendor_feature_suggested',
  // Setnayan AI guard delivery (2026-07-09,
  // Setnayan_AI_Realtime_Notifications_2026-07-02 § 4.1): "payment due soon
  // (GRD-01) → email" is the ONE guard the spec puts on the email channel — a
  // missed vendor payment is the highest-stakes thing the Guard watches, and
  // the couple may not be in the app when the window opens. ai_guard_alert
  // (GRD-02 statutory / GRD-05 over-budget) is deliberately NOT here: per the
  // spec's restraint rules everything non-payment stays in-app + weekly digest.
  // Neither AI type buzzed when this was written — the push-worthy guards
  // (GRD-09/10 booked-out, GRD-03 price change) have no data source yet
  // (availability/price-change log = the MI spec's net-new table).
  'ai_payment_due',
  // Appointment confirmed (2026-07-11, Relationship Workspace + Appointments · PR
  // 12 follow-ups). When either side confirms a proposed meeting, the OTHER party
  // gets a "You're confirmed for {meeting} on {date}" email — a transactional
  // booking signal (same register as booking_confirmed / rsvp_received) worth
  // reaching them outside the app. Branded HTML + plaintext via the shared
  // renderer below. A scheduled T-minus reminder is a further follow-up.
  'appointment_reminder',
  // Creator audience layer (2026-07-16). A followed account published a new
  // chapter → their followers hear about it. UNLIKE every other allowlisted
  // type this one is an ENGAGEMENT signal, not transactional, so its email is
  // additionally gated on marketing consent (MARKETING_GATED_EMAIL_TYPES below)
  // — the in-app notification always lands; the email only reaches followers who
  // opted into marketing (RA 10173).
  'new_chapter_from_followed',
  // PR-H lock handshake (2026-07-27). ALL SIX are transactional and all six
  // must reach a person who is not in the app:
  //   · received/nudge → the SUPPLIER, who has 48 hours to answer and may never
  //     open the dashboard. An in-app-only nudge reaches exactly the suppliers
  //     who do not need it, which is the whole reason the owner ordered it.
  //   · agreed/declined/expired → the COUPLE, who is waiting on an answer they
  //     cannot get any other way. There is no SMS in V1, so email plus one card
  //     is the entire channel.
  //   · withdrawn → the SUPPLIER again, and for the same reason as received:
  //     they set a date aside for this and are owed the fact that they no
  //     longer need to.
  // A 7-day fuse is not Urgent: Normal in lib/push-levels.ts, held in quiet hours.
  'lock_request_received',
  'lock_request_nudge',
  'lock_request_agreed',
  'lock_request_declined',
  'lock_request_expired',
  // slice B · the SIXTH. → the SUPPLIER, who was holding a hard-single slot on
  // the strength of the ask. A card that simply vanishes from their Overview
  // cannot tell them whether they lost the work or the app broke.
  'lock_request_withdrawn',
  /*
    The deletion handshake (owner 2026-08-21). All four are transactional and
    must reach somebody who is not in the app — the supplier is holding a
    couple's celebration in place by not answering, and the couple cannot
    proceed until they do. Deliberately NOT added to MARKETING_GATED_EMAIL_TYPES:
    that is the mistake which silenced all six lock_request types for every user
    (fixed the same day), and `transactional-email-is-not-marketing.test.ts`
    fails if a deletion_request_* type ever lands there.
  */
  'deletion_request_received',
  'deletion_request_nudge',
  'deletion_request_agreed',
  'deletion_request_declined',
  /*
    Our answer to a couple who asked us to remove a celebration. Transactional
    by any reading — they asked a question about their own money and are waiting
    on it — and it must reach somebody who is not in the app, because the whole
    point of the request is that they could not do the thing themselves.
    Deliberately NOT marketing-gated, same as the four above.
  */
  'event_deletion_answered',
  /*
    MB12 · the per-part design handshake (2026-09-04). All five are
    transactional and all five must reach somebody who is not in the app:

      · part_finalization_requested / part_reopen_requested → the SUPPLIER, who
        has 48 hours to answer. A supplier who is not opening the dashboard is
        exactly who these exist for, so an in-app-only badge reaches precisely
        the people who do not need it.
      · part_finalization_agreed / part_finalization_declined /
        part_reopen_answered → the COUPLE, who asked a question about their own
        design and cannot get the answer any other way. There is no SMS in V1.

    🔑 THE NOTIFICATION AND THIS LINE ARE TWO HALVES OF ONE MECHANISM. Shipping
    the emit without the allowlist entry is indistinguishable from shipping
    neither — that is the lesson the six lock_request_* types cost, and
    `part-finalization-notifications.test.ts` fails if any of these five drops
    off this set or lands in MARKETING_GATED_EMAIL_TYPES below.

    ⚠ Low in lib/push-levels.ts: a 48-hour fuse on a design detail is not a buzz.
    ⚠ Deliberately NOT in MARKETING_GATED_EMAIL_TYPES: that set suppresses
    unless users.marketing_opt_in = TRUE, which is NOT NULL DEFAULT FALSE — the
    mistake that silenced all six lock_request_* types for every user.
  */
  'part_finalization_requested',
  'part_finalization_agreed',
  'part_finalization_declined',
  'part_reopen_requested',
  'part_reopen_answered',
  /*
    TD-1 · a guest's takedown reached the SUPPLIER's copy (2026-09-14).

    🔑 THIS IS THE HALF THAT MAKES THE NOTICE A MECHANISM. A supplier working a
    wedding floor is the definition of somebody not looking at the console, and
    the thing being reported is a photograph DISAPPEARING from their own
    workspace. In-app only, the supplier's first evidence of a takedown is a
    missing tile — which is precisely the "renders identically to emptiness"
    failure this lane keeps paying for. Having the emit without this line is
    indistinguishable from having neither.

    ⚠ Deliberately NOT in MARKETING_GATED_EMAIL_TYPES below: transactional (it
    is about the supplier's own work, and a statutory right was exercised), and
    that set suppresses unless users.marketing_opt_in = TRUE — the mistake that
    silenced all six lock_request_* types for every user.
    ⚠ Low in lib/push-levels.ts: the photo is already down; a buzz would add
    nothing but alarm.
  */
  'guest_takedown_honored',
  /*
    MB16 · a granted vendor or coordinator changed a colour (2026-09-04).

    🔑 THIS ONE IS LOAD-BEARING IN A WAY THE OTHERS ARE NOT. Every other
    handshake on this list has a screen the person is already waiting in front
    of. This mechanism deliberately has NO per-change approval — the couple
    grants standing access once and the holder edits freely — so the ONLY thing
    that tells the couple their colours moved is this notification. An in-app
    badge reaches a couple who happens to open the dashboard; a couple who does
    not simply never learns, and "somebody changed my wedding colours" is not a
    thing to find out on the day.

    ⚠ Deliberately NOT in MARKETING_GATED_EMAIL_TYPES below: that set suppresses
    unless users.marketing_opt_in = TRUE, which is NOT NULL DEFAULT FALSE — the
    mistake that silenced all six lock_request_* types for every user.
    ⚠ Low in lib/push-levels.ts: a colour is not a buzz.
    `colour-change-notifications.test.ts` fails if it drops off this set, lands
    in the gated one, or stops being emitted.
  */
  'colour_changed_in_lane',
  /*
    THE FREE-5 RECEIPT (owner 2026-09-20: *"yes, add the email receipt for
    waived bookings."*).

    🔑 THE EVENT IT REPORTS MAKES NO OTHER MARK ANYWHERE. A billable booking fee
    mints an `orders` row, a `payments` row, an /admin/payments queue entry and a
    bill on three supplier surfaces. A WAIVED one writes a `booking_fee_charges`
    row and stops — `collectBookingFeeAtLock` returns 'free' before the order
    insert. So this notice plus #5737's in-app rows are the ENTIRE trace a shop
    has that Setnayan waived their fee, and the in-app half reaches only a shop
    already at a console.

    ⚠ It is a RECEIPT: it names the amount that was waived and says nothing is
    owed. It is NOT `order_quoted` — that type means "you have an order to pay",
    and aiming it here would email a supplier a fee they do not owe, which is
    worse than the silence it replaces.
    ⚠ Deliberately NOT in MARKETING_GATED_EMAIL_TYPES below: it is about the
    supplier's own money and their own booking. That set suppresses unless
    users.marketing_opt_in = TRUE, a NOT NULL DEFAULT FALSE column — the mistake
    that silenced all six lock_request_* types for every user.
    ⚠ Low in lib/push-levels.ts: nothing here is time-critical and there is
    nothing to act on.
    `the-waived-fee-sends-a-receipt.test.ts` fails if it drops off this set,
    lands in the gated one, or stops being emitted.
  */
  'booking_fee_waived',
  /*
    🗓 THE CLASHING-DATE FLOW (owner 2026-10-01 "A CLASHING DATE GOES TO THE
    SUPPLIER IN CONFLICT"; Q8 2026-10-02) — `lib/date-change.server.ts`.

    🔑 THE NOTIFICATION AND THIS LINE ARE TWO HALVES OF ONE MECHANISM. The
    supplier has THREE DAYS to answer before the couple may release their
    booking; a supplier who is not opening the dashboard is exactly who an
    in-app badge never reaches. The couple waits on each answer to move their
    own date; a withdrawn ask removes a card the supplier may be about to
    press; and a date that moved is a booking that moved.
    `the-date-change-reaches-the-supplier.test.ts` fails if any of the four
    drops off this set or lands in MARKETING_GATED_EMAIL_TYPES below.

    ⚠ Deliberately NOT in MARKETING_GATED_EMAIL_TYPES: that set suppresses
    unless users.marketing_opt_in = TRUE (NOT NULL DEFAULT FALSE) — the mistake
    that silenced all six lock_request_* types for every user.
  */
  'date_change_requested',
  'date_change_answered',
  'date_change_closed',
  'date_moved',
  /*
    📅 A SUPPLIER'S SCHEDULE REQUEST (owner 2026-10-03, "SUPPLIERS WRITE THEIR
    OWN PART OF THE SCHEDULE"): add / change / remove, waiting on a yes from the
    couple or a coordinator holding The Day = Edit. Nothing reaches the schedule
    until one of them answers, so a request that reaches nobody away from the
    console simply waits forever. 🔑 The notification and this line are two
    halves of one mechanism. Transactional — deliberately NOT in
    MARKETING_GATED_EMAIL_TYPES below. `a-schedule-request-reaches-the-coordinator.test.ts`
    fails if it drops off this set or lands in the gated one.
  */
  'schedule_change_requested',
  /*
    ⛔ NO NEW EMAILS (owner 2026-10-11: "i thought we can manage without
    emails?"). Eight couple ↔ supplier notices were added to this list on
    2026-10-10 and taken back OFF it the next day: the first inquiry, a declined
    inquiry, a cancelled booking, a logged payment, a payment ask, a guest-count
    charge, "your supplier joined", and the delivery confirmation. They are
    tray notices (the first inquiry also keeps the push it always had). Emails
    cost money and the direction is fewer, not more — DECISION_LOG 2026-09-29
    "NO EMAIL TO GUESTS", 2026-10-02 "yes stop emails".

    🔒 THIS LIST IS FROZEN at what main sent on 2026-10-10.
    `the-email-allowlist-is-frozen.test.ts` fails if a type is added or
    removed; `couple-supplier-notices-reach-email.test.ts` fails if a notice
    declared app-only is emailed.
  */
]);

// Consent gate for the ENGAGEMENT (non-transactional) subset of the email
// allowlist. V1's rule is "transactional emails send regardless of marketing
// preference" — but a "someone you follow posted" email is marketing-adjacent,
// so it additionally requires users.marketing_opt_in = TRUE. Membership here can
// only SUPPRESS a send (an opted-out follower still gets the in-app notification),
// never widen one.
const MARKETING_GATED_EMAIL_TYPES: ReadonlySet<NotificationType> = new Set([
  'new_chapter_from_followed',
  /*
    🚨 THE SIX `lock_request_*` TYPES WERE IN HERE, AND IT SUPPRESSED EVERY ONE
    OF THEM FOR EVERY USER.

    They are in `EMAIL_ENABLED_TYPES` above with a long comment arguing that all
    six are TRANSACTIONAL and must reach somebody who is not in the app. That
    same comment was pasted in HERE — into the set whose only effect is to
    SUPPRESS the send unless `users.marketing_opt_in = TRUE`. The column is
    `NOT NULL DEFAULT FALSE`, and production carries 9 users with 0 opted in, so
    the suppression was total: a supplier with seven days to answer a booking
    request was never emailed, and the couple waiting on that answer never heard
    either.

    🔑 THE GATE'S OWN COMMENT ASSERTED THE OPPOSITE — "Transactional types are
    unaffected (they're not in the gated set)" — while six transactional types
    sat in it. A sentence is not a mechanism.

    🔑 AND THE TEST COULD NOT SEE IT. `lock-request-notifications.test.ts`
    asserts membership of the EMAIL set and never looks at this one, so both
    halves agreed with each other and the suite stayed green. Two lists, one
    checked.

    Membership here means "marketing-adjacent, needs consent". A booking request
    is not marketing. Only genuinely engagement-shaped types belong.
  */
]);

export type EmitNotificationArgs = {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  relatedUrl?: string | null;
  /**
   * The wedding this notice is about. Almost never needed: when omitted it is
   * DERIVED from `relatedUrl`, which nearly every event-scoped call site
   * already builds. Pass it explicitly only when a notice belongs to an event
   * whose id is not in its own link.
   *
   * Passing `null` means the same as omitting it — a non-event link derives to
   * null anyway.
   */
  eventId?: string | null;
  /**
   * A richer EMAIL than the one-paragraph default — used by the admin payment
   * alerts (owner 2026-09-30: *"identify also the name of the host, event type,
   * event name, and the services availed"*). Everything here affects the email
   * only; the in-app row still stores `title` / `body` / `relatedUrl`. The
   * SUBJECT is still `title` (the-notice-follows-the-payer.test.ts holds that),
   * so the alert puts the host and event into the title itself.
   */
  email?: NotificationEmailParts;
  /**
   * 📥 Written FOR the admins (an admin fan-out). Set by `emitAdminNotice` — never by hand. Such a notice lands in the
   * bell and on the phone and is never emailed (owner 2026-11-15, `lib/admin/admin-notices-stay-in-the-app.ts`).
   */
  adminNotice?: boolean;
  /**
   * 🔕 The bell row lands; the PHONE notice does not. Set only by the chat notice sender for a person who muted that
   * chat (`chatNoticeSilentFor`, lib/chat-mutes.ts — Unichat "Mute this chat", controller ruling 21 Nov 2026). The row
   * still counts as unread, so the chat's counts stay true.
   */
  silent?: boolean;
  /**
   * The bell row and the phone notice, and no email even when the type has one (owner 10/11 Oct 2026: new notices stay in
   * the app). For somebody who newly hears a notice its first reader already gets by email. Nothing is written to the
   * delivery log: nothing was owed.
   */
  inAppOnly?: boolean;
  /** Called once the bell row is written — for a sender that must know whether its notice landed (`lib/ghosting.ts`). */
  onRow?: () => void;
};

export type NotificationEmailParts = {
  /** Replaces the single `body` paragraph in the HTML half. */
  paragraphs?: string[];
  /** Labelled facts under the paragraphs (host, event, lines, payment). */
  sections?: BrandedEmailSection[];
  /** Button label. Defaults to "Open Setnayan". */
  ctaLabel?: string;
  /** 'admin' = the admin brand line + "because you're a Setnayan admin". */
  audience?: 'admin';
};

/**
 * Server-only helper that drops a row into public.notifications via the
 * service-role client. Called from server actions immediately after the
 * underlying state change (chat insert, order update, payment decision).
 *
 * Also fires an email to the recipient via Resend when RESEND_API_KEY is
 * configured (and the user's marketing_opt_in flag isn't disqualifying —
 * V1 sends transactional regardless of marketing preference).
 *
 * Designed to fail soft: a failed notification or email never rolls back
 * the primary action. We log and continue.
 */
/**
 * 📥 A notice FOR an admin — every admin fan-out (the `is_internal / is_team_member / admin` read) sends through this.
 * It lands in the bell and on the phone; it is never emailed (owner 2026-11-15, "1 email a day. not every
 * notification" — the morning digest is that one). Guarded by `lib/admin-notices-stay-in-the-app.test.ts`.
 */
export async function emitAdminNotice(args: Omit<EmitNotificationArgs, 'adminNotice'>): Promise<void> {
  return emitNotification({ ...args, adminNotice: true });
}

/** Inside an offline replay: is this person already holding this notice unread? A refused read says no (ring). */
async function replayNoticeStanding(userId: string, type: NotificationType, relatedUrl: string | null): Promise<boolean> {
  try {
    const base = createAdminClient()
      .from('notifications')
      .select('created_at')
      .eq('user_id', userId)
      .eq('type', type)
      .is('read_at', null)
      .gte('created_at', new Date(Date.now() - REPLAY_GROUP_WINDOW_MS).toISOString());
    const { data, error } = await (relatedUrl === null ? base.is('related_url', null) : base.eq('related_url', relatedUrl)).limit(5);
    if (error) {
      console.error('[supabase-error] lib/notification-emit.ts · replay group read', error.message);
      return false;
    }
    return alreadyRangForReplay((data ?? []).map((r) => (r as { created_at: string }).created_at));
  } catch {
    return false;
  }
}

export async function emitNotification(args: EmitNotificationArgs): Promise<void> {
  const { userId, type, title, body = null, relatedUrl = null } = args;
  // Which wedding is this about? Derived from the link unless the caller said.
  // The rule is pure and unit-tested in `notification-event-id.ts` — this module
  // is `server-only`, so a test cannot reach in here to check it.
  const eventId = args.eventId ?? eventIdFromRelatedUrl(relatedUrl);
  // 📶 A PHONE CATCHING UP RINGS EACH PERSON ONCE (controller review #2 item 16, `lib/supplier-offline/replay-notices.ts`):
  // inside an offline replay only, a notice this person already holds unread — same kind, same place, last 30 minutes —
  // is not sent again (no second bell row, email or phone notice). Fails toward ringing.
  if (offlineReplayNow() && (await replayNoticeStanding(userId, type, relatedUrl))) return;
  try {
    const admin = createAdminClient();
    // ONE shape, always carrying `event_id` (nullable in the schema). A
    // conditional spread would hand `.insert()` a UNION of two object types,
    // which supabase-js's `RejectExcessProperties` infers from the first member
    // and then rejects — the column is fine; the union is what does not compile.
    const row: {
      user_id: string;
      type: NotificationType;
      title: string;
      body: string | null;
      related_url: string | null;
      event_id: string | null;
    } = {
      user_id: userId,
      type,
      title: title.slice(0, 160),
      body,
      related_url: relatedUrl,
      event_id: eventId,
    };
    const { error } = await admin.from('notifications').insert(row);
    if (!error) args.onRow?.();
    if (error) {
      // 🔑 A DERIVED EVENT ID MUST NEVER COST SOMEBODY THEIR NOTIFICATION.
      // `event_id` is a foreign key, and the id here is only whatever the link
      // said — so a notice about an event that has since been deleted (or a
      // hand-built link with a stale uuid) would be REJECTED, and this
      // function's fail-soft contract would turn that into silence. The user
      // would simply never be told. So: retry once without the column. The
      // notice is the product; the column is bookkeeping.
      if (eventId) {
        const { error: retryError } = await admin
          .from('notifications')
          .insert({ ...row, event_id: null });
        if (retryError) {
          console.error('[notifications] emit failed:', retryError.message);
        } else {
          args.onRow?.();
          console.warn(
            `[notifications] emit kept the notice but dropped event_id=${eventId}: ${error.message}`,
          );
        }
      } else {
        console.error('[notifications] emit failed:', error.message);
      }
    }
  } catch (e) {
    console.error('[notifications] emit threw:', e);
  }

  // Send email ONLY for allowlisted transactional types — fire-and-forget;
  // failures here never affect the in-app notification that already landed. The
  // allowlist is the critical fix: it stops the prior behavior of emailing the
  // recipient on EVERY type.
  //
  // 🔑 AN EMAIL THAT WAS NOT SENT MUST NOT LOOK LIKE ONE THAT WAS (2026-10-10).
  // This used to be `(await isEmailConfigured()) && …has(type)`: with no Resend
  // key the whole block was skipped, nothing was written anywhere, and a
  // supplier who was never emailed about a booking looked exactly like one who
  // was. `sendEmail` already records `not_configured` in `email_deliveries`
  // (the log /admin reads) — the pre-check was the only thing stopping it from
  // being reached. So the type alone decides, and every way this block can end
  // without a send now writes a row saying why.
  // 📥 ADMIN NOTICES STAY IN THE APP (owner 2026-11-15: "1 email a day. not every notification"): a per-event notice
  // written for the admins is never emailed — the bell row above and the phone notice below carry it; the morning
  // digest is the admin's one email a day. Withheld by ruling, not a failure, so no delivery row is written
  // (a row per admin per notice would flood the very log the console reads).
  // 🔕 `inAppOnly` is withheld the same way: a new reader of a notice that is already emailed to its first one.
  if (EMAIL_ENABLED_TYPES.has(type) && !isAdminNotice(args) && args.inAppOnly !== true) {
    await sendNoticeEmail({ userId, type, title, body, relatedUrl, eventId, email: args.email });
  }

  // `args` carries `silent` (a muted chat) through; the defaults above are the ones the bell row got.
  await pushForBellRow({ ...args, body, relatedUrl, eventId });
}

/**
 * THE PHONE TWIN OF A BELL ROW ALREADY WRITTEN — the one push gate. `emitNotification` above calls it after its own
 * insert; a SQL RPC that writes its bell rows itself in one transaction (`guest_send_day_message`, migration
 * 20271382547823: a guest has no account, so the row is written by the RPC) hands its rows here, so the phone notice
 * still asks the level and still goes through the one template. Never throws: a push failure never affects the row.
 */
export async function pushForBellRow(args: {
  userId: string;
  type: NotificationType;
  title: string;
  body: string | null;
  relatedUrl: string | null;
  eventId: string | null;
  silent?: boolean;
}): Promise<void> {
  const { userId, type, title, body, relatedUrl, eventId } = args;
  // The phone notice: its level decides (lib/push-levels.ts) and the ONE template
  // writes it (lib/push-message.ts). A held notice is not lost — its bell row just
  // landed, and the 7 am release or the evening summary reads it
  // (lib/push-schedule.server.ts). A push failure never affects the bell row or
  // the email that already landed.
  // 🛡 The level check sits INSIDE the try too (9 Dec 2026): this runs after a row is written, so nothing here may
  // throw to the caller — a guest's message answered 500 after it landed would be sent again on their retry.
  try {
    if (isAnyPushConfigured() && pushDecision(type, Date.now()) === 'send') {
      // 🔕 A muted chat (lib/chat-mutes.ts): the bell row above has landed; the phone stays quiet.
      if (args.silent === true) return;
      // A reply counts the host's unread replies for its event and replaces the
      // last one on the lock screen; everything else is the bell row's twin.
      if (type === 'rsvp_received' && eventId) {
        await pushRsvpReply(userId, eventId);
      } else {
        await sendPushForNotice({ userId, type, title, body, relatedUrl, eventId });
      }
    }
  } catch (e) {
    console.error('[notifications] push-on-emit failed:', e);
  }
}

/**
 * 📧 THE ONE WAY A NOTICE BECOMES AN EMAIL — the recipient read, the consent gate, the placeholder-address skip, the
 * branded template, the type's own reason line and the delivery log. `emitNotification` calls it for an allowlisted
 * type; `/api/notify` calls it for a bell row the DATABASE wrote and asked to be emailed (Articles "Email me too",
 * `article_reply_tells`). The caller decides THAT it is emailed; this decides nothing else.
 */
export async function sendNoticeEmail(args: {
  userId: string;
  type: NotificationType;
  title: string;
  body: string | null;
  relatedUrl: string | null;
  eventId: string | null;
  email?: NotificationEmailParts;
}): Promise<void> {
  const { userId, type, title, body, relatedUrl, eventId } = args;
  try {
    const admin = createAdminClient();
    const { data: recipient, error: recipientError } = await admin
      .from('users')
      .select('email, marketing_opt_in')
      .eq('user_id', userId)
      .maybeSingle();
    if (recipientError) {
      // A refused read is NOT "this person has no email". Said in the log.
      await recordDelivery({
        to: '',
        subject: title,
        kind: type,
        outcome: 'send_failed',
        error: `not sent — the recipient could not be read: ${recipientError.message}`,
      });
    } else if (!recipient?.email) {
      await recordDelivery({
        to: '',
        subject: title,
        kind: type,
        outcome: 'send_failed',
        error: 'not sent — the recipient has no email address on their account',
      });
    }
    // Engagement (non-transactional) types additionally require marketing
    // consent. Transactional types are unaffected (they're not in the gated
    // set). The in-app notification already landed above regardless; this only
    // suppresses the EMAIL for opted-out followers (Web Push below is
    // untouched — this type isn't push-enabled anyway).
    const marketingConsentOk =
      !MARKETING_GATED_EMAIL_TYPES.has(type) ||
      recipient?.marketing_opt_in === true;
    // Anon-draft: skip the send when the recipient is still anonymous — their
    // address is the non-routable placeholder (anon+<uuid>@anon.setnayan.local)
    // and Resend would bounce. The in-app notification row already landed
    // above, so they see it the moment they secure their account (same uid).
    if (
      marketingConsentOk &&
      recipient?.email &&
      !isPlaceholderEmail(recipient.email)
    ) {
      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL ??
        'https://setnayan-platform-web.vercel.app';
      const link = relatedUrl ? `${appUrl}${relatedUrl}` : appUrl;
      // A couple ↔ supplier notice says WHICH event and WHEN under its
      // sentence (lib/couple-supplier-notices.ts decides per type — a first
      // inquiry gets the date and never the name). A caller that built its
      // own email parts keeps them untouched.
      const mail =
        args.email ?? (await coupleSupplierEventParts(admin, type, eventId));
      const isAdminMail = mail?.audience === 'admin';
      const ctaLabel = mail?.ctaLabel ?? 'Open Setnayan';
      const paragraphs = mail?.paragraphs ?? (body ? [body] : []);
      // The plain-text half carries the SAME facts as the HTML half — a
      // client that drops HTML must not lose the host, the event or the bill.
      const sectionLines = (mail?.sections ?? []).flatMap((sec) =>
        sec.rows.length === 0
          ? []
          : [
              '',
              ...(sec.title ? [sec.title.toUpperCase()] : []),
              ...sec.rows.map((r) => `${r.label}: ${r.value}`),
            ],
      );
      const text = [
        title,
        '',
        ...(mail?.paragraphs ? mail.paragraphs : [body ?? '']),
        ...sectionLines,
        '',
        `${ctaLabel}: ${link}`,
        '',
        '—',
        ...(isAdminMail
          ? [ADMIN_EMAIL_FOOTER]
          : [
              // The type's OWN reason — never another mail's (lib/notification-email-reason.ts).
              notificationEmailReason(type),
              `Manage notifications: ${appUrl}${routes.dashboard.profile.index()}`,
            ]),
      ]
        .filter((line) => line !== null && line !== undefined)
        .join('\n');

      // Branded multipart: HTML-capable clients render the Setnayan-styled
      // template (lib/email-template.ts), the rest fall back to `text`. The
      // branded renderer applies to every allowlisted type — there's one
      // shared layout, so no per-type renderer is needed.
      const html = renderBrandedEmail({
        heading: title,
        paragraphs,
        sections: mail?.sections,
        ctaLabel,
        ctaHref: link,
        // 🔒 WHY THIS CAME, said ONCE, in the footer — the type's own line
        // (owner 2026-10-02: an RSVP mail ended "…because you started a Papic
        // gallery", the template's default, inherited by every type). An
        // admin mail keeps the admin sentence.
        ...(isAdminMail
          ? { audience: 'admin' as const }
          : { footer: notificationEmailReason(type) }),
      });

      await sendEmail({
        to: recipient.email,
        subject: title,
        text,
        html,
        kind: type,
      });
    }
  } catch (e) {
    console.error('[notifications] email-on-emit failed:', e);
    // Not a silent catch: the action this follows still completes, and the
    // delivery log says an email was owed and did not go.
    await recordDelivery({
      to: '',
      subject: title,
      kind: type,
      outcome: 'send_failed',
      error: `not sent — building the email threw: ${String(e)}`,
    });
  }
}

/**
 * The "Event · Date" rows of a couple ↔ supplier email, read from the event the
 * notice is about. `undefined` (the mail goes out exactly as before) when the
 * type declares no rows or no event is known.
 *
 * A refused read does NOT print a blank or a guessed date: the rows are left
 * out, the sentence and the button still go, and the refusal is logged.
 */
async function coupleSupplierEventParts(
  admin: ReturnType<typeof createAdminClient>,
  type: NotificationType,
  eventId: string | null,
): Promise<NotificationEmailParts | undefined> {
  if (!eventId) return undefined;
  // Asked of a blank row first: a type with no event rows costs no query.
  if (
    coupleSupplierEventSections(type, {
      display_name: null,
      event_date: null,
      event_date_precision: null,
    }).length === 0
  ) {
    return undefined;
  }
  const { data, error } = await admin
    .from('events')
    .select('display_name, event_date, event_date_precision')
    .eq('event_id', eventId)
    .maybeSingle();
  if (error || !data) {
    logQueryError(
      'emitNotification.coupleSupplierEvent',
      error ?? { message: 'event not found' },
      { eventId, type },
      'graceful_degrade',
    );
    return undefined;
  }
  return { sections: coupleSupplierEventSections(type, data) };
}
