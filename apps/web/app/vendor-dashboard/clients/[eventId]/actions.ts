'use server';

import { runBookingEnd } from '@/lib/booking-end.server';
import { NO_FIRST_PAYMENT_WORDS } from '@/lib/first-payment-once';
import { whyNoFirstPayment } from '@/lib/first-payment-there.server';
import { isTheSameRow, repeatOf, sentRowId } from '@/lib/sent-once';
import { repeatFlag } from '@/lib/sent-once-words';
import { PRICE_SEEN_FIELD, priceSeenOf } from '@/lib/ask-facts';
import { feeBaseTotalPhp } from '@/lib/booking-fee-disclosure.server';
import { readShopsMainLine } from '@/lib/shops-main-line';
import { readRegisteredAfter } from '@/lib/registered-after';
import { papicCardHref } from '@/lib/papic-home-href';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { tellIfThisBookingIsAPlace } from '@/lib/place-moved.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { openTheCoordinatorsSeatForBooking } from '@/lib/coordinator-grant';
import { runDepositAcknowledgedEffects } from '@/lib/deposit-acknowledged-effects.server';
import { areBookingsOpen } from '@/lib/bookings-open.server';
import { mintBookingFeeForBooking, type BookingFeeMintOutcome } from '@/lib/booking-fee-mint.server';
import { orderOfTheYesBill, referenceOfTheYesBill } from '@/lib/yes-lands-on-pay.server';
import { paysThisFeeForTheShop } from '@/lib/shop-fee-pay.server';
import { yesLandsOnPayHref } from '@/lib/yes-lands-on-pay';
import { shopFeePayer } from '@/lib/shop-money-people.server';
import { fetchDueFeeBills, FEE_BILLS_UNREADABLE } from '@/lib/booking-fee-disclosure.server';
import { overdueTopUps } from '@/lib/booking-fee-top-up';
import { bookingShopHasOverdueFee } from '@/lib/booking-fee-overdue.server';
import { manilaToday as manilaTodayYmd } from '@/lib/std-views';
import { type CompletionEvent } from '@/lib/completion-handshake';
import { EVENT_DAYS_COLUMNS } from '@/lib/event-date-words';
import { isBeforeEventDay, markableFrom } from '@/lib/supplier-completion-card';
import { mintLeftAnUnpaidBill } from '@/lib/couple-booked-and-settled';
import { emitNotification } from '@/lib/notification-emit';
import { narrowEventDateAfterAgreement } from '@/lib/date-narrowing.server';
import { formatCandidateDate } from '@/lib/candidate-dates';
import { formatPhp } from '@/lib/php';
import { postThreadSystemLine } from '@/lib/chat-system-line.server';
import { backstageSetLine, timeAskLine } from '@/lib/schedule-time-ask';
import { paymentAskedLine } from '@/lib/chat-gap-lines';
import { LOCK_AGREE_FEE_HELD, LOCK_AGREE_FEE_THEIRS, lockAgreeHallsParam, lockAnswerReturnTo } from '@/lib/lock-answer-notice';
import { heldServiceOfAsk } from '@/lib/service-plan-hold.server';
import { closedDayOfAsk } from '@/lib/closed-day.server';
import { fullSchedulesOfAsk } from '@/lib/schedule-pools';
import { readTwice } from '@/lib/read-twice';
import { shortDayWords, waitlistMessage } from '@/lib/day-check';
import { sendChatMessageCore } from '@/lib/chat-send';
import { tellCoupleLockRequestExpired } from '@/lib/lock-request-notices.server';
import {
  changeOrderAnsweredNotice,
  changeOrderLine,
  type ChangeOrderForNotice,
} from '@/lib/change-order-notice';
import { raiseShopChangeOrder } from '@/lib/shop-change-order.server';
import { floorFlagOf, floorFlagWords } from '@/lib/change-floor';
import { freezePaymentPlanAfterSupplierAgreed } from '@/lib/booking-payment-plan.server';
import { revalidationTarget } from '@/lib/return-path';
import { changeAnswerReturnTo, depositAnswerReturnTo, vendorClientSurfaceHref } from '@/lib/vendor-client-return';
import { isRelationshipWorkspaceEnabled } from '@/lib/relationship-workspace-flag';
import { uploadPublicAsset } from '@/lib/storage';
import { recordServerShopUpload } from '@/lib/supplier-storage.server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { canManageVendor, clientChangeRefusal, mayChangeClient, mayOnProfile, resolveVendorRole } from '@/lib/vendor-role';
import { callerEventFeeBlocksAction } from '@/lib/caller-event-fee-gate.server';
import { isSupplierDateAnswer } from '@/lib/date-change';
import { answerDateChange } from '@/lib/date-change.server';
import { createVendorChallenge } from '@/lib/papic-games';
import { notifyScheduleRequest, notifySupplierTimes } from '@/lib/schedule-request-notify.server';
import { whereAskRefusalWords } from '@/lib/supplier-where';
import { settleAfterAsking } from '@/lib/schedule-suggestion-decide.server';
import { answerScheduleAsk } from '@/lib/schedule-ask.server';
import { isNoteOnlySuggestion } from '@/lib/schedule-ros';
import { shiftWall } from '@/lib/schedule-chapters';
import { crewFromText, momentMinutes, momentStartIn, timesRequests } from '@/lib/supplier-schedule';
import { isOwnClock, supplierTimesNotice, whoSetsTheTimes } from '@/lib/supplier-own-times';
import { logQueryError } from '@/lib/supabase/error-detect';
import { shopPlusGate } from '@/lib/shop-plus-gate.server';
import { agreeGiftCodesOrPrefill, recordAgreeGifts } from '@/lib/agree-gifts.server';
import { giftStoreHref } from '@/lib/agree-gifts';
import { tellOwnerTheGiftIsMissing } from '@/lib/gift-stop-notice.server';
import { routes } from '@/lib/routes';
import { resolveOwnBookingId } from './own-booking.server';

/**
 * Vendor Suggest flow on the shared day-of timeline — feature-access program
 * Phase 3 (corpus 03_Strategy/Feature_Access_By_Vendor_Category_2026-06-12.md
 * § 4). Vendors PROPOSE changes; the couple (or a delegate with schedule
 * edit) approves or declines on the couple's Schedule page. No direct vendor
 * writes to event_schedule_blocks — RLS enforces the booked gate + own-org
 * authorship on the suggestion row itself, and (since 2026-10-03) that an
 * edit or a delete is asked only about the supplier's OWN items.
 */

function nullIfBlank(raw: FormDataEntryValue | null, max = 200): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim().slice(0, max);
  return t.length > 0 ? t : null;
}

function parseDatetimeLocal(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

/**
 * Vendor-side completion handshake (Event Lifecycle Menu §6.1, step 1). The
 * vendor marks their service complete → the couple is asked to confirm receipt
 * (which unlocks the review + galleries; a 7-day silence auto-confirms). Verifies
 * the caller's vendor profile owns the event_vendors row, writes via the admin
 * client (the completion columns have no vendor-update RLS path), idempotent, and
 * notifies the couple best-effort.
 */
export async function vendorMarkServiceComplete(formData: FormData) {
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string') throw new Error('Invalid input');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  // The write below runs with the service role, so the person's role is asked first.
  if (!(await mayChangeClient(supabase, user.id, profile.vendor_profile_id, eventId))) {
    redirect(
      vendorClientSurfaceHref(eventId, 'completion', {
        shellOn: isRelationshipWorkspaceEnabled(),
        query: { completed: 'notyours' },
      }),
    );
  }

  const admin = createAdminClient();
  const { row: ev, error: evError } = await readShopsMainLine<{
    vendor_id: string;
    vendor_name: string | null;
    completion_status: string | null;
    service_marked_complete_at: string | null;
  }>(admin, { eventId, vendorProfileId: profile.vendor_profile_id }, 'vendor_id, vendor_name, completion_status, service_marked_complete_at');
  // A refused read is not "no booking" — it is said as a failed save, never as "we couldn't find your booking".
  if (evError) {
    console.error(`[vendorMarkServiceComplete] could not read the booking for event_id=${eventId}:`, evError.message);
    redirect(
      vendorClientSurfaceHref(eventId, 'completion', {
        shellOn: isRelationshipWorkspaceEnabled(),
        query: { completed: 'error' },
      }),
    );
  }
  if (!ev)
    redirect(
      vendorClientSurfaceHref(eventId, 'completion', {
        shellOn: isRelationshipWorkspaceEnabled(),
        query: { completed: 'notyours' },
      }),
    );

  if (!ev.service_marked_complete_at && ev.completion_status !== 'confirmed') {
    // 📅 NOT BEFORE THE EVENT DAY (owner, 20 Dec 2026, "whatever you recommend"): the card hides the button before the
    // day (Manila) and the action refuses too — a posted form is not held back by a hidden button. A refused date read
    // marks nothing (said as the failed save); an event with no date is not held back. lib/supplier-completion-card.ts
    const { data: dayRow, error: dayError } = await admin
      .from('events')
      .select(EVENT_DAYS_COLUMNS)
      .eq('event_id', eventId)
      .maybeSingle();
    if (dayError) {
      console.error(`[vendorMarkServiceComplete] could not read the event day for event_id=${eventId}:`, dayError.message);
    }
    if (dayError || isBeforeEventDay(markableFrom(dayRow as CompletionEvent | null), manilaTodayYmd())) {
      redirect(
        vendorClientSurfaceHref(eventId, 'completion', {
          shellOn: isRelationshipWorkspaceEnabled(),
          query: { completed: dayError ? 'error' : 'early' },
        }),
      );
    }

    // 🧾 THE MARK IS READ BACK (post-wedding walk part 2, 20 Dec 2026). Supabase resolves with `{ error }` — it does not
    // throw — and this write was not looked at: a refused mark still told the supplier "Marked complete" and told the
    // couple to confirm a delivery that was never recorded. A refusal is now said on the card, and nobody is notified.
    // Every row of the shop here is marked: the lines of a package are finished when the package is.
    // Zero rows with no error is the second press of two (`.is(…, null)`): already marked, so nothing more to send.
    const { data: marked, error: markError } = await admin
      .from('event_vendors')
      .update({
        service_marked_complete_at: new Date().toISOString(),
        completion_status: 'vendor_marked',
      })
      .eq('event_id', eventId)
      .eq('marketplace_vendor_id', profile.vendor_profile_id)
      .is('service_marked_complete_at', null)
      .select('vendor_id');
    if (markError) {
      console.error(`[vendorMarkServiceComplete] the mark was refused for event_id=${eventId}:`, markError.message);
      redirect(
        vendorClientSurfaceHref(eventId, 'completion', {
          shellOn: isRelationshipWorkspaceEnabled(),
          query: { completed: 'error' },
        }),
      );
    }
    const newlyMarked = (marked ?? []).length > 0;
    const reviewAlreadyOpen = ev.status === 'delivered' || ev.status === 'complete';

    // EVERY couple member, not `.maybeSingle()`. That call ERRORS on two rows —
    // and an event with both partners on it has two — so `data` came back null
    // and the request to confirm delivery was sent to nobody, in silence, for
    // exactly the events with two hosts. Same fan-out as the notices below.
    const { data: members, error: membersError } = await admin
      .from('event_members')
      .select('user_id')
      .eq('event_id', eventId)
      .eq('member_type', 'couple');
    if (membersError) {
      console.error(
        `[vendorMarkServiceComplete] could not read who to tell for event_id=${eventId}:`,
        membersError.message,
      );
    }
    for (const m of newlyMarked ? (members ?? []) : []) {
      if (!m.user_id) continue;
      await emitNotification({
        userId: m.user_id,
        type: 'review_request',
        title: `${ev.vendor_name ?? 'Your supplier'} marked their service complete`,
        // The review may already be open (the 30-day fallback flipped the booking to delivered) — then nothing is "unlocked".
        body: reviewAlreadyOpen
          ? 'Your review is already open. Take a minute to tell others how it went.'
          : 'Confirm you received everything to unlock your review and photos.',
        relatedUrl: routes.dashboard.vendors.review(eventId, ev.vendor_id),
      });
    }
  }

  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
  // 📋 TODAY v2 (owner 18 Nov): marked ON a Today row → back to Today, ticked. The literal is compared exactly; the
  // posted value is never used as a path.
  if (formData.get('return_to') === '/vendor-dashboard') {
    revalidatePath('/vendor-dashboard');
    redirect('/vendor-dashboard?completed=1');
  }
  redirect(
    vendorClientSurfaceHref(eventId, 'completion', {
      shellOn: isRelationshipWorkspaceEnabled(),
      query: { completed: '1' },
    }),
  );
}

/** Said under the button that was pressed (`NotThroughForm`); every other answer moves to the page it belongs on. */
type DepositAnswer = { status: 'error'; message: string } | void;

/**
 * Vendor-side deposit acknowledgement (Deposit Reservation Lock-Free · Wave 3).
 * The couple recorded a deposit off-platform and the date is held; the vendor
 * confirms "deposit received" here. Single-winner + idempotent serialization
 * lives in the acknowledge_vendor_deposit SECURITY DEFINER RPC (SELECT … FOR
 * UPDATE + deposit_acknowledged_at-IS-NULL precondition), which also enforces
 * ownership (current_vendor_event_vendor_ids / is_admin) — so we forward
 * directly under the vendor's own RLS client. No money moves: acknowledge is a
 * signal, Setnayan never holds funds. Notifies the couple best-effort.
 */
export async function vendorAcknowledgeDeposit(formData: FormData): Promise<DepositAnswer> {
  const eventId = formData.get('event_id');
  const eventVendorId = formData.get('vendor_id');
  if (typeof eventId !== 'string' || typeof eventVendorId !== 'string') {
    throw new Error('Invalid input');
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // The answer is to a payment, so its row is asked for first: a yes starts the fee, gives the gift and locks the day.
  const notThere = await whyNoFirstPayment(supabase, createAdminClient(), eventVendorId);
  if (notThere) return { status: 'error', message: NO_FIRST_PAYMENT_WORDS[notThere] };

  const { data, error } = await supabase.rpc('acknowledge_vendor_deposit', {
    p_event_vendor_id: eventVendorId,
  });

  // Notify the couple only on a fresh acknowledgement (status 'ok'); a re-call
  // ('already') stays silent. Best-effort — never blocks the ack itself.
  const env = (data ?? {}) as { status?: string };
  // Removed while this was pressed: the mark went with it, and nothing was confirmed.
  if (!error && env.status === 'not_recorded') return { status: 'error', message: NO_FIRST_PAYMENT_WORDS.takenBack };
  if (!error && env.status === 'ok') {
    try {
      const admin = createAdminClient();
      const { data: ev } = await admin
        .from('event_vendors')
        .select('vendor_name')
        .eq('vendor_id', eventVendorId)
        .maybeSingle();
      const vendorName = (ev as { vendor_name?: string } | null)?.vendor_name ?? 'Your supplier';
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', eventId)
        .eq('member_type', 'couple');
      for (const m of members ?? []) {
        if (!m.user_id) continue;
        await emitNotification({
          userId: m.user_id,
          type: 'payment_confirmed',
          title: `${vendorName} confirmed your payment`,
          body: 'Your date is locked in — the supplier confirmed they received your payment.',
          relatedUrl: `${routes.dashboard.vendors.workspace(eventId, eventVendorId)}?tab=payments`,
        });
      }
    } catch (e) {
      console.error('[vendorAcknowledgeDeposit] couple notify failed:', e);
    }

    // ────────────────────────────────────────────────────────────────────
    // THE HANDSHAKE COMPLETES HERE (owner 2026-07-27, ruling 5 of 5).
    //
    // "when vendor accepts the payment, the schedule is now locked" — and the
    // vendor "will be billed for the syncing fee alongside accepting it". So
    // this single transition owns BOTH: the money and the reservation.
    //
    // Idempotency is FREE: `acknowledge_vendor_deposit` is single-winner and
    // returns status:'already' on re-call, so this runs at most once per
    // booking from this door. It is additionally fail-soft — the acknowledge
    // has already COMMITTED and must never roll back or throw before the
    // redirect below. A vendor's confirmation is not allowed to fail because a
    // fee or a pool row misbehaved.
    //
    // 🔑 THE EFFECTS LIVE IN ONE MODULE, NOT HERE (2026-09-18). This used to be
    // an inline block — resolve the anchor, collect the fee, acquire the pool —
    // and it was the ONLY place those ran. The payment card's "Confirm"
    // (`confirmVendorPayment`) acknowledges the same deposit through
    // `confirm_vendor_payment`, and the first real booking went through THAT
    // door: acknowledged, emailed, and never billed, with nothing logged. Every
    // door now calls `runDepositAcknowledgedEffects`, which reads `event_id`
    // off the row (never from this form) and records every outcome.
    // ────────────────────────────────────────────────────────────────────
    try {
      await runDepositAcknowledgedEffects(createAdminClient(), {
        eventVendorId,
        door: 'clients_card',
      });
    } catch (e) {
      console.error('[vendorAcknowledgeDeposit] acknowledge effects threw:', e);
    }
  }

  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
  const flag = error ? 'error' : env.status ?? 'ok';
  /*
    ── LAND WHERE THEY PRESSED IT (owner, live, 2026-09-20: "clicked confirmed
       and it just bounced to the chat page") ─────────────────────────────────
    This redirected to `/vendor-dashboard/clients/<id>?deposit_ack=ok`, which
    carries a notice but NO `?tab=` — and a tab-less landing on that page is a
    landing on the conversation, which it forwards to the thread (#5614). The
    confirm had worked, the fee had opened, and the supplier was moved to a
    screen that mentions none of it. `depositAnswerReturnTo` always names a
    tab, and honours the form's `return_to` only for this supplier's own thread
    or this event's own client page — see lib/vendor-client-return.ts.
  */
  const back = depositAnswerReturnTo(formData.get('return_to'), eventId, {
    deposit_ack: flag,
  });
  redirect(back);
}

/**
 * vendorRejectDeposit — VENDOR "I never received this downpayment".
 *
 * Calls the single-winner reject_vendor_deposit RPC. Ownership is enforced
 * inside the SECURITY DEFINER RPC, so this wrapper just forwards.
 *
 * 🛑 THIS DOCBLOCK USED TO SAY THE RPC "clears the couple-recorded deposit
 * markers so they must re-submit". THAT HAS BEEN FALSE SINCE PR #4927
 * (2026-08-27) and it is the sentence that made a whole session believe live
 * data was still being destroyed. The refusal is a MARK, not a deletion: the
 * couple keeps their amount, receipt, method and ledger row, and their card
 * quotes the supplier's words and offers "Send it again".
 * What the RPC does now: stamp the refusal, never un-lock the booking, refuse
 * to touch a confirmed deposit, and (2026-08-28) retire any earlier Setnayan
 * settlement so a fresh refusal is a fresh question for the admin queue.
 *
 * 2026-08-27 — REACHABLE FROM THE ANSWERS DESK (owner: "yes. they can declare
 * it."). The desk asked this money question and offered only YES; the NO lived
 * here, one screen away, so the answer was posted from the customer card or not
 * at all. `return_to` brings the supplier back to whichever surface they
 * answered on — an answer that silently moves you to another page reads like a
 * mis-press.
 * 🔒 THE POSTED VALUE IS NEVER USED AS A PATH. It selects one of two known
 * surfaces; anything else falls back to the customer card.
 */
export async function vendorRejectDeposit(formData: FormData): Promise<DepositAnswer> {
  const eventId = formData.get('event_id');
  const eventVendorId = formData.get('vendor_id');
  const reasonRaw = formData.get('reason');
  const reason =
    typeof reasonRaw === 'string' && reasonRaw.trim().length > 0
      ? reasonRaw.trim().slice(0, 500)
      : null;
  if (typeof eventId !== 'string' || typeof eventVendorId !== 'string') {
    throw new Error('Invalid input');
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // The answer is to a payment, so its row is asked for first: a yes starts the fee, gives the gift and locks the day.
  const notThere = await whyNoFirstPayment(supabase, createAdminClient(), eventVendorId);
  if (notThere) return { status: 'error', message: NO_FIRST_PAYMENT_WORDS[notThere] };

  const { data, error } = await supabase.rpc('reject_vendor_deposit', {
    p_event_vendor_id: eventVendorId,
    p_reason: reason,
  });

  // Notify the couple only on a fresh reject (status 'ok'). Best-effort.
  const env = (data ?? {}) as { status?: string };
  if (!error && env.status === 'not_recorded') return { status: 'error', message: NO_FIRST_PAYMENT_WORDS.takenBack };
  if (!error && env.status === 'ok') {
    try {
      const admin = createAdminClient();
      const { data: ev } = await admin
        .from('event_vendors')
        .select('vendor_name')
        .eq('vendor_id', eventVendorId)
        .maybeSingle();
      const vendorName = (ev as { vendor_name?: string } | null)?.vendor_name ?? 'Your supplier';
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', eventId)
        .eq('member_type', 'couple');
      for (const m of members ?? []) {
        if (!m.user_id) continue;
        await emitNotification({
          userId: m.user_id,
          type: 'payment_rejected',
          title: `${vendorName} couldn't confirm your first payment`,
          body: reason
            ? `Reason: “${reason}” — re-submit your first payment proof from the supplier workspace.`
            : 'They couldn’t confirm the payment — re-submit your first payment proof from the supplier workspace.',
          relatedUrl: `${routes.dashboard.vendors.workspace(eventId, eventVendorId)}?tab=payments`,
        });
      }
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error('[vendorRejectDeposit] couple notify failed:', e);
    }
  }

  const flag = error ? 'error' : env.status ?? 'ok';
  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
  if (formData.get('return_to') === '/vendor-dashboard') {
    revalidatePath('/vendor-dashboard');
    redirect(`/vendor-dashboard?deposit_answer=${flag}`);
  }
  // The same tab-less bounce as the confirm above, on the refusal arm — a
  // supplier who says "this never reached me" was moved to the chat too.
  redirect(
    depositAnswerReturnTo(formData.get('return_to'), eventId, { deposit_reject: flag }),
  );
}

// ==========================================================================
// Customer Card — private, team-shared CRM notes (vendor_client_notes).
//
// Design source: 03_Strategy/Customer_Card_Prototype_2026-07-03.html (Activity
// tab). vendor_client_notes is vendor-org-only RLS (current_vendor_profile_ids)
// with NO couple/admin policy — off-limits to hosts and to Setnayan HQ. All
// three actions run under the caller's OWN session (no admin client): the
// org-scoped RLS policy is the authorization boundary, so a plain insert /
// update / delete can only ever touch the caller's own org's rows. We resolve
// vendor_profile_id from the caller so the WITH CHECK passes; RLS rejects any
// cross-org write.
// ==========================================================================

/** Create a private note on this (vendor org, event) pair. */
export async function createClientNote(formData: FormData) {
  const eventId = formData.get('event_id');
  const body = formData.get('body');
  if (typeof eventId !== 'string' || typeof body !== 'string' || body.trim().length === 0) {
    redirect('/vendor-dashboard/customers?tab=clients');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  // Optional follow-up reminder — a bare YYYY-MM-DD date or null.
  const remindRaw = formData.get('remind_at');
  const remindAt =
    typeof remindRaw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(remindRaw) ? remindRaw : null;

  // RLS (vendor_client_notes_org_all) enforces the org scope on WITH CHECK.
  const { error } = await supabase.from('vendor_client_notes').insert({
    vendor_profile_id: profile.vendor_profile_id,
    event_id: eventId,
    author_user_id: user.id,
    body: (body as string).trim().slice(0, 2000),
    remind_at: remindAt,
  });
  noteSaved(eventId as string, error, 'createClientNote');
}

/**
 * 💾 A NOTE SAVES IN PLACE (owner 2026-10-29: "it should not jump to old pages but everything working similar to event
 * dashboard"). Success re-reads the card where it stands — no navigation, so the screen never resets. A refused write
 * is SAID: back to the notes with `?note=error`, which the notes list prints ("Couldn’t save that — try again").
 */
function noteSaved(eventId: string, error: { message: string } | null, where: string): void {
  if (error) {
    console.error(`[supabase-error] clients/actions: ${where}`, error);
    redirect(vendorClientSurfaceHref(eventId, 'notes', { shellOn: isRelationshipWorkspaceEnabled(), query: { note: 'error' } }));
  }
  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
}

/** A change that came back without a note changed none. */
const noNote = (data: unknown[] | null) => (data?.length ? null : { message: 'the change reached no note' });

/** Toggle a note's done/reopened state. Team-shared: any org member may flip. */
export async function toggleClientNoteDone(formData: FormData) {
  const eventId = formData.get('event_id');
  const noteId = formData.get('note_id');
  const done = formData.get('done') === '1';
  if (typeof eventId !== 'string' || typeof noteId !== 'string') {
    redirect('/vendor-dashboard/customers?tab=clients');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // RLS scopes the UPDATE to the caller's own org's notes — no extra gate here.
  const { data, error } = await supabase
    .from('vendor_client_notes')
    .update({ done_at: done ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
    .eq('note_id', noteId)
    .select('note_id');
  noteSaved(eventId as string, error ?? noNote(data), 'toggleClientNoteDone');
}

/** Delete a private note. Team-shared: any org member may remove any org note. */
export async function deleteClientNote(formData: FormData) {
  const eventId = formData.get('event_id');
  const noteId = formData.get('note_id');
  if (typeof eventId !== 'string' || typeof noteId !== 'string') {
    redirect('/vendor-dashboard/customers?tab=clients');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // RLS scopes the DELETE to the caller's own org's notes.
  const { data, error } = await supabase.from('vendor_client_notes').delete().eq('note_id', noteId).select('note_id');
  noteSaved(eventId as string, error ?? noNote(data), 'deleteClientNote');
}

/**
 * 🤝 THE SUPPLIER'S PART OF THE SCHEDULE — one door for every ask (owner 2026-10-03 "SUPPLIERS WRITE THEIR OWN PART OF
 * THE SCHEDULE" · 2026-11-01 "SUPPLIERS GIVE THEIR PART FROM THEIR SCHEDULE VIEW"; corpus SCHEDULE_CHAPTERS_BUILD_PLAN
 * §3). Every exported action is a Vercel route and that budget is full (`scripts/lint-server-action-budget.mjs`), so
 * the Schedule view's new asks ride THIS action by `request`:
 *
 *   (none) / 'remove' — the 3 Oct asks: add (no block) · change (a block) · delete (a block + remove). From the
 *                       Schedule view an add names its CHAPTER (`chapter_id`, + My moment) and may carry its crew.
 *   'times'           — My times: an arrive and a done moment per linked chapter, each its own request.
 *   'take_back'       — Take back a request still waiting (`withdraw_schedule_request`).
 *   'seen' · 'confirm' — Seen on a change · Confirm my times in the final week (`supplier_mark_schedule`).
 *   'answer'          — Accept / Decline what a HOST or the COORDINATOR asked of them (D2, owner 2026-11-02;
 *                       `answerScheduleAsk`, lib/schedule-ask.server.ts): `decision` accept | decline, `reason` on a No.
 *   'where'           — 📍 Where (owner 2026-11-04, "They can pick and we can also pick for them"): the chapters a
 *                       booked supplier serves, sent as ONE request (`supplier_ask_where`, migration 20271308641275)
 *                       the host OKs; Auto-agree applies it at once. The host hears it in the app only.
 *   'lock' · 'unlock' — 🔒 CHANGE LOCK (audit D7, 20271303409352): the host's later changes to their part are refused
 *                       by the database until they unlock. Their own requests still go through.
 *   'own_times'       — 🕕 Your times (owner-approved cut 5, 2026-11-14): the call time, arrival and finish, kept on
 *                       `supplier_own_times` (migration 20271346335702) BEFORE the hosts build their program. With a
 *                       `chapter_id` (a chapter they are linked to, once there is one) the arrival and finish also slot
 *                       in — filed exactly as My times files them — and `filed_at` records it.
 *
 * Every write is the database's to allow (`schedule_suggestions_vendor_insert`, 20271263061583 + 20271300619930): own
 * items only for an edit or a delete, own linked chapters only for an add, words only on anybody else's. After an ask
 * lands, `settleAfterAsking` runs the host's ONE accept path IF the host chose Auto-agree — off (the default) it waits.
 *
 * `quiet=1` (the Schedule view's sheets) answers in words instead of redirecting, so the sheet can say what happened
 * and the screen never resets; the old Customer-card forms keep their redirect.
 */
export type SupplierScheduleAnswer =
  | { ok: true; outcome: 'waits' | 'applied' | 'words' | 'done'; /** 📍 the request written, for Take back */ suggestionId?: string }
  | { ok: false; error: string };

const NOT_YOURS_WORDS = 'That isn’t yours, so you can only suggest a change to it in words.';
const NOT_SENT_WORDS = 'That didn’t send — try again.';

/** A venue's hours as posted: wall-clock ISO start/end, setup and pack-up in minutes (blank = none). */
function venueHoursFromForm(
  fd: FormData,
): { ok: true; start: string; end: string | null; ingress: number | null; egress: number | null } | { ok: false; error: string } {
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{3})?)?Z$/;
  const start = String(fd.get('start_at') ?? '');
  const endRaw = String(fd.get('end_at') ?? '');
  if (!iso.test(start)) return { ok: false, error: 'Give the chapter a start time.' };
  if (endRaw && (!iso.test(endRaw) || Date.parse(endRaw) <= Date.parse(start))) return { ok: false, error: 'The end comes after the start.' };
  const minutes = (k: string, max: number): number | null | 'bad' => {
    const v = String(fd.get(k) ?? '').trim();
    if (!v) return null;
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 && n <= max ? n : 'bad';
  };
  const ingress = minutes('ingress_minutes', 1440);
  const egress = minutes('egress_minutes', 2880);
  if (ingress === 'bad' || egress === 'bad') return { ok: false, error: 'Setup and pack-up are up to a day.' };
  return { ok: true, start, end: endRaw || null, ingress, egress };
}

/** 🕕 Your times as posted: three wall clocks ('HH:MM' or blank). At least one; a bad one is refused, never guessed. */
function ownTimesFromForm(
  fd: FormData,
): { ok: true; call: string | null; arrive: string | null; done: string | null } | { ok: false; error: string } {
  const read = (k: string): string | null | 'bad' => {
    const v = String(fd.get(k) ?? '').trim();
    if (!v) return null;
    return isOwnClock(v) ? v : 'bad';
  };
  const call = read('call');
  const arrive = read('arrive');
  const done = read('done');
  if (call === 'bad' || arrive === 'bad' || done === 'bad') return { ok: false, error: 'That time could not be read — pick it again.' };
  // 🕕 All three blank = they cleared their times (owner 16 Nov: clearing is a change, and the hosts are told).
  return { ok: true, call, arrive, done };
}

export async function suggestScheduleChange(formData: FormData): Promise<SupplierScheduleAnswer | void> {
  const eventId = formData.get('event_id');
  const quiet = formData.get('quiet') === '1';
  const request = formData.get('request');
  const note = formData.get('note');
  const isMark = request === 'seen' || request === 'confirm' || request === 'lock' || request === 'unlock';
  const sheetAsk =
    request === 'take_back' ||
    isMark ||
    request === 'times' ||
    request === 'answer' ||
    request === 'hours' ||
    request === 'where' ||
    request === 'own_times';
  if (typeof eventId !== 'string' || (!sheetAsk && !quiet && (typeof note !== 'string' || note.trim().length === 0))) {
    if (quiet) return { ok: false, error: NOT_SENT_WORDS };
    redirect('/vendor-dashboard/customers?tab=clients');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  const done = (answer: SupplierScheduleAnswer): SupplierScheduleAnswer => {
    revalidatePath(`/vendor-dashboard/clients/${eventId}`);
    return answer;
  };

  // Somebody of the shop who only looks at this client asks, answers, locks and sends nothing in the shop's name.
  const onlyLooks = await clientChangeRefusal(supabase, user.id, profile.vendor_profile_id, eventId);
  if (onlyLooks) {
    if (sheetAsk || quiet) return { ok: false, error: onlyLooks };
    redirect(vendorClientSurfaceHref(eventId, 'delivery', { shellOn: isRelationshipWorkspaceEnabled() }));
  }

  // ── Take back · Seen · Confirm — one RPC each, the database decides who may ──────────────────────────────────────
  if (request === 'take_back') {
    const { data, error } = await supabase.rpc('withdraw_schedule_request', {
      p_suggestion_id: String(formData.get('suggestion_id') ?? ''),
    });
    if (error || data !== true) return { ok: false, error: 'It was already answered, so it can’t be taken back.' };
    return done({ ok: true, outcome: 'done' });
  }
  // The booking fee unlocks the event (owner, 2026-09-20 · item 1: actual updates of the event). The Schedule tab is
  // gated, so is every write behind it — an answer from the chat's time-ask card included. Taking back your own
  // request (above) never is.
  const feeBlocked = await callerEventFeeBlocksAction(supabase, eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };
  // ── Answer a host's or the coordinator's ask — the database says whether this supplier was asked ────────────────
  if (request === 'answer') {
    const decision = formData.get('decision');
    if (decision !== 'accept' && decision !== 'decline') return { ok: false, error: NOT_SENT_WORDS };
    const r = await answerScheduleAsk(
      supabase,
      user.id,
      eventId,
      String(formData.get('suggestion_id') ?? ''),
      decision,
      formData.get('reason'),
    );
    if (!r.ok) return { ok: false, error: r.error };
    if (r.value === 'gone') return { ok: false, error: 'That ask was already answered or taken back.' };
    return done({ ok: true, outcome: decision === 'accept' ? 'applied' : 'done' });
  }
  const supplierName = profile.business_name?.trim() || 'A supplier';

  // 🕕 Confirm my times tells the hosts — but a Confirm pressed AGAIN with nothing changed since tells nobody (owner
  // 16 Nov). What was confirmed, and when their own times last changed, read BEFORE the mark moves.
  const [markBefore, timesNow] =
    request === 'confirm'
      ? await Promise.all([
          supabase.from('event_supplier_schedule_marks').select('confirmed_at').eq('event_id', eventId).eq('vendor_profile_id', profile.vendor_profile_id).maybeSingle(),
          supabase
            .from('supplier_own_times')
            .select('call_clock, arrive_clock, done_clock, updated_at')
            .eq('event_id', eventId)
            .eq('vendor_profile_id', profile.vendor_profile_id)
            .maybeSingle(),
        ])
      : [null, null];
  if (isMark) {
    const { error } = await supabase.rpc('supplier_mark_schedule', { p_event_id: eventId, p_mark: request });
    if (error) {
      return {
        ok: false,
        error: error.code === '22023' ? 'Confirm my times opens one week before the event.' : NOT_SENT_WORDS,
      };
    }
    // 🕕 SCHEDULE MODEL rule 3 (owner 16 Nov): Confirm my times tells the hosts, in the app only. Best-effort.
    if (request === 'confirm' && markBefore && timesNow && !markBefore.error && !timesNow.error) {
      const confirmedAt = (markBefore.data as { confirmed_at: string | null } | null)?.confirmed_at ?? null;
      const t = timesNow.data as { call_clock: string | null; arrive_clock: string | null; done_clock: string | null; updated_at: string } | null;
      const notice = supplierTimesNotice({
        kind: 'confirmed',
        shop: supplierName,
        times: t ? { call: t.call_clock, arrive: t.arrive_clock, done: t.done_clock } : null,
        alreadyConfirmed: confirmedAt !== null,
        changedSinceConfirm: confirmedAt !== null && t !== null && Date.parse(t.updated_at) > Date.parse(confirmedAt),
      });
      try {
        if (notice) await notifySupplierTimes({ eventId, ...notice });
      } catch (e) {
        console.error('[suggestScheduleChange] confirm notify failed:', e);
      }
    }
    return done({ ok: true, outcome: 'done' });
  }

  /** Write one ask, tell the host, then settle it (Auto-agree on = in at once; off = it waits). */
  const ask = async (row: {
    kind: 'new' | 'adjust' | 'remove' | 'hours';
    proposed_ingress_minutes?: number | null;
    proposed_egress_minutes?: number | null;
    block_id: string | null;
    proposed_label: string | null;
    proposed_start_at: string | null;
    proposed_end_at: string | null;
    proposed_location: string | null;
    proposed_parent_block_id?: string | null;
    proposed_crew?: string[] | null;
    note: string;
    itemLabel: string | null;
    /** The moment's time now (an adjust) — the time-change card's "from". Never written to the request. */
    currentStartIso?: string | null;
  }): Promise<{ ok: true; outcome: 'waits' | 'applied' | 'words' } | { ok: false; code: string | null }> => {
    const { itemLabel, currentStartIso: _currentStartIso, ...fields } = row;
    // RLS enforces: booked on the event, own org, own user, status open — an edit or a delete only on the supplier's
    // own item, an add only into a chapter they are linked to.
    const { data, error } = await supabase
      .from('event_schedule_suggestions')
      .insert({
        event_id: eventId,
        vendor_profile_id: profile.vendor_profile_id,
        suggested_by_user_id: user.id,
        suggested_by_name: profile.business_name ?? null,
        status: 'open',
        ...fields,
        proposed_parent_block_id: fields.proposed_parent_block_id ?? null,
        proposed_crew: fields.proposed_crew && fields.proposed_crew.length > 0 ? fields.proposed_crew : null,
        note: fields.note.trim().slice(0, 1000),
      })
      .select('suggestion_id')
      .maybeSingle();
    if (error || !data) return { ok: false, code: error?.code ?? null };
    const why = { backstage: false };
    const outcome = await settleAfterAsking(eventId, (data as { suggestion_id: string }).suggestion_id, why);
    // 🎭 A backstage moment inside the venue's hours went straight in (owner 2026-11-20): the hosts and coordinator see
    // it as ONE QUIET LINE in the conversation and an in-app notice — never the emailed "asks to change" notice.
    if (why.backstage) {
      try {
        const body = backstageSetLine({ shop: supplierName, label: itemLabel, toIso: row.proposed_start_at });
        if (body) await postThreadSystemLine(createAdminClient(), { eventId, vendorProfileId: profile.vendor_profile_id, body });
        await notifySupplierTimes({
          eventId,
          title: body ?? `${supplierName} changed a backstage moment`,
          body: 'Backstage, inside the venue’s hours — it is on the schedule. Guests don’t see it.',
        });
      } catch (e) {
        console.error('[suggestScheduleChange] backstage line failed:', e);
      }
      return { ok: true, outcome };
    }
    // 🗓 THE TIME-CHANGE CARD (Unichat part F): an ask that names a new time and WAITS is one line in the conversation —
    // the stream draws it as the card both sides answer from (`lib/schedule-time-ask.ts`). Best-effort, like the notice.
    if (outcome === 'waits' && (row.kind === 'new' || row.kind === 'adjust') && row.proposed_start_at) {
      try {
        const body = timeAskLine({ by: 'supplier', add: row.kind === 'new', label: itemLabel, fromIso: row.currentStartIso ?? null, toIso: row.proposed_start_at });
        if (body) await postThreadSystemLine(createAdminClient(), { eventId, vendorProfileId: profile.vendor_profile_id, body });
      } catch (e) {
        console.error('[suggestScheduleChange] time-ask line failed:', e);
      }
    }
    // Tell everyone who can approve it — the couple AND a coordinator holding The Day = Edit (best-effort: the
    // request is already written; a failed notice must never undo it). Auto-agreed changes are told too: the
    // schedule moved and the host should know who moved it.
    try {
      await notifyScheduleRequest({
        eventId,
        supplierName,
        // 🏛 A venue's hours read to the host as a change to that chapter.
        kind: row.kind === 'hours' ? 'adjust' : row.kind,
        itemLabel,
        proposesChange: row.kind !== 'adjust' || !isNoteOnlySuggestion(row),
        note: row.note,
        applied: outcome === 'applied',
      });
    } catch (e) {
      console.error('[suggestScheduleChange] notify failed:', e);
    }
    return { ok: true, outcome };
  };

  // ── 🏛 Venue hours — the chapter's Starts · Ends · setup from · pack-up until (migration 20271307658341) ─────────────
  // Only a venue booked to the chapter may send them (RLS: `schedule_suggestions_hours_only_from_its_venue`). Once the
  // host approves, the hours are held for the venue: the host asks it to change.
  if (request === 'hours') {
    const chapterId = nullIfBlank(formData.get('chapter_id'), 64);
    const hours = venueHoursFromForm(formData);
    if (!chapterId || !hours.ok) return { ok: false, error: hours.ok ? NOT_SENT_WORDS : hours.error };
    const label = nullIfBlank(formData.get('chapter_label'), 120) ?? 'the chapter';
    const r = await ask({
      kind: 'hours',
      block_id: chapterId,
      proposed_label: null,
      proposed_start_at: hours.start,
      proposed_end_at: hours.end,
      proposed_location: null,
      proposed_ingress_minutes: hours.ingress,
      proposed_egress_minutes: hours.egress,
      note: `${supplierName} sets the hours of ${label}`,
      itemLabel: `${label} hours`,
    });
    if (!r.ok) return { ok: false, error: r.code === '42501' ? 'Only the venue booked to this chapter can set its hours.' : NOT_SENT_WORDS };
    return done({ ok: true, outcome: r.outcome });
  }

  // ── 📍 Where — the chapters they serve, as one request (migration 20271308641275) ──────────────────────────────────
  // The database decides who may ask and what (`supplier_ask_where`: their own booked booking, chapters of this event,
  // at least one, a real change). Then the ONE accept path settles it exactly like every other ask.
  if (request === 'where') {
    const vendorId = nullIfBlank(formData.get('vendor_id'), 64);
    const ids = formData.getAll('chapter_id').filter((v): v is string => typeof v === 'string' && v.length > 0).slice(0, 40);
    if (!vendorId) return { ok: false, error: NOT_SENT_WORDS };
    const { data, error } = await supabase.rpc('supplier_ask_where', { p_vendor_id: vendorId, p_block_ids: ids });
    const asked = (data ?? null) as { suggestion_id?: string; names?: string } | null;
    if (error || !asked?.suggestion_id) return { ok: false, error: whereAskRefusalWords(error?.message ?? '') };
    const outcome = await settleAfterAsking(eventId, asked.suggestion_id);
    try {
      await notifyScheduleRequest({
        eventId,
        supplierName,
        kind: 'adjust',
        itemLabel: 'Where',
        proposesChange: true,
        note: `Asks to work ${asked.names ?? ''}`,
        applied: outcome === 'applied',
        where: { names: asked.names || 'their chapters', suggestionId: asked.suggestion_id },
      });
    } catch (e) {
      console.error('[suggestScheduleChange] where notify failed:', e);
    }
    return done({ ok: true, outcome: outcome === 'words' ? 'waits' : outcome, suggestionId: asked.suggestion_id });
  }

  // ── My times — an arrive and a done per linked chapter ───────────────────────────────────────────────────────────
  // ── 🕕 Your times — kept before the program exists; slotted in once a linked chapter does (cut 5) ─────────────
  if (request === 'own_times') {
    // Asked again at the save: the client may have been given to somebody else while the form stood open.
    if (!(await mayChangeClient(supabase, user.id, profile.vendor_profile_id, eventId))) return { ok: false, error: whoSetsTheTimes('the person who has this client') };
    const own = ownTimesFromForm(formData);
    if (!own.ok) return { ok: false, error: own.error };
    // 🕕 What they had, so the hosts are told only of a real set or change (rule 3) — never of the same times again. A
    // REFUSED read is not "nothing before": it is unknown, and is never announced as "set".
    const beforeRes = await supabase
      .from('supplier_own_times')
      .select('call_clock, arrive_clock, done_clock')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .maybeSingle();
    if (beforeRes.error) logQueryError('suggestScheduleChange.ownTimesBefore', beforeRes.error, { event_id: eventId }, 'graceful_degrade');
    // RLS: the shop's own row, on an event it is booked for, signed as this user (supplier_own_times_shop_*).
    const { error: saveErr } = await supabase.from('supplier_own_times').upsert(
      {
        event_id: eventId,
        vendor_profile_id: profile.vendor_profile_id,
        call_clock: own.call,
        arrive_clock: own.arrive,
        done_clock: own.done,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'event_id,vendor_profile_id' },
    );
    if (saveErr) return { ok: false, error: NOT_SENT_WORDS };
    // 🕕 Ruling A: the chat's "Set your call time" pin counts this row as set — the chat reads it fresh.
    revalidatePath('/vendor-dashboard/messages', 'layout');
    // 🕕 SCHEDULE MODEL rule 3 (owner 16 Nov): the hosts hear it in the app (never emailed). Best-effort.
    const b = beforeRes.data as { call_clock: string | null; arrive_clock: string | null; done_clock: string | null } | null;
    const notice = supplierTimesNotice({
      kind: 'times',
      shop: supplierName,
      before: beforeRes.error ? 'unread' : b ? { call: b.call_clock, arrive: b.arrive_clock, done: b.done_clock } : null,
      after: { call: own.call, arrive: own.arrive, done: own.done },
    });
    if (notice) {
      try {
        await notifySupplierTimes({ eventId, ...notice });
      } catch (e) {
        console.error('[suggestScheduleChange] own-times notify failed:', e);
      }
    }
    const chapterId = nullIfBlank(formData.get('chapter_id'), 64);
    if (!chapterId || (!own.arrive && !own.done)) return done({ ok: true, outcome: 'done' });
    const { data: chapter } = await supabase
      .from('event_schedule_blocks')
      .select('block_id, start_at, time_tba')
      .eq('event_id', eventId)
      .eq('block_id', chapterId)
      .is('parent_block_id', null)
      .maybeSingle();
    if (!chapter) return done({ ok: true, outcome: 'done' });
    let applied = 0;
    const wanted = timesRequests({
      shop: supplierName,
      chapter: chapter as { block_id: string; start_at: string | null },
      arrive: own.arrive ?? '',
      done: own.done ?? '',
    });
    for (const t of wanted) {
      const r = await ask({
        kind: 'new',
        block_id: null,
        proposed_label: t.label,
        proposed_start_at: t.start,
        proposed_end_at: t.end,
        proposed_location: null,
        proposed_parent_block_id: t.parent,
        note: t.label,
        itemLabel: t.label,
      });
      if (!r.ok) return { ok: false, error: r.code === '42501' ? 'You can only give times for the chapters you are linked to.' : NOT_SENT_WORDS };
      if (r.outcome === 'applied') applied += 1;
    }
    // The requests are in; a failed stamp only means the next visit offers to slot them again — said in the log.
    const { error: filedErr } = await supabase
      .from('supplier_own_times')
      .update({ filed_at: new Date().toISOString(), updated_by: user.id })
      .eq('event_id', eventId)
      .eq('vendor_profile_id', profile.vendor_profile_id);
    if (filedErr) logQueryError('suggestScheduleChange.ownTimesFiled', filedErr, { event_id: eventId }, 'graceful_degrade');
    return done({ ok: true, outcome: applied === wanted.length ? 'applied' : 'waits' });
  }

  if (request === 'times') {
    const ids = formData.getAll('chapter_id').filter((v): v is string => typeof v === 'string' && v.length > 0).slice(0, 40);
    const { data: chapters } = ids.length
      ? await supabase.from('event_schedule_blocks').select('block_id, start_at, time_tba').eq('event_id', eventId).in('block_id', ids).is('parent_block_id', null)
      : { data: [] as { block_id: string; start_at: string | null; time_tba: boolean | null }[] };
    // ⏰ A Time-TBA chapter's 00:00 is only its DAY: the times typed land on that day, never measured against midnight.
    const wanted = ((chapters ?? []) as { block_id: string; start_at: string | null; time_tba: boolean | null }[]).flatMap((c) =>
      timesRequests({
        shop: supplierName,
        chapter: c,
        arrive: String(formData.get(`arrive_${c.block_id}`) ?? ''),
        done: String(formData.get(`done_${c.block_id}`) ?? ''),
      }),
    );
    if (wanted.length === 0) return { ok: false, error: 'Add an arrive or a done time first.' };
    let applied = 0;
    for (const t of wanted) {
      const r = await ask({
        kind: 'new',
        block_id: null,
        proposed_label: t.label,
        proposed_start_at: t.start,
        proposed_end_at: t.end,
        proposed_location: null,
        proposed_parent_block_id: t.parent,
        note: t.label,
        itemLabel: t.label,
      });
      if (!r.ok) return { ok: false, error: r.code === '42501' ? 'You can only give times for the chapters you are linked to.' : NOT_SENT_WORDS };
      if (r.outcome === 'applied') applied += 1;
    }
    return done({ ok: true, outcome: applied === wanted.length ? 'applied' : 'waits' });
  }

  const blockId = nullIfBlank(formData.get('block_id'), 64);
  const kind: 'new' | 'adjust' | 'remove' = !blockId ? 'new' : request === 'remove' ? 'remove' : 'adjust';

  // The block's own label: the notice names it, and a 'remove' keeps it as `proposed_label` so the request still
  // says what it was about once the block is gone (the FK is ON DELETE SET NULL since 20271263061583).
  let blockLabel: string | null = null;
  let blockStartIso: string | null = null;
  if (blockId) {
    const { data: block } = await supabase
      .from('event_schedule_blocks')
      .select('label, start_at, time_tba')
      .eq('block_id', blockId)
      .eq('event_id', eventId)
      .maybeSingle();
    blockLabel = (block as { label: string | null } | null)?.label ?? null;
    // A Time-TBA moment's `start_at` is a placeholder midnight: the ask's card then names the new time only, never "12:00 AM →".
    const b = block as { start_at: string | null; time_tba: boolean | null } | null;
    blockStartIso = b?.time_tba === true ? null : (b?.start_at ?? null);
  }

  // + My moment / My moment (the Schedule view's sheet): a chapter, a clock, minutes and crew — not the old
  // datetime-local boxes.
  const chapterId = nullIfBlank(formData.get('chapter_id'), 64);
  const clock = nullIfBlank(formData.get('time'), 5);
  let sheetTimes: { start: string | null; end: string | null } | null = null;
  if (clock && (chapterId || blockId)) {
    const anchorId = kind === 'new' ? chapterId : nullIfBlank(formData.get('chapter_of_block'), 64);
    const { data: anchor } = anchorId
      ? await supabase.from('event_schedule_blocks').select('start_at, time_tba').eq('block_id', anchorId).eq('event_id', eventId).maybeSingle()
      : { data: null };
    const section = formData.get('section');
    const a = anchor as { start_at: string | null; time_tba: boolean | null } | null;
    // ⏰ A Time-TBA chapter has no clock to be before or after — its 00:00 is only its day, so no section shifts it.
    const start = a
      ? momentStartIn(a, clock, a.time_tba ? null : section === 'Ingress' || section === 'Event' || section === 'Egress' ? section : null)
      : null;
    sheetTimes = { start, end: start ? shiftWall(start, momentMinutes(formData.get('minutes'))) : null };
  }
  const crewRaw = formData.get('crew');
  const crew = typeof crewRaw === 'string' ? crewFromText(crewRaw) : null;

  const proposed =
    kind === 'remove'
      ? { proposed_label: blockLabel?.slice(0, 120) ?? null, proposed_start_at: null, proposed_end_at: null, proposed_location: null }
      : {
          proposed_label: nullIfBlank(formData.get('proposed_label'), 120),
          proposed_start_at: sheetTimes ? sheetTimes.start : parseDatetimeLocal(formData.get('proposed_start_at')),
          proposed_end_at: sheetTimes ? sheetTimes.end : parseDatetimeLocal(formData.get('proposed_end_at')),
          proposed_location: nullIfBlank(formData.get('proposed_location'), 200),
        };
  const typedNote = typeof note === 'string' ? note.trim() : '';
  const fallbackNote =
    kind === 'remove'
      ? `Asks to delete “${blockLabel ?? 'a moment'}”`
      : kind === 'new'
        ? `Adds “${proposed.proposed_label ?? 'a moment'}”`
        : `Changes “${blockLabel ?? 'a moment'}”`;
  if (kind === 'adjust' && !typedNote && !proposed.proposed_label && !proposed.proposed_start_at && !(crew && crew.length)) {
    return quiet ? { ok: false, error: 'Say what should change first.' } : redirect('/vendor-dashboard/customers?tab=clients');
  }

  const r = await ask({
    kind,
    block_id: blockId,
    ...proposed,
    proposed_parent_block_id: kind === 'new' ? chapterId : null,
    proposed_crew: kind === 'remove' ? null : crew,
    note: typedNote || fallbackNote,
    itemLabel: kind === 'new' ? proposed.proposed_label : blockLabel,
    currentStartIso: kind === 'adjust' ? blockStartIso : null,
  });

  if (quiet) {
    revalidatePath(`/vendor-dashboard/clients/${eventId}`);
    return r.ok ? { ok: true, outcome: r.outcome } : { ok: false, error: r.code === '42501' ? NOT_YOURS_WORDS : NOT_SENT_WORDS };
  }
  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
  redirect(
    vendorClientSurfaceHref(eventId, 'delivery', {
      shellOn: isRelationshipWorkspaceEnabled(),
      // 42501 = the own-items rule said no. Its own word, so the supplier is
      // told WHY rather than "try again" (which would fail the same way).
      query: { suggest: r.ok ? 'sent' : r.code === '42501' ? 'notyours' : 'error' },
    }),
  );
}

/**
 * createVendorChallengeAction — Papic Games §3.4/§3.6: a booked Pro-and-up vendor
 * authors a custom Photo Challenge for this event. The RPC is the authoritative
 * gate (booked + Pro/Ultra + copy bounds) and lands the mission
 * approved=false; the couple approves it on their Papic page. Mirrors
 * suggestScheduleChange (a vendor PROPOSES; the couple okays). Flag-gated in the
 * wrapper. (A couple notification would need a new NotificationType — deferred;
 * the couple sees pending challenges on their Papic studio page.)
 */
export async function createVendorChallengeAction(formData: FormData) {
  const eventId = formData.get('event_id');
  const prompt = formData.get('prompt');
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof prompt !== 'string' ||
    prompt.trim().length === 0
  ) {
    redirect('/vendor-dashboard/customers?tab=clients');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  if (await clientChangeRefusal(supabase, user.id, profile.vendor_profile_id, eventId)) redirect(vendorClientSurfaceHref(eventId, 'brief', { shellOn: isRelationshipWorkspaceEnabled() }));
  // The booking fee unlocks the event (owner, 2026-09-20 · item 3: Papic for that event). The client page draws the lock.
  const feeBlocked = await callerEventFeeBlocksAction(supabase, eventId);
  if (feeBlocked) redirect(vendorClientSurfaceHref(eventId, 'brief', { shellOn: isRelationshipWorkspaceEnabled() }));

  // The RPC is the authoritative gate (booked + Pro-and-up + copy bounds). On a
  // gate failure it no-ops and the challenge simply doesn't appear in the list;
  // the panel already shows the upsell to non-Pro vendors, so the common cases
  // never reach here. Feedback is the revalidated list (a new challenge appears).
  const res = await createVendorChallenge(supabase, {
    eventId,
    prompt: prompt.trim().slice(0, 280),
  });

  // On a successful submit, tell the couple a challenge is waiting for their okay
  // (gap #6 — otherwise a pending challenge stalls unseen behind the approval
  // panel). Best-effort fan-out over couple members via the admin client,
  // mirroring suggestScheduleChange. Only reached when the games flag is on
  // (createVendorChallenge no-ops with the flag off, so res.ok is false).
  if (res.ok) {
    try {
      const admin = createAdminClient();
      const vendorName = profile.business_name?.trim() || 'A supplier';
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', eventId)
        .eq('member_type', 'couple');
      for (const m of members ?? []) {
        if (!m.user_id) continue;
        await emitNotification({
          userId: m.user_id,
          type: 'papic_challenge_pending',
          title: `${vendorName} added a Papic Challenge`,
          body: 'Approve it to share it with your guests.',
          relatedUrl: papicCardHref(eventId),
        });
      }
    } catch (e) {
      console.error('[createVendorChallengeAction] couple notify failed:', e);
    }
  }

  // 💾 Saved in place — the revalidated list shows the new challenge (its own feedback, as before); no navigation.
  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
}

// ==========================================================================
// Delivery Handover (Wave 4) — VENDOR side.
//
// The vendor posts a deliverable on a booked event: a gallery link (external —
// big galleries stay Drive/Pixieset, never proxied), a small proof/sample image
// (uploaded to R2 via uploadPublicAsset — R2 is the record), a note, or a
// closing sign-off. RLS-gated insert (booked event ∩ own profile ∩
// status='delivered'). The couple confirms receipt via the single-winner
// acknowledge_handover RPC on their workspace; on acknowledge the booking can
// advance to 'delivered' (reusing the existing review-request emit). No money.
// ==========================================================================

/**
 * vendorPostHandover — VENDOR posts a delivery handover on a booked event.
 *
 * Resolves the booked event_vendors row (vendor_id) for the denormalized
 * columns, builds the payload per `kind` (gallery_link → URL, file → R2 image
 * upload, note/signoff → text), inserts the RLS-gated row, and notifies the
 * couple best-effort. Vendors never write the couple's data directly — a
 * handover is a row they own; the couple acknowledges it.
 */
export async function vendorPostHandover(formData: FormData) {
  const eventId = formData.get('event_id');
  const kindRaw = formData.get('kind');
  const kind =
    kindRaw === 'gallery_link' || kindRaw === 'file' || kindRaw === 'note' || kindRaw === 'signoff'
      ? kindRaw
      : null;
  if (typeof eventId !== 'string' || !kind) {
    redirect('/vendor-dashboard/customers?tab=clients');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  // Asked before the file is kept: the row's own policy speaks only after the upload.
  if (!(await mayOnProfile(supabase, user.id, profile.vendor_profile_id, 'all_clients'))) {
    redirect(vendorClientSurfaceHref(eventId, 'delivery', { shellOn: isRelationshipWorkspaceEnabled(), query: { handover: 'error' } }));
  }

  /*
    🔴 THIS READ WAS DEAD, AND SO WAS THE WHOLE ACTION. It ran on the vendor's
    own session under the comment "RLS already scopes vendor reads to their own
    bookings" — measured against production 2026-08-28, `event_vendors` carries
    four policies and NOT ONE admits a vendor, so the booked shop read 0 rows of
    its own booking and every delivery handover ever attempted bounced to
    `?handover=error`. Nothing threw: `maybeSingle()` on an RLS refusal returns
    `{ data: null }`, which is byte-identical to "you are not booked here".
    Now resolved by the shared helper, admin-scoped to the caller's OWN profile.
  */
  const eventVendorId = await resolveOwnBookingId(eventId, profile.vendor_profile_id);
  if (!eventVendorId) {
    redirect(
      vendorClientSurfaceHref(eventId, 'delivery', {
        shellOn: isRelationshipWorkspaceEnabled(),
        query: { handover: 'error' },
      }),
    );
  }

  const label = nullIfBlank(formData.get('label'), 200);

  // Build the payload per kind. gallery_link / note / signoff are text; file is
  // an R2 upload (small proof/sample image only — large galleries stay links).
  let payload: string | null = null;
  if (kind === 'gallery_link') {
    const url = nullIfBlank(formData.get('payload'), 4000);
    if (!url || !/^https?:\/\//i.test(url)) {
      redirect(
        vendorClientSurfaceHref(eventId, 'delivery', {
          shellOn: isRelationshipWorkspaceEnabled(),
          query: { handover: 'badurl' },
        }),
      );
    }
    payload = url;
  } else if (kind === 'file') {
    const file = formData.get('file');
    if (!(file instanceof File) || file.size === 0) {
      redirect(
        vendorClientSurfaceHref(eventId, 'delivery', {
          shellOn: isRelationshipWorkspaceEnabled(),
          query: { handover: 'nofile' },
        }),
      );
    }
    const up = await uploadPublicAsset({
      pathPrefix: `handovers/${eventId}`,
      file: file as File,
    });
    if (!up.ok) {
      redirect(
        vendorClientSurfaceHref(eventId, 'delivery', {
          shellOn: isRelationshipWorkspaceEnabled(),
          query: { handover: 'upload' },
        }),
      );
    }
    // 📏 The handover file counts for the shop that stored it (owner 2026-11-23 "THE METER COUNTS EVERYTHING").
    await recordServerShopUpload(createAdminClient(), profile.vendor_profile_id, {
      bucket: up.bucket,
      key: up.key,
      bytes: (file as File).size,
      contentType: (file as File).type || null,
    });
    payload = up.publicUrl;
  } else {
    // note / signoff — free text (signoff text optional).
    payload = nullIfBlank(formData.get('payload'), 4000);
    if (kind === 'note' && !payload) {
      redirect(
        vendorClientSurfaceHref(eventId, 'delivery', {
          shellOn: isRelationshipWorkspaceEnabled(),
          query: { handover: 'empty' },
        }),
      );
    }
  }

  // RLS enforces: booked on the event, own profile, status='delivered'.
  const { error } = await supabase.from('booking_handovers').insert({
    event_vendor_id: eventVendorId,
    event_id: eventId,
    vendor_profile_id: profile.vendor_profile_id,
    kind,
    label,
    payload,
    status: 'delivered',
  });

  // Notify the couple a delivery is waiting for their confirmation (best-effort).
  // Reuses the schedule_suggestion notification type — the same generic
  // "vendor posted something, open the workspace" nudge the change-order flow
  // uses — pointed at the couple's vendor workspace.
  if (!error) {
    try {
      const admin = createAdminClient();
      const vendorName = profile.business_name?.trim() || 'A supplier';
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', eventId)
        .eq('member_type', 'couple');
      for (const m of members ?? []) {
        if (!m.user_id) continue;
        await emitNotification({
          userId: m.user_id,
          type: 'schedule_suggestion',
          title: `${vendorName} delivered your handover`,
          body: `${label ? `${label.slice(0, 100)} — ` : ''}open the supplier to confirm receipt.`,
          relatedUrl: `${routes.dashboard.vendors.workspace(eventId, eventVendorId)}?tab=files`,
        });
      }
    } catch (e) {
      console.error('[vendorPostHandover] couple notify failed:', e);
    }
  }

  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
  redirect(
    vendorClientSurfaceHref(eventId, 'delivery', {
      shellOn: isRelationshipWorkspaceEnabled(),
      query: { handover: error ? 'error' : 'sent' },
    }),
  );
}

// ==========================================================================
// Change-Order Trail (Wave 3) — VENDOR side.
//
// The both-acknowledged add-on/removal log, sitting beside the Suggest flow.
// A change order is a propose → accept/decline/withdraw STATE MACHINE on a ROW
// (vendor_change_orders) — NEVER a 2-way write into the couple's data. The
// vendor raises a vendor-side order (RLS-gated insert), and accepts/declines a
// COUPLE-raised order via the single-winner accept/decline RPCs (which also
// enforce ownership and, on accept, settle the delta into the budget ledger).
//
// OFF-PLATFORM MONEY: delta_amount_php is a vendor-entered PHP
// figure (signed: +add-on / −removal). No money moves through Setnayan.
// ==========================================================================

function parseAmount(raw: FormDataEntryValue | null): number | null {
  if (typeof raw !== 'string' || raw.trim().length === 0) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

/**
 * vendorRaiseChangeOrder — the vendor proposes a mid-plan add-on or removal.
 *
 * Inserts a `proposed` vendor_change_orders row (RLS-gated: booked on the
 * event + own vendor profile + raised_by='vendor' + proposed_by_user_id=
 * auth.uid()). The couple accepts/declines on their workspace; only on ACCEPT
 * does the RPC settle the delta into the budget ledger. Notifies the couple.
 */
export async function vendorRaiseChangeOrder(formData: FormData) {
  const eventId = formData.get('event_id');
  const title = formData.get('title');
  if (typeof eventId !== 'string' || typeof title !== 'string' || title.trim().length === 0) {
    redirect('/vendor-dashboard/customers?tab=clients');
  }
  const magnitude = parseAmount(formData.get('amount_php'));
  if (magnitude === null) {
    redirect(
      vendorClientSurfaceHref(eventId, 'delivery', {
        shellOn: isRelationshipWorkspaceEnabled(),
        query: { change_order: 'error' },
      }),
    );
  }
  const isRemoval = formData.get('change_kind') === 'removal';
  const delta = isRemoval ? -magnitude : magnitude;
  const dueRaw = formData.get('proposed_due_date');
  const dueDate = typeof dueRaw === 'string' && dueRaw.length > 0 ? dueRaw : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  /*
    🔴 SAME DEAD READ AS `vendorPostHandover`, same false comment, same outcome:
    a supplier could never raise a change order — every attempt redirected
    `?change_order=error`. Two shipped features, one wrong sentence about RLS,
    and no symptom anywhere but a flag a person had to interpret. See
    `resolveOwnBookingId` for the measurement.
  */
  const eventVendorId = await resolveOwnBookingId(eventId, profile.vendor_profile_id);
  if (!eventVendorId) {
    redirect(
      vendorClientSurfaceHref(eventId, 'delivery', {
        shellOn: isRelationshipWorkspaceEnabled(),
        query: { change_order: 'error' },
      }),
    );
  }

  // RLS enforces: booked on the event, own profile, raised_by='vendor', proposer=auth.uid(), status='proposed'.
  const { error, repeat } = await raiseShopChangeOrder(supabase, {
    sent: formData,
    eventId,
    eventVendorId,
    shop: { id: profile.vendor_profile_id, name: profile.business_name },
    userId: user.id,
    title: title as string,
    description: nullIfBlank(formData.get('description'), 2000),
    deltaPhp: delta,
    dueDate,
  });

  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
  redirect(
    vendorClientSurfaceHref(eventId, 'delivery', {
      shellOn: isRelationshipWorkspaceEnabled(),
      query: { change_order: error ? floorFlagOf(error.message) ?? 'error' : repeat && repeat.state !== 'same' ? repeatFlag(repeat) : 'sent' },
    }),
  );
}

/**
 * vendorRespondChangeOrder — the vendor accepts/declines a COUPLE-raised order.
 *
 * Forwards to the single-winner accept_change_order / decline_change_order
 * SECURITY DEFINER RPCs (SELECT … FOR UPDATE + status=proposed precondition;
 * idempotent). Ownership (the vendor is the counterparty to a couple-raised
 * order) is enforced inside the RPC. On accept the RPC settles the delta into
 * event_vendor_line_items atomically. Notifies the couple best-effort.
 */
export async function vendorRespondChangeOrder(formData: FormData) {
  const eventId = formData.get('event_id');
  const changeOrderId = formData.get('change_order_id');
  const decision = formData.get('decision');
  if (
    typeof eventId !== 'string' ||
    typeof changeOrderId !== 'string' ||
    (decision !== 'accept' && decision !== 'decline')
  ) {
    redirect('/vendor-dashboard/customers?tab=clients');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data, error } =
    decision === 'accept'
      ? await supabase.rpc('accept_change_order', { p_change_order_id: changeOrderId })
      : await supabase.rpc('decline_change_order', {
          p_change_order_id: changeOrderId,
          p_reason: nullIfBlank(formData.get('reason'), 500),
        });
  const env = (data ?? {}) as { status?: string };

  // Notify the couple only on a fresh resolution (status 'ok'). Best-effort.
  if (!error && env.status === 'ok') {
    try {
      const admin = createAdminClient();
      const { data: co } = await admin
        .from('vendor_change_orders')
        .select('event_vendor_id, vendor_profile_id, title, delta_amount_php')
        .eq('change_order_id', changeOrderId)
        .maybeSingle();
      const eventVendorId = (co as { event_vendor_id?: string } | null)?.event_vendor_id ?? null;
      const shopId = (co as { vendor_profile_id?: string | null } | null)?.vendor_profile_id;
      if (shopId) {
        await postThreadSystemLine(admin, {
          eventId,
          vendorProfileId: shopId,
          body: changeOrderLine(decision === 'accept' ? 'accepted' : 'declined', co as ChangeOrderForNotice),
        });
      }
      const notice = changeOrderAnsweredNotice({
        by: 'supplier',
        decision,
        row: (co as ChangeOrderForNotice | null) ?? null,
      });
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', eventId)
        .eq('member_type', 'couple');
      for (const m of members ?? []) {
        if (!m.user_id) continue;
        await emitNotification({
          userId: m.user_id,
          type: 'change_order_answered',
          title: notice.title,
          body: notice.body,
          relatedUrl: eventVendorId
            ? `/dashboard/${eventId}/vendors/${eventVendorId}/workspace?tab=payments`
            : `/dashboard/${eventId}/vendors`,
        });
      }
    } catch (e) {
      console.error('[vendorRespondChangeOrder] couple notify failed:', e);
    }
  }

  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
  const flag = error ? floorFlagOf(error.message) ?? 'error' : env.status ?? 'ok';
  if (error) console.error('[vendorRespondChangeOrder] refused:', error.message);
  // Answered on Today or in the chat: back there, where the ask is gone or the refusal is said.
  const back = changeAnswerReturnTo(formData.get('return_to'), eventId);
  if (back) {
    revalidatePath(revalidationTarget(back));
    redirect(error ? `${back}${back.includes('?') ? '&' : '?'}error=1&msg=${encodeURIComponent(floorFlagWords(flag, 'accept', 'shop') ?? 'Your answer was not saved. Try again.')}` : back);
  }
  redirect(
    vendorClientSurfaceHref(eventId, 'delivery', {
      shellOn: isRelationshipWorkspaceEnabled(),
      query: { change_order_resp: flag },
    }),
  );
}

/**
 * vendorWithdrawChangeOrder — the vendor retracts their own proposed order.
 * Forwards to the single-winner withdraw_change_order RPC (idempotent).
 */
export async function vendorWithdrawChangeOrder(formData: FormData) {
  const eventId = formData.get('event_id');
  const changeOrderId = formData.get('change_order_id');
  if (typeof eventId !== 'string' || typeof changeOrderId !== 'string') {
    redirect('/vendor-dashboard/customers?tab=clients');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data, error } = await supabase.rpc('withdraw_change_order', {
    p_change_order_id: changeOrderId,
  });
  const env = (data ?? {}) as { status?: string };
  if (error) console.error('[supabase-error] clients/actions: withdraw_change_order', error, { change_order_id: changeOrderId });

  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
  const flag = error ? 'error' : env.status ?? 'ok';
  // Taken back in the chat: back there, where it can be sent again or the refusal is said.
  const back = changeAnswerReturnTo(formData.get('return_to'), eventId);
  if (back) {
    revalidatePath(revalidationTarget(back));
    redirect(error ? `${back}${back.includes('?') ? '&' : '?'}error=1&msg=${encodeURIComponent('It was not taken back. Try again.')}` : back);
  }
  redirect(
    vendorClientSurfaceHref(eventId, 'delivery', {
      shellOn: isRelationshipWorkspaceEnabled(),
      query: { change_order_resp: flag },
    }),
  );
}

/** The booking an answer is for: whose shop and which event, read off its own row. `undefined` = it could not be read. */
async function readBookingAsked(eventVendorId: string): Promise<{ shopId: string; eventId: string; agreedAt: string | null } | null | undefined> {
  const { data, error } = await createAdminClient()
    .from('event_vendors')
    .select('marketplace_vendor_id, event_id, lock_agreed_at')
    .eq('vendor_id', eventVendorId)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] readBookingAsked', eventVendorId, error.message);
    return undefined;
  }
  const row = data as { marketplace_vendor_id: string | null; event_id: string; lock_agreed_at: string | null } | null;
  return row?.marketplace_vendor_id ? { shopId: row.marketplace_vendor_id, eventId: row.event_id, agreedAt: row.lock_agreed_at } : null;
}

/**
 * PR-H STEP 2 — the supplier answers.
 *
 * A couple pressing Lock now only ASKS (owner ruling 2026-07-27). These two
 * actions are the answer, and `vendor_agree_to_lock` is what actually creates
 * the booking: it writes `lock_request_state='agreed'` and `status='contracted'`
 * in one statement.
 *
 * 🔑 THE FORM CARRIES ONLY THE BOOKING ID, AND EVERY SIDE EFFECT KEYS ON THE
 * ENVELOPE'S `event_id` — NOT ON ANYTHING THE VENDOR POSTED.
 * `vendorAcknowledgeDeposit` above reads `event_id` from FormData, validates it
 * with `typeof === 'string'`, never cross-checks it against the booking, and
 * then aims an admin-client schedule write at it. That is a confused deputy, and
 * copying the shape here would have widened it: these actions notify a couple
 * and (from slice B) drive the post-lock effects. The RPCs return `event_id`
 * read off the row they authorized, so there is nothing to trust.
 * ⚠ Do not "simplify" this by taking event_id from the form to save a lookup.
 *
 * The RPC owns the yes. The same check as for every change to a client is asked
 * here too, first: the gift, the pieces and the fee around the yes are written
 * with the server's rights, and no row policy stands behind those.
 */
export async function vendorAgreeToLock(formData: FormData) {
  const eventVendorId = formData.get('vendor_id');
  if (typeof eventVendorId !== 'string') throw new Error('Invalid input');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const placesRead = tellIfThisBookingIsAPlace(eventVendorId);
  const booking = await readBookingAsked(eventVendorId);
  if (!booking || !(await mayChangeClient(supabase, user.id, booking.shopId, booking.eventId))) {
    redirect(`${lockAnswerReturnTo(formData.get('return_to'))}?lock_agree=${booking === undefined ? 'error' : 'not_your_client'}`);
  }

  // 🎁 A GIFT AGAIN, ON A BOOKING ALREADY AGREED (21 Nov, controller): its store payment was refused or refunded, so its
  // pick was cleared and the booking reads "Needs at least 1 gift. Buy one ›". The same form, `regift=1`: only the
  // shop that holds this booking, only once it is agreed; the SQL door writes the pick (or says why not). Folded into
  // this action — no new server action.
  if (formData.get('regift') === '1') {
    const backTo = lockAnswerReturnTo(formData.get('return_to'));
    if (!booking.agreedAt) redirect(`${backTo}?lock_agree=error`);
    const admin = createAdminClient();
    const codes = await agreeGiftCodesOrPrefill(admin, formData);
    const picked = await recordAgreeGifts(admin, { eventVendorId, codes });
    if (picked.status === 'needs_stock' || picked.status === 'none') {
      const code = picked.codes[0] ?? codes[0] ?? null;
      redirect(`${backTo}?lock_agree=gift_needed&gift_buy=${encodeURIComponent(giftStoreHref(code, backTo))}`);
    }
    revalidatePath(backTo);
    redirect(`${backTo}?gift=${encodeURIComponent(picked.status)}`);
  }

  // 🚪 DOOR 6 · BOOKINGS CLOSED (owner 2026-11-02, `lib/bookings-open.ts`). The yes is what books, so a closed
  // platform refuses it here, before the RPC — nothing booked, no fee minted. The trigger
  // `event_vendors_require_bookings_open` refuses the same flip if anything reaches the RPC anyway.
  if (!(await areBookingsOpen())) {
    redirect(`${lockAnswerReturnTo(formData.get('return_to'))}?lock_agree=bookings_closed`);
  }

  // 🏛 A JOINED HALL IS CHECKED BEFORE THE YES (owner 2026-10-14, "A + B asked, A taken"): the yes never took a pool
  // seat, so a card using Hall A + B over a taken Hall A would book a wedding the venue cannot hold. Refused with the
  // names — which hall is taken, which are free to offer. A card with no halls answers `no_halls` and goes on as before.
  {
    const { data: hallsOn, error: hallsErr } = await readTwice(() => supabase.rpc('vendor_card_halls_on', { p_event_vendor_id: eventVendorId }));
    const h = (hallsOn ?? {}) as { status?: string; taken?: string[]; free?: string[] };
    // Whoever may say the yes may read the ask's day, so "you may not ask" is a check that did not happen.
    if (hallsErr || h.status === 'not_authorized') {
      console.error('[supabase-error] vendorAgreeToLock · rpc:vendor_card_halls_on', eventVendorId, hallsErr?.message ?? h.status);
      redirect(`${lockAnswerReturnTo(formData.get('return_to'))}?lock_agree=date_not_checked`);
    }
    if (h.status === 'hall_taken') {
      const backTo = lockAnswerReturnTo(formData.get('return_to'));
      redirect(`${backTo}?lock_agree=hall_taken${lockAgreeHallsParam({ taken: h.taken ?? [], free: h.free ?? [] })}`);
    }
  }

  // 👥 A FULL TEAM SCHEDULE TAKES NO YES (walk 22 Nov 2026): the yes never took a schedule seat, so a day whose crew was
  // already full was agreed here and refused only at the couple's deposit. The deposit's own pool list and count
  // (`fullSchedulesOfAsk`). Before the RPC: nothing booked, no fee minted. A day that could not be checked is not agreed.
  {
    const full = await fullSchedulesOfAsk(supabase, eventVendorId, createAdminClient());
    if (!full) redirect(`${lockAnswerReturnTo(formData.get('return_to'))}?lock_agree=date_not_checked`);
    if (full.length > 0) {
      redirect(`${lockAnswerReturnTo(formData.get('return_to'))}?lock_agree=schedule_full${lockAgreeHallsParam({ taken: full, free: [] })}`);
    }
  }

  // 🧭 A SERVICE ON HOLD TAKES NO BOOKING (owner 2026-11-06, SERVICES LIFE CYCLE (5)): the supplier is told
  // "Upgrade to accept", the couple's ask stays open ("waiting for ‹shop› to agree"). The database refuses the flip
  // anyway (`a_held_service_takes_no_booking`); this only lets the answer say why instead of "did not go through".
  if (await heldServiceOfAsk(supabase, eventVendorId)) {
    redirect(`${lockAnswerReturnTo(formData.get('return_to'))}?lock_agree=service_on_hold`);
  }

  // ⬜ A DAY YOU CLOSED TAKES NO BOOKING (owner 2026-11-14, "Grey: no ask, no book" — `lib/closed-day.server.ts`). The
  // couple's ask is refused on it too; this catches an ask made before the day was closed. The same closed-day source
  // the date sheet reads. Before the RPC: nothing booked, no fee minted. A day that could not be checked is not agreed.
  const closedDay = await closedDayOfAsk(supabase, eventVendorId);
  if (closedDay) {
    redirect(`${lockAnswerReturnTo(formData.get('return_to'))}?lock_agree=${closedDay === 'closed' ? 'day_closed' : 'date_not_checked'}`);
  }

  // 💸 THE CARRY-OVER (owner 2026-11-12, booking-fee top-up rule 4): while a top-up from another booking is OVERDUE
  // (the day after its event day, unsettled) the shop cannot take a NEW booking. A HELD top-up carries nothing over.
  // The card draws "Settle ₱X to accept" in Agree's place; this is the server half — a hidden button is not a gate.
  // An unreadable bill list refuses nothing (fail open, as every fee read does).
  {
    const bills = await fetchDueFeeBills(supabase, user.id, booking.shopId);
    if (bills !== FEE_BILLS_UNREADABLE && overdueTopUps(bills, manilaTodayYmd()).length > 0) {
      redirect(`${lockAnswerReturnTo(formData.get('return_to'))}?lock_agree=top_up_owed`);
    }
  }

  // ⛔ AN OVERDUE BOOKING FEE STOPS THE NEXT YES (owner 9 Dec 2026, DECISION_LOG d6c0c64f (b): "while any of a shop's
  // booking fees is overdue, that shop cannot say yes to a new booking until it is paid"). A fee is due 7 days after the
  // couple's first payment (`booking_fee_due_at`); "Pay later" stays unlimited until one passes that day. The ONE answer
  // is SQL (`booking_fee_shop_overdue`); the trigger `event_vendors_refuse_yes_while_fee_overdue` refuses the same yes if
  // anything reaches the RPC anyway. Before the RPC: nothing booked, no fee minted. Fails open on a read error.
  if (await bookingShopHasOverdueFee(createAdminClient(), eventVendorId)) {
    redirect(`${lockAnswerReturnTo(formData.get('return_to'))}?lock_agree=fee_overdue`);
  }

  // 📊 RENTED BY THE PIECE (Availability plan step 4; owner Q2, 20 Nov: "No, keep the ruling — remove the picker" — a
  // couple's ask carries no number, the SUPPLIER says how many they can give here). The number typed at the yes is
  // written FIRST, all or nothing, by the one definer (`set_booked_quantity`), which refuses when the card's own "How
  // many do you have" or a schedule would go past its number that day. Left blank, a number already on the booking
  // stands (none, usually). The yes itself (`vendor_agree_to_lock`)
  // then counts the booking's own pieces under one lock per shop, and refuses a piece booking with no number
  // (`pieces_needed`) — never one piece by default.
  {
    const raw = String(formData.get('booked_quantity') ?? '').trim();
    if (raw !== '') {
      const qty = Number(raw);
      const backTo = lockAnswerReturnTo(formData.get('return_to'));
      if (!Number.isInteger(qty) || qty < 1) redirect(`${backTo}?lock_agree=pieces_needed`);
      const { data: setRaw, error: setErr } = await supabase.rpc('set_booked_quantity', {
        p_event_vendor_id: eventVendorId,
        p_quantity: qty,
      });
      const set = (setRaw ?? {}) as { status?: string };
      // 🔒 ANY answer but `ok` STOPS the yes — a failed or refused write must never fall through to
      // `vendor_agree_to_lock`, which would agree the booking on a number the supplier did not give.
      if (setErr) {
        console.error(`[vendorAgreeToLock] pieces write failed for vendor_id=${eventVendorId}:`, setErr.message);
        redirect(`${backTo}?lock_agree=error`);
      }
      if (set.status === 'bad_quantity') redirect(`${backTo}?lock_agree=pieces_needed`);
      if (set.status === 'full') redirect(`${backTo}?lock_agree=pieces_full`);
      if (set.status !== 'ok') {
        console.error(`[vendorAgreeToLock] pieces write refused for vendor_id=${eventVendorId}: ${set.status ?? 'no status'}`);
        redirect(`${backTo}?lock_agree=error`);
      }
    }
  }

  // 🎁 AT LEAST ONE GIFT, ASKED BEFORE THE YES (owner 20 Nov: "no exceptions for gift"; 21 Nov: out of a gift → buy it,
  // then come back). The picker posts one `gift` per pack; a form with no picker (Today's card, the chat's blocker row)
  // posts none and gets the PRE-FILL — the smallest Papic pack (owner's ruling). The SQL door judges it with a DRY RUN
  // (nothing written): anything but `ok` refuses Agree with NOTHING booked. `needs_stock` hands the store's door with this
  // page as the way back ("Every booking needs at least 1 gift. Buy one ›").
  const giftCodes = await agreeGiftCodesOrPrefill(createAdminClient(), formData);
  {
    const backTo = lockAnswerReturnTo(formData.get('return_to'));
    const judged = await recordAgreeGifts(createAdminClient(), { eventVendorId, codes: giftCodes, dryRun: true });
    if (judged.status !== 'ok') {
      const code = judged.codes[0] ?? giftCodes[0] ?? null;
      const shortOf = judged.status === 'none' || judged.status === 'needs_stock' || judged.status === 'error';
      // Whoever may buy for the shop has the door on the screen; for anybody else, the owner is told.
      if (judged.status === 'needs_stock' && !(await resolveVendorRole(supabase, user.id).then(canManageVendor, () => true))) {
        await tellOwnerTheGiftIsMissing({ eventVendorId, shopId: booking.shopId, eventId: booking.eventId, actorId: user.id, giftCode: code });
      }
      redirect(
        `${backTo}?lock_agree=${shortOf ? 'gift_needed' : 'gift_refused'}&gift_buy=${encodeURIComponent(giftStoreHref(code, backTo))}`,
      );
    }
  }

  // THE YES IS TO THE PRICE THAT WAS SHOWN: the database compares it with the row it books, in the same transaction, and
  // another price takes the whole yes back (`price_changed`). A page from before the field posts none and goes on as it did.
  const priceSeen = priceSeenOf(formData.get(PRICE_SEEN_FIELD));
  await placesRead;
  const { data, error } =
    priceSeen === null
      ? await supabase.rpc('vendor_agree_to_lock', {
          p_event_vendor_id: eventVendorId,
        })
      : await supabase.rpc('vendor_agree_to_price', { p_event_vendor_id: eventVendorId, p_price_seen: priceSeen });
  const env = (data ?? {}) as { status?: string; event_id?: string; competing?: number };
  const eventId = typeof env.event_id === 'string' ? env.event_id : null;

  // ── 0 · 🚪 A COORDINATOR BOOKED BY THIS YES GETS THEIR SEAT (the one shared door, lib/coordinator-grant.ts). The
  // supplier did not invite themselves, so no actor is handed in: the seat records the host who asked
  // (`lock_requested_by_user_id`), else nobody. A no-op unless the row is now BOOKED and a coordinator's; never throws.
  if (!error) await openTheCoordinatorsSeatForBooking(createAdminClient(), { eventVendorId, actorUserId: null });

  // ── 1 · THE GIFT PROMISE IS CONFIRMED HERE — owner 2026-09-16, asked which
  // of the two lock moments freezes it: **"both. the supplier needs to pay us
  // before this becomes true."** The couple's press RECORDED it; this is the
  // moment the booking actually exists, so this CONFIRMS it and the four value
  // columns become immutable. FIRST, because the fee made in step 2 sizes the
  // gift from this stamp. Best-effort: an unstamped booking falls back to live
  // derivation, which is exactly the behaviour before stamps existed.
  if (!error && env.status === 'ok' && eventId) {
    try {
      await createAdminClient().rpc('stamp_setnayan_gift_at_lock', {
        p_event_vendor_id: eventVendorId,
        p_confirm: true,
      });
    } catch (e) {
      console.error(`[vendorAgreeToLock] gift stamp failed for vendor_id=${eventVendorId}:`, e);
    }
  }

  // ── 2 · THE YES MAKES THE BOOKING FEE (owner 2026-10-12, answer 1: "the fee
  // is CREATED at the supplier's YES — no handshake, no access"). At launch the
  // charge is waived at this same moment (free five, a free window, the launch
  // offer, the supplier's own client), so nobody waits; only a billed booking
  // carries a bill from here. On `ok` ONLY — the one call that flipped the row
  // to booked. Its own try: a fee hiccup must never undo the booking, and the
  // render-time catch-up re-makes a fee that failed here.
  //
  // ⏳ THE COUPLE HEARS THE YES AT ONCE (owner 9 Dec 2026, specs DECISION_LOG cb0e43d2 decision 4, option B — replaces
  // 2026-10-07's "no confirmation to the couple until the fee is paid"). The fee is made here and falls due 7 days
  // after the couple's first payment (`booking_fee_due_at`); until it is paid the EVENT stays locked for the supplier,
  // never the couple's news. `feeBilledUnpaid` now decides only where the supplier lands (the fee's pay page) and what
  // their card says. The couple is never told about the fee (R12).
  let feeBilledUnpaid = false;
  // 💳 The bill the yes just left, kept so the yes can land on ITS pay page (step 4 below).
  let feeOutcome: BookingFeeMintOutcome['fee'] = null;
  if (!error && env.status === 'ok' && eventId) {
    try {
      const mint = await mintBookingFeeForBooking(createAdminClient(), {
        eventVendorId,
        door: 'supplier_yes',
      });
      feeBilledUnpaid = mintLeftAnUnpaidBill(mint.fee?.status);
      feeOutcome = mint.fee;
    } catch (e) {
      console.error(`[vendorAgreeToLock] booking fee mint failed for vendor_id=${eventVendorId}:`, e);
    }
  }

  // ── 2b · 🎁 THE GIFT PICKED WITH THE YES (gift for services, owner 2026-11-15 → 21 Nov). The same codes the dry run
  // passed, now written: the SQL door re-judges every one from a fresh read (the limit at list price, stock first, then
  // a sent store payment) — AFTER the mint, because the limit is sized on the fee. Never on the bill (16 Nov). On `ok`
  // only, never throws: the booking is made, and a gift lost to a race is said back on the card (`gift=`) and asked again
  // by the booking's gift row.
  let giftStatus: string | null = null;
  if (!error && env.status === 'ok' && eventId) {
    giftStatus = (await recordAgreeGifts(createAdminClient(), { eventVendorId, codes: giftCodes })).status;
  }

  // ── 3 · TELL THE COUPLE — on a FRESH agreement only (a re-call answers
  // 'already' and stays silent). Best-effort: the booking is already made and a
  // notification hiccup must never roll it back.
  if (!error && env.status === 'ok' && eventId) {
    try {
      const admin = createAdminClient();

      // ── THE DATE NARROWS HERE, NOT AT THE ASK (owner §6.1 · slice B) ──────
      // A couple with no wedding day yet carries CANDIDATE days; every supplier
      // they actually book removes the days that supplier cannot work, and when
      // one candidate is left, that is the date. An AGREEMENT is the event that
      // legitimately narrows it, and this is that moment. Best-effort and
      // ordered before the notification so it can say what happened.
      let narrowedDate: string | null = null;
      try {
        const narrowed = await narrowEventDateAfterAgreement(admin, {
          eventId,
          forcedByEventVendorId: eventVendorId,
        });
        if (narrowed.status === 'locked') narrowedDate = narrowed.date;
      } catch (e) {
        console.error(
          `[vendorAgreeToLock] date narrowing failed for vendor_id=${eventVendorId}:`,
          e,
        );
      }

      const { data: ev } = await admin
        .from('event_vendors')
        .select('vendor_name')
        .eq('vendor_id', eventVendorId)
        .maybeSingle();
      const vendorName = (ev as { vendor_name?: string } | null)?.vendor_name ?? 'Your supplier';
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', eventId)
        .eq('member_type', 'couple');
      for (const m of members ?? []) {
        if (!m.user_id) continue;
        // ⏳ Told at once, billed fee or not (decision 4, option B).
        await emitNotification({
          userId: m.user_id,
          type: 'lock_request_agreed',
          title: `${vendorName} said yes`,
          // 🗣 A DATE MUST NEVER APPEAR ON A COUPLE'S SCREEN WITHOUT THEM BEING
          // TOLD IT WAS SET. The narrowing writes their FINAL wedding day, so
          // the one message they are guaranteed to receive about this agreement
          // is the message that has to say so.
          body: narrowedDate
            ? `${vendorName} agreed to your booking. That leaves one day everyone you have booked can make, so your date is now ${formatCandidateDate(narrowedDate)}. Open it to see what comes next.`
            : `${vendorName} agreed to your booking. Open it to see what comes next.`,
          relatedUrl: `${routes.dashboard.vendors.workspace(eventId, eventVendorId)}?tab=payments`,
        });
      }
    } catch (e) {
      console.error(
        `[vendorAgreeToLock] couple notify failed for vendor_id=${eventVendorId}:`,
        e,
      );
    }
  }

  // ── 4 · THE YES MADE A BOOKING — FREEZE ITS PAYMENT PLAN. The SAME function
  // the direct path calls, on `ok` ONLY, so the plan is written once. Its notice
  // ("your booking is confirmed") goes now, billed fee or not (decision 4,
  // option B): the couple's first payment is what starts the fee's clock.
  if (!error && env.status === 'ok' && eventId) {
    try {
      await freezePaymentPlanAfterSupplierAgreed(
        createAdminClient(),
        { eventId, eventVendorId },
      );
    } catch (e) {
      console.error(
        `[vendorAgreeToLock] payment-plan snapshot failed for vendor_id=${eventVendorId}:`,
        e,
      );
    }
  }

  // 🔴 THE YES CAME TOO LATE. `vendor_agree_to_lock` closes a request that is
  // past its 48 hours ITSELF and answers `expired` — and until 2026-10-10 that
  // answer was read by the supplier's screen only. The couple's "Waiting for
  // their yes" row vanished with no word, and the sweep (which selects
  // `pending`) could never tell them afterwards, because the row no longer was.
  // `expired` is answered ONLY by the call that flips the row; every later
  // press answers `not_pending` — so this can fire once per request, never twice.
  if (!error && env.status === 'expired' && eventId) {
    try {
      await tellCoupleLockRequestExpired(createAdminClient(), { eventId, eventVendorId });
    } catch (e) {
      console.error(
        `[vendorAgreeToLock] late-yes expiry notify failed for vendor_id=${eventVendorId}:`,
        e,
      );
    }
  }

  // Where the answer lands: the Overview, as always — or the supplier's own
  // thread when the answer came from the accepted quote card there. Validated
  // to that one shape (`lockAnswerReturnTo`); the thread page reads the status.
  const back = lockAnswerReturnTo(formData.get('return_to'));
  revalidatePath('/vendor-dashboard');
  if (back !== '/vendor-dashboard') revalidatePath(back);
  // 🤝 Live walk M15 (9 Dec 2026): the thread forwards to the client page, where the "They asked to book you" layer is
  // drawn — refreshed too, so the answer closes it (the layer closes only when the page says the ask is no longer open).
  if (eventId) revalidatePath(routes.vendorDashboard.clients.detail(eventId), 'layout');
  // 📶 A teammate holds this day for expo mode (`event_vendors_respect_offline_holds`): only they can take it.
  const flag = error
    ? /service_on_hold/.test(error.message ?? '') ? 'service_on_hold' : /date_held/.test(error.message ?? '') ? 'date_held' : /booking_fee_overdue/.test(error.message ?? '') ? 'fee_overdue' : 'error'
    : (env.status ?? 'ok');
  // `competing` rides along because the refusal it belongs to — "answer the
  // other couples waiting on you for that date first" — is only actionable if
  // the supplier is told HOW MANY. The Overview reads both and says the
  // sentence; before this, nothing read either.
  const competing =
    env.status === 'resolve_others_first' && typeof env.competing === 'number'
      ? `&competing=${env.competing}`
      : '';
  // 🔑 ONE ANSWER: the SAME `feeBilledUnpaid` tells the supplier their fee is due (`lockAgreeNotice` · `ok` with
  // `feeHeld`, which since 9 Dec means "billed, unpaid" — the couple has already been told).
  const feeHeld = flag === 'ok' && feeBilledUnpaid ? `&fee=${LOCK_AGREE_FEE_HELD}` : '';
  const gift = giftStatus && giftStatus !== 'none' ? `&gift=${encodeURIComponent(giftStatus)}` : '';
  // The fee is billed to one account; that account and a Shop Manager of the shop can open its pay page. Anybody else who
  // said yes reads, on the client's page, that it is booked and who pays. Payer unread → neither: today's landing below.
  const feePayer = flag === 'ok' && feeBilledUnpaid ? (await shopFeePayer(booking.shopId)).userId : null;
  const feeOrder = orderOfTheYesBill(feeOutcome);
  const paysIt = feePayer === user.id || Boolean(feePayer && feeOrder && (await paysThisFeeForTheShop(supabase, feeOrder)));
  if (feePayer && !paysIt && eventId) {
    redirect(`${routes.vendorDashboard.clients.detail(eventId)}?tab=details&lock_agree=ok&fee=${LOCK_AGREE_FEE_THEIRS}${gift}`);
  }
  // ── 4 · 💳 THE YES LANDS ON THE PAY PAGE (owner 9 Dec 2026, DECISION_LOG cb0e43d2 decision 5; plan #8939 § 8 item 2,
  // drawing C). A fresh yes that left a BILLED, UNPAID fee goes straight to that fee's pay page — no stop at the card's
  // note, the fee list or the bill. The page says "You took the booking …" and offers "Pay later", which comes back here
  // with the same answer (`lock_agree=ok&fee=held`). A free yes, a refusal, a gift that still needs the card
  // (`gift` other than ok/none), or a bill whose reference cannot be read keep today's landing below.
  if (flag === 'ok' && feeBilledUnpaid && paysIt && (!giftStatus || giftStatus === 'none' || giftStatus === 'ok')) {
    const reference = await referenceOfTheYesBill(createAdminClient(), feeOutcome);
    if (reference) redirect(yesLandsOnPayHref(reference, back));
  }
  // What it comes to now, as the page will show it. Unread → the sentence names no amount.
  const nowPhp = flag === 'price_changed' ? (await feeBaseTotalPhp(createAdminClient(), eventVendorId).catch(() => null))?.totalPhp : null;
  const priceNow = nowPhp ? `&price_now=${nowPhp.toFixed(2)}` : '';
  redirect(`${back}?lock_agree=${flag}${competing}${feeHeld}${gift}${priceNow}`);
}

/**
 * The no — with the supplier's own words, which ARE persisted
 * (`lock_decline_reason`). Declining is also how a supplier clears the
 * `resolve_others_first` refusal on agree: the 2026-06-02 lock requires the
 * non-chosen couples to be told explicitly, never dropped silently.
 */
export async function vendorDeclineLock(formData: FormData) {
  const eventVendorId = formData.get('vendor_id');
  if (typeof eventVendorId !== 'string') throw new Error('Invalid input');
  const rawReason = formData.get('reason');
  const reason =
    typeof rawReason === 'string' && rawReason.trim() ? rawReason.trim().slice(0, 240) : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data, error } = await supabase.rpc('vendor_decline_lock', {
    p_event_vendor_id: eventVendorId,
    p_reason: reason,
  });
  const env = (data ?? {}) as { status?: string; event_id?: string };
  const eventId = typeof env.event_id === 'string' ? env.event_id : null;

  if (!error && env.status === 'ok' && eventId) {
    try {
      const admin = createAdminClient();
      const { data: ev } = await admin
        .from('event_vendors')
        .select('vendor_name')
        .eq('vendor_id', eventVendorId)
        .maybeSingle();
      const vendorName = (ev as { vendor_name?: string } | null)?.vendor_name ?? 'The supplier';
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', eventId)
        .eq('member_type', 'couple');
      for (const m of members ?? []) {
        if (!m.user_id) continue;
        await emitNotification({
          userId: m.user_id,
          type: 'lock_request_declined',
          title: `${vendorName} can't take this booking`,
          // The reason is the whole point of storing it — a refusal the couple
          // cannot read is not a refusal, it is a disappearance.
          body: reason
            ? `${vendorName} said: "${reason}" — you can pick someone else for this.`
            : `${vendorName} turned down this booking. You can pick someone else for this.`,
          relatedUrl: routes.dashboard.vendors.index(eventId),
        });
      }
    } catch (e) {
      console.error(
        `[vendorDeclineLock] couple notify failed for vendor_id=${eventVendorId}:`,
        e,
      );
    }
  }

  // A no that came after the 48 hours is not a decline — the function closes
  // the request as `expired` and records no reason. Same notice, same single
  // call that flips the row, as the late yes above.
  if (!error && env.status === 'expired' && eventId) {
    try {
      await tellCoupleLockRequestExpired(createAdminClient(), { eventId, eventVendorId });
    } catch (e) {
      console.error(
        `[vendorDeclineLock] late-no expiry notify failed for vendor_id=${eventVendorId}:`,
        e,
      );
    }
  }

  const back = lockAnswerReturnTo(formData.get('return_to'));
  revalidatePath('/vendor-dashboard');
  if (back !== '/vendor-dashboard') revalidatePath(back);
  // 🤝 Live walk M15: the no closes the "They asked to book you" layer on the client page too.
  if (eventId) revalidatePath(routes.vendorDashboard.clients.detail(eventId), 'layout');
  const flag = error ? 'error' : (env.status ?? 'ok');
  redirect(`${back}?lock_decline=${flag}`);
}

/**
 * 🗓 WHERE A DATE-CHANGE OR REMOVAL ANSWER LANDS (THE ONE BUILD integration, 8 Nov 2026). Today's rows JUMP to the
 * client's Details now (`ANSWERED_ONLY_ON_TODAY` is empty), so an answer given there stays there: the form posts
 * `return_to` = the bare client card path, and the outcome flag rides `?tab=details&…`. Anything else — no field, a
 * thread path, an absolute URL — lands on Today as these actions always did (`lockAnswerReturnTo`'s one-shape
 * allowlist, narrowed here to the client card).
 */
function dayAnswerBack(formData: FormData, flag: string): string {
  const back = lockAnswerReturnTo(formData.get('return_to'));
  return back.startsWith('/vendor-dashboard/clients/') ? `${back}?tab=details&${flag}` : `/vendor-dashboard?${flag}`;
}

/**
 * The supplier answers a deletion ask — agree, or decline with an optional
 * reason. Owner 2026-08-21: a celebration a supplier was PAID for cannot be
 * removed until they say so.
 *
 * ⚠ THE EVENT IS READ OFF THE ROW, NEVER FROM THE FORM. The RPC returns
 * `{ok, state}` and no event id, and the browser must not name which event this
 * answer belongs to — that is the couple's side of the fence. The row is fetched
 * by the `vendor_id` the RPC has already authorised.
 *
 * 🔑 `no_pending_request` DOES NOT MEAN "WITHDRAWN". The RPC returns it for
 * cancelled, agreed, declined AND never-asked alike. Mapping all four to "they
 * withdrew it" tells a supplier who double-tapped a lie, so the state is read
 * back and the four cases are told apart.
 */
async function answerDeletionRequest(formData: FormData, agree: boolean) {
  const eventVendorId = formData.get('vendor_id');
  if (typeof eventVendorId !== 'string') throw new Error('Invalid input');
  const reasonRaw = formData.get('reason');
  const reason =
    typeof reasonRaw === 'string' && reasonRaw.trim().length > 0
      ? reasonRaw.trim().slice(0, 240)
      : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data, error } = await supabase.rpc('vendor_answer_event_deletion', {
    p_event_vendor_id: eventVendorId,
    p_agree: agree,
    p_reason: reason,
  });

  if (error) {
    console.error('[deletion-answer] rpc failed', error);
    redirect(dayAnswerBack(formData, 'deletion=failed'));
  }

  const env = (data ?? {}) as { ok?: boolean; reason?: string };
  if (env.ok !== true) {
    // Tell the four apart rather than guessing. The admin read is scoped to the
    // row the RPC already authorised this caller for.
    const admin = createAdminClient();
    const { data: row } = await admin
      .from('event_vendors')
      .select('delete_request_state, event_id')
      .eq('vendor_id', eventVendorId)
      .maybeSingle();
    const state = (row?.delete_request_state as string | null) ?? null;
    const outcome =
      state === 'cancelled'
        ? 'withdrawn'
        : state === 'agreed' || state === 'declined'
          ? 'already'
          : 'failed';
    redirect(dayAnswerBack(formData, `deletion=${outcome}`));
  }

  /*
    Tell the COUPLE. Best-effort by contract: the answer is already recorded and
    a notification hiccup must never roll it back. The event id comes from the
    row, not the form.
  */
  const admin = createAdminClient();
  const { data: row } = await admin
    .from('event_vendors')
    .select('event_id, vendor_name')
    .eq('vendor_id', eventVendorId)
    .maybeSingle();
  const eventId = (row?.event_id as string | null) ?? null;
  if (eventId) {
    try {
      const { data: couple } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', eventId)
        .eq('member_type', 'couple');
      const name = (row?.vendor_name as string | null) ?? 'A supplier';
      for (const m of couple ?? []) {
        await emitNotification({
          userId: m.user_id as string,
          type: agree ? 'deletion_request_agreed' : 'deletion_request_declined',
          title: agree
            ? `${name} agreed to the removal`
            : `${name} would rather keep it for now`,
          body: agree
            ? 'You can remove this event now.'
            : reason ?? 'They did not give a reason.',
          relatedUrl: routes.dashboard.index(),
          // Which event: the link is account-level, so the email is told here.
          eventId,
        });
      }
    } catch (err) {
      console.error('[deletion-answer] notify failed', err);
    }
  }

  revalidatePath('/vendor-dashboard');
  if (eventId) revalidatePath(`/vendor-dashboard/clients/${eventId}`);
  redirect(dayAnswerBack(formData, `deletion=${agree ? 'agreed' : 'declined'}`));
}

/**
 * 🗓 MOVE TO <DATE> · UNLOCK MY SERVICE — the supplier's answer to a couple's
 * clashing date (owner 2026-10-01, "A CLASHING DATE GOES TO THE SUPPLIER IN
 * CONFLICT"). ONE action for both buttons (`answer`); the database function
 * `answer_event_date_change` decides who may answer and runs the release;
 * `answerDateChange` tells the couple (and the admins, when money was logged)
 * and, on the last answer, puts the new date in the couple's draft.
 *
 * ⚠ THE EVENT IS READ OFF THE ROW, NEVER FROM THE FORM — the function returns
 * it. Every outcome ends on a named flag the Today page says out loud.
 */
export async function vendorAnswerDateChange(formData: FormData): Promise<void> {
  // The other answer about a booked day: the booking ends (`lib/booking-end.server.ts`). It answers in place, as
  // `vendorAskForPayment` does with `inline=1`; the declared return stays a form action's.
  if (formData.get('booking_end')) {
    const outcome = await runBookingEnd(await createClient(), formData, 'shop');
    if (outcome.ok) {
      revalidatePath('/vendor-dashboard');
      revalidatePath('/vendor-dashboard/customers');
      revalidatePath('/vendor-dashboard/booking-fees');
      revalidatePath('/vendor-dashboard/clients/[eventId]', 'page');
    }
    return outcome as unknown as void;
  }
  const eventVendorId = formData.get('vendor_id');
  const answer = formData.get('answer');
  if (typeof eventVendorId !== 'string' || !eventVendorId || !isSupplierDateAnswer(answer)) {
    redirect(dayAnswerBack(formData, 'date_answer=failed'));
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  const r = await answerDateChange({
    supabase,
    eventVendorId,
    answer,
    supplierName: profile?.business_name?.trim() || 'Your supplier',
  });
  if (!r.ok) {
    const flag = r.reason === 'no_pending_request' ? 'already' : r.reason === 'not_yours' || r.reason === 'owner_or_manager_only' ? r.reason : 'failed';
    redirect(dayAnswerBack(formData, `date_answer=${flag}`));
  }
  revalidatePath('/vendor-dashboard');
  revalidatePath(`/vendor-dashboard/clients/${r.eventId}`);
  redirect(dayAnswerBack(formData, `date_answer=${answer}`));
}

export async function vendorAgreeToDeletion(formData: FormData) {
  return answerDeletionRequest(formData, true);
}

export async function vendorDeclineDeletion(formData: FormData) {
  return answerDeletionRequest(formData, false);
}

// ==========================================================================
// ASK A BOOKED CUSTOMER FOR A PAYMENT (S4, 2026-08-28)
//
// The shop types an amount, what it is for, and optionally when it would like
// it. The couple is told and reads it on the same workspace card that already
// carries their deposit, plan and receipt. Nothing here moves money: the couple
// still pays the shop directly, off-platform, and the ledger is still the only
// record of what arrived.
//
// 🔑 THE INSERT GOES THROUGH THE CALLER'S OWN SESSION, ON PURPOSE. The fence is
// the RLS WITH CHECK on `vendor_payment_asks` (a confirmed booking of a profile
// this caller owns, `status='open'`, `asked_by_user_id = auth.uid()`), and the
// service-role client carries no user — writing through it would step outside
// every one of those rules while looking identical in the diff.
// ==========================================================================

/**
 * vendorAskForPayment — "please send ₱X".
 *
 * Every refusal ends on a NAMED flag the page renders. A guard that refuses in
 * silence is indistinguishable from one that passed, and this one refuses for
 * four different reasons.
 */
export async function vendorAskForPayment(formData: FormData): Promise<void> {
  const eventId = formData.get('event_id');
  const res = await askForPaymentCore(formData);
  // The chat's Payment card (Supplier Build 3 · lane C) sends the SAME ask and stays in the conversation: with
  // `inline=1` the outcome comes back instead of a landing ("a save never resets the screen"). One action, two
  // returns — no second exported route (the server-action budget). The declared return stays a form action's
  // (`Promise<void>`), because the client page binds this to `<form action>` and never posts `inline`; the chat's
  // caller (`chat/cards/card-calls.ts`) reads the outcome back as `PaymentAskOutcome`.
  if (formData.get('inline') === '1') return res as unknown as void;
  if (res.ok) {
    redirect(vendorClientSurfaceHref(String(eventId), 'asks', { shellOn: isRelationshipWorkspaceEnabled(), query: { ask: 'sent' } }));
  }
  if (res.code === 'event') redirect('/vendor-dashboard/customers?tab=clients');
  if (res.code === 'signin') redirect('/login');
  if (res.code === 'shop') redirect('/vendor-dashboard');
  redirect(vendorClientSurfaceHref(String(eventId), 'asks', { shellOn: isRelationshipWorkspaceEnabled(), query: { ask: res.code } }));
}

/** What a payment ask came to — every refusal NAMED. */
export type PaymentAskOutcome =
  | { ok: true }
  | { ok: false; code: 'event' | 'amount' | 'pastdate' | 'signin' | 'shop' | 'notbooked' | 'nottracked' | 'unverified' | 'unknown' | 'error' | `again_${string}` };

/**
 * The ask itself, with no redirect. NOT exported (each export is a Vercel route): `vendorAskForPayment` above is this
 * plus its redirects, byte-for-byte the flags it always rendered — or, with `inline=1`, this outcome returned.
 */
async function askForPaymentCore(formData: FormData): Promise<PaymentAskOutcome> {
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) return { ok: false, code: 'event' };
  const amount = parseAmount(formData.get('amount_php'));
  if (amount === null) return { ok: false, code: 'amount' };
  const dueRaw = formData.get('due_date');
  const dueDate = typeof dueRaw === 'string' && dueRaw.length > 0 ? dueRaw : null;
  // Nobody can pay by a day that has passed.
  if (dueDate && dueDate < manilaTodayYmd()) return { ok: false, code: 'pastdate' };
  const note = nullIfBlank(formData.get('note'), 500);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, code: 'signin' };
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { ok: false, code: 'shop' };
  // 🪪 From the CHAT (`inline=1`) this is a ＋ tool, and a ＋ tool needs a verified shop (UNICHAT ＋ P1). The client
  // page's own ask is not the ＋ and is not gated here. A refused read refuses ('unknown'), never lets it through.
  if (formData.get('inline') === '1') {
    const gate = await shopPlusGate(supabase, profile.vendor_profile_id);
    if (gate !== 'open') return { ok: false, code: gate };
  }

  const eventVendorId = await resolveOwnBookingId(eventId, profile.vendor_profile_id);
  if (!eventVendorId) return { ok: false, code: 'notbooked' };
  // 🤝 Registered after the event: no payment is asked for. A read that was refused asks for nothing either.
  const registered = await readRegisteredAfter(createAdminClient(), { vendorIds: [eventVendorId] });
  if (!registered) return { ok: false, code: 'unknown' };
  if (registered.has(eventVendorId)) return { ok: false, code: 'nottracked' };
  // RLS is the fence: confirmed booking ∩ own profile ∩ status='open' ∩
  // asked_by_user_id = auth.uid(). A shop that is merely in conversation is
  // refused HERE, not by a TypeScript check somebody could route around.
  const askId = sentRowId({ kind: 'payment_ask', userId: user.id, place: eventVendorId, form: formData });
  const { error } = await supabase.from('vendor_payment_asks').insert({
    ...(askId ? { ask_id: askId } : {}),
    event_vendor_id: eventVendorId,
    event_id: eventId,
    vendor_profile_id: profile.vendor_profile_id,
    amount_php: amount,
    note,
    due_date: dueDate,
    status: 'open',
    asked_by_user_id: user.id,
  });
  // 🧾 The same sheet a second time (`lib/sent-once.ts`): nothing was written, so nobody is told again.
  if (askId && isTheSameRow(error, 'vendor_payment_asks')) {
    const { data: first } = await supabase.from('vendor_payment_asks').select('event_vendor_id, amount_php, due_date, note').eq('ask_id', askId).maybeSingle();
    const repeat = repeatOf(first, (r) => r.event_vendor_id === eventVendorId, { amount_php: amount, due_date: dueDate }, { note }, (r) => ({ amountPhp: Number(r.amount_php), day: r.due_date }));
    revalidatePath(`/vendor-dashboard/clients/${eventId}`);
    return repeat.state === 'same' ? { ok: true } : { ok: false, code: repeatFlag(repeat) };
  }

  if (!error) {
    try {
      const admin = createAdminClient();
      const shopName = profile.business_name?.trim() || 'Your supplier';
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', eventId)
        .eq('member_type', 'couple');
      for (const m of members ?? []) {
        if (!m.user_id) continue;
        await emitNotification({
          userId: m.user_id as string,
          type: 'vendor_payment_asked',
          title: `${shopName} asked for a payment`,
          // The amount is the whole point of the message — a notice saying
          // "they asked for something" makes the reader open the page to find
          // out what, which is the shape this repo already fixed once on the
          // Papic studio banner that named no figure.
          body: note ? `${formatPhp(amount)} — ${note}` : formatPhp(amount),
          relatedUrl: `${routes.dashboard.vendors.workspace(eventId, eventVendorId)}?tab=payments`,
        });
      }
    } catch (e) {
      console.error('[vendorAskForPayment] couple notify failed:', e);
    }
    // 💸 THE ASK REACHES THE COUPLE'S OPEN CHAT AT ONCE (chat gaps, 8 Nov). A payment ask is not a chat message, so
    // the couple's open thread showed nothing until a reload. One Setnayan line (no free-text note in it) arrives live
    // on the stream's existing channel, and the stream re-draws the money around it once (`lib/chat-live-refresh.ts`).
    await postThreadSystemLine(createAdminClient(), {
      eventId,
      vendorProfileId: profile.vendor_profile_id,
      body: paymentAskedLine({ amountPhp: amount, dueDate }),
    });
  }

  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
  return error ? { ok: false, code: 'error' } : { ok: true };
}

/**
 * vendorWithdrawPaymentAsk — take it back.
 *
 * 🔑 THE INVERSE, SHIPPED WITH THE FORWARD PRIMITIVE. An ask is a sentence about
 * somebody's money; leaving it on their screen after it is settled or was a
 * mistake is the defect, not a missing nicety.
 *
 * Forwards to the single-winner SECURITY DEFINER RPC — the only writer of a
 * resolved state, since neither side holds an UPDATE policy or an UPDATE grant.
 * Called on the CALLER'S OWN SESSION: the RPC resolves ownership from
 * `auth.uid()`, which is NULL on the service-role client, so a service-role
 * call would refuse every withdrawal while looking finished.
 */
export async function vendorWithdrawPaymentAsk(formData: FormData) {
  const eventId = formData.get('event_id');
  const askId = formData.get('ask_id');
  if (typeof eventId !== 'string' || typeof askId !== 'string') {
    redirect('/vendor-dashboard/customers?tab=clients');
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data, error } = await supabase.rpc('withdraw_vendor_payment_ask', {
    p_ask_id: askId,
  });
  const ok = !error && (data as { ok?: boolean } | null)?.ok === true;

  revalidatePath(`/vendor-dashboard/clients/${eventId}`);
  redirect(
    vendorClientSurfaceHref(eventId, 'asks', {
      shellOn: isRelationshipWorkspaceEnabled(),
      query: { ask: ok ? 'withdrawn' : 'error' },
    }),
  );
}

/**
 * "WAITING LIST" ON A FULL DAY (owner 2026-11-04, DAY CHECK BEFORE ACCEPT — `lib/day-check.ts`). Where Agree would
 * be refused because the day is full, the supplier can instead put the asking couple on the shop's EXISTING waiting
 * list (`vendor_date_waitlist` — the row the couple's own "Join the waitlist" writes, so the shipped "a slot opened →
 * tell them first" path reaches them) and tell them so in their chat, politely.
 *
 * 🔑 The RPC decides, not this action: `vendor_waitlist_the_ask` carries `vendor_agree_to_lock`'s ownership gate and
 * refuses (`not_full`) unless the SAME verdict the panel drew says the day is full. The message rides the shipped
 * send path (`sendChatMessageCore` — its gates, its notice); no email is added. The ask itself is left as it is —
 * turning it down stays the supplier's own, separate answer.
 *
 * 🪟 IN PLACE (house rule "a save never resets the screen"): no redirect — the answer RETURNS (`{ status }`) to the
 * form's own `useActionState` (`_components/waitlist-form.tsx`), which says it under the button, and the page is
 * revalidated so the line reads the day again.
 */
export async function vendorWaitlistTheAsk(
  _prev: { status: string } | null,
  formData: FormData,
): Promise<{ status: string }> {
  const eventVendorId = formData.get('vendor_id');
  if (typeof eventVendorId !== 'string') throw new Error('Invalid input');
  const back = lockAnswerReturnTo(formData.get('return_to'));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data, error } = await supabase.rpc('vendor_waitlist_the_ask', { p_event_vendor_id: eventVendorId });
  const env = (data ?? {}) as { status?: string; event_id?: string; date?: string; vendor_profile_id?: string };
  let flag = error ? 'error' : typeof env.status === 'string' ? env.status : 'error';
  if (error) console.error('[vendorWaitlistTheAsk] rpc failed:', error.message);

  // Tell them in their chat — only on a fresh add (an `already` was told the first time).
  if (flag === 'ok' && typeof env.event_id === 'string' && typeof env.date === 'string' && typeof env.vendor_profile_id === 'string') {
    const { data: thread } = await supabase
      .from('chat_threads')
      .select('thread_id')
      .eq('event_id', env.event_id)
      .eq('vendor_profile_id', env.vendor_profile_id)
      .maybeSingle();
    const threadId = (thread as { thread_id?: string } | null)?.thread_id ?? null;
    const sent = threadId
      ? await sendChatMessageCore(supabase, { threadId, body: waitlistMessage(shortDayWords(env.date)), asSide: 'vendor' }).catch(() => null)
      : null;
    if (!sent?.ok) flag = 'ok_unsent';
  }

  revalidatePath('/vendor-dashboard');
  if (back !== '/vendor-dashboard') revalidatePath(back);
  return { status: flag };
}
