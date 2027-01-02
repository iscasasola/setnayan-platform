'use server';

/**
 * Locked QR issuance. The vendor fills the deal (event-type + service + total +
 * downpayment + schedule + proof) in the generator and this inserts a single-use
 * `vendor_locked_qr_tokens` row under their own RLS session (the vendor-org
 * INSERT policy gates vendor_profile_id). The token is then rendered as a QR by
 * the generator page (?mode=locked&issued=<token>). Consumption happens later,
 * atomically, via the vendor_claim_locked_qr() RPC when the couple scans.
 */

import { eventDateFloorRefusal } from '@/lib/event-date-floor';
import { eventDateFloorExempt } from '@/lib/event-date-floor.server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { parseClientRef, lockedQrProofPolicy } from '@/lib/r2-client-ref';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { vendorCoverageCategories } from '@/lib/vendor-couple-invite';
import { fetchVendorServices } from '@/lib/vendor-services';
import { lockedQrCategoryOf } from '@/lib/locked-qr-category';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { getCreatableEventTypes } from '@/lib/event-types-db';
import { lockQuoteTotalPhp, sanitizeLockQuoteLines, sanitizeLockSchedule, type LockQuoteLine } from '@/lib/vendor-locked-qr';
import { NOT_AVAILABLE_COLUMNS, blockOnDay, notAvailableShapeOf } from '@/lib/not-available';
import { getVendorAvailableDays, formatDayKey } from '@/lib/vendor-availability';
import { areBookingsOpen } from '@/lib/bookings-open.server';
import { isMarketplaceVendorBookable } from '@/lib/vendor-verification';
import { gownLookIdOf } from '@/lib/gown-maker';

function toAmount(v: FormDataEntryValue | null): number | null {
  // Tolerate thousands separators — the generator submits clean numbers, but a
  // stray comma-formatted value must not silently coerce to NaN → null.
  const s = String(v ?? '').replace(/,/g, '').trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** A code made for one outside booking (Customers › People, "Send their code") keeps naming it through a refusal. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function failTo(reason: string, blockId: string | null, lookId: string | null = null): never {
  redirect(`/vendor-dashboard/invite?mode=locked&error=${reason}${blockId ? `&block=${blockId}` : ''}${lookId ? `&look=${lookId}` : ''}`);
}

/** Parse a hidden JSON-array field into a clean string[] (empty on any junk). */
function parseStringArray(v: FormDataEntryValue | null): string[] {
  try {
    const parsed = JSON.parse(String(v ?? '[]'));
    return Array.isArray(parsed) ? parsed.map((x) => String(x).trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

/*
  ─── `checkVendorDateConflict` DELETED (2026-09-03) ──────────────────────

  Superseded by `resolveVendorDateStatus` in `./date-status-actions.ts` (owner
  2026-07-02), which is what the Locked-QR date field actually calls. It answers
  the same question and strictly more: this returned manual-block labels only,
  that composes blocks + stored day states + live pool bookings + waitlist into
  the 6-state calendar taxonomy from `lib/vendor-schedule.ts`.

  ⚠ Its "never blocks issuance, just warns" wording was stale as well — the
  generator now HARD-BLOCKS a second lock on a booked date
  (`_components/locked-qr-generator.tsx`, and the copy at `page.tsx`).
*/

export async function issueLockedQr(formData: FormData): Promise<void> {
  // 🗑 #34 DELETE A WAITING BOOKED QR — the Booked QRs list's swipe left (with Undo: `deleteWithUndo` sends this only
  // when the Undo window closes). The database's `vendor_void_locked_qr` does it under the shop's own RLS, waiting codes
  // only; a scanned code is a booking and is never deleted from here — that, or any refusal, THROWS, which the list
  // reads as "it's back — try again".
  // ⚖ A MODE OF THIS ACTION, NOT A NEW ONE: the server-action budget (`scripts/lint-server-action-budget.mjs`) stands
  // at its ceiling and every exported action is one more Vercel route — the lint's own first answer is "reuse an
  // existing action". Nothing else in this function runs in this mode.
  const voidToken = String(formData.get('void_token') ?? '').trim();
  if (voidToken) {
    if (!/^[0-9a-f]{16,64}$/i.test(voidToken)) throw new Error('void: not a code');
    const db = await createClient();
    const { data, error } = await db.rpc('vendor_void_locked_qr', { p_token: voidToken });
    if (error || (data !== 'void' && data !== 'already_void')) throw new Error(`void: ${error ? 'refused' : String(data)}`);
    revalidatePath('/vendor-dashboard/invite');
    return;
  }
  // The outside booking this code is for (Customers › People › "Send their code"), when it came from one. The
  // database refuses a booking that is not this shop's own outside booking (trigger
  // `vendor_locked_qr_block_is_own_outside`); here it is only shape-checked and carried through every refusal.
  const rawBlock = String(formData.get('block_id') ?? '').trim();
  const blockId = UUID_RE.test(rawBlock) ? rawBlock : null;
  // 👗 Share a design › Booked (drawing gown_maker_way_in_2026-12-03, B4): the shop's look this code carries. Shape only
  // here; the page re-reads it as this shop's own before drawing the code, and the scan re-reads it again.
  const lookId = gownLookIdOf(formData.get('gown_look'));
  // Typed on the NAME (not only the arrow) so a call narrows like the old function did — TS needs that for `never`.
  const fail: (reason: string) => never = (reason) => failTo(reason, blockId, lookId);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  const vendorProfileId = (profile as { vendor_profile_id: string }).vendor_profile_id;

  // 🚪 DOOR 7a · BOOKINGS CLOSED (owner 2026-11-02, `lib/bookings-open.ts`). A Locked QR IS a booking the moment it
  // is scanned, so none is made while bookings are closed — a code that can only fail at the couple's scan helps nobody.
  if (!(await areBookingsOpen())) fail('bookings_closed');

  // ✅ A LOCKED QR NEEDS A VERIFIED SHOP (supplier gate audit G8, 2026-11-02). The couple's scan books the shop, and
  // the database refuses to book an unverified one (`enforce_booking_requires_verified_vendor`) — so a code issued
  // here only failed later, at the couple's scan, with a generic error. Refused here instead, with what to do.
  if (!(await isMarketplaceVendorBookable(supabase, vendorProfileId))) fail('not_verified');

  // Service picker is the vendor's own leaf offerings (vendor_services,
  // DB-driven, MULTI-select). Each ref is a vendor_service_id, or a
  // VendorCategory key for the no-published-services fallback. Resolve every ref
  // back to its coarse category; the FIRST is the primary that sets
  // event_vendors.category, and the matched leaf ids are stored as the full set.
  const { data: profRow } = await supabase
    .from('vendor_profiles')
    .select('services')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  const coverage = vendorCoverageCategories(((profRow?.services ?? []) as string[]) ?? []);
  const serviceRefs = parseStringArray(formData.get('service_refs'));
  if (serviceRefs.length === 0) fail('category');
  const activeServices = (await fetchVendorServices(supabase, vendorProfileId).catch(() => [])).filter(
    (s) => s.is_active,
  );
  // 🔳 RW-378: a service's `category` is a TAXONOMY id (tile or leaf), not the enum — resolved through the ONE source
  // (`service_categories.coarse_category`, `getTaxonomy()`), never compared by spelling (`lib/locked-qr-category.ts`).
  // A matched service is the vendor's OWN row (fetchVendorServices is vendor-scoped); the fallback key is re-checked
  // against coverage. The token stores the resolved enum — the couple's scan casts it into `event_vendors.category`.
  const tax = await getTaxonomy();
  const resolved = serviceRefs.map((ref) => {
    const svc = activeServices.find((s) => s.vendor_service_id === ref) ?? null;
    return { ref, svc, category: lockedQrCategoryOf(ref, activeServices, coverage, tax) };
  });
  for (const r of resolved) if (r.category === null) fail('category');
  const primary = resolved[0]!;
  const category = primary.category!; // non-null: every null was refused above
  const vendorServiceId = primary.svc?.vendor_service_id ?? null;
  const vendorServiceIds = resolved
    .map((r) => r.svc?.vendor_service_id)
    .filter((id): id is string => Boolean(id));

  // Event-type (optional) must be in the creatable roster when provided.
  const rawEt = String(formData.get('event_type') ?? '').trim();
  const eventTypes = await getCreatableEventTypes();
  const eventType = rawEt && eventTypes.some((t) => t.key === rawEt) ? rawEt : null;

  // Owner 2026-07: a Locked QR must carry WHAT the couple availed + the AGREED
  // wedding date. Both required at issue (legacy tokens predate them).
  const serviceDescription = String(formData.get('service_description') ?? '').trim();
  // 👤 Who the code is for (B2-E). Optional — blank is NULL, the "never said" the column documents, never ''.
  const clientName = String(formData.get('client_name') ?? '').trim().slice(0, 120) || null;
  if (serviceDescription.length === 0) fail('description');
  const rawDate = String(formData.get('event_date') ?? '').trim();
  const eventDate =
    /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && !Number.isNaN(Date.parse(rawDate))
      ? rawDate
      : null;
  if (!eventDate) fail('event_date');
  // 💍 No event before December 19, 2026 (owner 2026-11-01, lib/event-date-floor.ts) — this code
  // becomes the couple's event date when they scan it.
  if (eventDateFloorRefusal({ date: eventDate, exempt: await eventDateFloorExempt(supabase) })) {
    fail('event_date_before_first_event');
  }

  // Owner rule #4 (2026-07): a Locked QR is the PRIMARY booking of its date, so
  // it cannot be issued for a date the vendor is no longer free on (already
  // booked -> auto-blocked, or manually blocked). Reuse the exact availability
  // source couples see; fail-open on a query error (matches getVendorAvailableDays).
  //
  // 🔑 ONE EXCEPTION, AND IT IS THE SAME BOOKING: a code made for an outside booking (`block_id`) on a day that booking
  // already holds. That day reads "taken" precisely BECAUSE of this customer's own outside booking — refusing would make
  // "Send their code" impossible on the one date it exists for. Any other date still goes through the check.
  let ownOutsideDay = false;
  if (blockId) {
    const { data: held } = await supabase
      .from('vendor_calendar_blocks')
      .select(`blocked_at, blocked_until, ${NOT_AVAILABLE_COLUMNS}`)
      .eq('block_id', blockId)
      .eq('vendor_profile_id', vendorProfileId)
      .eq('block_source', 'external_client')
      .maybeSingle();
    if (!held) fail('issue');
    // The ONE rule for "is this day inside that block" (`lib/not-available.ts`) — never a hand-made range check.
    ownOutsideDay = blockOnDay(notAvailableShapeOf(held as { blocked_at: string; blocked_until: string }), eventDate as string);
  }
  const bookDate = new Date(`${eventDate}T00:00:00`);
  const freeDays = ownOutsideDay ? null : await getVendorAvailableDays(
    supabase,
    vendorProfileId,
    bookDate,
    bookDate,
  ).catch(() => null);
  if (freeDays && !freeDays.has(formatDayKey(bookDate))) fail('date_unavailable');

  // 🧾 #34 THE QUOTATION BUILT IN PLACE: when the code carries lines, the Total IS their sum — computed here, never
  // trusted from the form. No lines (an older form) → the typed Total, as before.
  let quoteLines: LockQuoteLine[] = [];
  try {
    quoteLines = sanitizeLockQuoteLines(JSON.parse(String(formData.get('quote_lines_json') ?? '[]')));
  } catch {
    quoteLines = [];
  }
  const totalPhp = quoteLines.length > 0 ? lockQuoteTotalPhp(quoteLines) : toAmount(formData.get('total_php'));
  const initialPaid = toAmount(formData.get('initial_paid_php')) ?? 0;
  // Money validation, independent of the client gate (never trust the client):
  // a real total, a real downpayment, and the downpayment never exceeds the
  // total. Without the total>0 guard a blanked total_php (null) would skip the
  // overpaid check and persist a null-total token with an oversized downpayment.
  if (totalPhp == null || totalPhp <= 0) fail('total');
  if (initialPaid <= 0) fail('downpayment');
  if (initialPaid > totalPhp) fail('overpaid');
  // Proof of the received downpayment is required; a remembrance photo optional.
  // SEC-1 (lane #2, last two paths): both refs are client-supplied, so they are
  // pinned to the flat `locked-qr-proof/` prefix in the PUBLIC media bucket that
  // `locked-qr-generator.tsx` actually uploads to.
  //
  // ⚠ Honest severity: LATENT, not live. `vendor_locked_qr_tokens.proof_r2_key`
  // is written here and — verified by grep — never resolved through
  // `displayUrlForStoredAsset` / `presignDisplayUrl` anywhere today, so there is
  // no signing path to abuse yet. The guard is here so that the day someone
  // builds a UI that DOES display it, the ref is already trustworthy rather than
  // arbitrary. That is the cheap half of the lesson from #3909/#3911: the write is
  // where a ref becomes trustworthy, and adding the pin after a reader appears is
  // how these become oracles in the first place.
  //
  // ⚠ Containment, not tenancy: `locked-qr-proof/` is FLAT (no vendor segment), so
  // this proves the bucket + prefix, not ownership — the same limitation
  // `editorialVendorMediaPolicy` documents. Tightening it needs the uploader to
  // move to `locked-qr-proof/{vendorProfileId}/`.
  const proofRefRaw = String(formData.get('proof_r2_ref') ?? '').trim() || null;
  const proofRef =
    proofRefRaw && parseClientRef(proofRefRaw, lockedQrProofPolicy()) ? proofRefRaw : null;
  if (!proofRef) fail('proof');
  const remembranceRefRaw =
    String(formData.get('remembrance_r2_ref') ?? '').trim() || null;
  const remembranceRef =
    remembranceRefRaw && parseClientRef(remembranceRefRaw, lockedQrProofPolicy())
      ? remembranceRefRaw
      : null;

  // Contract: required only when the vendor HAS saved (non-cancelled) contracts
  // to pick from — a vendor with none can issue without one (owner 2026-07).
  // When one is provided it must be the vendor's own.
  const sourceContractId = String(formData.get('source_contract_id') ?? '').trim() || null;
  if (sourceContractId) {
    const { data: contractRow } = await supabase
      .from('vendor_contracts')
      .select('contract_id')
      .eq('contract_id', sourceContractId)
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    if (!contractRow) fail('contract');
  } else {
    const { count, error: countError } = await supabase
      .from('vendor_contracts')
      .select('contract_id', { count: 'exact', head: true })
      .eq('vendor_profile_id', vendorProfileId)
      .neq('status', 'cancelled');
    // A refused count is not "no contracts": nothing is made, and the form comes back filled.
    if (countError) fail('issue');
    if ((count ?? 0) > 0) fail('contract');
  }

  let schedule: ReturnType<typeof sanitizeLockSchedule> = [];
  try {
    schedule = sanitizeLockSchedule(JSON.parse(String(formData.get('schedule_json') ?? '[]')));
  } catch {
    schedule = [];
  }

  const { data: inserted, error } = await supabase
    .from('vendor_locked_qr_tokens')
    .insert({
      vendor_profile_id: vendorProfileId,
      created_by_user_id: user.id,
      client_name: clientName,
      event_type: eventType,
      category,
      vendor_service_id: vendorServiceId,
      vendor_service_ids: vendorServiceIds,
      service_description: serviceDescription,
      event_date: eventDate,
      total_php: totalPhp,
      initial_paid_php: initialPaid,
      schedule_json: schedule,
      proof_r2_key: proofRef,
      remembrance_r2_key: remembranceRef,
      source_contract_id: sourceContractId,
      block_id: blockId,
      quote_line_items: quoteLines.length > 0 ? quoteLines : null,
    })
    .select('token')
    .single();

  if (error || !inserted) fail('issue');

  // ✏ #34 CHANGING A WAITING CODE = VOID + REISSUE (a printed code cannot change; a scanned one is a booking). The new
  // code exists FIRST, then the old one is voided — so a refusal never leaves the customer with no code at all, and two
  // live codes for one deal never stand: if the old one was scanned meanwhile (or is not this shop's), the NEW one is
  // voided and the shop is told.
  const replaces = String(formData.get('replaces') ?? '').trim();
  if (/^[0-9a-f]{16,64}$/i.test(replaces)) {
    const { data: gone, error: voidError } = await supabase.rpc('vendor_void_locked_qr', { p_token: replaces });
    if (voidError || (gone !== 'void' && gone !== 'already_void')) {
      // Withdraw the NEW code. If THAT refuses too, two live codes now stand for one deal — never say "nothing new
      // was made": send the shop to its list with words that tell it to delete the one it does not want.
      const { data: rolledBack, error: rollbackError } = await supabase.rpc('vendor_void_locked_qr', {
        p_token: inserted.token,
      });
      if (rollbackError || rolledBack !== 'void') fail('replace_both_live');
      fail(gone === 'claimed' ? 'replaced_claimed' : 'issue');
    }
  }

  redirect(`/vendor-dashboard/invite?mode=locked&issued=${inserted.token}${blockId ? `&block=${blockId}` : ''}${lookId ? `&look=${lookId}` : ''}`);
}

