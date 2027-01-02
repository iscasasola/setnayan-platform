import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isMissingRelationError,
  logQueryError,
} from '@/lib/supabase/error-detect';
import { isNetworkReadFailure, readFailureDetail, type UnreadReadFailure } from '@/lib/read-retry';
import { dutyMay, dutyOfRank, isVendorDuty } from '@/lib/vendor-duties';

export type NotificationType =
  // Account auto-surface (#7b, gap G6) — the RA 10173 "you were added" notice.
  // Fires ONLY behind FEATURE_ACCOUNT_AUTOSURFACE (default OFF) from
  // lib/account-autosurface.ts; inert in prod until counsel clears the flag.
  | 'event_auto_surfaced'
  | 'chat_message'
  | 'order_quoted'
  // Added 2026-08-20. The buyer removed the celebration an unpaid order belonged
  // to, so the order was cancelled with it rather than left detached and
  // unreachable — see delete-actions.ts. Distinct from payment_rejected: nobody
  // refused anything, and the buyer did this themselves.
  | 'order_cancelled'
  | 'order_paid'
  | 'payment_matched'
  | 'payment_rejected'
  // Added 2026-06-07 alongside migration 20260607060000_iteration_0023_order_refunds.sql
  // for the /admin/payments refund action (CLAUDE.md 2026-05-23 row). Fired
  // from /admin/payments/actions.ts → refundOrder() after the orders row is
  // flipped to 'refunded' + the order_refunds audit row is inserted.
  | 'payment_refunded'
  // Added 2026-05-29 Day 3 of the voucher + inline-checkout sprint, alongside
  // migration 20260529030000_voucher_system_day3_admin_resubmit.sql. Fired
  // from /admin/payments/actions.ts → requestPaymentResubmit() when an admin
  // picks the 3rd option (Approve / Reject / Request resubmit) on a pending
  // payment that doesn't match the expected reference + needs the couple to
  // resubmit with corrected proof (wrong amount, blurry screenshot, missing
  // ref code). Distinct from 'payment_rejected' so the notification tray +
  // email subject can render the right copy (a polite "can you upload again"
  // vs. a hard "your payment did not match"). See sprint brief Day 3 scope.
  | 'payment_resubmit_requested'
  | 'rsvp_received'
  | 'review_request'
  | 'help_ticket_replied'
  | 'vendor_inquiry_received'
  // Added 2026-06-02 alongside migration 20260722000000_chat_inquiry_accept_gate.sql
  // for the chat accept-gate (CLAUDE.md 2026-06-02: "the chat will only reveal
  // when the vendor accepts the inquiry"). Fired from lib/chat-actions.ts →
  // acceptInquiry()/declineInquiry() to tell the couple the vendor's decision.
  // accepted → chat opens + vendor name revealed; declined → no name leak +
  // pointed at alternatives on the Services tab.
  | 'inquiry_accepted'
  | 'inquiry_declined'
  // Exclusivity on lock (payment-gated lock): the couple locked another vendor
  // in a hard-single group, so this vendor's open inquiry is released (thread →
  // chat_inquiry_status 'displaced'). Vendor-recipient. Migration
  // 20270521628193_notification_type_inquiry_displaced.sql.
  | 'inquiry_displaced'
  | 'force_majeure_filed'
  // Added 2026-06-07 alongside migration
  // 20260907000000_notification_types_cross_actor_signals.sql — cross-actor
  // interaction audit. These close silent one-way breaks where a couple
  // action mutated the couple↔vendor relationship but never reached the
  // vendor (event_vendors is couple-only by RLS, so the vendor had no read
  // path either). All four are vendor-recipient:
  //   booking_confirmed → finalizeVendor locks a marketplace vendor
  //   review_received   → couple posts a vendor review (submitCoupleReview)
  //   booking_cancelled → host cancels a pre-downpayment booking
  //                       (cancelBookingAsHost; consolidates the prior
  //                       email-only path onto emitNotification)
  //   dispute_filed     → couple files a force-majeure flag naming the vendor
  | 'booking_confirmed'
  | 'review_received'
  | 'booking_cancelled'
  | 'dispute_filed'
  // Added 2026-06-07 alongside migration 20260909000000_login_ghosting_check.sql
  // — login-driven ghosting escalation (no cron). Fired lazily, once per login,
  // from apps/web/lib/ghosting.ts via the dashboard layouts:
  //   inquiry_awaiting_reply → VENDOR logs in, has inquiries unanswered past
  //                            the threshold (nudge to reply)
  //   inquiry_no_response    → COUPLE logs in, their inquiry is still
  //                            unanswered past the threshold (nudge to explore
  //                            alternatives)
  | 'inquiry_awaiting_reply'
  | 'inquiry_no_response'
  | 'photo_delivery_complete'
  | 'photo_delivery_failed'
  // 'vendor_token_purchase_pending' / 'vendor_tokens_credited' were the token
  // wallet's notice types (RETIRED 2026-05-11). Removed from the union
  // 2026-09-18 — no app file ever passed either as a type. The Postgres enum
  // still carries both values (2 historical rows use the first); an enum
  // value can't be cheaply dropped, so it is left as inert history.
  // Added 2026-06-10. Invite/Join v2 (2026-06-25) repurposed it: fired
  // (couple-recipient) from app/join/[eventId]/actions.ts (notifyCoupleUnlisted)
  // when an optimistically-admitted joiner didn't match the list and lands in the
  // couple's reconcile queue. (The original email-OTP claim flow it was created
  // for has been retired.)
  | 'guest_claim_pending'
  // Added 2026-06-12 alongside migration
  // 20261116000000_notification_type_security_alert.sql — the 10th 0028 V1
  // template, deliberately skipped in PR #1262 because this column is
  // enum-constrained. Fired (account-holder-recipient) from
  // lib/account-security-actions.ts → changePassword() and
  // app/reset-password/actions.ts → completePasswordReset() after the
  // password update succeeds: "Your password was changed — if this wasn't
  // you, reset it immediately and sign out other devices." NOT fired from
  // signOutOtherDevices (that's the remedy, not the threat).
  | 'security_alert'
  // Added 2026-06-15 (Alaala Lane 3 · Kwento P1) alongside migration
  // 20261227000000_kwento_flagged_notification_type.sql. Fired (couple-recipient)
  // from app/api/papic/kwento/route.ts when a guest's Kwento is HELD by Tier-1
  // moderation and needs review before it can appear on the wall. Clean Kwentos
  // do NOT notify (the queue/wall console surfaces them; no live-reception spam).
  | 'kwento_flagged'
  // Added 2026-06-18 (Kwento Monumental Upgrade · Flash tier).
  // kwento_story_batch: debounced batch email to the couple when a flagged Story
  // arrives (max 1 per 10 minutes per event — suppresses per-message spam during
  // a live reception). Fired from app/api/papic/kwento/route.ts.
  // kwento_flash_auto_walled: informational coordinator-only count shown in the
  // live console (not emailed). Logged as a notification row for the audit trail.
  | 'kwento_story_batch'
  | 'kwento_flash_auto_walled'
  // Added 2026-06-18 (Kwento Phase 3 · Assignment Board). Fired (guest-recipient)
  // from the nudge server action when a couple or delegate presses "Nudge" on an
  // assigned editorial moment. Capped at 3 nudges per assignment by the action.
  | 'kwento_assignment_nudge'
  // Added 2026-06-19 (Notification Foundation · Phase A) alongside migration
  // 20270129155743_add_notification_types.sql. Registered in the union + enum
  // now so the Phase-B emit-fix PRs can wire emitNotification() at their action
  // sites; Phase A itself emits NONE of these (safe to land before the migration
  // is applied — no code path INSERTs a brand-new type yet). Recipients/sites
  // land with the Phase-B PR that turns each one on:
  //   vendor_status_change  → vendor: verification / account status changed
  //   vendor_payout_update  → vendor: payout state advanced (EWT / Form 2307)
  //   dispute_resolved      → couple/vendor: an open dispute flag was closed
  //   vendor_review_reply   → couple: vendor replied to their review
  //   schedule_suggestion   → couple: vendor/coordinator suggested a timeline edit
  //   pax_surcharge_changed → couple: the guest count moved and the supplier asks for the difference
  //   vendor_joined         → couple: an invited vendor claimed their profile
  //   vendor_invite_declined → couple: the supplier they added declined their claim link, or a helper or coordinator they
  //                            invited said no (in-app only)
  //   editorial_decision    → vendor/couple: editorial/sponsored decision landed
  //   showcase_featured     → couple: their event was featured in the showcase
  //   guest_claim_rejected  → guest: couple rejected their invite-claim request
  | 'vendor_status_change'
  | 'vendor_payout_update'
  | 'dispute_resolved'
  | 'vendor_review_reply'
  | 'schedule_suggestion'
  // Added 2026-07-22 — Papic Games §3.6: a booked vendor submitted a custom
  // photo challenge; the couple must approve it before it reaches guests.
  // Couple-recipient, in-app tray only (matches schedule_suggestion). Fired from
  // createVendorChallengeAction; only ever emitted when the games flag is on
  // (the create wrapper no-ops otherwise, so the emit path is never reached).
  | 'papic_challenge_pending'
  // PR-H, the lock handshake (owner 2026-07-27). The couple's Lock ASKS; the
  // supplier's yes is what books them. `nudge` is the 24-hour reminder the owner
  // ordered (§6.3) and echoes the 2026-06-02 lock, "the vendor is nudged not to
  // drag it". All five are EMAIL-enabled: a request carries a 7-day fuse, and
  // the nudge exists specifically for the supplier who never opens the app.
  | 'lock_request_received'
  | 'lock_request_nudge'
  | 'lock_request_agreed'
  | 'lock_request_declined'
  | 'lock_request_expired'
  | 'lock_request_withdrawn'
  // MB12 · the per-part finalization handshake (2026-09-04). ⚠ These five are
  // also ENUM values in Postgres — 20271203493803. A TS-only member typechecks
  // and then the INSERT is refused in silence, so the person is never told.
  //   requested → the SUPPLIER, who has 48 hours and may never open the app.
  //   agreed/declined → the COUPLE, waiting on an answer about their own design.
  //   reopen_requested → the SUPPLIER again; their answer is what releases it.
  //   reopen_answered → the COUPLE, yes or no.
  // There is no `part_finalization_expired`: an unanswered part ask leaves the
  // design exactly where it already was, and a notice announcing that nothing
  // changed is noise.
  | 'part_finalization_requested'
  | 'part_finalization_agreed'
  | 'part_finalization_declined'
  | 'part_reopen_requested'
  | 'part_reopen_answered'
  // MB16 · a granted vendor or coordinator changed a colour on the board
  // (2026-09-04). ⚠ Also an ENUM value in Postgres — 20271204557031.
  //   → the COUPLE, every time, with no per-change approval anywhere in the
  //     mechanism. The notification IS the oversight: the couple gave standing
  //     permission, so being told what happened is the only thing standing
  //     between "they can adjust their own lane" and "somebody is changing my
  //     wedding and I cannot see it". That is why it is not optional and not
  //     in-app-only.
  | 'colour_changed_in_lane'
  // The deletion handshake (owner 2026-08-21). ⚠ These four are also ENUM
  // values in Postgres — 20271152428061. A TS-only member typechecks and then
  // the INSERT fails at runtime, and emitNotification only console.errors it,
  // so the person is simply never told.
  | 'deletion_request_received'
  | 'deletion_request_nudge'
  | 'deletion_request_agreed'
  | 'deletion_request_declined'
  // We answered a couple's request to remove a celebration money was holding.
  // ⚠ ALSO an ENUM value — 20271177706777. See the warning four lines up: a
  // TS-only member typechecks and then the INSERT is refused in silence.
  | 'event_deletion_answered'
  | 'pax_surcharge_changed'
  | 'vendor_joined'
  | 'vendor_invite_declined'
  | 'editorial_decision'
  | 'showcase_featured'
  | 'guest_claim_rejected'
  // Added 2026-06-20 (Vendor Transaction Lifecycle · Phase 2 · PR-B) alongside
  // migration 20270202160005_event_vendor_payment_plan.sql. The four
  // payment-lifecycle signals. PR-B emits ONLY payment_info_sent (couple, at
  // lock — "your payment info is ready"); payment_logged / payment_confirmed /
  // payment_cleared are registered now so PR-C/D just emit at their action
  // sites (DB enum + TS union already in place). Recipients:
  //   payment_info_sent  → couple: booking locked + payment plan ready to view
  //   payment_logged     → vendor: couple logged a payment against an installment
  //   payment_confirmed  → couple: vendor confirmed a logged payment
  //   payment_cleared    → couple: the full payment plan is settled
  | 'payment_info_sent'
  | 'payment_logged'
  | 'payment_confirmed'
  | 'payment_cleared'
  // Added 2026-08-28 alongside migration 20271177403026_a_shop_can_ask_for_a_payment.sql
  // (S4, shop redesign). COUPLE-recipient: a booked supplier asked them for a
  // payment from the shop's own customer card. Distinct from payment_info_sent,
  // which announces the plan the COUPLE themselves authored at lock — this one
  // is the supplier's own sentence about an amount, and it names the figure.
  | 'vendor_payment_asked'
  // Added 2026-11-09 alongside migration 20271334860034 (Supplier Build 2 leftover (b)). COUPLE-recipient: a booked
  // supplier RECORDED a refund they gave the couple (amount, date, why) on that client's Payment page. A record only —
  // no money moves through Setnayan. IN-APP ONLY: not on the email allowlist (owner 2026-10-11, no new emails).
  | 'client_refund_recorded'
  // Added 2026-08-29 alongside migration 20271178787548_picking_someone_tells_them.sql.
  // COUPLE-recipient: a shop picked THEM off its booked-out waitlist and is
  // holding the date. Distinct from the three "a slot opened" paths, which
  // email EVERY couple waiting on a date and say only that it might free up —
  // this one says a specific person has been chosen, and it is the half that is
  // time-critical, because `max_waitlist_acceptances` lets the shop pick
  // somebody else.
  | 'waitlist_picked'
  /*
    A SHOP IS TOLD ITS CARRIED CREDIT IS ABOUT TO EXPIRE (owner 2026-08-28:
    tell them, "before the money goes").

    🔑 IT CANNOT BE EMITTED BY THE THING THAT TAKES THE MONEY. Expiry lives in
    `sweep_vendor_tier_expiry`, which is login-driven, so the visit that expires
    the credit is the first visit after the term ended — a notice from there
    would arrive in the same page load as the loss. This type is emitted by a
    separate fleet-wide sweep while the term is still running.

    Its own label rather than `subscription_activated` (the opposite event) or
    `vendor_status_change` (profile moderation): the type decides the copy, the
    colour and whether an email goes, and neither of those could carry an email
    for this without carrying one for themselves.
  */
  | 'vendor_credit_expiring'
  // 🎁 A Setnayan plan gift ends in 7 days / 1 day (owner 14 Nov 2026) — `maybeSweepPlanGiftEndingNotices`.
  | 'vendor_plan_gift_ending'
  // Added 2026-06-20 (Vendor lifecycle Phase 3→4 spine) alongside migration
  // 20270205806123_add_completion_accepted_notification_type.sql. Fired
  // (vendor-recipient) from vendors/[vendorId]/review/actions.ts →
  // coupleConfirmReceived() once the couple confirms they received the vendor's
  // service. Closes the other side of the completion handshake: before this the
  // vendor only learned of a confirmation by happening to reopen the event
  // brief. Deep-links to their editorial-media page, so the confirmation
  // doubles as the invite to add a moment to the couple's story.
  | 'completion_accepted'
  // Added 2026-06-24 alongside migration
  // 20270221018919_add_order_reconciliation_notification_type.sql. Fired
  // (admin/internal-recipient) from lib/order-admin-notify.ts (couple
  // apply-then-pay orders) AND lib/subscription-purchase-notify.ts (vendor
  // subscription purchases). Both previously borrowed
  // 'vendor_token_purchase_pending', which made a couple's PHP order and a
  // vendor subscription both render the badge "TOKEN PURCHASE AWAITING PAYMENT"
  // (wrong — the customer token balance is retired; a subscription isn't a token
  // pack). Its own type lets the badge read "Awaiting reconciliation".
  | 'order_awaiting_reconciliation'
  // Added 2026-06-24 (same migration). Fired (vendor-recipient) from
  // lib/subscription-purchase-notify.ts when a Pro/Enterprise plan goes live.
  // Replaces the borrowed 'vendor_tokens_credited' so a plan activation no
  // longer wears a "Tokens credited" badge (the body still mentions any bundled
  // vendor tokens — those are real and stay).
  | 'subscription_activated'
  // Added 2026-06-28 alongside migration
  // 20270308120000_mood_board_share_notification_type.sql. Fired
  // (vendor-recipient) from
  // app/dashboard/[eventId]/studio/mood-board/actions.ts →
  // shareMoodBoardWithVendors() when the couple presses "Share with vendors" on
  // their Mood Board. One notification per booked marketplace vendor, deep-linking
  // to the read-only /vendor-dashboard/clients/[eventId]/mood-board view they
  // already have access to (get_vendor_mood_board RPC). Informational nudge —
  // NOT on the email/push allowlists.
  | 'mood_board_share'
  // The enum value landed 2026-06-23 (20270213450358_gift_notification_type.sql)
  // for PR #2027, which closed unmerged — so for three months the type existed
  // in the database and nothing could emit it. Wired 2026-09-18 (S34): fired
  // (COUPLE-recipient) from app/admin/users/actions.ts → issueCompGrant() when
  // the Setnayan team gifts a couple a service. In-app only, as #2027 designed
  // it — NOT on the email/push allowlists.
  | 'gift'
  // Added 2026-12-25 alongside migration *_a_gift_told_reaches_the_couple.sql. COUPLE-recipient: a guest pressed "I sent
  // it" and the record was kept (`tellTheCoupleOfAGift`, lib/gift-notice.server.ts). It says what the guest SAID, never
  // that money arrived — Setnayan does not see it. IN-APP ONLY: not on the email allowlist.
  | 'guest_gift_told'
  /* 🤝 THEY WORKED OUR EVENT (Dec 2026): a host credits a shop that worked their event → the shop; the shop answers → the
     host who asked. A credit, not a booking. ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271407514620. */
  | 'work_credit'
  /* 🧑‍🤝‍🧑 A shop asks this account to join its team (Dec 2026, migration 20271407231904). They join only by their own yes on
     `/claim/team/[inviteId]`. ⚠ NOT on EMAIL_ENABLED_TYPES: the invite's own email goes to the address, account or not. */
  | 'shop_team_invite'
  // Added 2026-06-30 (Phase 3b delivery polish · migration
  // 20270327434080_vendor_feature_suggested_notification_type.sql). Fired
  // (COUPLE-recipient) from
  // app/vendor-dashboard/recommendations/share-actions.ts → suggestToCouple()
  // when a connected vendor suggests a buyable Studio add-on. One notification
  // per couple member, deep-linking to /dashboard/[eventId]/studio where the
  // "Suggested by your vendors" strip renders it. ON the email allowlist (reaches
  // a couple who isn't currently in the app); NOT on the push allowlist.
  | 'vendor_feature_suggested'
  // Added 2026-07-09 alongside migration
  // 20270527224949_setnayan_ai_guard_notifications.sql — the Setnayan AI GUARD
  // delivery layer (Setnayan_AI_Realtime_Notifications_2026-07-02 spec; the
  // 2026-07-08 recon verified the union had NO AI/guard member, making guard
  // notifications structurally impossible). Both are couple/host-recipient,
  // emitted from lib/setnayan-ai-notify.ts → sweepGuardNotifications() (the
  // cron-free lazy sweep mounted in the event dashboard layout), gated on
  // isSetnayanAiActiveForUser — no active Setnayan AI, no guard notifications.
  //   ai_payment_due → GRD-01: a vendor payment milestone is due within 7 days
  //                    — OR is already overdue (2026-09-02; the trigger's old
  //                    `d >= 0` filter dropped every missed payment, so the
  //                    highest-stakes thing the Guard watches alerted nobody).
  //                    Both from event_vendor_line_items due dates. ON the
  //                    email allowlist per spec § 4.1 ("payment due soon →
  //                    email").
  //   ai_guard_alert → the other honestly-sourced guard templates: GRD-02
  //                    (statutory deadline), GRD-03 (a shortlisted vendor's price
  //                    rose), GRD-05 (over budget), GRD-06 (run-of-show clash),
  //                    GRD-09 (a shortlisted vendor got booked on your date).
  //                    In-app only — spec § 4.1 keeps non-payment guards out of
  //                    the interrupt/email channels.
  | 'ai_payment_due'
  | 'ai_guard_alert'
  // Added 2026-07-11 (Relationship Workspace + Appointments · PR 12 follow-ups)
  // alongside migration 20270719834517_appointment_reminder_notification_type.sql.
  // Fired (OTHER-party-recipient) from
  // app/_components/appointments-actions.ts → respondAppointment() on the CONFIRM
  // branch: "You're confirmed for {meeting} on {date}". ON the email allowlist —
  // a confirmed meeting is a transactional booking signal the counterparty should
  // get even when they're not in the app (same register as booking_confirmed /
  // rsvp_received). MVP = confirm-time reminder; a scheduled T-minus reminder is a
  // further follow-up (Resend scheduledAt / cron).
  | 'appointment_reminder'
  // Added 2026-07-16 (Creator "Adventure Chapter" · AUDIENCE layer) alongside
  // migration 20270815640306_creator_notification_type_new_chapter_from_followed.sql.
  // Fired (FOLLOWER-recipient) from the publishChapter server action → the
  // lib/creator-notify fan-out when a followed account PUBLISHES a new chapter.
  // In-app for every follower; email ONLY for followers who've opted into
  // marketing (MARKETING_GATED_EMAIL_TYPES in notification-emit) — this is an
  // engagement signal, not a transactional one, so it respects RA 10173 consent.
  | 'new_chapter_from_followed'
  // Creator Economy discount-collab (2026-07-16, migration
  // 20270817214733_vendor_creator_offers_collab_p1.sql). A vendor sent a
  // creator a discount offer (→ creator, in-app only); the creator responded
  // accept/decline (→ vendor). Both are transactional collab signals emitted
  // from the offer server actions.
  | 'creator_offer_received'
  | 'creator_offer_responded'
  // Creator Economy PR-C (migration 20270819553697). The creator's payoff loop:
  // a vendor UNLOCKED (spent a lead token on) an inquiry that came through the
  // creator's chapter Book CTA. In-app only — not on the email allowlist, so no
  // email fires regardless of consent; the tray row is the whole delivery.
  // Recipient = the chapter's creator; body names the chapter, never the couple.
  | 'chapter_drove_inquiry'
  // People · connections (2026-08-21). Somebody put you on their people list and
  // is asking you to confirm what you are to each other. The tray is where they
  // MEET it: the launcher counts only CONFIRMED connections, so before this a
  // request existed only on /dashboard/people, and only if you happened to open
  // it. Deliberately NOT on the email allowlist — `addPersonConnection` sends
  // its own tailored invitation, and the generic template would arrive as a
  // second email about the same thing.
  | 'connection_request'
  // The answer, back to the person who asked. Without it the declarer learns
  // nothing: their row silently changes state the next time they load the page.
  | 'connection_confirmed'
  // The samahan finally rings (2026-08-25). Until now NOT ONE of the 70 values
  // above belonged to a samahan, so a group could not reach its own members: a
  // 3-second story expires in 24 hours whether or not anybody was told it
  // existed. Both are group-social, so both stay OFF the email and push
  // allowlists — the tray rings, the phone does not, until the owner rules on
  // quiet hours. Deliberately NOT `chat_message`, which means the couple↔vendor
  // booking thread and carries an email.
  | 'samahan_story'
  | 'samahan_message'
  /*
    DAY-21 · the group was told what was POSTED and never who ARRIVED. The
    fan-out, the collapse window and the pure recipient rules all shipped with
    the two above; joining was simply not one of the kinds, so a member reading
    `samahan-notify.ts` came away certain the feature was finished. Same
    allowlist posture as its two siblings: the tray rings, the phone does not.
  */
  | 'samahan_join'
  /*
    TD-1 · a guest's takedown reached the SUPPLIER's copy (owner ruling
    2026-09-14: "no. we will honour the guest."). Recipient is the SUPPLIER,
    who otherwise loses a tile out of "What you've shot" or their portfolio
    album with no error, no entry, and nothing to read — the same
    indistinguishable-from-nothing shape the takedown lane exists to end.

    ⚠ On EMAIL_ENABLED_TYPES: it must reach somebody who is not in the app, and
    a supplier on a wedding floor is exactly that. NOT marketing-gated (that set
    silenced six transactional types for every user) and NOT push-enabled.
    ⛔ The guest is never named — see `supplierTakedownNotice`.
  */
  | 'guest_takedown_honored'
  /*
    Setnayan changed one of the SUPPLIER's service cards from the admin
    supplier page: took it down, put it back, or removed a cover / showcase
    photo — always with the admin's reason (lib/service-card-moderation.ts).
    In-app only: deliberately NOT on EMAIL_ENABLED_TYPES (owner brief for the
    7 Nov supplier registration: "in-app notice, no new email"). Low push.
  */
  | 'service_card_moderated'
  /*
    Setnayan took a writer's article or comment down after a review, or showed
    one it had held — with the reason, never who reported it
    (lib/article-moderation.ts). In-app only: deliberately NOT on
    EMAIL_ENABLED_TYPES (owner 8 Dec 2026, pick 3: "No email."). Low push.
  */
  | 'article_moderated'
  /*
    A booking landed inside the shop's free 5, so Setnayan billed them NOTHING
    (owner 2026-09-20: *"yes, add the email receipt for waived bookings."*).
    ⚠ Also an ENUM value in Postgres — 20271235690341. A TS-only member
    typechecks and then the INSERT is refused in silence.

    → the SUPPLIER, and nobody else. A waived charge mints no `orders` row, so
      this event had NO notification of any kind: a shop's free bookings were as
      invisible as the fee they DID owe was before #5737.

    ⛔ IT IS A RECEIPT, NOT A BILL, AND THAT IS WHY IT IS NOT `order_quoted`.
      That type means "you have an order to pay" and is email-enabled — aiming
      it at a waived charge would email a supplier a fee they do not owe, which
      is worse than the silence it replaces.
    ⚠ On EMAIL_ENABLED_TYPES (a shop that never opens the dashboard is exactly
      who a free-5 receipt is for), never marketing-gated, never pushed: good
      news about money nobody is being asked for is not a 2am buzz.
  */
  | 'booking_fee_waived'
  /* 🗓 THE CLASHING-DATE FLOW (owner 2026-10-01; Q8 2026-10-02) —
     `lib/date-change.server.ts`. A booked supplier is ASKED to move or unlock
     (`date_change_requested`); the couple hears each ANSWER
     (`date_change_answered`); an asked supplier hears their card CLOSED without
     their answer — withdrawn, or released after 3 days (`date_change_closed`); every booked supplier hears the plain notice
     when a new date goes live (`date_moved`, "The date moved to <date>"). All
     four on EMAIL_ENABLED_TYPES, never marketing-gated: each one changes a
     booking. */
  | 'date_change_requested'
  | 'date_change_answered'
  | 'date_change_closed'
  | 'date_moved'
  /* The shared Papic pot is empty and guests are being refused AT THE
     CELEBRATION. Only the couple can top it up, and before this nothing
     anywhere told them — the guest's own screen was the only place the fact
     appeared. Emailed (EMAIL_ENABLED_TYPES), never marketing-gated. */
  | 'papic_pool_spent'
  /* You are now a CO-HOST (or limited helper) of an event (owner 2026-09-28:
     "You are now a co-host for {user name}'s {event name} {event type} event.
     You have access to the following: … (CONFIRM)"). Written by the DATABASE
     (`activate_guest_seats`, 20271251336140) at the moment the seat goes live —
     the co-host's Access pick, the guest's YES, or their account link, whichever
     comes last — so no door can forget it. Its arrival refreshes an open page
     (UnreadBellBadge). ⚠ Also an ENUM value in Postgres — 20271250928531.
     ⚠ IN-APP ONLY, AND DELIBERATELY NOT ON EMAIL_ENABLED_TYPES: a row inserted by
     SQL never passes emitNotification, so listing it there would claim an email
     that is never sent. Emailing it is an open follow-up (owner to decide). */
  | 'cohost_added'
  /* You are INVITED to somebody's event (owner 2026-09-28: "if they have an
     account. it must show on their event page. as incoming requests").
     Written by the DATABASE (`an_invitation_reaches_the_account`, migration
     20271252896804) when a guest row gets an email that belongs to an account —
     one notice per person per event. The request itself (YES / NO) lives on the
     Events page. ⚠ ENUM value in 20271252186265. In-app only (an SQL row never
     passes emitNotification). */
  | 'event_invitation'
  /* 📅 A BOOKED SUPPLIER ASKED TO ADD, CHANGE OR REMOVE SOMETHING ON THE DAY'S
     SCHEDULE (owner 2026-10-03, "SUPPLIERS WRITE THEIR OWN PART OF THE
     SCHEDULE"). → the couple AND every delegate holding The Day = Edit — the
     people who can approve it (`lib/schedule-request-notify.server.ts`).
     ⚠ Its own type, NOT `schedule_suggestion`: that one is the generic
     schedule register (answers back to suppliers, appointments, challenges,
     change orders) and is in-app only. This one is on EMAIL_ENABLED_TYPES —
     a request nobody sees waits forever. Enum value: 20271262858364. */
  | 'schedule_change_requested'
  /* 🤝 A COUPLE ANSWERED A QUOTE (2026-10-10). → the SUPPLIER, in the app (NOT
     by email — owner 2026-10-11, "we manage without emails").
     `respond_vendor_proposal` recorded the answer and told nobody: the
     supplier learned it only by opening the customer card. Emitted from
     `respondToProposal`, only when the function did not refuse (it raises
     `already_resolved` on a second press, so it cannot repeat).
     ⚠ ENUM values in 20271267016300 — a TS-only member typechecks and then the
     INSERT is refused in silence. ⚠ `quote_accepted` is NOT a booking: the
     booking is made by the couple's ask and the supplier's yes. */
  | 'quote_accepted'
  | 'quote_declined'
  /* ➕ ADMIN SUPPLIER SLICE (owner 2026-10-28). → the SHOP owner, in the app only (NOT on the email allowlist — owner
     2026-10-11): Setnayan answered a name / web-address request (approved · declined + reason) or sent a flagged
     service-card photo back with a reason. Emitted by lib/supplier-request-notify.ts. Enum value: 20271329965074. */
  | 'supplier_request_answered'
  /* ➕ "CAN'T FIND YOURS? ASK US TO ADD IT" (owner 2026-10-28, DECISION_LOG
     "EVENT TYPES MUST BE SPECIFIC"). → the HOST who asked, in the app only (NOT
     on the email allowlist — owner 2026-10-11). Emitted when the event type they
     named is in the create picker (Admin › Event types). Enum value:
     20271293446382. */
  | 'event_type_added'
  /* 💳 A SERVICE THEY COULD NOT USE (owner 2026-11-05 "yes to refund"; the
     public /refunds page). → the BUYER, in the app only (NOT on the email
     allowlist — owner 2026-10-11). Emitted from Admin › Payments
     (`app/admin/payments/remedy-actions.ts`) only when the action was applied,
     never on a repeat press. `became_credits` = its value is now Papic credits
     on the event; `moved_to_event` = it moved to their next event. Not a
     refund: no money moves. Enum values: 20271309539718. */
  | 'service_became_credits'
  | 'service_moved_to_event'
  /* 💸 A CHANGE ORDER — a signed amount on what the couple owes
     (`vendor_change_orders.delta_amount_php`). `proposed` → whichever side did
     NOT raise it, who must accept or decline; `answered` → the side that raised
     it. Both told in the app (NOT emailed — owner 2026-10-11). Until 2026-10-10
     all four emit sites rode `schedule_suggestion`, which carries six unrelated
     things; a money change now has its own label, tone and words, and names
     its figure. ⚠ ENUM values in 20271267016300. */
  | 'change_order_proposed'
  | 'change_order_answered'
  /* ⏱ THE COUPLE SHIFTED THE DAY (owner, tracker 2026-10-23: "Schedule moved
     +30 min from 4:00 PM"). → EVERY booked supplier on the event, one notice per
     shift (never one per block), from Running late on the couple's schedule and
     the floor's +N (`lib/schedule-shift-notify.server.ts`). In-app only — no email.
     ⚠ ENUM value in 20271284540209. */
  | 'schedule_shifted'
  | 'control_room_note' // a host, the coordinator or their helper wrote the booked emcee a note on the day
  /* 📸 A COUPLE'S OWN PHOTO, SHARED TO A SUPPLIER'S SERVICE CARD (owner 2026-10-30). `shared` → the shop's owner, to
     Approve or Decline on Shop › Services (`app/_actions/couple-photo-share-actions.ts`, op 'send'); `answered` → the
     uploader, when the shop approves, declines or takes it off (same file, op 'answer'). In-app only — NOT on
     the email or push allowlists. ⚠ ENUM values in 20271297221336. */
  | 'couple_photo_shared'
  | 'couple_photo_answered'
  /* 🖼⏱ SOMEONE THE HOSTS GAVE MOOD BOARD EDIT CHANGED IT (owner 2026-10-30, DECISION_LOG "MOOD BOARD CHANGES:
     SUPPLIERS ASK, COORDINATORS APPLY, THE OWNERS HAVE 24 HOURS TO UNDO"). → EVERY owner of the event, ONE notice per
     change ("Coordinator Ana changed the Mood Board · Stage"); its Undo lives on Home for 24 hours. Written by the
     database itself (the event_inspiration_assets trigger, 20271299051148) — never emitNotification, so it cannot be
     skipped by a write that bypasses the app. In-app only — no email, no push. ⚠ ENUM value in 20271298460272. */
  | 'mood_board_changed'
  /* 🪪 A HELPER ASKED THE HOSTS FOR MORE ACCESS ON ONE PART (owner 2026-10-31, "yes" to "Ask the hosts"; DECISION_LOG
     "A HELPER SEES THEIR OWN ACCESS AS THE FIRST ROW OF HOME ⚙ EVENT SETTINGS — read-only, with 'Ask the hosts'"). →
     EVERY host of the event, one notice per ask, opening Home ⚙ › People with access on that helper
     (`?settings=1&row=access&person=<seat>`). Written by the DATABASE (`ask_hosts_for_more_access`, 20271299854365),
     never emitNotification — at most one per helper per part a day. ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES, Low in
     lib/push-levels.ts (owner: no new emails without his word). ⚠ ENUM value in 20271299515167. */
  | 'access_more_asked'
  /* 📍 THE HOST CHANGED WHERE A BOOKED SUPPLIER GOES (owner 2026-11-01, DECISION_LOG "MANY VENUES PER EVENT; SUPPLIERS
     PICK THEIR CHAPTERS; COORDINATORS ARE EVERYWHERE"; plan §12 Step 4: "a change after booking sends the supplier an
     in-app notice (no email), and the price never changes by itself"). → the booked shop's owner, one notice per change,
     opening their client page. Written by the DATABASE (`set_supplier_where`, 20271300598766) in the same statement
     that changes the set — never emitNotification. ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271301389353.
     Also: the hosts changed the PLACE of the event (`lib/place-moved.server.ts`), in the app only too. */
  | 'supplier_where_changed'
  /* 🔗 THE COUPLE ANSWERED A SUPPLIER WHO JOINED FROM THEIR LINK (supplier gate audit G3, 2026-11-02). → the supplier
     who claimed, one notice per answer: "<event> let you in" (opens their client page) or "… did not let you in".
     Sent by `answerClaimAccess` (app/dashboard/[eventId]/access-requests/actions.ts) after
     `answer_claim_access_request`. ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271302590530. */
  | 'claim_access_answered'
  /* ✋ THE 8 NOV 2026 ACCESS RULE (owner: *"only coordinator and hosts has the final say. so any supplier that is not a
     coordinator still has to request a host or coordinator to accept the change"*). `access_answered` → the supplier
     whose area ask a host or the booked coordinator answered (`answerAccessRequest` → `answer_area_access_request`).
     `change_requested` → every host and the booked coordinator, when a supplier proposes a change to the guest list,
     the seat plan or the suppliers (`event_change_requests`). `change_answered` → that supplier, when it is accepted
     (applied in place) or declined. ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES. ⚠ ENUM values in 20271330482944. */
  | 'access_answered'
  | 'change_requested'
  | 'change_answered'
  /* 💬 A CHAT MESSAGE, TOLD IN THE APP ONLY (chat gaps, owner 8 Nov 2026: "no new emails"). The people a message now
     ALSO reaches — a shop's team members who may chat in that conversation, the OTHER hosts in the thread, the event's
     coordinators — get this; the shop owner and the hosts keep `chat_message`, as it ships. Sent by `notifyOtherParty`
     (lib/chat-notify.server.ts). ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271337067968. */
  | 'chat_message_in_app'
  /* 💬 A GUEST'S MESSAGE ON THE DAY (the Event Hub day template, owner-approved 8 Dec 2026, PLAN §5.3: "an in-app
     message … No call button"). → each coordinator of the event — or, with none, each host. The guest's words are the
     body. Written straight into `notifications` by `guest_send_day_message` (migration 20271382547823), never
     emitNotification. ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271381590094. */
  | 'guest_day_message'
  /* 🕵️ FOUND-YOU LEAD ALERT (DECISION_LOG 2026-07-27, built 2026-11-05). → the supplier who claimed a couple's link,
     when the couple's Approve finds the couple had already opened that shop on Setnayan before typing it in by hand
     (`found_you_check_at_claim`): "<couple> found you on Setnayan on <date>". Data-minimal: the couple's event name,
     its type and date, the first-seen date and how many times — never a contact. Sent by `answerClaimAccess`
     (app/dashboard/[eventId]/access-requests/actions.ts). ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES.
     ⚠ ENUM value in 20271314066142. */
  | 'found_you_lead'
  /* 🕵️ BOOKING-FEE DISPUTES (DECISION_LOG 2026-07-27 grace-first ladder; built 2026-11-05).
     `fee_dispute_opened` → every admin, when a supplier's SECOND or later dispute waits for review (their first is
     accepted on the spot). `fee_dispute_answered` → the supplier, when an admin accepts or rejects it. Sent by
     `disputeBookingFee` (app/vendor-dashboard/booking-fees/[orderId]/actions.ts) and `decideBookingFeeDispute`
     (app/admin/disputes/actions.ts). ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES. ⚠ ENUM values in 20271314517155. */
  | 'fee_dispute_opened'
  | 'fee_dispute_answered'
  /* 🔔 A HOST OR COORDINATOR CHANGED A SUPPLIER'S PART (supplier gate audit D6, 2026-11-02; owner: *"getting
     notifications if they are changed by user"*). → each booked supplier named on the moment (`responsible_vendor_ids`,
     before AND after the edit), ONE notice per save however many moments it touched — retimed, edited, re-assigned or
     removed. Sent by `lib/supplier-part-notify.server.ts` from the host schedule actions. ⚠ IN-APP ONLY: NOT on
     EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271302920811. */
  | 'supplier_part_changed'
  /* 📣 A host or coordinator pressed Release (owner 2026-11-01, plan §3 "Basic, then full"): every guest account on the
     event is told their own full schedule and call time are on Me. Written by the DATABASE (`release_full_schedule`,
     20271302139506) in one statement — never emitNotification. ⚠ IN-APP ONLY (owner: "Just notifications please"): NOT
     on EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271301956127. */
  | 'schedule_released'
  /* 🤝 A BOOKED COORDINATOR'S INVITE TO THE EVENT (supplier gate audit 2026-11-02, E1). → the account whose email the
     invite is for, the moment a planner_coordinator booking is paid (`autoInviteCoordinator`, lib/coordinator-grant.ts),
     opening `/host/accept/<token>` — so they accept without the couple copying the link. ⚠ IN-APP ONLY: NOT on
     EMAIL_ENABLED_TYPES (owner: no new emails without his word). ⚠ ENUM value in 20271303211103. */
  | 'coordinator_invited'
  /* 💸 THE BOOKED COORDINATOR REMINDS THE HOSTS OF A PAYMENT DUE (owner 2026-11-21, DECISION_LOG "COORDINATOR: DUE
     PAYMENTS VIEWABLE + 'REMIND THE HOSTS', NOT LOGGABLE"). → every host of the event, one notice per press, opening the
     Budget page. Written by the DATABASE (`remind_the_hosts_of_a_payment`, 20271357113669), never emitNotification — at
     most one per seat per supplier a day. ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271356585725. */
  | 'coordinator_reminded_payment'
  /* 🗓 A HOST OR THE COORDINATOR ASKED A BOOKED SUPPLIER TO CHANGE THEIR TIMES (owner 2026-11-02, DECISION_LOG "A
     SUPPLIER'S SCHEDULE BASICS FOR THIS WEEK" item 2; supplier gate audit D2). `schedule_ask` → the asked shop's owner,
     opening their Schedule for that event (Accept / Decline there); `schedule_ask_answered` → the asker, when the
     supplier said yes (the moment moved) or no (with their reason). Sent from `lib/schedule-ask.server.ts` and the ONE
     accept path (`lib/schedule-suggestion-decide.server.ts`). ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES — and that is
     why the ask is not `schedule_change_requested`, which is emailed. ⚠ ENUM values in 20271302910538. */
  | 'schedule_ask'
  | 'schedule_ask_answered'
  /* 📍 A BOOKED SUPPLIER ASKS TO SERVE THESE CHAPTERS (owner 2026-11-04, DECISION_LOG "CHAPTERS: THE SUPPLIER PICKS,
     AND THE HOST CAN ALSO PICK FOR THEM"). → the couple and every seat holding The Day = Edit, opening the Schedule's
     Requests (OK / Decline / Change). Sent from app/vendor-dashboard/clients/[eventId]/actions.ts after
     `supplier_ask_where`. ⚠ IN-APP ONLY: NOT on EMAIL_ENABLED_TYPES — and that is why it is not
     `schedule_change_requested`, which is emailed. ⚠ ENUM value in 20271308386601. */
  | 'supplier_where_asked'
  /* 📸 THE PHOTO RULE'S REMINDERS (owner 2026-11-03, DECISION_LOG "THE PHOTO RULE"): originals are kept until 3 months
     after the event's LAST day; each host is told at day 60, 80 and 89 — "Copy to Google Drive (free) or Download all".
     Sent by `lib/papic-originals-reminder.ts`, once per stage per host. ⚠ IN-APP ONLY (owner: no new emails): NOT on
     EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271304032942. */
  | 'papic_originals_reminder'
  /* ⏳ THE COUNTDOWN VIDEO IS DELETED AFTER THE EVENT DAY (owner, planning session 7 Dec 2026): the Event Ultra countdown
     video's file is kept only until the event day ends; each host is told once, from the day before, to download their
     copy. Sent by `lib/countdown-video-sweep.ts`. ⚠ IN-APP ONLY (the email allowlist is frozen —
     lib/the-email-allowlist-is-frozen.test.ts): NOT on EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271381387520. */
  | 'countdown_video_expiring'
  /* ❓ QUESTIONS FOR THE COUPLE — EVERY SUPPLIER (owner 2026-11-04, "Yes, every supplier"): a supplier sent their
     question set into the event from the chat ＋; each host is told, linking to that supplier's room where they answer.
     Sent by `app/vendor-dashboard/messages/[threadId]/questions-actions.ts`. ⚠ IN-APP ONLY (no new emails): NOT on
     EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271315529466. */
  | 'supplier_questions_sent'
  /* 🚩 A SUPPLIER'S REPORT (owner 2026-11-08 "REPORT = SUBJECT · NOTE · ORIGIN"; THE ONE BUILD §5.4): a supplier filed a
     Report from a picked client — subject, note and where it came from — into /admin/help; every admin is told. Sent by
     `app/vendor-dashboard/clients/[eventId]/report-actions.ts`. ⚠ IN-APP ONLY ("admin in-app notice only, no email"):
     NOT on EMAIL_ENABLED_TYPES. ⚠ ENUM value in 20271325510297. */
  | 'supplier_report'
  /* 🔗 A SUPPLIER SHARED A SERVICE CARD INTO THE CLIENT'S CHAT (owner 2026-11-11, verbatim: *"Share does not share to
     anyone. It is share to an client event. To enter to a chat. That is notified so the client can see."*). Sent by
     `offerServiceCore` when the Share icon under a card on Shop › Services posts it (`offerServiceInterest` with `via=share`). The
     in-chat ＋ offer keeps `chat_message`. ⚠ IN-APP ONLY (no new emails): NOT on EMAIL_ENABLED_TYPES —
     `a-shared-card-never-emails.test.ts`. ⚠ ENUM value in its own migration (notification_type_service_card_shared). */
  | 'service_card_shared'
  /** Owner 2026-11-13 (ACCOUNT SUSPEND): an admin put the account on hold / the hold was lifted — told in plain words
     (lib/account-suspension.ts). ⚠ IN-APP ONLY: not on EMAIL_ENABLED_TYPES (owner rule 2026-10-11). ⚠ ENUM values in
     their own migration (notification_type_account_suspension). */
  | 'account_suspended'
  | 'account_unsuspended'
  /** Owner 2026-11-15 (SUPPLIER BADGES, SEALS AND REWARDS): a badge was just earned — "You earned {Tier} {Badge},
     {Shop}!" (lib/badge-earned.ts), sent once per new grant by lib/badge-earned.server.ts. 📧 On EMAIL_ENABLED_TYPES:
     the owner's ruling names "notification/email". ⚠ ENUM value in its own migration (notification_type_badge_earned). */
  | 'badge_earned'
  /** Badge build J0 (owner-approved prototypes 15 Nov): a shop was given a SEAL (sender: J2) · one of its service cards
     earned a CARD BADGE (sender: J3). In-app + push only — NOT on EMAIL_ENABLED_TYPES (the owner ruled email for
     badge_earned only). ⚠ ENUM values in their own migration (notification_types_seal_and_card_badge). */
  | 'seal_awarded'
  | 'card_badge_earned'
  /** 💳 Maya would not open, so payers were sent to the BDO QR (owner 2026-11-21). ONE admin notice per outage window
     (lib/maya-busy.server.ts). Admin-only, in-app + push. ⚠ ENUM value in its own migration
     (notification_type_payment_rail_down). */
  | 'payment_rail_down'
  /** ⏰ Unichat H1 (approved prototype v3, DECISION_LOG 2026-11-20): a "Remind me" the person THEMSELVES set on a chat
     message came due — sent to them alone by `lib/chat-reminders.server.ts`, and only if they can still read the
     message. ⚠ IN-APP ONLY (owner rule 2026-10-11, no new emails): NOT on EMAIL_ENABLED_TYPES —
     `a-chat-reminder-stays-in-the-app.test.ts`. ⚠ ENUM value in its own migration (notification_type_chat_reminder). */
  | 'chat_reminder'
  /** 💬 Articles "Replies to you" (drawing 5 Dec 2026, screen 14): someone replied to your post or your reply. Written
     by the DATABASE (`article_reply_tells`, 20271382571649) — the reply is written through the replier's own session.
     NOT on EMAIL_ENABLED_TYPES: its one email a day is asked for by that trigger and sent by /api/notify only for a
     person who switched "Email me too" on. ⚠ ENUM value in its own migration (20271382187779). */
  | 'article_reply';

export const NOTIFICATION_TYPE_LABEL: Record<NotificationType, string> = {
  event_auto_surfaced: 'You were added to an event',
  chat_message: 'New message',
  chat_message_in_app: 'New message',
  guest_day_message: 'A guest’s message',
  order_quoted: 'Order quoted',
  order_paid: 'Order paid',
  payment_matched: 'Payment matched',
  payment_rejected: 'Payment rejected',
  order_cancelled: 'Order cancelled',
  payment_refunded: 'Refund issued',
  payment_resubmit_requested: 'Please resubmit payment',
  rsvp_received: 'RSVP received',
  review_request: 'Review request',
  help_ticket_replied: 'Help ticket reply',
  vendor_inquiry_received: 'New booking inquiry',
  inquiry_accepted: 'Inquiry accepted',
  inquiry_declined: 'Inquiry declined',
  inquiry_displaced: 'Someone else was booked',
  force_majeure_filed: 'Force-majeure flag filed',
  new_chapter_from_followed: 'New chapter',
  creator_offer_received: 'Discount offer',
  creator_offer_responded: 'Offer answered',
  chapter_drove_inquiry: 'Your chapter drove an inquiry',
  booking_confirmed: 'Booking confirmed',
  review_received: 'New review',
  booking_cancelled: 'Booking cancelled',
  dispute_filed: 'Dispute filed',
  inquiry_awaiting_reply: 'Inquiry awaiting your reply',
  inquiry_no_response: 'Supplier hasn’t replied',
  photo_delivery_complete: 'Photos delivered',
  photo_delivery_failed: 'Photo delivery failed',
  guest_claim_pending: 'Guest request to confirm',
  security_alert: 'Security alert',
  kwento_flagged: 'Guest story to review',
  kwento_story_batch: 'Guest stories to review',
  kwento_flash_auto_walled: 'Flash story auto-walled',
  kwento_assignment_nudge: 'Story assignment nudge',
  // Phase A (2026-06-19) — labels for the ten new types. Concise tray copy.
  vendor_status_change: 'Account status updated',
  vendor_payout_update: 'Payout update',
  dispute_resolved: 'Dispute resolved',
  vendor_review_reply: 'Supplier replied to your review',
  schedule_suggestion: 'Schedule suggestion',
  papic_challenge_pending: 'Papic Challenge to approve',
  lock_request_received: 'Booking request — agree?',
  lock_request_nudge: 'Booking request — 2 days left',
  lock_request_agreed: 'Booking confirmed',
  lock_request_declined: 'Booking request declined',
  lock_request_expired: 'Booking request expired',
  lock_request_withdrawn: 'Booking request withdrawn',
  part_finalization_requested: 'Design sign-off — agree?',
  part_finalization_agreed: 'A supplier signed off on your design',
  part_finalization_declined: 'A supplier turned down a design',
  part_reopen_requested: 'A couple wants to change an agreed part',
  part_reopen_answered: 'Your re-open request was answered',
  colour_changed_in_lane: 'A colour on your board was changed',
  deletion_request_received: 'An event you were paid for is being removed',
  deletion_request_nudge: 'Still waiting on your answer',
  deletion_request_agreed: 'A supplier agreed to the removal',
  deletion_request_declined: 'A supplier would rather keep it for now',
  event_deletion_answered: 'About removing an event',
  pax_surcharge_changed: 'Guest count and price',
  vendor_joined: 'Supplier joined',
  vendor_invite_declined: 'Link declined',
  editorial_decision: 'Editorial decision',
  showcase_featured: 'Featured in the showcase',
  guest_claim_rejected: 'Guest request declined',
  // Phase 2 PR-B (2026-06-20) — payment-lifecycle labels. Concise tray copy.
  payment_info_sent: 'Payment info ready',
  payment_logged: 'Payment logged',
  payment_confirmed: 'Payment confirmed',
  payment_cleared: 'Payment plan settled',
  vendor_payment_asked: 'Payment requested',
  client_refund_recorded: 'Refund recorded',
  guest_gift_told: 'A guest says they sent a gift',
  work_credit: 'They worked our event',
  shop_team_invite: 'A shop asks you to join its team',
  waitlist_picked: 'Your date is being held',
  vendor_credit_expiring: 'Your credit is about to expire',
  vendor_plan_gift_ending: 'Your plan gift is ending',
  // Vendor lifecycle Phase 3→4 spine (2026-06-20).
  completion_accepted: 'Service confirmed',
  // Admin reconciliation signal (2026-06-24) — couple orders + vendor
  // subscriptions awaiting payment confirmation. NOT a token purchase; kept
  // distinct from vendor_token_purchase_pending so the badge reads correctly.
  order_awaiting_reconciliation: 'Awaiting reconciliation',
  // Vendor subscription went live (2026-06-24). NOT "Tokens credited".
  subscription_activated: 'Plan active',
  // The couple shared their mood board with their booked vendors (2026-06-28).
  mood_board_share: 'Mood board shared',
  // A comp grant from the Setnayan team (2026-09-18).
  gift: 'A gift from Setnayan',
  couple_photo_shared: 'A couple shared a photo',
  couple_photo_answered: 'Your shared photo',
  vendor_feature_suggested: 'A supplier suggested a service',
  // Setnayan AI guard delivery (2026-07-09) — concise tray copy; the rendered
  // GRD template body carries the specifics.
  ai_payment_due: 'Payment due soon',
  ai_guard_alert: 'Setnayan AI flagged something',
  // A meeting the other party confirmed (2026-07-11).
  appointment_reminder: 'Appointment confirmed',
  connection_request: 'Someone added you',
  connection_confirmed: 'Connection confirmed',
  samahan_story: 'New in your group',
  samahan_message: 'New in Usapan',
  samahan_join: 'Someone joined your group',
  guest_takedown_honored: 'Photo taken down at a guest’s request',
  service_card_moderated: 'Setnayan changed one of your service cards',
  article_moderated: 'Your article or comment was reviewed',
  // Tray copy for the free-5 receipt. It says WAIVED, not "Free" — a row that
  // reads only "Free" teaches the shop there is no fee, and booking 6 then
  // arrives as a surprise charge (owner 2026-09-20, the whole reason the
  // disclosure lane exists).
  booking_fee_waived: 'Booking fee waived',
  date_change_requested: 'Date change request',
  date_change_answered: 'A supplier answered your date change',
  date_change_closed: 'Date change closed',
  date_moved: 'The date moved',
  papic_pool_spent: 'Guests have run out of Papic shots',
  cohost_added: 'You’re now a co-host',
  event_invitation: 'You’re invited',
  schedule_change_requested: 'Schedule request',
  quote_accepted: 'Quote accepted',
  quote_declined: 'Quote declined',
  supplier_request_answered: 'Setnayan answered your request',
  event_type_added: 'Your event type was added',
  service_became_credits: 'Papic credits added',
  service_moved_to_event: 'Service moved',
  change_order_proposed: 'Change order',
  change_order_answered: 'Change order answered',
  control_room_note: 'Control room note',
  schedule_shifted: 'Schedule moved',
  mood_board_changed: 'Mood Board changed',
  access_more_asked: 'A helper asks for more access',
  supplier_where_changed: 'Where you go changed',
  claim_access_answered: 'A couple answered your link',
  access_answered: 'Your access request was answered',
  change_requested: 'A supplier proposed a change',
  change_answered: 'Your proposed change was answered',
  found_you_lead: 'A couple found you on Setnayan',
  fee_dispute_opened: 'A booking fee is disputed',
  fee_dispute_answered: 'Your fee dispute was answered',
  coordinator_invited: 'You’re invited to coordinate',
  coordinator_reminded_payment: 'Your coordinator reminds you of a payment',
  schedule_ask: 'Asked to change your times',
  schedule_ask_answered: 'A supplier answered your ask',
  supplier_where_asked: 'A supplier picked their chapters',
  papic_originals_reminder: 'Keep your original photos',
  countdown_video_expiring: 'Download your countdown video',
  supplier_questions_sent: 'A supplier sent you questions',
  supplier_report: 'A supplier sent a report',
  service_card_shared: 'A supplier shared a service card',
  account_suspended: 'Your account is on hold',
  account_unsuspended: 'Your account is active again',
  badge_earned: 'You earned a badge',
  seal_awarded: 'You were given a seal',
  card_badge_earned: 'A service card earned a badge',
  payment_rail_down: 'Maya is not opening',
  chat_reminder: 'Reminder',
  article_reply: 'Someone replied to you',
  supplier_part_changed: 'Your part changed',
  schedule_released: 'Your full schedule is ready',
};

export const NOTIFICATION_TYPE_TONE: Record<NotificationType, string> = {
  event_auto_surfaced: 'bg-sky-100 text-sky-800',
  chat_message: 'bg-sky-100 text-sky-800',
  chat_message_in_app: 'bg-sky-100 text-sky-800',
  // A guest at the event waits on the people running it → the action-needed amber.
  guest_day_message: 'bg-warn-100 text-warn-900',
  order_quoted: 'bg-warn-100 text-warn-900',
  order_paid: 'bg-success-200 text-success-900',
  payment_matched: 'bg-success-100 text-success-800',
  payment_rejected: 'bg-danger-100 text-danger-800',
  order_cancelled: 'bg-ink/15 text-ink/70',
  payment_refunded: 'bg-violet-100 text-violet-800',
  // Amber matches the "still pending · action needed" register used by
  // payment_status='pending' (PAYMENT_STATUS_TONE in lib/orders.ts) — the
  // resubmit-requested state is operationally a return-to-pending after
  // admin review, not a hard rejection.
  payment_resubmit_requested: 'bg-warn-100 text-warn-900',
  rsvp_received: 'bg-terracotta/15 text-terracotta-700',
  review_request: 'bg-warn-100 text-warn-900',
  help_ticket_replied: 'bg-indigo-100 text-indigo-800',
  vendor_inquiry_received: 'bg-fuchsia-100 text-fuchsia-800',
  inquiry_accepted: 'bg-success-100 text-success-800',
  inquiry_declined: 'bg-ink/10 text-ink/70',
  inquiry_displaced: 'bg-ink/10 text-ink/70',
  force_majeure_filed: 'bg-danger-100 text-danger-800',
  // Booking confirmed is the couple's strongest positive commitment — match
  // the celebratory emerald used by order_paid/inquiry_accepted.
  booking_confirmed: 'bg-success-200 text-success-900',
  review_received: 'bg-warn-100 text-warn-900',
  booking_cancelled: 'bg-danger-100 text-danger-800',
  dispute_filed: 'bg-danger-100 text-danger-800',
  // Both ghosting nudges are "action needed, not an error" → amber, matching
  // review_request / resubmit-requested.
  inquiry_awaiting_reply: 'bg-warn-100 text-warn-900',
  inquiry_no_response: 'bg-warn-100 text-warn-900',
  photo_delivery_complete: 'bg-success-100 text-success-800',
  photo_delivery_failed: 'bg-danger-100 text-danger-800',
  // Guest request awaiting the couple's confirmation = action needed → amber.
  guest_claim_pending: 'bg-warn-100 text-warn-900',
  // Security alert = the alarm register — rose, matching payment_rejected /
  // dispute_filed. Benign for the user who made the change, urgent for the
  // one who didn't; the tray must read as "look at this now" either way.
  security_alert: 'bg-danger-100 text-danger-800',
  // A held guest story = the couple's okay is needed → amber (action-needed),
  // matching review_request / guest_claim_pending.
  kwento_flagged: 'bg-warn-100 text-warn-900',
  // Debounced batch story notify = same action-needed register as kwento_flagged.
  kwento_story_batch: 'bg-warn-100 text-warn-900',
  // Flash auto-walled = informational / positive → sky (matches chat_message).
  kwento_flash_auto_walled: 'bg-sky-100 text-sky-800',
  // A nudge to write their story = gentle action-needed → amber (same register).
  kwento_assignment_nudge: 'bg-warn-100 text-warn-900',
  // Phase A (2026-06-19) — tones for the ten new types, following the existing
  // register: emerald = positive/confirmation, rose = alarm/negative, amber =
  // action-needed, sky = informational, indigo = ops/reply.
  // Verification/account status can swing either way (verified vs suspended);
  // sky reads as a neutral "look at this status change" either way.
  vendor_status_change: 'bg-sky-100 text-sky-800',
  // Money-in confirmation → emerald, matching vendor_tokens_credited / order_paid.
  vendor_payout_update: 'bg-success-200 text-success-900',
  // A dispute closing is a resolution/relief, not an alarm → emerald.
  dispute_resolved: 'bg-success-100 text-success-800',
  // A reply to the couple's review = a conversational reply → indigo, matching
  // help_ticket_replied (the other "someone replied to you" type).
  vendor_review_reply: 'bg-indigo-100 text-indigo-800',
  // A suggested timeline edit needs the couple's okay → amber (action-needed),
  // matching schedule_suggestion's sibling review_request.
  schedule_suggestion: 'bg-warn-100 text-warn-900',
  // A vendor's photo challenge needs the couple's okay before it reaches guests → amber.
  papic_challenge_pending: 'bg-warn-100 text-warn-900',
  // The supplier owes an answer inside a 7-day window → amber, on both the ask
  // and the day-5 reminder.
  lock_request_received: 'bg-warn-100 text-warn-900',
  lock_request_nudge: 'bg-warn-100 text-warn-900',
  // The one good-news member of the family: the booking is real now.
  lock_request_agreed: 'bg-success-100 text-success-900',
  // A no and a timeout both need the couple to pick somebody else → amber.
  lock_request_declined: 'bg-warn-100 text-warn-900',
  lock_request_expired: 'bg-warn-100 text-warn-900',
  lock_request_withdrawn: 'bg-warn-100 text-warn-900',
  // The supplier owes an answer inside a 48-hour window → amber, on the design
  // ask and on the re-open ask alike.
  part_finalization_requested: 'bg-warn-100 text-warn-900',
  part_reopen_requested: 'bg-warn-100 text-warn-900',
  // The one good-news member: a part is settled.
  part_finalization_agreed: 'bg-success-100 text-success-900',
  // A no needs the couple to redesign or ask somebody else → amber. The re-open
  // answer can be either, so it takes the neutral-but-actionable amber too
  // rather than claiming a verdict the type alone does not carry.
  part_finalization_declined: 'bg-warn-100 text-warn-900',
  part_reopen_answered: 'bg-warn-100 text-warn-900',
  // 🔑 AMBER, NOT SUCCESS — and not danger either. Somebody the couple trusted
  // changed something on their board. Nothing is wrong, and nothing is
  // settled: the whole point of the notice is that there is a Reject button at
  // the other end of it, so it must not read as an announcement they can skip.
  colour_changed_in_lane: 'bg-warn-100 text-warn-900',
  // Danger, not warn: this one asks whether a celebration may be erased.
  deletion_request_received: 'bg-danger-100 text-danger-900',
  deletion_request_nudge: 'bg-danger-100 text-danger-900',
  deletion_request_agreed: 'bg-success-200 text-success-900',
  deletion_request_declined: 'bg-warn-100 text-warn-900',
  // Danger: this one either removed a celebration or refused to.
  event_deletion_answered: 'bg-danger-100 text-danger-900',
  // A changed guest-count charge needs the couple's attention/confirm → amber.
  pax_surcharge_changed: 'bg-warn-100 text-warn-900',
  // An invited vendor accepting/claiming = a positive arrival → emerald.
  vendor_joined: 'bg-success-100 text-success-800',
  vendor_invite_declined: 'bg-danger-100 text-danger-800',
  // An editorial/sponsored decision is informational → sky.
  editorial_decision: 'bg-sky-100 text-sky-800',
  // Being featured in the showcase is celebratory → emerald.
  showcase_featured: 'bg-success-200 text-success-900',
  // A declined guest request is a soft negative → muted ink, matching
  // inquiry_declined (the other "your request was declined, no leak" type).
  guest_claim_rejected: 'bg-ink/10 text-ink/70',
  // Phase 2 PR-B (2026-06-20) — payment-lifecycle tones.
  // "Your payment plan is ready" = an informational, positive next-step → sky
  // (matches chat_message / the informational register).
  payment_info_sent: 'bg-sky-100 text-sky-800',
  // A supplier asking for money = something the couple has to DO → amber, the
  // same action-needed register as payment_logged on the other side of the
  // same conversation.
  vendor_payment_asked: 'bg-warn-100 text-warn-900',
  // A supplier saying they gave money back = information, nothing to do → sky, the informational register.
  client_refund_recorded: 'bg-sky-100 text-sky-800',
  // A guest saying they sent a gift = information, nothing to do here → sky.
  guest_gift_told: 'bg-sky-100 text-sky-800',
  work_credit: 'bg-sky-100 text-sky-800',
  shop_team_invite: 'bg-warn-100 text-warn-900', // a yes or no is waited on
  // Being chosen is good news the couple must ACT on before somebody else is
  // picked — amber, the action-needed register, not the celebratory one.
  waitlist_picked: 'bg-warn-100 text-warn-900',
  // Amber, not red: the money is still there. Red is for something already lost.
  vendor_credit_expiring: 'bg-warn-100 text-warn-900',
  vendor_plan_gift_ending: 'bg-warn-100 text-warn-900',
  // A logged payment awaiting the vendor's confirm = action-needed → amber.
  payment_logged: 'bg-warn-100 text-warn-900',
  // A confirmed payment = a positive money-in confirmation → emerald
  // (matches order_paid / vendor_tokens_credited).
  payment_confirmed: 'bg-success-100 text-success-800',
  // The whole plan settled = the strongest positive close → emerald.
  payment_cleared: 'bg-success-200 text-success-900',
  // The couple confirmed receipt = a positive close to the booking + an invite
  // to add a moment to their story → emerald (matches booking_confirmed).
  completion_accepted: 'bg-success-200 text-success-900',
  // A new paid order/subscription awaiting admin reconciliation = action-needed
  // → amber (same register as the vendor_token_purchase_pending it replaces here).
  order_awaiting_reconciliation: 'bg-warn-100 text-warn-900',
  // A plan going live = a positive money-in confirmation → emerald (matches
  // order_paid / the vendor_tokens_credited it replaces here).
  subscription_activated: 'bg-success-200 text-success-900',
  // The couple sharing their mood board = a positive, informational arrival in
  // the vendor's tray → sky (matches editorial_decision / the informational register).
  mood_board_share: 'bg-sky-100 text-sky-800',
  // A gift is good news arriving → the gold accent (`terracotta` IS gold here).
  gift: 'bg-terracotta-100 text-terracotta-900',
  couple_photo_shared: 'bg-sky-100 text-sky-800',
  couple_photo_answered: 'bg-sky-100 text-sky-800',
  vendor_feature_suggested: 'bg-terracotta-100 text-terracotta-900',
  // Setnayan AI guard delivery (2026-07-09). Both are "action needed, not an
  // error" — amber, matching review_request / payment_logged. A payment coming
  // due or a budget/document flag needs the couple's attention, but nothing has
  // gone wrong yet (that register belongs to rose/danger).
  ai_payment_due: 'bg-warn-100 text-warn-900',
  ai_guard_alert: 'bg-warn-100 text-warn-900',
  // A confirmed meeting = a positive close-of-scheduling → emerald (matches
  // booking_confirmed / the confirmation register).
  appointment_reminder: 'bg-success-100 text-success-800',
  // A new chapter from someone you follow = a positive, informational arrival
  // (the audience-layer engagement signal) → sky, matching chat_message / the
  // informational register.
  new_chapter_from_followed: 'bg-sky-100 text-sky-900',
  // Creator-collab signals — the same warm register as bookings/partnerships.
  creator_offer_received: 'bg-amber-100 text-amber-900',
  creator_offer_responded: 'bg-amber-100 text-amber-900',
  // The creator's payoff signal ("inquiries driven" ticked up) — same warm
  // collab register as the offer pair.
  chapter_drove_inquiry: 'bg-amber-100 text-amber-900',
  // People · connections. The ask needs an ANSWER from the reader, so it takes
  // the same terracotta "you're being asked" register as rsvp_received rather
  // than an informational blue. The confirmation is a settled good thing, so it
  // takes the emerald the other mutual-yes signals use.
  connection_request: 'bg-terracotta/15 text-terracotta-700',
  connection_confirmed: 'bg-success-100 text-success-800',
  // Informational / social → sky, the same register as chat_message.
  samahan_story: 'bg-sky-100 text-sky-800',
  samahan_message: 'bg-sky-100 text-sky-800',
  samahan_join: 'bg-sky-100 text-sky-800',
  /*
    Neutral, not danger and not success. Nothing has gone wrong for the
    supplier and nothing is owed by them — a person exercised a right and we
    honoured it. A red badge would read as an accusation.
  */
  guest_takedown_honored: 'bg-ink/15 text-ink/70',
  // Warn: the card (or a photo on it) is off until the supplier acts on the reason.
  service_card_moderated: 'bg-warn-100 text-warn-900',
  // Neutral: a review ended. It is news, never an accusation.
  article_moderated: 'bg-ink/15 text-ink/70',
  /*
    Success, and nothing else would be honest: the shop owed a fee and owes it
    no longer. Amber would read as "action needed" on a receipt with no action
    in it, which is the failure this whole lane keeps paying for in reverse.
  */
  booking_fee_waived: 'bg-success-100 text-success-900',
  // An answer is owed within 3 days — amber, the "action needed" tone.
  date_change_requested: 'bg-warn-100 text-warn-900',
  date_change_answered: 'bg-sky-100 text-sky-800',
  date_change_closed: 'bg-ink/10 text-ink/60',
  // Information, nothing to decide (Q8).
  date_moved: 'bg-sky-100 text-sky-800',
  // Warn, not error: nothing is broken — the pot is spent and can be refilled.
  papic_pool_spent: 'bg-warn-100 text-warn-900',
  // A settled good thing, done for them — the mutual-yes emerald.
  cohost_added: 'bg-success-100 text-success-800',
  // An invitation to answer — the same informational sky as rsvp_received.
  event_invitation: 'bg-sky-100 text-sky-800',
  // A supplier is waiting on a yes or no → amber, the "action needed" tone.
  schedule_change_requested: 'bg-warn-100 text-warn-900',
  // Good news for the supplier, but not a booking — success, like an agreement.
  quote_accepted: 'bg-success-100 text-success-900',
  // A no the supplier can answer with another quote → amber, like every other no.
  quote_declined: 'bg-warn-100 text-warn-900',
  // An answer that can be yes or no (a decline carries its reason) → the neutral info tone, never a verdict colour.
  supplier_request_answered: 'bg-sky-100 text-sky-800',
  // What they asked for is ready — a settled good thing, like an agreement.
  event_type_added: 'bg-success-100 text-success-800',
  // What we promised on /refunds, done — settled, like an agreement.
  service_became_credits: 'bg-success-100 text-success-800',
  service_moved_to_event: 'bg-success-100 text-success-800',
  // Money waiting on a yes → the same action-needed amber as a payment ask. The
  // answer can be yes or no, so it takes amber too rather than claim a verdict
  // the type alone does not carry (same reasoning as part_reopen_answered).
  change_order_proposed: 'bg-warn-100 text-warn-900',
  change_order_answered: 'bg-warn-100 text-warn-900',
  // News the supplier acts on at the venue (a new time), not a yes or no → the informational sky.
  control_room_note: 'bg-warn-100 text-warn-900',
  schedule_shifted: 'bg-sky-100 text-sky-800',
  // Already applied; the owner MAY undo it — news, not a yes-or-no ask → the informational sky.
  mood_board_changed: 'bg-sky-100 text-sky-800',
  // A helper waits on the hosts' answer → the action-needed amber, like every other ask.
  access_more_asked: 'bg-warn-100 text-warn-900',
  // News the supplier plans around (which chapters), not a yes or no → the informational sky.
  supplier_where_changed: 'bg-sky-100 text-sky-800',
  claim_access_answered: 'bg-sky-100 text-sky-800',
  access_answered: 'bg-sky-100 text-sky-800',
  change_requested: 'bg-warn-100 text-warn-900',
  change_answered: 'bg-sky-100 text-sky-800',
  // Good news for the supplier, not a yes or no → the informational sky.
  found_you_lead: 'bg-sky-100 text-sky-800',
  // Waiting on an admin's answer → the action-needed amber, like every other ask.
  fee_dispute_opened: 'bg-warn-100 text-warn-900',
  fee_dispute_answered: 'bg-sky-100 text-sky-800',
  // Waiting on the coordinator's Accept → the action-needed amber, like every other ask.
  coordinator_invited: 'bg-warn-100 text-warn-900',
  // A payment waits on the hosts → the action-needed amber.
  coordinator_reminded_payment: 'bg-warn-100 text-warn-900',
  // A deadline on the couple's own originals → the action-needed amber.
  papic_originals_reminder: 'bg-warn-100 text-warn-900',
  // A file about to be deleted → the action-needed amber, like the originals reminder.
  countdown_video_expiring: 'bg-warn-100 text-warn-900',
  // A supplier waits on the couple's answers → the action-needed amber, like every other ask.
  supplier_questions_sent: 'bg-warn-100 text-warn-900',
  // A report waits on an admin → the action-needed amber, like every other ask.
  supplier_report: 'bg-warn-100 text-warn-900',
  // A card in the chat to look at, nothing waits on it → the chat's own informational sky.
  service_card_shared: 'bg-sky-100 text-sky-800',
  // An account hold — something the person must know about, not an ask → the action-needed amber; the lift → sky.
  account_suspended: 'bg-warn-100 text-warn-900',
  account_unsuspended: 'bg-sky-100 text-sky-800',
  // A badge earned — the celebratory green the booked/paid moments wear.
  badge_earned: 'bg-success-200 text-success-900',
  seal_awarded: 'bg-success-200 text-success-900',
  card_badge_earned: 'bg-success-200 text-success-900',
  payment_rail_down: 'bg-danger-100 text-danger-800',
  // A reminder you set yourself on a chat message → sky, the chat_message register.
  chat_reminder: 'bg-sky-100 text-sky-800',
  // A reply to your post or reply: social and informational → the sky, as chat_message.
  article_reply: 'bg-sky-100 text-sky-800',
  // The supplier is waiting on to answer yes or no → the action-needed amber, like every other ask.
  schedule_ask: 'bg-warn-100 text-warn-900',
  // An answer, already settled → the informational sky.
  schedule_ask_answered: 'bg-sky-100 text-sky-800',
  supplier_where_asked: 'bg-sky-100 text-sky-800',
  supplier_part_changed: 'bg-sky-100 text-sky-800',
  // News a guest plans their day around, not a yes or no → the informational sky.
  schedule_released: 'bg-sky-100 text-sky-800',
};

export type NotificationRow = {
  notification_id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  related_url: string | null;
  read_at: string | null;
  created_at: string;
  /**
   * The event the notice is about (migration 20271238868040, derived from `related_url` by the writer). Null for an
   * account / shop / HQ notice — and for an event notice whose event was removed (ON DELETE SET NULL). Optional so a
   * lab's hand-written row may leave it out; `lib/notification-place.ts` reads a missing one as null.
   */
  event_id?: string | null;
};

const PESO_FIGURE = /(?:₱|\bPHP)\s?-?\d[\d,]*(?:\.\d+)?/gi;

/** A shop's notice with every amount in it said as "an amount". */
export function noticeWithoutAmounts<T extends Pick<NotificationRow, 'title' | 'body' | 'related_url'>>(n: T): T {
  if (!n.related_url?.startsWith('/vendor-dashboard')) return n;
  const words = (s: string | null) => s?.replace(PESO_FIGURE, 'an amount') ?? s;
  return { ...n, title: words(n.title) as T['title'], body: words(n.body) as T['body'] };
}

/**
 * A shop's notice keeps the words it was sent with, and a role can change after it. Somebody whose every seat is closed to
 * a client's quotes and payments (`client_money`) reads it without the amounts; one seat that opens them, or a shop of
 * their own, keeps them. Asked only when a listed notice has an amount. Seats that could not be read count as closed.
 */
async function withoutClosedAmounts(supabase: SupabaseClient, userId: string, items: NotificationRow[]): Promise<NotificationRow[]> {
  if (!items.some((n) => noticeWithoutAmounts(n).body !== n.body || noticeWithoutAmounts(n).title !== n.title)) return items;
  const [seats, shops] = await Promise.all([
    supabase.from('vendor_team_members').select('role,duty').eq('user_id', userId).is('deactivated_at', null),
    supabase.from('vendor_profiles').select('vendor_profile_id').eq('user_id', userId).limit(1),
  ]);
  if (seats.error) logQueryError('readOwnNotifications (seats)', seats.error, { user_id: userId }, 'graceful_degrade');
  if (shops.error) logQueryError('readOwnNotifications (shops)', shops.error, { user_id: userId }, 'graceful_degrade');
  const opens = ((seats.data ?? []) as { role: string; duty: string | null }[]).some(
    (s) => s.role === 'owner' || dutyMay(isVendorDuty(s.duty) ? s.duty : s.duty ? 'helper' : dutyOfRank(s.role), 'client_money'),
  );
  return opens || (shops.data ?? []).length > 0 ? items : items.map(noticeWithoutAmounts);
}

/**
 * Your own notifications, or `unread: true` when they could not be read (A6-15). A missing relation (code before SQL by
 * one push cycle) is a failed read like any other: it is said as "couldn't load", never drawn as "Nothing yet." — an
 * empty list would tell a supplier no couple wrote. Logged either way.
 */
export async function readOwnNotifications(
  supabase: SupabaseClient,
  userId: string,
  limit = 50,
  /**
   * Kinds this tray lists only when the notice opens a shop screen (the shop's tray passes `COUPLE_ONLY_NOTICE_TYPES`): a bill
   * for the shop has the same kind as a host's own order. Filtered in the read, so `limit` counts only what is shown.
   */
  exceptTypes: readonly NotificationType[] = [],
): Promise<{ items: NotificationRow[]; unread: boolean }> {
  let query = supabase
    .from('notifications')
    .select('notification_id,user_id,type,title,body,related_url,read_at,created_at,event_id')
    .eq('user_id', userId);
  if (exceptTypes.length > 0) query = query.or(`type.not.in.(${exceptTypes.join(',')}),related_url.like./vendor-dashboard/*`);
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    logQueryError(
      'fetchOwnNotifications',
      error,
      { user_id: userId, limit, missing_relation: isMissingRelationError(error) },
      'graceful_degrade',
    );
    return { items: [], unread: true };
  }
  return { items: await withoutClosedAmounts(supabase, userId, (data ?? []) as NotificationRow[]), unread: false };
}

/**
 * The same read for callers that draw a thrown read as a failure (the bell says it; the pages' error boundary says it).
 * It throws on EVERY refused read — a missing relation included — so no caller can turn a failure into an empty list.
 */
export async function fetchOwnNotifications(
  supabase: SupabaseClient,
  userId: string,
  limit = 50,
): Promise<NotificationRow[]> {
  const r = await readOwnNotifications(supabase, userId, limit);
  if (r.unread) throw new Error('fetchOwnNotifications failed: the notifications could not be read');
  return r.items;
}

// Wrapped in React `cache()` so the dashboard chrome's unread-bell badge
// (shown in both the outer layout AND the per-event layout AND queried again
// inside the home page) reduces from 3 count(*) queries per nav down to one.
//
// 4th hotfix pass (2026-05-23): countUnread sits on the chrome path of
// EVERY authenticated dashboard surface — outer DashboardLayout, inner
// per-event layout, and home page bell. A silent failure here would
// mean the badge reads 0 (acceptable), but a thrown Postgres error
// would crash the entire /dashboard/[eventId]/* subtree including the
// guests page that's been failing for 4 hotfix cycles. Capture the
// error explicitly, log it, fall back to 0. Never throw from chrome.
export const countUnread = cache(async (
  supabase: SupabaseClient,
  userId: string,
): Promise<number> => {
  const { count, error } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) {
    logQueryError(
      'countUnread',
      error,
      { user_id: userId },
      'graceful_degrade',
    );
    return 0;
  }
  return count ?? 0;
});

/**
 * The unread count for the BELL's own re-reads in the browser — `null` when it could not be read.
 *
 * 🔒 `countUnread` above answers 0 on a refused read, which is right for the server chrome it was written for (a
 * thrown error there takes a whole dashboard subtree down) but wrong for a re-read: the badge would replace a real
 * "3" with nothing — a false 0 — on every venue Wi-Fi blip. The badge's poll (`startCountPoll`, lib/tab-return.ts)
 * leaves the drawn count alone when this answers `null`.
 */
export async function readUnreadNotificationCount(
  supabase: SupabaseClient,
  userId: string,
  /** 📶 Told WHY a read failed — `network` when it never reached the database (no HTTP answer). The answer is still `null`. */
  onFail?: (why: UnreadReadFailure) => void,
): Promise<number | null> {
  try {
    const { count, error, status } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('read_at', null);
    if (error) {
      // Recorded, then answered "unknown" — the bell keeps what it drew.
      logQueryError('readUnreadNotificationCount', error, { user_id: userId }, 'graceful_degrade');
      onFail?.({ network: isNetworkReadFailure(error, status), detail: readFailureDetail(error) });
      return null;
    }
    if (typeof count !== 'number') onFail?.({ network: false, detail: 'no count' });
    return typeof count === 'number' ? count : null;
  } catch (caught) {
    logQueryError('readUnreadNotificationCount (threw)', caught instanceof Error ? caught : new Error(String(caught)), { user_id: userId }, 'graceful_degrade');
    onFail?.({ network: isNetworkReadFailure(caught) || caught instanceof TypeError, detail: readFailureDetail(caught) });
    return null;
  }
}

/**
 * Unread notifications of these types written in the last `withinMs` — the ones that change what an OPEN page should
 * show (made a host · invited to an event). The bell asks this only when its count goes UP, and refreshes the page
 * when it sees one it has not seen. `null` = could not read (refresh nothing).
 */
export async function readRecentUnreadOfTypes(
  supabase: SupabaseClient,
  userId: string,
  types: readonly NotificationType[],
  withinMs: number,
): Promise<string[] | null> {
  try {
    const since = new Date(Date.now() - withinMs).toISOString();
    const { data, error } = await supabase
      .from('notifications')
      .select('notification_id')
      .eq('user_id', userId)
      .is('read_at', null)
      .in('type', types as NotificationType[])
      .gte('created_at', since)
      .limit(20);
    if (error) {
      logQueryError('readRecentUnreadOfTypes', error, { user_id: userId }, 'graceful_degrade');
      return null;
    }
    if (!Array.isArray(data)) return null;
    return data.map((r) => (r as { notification_id: string }).notification_id);
  } catch (caught) {
    logQueryError('readRecentUnreadOfTypes (threw)', caught instanceof Error ? caught : new Error(String(caught)), { user_id: userId }, 'graceful_degrade');
    return null;
  }
}

export function relativeTime(iso: string, now = new Date()): string {
  const ms = now.getTime() - new Date(iso).getTime();
  if (ms < 60_000) return 'just now';
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h ago`;
  if (ms < 7 * 86_400_000) return `${Math.floor(ms / 86_400_000)}d ago`;
  return new Date(iso).toLocaleDateString();
}

/**
 * The time on a notice ROW — `relativeTime` without " ago" (owner 2026-10-25, the bell's pop-over and its "View all"
 * page: "18h", never "18h ago"). Days run on to a month (the approved drawing reads "8d", "9d"), then a short date.
 */
export function relativeTimeShort(iso: string, now = new Date()): string {
  const ms = now.getTime() - new Date(iso).getTime();
  if (ms < 60_000) return 'just now';
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m`;
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h`;
  if (ms < 30 * 86_400_000) return `${Math.floor(ms / 86_400_000)}d`;
  return new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
}

/** A notice from the last 24 hours sits under "Today" — the same notices whose time reads in minutes or hours. */
export function isTodayNotice(iso: string, now = new Date()): boolean {
  return now.getTime() - new Date(iso).getTime() < 86_400_000;
}

/**
 * THE TYPE'S SHORT NAME — the row icon's accessible name (owner 2026-10-25: the coloured type pill left the pixels;
 * the type lives in the icon's aria-label). The six families the approved drawing names are shortened; every other
 * type keeps its `NOTIFICATION_TYPE_LABEL`.
 */
export const NOTIFICATION_TYPE_SHORT_LABEL: Partial<Record<NotificationType, string>> = {
  rsvp_received: 'RSVP',
  chat_message: 'Message',
  chat_message_in_app: 'Message',
  guest_day_message: 'Message',
  control_room_note: 'Note',
  samahan_message: 'Message',
  order_quoted: 'Order',
  order_paid: 'Order',
  order_cancelled: 'Order',
  order_awaiting_reconciliation: 'Order',
  payment_matched: 'Payment',
  payment_rejected: 'Payment',
  payment_refunded: 'Payment',
  payment_resubmit_requested: 'Payment',
  payment_info_sent: 'Payment',
  payment_logged: 'Payment',
  payment_confirmed: 'Payment',
  payment_cleared: 'Payment',
  vendor_payment_asked: 'Payment',
  client_refund_recorded: 'Payment',
  guest_gift_told: 'Gift',
  work_credit: 'Supplier',
  shop_team_invite: 'Team',
  guest_claim_pending: 'Guest request',
  guest_claim_rejected: 'Guest request',
  event_auto_surfaced: 'Added',
  cohost_added: 'Added',
  connection_request: 'Added',
  access_more_asked: 'Access',
  article_reply: 'Articles',
};

export function notificationShortLabel(type: NotificationType): string {
  return NOTIFICATION_TYPE_SHORT_LABEL[type] ?? NOTIFICATION_TYPE_LABEL[type] ?? 'Notification';
}

/** The round mark at the start of a notice row. Names, not components: this module stays free of React. */
export type NotificationIcon =
  | 'bell'
  | 'user-check'
  | 'message'
  | 'user-plus'
  | 'receipt'
  | 'check'
  | 'sparkle'
  | 'calendar'
  | 'image'
  | 'star'
  | 'shield'
  | 'gift';

export const NOTIFICATION_TYPE_ICON: Partial<Record<NotificationType, NotificationIcon>> = {
  rsvp_received: 'user-check',
  chat_message: 'message',
  chat_message_in_app: 'message',
  guest_day_message: 'message',
  samahan_message: 'message',
  vendor_inquiry_received: 'message',
  inquiry_accepted: 'message',
  inquiry_declined: 'message',
  inquiry_awaiting_reply: 'message',
  inquiry_no_response: 'message',
  help_ticket_replied: 'message',
  guest_claim_pending: 'user-plus',
  guest_claim_rejected: 'user-plus',
  connection_request: 'user-plus',
  connection_confirmed: 'user-check',
  supplier_request_answered: 'message',
  event_type_added: 'sparkle',
  service_became_credits: 'image',
  service_moved_to_event: 'receipt',
  vendor_joined: 'user-plus',
  samahan_join: 'user-plus',
  order_quoted: 'receipt',
  order_paid: 'receipt',
  order_cancelled: 'receipt',
  order_awaiting_reconciliation: 'receipt',
  quote_accepted: 'receipt',
  quote_declined: 'receipt',
  change_order_proposed: 'receipt',
  pax_surcharge_changed: 'receipt',
  change_order_answered: 'receipt',
  booking_fee_waived: 'receipt',
  fee_dispute_opened: 'receipt',
  fee_dispute_answered: 'receipt',
  payment_info_sent: 'receipt',
  vendor_payment_asked: 'receipt',
  client_refund_recorded: 'receipt',
  ai_payment_due: 'receipt',
  payment_matched: 'check',
  payment_confirmed: 'check',
  payment_cleared: 'check',
  payment_logged: 'check',
  payment_rejected: 'receipt',
  payment_refunded: 'receipt',
  payment_resubmit_requested: 'receipt',
  booking_confirmed: 'check',
  lock_request_agreed: 'check',
  completion_accepted: 'check',
  event_auto_surfaced: 'sparkle',
  cohost_added: 'sparkle',
  event_invitation: 'sparkle',
  showcase_featured: 'sparkle',
  date_change_requested: 'calendar',
  date_change_answered: 'calendar',
  date_change_closed: 'calendar',
  date_moved: 'calendar',
  schedule_suggestion: 'calendar',
  schedule_change_requested: 'calendar',
  control_room_note: 'message',
  schedule_shifted: 'calendar',
  mood_board_changed: 'image',
  supplier_where_changed: 'calendar',
  supplier_part_changed: 'calendar',
  schedule_released: 'calendar',
  coordinator_invited: 'user-plus',
  coordinator_reminded_payment: 'bell',
  schedule_ask: 'calendar',
  schedule_ask_answered: 'calendar',
  supplier_where_asked: 'calendar',
  papic_originals_reminder: 'image',
  countdown_video_expiring: 'image',
  supplier_questions_sent: 'message',
  supplier_report: 'message',
  service_card_shared: 'message',
  appointment_reminder: 'calendar',
  photo_delivery_complete: 'image',
  photo_delivery_failed: 'image',
  guest_takedown_honored: 'image',
  service_card_moderated: 'image',
  article_moderated: 'message',
  review_request: 'star',
  review_received: 'star',
  badge_earned: 'gift',
  seal_awarded: 'gift',
  card_badge_earned: 'gift',
  payment_rail_down: 'shield',
  chat_reminder: 'message',
  article_reply: 'message',
  vendor_review_reply: 'star',
  security_alert: 'shield',
  gift: 'gift',
  guest_gift_told: 'gift',
  work_credit: 'user-plus',
  shop_team_invite: 'user-plus',
  couple_photo_shared: 'image',
  couple_photo_answered: 'image',
  access_more_asked: 'user-plus',
};

export function notificationIcon(type: NotificationType): NotificationIcon {
  return NOTIFICATION_TYPE_ICON[type] ?? 'bell';
}
