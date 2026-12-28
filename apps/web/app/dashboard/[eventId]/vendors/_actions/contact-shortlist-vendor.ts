'use server';

/**
 * contactShortlistVendor — open an inquiry with a vendor the couple already
 * SHORTLISTED for this event (Creator Economy PR-D · owner 2026-07-17,
 * completes the 9-source taxonomy). The couple's shortlist / build workspace is
 * event-scoped, so this stamps `inquiry_source='shortlist'` against the CURRENT
 * event — not the primary-event default the public-profile composer uses.
 *
 * This is a THIN resolver over the canonical `startServiceInquiry`: it turns the
 * couple's `event_vendors` shortlist row into the (vendorProfileId, eventId,
 * initialService) triple that action expects, then delegates. It never opens a
 * thread itself, so the provenance stamp, the follow-gate, the token/unlock
 * economy, and the chat_threads UNIQUE(event_id, vendor_profile_id) dedupe are
 * all inherited unchanged — an already-open thread resolves to the existing one
 * rather than a duplicate or an error.
 */

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendChatMessageCore } from '@/lib/chat-send';
import { NUDGE_MESSAGE } from '@/lib/supplier-card-verbs';
import {
  startServiceInquiry,
  type StartServiceInquiryResult,
} from '@/app/v/[slug]/inquiry-actions';
import { followVendor } from '@/lib/follow-actions';
import { refuseLimitedHelper } from '@/lib/host-gate';
import { ONLY_HOSTS_WRITE_FIRST } from '@/lib/limited-helper-gate';
import { partOfAnAskWords, readAskedPackages } from '@/lib/booked-packages';

export type ContactShortlistVendorResult =
  | StartServiceInquiryResult
  /** The shortlisted vendor is off-platform / manually added — no marketplace
   *  profile to open a thread against. The caller only shows the affordance for
   *  marketplace-connected picks, so this is a belt-and-suspenders guard. */
  | { status: 'not_marketplace' }
  /** The follow-up was posted in the existing conversation (`nudgeThreadId`). */
  | { status: 'nudged' };

/**
 * Anchor an inquiry on a concrete ACTIVE service for a marketplace vendor:
 * prefer `preferredServiceId` (when it's still active), else the vendor's
 * first active service. Resolving from the active set guarantees
 * `startServiceInquiry`'s "service belongs to this vendor + is active"
 * validation passes. Shared by both callers below so the "which service does
 * a bare vendor-profile-id get anchored to" answer can't drift between them.
 * adminClient bypasses vendor_services RLS — same pattern as the other
 * add/inquiry actions.
 */
async function resolveActiveServiceForVendor(
  admin: ReturnType<typeof createAdminClient>,
  vendorProfileId: string,
  preferredServiceId?: string | null,
): Promise<{ vendorServiceId: string; categoryKey: string | null } | null> {
  const { data: activeSvcs } = await admin
    .from('vendor_services')
    .select('vendor_service_id, category')
    .eq('vendor_profile_id', vendorProfileId)
    .eq('is_active', true)
    // "The vendor's first active service" must MEAN one card. Two cards made in
    // one statement share created_at, and an unordered read returned them in
    // any order — which card an inquiry anchored on was undefined (owner's
    // test round 1: Saysay's two cards, both NULL-titled, same timestamp).
    .order('created_at', { ascending: true })
    .order('vendor_service_id', { ascending: true });
  const active = (activeSvcs ?? []) as {
    vendor_service_id: string;
    category: string | null;
  }[];
  if (active.length === 0) return null;
  const preferred = preferredServiceId
    ? active.find((s) => s.vendor_service_id === preferredServiceId)
    : null;
  const chosen = preferred ?? active[0]!;
  return { vendorServiceId: chosen.vendor_service_id, categoryKey: chosen.category };
}

/** `event_vendors.source` values that mean the SUPPLIER brought this couple — never Setnayan-sourced. */
const SUPPLIER_BROUGHT_SOURCES: ReadonlySet<string> = new Set(['vendor_invite', 'vendor_locked_qr', 'reuse_accept', 'vendor_shortlist_qr']);
function rowWasBroughtBySupplier(source: unknown): boolean {
  return typeof source === 'string' && SUPPLIER_BROUGHT_SOURCES.has(source);
}

type Session = Awaited<ReturnType<typeof createClient>>;

async function readThreadWith(supabase: Session, eventId: string, vendorProfileId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('chat_threads')
    .select('thread_id')
    .eq('event_id', eventId)
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (error) console.error('[supabase-error] contactShortlistVendor · from:chat_threads.select', error);
  return data?.thread_id ?? null;
}

/** The conversation as it is, or a new one with nothing in it. Written by the couple's own session, so their rules hold. */
async function openQuietly(
  supabase: Session,
  { eventId, vendorProfileId, userId }: { eventId: string; vendorProfileId: string; userId: string },
): Promise<ContactShortlistVendorResult> {
  const open = await readThreadWith(supabase, eventId, vendorProfileId);
  if (open) return { status: 'ok', eventId, threadId: open, isExisting: true, listed: true, posted: false };
  // Pressing it is the follow the first insert asks for, as at every other chat door.
  const followed = await followVendor(vendorProfileId);
  if (!followed.ok) console.error('[contactShortlistVendor] the follow did not land:', followed.message);
  const { data: made, error } = await supabase
    .from('chat_threads')
    .upsert({ event_id: eventId, vendor_profile_id: vendorProfileId, created_by_user_id: userId }, { onConflict: 'event_id,vendor_profile_id' })
    .select('thread_id')
    .maybeSingle();
  if (error || !made) {
    console.error('[supabase-error] contactShortlistVendor · from:chat_threads.upsert', error);
    if (error?.code === '42501') return { status: 'error', message: ONLY_HOSTS_WRITE_FIRST };
    return { status: 'error', message: 'Could not open the conversation. Check your connection and try again.' };
  }
  return { status: 'ok', eventId, threadId: made.thread_id, isExisting: false, listed: true, posted: false };
}

export async function contactShortlistVendor(input: {
  eventId: string;
  /** event_vendors.vendor_id — the couple's shortlist row for this vendor. */
  vendorId: string;
  /**
   * NUDGE (owner 2026-10-07, the Suppliers card's "Nudge"): the couple has
   * already asked this supplier — post the one follow-up line in THAT
   * conversation instead of starting an inquiry. It rides this action rather
   * than a new export (the route ceiling), and it goes through
   * `sendChatMessageCore`, so every rule a typed message obeys holds here too:
   * before the supplier accepts, the couple gets the inquiry plus ONE
   * follow-up, and a second nudge is refused in the core's own words.
   */
  nudgeThreadId?: string;
  /** Just the chat, for a shop that is already booked: opens the conversation, or an empty one, and posts nothing. */
  openOnly?: boolean;
}): Promise<ContactShortlistVendorResult> {
  await refuseLimitedHelper(input.eventId, 'vendors');
  const eventId = String(input.eventId ?? '').trim();
  const vendorId = String(input.vendorId ?? '').trim();
  if (!eventId || !vendorId) {
    return { status: 'error', message: 'Missing event or supplier.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };

  // Resolve the shortlist row under the couple's own RLS — this AUTHORIZES the
  // call (only a row the couple can read passes) AND yields the marketplace
  // vendor + the service they were considering. A row the user can't read (not
  // their event) simply resolves to null → not_marketplace, never a leak.
  const nudgeThreadId = String(input.nudgeThreadId ?? '').trim();
  if (nudgeThreadId) {
    // The conversation must be THIS event's — RLS scopes the read to threads
    // the caller belongs to, and the core re-checks membership before it posts.
    const { data: thread } = await supabase
      .from('chat_threads')
      .select('thread_id')
      .eq('thread_id', nudgeThreadId)
      .eq('event_id', eventId)
      .maybeSingle();
    if (!thread) return { status: 'error', message: 'That conversation could not be found.' };
    const sent = await sendChatMessageCore(supabase, { threadId: nudgeThreadId, body: NUDGE_MESSAGE });
    // A refusal is the core's own sentence — never reported as sent.
    return sent.ok ? { status: 'nudged' } : { status: 'error', message: sent.message };
  }

  const { data: row } = await supabase
    .from('event_vendors')
    .select('marketplace_vendor_id, service_id, category, source')
    .eq('event_id', eventId)
    .eq('vendor_id', vendorId)
    .maybeSingle();

  const vendorProfileId = row?.marketplace_vendor_id
    ? String(row.marketplace_vendor_id)
    : null;
  if (!vendorProfileId) return { status: 'not_marketplace' };
  if (input.openOnly) return openQuietly(supabase, { eventId, vendorProfileId, userId: user.id });

  const admin = createAdminClient();
  // A line of a package that was asked for is in that ask already.
  const asked = (await readAskedPackages(admin, { eventId })).get(vendorId);
  if (asked) return { status: 'error', message: partOfAnAskWords(asked.name) };
  const resolved = await resolveActiveServiceForVendor(
    admin,
    vendorProfileId,
    row?.service_id ? String(row.service_id) : null,
  );
  if (!resolved) {
    // A shop that has paused every service still has the conversation the couple already started: open that one.
    const open = await readThreadWith(supabase, eventId, vendorProfileId);
    if (open) return { status: 'ok', eventId, threadId: open, isExisting: true, listed: true, posted: false };
    return {
      status: 'error',
      message: 'This supplier has no services to inquire about yet.',
    };
  }

  const sent = await startServiceInquiry({
    vendorProfileId,
    eventId,
    initialServiceId: resolved.vendorServiceId,
    // The shortlist row's stored category wins (it's what the couple picked
    // under), falling back to the resolved service's canonical category.
    initialCategoryKey:
      (row?.category ? String(row.category) : null) ?? resolved.categoryKey ?? null,
    alsoServiceIds: [],
    // Inquiry-source taxonomy (owner 2026-07-17) — this inquiry originated from
    // the couple's shortlist/build workspace. EXCEPT a shop the SUPPLIER brought
    // onto the list (their invite, their Locked QR, a reused booking): asking it
    // from the shortlist is not Setnayan showing the couple that shop, so the
    // thread keeps no source and stays an import (booking-fee audit B3, owner
    // "APPROVE ALL" 2026-10-12 — it used to turn billable on the first tap).
    inquirySource: rowWasBroughtBySupplier(row?.source) ? null : 'shortlist',
  });
  // The row above was read as the person themselves, so they are on this event and do not host it: said as it is.
  return sent.status === 'no_event' ? { status: 'error', message: ONLY_HOSTS_WRITE_FIRST } : sent;
}

/**
 * contactVendorProfile — open an inquiry directly from a MARKETPLACE VENDOR
 * PROFILE ID, with no `event_vendors` shortlist row required (2026-09-09,
 * follow-gate fix). The public-profile "Message" button and the search-card
 * "Message" button (`app/_components/follow-gate.tsx`) only ever hold the
 * vendor's `vendor_profile_id` — there is no shortlist row to resolve it
 * through, so `contactShortlistVendor` above doesn't fit.
 *
 * Same anchor-on-an-active-service step as `contactShortlistVendor`, minus
 * the `event_vendors` lookup; delegates to the SAME canonical
 * `startServiceInquiry`, so it inherits the same follow-gate, dedupe on
 * `chat_threads` UNIQUE(event_id, vendor_profile_id), and provenance stamp —
 * not a second thread-opening mechanism, just a second entry point into the
 * one that already exists.
 */
export async function contactVendorProfile(input: {
  eventId: string;
  vendorProfileId: string;
  /** 🔁 "Ask this shop again" on a cancelled booking's quote. `serviceIds` = that quote's own cards, tried first. */
  askAgain?: { serviceIds?: readonly string[] | null };
}): Promise<ContactShortlistVendorResult> {
  await refuseLimitedHelper(input.eventId, 'vendors');
  const eventId = String(input.eventId ?? '').trim();
  const vendorProfileId = String(input.vendorProfileId ?? '').trim();
  if (!eventId || !vendorProfileId) {
    return { status: 'error', message: 'Missing event or supplier.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };

  // The person's own seat on the event, under their own rights, before anything is read for it. No seat: `no_event`, the
  // answer an unknown event gets from `startServiceInquiry`.
  const { data: seat, error: seatError } = await supabase
    .from('event_members')
    .select('event_id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .eq('member_type', 'couple')
    .maybeSingle();
  if (seatError) {
    console.error('[supabase-error] contactVendorProfile · from:event_members.select', seatError);
    return { status: 'error', message: 'Could not open the conversation. Check your connection and try again.' };
  }
  if (!seat) return { status: 'no_event' };

  const admin = createAdminClient();
  // This shop is answering a package ask: Message opens the chat with nothing posted, and a new quote waits for that answer.
  const asked = [...(await readAskedPackages(admin, { eventId })).values()].find((p) => p.shopId === vendorProfileId);
  if (asked) {
    if (input.askAgain) return { status: 'error', message: partOfAnAskWords(asked.name) };
    return openQuietly(supabase, { eventId, vendorProfileId, userId: user.id });
  }
  const resolved = await resolveActiveServiceForVendor(admin, vendorProfileId, input.askAgain?.serviceIds?.[0] ?? null);
  if (!resolved) {
    return {
      status: 'error',
      message: 'This supplier has no services to inquire about yet.',
    };
  }

  return startServiceInquiry({
    vendorProfileId,
    eventId,
    initialServiceId: resolved.vendorServiceId,
    initialCategoryKey: resolved.categoryKey,
    alsoServiceIds: [],
    ...(input.askAgain ? { askAgain: true } : {}),
    inquirySource: 'search',
  });
}
