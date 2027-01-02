'use server';

import { mayAnswerQuotes, PACKAGE_ASKED_NOTICE, PACKAGE_PRICE_NOTICE, QUOTE_IS_THE_HOSTS_NOTICE } from '@/lib/quote-answer-right';
import { packageIsOnlyAskedFor } from '@/lib/package-only-asked-for.server';
import { manilaTodayIsoFor, validUntilRefusal } from '@/lib/quote-valid-until';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { demoBookingRefusal, DEMO_EVENT_BOOKS_DEMO_SHOPS_ONLY } from '@/lib/demo-scope';
import { emitShopNotice } from '@/lib/shop-notice.server';
import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import { isQuoteAnswer, quoteAnswerNotice, type QuoteAnswer } from '@/lib/quote-answer-notice';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { clientOfThisShop } from '@/lib/vendor-role';
import type { PlusGate } from '@/lib/shop-plus-gate';
import { shopPlusGate } from '@/lib/shop-plus-gate.server';
import { resolveTokens, type ProposalLineItem } from '@/lib/vendor-proposals';
import {
  resolveProposalValues,
  resolvePackageLineItems,
  type ProposalBrief,
} from '@/lib/proposal-merge';
import { resolveVendorCategory } from '@/lib/vendor-packages';
import { routes } from '@/lib/routes';

/**
 * Proposal auto-fill — Vendor Portal data-link program ③ (corpus
 * 03_Strategy/Vendor_Portal_Event_Data_Link_2026-06-13.md § 3).
 *
 * createProposal is the resolver: merge tokens fill from the SAME two RPCs
 * every other vendor surface reads (get_vendor_event_brief — booked-gated —
 * and get_vendor_catering_metrics) plus the vendor's own packages. Never a
 * new privilege; unresolvable tokens stay as explicit placeholders.
 *
 * V1 scope: BOOKED clients only (DB gate in the INSERT policy). Inquiry-
 * stage proposals are parked pending the owner's proposal=answer ruling.
 */

// 🔗 Quotes live on My Customers' quotes fold (where the retired `/proposals` address forwards): land there in one hop.
const HUB = '/vendor-dashboard/customers';
function back(notice?: string): string {
  return `${HUB}?tab=proposals${notice ? `&notice=${notice}` : ''}#customer-tools`;
}

export async function saveTemplate(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  const name = String(formData.get('template_name') ?? '').trim().slice(0, 120);
  const body = String(formData.get('body') ?? '').slice(0, 20000);
  const terms = String(formData.get('terms') ?? '').slice(0, 20000);
  const packageId = String(formData.get('default_package_id') ?? '');
  if (!name) redirect(back('template_needs_name'));

  const { error } = await supabase.from('vendor_proposal_templates').insert({
    vendor_profile_id: profile.vendor_profile_id,
    template_name: name,
    body,
    terms,
    default_package_id: packageId || null,
  });
  if (error) console.error('[supabase-error] app/vendor-dashboard/proposals/actions.ts · from:vendor_proposal_templates.insert', error);

  revalidatePath(HUB);
  redirect(back(error ? 'save_failed' : 'template_saved'));
}

/**
 * Delete a template — answered instead of redirected — what the Templates list's SWIPE calls once its Undo
 * window closes (owner 2026-11-03, DECISION_LOG "SWIPE LEFT TO DELETE ON EVERY LIST ROW — NO VISIBLE ✕ ON ROWS"). A
 * redirect from a write landing six seconds later would throw away whatever the supplier was writing.
 */
export async function deleteTemplate(templateId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in again.' };
  if (!templateId) return { ok: false, error: 'Missing template.' };
  // RLS scopes the delete to the caller's own org.
  const { error } = await supabase.from('vendor_proposal_templates').delete().eq('template_id', templateId);
  if (error) {
    console.error('[supabase-error] app/vendor-dashboard/proposals/actions.ts · from:vendor_proposal_templates.delete', error);
    return { ok: false, error: 'Could not delete that template.' };
  }
  revalidatePath(HUB);
  return { ok: true };
}

export async function createProposal(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  const eventId = String(formData.get('event_id') ?? '');
  const templateId = String(formData.get('template_id') ?? '');
  const packageIdRaw = String(formData.get('package_id') ?? '');
  const totalPhpRaw = Number(formData.get('total_php'));
  const validUntil = String(formData.get('valid_until') ?? '');
  if (!eventId || !templateId) redirect(back('pick_event_and_template'));
  // 🔑 Asked of the shop they stand in, before the event is read for it.
  const door = await clientOfThisShop(supabase, user.id, profile.vendor_profile_id, eventId);
  if (door !== 'open') redirect(back(door === 'unread' ? 'role_unread' : 'not_your_client'));

  // 1 · Template (RLS: own org only).
  const { data: template } = await supabase
    .from('vendor_proposal_templates')
    .select('template_id, template_name, body, terms, default_package_id')
    .eq('template_id', templateId)
    .maybeSingle();
  if (!template) redirect(back('pick_event_and_template'));

  // 2 · Event brief — the booked-gated aggregate read. An error here means
  // the org isn't booked on this event; the INSERT policy would also refuse.
  const { data: briefData, error: briefError } = await supabase.rpc('get_vendor_event_brief', {
    p_event_id: eventId,
  });
  if (briefError || !briefData) redirect(back('not_booked'));

  // 🧪 A demo shop never quotes a real event; a real shop never quotes a demo event (owner 2026-11-06,
  // lib/demo-scope.ts). The trigger `refuse_demo_cross_booking` on vendor_proposals is the backstop.
  const demoRefusal = await demoBookingRefusal(createAdminClient(), {
    eventId,
    vendorProfileId: profile.vendor_profile_id,
  });
  if (demoRefusal) {
    redirect(back(`${demoRefusal === DEMO_EVENT_BOOKS_DEMO_SHOPS_ONLY ? 'demo_event' : 'demo_shop'}`));
  }
  const brief = briefData as ProposalBrief;

  // 3 · Package line items (own org; optional) + manual-total fallback.
  const packageId = packageIdRaw || template.default_package_id || null;
  const {
    packageName,
    totalCentavos: pkgTotal,
    lineItems,
  } = await resolvePackageLineItems(supabase, profile.vendor_profile_id, packageId);
  let totalCentavos = pkgTotal;
  if (totalCentavos === 0 && Number.isFinite(totalPhpRaw) && totalPhpRaw > 0) {
    totalCentavos = Math.round(totalPhpRaw * 100);
  }

  // 4 · Resolve merge tokens — deterministic substitution over authorized
  // aggregates (§ 3.3), shared with the in-chat proposal path.
  const values = resolveProposalValues(brief, {
    businessName: profile.business_name ?? null,
    packageName,
    totalCentavos,
  });

  const titleRaw = String(formData.get('title') ?? '').trim().slice(0, 160);
  const title =
    titleRaw ||
    `${profile.business_name ?? 'Quote'} — ${brief.event.display_name ?? 'your event'}`.slice(
      0,
      160,
    );

  const { data: inserted, error } = await supabase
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
      status: 'draft',
    })
    .select('public_id')
    .single();

  if (error || !inserted) redirect(back('save_failed'));
  revalidatePath(HUB);
  redirect(`/proposals/${inserted.public_id}`);
}

export async function sendProposal(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const proposalId = String(formData.get('proposal_id') ?? '');
  const publicId = String(formData.get('public_id') ?? '');

  // Booking-fee prepaid SEND-gate RETIRED 2026-07-24 — the fee TRIGGER moved to
  // the LOCK (finalizeVendor → collectBookingFeeAtLock; base = the couple-
  // confirmed agreed total). Retired here to guarantee a SINGLE trigger: leaving
  // the send-gate would double-charge once the owner flips the rail flag. This is
  // byte-behaviour-identical today (the block was inert while the two-key flags
  // are off). The dormant send-gate library (bookingFeeSendGate) is unremoved.

  // S5 · MAY THIS SUPPLIER RE-QUOTE? Sending supersedes the live quote for this
  // pair — including an ACCEPTED one (owner, 2026-09-18) — unless the booking is
  // confirmed or the couple has an open request to lock at it. Asked BEFORE the
  // draft→sent flip, so a refused send leaves the draft intact and nothing
  // half-sent. Same rule the in-chat send paths ask (`vendor_may_requote`).
  {
    const { data: draft, error: draftErr } = await supabase
      .from('vendor_proposals')
      .select('event_id, vendor_profile_id, valid_until')
      .eq('proposal_id', proposalId)
      .eq('status', 'draft')
      .maybeSingle();
    if (draftErr) console.error('[supabase-error] app/vendor-dashboard/proposals/actions.ts · from:vendor_proposals.select', draftErr);
    // 🪪 A QUOTE NEEDS A VERIFIED SHOP on this door too (supplier launch walk 22 Nov, step 8): the SAME gate the
    // chat's quote doors ask (`lib/shop-plus-gate`), BEFORE the draft→sent flip. It fails closed — a refused draft
    // read, or no draft to read, is never a pass: the draft's own shop is the shop that would be sending.
    const plusGate: PlusGate = draft && !draftErr ? await shopPlusGate(supabase, draft.vendor_profile_id) : 'unknown';
    if (plusGate !== 'open') redirect(`/proposals/${publicId}?notice=send_plus_${plusGate}`);
    // 📅 No lifetime quotation (2026-11-09): a draft may be blank; sending it may not. The draft is kept.
    if (draft && validUntilRefusal((draft as { valid_until?: string | null }).valid_until ?? null, manilaTodayIsoFor(Date.now()), null)) {
      redirect(`/proposals/${publicId}?notice=send_needs_valid_until`);
    }
    if (draft) {
      const { data: blocker, error: blockerErr } = await supabase.rpc('vendor_may_requote', {
        p_event_id: draft.event_id,
        p_vendor_profile_id: draft.vendor_profile_id,
      });
      if (blockerErr) {
        console.error('[proposals/send] vendor_may_requote refused', blockerErr);
        redirect(`/proposals/${publicId}?notice=send_failed`);
      }
      if (blocker === 'deal_locked' || blocker === 'lock_requested') {
        redirect(`/proposals/${publicId}?notice=send_${blocker}`);
      }
    }
  }

  // RLS: only the org's own DRAFT rows are updatable — the flip freezes it.
  // Return the keys so we can retire any earlier live proposal for this pair.
  const { data: sent, error } = await supabase
    .from('vendor_proposals')
    .update({ status: 'sent', sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('proposal_id', proposalId)
    .eq('status', 'draft')
    .select('event_id, vendor_profile_id')
    .maybeSingle();

  // #8 (money bug-hunt): retire any earlier still-live proposal for this
  // (event, vendor) so the couple can't accept a stale quote. DEFINER RPC —
  // RLS blocks the vendor from updating non-draft rows directly. Best-effort.
  if (!error && sent) {
    // S5 · now also retires an ACCEPTED quote (and reverts its shortlist).
    // Pre-checked above; a refusal here is a race and is READ, not swallowed.
    const { error: supersedeErr } = await supabase.rpc('supersede_prior_vendor_proposals', {
      p_event_id: sent.event_id,
      p_vendor_profile_id: sent.vendor_profile_id,
      p_keep_proposal_id: proposalId,
    });
    if (supersedeErr) {
      console.error(`[proposals/send] supersede refused for proposal_id=${proposalId}:`, supersedeErr.message);
    }
  }

  revalidatePath(`/proposals/${publicId}`);
  revalidatePath(HUB);
  redirect(`/proposals/${publicId}${error ? '?notice=send_failed' : ''}`);
}

export async function deleteDraftProposal(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const proposalId = String(formData.get('proposal_id') ?? '');
  // RLS: drafts of the caller's own org only.
  await supabase.from('vendor_proposals').delete().eq('proposal_id', proposalId).eq('status', 'draft');
  revalidatePath(HUB);
  redirect(back());
}

export async function respondToProposal(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const proposalId = String(formData.get('proposal_id') ?? '');
  const publicId = String(formData.get('public_id') ?? '');
  const response = String(formData.get('response') ?? '');

  // On accept, resolve the coarse VendorCategory in TS so the RPC can stamp it
  // on a fresh event_vendors row (the case where the couple accepts before ever
  // Saving the vendor — there's no row yet to read the category from). The
  // proposal's line_items store the canonical_service as `detail` with
  // underscores swapped for spaces at create time (createProposal:171), so we
  // reverse that to recover the key. Decline passes NULL.
  let coarseCategory: string | null = null;
  // The quote's event too: the host answers it in a sheet over their event page (`?panel=/proposals/…`), which is
  // refreshed below so the sheet stops offering "Accept quote" (live walk M14, 9 Dec 2026).
  const { data: proposal } = await supabase
    .from('vendor_proposals')
    .select('line_items, event_id, vendor_profile_id')
    .eq('proposal_id', proposalId)
    .maybeSingle();
  const proposalEventId = typeof proposal?.event_id === 'string' ? proposal.event_id : null;
  const returnTo = safeThreadReturn(formData.get('return_to'));
  // Only the hosts answer a quote. The database refuses everybody else too.
  if (proposalEventId && !(await mayAnswerQuotes(supabase, proposalEventId))) {
    redirect(`${returnTo ?? `/proposals/${publicId}`}?notice=${QUOTE_IS_THE_HOSTS_NOTICE}`);
  }
  if (response === 'accepted') {
    const items = (proposal?.line_items ?? []) as ProposalLineItem[];
    const firstDetail = items[0]?.detail;
    if (firstDetail) {
      coarseCategory = resolveVendorCategory(firstDetail.replace(/ /g, '_'));
    }
  }

  // SECURITY DEFINER RPC validates couple/delegate membership + the
  // sent/viewed → accepted/declined transition, and (on accept) upserts the
  // couple's priced event_vendors shortlist pick.
  const { error } = await supabase.rpc('respond_vendor_proposal', {
    p_proposal_id: proposalId,
    p_response: response,
    p_coarse_category: coarseCategory,
  });
  if (error) console.error('[supabase-error] app/vendor-dashboard/proposals/actions.ts · rpc:respond_vendor_proposal', error);

  // 🤝 TELL THE SUPPLIER. Until 2026-10-10 neither this action nor the function
  // wrote a notification: a supplier learned their quote was accepted or
  // declined only by opening the customer card. `!error` IS the "exactly once":
  // the function raises `already_resolved` unless THIS call moved the quote out
  // of sent/viewed, so a second press cannot send a second notice. Best-effort —
  // the answer is recorded and a notice must not undo it.
  if (!error && isQuoteAnswer(response)) {
    try {
      await tellSupplierQuoteAnswered(proposalId, response);
    } catch (e) {
      console.error(`[respondToProposal] supplier notify failed for proposal_id=${proposalId}:`, e);
    }
  }

  revalidatePath(`/proposals/${publicId}`);
  if (proposalEventId) revalidatePath(`/dashboard/${proposalEventId}`, 'layout');
  // ⏳ The database refuses accepting a quotation past its Valid until (`QUOTE_EXPIRED`, migration 20271332497337):
  // say THAT, not "try again" — trying again can never work; the supplier sends a new one.
  // 📦 Beside a package: once booked it takes a change order; while the shop has not answered, it can be taken back.
  const refusedByPackage = /PACKAGE_PRICE_STANDS/.test(error?.message ?? '');
  const onlyAsked =
    refusedByPackage && proposalEventId && proposal?.vendor_profile_id
      ? await packageIsOnlyAskedFor({ eventId: proposalEventId, vendorProfileId: proposal.vendor_profile_id as string })
      : false;
  const failNotice = error
    ? /quote_is_the_hosts_to_answer/.test(error.message ?? '')
      ? QUOTE_IS_THE_HOSTS_NOTICE
      : refusedByPackage
        ? onlyAsked ? PACKAGE_ASKED_NOTICE : PACKAGE_PRICE_NOTICE
        : /QUOTE_EXPIRED/.test(error.message ?? '') ? 'quote_expired' : 'respond_failed'
    : null;
  // 4 Nov 2026 · "Accept the update" on the chat's quote card answers IN the conversation
  // (a save never resets the screen). Only this app's own thread paths are honoured —
  // never an outside URL.
  if (returnTo) {
    revalidatePath(returnTo);
    redirect(`${returnTo}${failNotice ? `?notice=${failNotice}` : ''}`);
  }
  redirect(`/proposals/${publicId}${failNotice ? `?notice=${failNotice}` : ''}`);
}

/** A chat thread path on this app (couple or supplier side), or null. */
function safeThreadReturn(raw: FormDataEntryValue | null): string | null {
  const v = typeof raw === 'string' ? raw.trim() : '';
  return /^\/(dashboard\/[A-Za-z0-9-]+\/messages|vendor-dashboard\/messages)\/[A-Za-z0-9-]+$/.test(v) ? v : null;
}

/**
 * The supplier's "your quote was answered" notice. Not exported: a `'use server'`
 * file exports actions only, and this is called from exactly one.
 *
 * Read with the service client — the couple who pressed the button cannot read
 * `vendor_profiles`, and the recipient is on the other side of RLS. Every
 * refused read is logged and tells nobody, rather than addressing a guess.
 */
async function tellSupplierQuoteAnswered(proposalId: string, response: QuoteAnswer): Promise<void> {
  const admin = createAdminClient();
  const { data: proposal, error: proposalError } = await admin
    .from('vendor_proposals')
    .select('event_id, vendor_profile_id, title')
    .eq('proposal_id', proposalId)
    .maybeSingle();
  if (proposalError || !proposal) {
    console.error(
      `[respondToProposal] could not read the answered quote, proposal_id=${proposalId}:`,
      proposalError?.message ?? 'not found',
    );
    return;
  }
  const row = proposal as { event_id: string; vendor_profile_id: string; title: string | null };
  const [shopRes, eventRes, threadRes] = await Promise.all([
    admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', row.vendor_profile_id).maybeSingle(),
    admin.from('events').select('display_name').eq('event_id', row.event_id).maybeSingle(),
    admin
      .from('chat_threads')
      .select('thread_id')
      .eq('event_id', row.event_id)
      .eq('vendor_profile_id', row.vendor_profile_id)
      .maybeSingle(),
  ]);
  if (shopRes.error) {
    console.error(
      `[respondToProposal] could not read who to tell, vendor_profile_id=${row.vendor_profile_id}:`,
      shopRes.error.message,
    );
    return;
  }
  const supplierUserId = (shopRes.data as { user_id: string | null } | null)?.user_id ?? null;
  if (!supplierUserId) return; // a shop with no account has nobody to tell
  // A refused name or thread read still tells them — with the neutral name and
  // the quotes list — because the answer is the news, not the label on it.
  if (eventRes.error) console.error('[respondToProposal] event name read failed:', eventRes.error.message);
  if (threadRes.error) console.error('[respondToProposal] thread read failed:', threadRes.error.message);
  const who = (eventRes.data as { display_name: string | null } | null)?.display_name?.trim() || 'A client';
  const threadId = (threadRes.data as { thread_id: string } | null)?.thread_id ?? null;
  const notice = quoteAnswerNotice({ response, who, quoteTitle: row.title ?? '' });
  await emitShopNotice({
    vendorProfileId: row.vendor_profile_id,
    userId: supplierUserId,
    type: response === 'accepted' ? 'quote_accepted' : 'quote_declined',
    title: notice.title,
    body: notice.body,
    // The conversation holds the quote card and its answer; the quotes list is
    // the fallback for a quote that somehow has no thread.
    relatedUrl: threadId ? supplierChatHref(row.event_id, threadId) : routes.vendorDashboard.customersQuotes(),
    // Which event this notice belongs to — a supplier-side link carries none.
    eventId: row.event_id,
  });
}
