'use server';

/**
 * 🎟 THE SUPPLIER CLAIM SCANNER — the ONE server action every side calls (DECISION_LOG 2026-09-25 "SUPPLIERS CLAIM A
 * GUEST'S SERVICE BY SCANNING…", 2026-10-03 "SUPPLIER SCAN … APPROVED", 2026-10-29 "A SUPPLIER'S TOOLS + SCANNER ARE
 * SET ONCE PER SERVICE"):
 *
 *   { op: 'set_scanner' }   Shop › Services — a service's scanner Off · <mode>, set once for every event booked for it
 *   { op: 'set_stub_line' } the same row — the supplier's one line under the service name on each guest's stub
 *   { op: 'claim' }         the Event Hub's Scanner view — one QR or tag → "✓ #0042 · Claimed 142 of 176"; or, via
 *                           'manual', the guest picked from Find by name (the SAME claim, method supplier_manual)
 *   { op: 'find' }          Find by name — this event's guests by first name: id + "Ana R." (a host-approved
 *                           coordinator: the full name they already read)
 *   { op: 'ready' }         Ordered → Received — the supplier taps Ready on #0042; its guests are told on their Event Hub
 *   { op: 'numbers' }       "Your numbers" — number · guests · state, counts only
 *   { op: 'session_open' }  Group session — New shot: one number for everyone scanned into it
 *   { op: 'session_done' }  Group session — Done: the shot closes with its prints (default one per guest)
 *   { op: 'shot_setup' }    📸 may this shop take photos for its shots, its camera here, its credits, what the frame prints
 *   { op: 'shot_photos' }   📸 one shot's photos, each with how many guests got it and opened it
 *   { op: 'guest_review' }  the guest's optional "How was the Photo booth?" — a review through the ONE guest-review
 *                           writer, or "Not now"; WHO is their pass, never the request
 *   { op: 'admin_remove' }  Admin › the event — Setnayan takes back a claim recorded in error (audited)
 *
 * 🔢 ONE EXPORT ON PURPOSE: every exported server action is a Vercel route, and the repo budget
 * (`scripts/lint-server-action-budget.mjs`) sat at its ceiling. The later slices (Ordered → Received, group sessions,
 * roaming, the guest's review) add OPS here, never exports.
 *
 * 🔑 Every rule that matters is in SQL (migration 20271320327933) and each op runs under the CALLER'S OWN session,
 * so `auth.uid()` is the person pressing: the scan checks the shop (or its day-of grantee), the booking, the booked
 * service, the scanner, and that the code is a guest of THIS event; the setting is the shop's own RLS. Admin's op is
 * the only service-role write, behind `requireAdminAction`, and it is written to `admin_audit_log`.
 *
 * 👤 THE NUMBER AND THE GUEST'S FIRST NAME (owner 2026-11-05: *"name is fine"*, settling the 2026-10-28 row against the
 * older "count only"). The claim itself never hands back a name. After a recorded scan the claim op asks two things:
 *   · the guest list, under the SCANNER'S OWN access — a coordinator the hosts approved (an accepted, non-removed seat
 *     with the guest list shared) reads the full name, exactly as on the hosts' guest list (DECISION_LOG 2026-09-25
 *     "A HOST-APPROVED COORDINATOR SCANS WITH THE HOST'S VIEW"); the consent-gate flag is never consulted — the seat is;
 *   · otherwise `supplier_scan_first_name` — the FIRST name only, and only for a guest this shop has just claimed.
 *
 * 📶 Nothing is queued: the number is allocated by the database, so a scan with no signal is not a claim.
 */

import { revalidatePath } from 'next/cache';
import { runCakeAction, type CakeActionInput, type CakeActionResult } from '@/app/_components/cake-maker/cake-actions';
import { runGownAction, type GownActionInput, type GownActionResult } from '@/app/_components/gown-maker/gown-actions';
import { runShoeAction, type ShoeActionInput, type ShoeActionResult } from '@/app/_components/shoe-maker/shoe-actions';
import { runRingAction, type RingActionInput, type RingActionResult } from '@/app/_components/ring-maker/ring-actions';
import { runBagAction, type BagActionInput, type BagActionResult } from '@/app/_components/bag-maker/bag-actions';
import { runBouquetAction, type BouquetActionInput, type BouquetActionResult } from '@/app/_components/bouquet-maker/bouquet-actions';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { requireAdminAction } from '@/lib/admin/require-admin';
import { parseGuestQrPayload } from '@/lib/checkin';
import { findRefusalFor, scanRefusalFor } from '@/lib/scan-refusal.server';
import { readShotPhotos, readShotSetup } from '@/lib/supplier-shot-photos.server';
import { readGuestSession } from '@/lib/guest-session';
import { realNameParts, withoutPlaceholderWord } from '@/lib/seat-placeholder-words';
import { GUEST_REVIEW_LINE_MAX, GUEST_REVIEW_REFUSAL_LINE, parseShownAs, submitGuestReview } from '@/lib/guest-reviews';
import {
  saveStubLine,
  FIND_MIN_CHARS,
  SCAN_NAME_COLUMNS,
  findRefusalWords,
  firstNameAndInitial,
  scanRefusalWords,
  type FindGuestsResult,
  scannerChoiceToSetting,
  type StubLineSaveResult,
  type StubLineWriter,
  type ScanAnswer,
  type ScanMode,
  type ScanNumberRow,
  type ScannerSaveResult,
  type SupplierScanReply,
  type SupplierScanRequest,
} from '@/lib/supplier-scan';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 🎂 `{ op: 'cake_tool', input }` — the Cake Maker, Shop › Specialized tools' other tile (2026-11-21): the action budget is
 * full, so its reads and writes ride this dispatcher instead of a route of their own. `runCakeAction` does its own sign-in
 * and shop / thread checks, exactly as when it was its own action. The client door is `cake-maker/cake-call.ts`.
 * 👗 `{ op: 'gown_tool', input }` — the Attire Maker (gown maker port step B3, 2026-11-27), the same way and for the
 * same reason: zero new actions. `runGownAction` does its own checks. The client door is `gown-maker/gown-call.ts`.
 * 👟 `{ op: 'shoe_tool', input }` — the Shoe Maker (owner 21 Dec 2026), the same way: `runShoeAction` does its own
 * checks. The client door is `shoe-maker/shoe-call.ts`.
 * 💍 `{ op: 'ring_tool', input }` — the Ring Maker (RING_MAKER_PLAN R2, 2026-12-21), the same way: zero new actions.
 * `runRingAction` does its own checks. The client door is `ring-maker/ring-call.ts`.
 *
 * 👜 `{ op: 'bag_tool', input }` — the Bag Maker (owner 21 Dec 2026, "make ring maker and other makers live"), the same
 * way: zero new actions. `runBagAction` does its own checks. The client door is `bag-maker/bag-call.ts`.
 * 💐 `{ op: 'bouquet_tool', input }` — the Bouquet Maker (specs BOUQUET_MAKER_PLAN_2026-12-22 B2, owner 22 Dec 2026), the
 * same way: zero new actions. `runBouquetAction` does its own checks (and refuses every shop until it is on sale). The
 * client door is `bouquet-maker/bouquet-call.ts`.
 */
export async function supplierScan(
  req: SupplierScanRequest | { op: 'cake_tool'; input: CakeActionInput } | { op: 'gown_tool'; input: GownActionInput } | { op: 'shoe_tool'; input: ShoeActionInput } | { op: 'ring_tool'; input: RingActionInput } | { op: 'bag_tool'; input: BagActionInput } | { op: 'bouquet_tool'; input: BouquetActionInput },
): Promise<SupplierScanReply | { op: 'cake_tool'; result: CakeActionResult } | { op: 'gown_tool'; result: GownActionResult } | { op: 'shoe_tool'; result: ShoeActionResult } | { op: 'ring_tool'; result: RingActionResult } | { op: 'bag_tool'; result: BagActionResult } | { op: 'bouquet_tool'; result: BouquetActionResult }> {
  switch (req.op) {
    case 'cake_tool':
      return { op: 'cake_tool', result: await runCakeAction(req.input) };
    case 'gown_tool':
      return { op: 'gown_tool', result: await runGownAction(req.input) };
    case 'shoe_tool':
      return { op: 'shoe_tool', result: await runShoeAction(req.input) };
    case 'ring_tool':
      return { op: 'ring_tool', result: await runRingAction(req.input) };
    case 'bag_tool':
      return { op: 'bag_tool', result: await runBagAction(req.input) };
    case 'bouquet_tool':
      return { op: 'bouquet_tool', result: await runBouquetAction(req.input) };
    case 'set_scanner':
      return { op: 'set_scanner', result: await setServiceScanner(req.coverageId, req.choice) };
    case 'set_stub_line':
      return { op: 'set_stub_line', result: await setServiceStubLine(req.coverageId, req.line) };
    case 'claim':
      return { op: 'claim', result: await claim(req.eventId, req.coverageId, req.raw, req.via) };
    case 'find':
      return { op: 'find', result: await findGuests(req.eventId, req.coverageId, req.query) };
    case 'ready':
      return { op: 'ready', result: await markReady(req.eventId, req.coverageId, req.number) };
    case 'numbers':
      return { op: 'numbers', result: await readNumbers(req.eventId, req.coverageId) };
    case 'session_open':
      return { op: 'session_open', result: await sessionOpen(req.eventId, req.coverageId) };
    case 'session_done':
      return { op: 'session_done', result: await sessionDone(req.eventId, req.coverageId, req.prints, req.photos ?? 0) };
    case 'shot_setup':
      return { op: 'shot_setup', result: await readShotSetup(req.eventId, req.coverageId) };
    case 'shot_photos':
      return { op: 'shot_photos', result: await readShotPhotos(req.eventId, req.coverageId, req.number) };
    case 'guest_review':
      return { op: 'guest_review', result: await guestReview(req.eventId, req.vendorProfileId, req.stars, req.line, req.shownAs) };
    case 'admin_remove':
      return { op: 'admin_remove', result: await adminRemove(req.eventId, req.kind, req.claimId) };
  }
}

async function setServiceScanner(coverageId: number, choice: string): Promise<ScannerSaveResult> {
  if (!Number.isSafeInteger(coverageId) || coverageId <= 0) return { ok: false, error: 'That service could not be found.' };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in again.' };

  const { data: current, error: readError } = await supabase
    .from('supplier_scan_settings')
    .select('enabled, mode')
    .eq('coverage_id', coverageId)
    .maybeSingle();
  if (readError) {
    logQueryError('supplierScan.set_scanner.read', readError, { coverageId });
    return { ok: false, error: 'Couldn’t save just now. Try again.' };
  }
  const next = scannerChoiceToSetting(choice, (current as { enabled: boolean; mode: ScanMode } | null) ?? null);
  if (!next) return { ok: false, error: 'That scanner mode isn’t available yet.' };

  // vendor_profile_id is filled by the table's trigger from the coverage itself — never taken from here — and the
  // shop's own RLS admits only the shop that owns the coverage (owner + admin team members).
  const { error } = await supabase
    .from('supplier_scan_settings')
    .upsert({ coverage_id: coverageId, enabled: next.enabled, mode: next.mode, updated_by_user_id: user.id }, { onConflict: 'coverage_id' });
  if (error) {
    logQueryError('supplierScan.set_scanner.write', error, { coverageId });
    return { ok: false, error: 'Couldn’t save — only the shop’s owner or an admin can change a service’s scanner.' };
  }
  revalidatePath('/vendor-dashboard/shop');
  return { ok: true, choice: next.enabled ? next.mode : 'off' };
}

/** ✍ A service's one line on the guest's stub: signed in, then `saveStubLine` under the caller's own session (its RLS
 *  is the owner / team check — the scanner's own save works the same way). */
async function setServiceStubLine(coverageId: number, line: string): Promise<StubLineSaveResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in again.' };
  const res = await saveStubLine(supabase as unknown as StubLineWriter, user.id, coverageId, line, (e) =>
    logQueryError('supplierScan.set_stub_line', e, { coverageId }),
  );
  if (res.ok) revalidatePath('/vendor-dashboard/shop');
  return res;
}

async function claim(eventId: string, coverageId: number, raw: string, via: 'qr' | 'nfc' | 'manual'): Promise<ScanAnswer> {
  // 🔎 'manual' (Find by name): `raw` is the picked guest's id, never a QR token — the database checks it is a guest of
  // THIS event exactly as it checks a scanned code. Everything below is the scan's own path.
  const manual = via === 'manual';
  const token = manual ? (UUID_RE.test(raw.trim()) ? raw.trim().toLowerCase() : null) : parseGuestQrPayload(raw);
  if (!token) return manual ? { outcome: 'not_guest' } : { outcome: 'unreadable' };
  if (!Number.isSafeInteger(coverageId) || coverageId <= 0) return { outcome: 'refused', message: scanRefusalWords('') };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { outcome: 'refused', message: 'Please sign in again.' };

  const { data, error } = await supabase.rpc('supplier_scan_claim', {
    p_event_id: eventId,
    p_coverage_id: coverageId,
    p_token: token,
    p_method: manual ? 'supplier_manual' : via === 'nfc' ? 'supplier_nfc' : 'supplier_qr',
  });
  if (error) {
    logQueryError('supplierScan.claim', error, { eventId, coverageId });
    return { outcome: 'refused', message: await scanRefusalFor({ userId: user.id, eventId, coverageId }, error) };
  }
  const a = (data ?? {}) as {
    outcome?: string;
    number?: number | null;
    claimed?: number | null;
    total?: number | null;
    served?: number;
    unique?: number;
    guests?: number;
    of?: number;
  };
  if (a.outcome === 'not_guest') return { outcome: 'not_guest' };
  if (a.outcome === 'no_session') return { outcome: 'no_session' };
  const known = ['claimed', 'already', 'ordered', 'not_ready', 'received', 'served', 'added', 'in_session', 'picked_up', 'no_session'];
  if (!a.outcome || !known.includes(a.outcome)) return { outcome: 'refused', message: scanRefusalWords('') };

  // Host read parity — the guest list's own RLS decides, never this code. The two name columns only: this line on the
  // scanner is a confirmation ("Ana Reyes" / "Ana"), not a guest card.
  // A scanned code is matched to its guest by the server, of this event only; the name is still read as the scanner.
  const matched = manual
    ? token
    : (await createAdminClient().from('guests').select('guest_id').eq('event_id', eventId).eq('qr_token', token).maybeSingle()).data?.guest_id;
  const { data: g } = matched
    ? await supabase.from('guests').select(SCAN_NAME_COLUMNS).eq('event_id', eventId).eq('guest_id', matched).maybeSingle()
    : { data: null };
  const row = g as { first_name: string | null; last_name: string | null } | null;
  let name = row ? realGuestName(row.first_name, row.last_name) : null;
  // A pick by name already showed "Ana R." on the supplier's own screen (the scanner keeps it); the first-name lookup
  // is keyed by the QR token, which a pick never has.
  if (!name && !manual) {
    // Every other booked supplier: the first name only, asked for after the claim is recorded.
    const { data: first, error: firstError } = await supabase.rpc('supplier_scan_first_name', {
      p_event_id: eventId,
      p_coverage_id: coverageId,
      p_token: token,
    });
    if (firstError) logQueryError('supplierScan.first_name', firstError, { eventId, coverageId });
    name = typeof first === 'string' ? withoutPlaceholderWord('first', first) || null : null;
  }

  if (a.outcome === 'already') return { outcome: 'already', number: a.number ?? null, name };
  if (a.outcome === 'ordered') return { outcome: 'ordered', number: Number(a.number), name };
  if (a.outcome === 'not_ready') return { outcome: 'not_ready', number: Number(a.number), name };
  if (a.outcome === 'served') return { outcome: 'served', number: Number(a.number), served: Number(a.served ?? 0), unique: Number(a.unique ?? 0), name };
  if (a.outcome === 'added') return { outcome: 'added', number: Number(a.number), guests: Number(a.guests ?? 0), name };
  if (a.outcome === 'in_session') return { outcome: 'in_session', number: Number(a.number), guests: Number(a.guests ?? 0), name };
  if (a.outcome === 'picked_up') return { outcome: 'picked_up', number: Number(a.number), claimed: Number(a.claimed ?? 0), of: Number(a.of ?? 0), name };
  if (a.outcome === 'received') {
    return { outcome: 'received', number: Number(a.number), claimed: Number(a.claimed ?? 0), total: Number(a.total ?? 0), name };
  }
  return { outcome: 'claimed', number: Number(a.number), claimed: Number(a.claimed ?? 0), total: Number(a.total ?? 0), name };
}

/**
 * 🔎 FIND BY NAME — this event's guests the scanner may claim, by first name (fault B2, owner 9 Dec 2026). The database
 * (`supplier_scan_find`, SECURITY DEFINER) runs the claim's own checks and returns guest id + first name + last INITIAL
 * only, at most 10. A coordinator the hosts approved then reads the full name of those rows under their OWN access
 * (the guest list's RLS decides, never this code) — host read parity, exactly as the scan's name line. A failed search
 * is `ok: false` with a reason: the sheet never draws it as "no guests".
 */
async function findGuests(eventId: string, coverageId: number, query: string): Promise<FindGuestsResult> {
  const q = String(query ?? '').replace(/\s+/g, ' ').trim();
  if (q.length < FIND_MIN_CHARS) return { ok: false, error: findRefusalWords('short_query') };
  if (!UUID_RE.test(eventId) || !Number.isSafeInteger(coverageId) || coverageId <= 0) {
    return { ok: false, error: findRefusalWords('not_your_booking') };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in again.' };

  const { data, error } = await supabase.rpc('supplier_scan_find', { p_event_id: eventId, p_coverage_id: coverageId, p_query: q });
  if (error) {
    logQueryError('supplierScan.find', error, { eventId, coverageId });
    return { ok: false, error: await findRefusalFor({ userId: user.id, eventId, coverageId }, error) };
  }
  type Row = { found_guest_id: string; found_first_name: string | null; found_last_initial: string | null };
  // An unnamed +1 seat ("TBA") is nobody to find by name.
  const rows = ((data ?? []) as Row[]).filter((r) => withoutPlaceholderWord('first', r.found_first_name));
  if (rows.length === 0) return { ok: true, guests: [] };

  // Host read parity: whatever full names this person can already read on the guest list. A refused read only means
  // the plain supplier's rule applies — the search itself succeeded.
  const { data: full } = await supabase
    .from('guests')
    .select(SCAN_NAME_COLUMNS)
    .eq('event_id', eventId)
    .in(
      'guest_id',
      rows.map((r) => r.found_guest_id),
    );
  const fullName = new Map(
    ((full ?? []) as { guest_id: string; first_name: string | null; last_name: string | null }[]).map((g) => [
      g.guest_id,
      realGuestName(g.first_name, g.last_name),
    ]),
  );
  return {
    ok: true,
    guests: rows.map((r) => ({
      guestId: r.found_guest_id,
      name: fullName.get(r.found_guest_id) ?? firstNameAndInitial(withoutPlaceholderWord('first', r.found_first_name), r.found_last_initial),
    })),
  };
}

/** The refusal's words for the person signed in here, asked only once something was refused. */
async function refusalOf(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string, coverageId: number, error: { message?: string; code?: string }): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? scanRefusalFor({ userId: user.id, eventId, coverageId }, error) : 'Please sign in again.';
}

/** Ready on one number: its ordered guests go ready and each is told on their Event Hub — the database writes both. */
async function markReady(
  eventId: string,
  coverageId: number,
  number: number,
): Promise<{ ok: true; told: number } | { ok: false; error: string }> {
  if (!Number.isSafeInteger(number) || number <= 0) return { ok: false, error: 'That number could not be found.' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('supplier_scan_ready', { p_event_id: eventId, p_coverage_id: coverageId, p_number: number });
  if (error) {
    logQueryError('supplierScan.ready', error, { eventId, coverageId });
    return { ok: false, error: await refusalOf(supabase, eventId, coverageId, error) };
  }
  return { ok: true, told: Number(data ?? 0) };
}

/** "Your numbers" — counts only (no guest id crosses). null = the read failed. */
async function readNumbers(eventId: string, coverageId: number): Promise<ScanNumberRow[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('supplier_scan_numbers', { p_event_id: eventId, p_coverage_id: coverageId });
  if (error) {
    logQueryError('supplierScan.numbers', error, { eventId, coverageId });
    return null;
  }
  type Row = {
    scan_number: number;
    guests: number;
    ordered: number;
    ready: number;
    received: number;
    first_at: string;
    ready_at: string | null;
    received_at: string | null;
    prints?: number | null;
    open?: boolean;
  };
  return ((data ?? []) as Row[]).map((r) => ({
    number: r.scan_number,
    guests: r.guests,
    ordered: r.ordered,
    ready: r.ready,
    received: r.received,
    firstAt: r.first_at,
    readyAt: r.ready_at,
    receivedAt: r.received_at,
    prints: r.prints ?? null,
    open: r.open === true,
  }));
}

/** New shot: one number, allocated now (an already-open shot is joined, never doubled). */
async function sessionOpen(eventId: string, coverageId: number): Promise<{ ok: true; number: number; guests: number } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('supplier_scan_session_open', { p_event_id: eventId, p_coverage_id: coverageId });
  if (error) {
    logQueryError('supplierScan.session_open', error, { eventId, coverageId });
    return { ok: false, error: await refusalOf(supabase, eventId, coverageId, error) };
  }
  const d = (data ?? {}) as { number?: number; guests?: number };
  return { ok: true, number: Number(d.number), guests: Number(d.guests ?? 0) };
}

/** Done: the shot closes with its prints (null = one per guest); an empty shot is cancelled. */
async function sessionDone(
  eventId: string,
  coverageId: number,
  prints: number | null,
  photos: number,
): Promise<Extract<SupplierScanReply, { op: 'session_done' }>['result']> {
  if (!Number.isSafeInteger(photos) || photos < 0) return { ok: false, error: scanRefusalWords('') };
  if (prints !== null && (!Number.isInteger(prints) || prints < 1 || prints > 99)) return { ok: false, error: scanRefusalWords('bad_prints') };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('supplier_scan_session_done', { p_event_id: eventId, p_coverage_id: coverageId, p_prints: prints, p_photos: Math.min(photos, 999) });
  if (error) {
    logQueryError('supplierScan.session_done', error, { eventId, coverageId });
    return { ok: false, error: await refusalOf(supabase, eventId, coverageId, error) };
  }
  const d = (data ?? {}) as { outcome?: string; number?: number; guests?: number; prints?: number };
  if (d.outcome === 'done') return { ok: true, outcome: 'done', number: Number(d.number), guests: Number(d.guests), prints: Number(d.prints) };
  if (d.outcome === 'cancelled') return { ok: true, outcome: 'cancelled', number: Number(d.number) };
  return { ok: true, outcome: 'none_open' };
}

/** Setnayan takes back one claim recorded in error. The number is not reused — a gap here is a visible correction. */
async function adminRemove(eventId: string, kind: 'scan' | 'souvenir', claimId: string): Promise<{ ok: boolean; error?: string }> {
  const { userId } = await requireAdminAction();
  const admin = createAdminClient();
  // Two named reads, never `.from(<variable>)` — each one is a select the column guard can check.
  const cols = 'claim_id, guest_id, scan_number, vendor_profile_id, coverage_id';
  const { data: gone, error } =
    kind === 'souvenir'
      ? await admin.from('guest_souvenir_claims').delete().eq('claim_id', claimId).eq('event_id', eventId).select(cols)
      : await admin.from('supplier_scan_claims').delete().eq('claim_id', claimId).eq('event_id', eventId).select(cols);
  const table = kind === 'souvenir' ? 'guest_souvenir_claims' : 'supplier_scan_claims';
  if (error) {
    logQueryError('supplierScan.admin_remove', error, { eventId, kind });
    return { ok: false, error: 'Couldn’t remove it just now.' };
  }
  const row = (gone ?? [])[0] as Record<string, unknown> | undefined;
  if (!row) return { ok: false, error: 'That claim was already gone.' };
  const { error: auditError } = await admin.from('admin_audit_log').insert({
    action: 'supplier_scan_claim_remove',
    target_table: table,
    target_id: claimId,
    actor_user_id: userId,
    metadata: { event_id: eventId, ...row },
  });
  if (auditError) console.error('[supplierScan.admin_remove] audit log insert failed', auditError.message);
  // The admin page is opened by either the event's public id or its uuid — revalidate the route, not one address.
  revalidatePath('/admin/events/[eventId]', 'page');
  return { ok: true };
}

/** "Ben" for a +1 named Ben (the stored "+1" stand-in is never read out) — the guest list's own rule. */
function realGuestName(first: string | null, last: string | null): string | null {
  const p = realNameParts(first, last);
  return `${p.first} ${p.last}`.trim() || null;
}

/**
 * ⭐ The guest's answer. WHO is the pass this browser holds for THIS event (`readGuestSession` — the account outranks
 * the pass), never an id from the request.
 *
 * A rating goes through the ONE guest-review writer (`submitGuestReview` → `vendor_guest_review_submit`, owner ruling
 * 2026-11-06: one store, one writer, one "From guests" section) — it is public at once and Setnayan admin can hide it.
 * The writer admits this guest because the shop's scanner marked their item RECEIVED. "Not now" (stars null) is not a
 * review: it is a row in the scanner's own `supplier_scan_review_skips`, so the pop-up never asks about that shop again.
 */
async function guestReview(
  eventId: string,
  vendorProfileId: string,
  stars: number | null,
  line: string | null,
  shownAs: string,
): Promise<{ ok: true; saved: boolean } | { ok: false; error: string }> {
  const session = await readGuestSession({ eventId });
  if (!session || session.event_id !== eventId) return { ok: false, error: 'Open your invitation again to answer.' };
  if (!UUID_RE.test(vendorProfileId)) return { ok: false, error: GUEST_REVIEW_REFUSAL_LINE.supplier_not_on_event };
  const admin = createAdminClient();
  if (stars === null) {
    const { error } = await admin
      .from('supplier_scan_review_skips')
      .upsert({ event_id: eventId, guest_id: session.guest_id, vendor_profile_id: vendorProfileId }, { onConflict: 'event_id,guest_id,vendor_profile_id', ignoreDuplicates: true });
    if (error) {
      logQueryError('supplierScan.guest_review.skip', error, { eventId, vendorProfileId });
      return { ok: false, error: 'Couldn’t save that just now. Try again.' };
    }
    return { ok: true, saved: true };
  }
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { ok: false, error: GUEST_REVIEW_REFUSAL_LINE.bad_stars };
  const words = line?.trim() ? line.trim() : null;
  if (words && words.length > GUEST_REVIEW_LINE_MAX) return { ok: false, error: GUEST_REVIEW_REFUSAL_LINE.line_too_long };
  const res = await submitGuestReview(admin, {
    eventId,
    guestId: session.guest_id,
    vendorProfileId,
    serviceId: null,
    stars,
    line: words,
    captureId: null,
    shownAs: parseShownAs(shownAs),
  });
  if (!res.ok) {
    // Already reviewed (here or through the door's QR) is the answer the guest wanted — the card closes either way.
    if (res.refusal === 'already_reviewed') return { ok: true, saved: false };
    return { ok: false, error: GUEST_REVIEW_REFUSAL_LINE[res.refusal] };
  }
  // The shop page's "From guests" group and the shop's own replies list read the one store.
  revalidatePath('/v/[slug]', 'page');
  revalidatePath('/vendor-dashboard/website');
  return { ok: true, saved: true };
}
