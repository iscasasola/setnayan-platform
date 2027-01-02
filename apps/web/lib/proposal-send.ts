import { NO_NEW_QUOTE, noNewQuoteOf } from '@/lib/no-new-quote-words';
import { saysOnlyHow } from '@/lib/quote-line-price-words';
import { ROLE_NOT_READ_TRY_AGAIN, clientMoneyAnswer } from '@/lib/vendor-role';
import { heldPax } from '@/lib/guest-count-given';
import { eventsWithNoCountGiven } from '@/lib/guest-count-given.server';
import { manilaTodayIsoFor, validUntilRefusal } from '@/lib/quote-valid-until';
import { needsGuestCount } from '@/lib/quote-money';
import { keepLineStructure, lineStructureOf } from '@/lib/quote-line-structure';
import { offerTakenRefusal } from '@/lib/offer-taken';
import { offerDayRefusal } from '@/lib/offer-day.server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_QUOTE_NOTE_TAIL } from './accepted-quote-terms';
import { createAdminClient } from '@/lib/supabase/admin';
import { demoBookingRefusal, demoRefusalFromDbError } from '@/lib/demo-scope';
import { fetchOwnVendorProfile, type VendorProfileRow } from '@/lib/vendor-profile';
import { fetchThreadById, type ChatThreadRow } from '@/lib/chat';
import { notifyOtherParty } from '@/lib/chat-notify.server';
import { resolveTokens, formatCentavos, type ProposalLineItem } from '@/lib/vendor-proposals';
import {
  resolveProposalValues,
  resolvePackageLineItems,
  minimalBrief,
  type ProposalBrief,
} from '@/lib/proposal-merge';
import {
  sanitizeAndResolveSchedule,
  type ResolvedSchedule,
} from '@/lib/proposal-payment-schedule';
import { applyFreeTransportToQuote } from '@/lib/vendor-free-transport';
import { resolveThreadFreeTransport } from '@/lib/vendor-free-transport.server';
import { resolveQuoteTotalCentavos } from '@/lib/quote-total';
import { writeQuoteShopGifts } from '@/lib/shop-gifts.server';
import { quoteTermsFromCards } from '@/lib/deal-end';

/**
 * Shared CORE for the in-chat vendor proposal (a "quote" is simply a proposal
 * with a total). Split out of the collocated server action so the SAME
 * ownership + accepted-thread gating + draft→sent freeze runs under both the
 * web action (sendProposalFromChat) and the native endpoint
 * (api/vendor/chat/[threadId]/proposal). The caller passes its OWN RLS-scoped
 * client; we never write a price the couple didn't accept — acceptance still
 * goes through the DB-guarded respond_vendor_proposal RPC.
 *
 * Two entry points share the gating + card-post below:
 *   • sendProposalCore       — template + package-resolved line items (the
 *                              original data-link path). UNCHANGED behavior.
 *   • sendCustomProposalCore — Vendor Proposal Maker (PR 3): the vendor AUTHORS
 *                              the line items in the in-thread editor and passes
 *                              them in explicitly (pricing bases + freebies +
 *                              crew/transport already resolved to centavos via
 *                              lib/package-line-pricing.ts). Same gate, same
 *                              draft→sent freeze, same in-thread card.
 */

export type SendProposalError =
  // 📅 No lifetime quotation (2026-11-09): a quote is not sent without a Valid until after today.
  | 'needs_valid_until'
  // 👥 No guessed guest count (24 Nov 2026): per-guest lines need a count or a minimum before a quote is sent.
  | 'needs_guest_count'
  // 💳 Pay in full (2026-11-09): a plan whose payments do not add up to the quote total is refused, never saved.
  | 'plan_not_in_full'
  | 'unauthenticated'
  | 'not_owner'
  | 'thread_closed'
  | 'tier_free'
  | 'needs_template'
  // Booking-fee prepaid gate: a fee is owed on this send and hasn't been paid.
  // Only reachable when the fee is ENFORCED (flag on + live Maya rail); until then
  // the gate always clears. The draft is left in place to be completed at checkout.
  | 'fee_unpaid'
  // S5 · a new quote would supersede an ACCEPTED one, and the booking behind it
  // is already real (confirmed status) or the couple has asked to lock at it
  // (`lock_request_state = 'pending'`). `vendor_may_requote` says which, BEFORE
  // anything is inserted; `supersede_prior_vendor_proposals` refuses the same
  // two cases as the backstop.
  | 'deal_locked'
  | 'lock_requested'
  // 🎁 the shop's own gifts on the quote did not fit (over the limit, short in stock, off sale) — re-judged on send.
  | 'gift_refused'
  // 🧪 the demo rule (lib/demo-scope.ts): a demo shop on a real event, or a real shop on a demo event. `message` is the
  // sentence that says which — the senders show it instead of "please try again", because trying again never works.
  | 'demo_scope'
  // 🧾 a "first N couples" offer on this quote is already used up by other couples (OWN-01).
  | 'offer_taken'
  /** 📅 An offer on the quote depends on the event day, and the day is not picked or is not one of its days. */
  | 'offer_day'
  | 'failed';

export type SendProposalResult =
  | { ok: true; proposalId: string; publicId: string; cardPosted: boolean; priceLabel: string; /** The thread's event — the supplier's client page to refresh. */ eventId: string | null }
  | { ok: false; code: SendProposalError; message: string };

export interface SendProposalInput {
  threadId: string;
  templateId: string;
  /** Optional — falls back to the template's default package. */
  packageId?: string | null;
  /** Optional manual total (PHP) used only when no package priced it. */
  totalPhp?: number | null;
  /** Optional YYYY-MM-DD quote expiry. */
  validUntil?: string | null;
  /** Optional custom title. */
  title?: string | null;
  /**
   * THE SETNAYAN GIFT ON THIS QUOTE — the supplier's yes/no, owner 2026-09-22
   * ("per-quote switch"). The same meaning it has on the line-item path:
   * `true`/`false` is a decision this quote made, `null` or absent means it
   * said nothing and the service card still answers.
   *
   * ⛔ Not an amount. 40% of the fee, capped, proportional along the ladder.
   */
  includesSetnayanGift?: boolean | null;
}

/* ──────────────────────────────────────────────────────────────────────── */
/* Shared gating + card-post (identical under both send paths)              */
/* ──────────────────────────────────────────────────────────────────────── */

/**
 * The draft INSERT failed. The trigger `refuse_demo_cross_booking` is the backstop for the demo rule — its refusal gets
 * its own sentence; anything else is logged with its Postgres code (the generic notice alone hid the cause, 13 Nov).
 */
/**
 * The terms of the cards a quote is built from, as one text (`quoteTermsFromCards`, lib/deal-end.ts). '' = the cards
 * state none, or the quote was built from no card. null = the read was refused — never treated as "no terms".
 * Only the shop's OWN cards are read, whatever ids the wire sent.
 */
async function termsForQuoteCards(supabase: SupabaseClient, vendorProfileId: string, serviceCardIds: readonly string[] | null): Promise<string | null> {
  const ids = [...new Set((serviceCardIds ?? []).filter((x) => typeof x === 'string' && x.length > 0))].slice(0, 40);
  if (ids.length === 0) return '';
  const [cards, rows] = await Promise.all([
    supabase.from('vendor_services').select('vendor_service_id, title').eq('vendor_profile_id', vendorProfileId).in('vendor_service_id', ids),
    supabase
      .from('vendor_service_payment_schedules')
      .select('vendor_service_id, seq, label, cancellation_terms, downpayment_non_refundable, refund_window_days, no_show_forfeit')
      .eq('vendor_profile_id', vendorProfileId)
      .in('vendor_service_id', ids)
      .order('seq', { ascending: true }),
  ]);
  if (cards.error || rows.error) {
    console.error('[proposal-send] the quote’s terms were not read:', (cards.error ?? rows.error)?.message);
    return null;
  }
  type TermRow = { vendor_service_id: string; seq: number; label: string; cancellation_terms: string | null; downpayment_non_refundable: boolean; refund_window_days: number | null; no_show_forfeit: boolean };
  const byCard = new Map<string, TermRow[]>();
  for (const r of (rows.data ?? []) as TermRow[]) byCard.set(r.vendor_service_id, [...(byCard.get(r.vendor_service_id) ?? []), r]);
  const titleOf = new Map(((cards.data ?? []) as { vendor_service_id: string; title: string | null }[]).map((c) => [c.vendor_service_id, c.title]));
  // In the order the quote names its cards; a card that is not this shop's is simply not in `titleOf`.
  return quoteTermsFromCards(ids.filter((id) => titleOf.has(id)).map((id) => ({ title: titleOf.get(id) ?? null, rows: byCard.get(id) ?? [] })));
}

function insertRefusal(insErr: { code?: string; message?: string } | null): { ok: false; code: SendProposalError; message: string } {
  const demo = demoRefusalFromDbError(insErr);
  if (demo) return { ok: false, code: 'demo_scope', message: demo };
  console.error('[proposal-send] draft insert refused:', insErr?.code ?? 'no row', insErr?.message ?? '');
  return { ok: false, code: 'failed', message: 'Couldn’t send that quote. Please try again.' };
}

type ThreadGate =
  | { ok: true; user: { id: string }; profile: VendorProfileRow; thread: ChatThreadRow }
  | { ok: false; code: SendProposalError; message: string };

/**
 * The ownership + accepted-thread + FREE-tier gate every proposal send must
 * clear before it may INSERT a vendor_proposals row and post a chat card.
 * Extracted verbatim from the original sendProposalCore body so the custom
 * (vendor-authored) send path enforces the EXACT same guarantees — a FREE
 * vendor, a foreign thread, or a not-yet-accepted inquiry can never post a
 * proposal card here.
 */
async function gateVendorProposalThread(
  supabase: SupabaseClient,
  threadId: string,
): Promise<ThreadGate> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, code: 'unauthenticated', message: 'Sign in again to send a quote.' };

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { ok: false, code: 'not_owner', message: 'No supplier profile for this account.' };

  const thread = await fetchThreadById(supabase, threadId);
  if (!thread || thread.vendor_profile_id !== profile.vendor_profile_id) {
    return { ok: false, code: 'not_owner', message: 'This conversation isn’t yours.' };
  }
  const mayQuote = await clientMoneyAnswer(supabase, user.id, profile.vendor_profile_id);
  if (mayQuote === 'unread') return { ok: false, code: 'failed', message: ROLE_NOT_READ_TRY_AGAIN };
  if (mayQuote === 'no') {
    return { ok: false, code: 'not_owner', message: 'Your role doesn’t send quotes.' };
  }
  // A quote is a real reply — only on an open (accepted) conversation.
  if (thread.inquiry_status !== 'accepted') {
    return {
      ok: false,
      code: 'thread_closed',
      message: 'You can only send a quote on an open conversation.',
    };
  }

  // 🧪 A DEMO SHOP NEVER QUOTES A REAL EVENT, a real shop never quotes a demo event (owner 2026-11-06,
  // lib/demo-scope.ts). A legacy thread that pairs the two keeps its history but can carry no new quote; the
  // trigger `refuse_demo_cross_booking` on vendor_proposals is the backstop.
  {
    const demoRefusal = await demoBookingRefusal(createAdminClient(), {
      eventId: thread.event_id,
      vendorProfileId: profile.vendor_profile_id,
    });
    if (demoRefusal) return { ok: false, code: 'demo_scope', message: demoRefusal };
  }

  // ── S5 · MAY THIS SUPPLIER RE-QUOTE? ──────────────────────────────────────
  // A new quote supersedes the live one, INCLUDING an accepted one (owner,
  // 2026-09-18: "they can do updates and must be reaccepted"). The two cases
  // where it may not: the booking is already confirmed, or the couple has an
  // open request to lock at the accepted price. Asked here, before a single
  // row is written, so the supplier is told at the door rather than left with
  // a half-sent quote. The supplier cannot read `event_vendors` through their
  // own session, so this is a DEFINER RPC scoped to their own profile.
  //
  // A refused or failed READ must not pass as "may" — the RPC is the only thing
  // standing between a re-quote and a booking the couple believes is settled.
  {
    const { data: blocker, error: blockerErr } = await supabase.rpc('vendor_may_requote', {
      p_event_id: thread.event_id,
      p_vendor_profile_id: profile.vendor_profile_id,
    });
    if (blockerErr) {
      console.error('[proposal-send] vendor_may_requote refused', blockerErr);
      return { ok: false, code: 'failed', message: 'Couldn’t check this booking just now. Please try again.' };
    }
    const why = noNewQuoteOf(blocker);
    if (why) return { ok: false, code: why, message: NO_NEW_QUOTE[why] };
  }

  // Inbox ungated (owner 2026-07-24) — the mirrored FREE-tier block that used to
  // sit here (matching sendChatMessageCore's tier gate) has been REMOVED. A
  // proposal is an answer, and the inbox is never locked by tier: a vendor on any
  // tier who has an accepted thread can post a proposal. The gate this mirrored
  // is gone in lib/chat-send.ts, so keeping it here would re-introduce the wall
  // we just removed. Couple-side spam protection is unaffected (it lives on the
  // inquiry-open path in lib/inquiry-gate.ts, not here).

  return { ok: true, user, profile, thread };
}

/**
 * Retire any earlier still-live proposal for this (event, vendor) so the couple
 * can't accept a stale quote, then post the proposal AS a message into the
 * thread (the in-thread card) and notify the couple. Shared tail for both send
 * paths — behavior identical to the original sendProposalCore steps 6+7.
 */
async function supersedeAndPostCard(
  supabase: SupabaseClient,
  args: {
    thread: ChatThreadRow;
    userId: string;
    eventId: string;
    proposalId: string;
    title: string;
    totalCentavos: number;
  },
): Promise<{ cardPosted: boolean; priceLabel: string }> {
  const { thread, userId, eventId, proposalId, title, totalCentavos } = args;

  // S5 · WHAT IS THIS NEW QUOTE REPLACING? Read before retiring, so the card
  // and the notification can say "updated" and — when the couple had ALREADY
  // accepted — that their acceptance no longer stands. The supplier reads
  // their own rows here (RLS: own org).
  const { data: priorRows } = await supabase
    .from('vendor_proposals')
    .select('status')
    .eq('event_id', eventId)
    .eq('vendor_profile_id', thread.vendor_profile_id)
    .neq('proposal_id', proposalId)
    .in('status', ['sent', 'viewed', 'accepted']);
  const prior = (priorRows ?? []) as Array<{ status: string }>;
  const replacesAccepted = prior.some((p) => p.status === 'accepted');
  const replacesAny = prior.length > 0;

  // Retire any earlier still-live proposal for this (event, vendor) — now
  // INCLUDING an accepted one (owner, 2026-09-18) — so the couple can't accept
  // or lock a stale quote. DEFINER RPC — RLS blocks the vendor from updating
  // non-draft rows directly. The gate already asked `vendor_may_requote`, so a
  // refusal here is a race; it is READ and logged, never swallowed — a quote
  // that posted while the old accepted one stayed live is two live quotes.
  const { error: supersedeErr } = await supabase.rpc('supersede_prior_vendor_proposals', {
    p_event_id: eventId,
    p_vendor_profile_id: thread.vendor_profile_id,
    p_keep_proposal_id: proposalId,
  });
  if (supersedeErr) {
    console.error(
      `[proposal-send] supersede refused for proposal_id=${proposalId}:`,
      supersedeErr.message,
    );
  }

  // Post the proposal AS a message into the thread (the in-thread card).
  // sender_role='vendor' also stamps vendor_first_reply_at via the DB trigger.
  const priceLabel = totalCentavos > 0 ? formatCentavos(totalCentavos) : 'Price on request';
  // An UPDATED quote says so, and says what it means for an acceptance already
  // given — the couple must accept again; the earlier card stays as history.
  const body = replacesAccepted
    ? `📄 Updated quote — “${title}” · ${priceLabel}. This replaces the quote you accepted, so please review and accept again.`
    : replacesAny
      ? `📄 Updated quote — “${title}” · ${priceLabel}. This replaces the earlier quote. Tap to review and accept.`
      : `📄 Quote — “${title}” · ${priceLabel}. Tap to see the quote.`;
  // sender_user_id / sender_role omitted — `authenticated` cannot write either
  // (migration 20271132839561); the DB derives them from auth.uid(). The row
  // still lands as 'vendor' because gateVendorProposalThread has already
  // established that the caller OWNS this vendor profile and that the thread
  // belongs to it, which is exactly what the derivation resolves.
  const { error: msgErr } = await supabase.from('chat_messages').insert({
    thread_id: thread.thread_id,
    event_id: eventId,
    vendor_profile_id: thread.vendor_profile_id,
    body,
    proposal_id: proposalId,
    // 🗣 THE QUOTE IS THE SUPPLIER'S WORD (supplier walk 24 Nov 2026): with no side asked, the DB derives "couple
    // first", so on an account that is ALSO the event's host the quote landed as the couple's line and Today said
    // "Reply to … · 'Quote ₱… sent'". The supplier sent it; say so (`chat_messages.sent_as`, re-checked by the DB).
    sent_as: 'vendor',
  });

  // Notify the couple, same path as a normal vendor message — fire even if the
  // in-thread card failed to post (msgErr), so they still learn a proposal
  // arrived (it's live at /proposals/{public_id} regardless of the card).
  await notifyOtherParty({
    threadId: thread.thread_id,
    eventId,
    vendorProfileId: thread.vendor_profile_id,
    senderRole: 'vendor',
    senderUserId: userId,
    body,
    isFirstMessage: false,
  });

  return { cardPosted: !msgErr, priceLabel };
}

/* ──────────────────────────────────────────────────────────────────────── */
/* Path 1 — template + package-resolved proposal (UNCHANGED behavior)       */
/* ──────────────────────────────────────────────────────────────────────── */

export async function sendProposalCore(
  supabase: SupabaseClient,
  input: SendProposalInput,
): Promise<SendProposalResult> {
  const gate = await gateVendorProposalThread(supabase, input.threadId);
  if (!gate.ok) return gate;
  const { user, profile, thread } = gate;

  const templateId = input.templateId?.trim() ?? '';
  if (!templateId) return { ok: false, code: 'needs_template', message: 'Pick a template to send a quote.' };

  const eventId = thread.event_id;

  // 1 · Template (RLS: own org only).
  const { data: template } = await supabase
    .from('vendor_proposal_templates')
    .select('template_id, body, terms, default_package_id')
    .eq('template_id', templateId)
    .maybeSingle();
  if (!template) return { ok: false, code: 'needs_template', message: 'Pick a template to send a quote.' };

  // 2 · Brief — booked threads resolve the rich auto-fill; inquiry threads fall
  // back to a minimal brief (event identity only, no shared planning data).
  let brief: ProposalBrief;
  const { data: briefData } = await supabase.rpc('get_vendor_event_brief', { p_event_id: eventId });
  if (briefData) {
    brief = briefData as ProposalBrief;
  } else {
    const { data: ev } = await supabase
      .from('events')
      .select('display_name, event_date, venue_name, venue_address')
      .eq('event_id', eventId)
      .maybeSingle();
    brief = minimalBrief({
      display_name: ev?.display_name ?? null,
      event_date: ev?.event_date ?? null,
      venue_name: ev?.venue_name ?? null,
      venue_address: ev?.venue_address ?? null,
    });
  }

  // 3 · Package line items + manual-total fallback (mirrors createProposal).
  const packageId = (input.packageId ?? '').trim() || template.default_package_id || null;
  const {
    packageName,
    totalCentavos: pkgTotal,
    lineItems,
  } = await resolvePackageLineItems(supabase, profile.vendor_profile_id, packageId);
  // ⚠ THE PACKAGE WINS. Kept in lib/quote-total.ts so the in-chat composer can
  // PREVIEW against the same rule — it previously previewed off the typed field
  // alone and quoted a gift 2.3x below the bill. One function, no drift.
  const totalCentavos = resolveQuoteTotalCentavos(pkgTotal, input.totalPhp);

  // 4 · Resolve merge tokens (shared resolver) + title.
  const values = resolveProposalValues(brief, {
    businessName: profile.business_name ?? null,
    packageName,
    totalCentavos,
  });
  const titleRaw = (input.title ?? '').trim().slice(0, 160);
  const title =
    titleRaw ||
    `${profile.business_name ?? 'Quote'} — ${brief.event.display_name ?? 'your event'}`.slice(0, 160);

  const validUntil = (input.validUntil ?? '').trim();
  // 📅 No lifetime quotation (2026-11-09) — refused at the door, before a row is written. The event-day bound is the
  // send trigger's (`tg_vendor_proposals_valid_until`), which names it.
  {
    const refusal = validUntilRefusal(validUntil, manilaTodayIsoFor(Date.now()), null);
    if (refusal) return { ok: false, code: 'needs_valid_until', message: refusal };
  }

  // 5 · Insert as draft, then flip to sent (the draft→sent freeze is what the
  // UPDATE-draft RLS allows; inserting 'sent' directly would fail the policy).
  const { data: inserted, error: insErr } = await supabase
    .from('vendor_proposals')
    .insert({
      vendor_profile_id: profile.vendor_profile_id,
      event_id: eventId,
      template_id: template.template_id,
      title,
      merge_snapshot: {
        values,
        confirmed_guests: brief.pax.attending,
        resolved_at: new Date().toISOString(),
      },
      rendered_body: resolveTokens(template.body, values),
      rendered_terms: resolveTokens(template.terms, values),
      line_items: lineItems,
      total_centavos: totalCentavos,
      valid_until: /^\d{4}-\d{2}-\d{2}$/.test(validUntil) ? validUntil : null,
      /*
        THE SETNAYAN GIFT ON THIS QUOTE — the SAME column the line-item builder
        writes (migration 20271240324859). Both composers live in the one
        `build-quote` panel, and until this line only one of them carried the
        supplier's answer: a quote sent from a saved template said nothing and
        silently fell back to the service card.

        ⚠ `null` IS THE HONEST DEFAULT and must stay one. A template send that
        never rendered a switch has made no decision; writing `false` here would
        retract a gift the supplier's card actively promises.
      */
      includes_setnayan_gift: input.includesSetnayanGift ?? null,
      status: 'draft',
    })
    .select('proposal_id, public_id')
    .single();
  if (insErr || !inserted) return insertRefusal(insErr);

  // 5b · Booking-fee prepaid SEND-gate RETIRED 2026-07-24 — the fee TRIGGER moved
  // to the LOCK (finalizeVendor → collectBookingFeeAtLock; base = the couple-
  // confirmed agreed total). Retired to guarantee a SINGLE trigger; leaving it
  // would double-charge once the rail flag flips. Byte-identical today (inert).

  const { error: sendErr } = await supabase
    .from('vendor_proposals')
    .update({ status: 'sent', sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('proposal_id', inserted.proposal_id)
    .eq('status', 'draft');
  if (sendErr) {
    // Don't strand the just-created draft — couples can't see drafts, but a
    // retry would otherwise pile up orphans. Best-effort cleanup (RLS scopes
    // the delete to the vendor's own draft).
    await supabase
      .from('vendor_proposals')
      .delete()
      .eq('proposal_id', inserted.proposal_id)
      .eq('status', 'draft');
    const taken = offerTakenRefusal(sendErr);
    if (taken) return { ok: false, code: 'offer_taken', message: taken };
    console.error('[proposal-send] draft→sent flip refused:', sendErr.code, sendErr.message);
    return { ok: false, code: 'failed', message: 'Couldn’t send that quote. Please try again.' };
  }

  const { cardPosted, priceLabel } = await supersedeAndPostCard(supabase, {
    thread,
    userId: user.id,
    eventId,
    proposalId: inserted.proposal_id,
    title,
    totalCentavos,
  });

  return {
    ok: true,
    eventId: eventId ?? null,
    proposalId: inserted.proposal_id,
    publicId: inserted.public_id,
    cardPosted,
    priceLabel,
  };
}

/* ──────────────────────────────────────────────────────────────────────── */
/* Path 2 — vendor-authored custom proposal (Vendor Proposal Maker · PR 3)  */
/* ──────────────────────────────────────────────────────────────────────── */

export interface SendCustomProposalInput {
  threadId: string;
  /**
   * Vendor-authored, already-resolved line items (centavos). Freebies carry a
   * null amount (render "Complimentary"); discount + crew-meal-offset credit
   * ride as NEGATIVE lines so the itemization reconciles to total_centavos.
   */
  lineItems: ProposalLineItem[];
  /** Optional YYYY-MM-DD quote expiry. */
  validUntil?: string | null;
  /** Optional custom title (auto-titled from business + event if blank). */
  title?: string | null;
  /** Optional free-text note shown to the couple as the proposal body. */
  note?: string | null;
  /**
   * Optional self-balancing payment schedule draft (Vendor Proposal Maker § 8).
   * Raw wire shape — { manual, autoBalance, baseCentavos, creditCentavos } — that
   * the server RE-RESOLVES through the pure resolver so the persisted numbers are
   * authoritative, never the client's arithmetic. Null / no installments → no
   * schedule stored ({}), the proposal renders line items only.
   */
  schedule?: unknown;
  /**
   * Optional array of the vendor's own vendor_payment_methods.payment_method_id
   * to show the couple with this quote (§ 9). Validated server-side against the
   * vendor's OWN methods; unknown ids are dropped. [] = show all approved.
   */
  paymentMethodIds?: string[] | null;
  /**
   * THE SETNAYAN GIFT ON THIS QUOTE — the supplier's yes/no, owner 2026-09-22
   * ("per-quote switch"). `true` / `false` is a decision this quote makes;
   * `null` or absent means the quote says NOTHING and the booking keeps
   * falling back to the service card's own switch.
   *
   * ⛔ Not an amount. The gift stays 40% of the booking fee, capped, spent
   * proportionally along the live ladder (owner 2026-09-09: "no dial").
   */
  includesSetnayanGift?: boolean | null;
  /**
   * The `vendor_services` leaf ids this quote was built from. `undefined`/`null`
   * = this quote never said, and the thread falls back to its timestamp rule.
   * `[]` is a real answer: built from no card.
   *
   * ⚠ ONLY THIS PATH SETS IT. `sendProposalCore` above sends a saved
   * template/package and has no card picker, so it genuinely does not know —
   * NULL is the honest value there, not an empty array.
   */
  serviceCardIds?: string[] | null;
  /**
   * 🎁 The shop's own gifts, one pack code per pack (owner 2026-11-04). A REQUEST: `writeQuoteShopGifts` re-judges it
   * against a fresh read of the stock and the limit, and a refusal stops the send.
   */
  shopGiftCodes?: string[] | null;
  /**
   * 👥 PAX FOLLOWS THEIR GUEST LIST (owner 12 Nov 2026): the live count the maker read, the supplier's ONE quote-level
   * minimum, and what it billed (= max of the two). Written into `merge_snapshot` as `billed_pax` / `min_pax` (no
   * schema change); a revision re-opens at the same minimum. Absent = an older client: nothing is written.
   */
  pax?: { live: number; min: number; billed: number } | null;
}

/** The pax facts for `merge_snapshot` — whole non-negative counts, billed never below the minimum. {} when absent. */
export function quotePaxSnapshot(pax: SendCustomProposalInput['pax']): { billed_pax?: number; min_pax?: number } {
  if (!pax) return {};
  const n = (v: unknown) => {
    const x = Math.round(Number(v));
    return Number.isFinite(x) && x >= 0 ? x : 0;
  };
  const min = n(pax.min);
  return { billed_pax: Math.max(n(pax.billed), n(pax.live), min), min_pax: min };
}

/**
 * The wire's schedule with its base replaced by the server's own total. The crew-meal credit rides as a NEGATIVE line
 * inside `totalCentavos`, so the plan's pre-credit base is the total plus that credit.
 */
export function withServerBase(raw: unknown, totalCentavos: number): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const credit = Math.max(0, Math.round(Number((raw as { creditCentavos?: unknown }).creditCentavos) || 0));
  return { ...(raw as object), baseCentavos: Math.max(0, Math.round(totalCentavos)) + credit };
}

/** Why a resolved plan may not be sent (it does not pay the quote total in full), or null. */
export function planRefusal(schedule: ResolvedSchedule, totalCentavos: number): string | null {
  if (schedule.over_by_centavos > 0) return 'The payments add up to more than the quote — trim a payment, then send.';
  if (schedule.credit_over_centavos > 0) return 'The crew-meal credit is more than the payments after the first — trim it, then send.';
  if (schedule.total_centavos !== Math.max(0, Math.round(totalCentavos))) {
    return 'The payment plan must pay the whole quote — nothing was sent.';
  }
  return null;
}

const MAX_CUSTOM_LINE_ITEMS = 60;
const MAX_PAYMENT_METHODS = 12;

/** Coerce anything to a finite integer (0 fallback). */
function intOrZero(v: unknown): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Sanitize the vendor-authored line items server-side and RECOMPUTE the total
 * from them, so the persisted total_centavos always equals the itemization the
 * couple sees (the client can't drift the headline off its own lines). Null
 * amounts (freebies / distance-transport) stay null and contribute nothing.
 * Returns the clamped line items + the derived non-negative total.
 */
function sanitizeCustomLineItems(
  raw: ProposalLineItem[],
): { lineItems: ProposalLineItem[]; totalCentavos: number } {
  const lineItems: ProposalLineItem[] = (Array.isArray(raw) ? raw : [])
    .slice(0, MAX_CUSTOM_LINE_ITEMS)
    .map((li) => {
      const label = String(li?.label ?? '').trim().slice(0, 200) || 'Line item';
      const detailRaw = li?.detail == null ? null : String(li.detail).trim().slice(0, 200);
      const amount =
        li?.amount_centavos == null || !Number.isFinite(Number(li.amount_centavos))
          ? null
          : intOrZero(li.amount_centavos);
      // 🧭 The line's pricing facts (card · basis · rate · offer) ride along, validated — lib/quote-line-structure.ts.
      return { label, detail: detailRaw && detailRaw.length > 0 ? detailRaw : null, amount_centavos: amount, ...lineStructureOf(li) };
    })
    .filter((li) => li.label.length > 0);

  const sum = lineItems.reduce((s, li) => s + (li.amount_centavos ?? 0), 0);
  return { lineItems, totalCentavos: Math.max(0, sum) };
}

/**
 * Send a VENDOR-AUTHORED proposal (the in-thread Proposal Maker). Shares the
 * exact same gating + draft→sent freeze + supersede + in-thread card as
 * sendProposalCore, but takes explicit line items instead of resolving a
 * template + package. The vendor is quoting their OWN price on their OWN booked
 * event (RLS INSERT policy still enforces booked-event scope), so we trust the
 * composed line amounts and only clamp them; the total is recomputed from the
 * lines. No template_id (custom quote).
 */
export async function sendCustomProposalCore(
  supabase: SupabaseClient,
  input: SendCustomProposalInput,
): Promise<SendProposalResult> {
  const gate = await gateVendorProposalThread(supabase, input.threadId);
  if (!gate.ok) return gate;
  const { user, profile, thread } = gate;
  const eventId = thread.event_id;

  const sanitized = sanitizeCustomLineItems(input.lineItems);
  // "Crew meal · Included" alone is no quote: something must be quoted beside it.
  if (sanitized.lineItems.every(saysOnlyHow)) {
    return { ok: false, code: 'failed', message: 'Add at least one line item before sending a quote.' };
  }

  // ── Inner-ring free travel · THE ENFORCEMENT BOUNDARY (spec §17 · PR #3816) ──
  // The Proposal Maker composes its line items in the BROWSER and POSTs them as
  // JSON, so anything the client does about the transportation field is a
  // suggestion. Without this, a crafted request hangs a ₱15,000 "Transportation"
  // line on a quote for a venue the vendor THEMSELVES declared inside their
  // free-travel ring, and the couple is billed for travel the bench badge
  // promised was free.
  //
  // Armed by default since 2026-10-02 (owner, tracker d9) and fail-soft:
  // `resolveThreadFreeTransport` returns null before issuing a single query
  // only when NEXT_PUBLIC_VENDOR_FREE_TRANSPORT_ENFORCED is set to its kill
  // value (0/false/off), and on any error; `applyFreeTransportToQuote(lines, null)` returns the
  // same lines and the same total, so the flag-off path is behaviourally
  // identical to before this block existed.
  //
  // The total is RECOMPUTED from the enforced lines — rewriting a line without
  // re-summing would persist a headline the itemization contradicts, and the
  // headline is what the booking-fee and payment-schedule maths read.
  const freeTransport = await resolveThreadFreeTransport({
    vendorProfileId: profile.vendor_profile_id,
    eventId,
  });
  const enforced = applyFreeTransportToQuote(sanitized.lineItems, freeTransport);
  // The enforcement rebuilds each line bare; the pricing facts go back on, in order (a revision re-opens from them).
  const lineItems: ProposalLineItem[] = keepLineStructure(sanitized.lineItems, enforced.lineItems);
  const totalCentavos = enforced.totalCentavos;

  // Payment schedule (§ 8) — RE-RESOLVE server-side from the drafts so the
  // persisted, self-balancing numbers come from the pure resolver, not the
  // client. Null when the vendor built no schedule → store {} (degrades to line
  // items only on the couple view).
  //
  // 💳 THE PLAN PAYS THE WHOLE AMOUNT (owner 2026-11-09, Supplier Build 3 · lane C). The base the plan balances to is
  // the SERVER's total, never the wire's `baseCentavos` — a client that sent a stale or smaller base would otherwise
  // store a plan that pays part of the quote. Over-cover is refused, never saved ("over — trim a payment"); the
  // database refuses the same (`vendor_proposals_money_rules`, migration 20271332041210).
  const resolvedSchedule: ResolvedSchedule | null = sanitizeAndResolveSchedule(withServerBase(input.schedule, totalCentavos));
  if (resolvedSchedule && planRefusal(resolvedSchedule, totalCentavos)) {
    return { ok: false, code: 'plan_not_in_full', message: planRefusal(resolvedSchedule, totalCentavos)! };
  }

  // Accepted payment methods (§ 9) — keep ONLY ids that are this vendor's OWN
  // methods (RLS-scoped read on the vendor's client; owner RLS already blocks
  // reading anyone else's, but we intersect explicitly so a spoofed id is
  // dropped). [] = show all approved by default (couple-side resolver).
  let paymentMethodIds: string[] = [];
  {
    const requested = Array.isArray(input.paymentMethodIds)
      ? input.paymentMethodIds
          .filter((x): x is string => typeof x === 'string' && x.length > 0)
          .slice(0, MAX_PAYMENT_METHODS)
      : [];
    if (requested.length > 0) {
      const { data: ownMethods } = await supabase
        .from('vendor_payment_methods')
        .select('payment_method_id')
        .eq('vendor_profile_id', profile.vendor_profile_id)
        .in('payment_method_id', requested);
      const owned = new Set(
        ((ownMethods ?? []) as { payment_method_id: string }[]).map((m) => m.payment_method_id),
      );
      // Preserve the vendor's chosen order; keep only owned ids.
      paymentMethodIds = requested.filter((id) => owned.has(id));
    }
  }

  // 📅 An offer that depends on the event day is asked again here: the hosts may have opened or moved the day since.
  const dayRefusal = await offerDayRefusal(supabase, { eventId, vendorProfileId: profile.vendor_profile_id, lineItems });
  if (dayRefusal) return { ok: false, code: 'offer_day', message: dayRefusal };

  // Title — reuse the event display_name for the default (no template here).
  const { data: ev } = await supabase
    .from('events')
    .select('display_name')
    .eq('event_id', eventId)
    .maybeSingle();
  const titleRaw = (input.title ?? '').trim().slice(0, 160);
  const title =
    titleRaw ||
    `${profile.business_name ?? 'Quote'} — ${ev?.display_name ?? 'your event'}`.slice(0, 160);

  const note = (input.note ?? '').trim().slice(0, 20000);
  const renderedBody =
    note ||
    // 🔴 SAID "accept to add it to your plan" — backwards, and this one goes to
    // the COUPLE. Owner, 2026-09-18: the plan fills at Lock, not on accept;
    // accepting exists so a couple can compare combinations of suppliers before
    // committing to any of them. Measured on the first real quote: accepted
    // 06:46, event_vendor_line_items 0 — the behaviour was right and only the
    // sentence was wrong.
    `Quote from ${(profile.business_name ?? 'your supplier').replace(/\.$/, '')}. Review the line items below. ${DEFAULT_QUOTE_NOTE_TAIL}`;

  const validUntil = (input.validUntil ?? '').trim();
  // 📅 No lifetime quotation (2026-11-09) — refused at the door, before a row is written. The event-day bound is the
  // send trigger's (`tg_vendor_proposals_valid_until`), which names it.
  {
    const refusal = validUntilRefusal(validUntil, manilaTodayIsoFor(Date.now()), null);
    if (refusal) return { ok: false, code: 'needs_valid_until', message: refusal };
  }

  // 👥 No guessed guest count (supplier walk 24 Nov 2026): per-guest lines billed against nobody are refused at the
  // door — the maker dims Send for the same rule (`needsGuestCount`), this holds for any other client.
  // Nobody's number is no number here either: with only the hosts' own names on the list, the sender's count is not used.
  const hostNames = input.pax && needsGuestCount(input.lineItems ?? [], 0) ? (await eventsWithNoCountGiven(createAdminClient(), [eventId])).get(eventId) : undefined;
  const paxSent = heldPax(input.pax, thread.pax_at_inquiry ?? null, hostNames);
  if (paxSent && needsGuestCount(input.lineItems ?? [], quotePaxSnapshot(paxSent).billed_pax ?? 0)) {
    return { ok: false, code: 'needs_guest_count', message: 'Add a guest count (Bill at least) before sending a per-guest quote.' };
  }

  // 📜 TERMS AT ACCEPT (Unichat part H2, 20 Nov 2026). The supplier's own reservation terms — written on the service
  // card (seq 0 of its payment schedule) — are FROZEN onto this quote, so what the hosts accept is the terms as they
  // stood when it was sent, whatever the card says later. A refused read stops the send: a quote that silently drops
  // its terms would read exactly like a supplier who has none.
  const quoteTerms = await termsForQuoteCards(supabase, profile.vendor_profile_id, input.serviceCardIds ?? null);
  if (quoteTerms == null) {
    return { ok: false, code: 'failed', message: 'Couldn’t read your service card’s terms just now, so nothing was sent. Please try again.' };
  }

  // Insert as draft, then flip to sent (mirrors the package path's freeze).
  const { data: inserted, error: insErr } = await supabase
    .from('vendor_proposals')
    .insert({
      vendor_profile_id: profile.vendor_profile_id,
      event_id: eventId,
      template_id: null,
      title,
      merge_snapshot: {
        source: 'proposal_maker',
        resolved_at: new Date().toISOString(),
        // 👥 Pax follows their guest list (owner 12 Nov): what this quote billed, and the supplier's ONE minimum.
        ...quotePaxSnapshot(paxSent),
      },
      rendered_body: renderedBody,
      rendered_terms: quoteTerms,
      line_items: lineItems,
      total_centavos: totalCentavos,
      payment_schedule: resolvedSchedule ?? {},
      payment_method_ids: paymentMethodIds,
      valid_until: /^\d{4}-\d{2}-\d{2}$/.test(validUntil) ? validUntil : null,
      /*
        THE SETNAYAN GIFT ON THIS QUOTE (owner 2026-09-22: "per-quote switch";
        migration 20271240324859). Seeded in the composer from the cards it was
        built from — ON if any of them is on (Answer 1) — and flipped there.

        ⚠ `null` MEANS THE QUOTE SAYS NOTHING, and the booking falls back to the
        service card. It is NOT "off": a composer that never rendered the switch
        (an older client, a template send) must not silently retract a gift the
        supplier's card promises.

        ⛔ IT DOES NOT BILL BY ITSELF. `setnayan_gift_offered_on` reads this only
        once the couple has ACCEPTED the quote, and the amount stays 40% of the
        fee, capped, proportional along the live ladder. A switch, never a dial.
      */
      includes_setnayan_gift: input.includesSetnayanGift ?? null,
      /*
        WHICH CARDS THIS QUOTE COVERS (migration 20271243019419). The builder
        knew this all along and it was discarded, so the thread had to guess with
        a timestamp — and a quote built from one card retired every other offer
        in it.

        ⚠ `?? null` and NOT `?? []`: an empty array asserts "this quote covers no
        card", which is a decision an older client never made.
      */
      service_card_ids: input.serviceCardIds ?? null,
      status: 'draft',
    })
    .select('proposal_id, public_id')
    .single();
  if (insErr || !inserted) return insertRefusal(insErr);

  // Booking-fee prepaid SEND-gate RETIRED 2026-07-24 (see sendProposalCore) — the
  // fee TRIGGER moved to the LOCK. Retired to keep a single trigger; inert today.

  /*
    🎁 THE SHOP'S OWN GIFTS — written while the quote is still a DRAFT, so a refusal deletes it like every other send
    failure and the couple never sees a quote whose gift was not really there. Re-judged on the server from a fresh
    read (stock · live packs · the 40% limit on THIS total); the composer's list is a request, never a grant.
  */
  if (input.shopGiftCodes && input.shopGiftCodes.length > 0) {
    const gifts = await writeQuoteShopGifts(createAdminClient(), {
      proposalId: inserted.proposal_id,
      vendorProfileId: profile.vendor_profile_id,
      eventId,
      totalCentavos,
      codes: input.shopGiftCodes,
      serviceCardIds: input.serviceCardIds ?? null,
    });
    if (!gifts.ok) {
      // The draft never reached the couple; a draft left behind is invisible to them, so a failed delete is logged.
      const { error: undoErr } = await supabase
        .from('vendor_proposals')
        .delete()
        .eq('proposal_id', inserted.proposal_id)
        .eq('status', 'draft');
      if (undoErr) console.error(`[proposal-send] gift-refused draft ${inserted.proposal_id} not removed:`, undoErr.message);
      return { ok: false, code: 'gift_refused', message: gifts.message };
    }
  }

  const { error: sendErr } = await supabase
    .from('vendor_proposals')
    .update({ status: 'sent', sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('proposal_id', inserted.proposal_id)
    .eq('status', 'draft');
  if (sendErr) {
    await supabase
      .from('vendor_proposals')
      .delete()
      .eq('proposal_id', inserted.proposal_id)
      .eq('status', 'draft');
    const taken = offerTakenRefusal(sendErr);
    if (taken) return { ok: false, code: 'offer_taken', message: taken };
    console.error('[proposal-send] draft→sent flip refused:', sendErr.code, sendErr.message);
    return { ok: false, code: 'failed', message: 'Couldn’t send that quote. Please try again.' };
  }

  const { cardPosted, priceLabel } = await supersedeAndPostCard(supabase, {
    thread,
    userId: user.id,
    eventId,
    proposalId: inserted.proposal_id,
    title,
    totalCentavos,
  });

  return {
    ok: true,
    eventId: eventId ?? null,
    proposalId: inserted.proposal_id,
    publicId: inserted.public_id,
    cardPosted,
    priceLabel,
  };
}

/**
 * Settle-on-VIEW's legit half: transition a proposal sent→viewed when a
 * CUSTOMER-side member (couple/coordinator, never the vendor) opens a delivered
 * quote. 'viewed' is a load-bearing proposal status the vendor's clients/funnel
 * surfaces read ("your quote was opened") — independent of any token economy.
 *
 * The RPC re-verifies customer-side membership itself and only transitions
 * sent→viewed (idempotent — a re-open or a vendor's own preview no-ops). Runs on
 * the admin client so it works cleanly from `after()` off the request path.
 * Best-effort — never throws (the couple already saw the quote).
 *
 * (The former token-consume side of this — the vendor's held lead-token settled
 * on view — was retired with the lead-token HOLD path; only the status
 * transition remains.)
 */
export async function markProposalViewed(publicId: string, viewerUserId: string): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.rpc('mark_proposal_viewed' as never, {
      p_public_id: publicId,
      p_viewer_user_id: viewerUserId,
    } as never);
  } catch (e) {
    // Best-effort — the couple already saw the quote; a missed transition just
    // means the vendor's "opened" signal lags until the next open.
    console.warn('[proposal-send] mark-viewed failed:', e);
  }
}
