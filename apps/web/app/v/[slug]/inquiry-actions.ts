'use server';

/**
 * startServiceInquiry — couple opens an inquiry from a vendor's public profile
 * (/v/[slug]) with structured per-service interest context (owner-locked
 * 2026-06-12 "Link-gated build cascade + multi-service inquiry mapping").
 *
 * Converges on the ONE chat_threads UNIQUE(event_id, vendor_profile_id) thread:
 *   1. Pick the couple's primary event (single active event; multi-event hosts
 *      use the dashboard flow).
 *   2. follow the vendor (satisfies the iteration 0019 follow-gate RLS).
 *   3. Upsert the thread by (event_id, vendor_profile_id) — an EXISTING thread
 *      resolves to UPDATE, so re-inquiring just appends interests instead of
 *      failing the UNIQUE constraint or spawning a second thread.
 *   4. Post the first couple message (only when the thread is brand-new / has no
 *      messages yet — never double-posts the inquiry note on a resumed thread).
 *   5. Record thread_service_interests: the clicked service (source='initial'),
 *      its price-included vendor_service_links (source='linked'), and any extra
 *      standalone services the couple opted into (source='couple_added').
 *
 * Does NOT touch the token/accept flow — interests are metadata on the single
 * thread + the single burn-on-answer unlock (a re-accept is free + un-gated, so
 * cross-sell can never double-charge the vendor).
 */

import { readShopsMainLine } from '@/lib/shops-main-line';
import { revalidatePath } from 'next/cache';
import { eventIsOver } from '@/lib/event-is-over.server';
import { inquiryServicesLine, supplierInquiryBody } from '@/lib/supplier-inquiry-opening';
import { datesAskedFor } from '@/lib/dates-asked-for.server';
import { cardKindLabeller } from '@/lib/card-kind-labeller';
import { resolveProfileByEvent } from '@/lib/event-type-profile';
import * as Sentry from '@sentry/nextjs';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { ownLinkArrival } from '@/lib/own-clients.server';
import { fetchUserEvents } from '@/lib/events';
import { followVendor } from '@/lib/follow-actions';
import { recordThreadInterests, type InterestSeed } from '@/lib/thread-interests';
import { priceablePax, resolveLivePax } from '@/lib/pax';
import { setEventPreference } from '@/lib/event-preferences';
import {
  buildRequirementsBlock,
  isPersistableCanonicalService,
} from '@/lib/requirements-capture';
import { sendChatMessageCore } from '@/lib/chat-send';
import { tellShopAskedAgain } from '@/lib/chat-notify.server';
import {
  buildNotSentReasonFor,
  formatPackagePicksBlock,
  sanitizePackagePicks,
  type BuildNotSentReason,
} from '@/lib/package-picks-summary';
import { inquiryGateEnabled, evaluateInquiryVelocity } from '@/lib/inquiry-gate';
import { isInquirySource, type InquirySource } from '@/lib/inquiry-source';
import { materialViaOf, utmOf } from '@/lib/material-tags';
import { INQUIRY_NOT_SENT, inquiryNotSentLine } from '@/lib/shop-inquire';
import {
  resolveReferringChapter,
  resolveIsReturning,
  stampThreadProvenance,
} from '@/lib/inquiry-attribution';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { demoBookingRefusal, demoRefusalFromDbError } from '@/lib/demo-scope';
import { after } from 'next/server';
import { routeInquiry } from '@/lib/inquiry-routing.server';
import { saveVendorToPicks } from '@/app/(shell)/explore/actions';
import { ASK_AGAIN_MESSAGES } from '@/lib/cancelled-quote';
import { askAgainMessage, retireQuoteOfCancelledBooking } from '@/lib/cancelled-quote.server';
import {
  eventVendorCategoryForCardKind,
  eventVendorCategoryKeyForCardKind,
} from '@/lib/event-vendor-category';

/* The opening now comes from the event's PROFILE — see
   lib/supplier-inquiry-opening.ts. It was one hard-coded sentence sent for every
   celebration type, so a family arranging a WAKE introduced themselves to a
   supplier by saying they were planning a wedding and would love to hear about
   packages. Two files carried it byte-identically; both now ask the profile. */

/**
 * Lead-in for a package build appended to a thread that ALREADY has messages.
 * A brand-new thread opens with the profile's own inquiry opening
 * (lib/supplier-inquiry-opening.ts) and carries the build inside that first
 * message; a resumed one gets this instead, because an introduction reads as a
 * stranger on a conversation already in progress.
 */
const PACKAGE_ASK_BODY =
  'We put together a version of your package — could you take a look and let ' +
  'us know if this works?';

export type StartServiceInquiryResult =
  /**
   * The ask landed. `posted` = a message from the couple reached the thread in THIS call (the opening note, or their
   * new words on a conversation already under way); `false` only when the conversation already existed and there was
   * nothing new to say, so the picks were added to it as interests. `listed` = the shop is on the event's Suppliers (an `event_vendors` row
   * this action saw written, or already there). It is never assumed: a refused write leaves it `false`, and a sheet
   * then does not say "They're on your event's Suppliers now." `listUnread` = the list could not be read, so no row was written.
   */
  | { status: 'ok'; threadId: string; eventId: string; isExisting: boolean; listed: boolean; posted: boolean; listUnread?: true }
  /**
   * The thread opened (or resumed) and the interests were recorded, but the
   * message carrying the couple's PACKAGE BUILD did not post.
   *
   * 🚨 THE BUILD IS THE DELIVERABLE on that path — nothing else in the thread
   * carries it — so "the thread exists" is NOT success, and this must never be
   * collapsed into `'ok'`. `reason` says why (`followup_used` = the pre-accept
   * one-follow-up gate, which is deliberate and is NOT bypassed here;
   * `declined` = closed conversation; `contact_blocked` = the off-platform
   * contact filter; `failed` = anything else) and `message` is the couple-
   * facing explanation, already the server's own teaching copy for a block.
   *
   * ONLY reachable when `requirements.packagePicks` was supplied, i.e. from the
   * lock modal's "ask instead" action. Every other caller passes no build, so
   * no shipped call site can observe this status.
   */
  | {
      status: 'ok_build_not_sent';
      threadId: string;
      eventId: string;
      isExisting: boolean;
      reason: BuildNotSentReason;
      message: string;
    }
  | { status: 'not_signed_in' }
  | { status: 'not_secured' }
  | { status: 'no_event' }
  | { status: 'error'; message: string };

/** Outcome of posting one message into an already-resolved thread. */
type MessageDelivery =
  | { ok: true }
  | { ok: false; reason: BuildNotSentReason; message: string };

/**
 * Post one couple-authored message into a thread and REPORT WHAT HAPPENED.
 *
 * Calls `sendChatMessageCore` — the shared gating+insert+notify core — directly
 * rather than the `sendChatMessage` server action, because the action maps its
 * result onto a FORM surface: it throws for `followup_used` / `declined` /
 * `insert_failed` and returns silently for `contact_blocked`. Both shapes are
 * unusable to a caller that needs to know whether the message landed, and the
 * throw-and-swallow is exactly how this action came to claim a delivery that
 * never happened. `chat-send.ts` documents this as its intended reuse: "Returns
 * a discriminated result instead of throwing/redirecting, so each caller maps
 * it to its own surface."
 *
 * Behaviour is otherwise identical to the old call — the action only added
 * `revalidatePath`/`redirect`, and only when a `return_to` was set, which this
 * path never sets.
 */
async function postThreadMessage(
  supabase: Awaited<ReturnType<typeof createClient>>,
  threadId: string,
  body: string,
): Promise<MessageDelivery> {
  try {
    const result = await sendChatMessageCore(supabase, { threadId, body });
    if (result.ok) return { ok: true };
    return {
      ok: false,
      reason: buildNotSentReasonFor(result.code),
      message: result.message,
    };
  } catch (caught) {
    // The core is written to return rather than throw; a throw here is a
    // genuine surprise (transient network / a bug), so it is reported as a
    // failure instead of being swallowed into a false success.
    return {
      ok: false,
      reason: 'failed',
      message: caught instanceof Error ? caught.message : 'Could not send the message.',
    };
  }
}

/**
 * 📨 A first inquiry that did NOT send, said loudly (runtime log + Sentry) — the couple is told on screen; this is for
 * whoever watches the walk. No PII: internal ids, a stage and the error text only (0035 · no PII in logs).
 */
function reportNotSent(
  stage: 'thread' | 'count' | 'first_note' | 'resumed_words',
  detail: string,
  ids: { eventId: string; vendorProfileId: string; threadId?: string },
): void {
  // eslint-disable-next-line no-console
  console.error('[inquiry-not-sent] the couple was told it did not send', { stage, ...ids, detail });
  Sentry.captureMessage('inquiry-not-sent', { tags: { feature: 'inquiry-not-sent', stage }, extra: { ...ids, detail } });
}

export async function startServiceInquiry(input: {
  vendorProfileId: string;
  /**
   * Event-scoped callers (the couple's shortlist / build workspace, which is
   * bound to ONE event) pass the explicit event this inquiry belongs to. It is
   * VALIDATED against the caller's own couple events — a non-owned / unknown id
   * resolves to `no_event`, never a cross-event write. Omitted → the couple's
   * primary event (events[0]), the public-profile composer default.
   * (owner 2026-07-17 — shortlist inquiry-source wiring.)
   */
  eventId?: string | null;
  /**
   * Who initiated this call. 'manual' (default) = the couple pressed Inquire in
   * the composer → subject to the Phase-A velocity gate. 'system' = a legitimate
   * batch fan-out (the pending-pick dispatcher flushing saved picks) → exempt, so
   * securing an account and flushing a shortlist never trips the anti-spam cap.
   */
  source?: 'manual' | 'system';
  /** vendor_service the couple clicked Inquire on → source='initial'. `''` only with `general`. */
  initialServiceId: string;
  /**
   * ❓ A GENERAL QUESTION — the shop has NO active service to ask about (owner 2026-11-07, "inquire does nothing" on a
   * shop with 0 active cards: Inquire scrolled to "hasn't listed a service you can ask about yet" and stopped). The SAME
   * send: the thread, the opening note, the follow gate, the provenance stamp. What it skips is everything that needs a
   * card — no service interests, no requirements template — and the shop is put on the event's suppliers as
   * `considering` through the shipped shop-level save (`saveVendorToPicks`, the /explore Save), not under a card's
   * category. Requires `initialServiceId: ''`; a caller that names a service is never a general question.
   */
  general?: boolean;
  /**
   * 📋 SERVICES THE SHOP PROVIDES WITH NO CARD (owner 2026-11-07, "Yes, list all") — taxonomy keys from the shop's own
   * `vendor_profiles.services`, in the couple's pick order. Each is checked against that list here (a key the shop
   * does not provide is dropped, never recorded) and lands on the thread as a category-only interest.
   * With `initialServiceId: ''`, the FIRST key is the ask's anchor: the shop is filed on the event's Find under THAT
   * service's category (`saveVendorToPicks` with `service_key`), not under the shop's first service.
   */
  serviceKeys?: string[];
  /** Canonical category for the initial service (display/scoping). */
  initialCategoryKey: string | null;
  /** Extra standalone services the couple opted into → source='couple_added'. */
  alsoServiceIds: string[];
  /**
   * Bundle nudge (2026-06-20): the couple opted into "ask for ONE bundle price"
   * for the initial + also-added services. When set (and they added ≥1 extra),
   * the first inquiry message explicitly asks the vendor for a combined bundle
   * quote, so the vendor knows to price the services as one deal.
   */
  requestBundleQuote?: boolean;
  /**
   * Phase 1b PR-3 — per-category requirements capture. The couple's checked
   * facets keyed by the canonical_service_schemas field key (multi_select →
   * string[]), plus a freeform note and the carry-forward flag. All optional;
   * a couple that captures nothing sends a plain inquiry exactly as before.
   */
  requirements?: {
    /** Checked facet picks: field key → selected option values. */
    payload?: Record<string, string[]>;
    /** Freeform "anything specific?" note. */
    specialRequest?: string | null;
    /** "Auto-send to my next inquiries" → event_vendor_preferences.auto_send. */
    autoSend?: boolean;
    /**
     * "Ask the vendor about this build instead" (flag:
     * NEXT_PUBLIC_SERVICE_DETAILS_ENABLED) — the package the couple configured
     * in the lock modal but is not ready to pay for, serialized DISPLAY-ONLY by
     * `buildPackagePicksSummary`.
     *
     * 🚨 STRINGS, NOT MONEY. Every peso figure inside is the string the
     * couple's own screen printed (the modal's `choiceTotals` footer and each
     * option row's `+₱X`). This action does NOT re-price it, does not store it
     * as a quote, and nothing on this path charges anything — it is appended to
     * a chat message and nowhere else. It is sanitized (`sanitizePackagePicks`)
     * exactly like the freeform special-request note, because it arrives from a
     * browser; the rendered block always says the total is an estimate the
     * vendor confirms.
     *
     * Typed `unknown` on purpose: the shape crosses the client→server boundary,
     * so it is validated at the door rather than trusted by its declaration.
     */
    packagePicks?: unknown;
  };
  /**
   * Creator Economy PR-C — CTA-click attribution. The chapter public_id
   * (S89C-…) carried by the Book CTA (`/v/[slug]?ref_chapter=…`). Validated
   * server-side (published chapter · public profile · substrate credits THIS
   * vendor) before anything is stamped; a forged/stale value degrades to an
   * ordinary website inquiry. Stamped only on a BRAND-NEW thread — the chapter
   * whose CTA STARTED the thread keeps the credit (owner paper-lock).
   */
  referringChapterPublicId?: string | null;
  /**
   * Inquiry-source taxonomy (owner 2026-07-17). Caller-declared origin for
   * NON-chapter sources whose trigger surface is live (e.g. 'editorial' from a
   * /realstories credit chip). Validated against the enum; 'influencer' is
   * derived from a VALIDATED referral only, never trusted from this field.
   * Omitted/null = website default (stored NULL).
   */
  inquirySource?: InquirySource | string | null;
  /**
   * 🏷 The material tag of the arrival (`?via=card` …, owner 2026-11-16 — `lib/material-tags.ts`) and its campaign
   * tags. Re-validated here (only a known piece, a bounded string) and stamped on a BRAND-NEW thread beside its source,
   * then carried onto the booking row. It never decides the fee: an own arrival is the shop's own client only when the
   * shop is VERIFIED (`ownLinkArrival`, any plan, any piece).
   */
  inquiryVia?: string | null;
  inquiryUtm?: string | null;
  /**
   * 🔁 "Ask this shop again" on a quote whose booking was cancelled (owner, 25 Dec 2026). The SAME ask: same
   * conversation, same suppliers row. It retires the old accepted quote first, and posts the couple's one line.
   */
  askAgain?: boolean;
}): Promise<StartServiceInquiryResult> {
  const vendorProfileId = String(input.vendorProfileId ?? '').trim();
  const initialServiceId = String(input.initialServiceId ?? '').trim();
  const general = input.general === true && !initialServiceId;
  const askedKeys = general
    ? []
    : Array.from(new Set((input.serviceKeys ?? []).map((k) => String(k ?? '').trim()).filter(Boolean)));
  if (!vendorProfileId || (!initialServiceId && !general && askedKeys.length === 0)) {
    return { status: 'error', message: 'Missing supplier or service' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };
  // Anon-draft guard: an anonymous user is technically "signed in" (real uid),
  // but sending an inquiry opens a two-way vendor thread the vendor may burn a
  // token to answer — and the reply would email the placeholder address and
  // bounce. Require securing the account first (convert-in-place keeps the same
  // uid + event, so nothing is lost). Dormant unless anon-draft is live.
  if (user.is_anonymous) return { status: 'not_secured' };

  // Event resolution. An event-scoped caller (shortlist / build workspace) may
  // pass an explicit event — HONORED only after validating the couple actually
  // hosts it (a forged / non-owned id resolves to no_event, never a cross-event
  // write). No explicit event → the public-profile composer default: the
  // couple's primary / single active event. Multi-event hosts pick the event
  // explicitly on the dashboard.
  const events = await fetchUserEvents(supabase, user.id, 'couple');
  const requestedEventId = String(input.eventId ?? '').trim();
  const theEvent = requestedEventId
    ? (events.find((e) => e.event_id === requestedEventId) ?? null)
    : (events[0] ?? null);
  const eventId = theEvent?.event_id ?? null;
  if (!eventId) return { status: 'no_event' };

  const admin = createAdminClient();

  // 🧪 A REAL COUPLE NEVER MESSAGES A DEMO SHOP, and a demo event messages only demo shops (owner 2026-11-06,
  // lib/demo-scope.ts). Refused before the thread, the follow or the interest rows are touched; the trigger
  // `refuse_demo_cross_booking` on chat_threads is the backstop.
  const demoRefusal = await demoBookingRefusal(admin, { eventId, vendorProfileId });
  if (demoRefusal) return { status: 'error', message: demoRefusal };

  // Check for an existing non-declined thread BEFORE touching follow/upsert.
  // The composer uses this to surface "You already have an inquiry" + "View thread".
  const { data: existingThread } = await supabase
    .from('chat_threads')
    .select('thread_id, inquiry_status')
    .eq('event_id', eventId)
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  const isExisting =
    existingThread?.thread_id != null &&
    (existingThread as { inquiry_status?: string | null }).inquiry_status !== 'declined';

  // ── Phase A · inquiry velocity gate (fake-inquiry protection) ──────────────
  // Only a brand-NEW, MANUAL inquiry can be spam. Resuming an existing thread
  // (isExisting) is never gated — that's a couple continuing a conversation they
  // already started. System fan-outs pass source:'system' and are exempt. The
  // whole gate is dormant until NEXT_PUBLIC_INQUIRY_GATE_ENABLED is flipped on.
  const source = input.source ?? 'manual';
  if (!isExisting && source === 'manual' && inquiryGateEnabled()) {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    // Rolling-24h count of threads this couple opened across all their events.
    const { count: dailyCount } = await supabase
      .from('chat_threads')
      .select('thread_id', { count: 'exact', head: true })
      .eq('created_by_user_id', user.id)
      .gte('created_at', since);
    // Non-declined threads already open on THIS event.
    const { count: concurrentOpenCount } = await supabase
      .from('chat_threads')
      .select('thread_id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .neq('inquiry_status', 'declined');
    const verdict = evaluateInquiryVelocity({
      dailyCount: dailyCount ?? 0,
      concurrentOpenCount: concurrentOpenCount ?? 0,
    });
    if (!verdict.ok) {
      // Friendly, non-accusatory — surfaced via the composer's message channel.
      return { status: 'error', message: verdict.message };
    }
  }

  // Validate the submitted service ids belong to THIS vendor + are active —
  // host-supplied form data, so a stale/forged id should be dropped, not
  // recorded. adminClient bypasses vendor_services RLS (same pattern as the
  // dashboard add actions).
  const requestedIds = general
    ? []
    : Array.from(
        new Set([initialServiceId, ...input.alsoServiceIds.map((s) => String(s).trim())].filter(Boolean)),
      );
  const { data: ownedServices } = general || requestedIds.length === 0
    ? { data: [] as { vendor_service_id: string; category: string | null; title: string | null }[] }
    : await admin
        .from('vendor_services')
        .select('vendor_service_id, category, title')
        .eq('vendor_profile_id', vendorProfileId)
        .eq('is_active', true)
        .in('vendor_service_id', requestedIds);
  const ownedById = new Map(
    (ownedServices ?? []).map((s) => [
      s.vendor_service_id as string,
      (s.category as string | null) ?? null,
    ]),
  );
  // 📋 The card-less services, held to what the shop SAYS it provides (`vendor_profiles.services`). A key that no
  // longer is (or never was) one of them is dropped. A key a picked card already carries is the card's, not a second ask.
  const pickedCardKinds = new Set(Array.from(ownedById.values()).filter((c): c is string => !!c));
  let providedKeys: string[] = [];
  if (askedKeys.length > 0) {
    const { data: prof } = await admin
      .from('vendor_profiles')
      .select('services')
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    const provides = new Set(
      (((prof as { services?: string[] | null } | null)?.services ?? []) as string[]).map((k) => String(k).trim()),
    );
    providedKeys = askedKeys.filter((k) => provides.has(k) && !pickedCardKinds.has(k));
  }
  // The ask is anchored on a card-less service: no card to validate, the shop is filed under that service's key.
  const keyed = !general && !initialServiceId;
  if (keyed && providedKeys.length === 0) {
    return { status: 'error', message: 'That service is no longer available.' };
  }
  if (!general && !keyed && !ownedById.has(initialServiceId)) {
    return { status: 'error', message: 'That service is no longer available.' };
  }

  // ── Phase 1b PR-3 · per-category requirements ──────────────────────────────
  // The leaf the couple inquired on. This is the FK target for
  // event_vendor_preferences.canonical_service: it equals vendor_services.category
  // (~1:1 with canonical_service_schemas), preferring the explicit categoryKey the
  // composer sent, else the validated owned service's category. A handful of legacy
  // categories have no schema row → the persist below FK-checks + gracefully skips.
  const requirementCanonicalService = general
    ? null
    : keyed
      ? (providedKeys[0] ?? null)
      : input.initialCategoryKey?.trim() || ownedById.get(initialServiceId) || null;

  // Sanitize the checkbox payload: keep only string keys → arrays of non-empty
  // strings. Forged/odd shapes degrade to {} rather than poisoning the JSONB.
  const requirementPayload: Record<string, string[]> = {};
  const rawPayload = input.requirements?.payload;
  if (rawPayload && typeof rawPayload === 'object') {
    for (const [key, values] of Object.entries(rawPayload)) {
      if (!key || !Array.isArray(values)) continue;
      const picks = Array.from(
        new Set(values.map((v) => String(v).trim()).filter((v) => v.length > 0)),
      );
      if (picks.length > 0) requirementPayload[key] = picks;
    }
  }
  const requirementSpecialRequest =
    typeof input.requirements?.specialRequest === 'string'
      ? input.requirements.specialRequest.trim()
      : '';
  const requirementAutoSend = input.requirements?.autoSend === true;
  const requirementsBlock = buildRequirementsBlock(
    requirementPayload,
    requirementSpecialRequest || null,
  );
  // The configured package, if the couple came from the lock modal's "ask
  // instead" action. '' when absent or unusable, so every concatenation below
  // is unconditional.
  const packagePicksBlock = formatPackagePicksBlock(
    sanitizePackagePicks(input.requirements?.packagePicks),
  );

  // 🔁 Before the shop is back on the list: a quote accepted for the cancelled booking must not price the new one. If it
  // could not be retired nothing else happens, and the couple can press again.
  if (input.askAgain) {
    const old = await retireQuoteOfCancelledBooking(admin, { eventId, vendorProfileId });
    if (old === 'kept') return { status: 'error', message: 'This booking is still open, so there is nothing to ask again.' };
    if (old === 'failed') return { status: 'error', message: INQUIRY_NOT_SENT };
  }

  // follow → upsert thread → first message (best-effort message). Mirrors the
  // canonical inquiry pattern in unlock-category.ts.
  try {
    await followVendor(vendorProfileId);
  } catch {
    /* follow is the gate; the upsert below also passes for an existing thread */
  }

  // Live pax to snapshot onto this inquiry (Adaptive Pax Pricing Phase 3).
  // Owner Add 35: an unread count snapshots nothing (never a guess onto the inquiry).
  const livePax = priceablePax(await resolveLivePax(supabase, eventId));

  // 🔁 A waiting inquiry the hosts had taken back, asked again: taken out of the archive here, on its own, so that of two
  // presses only the one that found it put away tells the shop (below, when nothing was posted). Asked again after another
  // withdrawal tells them again. If this fails the write below still opens the conversation, and only the notice is missing.
  const { data: askedAgain, error: askedAgainErr } = existingThread
    ? await supabase
        .from('chat_threads')
        .update({ archived_at: null })
        .eq('thread_id', existingThread.thread_id)
        .eq('inquiry_status', 'pending')
        .not('archived_at', 'is', null)
        .select('thread_id')
        .maybeSingle()
    : { data: null, error: null };
  if (askedAgainErr) console.error('[supabase-error] startServiceInquiry · asked again', askedAgainErr);

  const { data: thread, error: threadErr } = await supabase
    .from('chat_threads')
    .upsert(
      {
        event_id: eventId,
        vendor_profile_id: vendorProfileId,
        created_by_user_id: user.id,
        // Re-inquiring RESUMES a previously-removed thread: un-archive it so the
        // preserved conversation returns to the active list (migration
        // 20270926679942). No-op on a fresh INSERT (defaults NULL).
        archived_at: null,
        ...(livePax != null ? { pax_current: livePax } : {}),
      },
      { onConflict: 'event_id,vendor_profile_id' },
    )
    .select('thread_id, pax_at_inquiry')
    .single();
  if (threadErr || !thread?.thread_id) {
    // 📨 Nothing was sent: the conversation did not open. A raw database error is logged, never shown to the couple.
    const demo = demoRefusalFromDbError(threadErr);
    if (!demo) reportNotSent('thread', threadErr?.message ?? 'no thread row returned', { eventId, vendorProfileId });
    return { status: 'error', message: demo ?? INQUIRY_NOT_SENT };
  }
  const threadId = thread.thread_id as string;
  // Snapshot the count the vendor first quoted against, exactly once.
  if (livePax != null && thread.pax_at_inquiry == null) {
    await supabase
      .from('chat_threads')
      .update({ pax_at_inquiry: livePax })
      .eq('thread_id', threadId);
  }

  // 👤 One client, one Account Manager (supplier roles d–h, #8013 (e)/(f)): a new client gets their person by the fair
  // split; a returning one keeps theirs, or is marked "Hand over" when this card is someone else's. After the response,
  // never blocking the inquiry; a failure leaves the client with the card's people, as before.
  after(() => routeInquiry(admin, { eventId, vendorProfileId, serviceId: initialServiceId || null, senderUserId: user.id }).then(() => undefined));

  // ── Creator Economy PR-C · provenance stamp (brand-NEW threads only) ───────
  // CTA-click attribution lock: the chapter whose Book CTA STARTED the thread
  // gets the credit — a resumed thread keeps its original provenance untouched.
  // A validated chapter referral wins ('influencer'); otherwise an enum-valid
  // caller-declared source (e.g. 'editorial') is stored; otherwise NULL =
  // Website Inquiry. is_returning is a companion flag computed from the same
  // returning=1-token signal the token bands used. All best-effort.
  if (!isExisting) {
    const [resolvedReferral, returning] = await Promise.all([
      resolveReferringChapter(input.referringChapterPublicId, vendorProfileId),
      resolveIsReturning(vendorProfileId, eventId),
    ]);
    // Self-referral guard (G2, PR-C money-path review): a creator must not tick
    // their OWN "inquiries driven" count by inquiring through their own chapter's
    // Book CTA. When the credited chapter belongs to the inquirer, DROP the
    // referral (treat as a normal Website inquiry) — never error the inquiry.
    const referral =
      resolvedReferral && resolvedReferral.creatorUserId === user.id
        ? null
        : resolvedReferral;
    // Caller-declared source is only honored for enum values whose trigger
    // surface the SERVER doesn't own: 'influencer' is derived from a validated
    // referral, and 'degree' is unwired (server-set only) — reject both if a
    // client supplies them.
    const declaredSource =
      isInquirySource(input.inquirySource) &&
      input.inquirySource !== 'influencer' &&
      input.inquirySource !== 'degree'
        ? input.inquirySource
        : null;
    // 🏷 The piece that brought the couple (`?via=`, owner 2026-11-16 "EVERY MATERIAL A SHOP HANDS OUT CARRIES ITS OWN
    // TAG"). It only NAMES the piece: whether the ask is the shop's own is decided below by `ownLinkArrival` (a VERIFIED
    // shop, any plan — DECISION_LOG 16 Nov "EVERY VERIFIED ACCOUNT GETS THE QR FEATURES, ON ANY PLAN"), never by the tag.
    const via = materialViaOf(input.inquiryVia);
    // 🔗🎁 OWN CLIENTS v4 (owner 2026-11-16, "a client who arrives through the supplier's own link is treated like an
    // import"): a first ask through the shop's OWN link (`?src=own` → 'website') makes the couple its own client only
    // with the link's Setnayan gift, given now from a VERIFIED shop's bought stock (once per shop + event). Measured "not
    // own" (unverified, no gift, too little stock) → stamped as a visit to the shop's page on Setnayan ('shop_page' — the
    // normal fee). A FAILED read is not evidence (controller audit, 16 Nov): the own-link stamp stays and the fee is left
    // to the booking-fee logic — never charged on an unknown.
    const arrival =
      declaredSource === 'website' && !referral
        ? await ownLinkArrival(admin, vendorProfileId, eventId).catch((e: unknown) => {
            console.error('[own-clients] own-link arrival', e);
            return 'unknown' as const;
          })
        : null;
    const ownedSource = arrival === 'not_own' ? 'shop_page' : declaredSource;
    await stampThreadProvenance(threadId, {
      referringChapterId: referral?.chapterId ?? null,
      inquirySource: referral ? 'influencer' : ownedSource,
      isReturning: returning,
      via,
      utm: utmOf(input.inquiryUtm),
    });
  }

  // Only post the inquiry note when the thread has no messages yet — a resumed
  // thread (couple re-inquiring about more services) just gets the new
  // interests, not a duplicate inquiry message.
  const { count: msgCount, error: msgCountErr } = await admin
    .from('chat_messages')
    .select('message_id', { count: 'exact', head: true })
    .eq('thread_id', threadId);
  // 📨 A failed count is not "no messages": guessing 0 could post the note twice, guessing "some" would skip it and
  // claim a send. Nothing has been posted yet, so the honest answer is "didn't send" — Try again re-runs this cleanly.
  if (msgCountErr) {
    reportNotSent('count', msgCountErr.message, { eventId, vendorProfileId, threadId });
    return { status: 'error', message: INQUIRY_NOT_SENT };
  }
  //
  // 🚨 DELIVERY IS OBSERVED, NOT ASSUMED, whenever a package build rides along.
  // The canned inquiry note stays best-effort (the thread + interests are the
  // point, and the couple is taken to the conversation either way), but a build
  // is the ONLY carrier of what the couple just configured — so its outcome is
  // captured and returned. `null` = no build was sent, nothing to report.
  let buildDelivery: MessageDelivery | null = null;
  // 📨 Whether a message from the couple reached the thread in this call (see `posted` on the result).
  let posted = false;
  if ((msgCount ?? 0) === 0) {
    // Append the couple's captured requirements so the vendor sees what
    // they're looking for on first contact (a dedicated vendor "Their
    // requirements" panel is a later slice — body-append suffices here).
    // Bundle nudge: when the couple opted into a single bundle price AND
    // added ≥1 extra service, say so explicitly so the vendor prices the set
    // as one deal (the thread interests already list which services).
    const bundleAsk =
      input.requestBundleQuote && input.alsoServiceIds.length > 0
        ? '\n\nWe’d love to book a few of your services together — could you send us one bundle price?'
        : '';
    // 📋 Every service picked, named in the message (Build 5 F3): the cards by their own titles, the card-less services
    // by the ONE taxonomy name, in pick order. 📅 No date on the event → the opening says "no date yet".
    const kindLabel = await cardKindLabeller();
    const titleById = new Map(
      (ownedServices ?? []).map((s) => [s.vendor_service_id as string, ((s as { title?: string | null }).title ?? '').trim()]),
    );
    const cardName = (id: string) => {
      const kind = ownedById.get(id);
      return titleById.get(id) || (kind ? kindLabel(kind) : '');
    };
    const servicesLine = general
      ? ''
      : inquiryServicesLine([
          ...(keyed ? [] : [cardName(initialServiceId)]),
          ...input.alsoServiceIds.map((s) => String(s).trim()).filter((id) => id && id !== initialServiceId && ownedById.has(id)).map(cardName),
          ...providedKeys.map(kindLabel),
        ]);
    const delivery = await postThreadMessage(
      supabase,
      threadId,
      `${supplierInquiryBody(await resolveProfileByEvent(eventId), {
        // 📅 No day yet, but candidate days, a window or a month → the message names them (walk 13 Nov 2026).
        ...(await datesAskedFor(supabase, eventId)),
        over: await eventIsOver(supabase, eventId),
      })}${servicesLine}${requirementsBlock}${packagePicksBlock}${bundleAsk}`,
    );
    // With a build inside it, the outcome is reported as `ok_build_not_sent` below (the lock modal's own copy).
    if (packagePicksBlock) buildDelivery = delivery;
    // 📨 WITHOUT a build, this note IS the inquiry (launch walk 22 Nov, step 6 · Gap 2). It used to be "best-effort":
    // a refused or failed first note still returned `ok`, the couple saw "Sent ✓", the thread stayed empty and the
    // supplier was never notified. Now it stops here and says so. Nothing after this line has run, and the thread it
    // opened has no messages — so Try again resumes it and posts this note, never a second thread or a double post.
    else if (!delivery.ok) {
      reportNotSent('first_note', `${delivery.reason}: ${delivery.message}`, { eventId, vendorProfileId, threadId });
      return { status: 'error', message: inquiryNotSentLine(delivery.reason, delivery.message) };
    }
    posted = delivery.ok;
  } else if (packagePicksBlock) {
    // ── The build, on a thread that already has messages ──────────────────
    // The rule above ("only post the inquiry note on a brand-new thread") is
    // what stops a couple re-inquiring from double-posting the SAME canned
    // note, and it stays. But a package build is not that note: it is new
    // information the couple just authored, and dropping it silently would
    // leave them believing they had sent their picks. So it appends to the
    // SAME deduped thread — the one this action already upserted — through the
    // same core the first message uses. No second thread, no second threading
    // model, and nothing is posted when there is no build.
    //
    // This is also where the pre-accept ONE-FOLLOW-UP gate bites: a couple who
    // already nudged a vendor that has not accepted cannot post again, and that
    // gate is NOT bypassed here. It is REPORTED — see `ok_build_not_sent`.
    buildDelivery = await postThreadMessage(
      supabase,
      threadId,
      `${PACKAGE_ASK_BODY}${packagePicksBlock}`,
    );
    posted = buildDelivery.ok;
  } else if (input.askAgain) {
    // One line per quote: a second press after the same quote opens the conversation and posts nothing twice.
    const [{ data: lastAsk, error: lastAskErr }, { data: lastQuote, error: lastQuoteErr }] = await Promise.all([
      admin.from('chat_messages').select('created_at').eq('thread_id', threadId).in('body', [...ASK_AGAIN_MESSAGES])
        .order('created_at', { ascending: false }).limit(1).maybeSingle(),
      admin.from('chat_messages').select('created_at').eq('thread_id', threadId).not('proposal_id', 'is', null)
        .order('created_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    const readErr = lastAskErr ?? lastQuoteErr;
    if (readErr) {
      reportNotSent('count', readErr.message, { eventId, vendorProfileId, threadId });
      return { status: 'error', message: INQUIRY_NOT_SENT };
    }
    if (!lastAsk || (lastQuote && lastAsk.created_at < lastQuote.created_at)) {
      const again = await postThreadMessage(supabase, threadId, await askAgainMessage(admin, { eventId, vendorProfileId }));
      if (!again.ok) {
        reportNotSent('resumed_words', `${again.reason}: ${again.message}`, { eventId, vendorProfileId, threadId });
        return { status: 'error', message: inquiryNotSentLine(again.reason, again.message) };
      }
      posted = true;
    }
  } else if (requirementsBlock) {
    // ── The couple's own words, on a thread that already has messages ──────
    // Same reasoning as the build above: the canned opening is not repeated, but what the couple just TYPED (the
    // Inquire sheet's "Anything to add?", Check a date's "Is <day> open?") is new, and it used to be dropped here while
    // the sheet said "Sent ✓". It goes to the SAME thread through the same core, gates and all (the pre-accept one
    // follow-up, a declined conversation, the contact filter) — and a refusal is said, never swallowed.
    const words = await postThreadMessage(supabase, threadId, requirementsBlock.trim());
    if (!words.ok) {
      reportNotSent('resumed_words', `${words.reason}: ${words.message}`, { eventId, vendorProfileId, threadId });
      return { status: 'error', message: inquiryNotSentLine(words.reason, words.message) };
    }
    posted = true;
  }

  // A message tells the shop by itself. Asking again without one posts nothing, so the shop is told here, in the app.
  if (askedAgain && !posted) after(() => tellShopAskedAgain({ threadId, eventId, vendorProfileId, senderUserId: user.id }));

  // ❓ A general question has no card: the shop goes on the event's suppliers through the shipped shop-level save
  // (considering, filed by the shop's own services — never under a card it does not have), and nothing below that
  // needs a card runs. A refused save is reported, never fatal: the question already reached the shop.
  if (general) {
    let listed = false;
    try {
      const form = new FormData();
      form.set('vendor_profile_id', vendorProfileId);
      form.set('event_id', eventId);
      const saved = await saveVendorToPicks(form);
      listed = saved.status === 'ok' || saved.status === 'already_saved';
      if (!listed) {
        // eslint-disable-next-line no-console
        console.error('[inquiry-event-vendor-write] general question: the shop did NOT reach the event suppliers', {
          eventId,
          vendorProfileId,
          status: saved.status,
        });
        Sentry.captureMessage('inquiry-general-save-refused', {
          tags: { feature: 'inquiry-event-vendor-write', stage: 'general', status: saved.status },
          extra: { eventId, vendorProfileId },
        });
      }
    } catch (caught) {
      Sentry.captureException(caught, {
        tags: { feature: 'inquiry-event-vendor-write', stage: 'general' },
        extra: { eventId, vendorProfileId },
      });
    }
    revalidatePath(`/dashboard/${eventId}/messages/${threadId}`);
    return { status: 'ok', threadId, eventId, isExisting, listed, posted };
  }

  // 📋 Anchored on a card-less service: the shop goes on the event's Find under THAT service's category, through the
  // same shipped shop-level save the general question uses, told which service (`service_key`). One Find pick per event
  // and shop (`event_vendors_unique_marketplace_pick_per_event`): a shop already on the event stays where it is.
  // 📨 Whether the shop is on the event's Suppliers — set only by a write (or a row) this action SAW, never assumed.
  let listed = false;
  let listUnread = false;
  if (keyed) {
    const anchorKey = providedKeys[0] as string;
    try {
      const form = new FormData();
      form.set('vendor_profile_id', vendorProfileId);
      form.set('event_id', eventId);
      form.set('service_key', anchorKey);
      const saved = await saveVendorToPicks(form);
      listed = saved.status === 'ok' || saved.status === 'already_saved';
      if (!listed) {
        // eslint-disable-next-line no-console
        console.error('[inquiry-event-vendor-write] provided service: the shop did NOT reach the event suppliers', {
          eventId,
          vendorProfileId,
          serviceKey: anchorKey,
          status: saved.status,
        });
        Sentry.captureMessage('inquiry-provided-save-refused', {
          tags: { feature: 'inquiry-event-vendor-write', stage: 'provided', status: saved.status },
          extra: { eventId, vendorProfileId, serviceKey: anchorKey },
        });
      }
    } catch (caught) {
      Sentry.captureException(caught, {
        tags: { feature: 'inquiry-event-vendor-write', stage: 'provided' },
        extra: { eventId, vendorProfileId, serviceKey: anchorKey },
      });
    }
  }

  // Build the interest seeds: initial → its linked services → couple_added.
  // Also track confirmedServiceIds for persisting to event_vendors.
  const confirmedServiceIds: string[] = keyed ? [] : [initialServiceId];
  const seeds: InterestSeed[] = keyed
    ? [{ vendorServiceId: null, categoryKey: providedKeys[0] ?? null, source: 'initial' }]
    : [
        {
          vendorServiceId: initialServiceId,
          categoryKey: input.initialCategoryKey ?? ownedById.get(initialServiceId) ?? null,
          source: 'initial',
        },
      ];

  const { data: links } = keyed
    ? { data: [] as { linked_canonical_service?: string | null }[] }
    : await admin
        .from('vendor_service_links')
        .select('linked_canonical_service')
        .eq('vendor_service_id', initialServiceId);
  for (const link of links ?? []) {
    const key = (link as { linked_canonical_service?: string | null }).linked_canonical_service;
    if (key) seeds.push({ vendorServiceId: null, categoryKey: key, source: 'linked' });
  }

  // Build the full set of validated service IDs for requested_service_ids
  for (const rawId of input.alsoServiceIds) {
    const id = String(rawId).trim();
    if (!id || id === initialServiceId || !ownedById.has(id)) continue;
    seeds.push({
      vendorServiceId: id,
      categoryKey: ownedById.get(id) ?? null,
      source: 'couple_added',
    });
    confirmedServiceIds.push(id);
  }
  // The card-less services the couple also picked — on the thread by their key (the anchor, when keyed, is above).
  for (const key of keyed ? providedKeys.slice(1) : providedKeys) {
    seeds.push({ vendorServiceId: null, categoryKey: key, source: 'couple_added' });
  }

  await recordThreadInterests(supabase, {
    threadId,
    addedByRole: 'couple',
    seeds,
  });

  /**
   * Report an `event_vendors` write fault WITHOUT failing the inquiry.
   *
   * 🛑 THE DEFERRED DECISION IS SETTLED — 2026-09-09, BY THE DATA IT WAS
   * WAITING FOR. This block used to say the vocabularies were deliberately NOT
   * translated because `vendor_services` had **0 rows in production**. That is
   * stale: production now carries two ACTIVE cards, `live_band` and `host_mc`,
   * and NEITHER is a `vendor_category` label (the twins are `band_dj` and
   * `host_emcee`). So the failure this comment predicted was LIVE, not
   * hypothetical: the insert was answered `22P02 invalid input value for enum
   * vendor_category`, the branch is non-fatal, and the supplier silently never
   * reached the couple's list — which strands the BOOKING step later.
   *
   * 🔑 It is translated now, and NOTHING NEW IS MAPPED: the write goes through
   * `eventVendorCategoryForCardKind`, which is the leaf map + the branch map the
   * marketplace already uses, and which can only ever return a label the enum
   * has. `misc` is its floor, so the row always lands.
   *
   * WHAT IS STILL REPORTED: any *remaining* fault, and now to the runtime log as
   * well as to Sentry — a branch whose only witness is Sentry is a branch nobody
   * notices breaking again.
   *
   * Non-fatal by design: the thread, the message and the service interests have
   * already been written. Failing the couple's inquiry over a bookkeeping row
   * would be a worse outcome than a missing row we can reconstruct from
   * `thread_service_interests`.
   *
   * No PII: internal IDs and a taxonomy key only — never the vendor's name or
   * anything the couple typed (0035 · no PII in logs).
   */
  const reportEventVendorFault = (
    stage: 'read' | 'insert' | 'update' | 'threw',
    err: unknown,
    attemptedCategory: string | null,
  ): void => {
    // LOUD FIRST. Sentry is a place somebody has to go and look; the runtime log
    // is where anyone watching this walk already is. No PII — internal ids and a
    // taxonomy key only (0035 · no PII in logs).
    // eslint-disable-next-line no-console
    console.error(
      '[inquiry-event-vendor-write] the couple\'s supplier list did NOT get this shop',
      {
        stage,
        attemptedCategory: attemptedCategory ?? 'n/a',
        eventId,
        vendorProfileId,
        initialServiceId,
        error: err instanceof Error ? err.message : String(err),
      },
    );
    Sentry.captureException(err, {
      tags: {
        feature: 'inquiry-event-vendor-write',
        stage,
        // The signal that settles the vocabulary question when it first fires.
        attempted_category: attemptedCategory ?? 'n/a',
      },
      extra: { eventId, vendorProfileId, initialServiceId },
    });
  };

  // Persist requested_service_ids onto the event_vendors row that links this
  // couple's event to this marketplace vendor. The upsert on chat_threads above
  // guarantees the thread exists; the event_vendors row may have been created
  // by a prior save-to-picks or auto-add. We use array_cat to merge (not
  // overwrite) so a resumed inquiry adds new services to the existing set.
  // Best-effort: a missing row or missing column (migration not yet applied)
  // must never block the inquiry — but it is now REPORTED, not discarded.
  try {
    /*
      💳 RW-22 (walk 13 Nov 2026): THE RECORD CARRIES THE THREAD'S SOURCE. The thread was stamped (`shop_page`, `website`,
      `explore`, …) and the supplier record this inquiry writes stayed `source = NULL`, so every reader of the row —
      the supplier's card badge above all — could not tell a couple Setnayan brought from one the supplier did. The
      thread's own stamp is read back (never re-derived) and written onto the row: on insert, and onto an existing row
      only while its source is still empty (a Find save's `host_marketplace_search` or a supplier's `vendor_invite`
      is never overwritten). Money-neutral: the fee reads the thread first (`bookingFeeAttributionFromFacts`), and
      none of these values is in the row-source sets it consults.
    */
    // Read with the service role scoped by THIS inquiry's own thread id (the upsert above proved it is the caller's),
    // the same client that stamped it — the stamp is provenance, not event content.
    // 🏷 The thread's piece + campaign tags ride along the same way (owner 2026-11-16): read back, never re-derived.
    const { data: threadSourceRow, error: threadSourceErr } = await admin
      .from('chat_threads')
      .select('inquiry_source, inquiry_via, inquiry_utm')
      .eq('thread_id', threadId)
      .maybeSingle();
    // Provenance only (never the fee's input here), so the booking still goes on — but a failed read is said, not
    // silently turned into "no source, no piece".
    if (threadSourceErr) console.error('[inquiry] thread provenance read failed', threadSourceErr.message);
    const threadSource =
      typeof (threadSourceRow as { inquiry_source?: unknown } | null)?.inquiry_source === 'string'
        ? ((threadSourceRow as { inquiry_source: string }).inquiry_source)
        : null;
    const threadVia = materialViaOf((threadSourceRow as { inquiry_via?: unknown } | null)?.inquiry_via);
    const threadUtm = utmOf((threadSourceRow as { inquiry_utm?: unknown } | null)?.inquiry_utm);
    // Look up the event_vendors row for this (event, marketplace_vendor) pair.
    const { row: evRow, error: evRowError } = await readShopsMainLine<{
      vendor_id: string;
      requested_service_ids: string[] | null;
      service_id: string | null;
      source: string | null;
      source_via: string | null;
      source_utm: string | null;
    }>(supabase, { eventId, vendorProfileId }, 'vendor_id, requested_service_ids, service_id, source, source_via, source_utm');

    if (evRowError) {
      // Not known whether the shop is on the event: no row is written, and the answer does not say it is listed.
      listUnread = true;
      reportEventVendorFault('read', evRowError, null);
    } else if (evRow?.vendor_id) {
      // The row is there, so the shop is on the event's Suppliers whatever the merge below does.
      listed = true;
      // Merge: union the new service IDs with any already stored. Cast through
      // unknown to satisfy TypeScript's strict mode — the column is a new
      // nullable/jsonb-like UUID[] field that the generated types may not know yet.
      const existing: string[] = Array.isArray(
        (evRow as unknown as { requested_service_ids?: string[] }).requested_service_ids,
      )
        ? ((evRow as unknown as { requested_service_ids: string[] }).requested_service_ids)
        : [];
      const merged = Array.from(new Set([...existing, ...confirmedServiceIds]));

      /**
       * 🔴 AND THE SERVICE LINK, WHICH THIS BRANCH NEVER SET — measured NULL on
       * 48 of 48 `event_vendors` rows in production (2026-09-16), including a
       * CONTRACTED booking.
       *
       * Both writers that set `service_id` set it only when they INSERT. This
       * branch is the one that runs when the row ALREADY EXISTS — the ordinary
       * path, since a couple typically saves a shop to their picks (or an
       * auto-add creates the row) before inquiring. So the couple named which
       * service they wanted, `requested_service_ids` recorded it, and the
       * column everything else joins on stayed empty forever.
       *
       * 🔑 IT IS NOT COSMETIC. `setnayan_gift_offered_on` answers "does this
       * booking carry the Setnayan gift?" by joining `vendor_services` ON
       * `event_vendors.service_id`. With the column NULL the join matches
       * nothing, so the answer is FALSE for every booking that exists — not
       * because suppliers declined, but because the question cannot be reached.
       * A supplier could switch the gift on and no couple would ever receive it,
       * and nothing anywhere would report a fault.
       *
       * ⚠ ONLY WHEN IT IS NULL. A couple may inquire about a second service
       * later; overwriting would silently move which card the booking is for —
       * and that card is what the gift, the quote and the bill all read.
       */
      const patch: Record<string, unknown> = { requested_service_ids: merged };
      // A package's main line stands for the package, not for one card.
      if (evRow.package_role == null && !evRow.service_id && initialServiceId) patch.service_id = initialServiceId;
      if (!(evRow as { source?: string | null }).source && threadSource) patch.source = threadSource;
      // 🏷 Filled only while empty, like `source` — a row's first piece is never rewritten by a later ask.
      if (!(evRow as { source_via?: string | null }).source_via && threadVia) patch.source_via = threadVia;
      if (!(evRow as { source_utm?: string | null }).source_utm && threadUtm) patch.source_utm = threadUtm;

      const { error: updateError } = await supabase
        .from('event_vendors')
        .update(patch)
        .eq('vendor_id', evRow.vendor_id as string);
      if (updateError) reportEventVendorFault('update', updateError, null);
    } else if (confirmedServiceIds.length > 0) {
      // No event_vendors row yet — create a minimal one so the service list is
      // persisted. This mirrors the auto-add path in unlock-category.ts.
      //
      // The card's OWN kind (a coverage leaf, a tile id, or a legacy coarse
      // key) translated into the enum this column actually accepts. The tile
      // comes from the LIVE taxonomy, so a kind an admin adds tomorrow resolves
      // with no deploy; a taxonomy that could not be read degrades to the
      // branch/`misc` rungs rather than to a value the database refuses.
      const cardKind = ownedById.get(initialServiceId) ?? null;
      // Back on the list after a cancelled booking: the old accepted quote books nothing (owner, 25 Dec 2026).
      await retireQuoteOfCancelledBooking(admin, { eventId, vendorProfileId });
      if (cardKind) {
        let tileForKind: string | null = null;
        // The same snapshot answers the coarse category (③0-c: `service_categories.coarse_category`).
        // `getTaxonomy()` never throws — it falls back to the code snapshot.
        const tax = await getTaxonomy();
        try {
          tileForKind = tax.map[cardKind]?.tile ?? null;
        } catch {
          tileForKind = null;
        }
        // Fetch vendor name for the vendor_name column (required, non-null in schema).
        const { data: profRow } = await admin
          .from('vendor_profiles')
          .select('business_name')
          .eq('vendor_profile_id', vendorProfileId)
          .maybeSingle();
        const vendorNameForRow =
          (profRow as { business_name?: string | null } | null)?.business_name?.trim() || 'Supplier';
        const { error: insertError } = await supabase.from('event_vendors').insert({
          event_id: eventId,
          category: eventVendorCategoryForCardKind(cardKind, tileForKind, tax),
          category_key: eventVendorCategoryKeyForCardKind(cardKind, tileForKind, tax),
          vendor_name: vendorNameForRow,
          status: 'considering',
          marketplace_vendor_id: vendorProfileId,
          service_id: initialServiceId,
          requested_service_ids: confirmedServiceIds,
          ...(threadSource ? { source: threadSource } : {}),
          ...(threadVia ? { source_via: threadVia } : {}),
          ...(threadUtm ? { source_utm: threadUtm } : {}),
        } as Record<string, unknown>);
        if (insertError) reportEventVendorFault('insert', insertError, cardKind);
        else listed = true;
      }
    }
  } catch (caught) {
    // Kept for genuine throws. NOTE: the supabase-js calls above do NOT throw on
    // a database error — they RETURN `{ error }` — so this block was never the
    // thing catching them. The `if (error)` checks above are.
    reportEventVendorFault('threw', caught, null);
  }

  // Persist the couple's saved requirements template for this category so it
  // pre-fills next time + (when auto_send) can carry forward. Best-effort:
  //  · only when there's something to save (facets / note / auto-send), and
  //  · only when the leaf maps to a real canonical_service_schemas row (the FK
  //    target) — an unmappable legacy category gracefully SKIPS the save while
  //    the inquiry above already went through untouched.
  const hasRequirements =
    Object.keys(requirementPayload).length > 0 ||
    requirementSpecialRequest.length > 0 ||
    requirementAutoSend;
  if (hasRequirements && requirementCanonicalService) {
    try {
      const persistable = await isPersistableCanonicalService(
        admin,
        requirementCanonicalService,
      );
      if (persistable) {
        await setEventPreference(admin, eventId, requirementCanonicalService, requirementPayload, {
          specialRequest: requirementSpecialRequest || null,
          autoSend: requirementAutoSend,
        });
      }
    } catch {
      /* best-effort — the inquiry already sent + carries the requirements in
         its body; failing to save the reusable template never blocks it */
    }
  }

  revalidatePath(`/dashboard/${eventId}/messages/${threadId}`);
  // The thread + interests landed either way; what differs is whether the
  // couple's BUILD reached the vendor. Say which — never claim a delivery that
  // did not happen.
  if (buildDelivery && !buildDelivery.ok) {
    return {
      status: 'ok_build_not_sent',
      threadId,
      eventId,
      isExisting,
      reason: buildDelivery.reason,
      message: buildDelivery.message,
    };
  }
  const listNote = listUnread ? { listUnread: true as const } : {};
  return { status: 'ok', ...listNote, threadId, eventId, isExisting, listed, posted };
}
