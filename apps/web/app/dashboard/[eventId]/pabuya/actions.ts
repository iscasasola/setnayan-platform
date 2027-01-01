'use server';

import { cleanGiftRegistryUrl, GIFT_REGISTRY_URL_ERROR } from '@/lib/gift-registry';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isEgiftMethodKind } from '@/lib/egift-kinds';
import { pabuyaQrPolicy, parseClientRef } from '@/lib/r2-client-ref';
import { checkPabuyaQrImage } from '@/lib/pabuya-qr-check.server';
import { deleteDisplacedPabuyaQr } from '@/lib/pabuya-qr-object.server';
import { storeRedrawnPabuyaQr } from '@/lib/pabuya-qr-store.server';
import { cleanPabuyaMessage } from '@/lib/pabuya-message';
import { isHubDraftWrite, saveHubDraftPatch } from '@/lib/hub-draft-store';
import { MERGE_BASE_FIELD } from '@/lib/merge-base-field';
import { egiftFieldsThisScreenChanged, type EgiftEditField } from '@/lib/egift-method-merge';
import { wishListWrite, type WishWriteResult } from './wish-items.server';
import { GIFT_READ_OP } from './gift-records.server';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { EGIFT_WORDS_ARE_THE_HOSTS } from '@/lib/egift-methods-words';
import { tellHostsOfWaysToGive } from '@/lib/egift-changed.server';
import { egiftBudgetRefusal, wishListRefusal } from './egift-methods-gate.server';

/**
 * Server actions for the Pabuya e-gift surface (/dashboard/[eventId]/pabuya).
 *
 * Every write goes through the USER-scoped Supabase client, so the
 * event_egift_methods RLS policy (event_egift_methods_host_all) is the
 * authorization boundary — only a couple / accepted moderator / admin of the
 * event can touch its rows. RLS denial surfaces as a Postgres error, which we
 * translate to brand voice rather than leaking a raw string.
 *
 * REMINDER: none of this moves money. These rows are display-only handles the
 * couple owns; guests send directly to those accounts.
 */

const MAX_LABEL = 60;
const MAX_ACCOUNT_NAME = 80;
const MAX_HANDLE = 200;
const MAX_NOTE = 240;

/**
 * `wish`, `shotUrl` and `kept` are the wish list's:
 *   · `wish` (`wish-items.server.ts`) — the row a save kept, so the Studio lays
 *     it over what it drew instead of re-reading the Maker;
 *   · `shotUrl` (`gift-records.server.ts`) — the opened gift's screenshot, on the
 *     one READ that rides this door;
 *   · `kept` — "the record was changed, its wish's mark was not", on a late refusal.
 * Every other caller reads `ok` / `error` exactly as before.
 */
export type EgiftActionResult =
  | { ok: true; wish?: Extract<WishWriteResult, { ok: true }>['wish']; shotUrl?: string | null }
  | { ok: false; error: string; kept?: true };

const GENERIC_WRITE_ERROR =
  'Couldn’t save that. If it keeps happening, reach out from /help.';

/* Distinct from GENERIC_WRITE_ERROR on purpose: nothing failed, the write
   simply matched no row. "Try again" is wrong advice for that — the page the
   couple is looking at is out of date, and reloading is the fix. */
const STALE_ROW_ERROR =
  'That gift method isn’t there any more — reload the page and try again.';

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === 'string' ? v.trim() : '';
}

/** Optional text field → trimmed value capped at `max`, or null when empty. */
function optional(formData: FormData, key: string, max: number): string | null {
  const v = str(formData, key);
  if (v.length === 0) return null;
  return v.slice(0, max);
}

async function requireEventId(formData: FormData): Promise<string> {
  const eventId = str(formData, 'event_id');
  if (eventId.length === 0) {
    // Thrown to the caller's action boundary; surfaces as a generic failure.
    throw new Error('Missing event reference.');
  }
  return eventId;
}

/** Revalidate the dashboard surface + (when the event has a slug) the public page. */
async function revalidateSurfaces(eventId: string): Promise<void> {
  revalidatePath(`/dashboard/${eventId}/pabuya`);
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from('events')
      .select('slug')
      .eq('event_id', eventId)
      .maybeSingle();
    const slug = (data as { slug?: string | null } | null)?.slug ?? null;
    if (slug) {
      revalidatePath(`/${slug}/pabuya`);
      revalidatePath(`/${slug}`);
    }
  } catch {
    // Best-effort: the dashboard revalidate above already ran.
  }
}

/**
 * Create a new e-gift method, or update an existing one when `egift_method_id`
 * is present. New rows land at the end of the list (max sort_order + 1).
 */
export async function saveEgiftMethod(
  formData: FormData,
): Promise<EgiftActionResult> {
  const helperRefusal = await limitedHelperRefusal(formData.get('event_id'), null);
  if (helperRefusal) return { ok: false, error: helperRefusal };
  let eventId: string;
  try {
    eventId = await requireEventId(formData);
  } catch {
    return { ok: false, error: 'Missing event reference. Please refresh.' };
  }

  /* 🎁 THE WISH LIST RIDES THIS ONE DOOR (owner 2026-10-08, E-Gifts › Wish list).
     A form that carries `wish_op` (save · delete · move · got) is a write to
     `event_wish_items`, done by `wish-items.server.ts` — a plain server module,
     not four more exported actions: each export here is a Vercel route and the
     ceiling is near (`scripts/lint-server-action-budget.mjs`). Same shape as
     `saveCustomSection`'s six intents. A form WITHOUT the field is a way to
     give, exactly as before. Live, like every write on this page. */
  if (formData.has('wish_op')) {
    // Opening a gift's picture is a read; every other step changes the list.
    const wishRefusal = formData.get('wish_op') === GIFT_READ_OP ? null : await wishListRefusal(eventId);
    if (wishRefusal) return { ok: false, error: wishRefusal };
    const wish = await wishListWrite(eventId, formData);
    /* ⚡ THE GUESTS' PAGES ARE REFRESHED AFTER THE ANSWER IS SENT (`after`), never
       before it (owner rule 2026-10-08: a press costs one request and never
       re-renders the page). `revalidatePath` called INSIDE an action marks the
       action's own route as revalidated, and Next then renders that whole route
       into the action's response (`skipFlight: !pathWasRevalidated`) — here the
       whole Maker, every read of it, for one wish or one corrected amount. Run
       after the response, the same guest paths are invalidated and nothing is
       rendered: the screen already shows the change, and lays the answer over it.
       A gift change that was KEPT but late-refused (`kept`) refreshes them too.
       The one READ that rides this door (`gift-shot`) changed nothing: it
       refreshes nothing. */
    const changed = wish.ok || ('kept' in wish && wish.kept === true);
    if (changed && formData.get('wish_op') !== GIFT_READ_OP) after(() => revalidateSurfaces(eventId));
    return wish;
  }

  const budgetRefusal = await egiftBudgetRefusal(eventId);
  if (budgetRefusal) return { ok: false, error: budgetRefusal };

  const methodKind = str(formData, 'method_kind');
  if (!isEgiftMethodKind(methodKind)) {
    return { ok: false, error: 'Please choose a valid payment method.' };
  }

  const label = str(formData, 'label').slice(0, MAX_LABEL);
  if (label.length === 0) {
    return { ok: false, error: 'Please give this a short label (e.g. “GCash”).' };
  }

  const accountName = optional(formData, 'account_name', MAX_ACCOUNT_NAME);
  const handle = optional(formData, 'handle', MAX_HANDLE);
  const note = optional(formData, 'note', MAX_NOTE);

  // The QR ref comes from <FileUpload> as an `r2://bucket/key` string.
  //
  // SEC-1: the old check was `startsWith('r2://')` only, which accepted ANY
  // bucket and ANY key. The stored ref is presigned later by lib/egift.ts for
  // the couple's guests, so a foreign key parked here would be signed for third
  // parties. Pin it to this event's own `events/{eventId}/pabuya/` upload
  // prefix in the public media bucket.
  const qrRaw = str(formData, 'qr_r2_key');
  let qrR2Key = parseClientRef(qrRaw, pabuyaQrPolicy(eventId)) ? qrRaw : null;

  // Require at least one actionable detail — a bare label helps no guest.
  if (!handle && !qrR2Key) {
    return {
      ok: false,
      error: 'Add a number/link or upload a QR code so guests know where to send.',
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const editingId = str(formData, 'egift_method_id');
  /* 👥 TWO HOSTS NEVER OVERWRITE EACH OTHER (owner 2026-10-18, round 3): an edit that says what it started from
     (`MERGE_BASE_FIELD`) writes only the fields it changed — a form opened before the other host fixed the number never
     puts the old number back (`lib/egift-method-merge.ts`). `null` = no base: every field, as before. */
  const onlyChanged =
    editingId.length > 0
      ? egiftFieldsThisScreenChanged(formData.get(MERGE_BASE_FIELD), { method_kind: methodKind, label, account_name: accountName, handle, qr_r2_key: qrRaw, note })
      : null;
  const writesQr = onlyChanged === null || onlyChanged.has('qr_r2_key');

  // Grandfather clause: the edit form echoes the method's CURRENT qr ref back,
  // so a row written before this policy existed must still be re-savable.
  // Echoing a ref we already serve introduces nothing new; a ref that is
  // neither policy-conforming nor the stored one is refused.
  if (qrRaw.length > 0 && !qrR2Key) {
    let grandfathered = false;
    if (editingId.length > 0) {
      const { data: existing } = await supabase
        .from('event_egift_methods')
        .select('qr_r2_key')
        .eq('egift_method_id', editingId)
        .eq('event_id', eventId)
        .maybeSingle();
      grandfathered =
        (existing as { qr_r2_key?: string | null } | null)?.qr_r2_key === qrRaw;
    }
    if (!grandfathered) {
      return {
        ok: false,
        error: 'That QR image reference isn’t valid — re-upload and try again.',
      };
    }
    qrR2Key = qrRaw;
  }

  /*
    Is this image actually a payment QR? (2026-09-16)

    Until now any image could be saved as a gift QR — no decode, no QR Ph check
    — so an unusable upload would first be discovered by a guest at the
    reception. The upload is the last moment anybody can still fix it.

    ⚠ An earlier version of this comment cited the owner's own `IMG_4424.jpg` as
    the failing example. That was wrong: it is a valid QR Ph code. Corrected
    2026-09-17; see lib/pabuya-qr-verdict.ts.

    ⚠ ONLY A NEWLY ATTACHED OR CHANGED IMAGE IS CHECKED, and that is
    load-bearing rather than an optimisation. Checking on every save would trap
    every row that already holds a bad image: the couple could no longer fix the
    LABEL or the ACCOUNT NUMBER on that method without first producing a valid
    QR — and the account number is the part a guest can actually use. A rule
    that blocks the repair of the thing it is complaining about is worse than
    the thing. It also spares an R2 fetch on every unrelated edit.

    The verdict itself (which rails are held to QR Ph, and what each outcome
    means) lives in the pure lib/pabuya-qr-verdict.ts; this call site only
    decides WHEN to ask.
  */
  /* The key this row pointed at BEFORE this save, read once.
     Two consumers, and it must be in scope for both:
       · the QR Ph check below, which only runs on a CHANGED image;
       · the displaced-object delete after the write.
     ⚠ It is read for every edit, not only when a new image is attached —
     otherwise a couple REMOVING their QR (qrR2Key === null) would never have
     the abandoned object deleted, which is the case most likely to matter:
     they are retiring that account. */
  let previousRef: string | null = null;
  if (editingId.length > 0) {
    const { data: prior } = await supabase
      .from('event_egift_methods')
      .select('qr_r2_key')
      .eq('egift_method_id', editingId)
      .eq('event_id', eventId)
      .maybeSingle();
    previousRef =
      (prior as { qr_r2_key?: string | null } | null)?.qr_r2_key ?? null;
  }

  /* The couple's OWN uploaded file, before any redraw. Kept so it can be
     retired once the row points at the redrawn copy instead. */
  let rawUploadRef: string | null = null;

  if (qrR2Key && writesQr) {
    if (qrR2Key !== previousRef) {
      const inspection = await checkPabuyaQrImage({
        kind: methodKind,
        r2Ref: qrR2Key,
      });
      if (!inspection.verdict.ok) return inspection.verdict;

      /*
        ── WE REDRAW THE CODE (2026-09-17) ───────────────────────────────────
        A couple uploads what their banking app gives them: a screenshot wrapped
        in the bank's logo, their name, a masked account number and a footnote,
        sometimes photographed off a second screen. Measured: a 1194×1565 JPEG
        whose actual code was about a third of the frame, so the card's QR slot
        held ~25px of real modules. Unscannable, through no fault of theirs.

        🔑 THE PAYLOAD IS THE VALUABLE PART. The check above already decoded and
        validated it, so we hold the couple's payment instruction — merchant id,
        BIC, account, currency, CRC. Everything else in their screenshot is
        packaging. We redraw from that payload and store THAT.

        ⚠ Nothing is invented: this re-encodes an instruction the couple proved
        they hold by uploading it. And the redraw is decoded again and compared
        byte for byte before use — a mismatch keeps their original, because an
        image that merely looks like a QR is not evidence it says the same thing.
      */
      const redrawn = await storeRedrawnPabuyaQr({
        payload: inspection.payload,
        eventId,
      });
      if (redrawn) {
        rawUploadRef = qrR2Key;
        qrR2Key = redrawn;
      }
    }
  }

  if (editingId.length > 0) {
    /* 🔑 A ZERO-ROW WRITE IS SUCCESS-SHAPED. PostgREST returns no error when a
       filter matches nothing — RLS narrowing the row out, a stale id, a row
       another tab deleted — so `!error` alone renders "saved" over a write that
       changed nothing. `.select()` makes the affected rows come back and the
       count is the proof. Same shape as savePabuyaMessage below. */
    const all = { method_kind: methodKind, label, account_name: accountName, handle, qr_r2_key: qrR2Key, note };
    const fields = onlyChanged === null ? all : Object.fromEntries(Object.entries(all).filter(([k]) => onlyChanged.has(k as EgiftEditField)));
    // 👥 Nothing changed here: nothing is written — the row is only proved to be there (a stale id still says so).
    let updated: unknown[] | null;
    let error: unknown;
    if (Object.keys(fields).length > 0) {
      ({ data: updated, error } = await supabase.from('event_egift_methods').update(fields).eq('egift_method_id', editingId).eq('event_id', eventId).select('egift_method_id'));
    } else {
      ({ data: updated, error } = await supabase.from('event_egift_methods').select('egift_method_id').eq('egift_method_id', editingId).eq('event_id', eventId));
    }
    if (error) return { ok: false, error: GENERIC_WRITE_ERROR };
    if (!updated || updated.length === 0) return { ok: false, error: STALE_ROW_ERROR };
    // 🔔 The other hosts hear of it, after the answer (`lib/egift-changed.server.ts`).
    if (Object.keys(fields).length > 0) after(() => tellHostsOfWaysToGive({ eventId, by: user.id, methodId: editingId }));
    if (!writesQr) {
      // The QR was not this screen's change: the row's image is not this save's to retire.
      await revalidateSurfaces(eventId);
      return { ok: true };
    }
    /* The row now points somewhere else — retire the image it left behind.
       AFTER the write, and only once a row is confirmed to have moved: deleting
       first would destroy a live QR whenever the write then matched nothing.
       `previousRef` was captured before the write; the helper refuses an
       unchanged key and any key that is not this event's own object. */
    await deleteDisplacedPabuyaQr({
      previousKey: previousRef,
      nextKey: qrR2Key,
      eventId,
    });
    /* ⚠ THE REDRAW CREATES A SECOND DISPLACED OBJECT. The couple's own upload is
       superseded by the redrawn copy the row points at, and it is a payment
       identifier like any other — a bank screenshot carrying their name and a
       masked account. Retire it on the same terms. */
    await deleteDisplacedPabuyaQr({
      previousKey: rawUploadRef,
      nextKey: qrR2Key,
      eventId,
    });
  } else {
    // Append at the end: read the current max sort_order for this event.
    const { data: maxRow } = await supabase
      .from('event_egift_methods')
      .select('sort_order')
      .eq('event_id', eventId)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextSort =
      ((maxRow as { sort_order?: number } | null)?.sort_order ?? -1) + 1;

    const { data: inserted, error } = await supabase
      .from('event_egift_methods')
      .insert({
        event_id: eventId,
        method_kind: methodKind,
        label,
        account_name: accountName,
        handle,
        qr_r2_key: qrR2Key,
        note,
        is_enabled: true,
        sort_order: nextSort,
        created_by_user_id: user.id,
      })
      .select('egift_method_id');
    if (error) return { ok: false, error: GENERIC_WRITE_ERROR };
    // An insert refused by RLS WITH CHECK returns no row and no error here.
    if (!inserted || inserted.length === 0) return { ok: false, error: GENERIC_WRITE_ERROR };
    const addedId = (inserted[0] as { egift_method_id: string }).egift_method_id;
    after(() => tellHostsOfWaysToGive({ eventId, by: user.id, methodId: addedId }));
    /* A FIRST upload that was redrawn leaves the couple's own file behind too —
       the insert path displaces an object just as the edit path does. */
    await deleteDisplacedPabuyaQr({
      previousKey: rawUploadRef,
      nextKey: qrR2Key,
      eventId,
    });
  }

  await revalidateSurfaces(eventId);
  return { ok: true };
}

/** Permanently remove an e-gift method. */
export async function deleteEgiftMethod(
  formData: FormData,
): Promise<EgiftActionResult> {
  const helperRefusal = await limitedHelperRefusal(formData.get('event_id'), null);
  if (helperRefusal) return { ok: false, error: helperRefusal };
  let eventId: string;
  try {
    eventId = await requireEventId(formData);
  } catch {
    return { ok: false, error: 'Missing event reference. Please refresh.' };
  }
  const budgetRefusal = await egiftBudgetRefusal(eventId);
  if (budgetRefusal) return { ok: false, error: budgetRefusal };
  const id = str(formData, 'egift_method_id');
  if (id.length === 0) return { ok: false, error: 'Nothing to remove.' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  /* `.select()` returns the DELETED row, which is the only way to learn the key
     after the fact — reading it first would race a concurrent edit and could
     delete an object the row no longer owns. */
  const { data: removed, error } = await supabase
    .from('event_egift_methods')
    .delete()
    .eq('egift_method_id', id)
    .eq('event_id', eventId)
    .select('egift_method_id, qr_r2_key');
  if (error) return { ok: false, error: GENERIC_WRITE_ERROR };
  // 🔑 A delete that removed nothing must not report "removed" — the couple
  // would believe their account details are gone when the row still stands.
  if (!removed || removed.length === 0) return { ok: false, error: STALE_ROW_ERROR };
  after(() => tellHostsOfWaysToGive({ eventId, by: user.id, methodId: id, removed: true }));

  /* 🔑 THE ROW IS NOT THE DETAILS. Until now "Remove" deleted the row and left
     the QR — an image encoding the couple's account number — as a live object.
     `/privacy` promises the opposite in writing. */
  for (const row of removed as { qr_r2_key?: string | null }[]) {
    await deleteDisplacedPabuyaQr({
      previousKey: row.qr_r2_key ?? null,
      nextKey: null,
      eventId,
    });
  }

  await revalidateSurfaces(eventId);
  return { ok: true };
}

/** Show/hide an e-gift method on the public guest surface. */
export async function setEgiftMethodEnabled(
  formData: FormData,
): Promise<EgiftActionResult> {
  const helperRefusal = await limitedHelperRefusal(formData.get('event_id'), null);
  if (helperRefusal) return { ok: false, error: helperRefusal };
  let eventId: string;
  try {
    eventId = await requireEventId(formData);
  } catch {
    return { ok: false, error: 'Missing event reference. Please refresh.' };
  }
  const budgetRefusal = await egiftBudgetRefusal(eventId);
  if (budgetRefusal) return { ok: false, error: budgetRefusal };
  const id = str(formData, 'egift_method_id');
  if (id.length === 0) return { ok: false, error: 'Nothing to update.' };
  const enabled = str(formData, 'is_enabled') === 'true';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: toggled, error } = await supabase
    .from('event_egift_methods')
    .update({ is_enabled: enabled })
    .eq('egift_method_id', id)
    .eq('event_id', eventId)
    .select('egift_method_id');
  if (error) return { ok: false, error: GENERIC_WRITE_ERROR };
  // Hiding a destination is how a couple retires an account. A no-op that
  // reports success leaves it live on the guest page.
  if (!toggled || toggled.length === 0) return { ok: false, error: STALE_ROW_ERROR };
  after(() => tellHostsOfWaysToGive({ eventId, by: user.id, methodId: id }));

  await revalidateSurfaces(eventId);
  return { ok: true };
}

/**
 * Move a method one slot up or down by swapping its sort_order with the
 * adjacent neighbour. Two small updates keep the ordering dense + stable.
 */
export async function moveEgiftMethod(
  formData: FormData,
): Promise<EgiftActionResult> {
  const helperRefusal = await limitedHelperRefusal(formData.get('event_id'), null);
  if (helperRefusal) return { ok: false, error: helperRefusal };
  let eventId: string;
  try {
    eventId = await requireEventId(formData);
  } catch {
    return { ok: false, error: 'Missing event reference. Please refresh.' };
  }
  const budgetRefusal = await egiftBudgetRefusal(eventId);
  if (budgetRefusal) return { ok: false, error: budgetRefusal };
  const id = str(formData, 'egift_method_id');
  const direction = str(formData, 'direction');
  if (id.length === 0 || (direction !== 'up' && direction !== 'down')) {
    return { ok: false, error: 'Couldn’t reorder that.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Read the full ordered set for this event (RLS scopes it to the couple's).
  const { data, error: readErr } = await supabase
    .from('event_egift_methods')
    .select('egift_method_id, sort_order')
    .eq('event_id', eventId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (readErr || !data) return { ok: false, error: GENERIC_WRITE_ERROR };

  const rows = data as { egift_method_id: string; sort_order: number }[];
  const idx = rows.findIndex((r) => r.egift_method_id === id);
  if (idx === -1) return { ok: false, error: 'That item is no longer here.' };
  const swapWith = direction === 'up' ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= rows.length) return { ok: true }; // already at edge

  const a = rows[idx]!;
  const b = rows[swapWith]!;
  // Swap their sort_order values.
  const [r1, r2] = await Promise.all([
    supabase
      .from('event_egift_methods')
      .update({ sort_order: b.sort_order })
      .eq('egift_method_id', a.egift_method_id)
      .eq('event_id', eventId)
      .select('egift_method_id'),
    supabase
      .from('event_egift_methods')
      .update({ sort_order: a.sort_order })
      .eq('egift_method_id', b.egift_method_id)
      .eq('event_id', eventId)
      .select('egift_method_id'),
  ]);
  if (r1.error || r2.error) return { ok: false, error: GENERIC_WRITE_ERROR };
  /* ⚠ A HALF-APPLIED SWAP IS THE WORST OUTCOME HERE — two rows would share one
     sort_order and the list order becomes arbitrary. Both halves must have
     moved a row; if either matched nothing, say so rather than showing an
     order that is not the stored one. */
  if (!r1.data?.length || !r2.data?.length) return { ok: false, error: STALE_ROW_ERROR };

  await revalidateSurfaces(eventId);
  return { ok: true };
}

/**
 * SAVE THE COUPLE'S OWN SENTENCE above their e-gift methods.
 *
 * ⚖ Owner 2026-09-15: *"so pick among 5 or create your own."* The templates are
 * starting points in the UI; what is stored is always the couple's TEXT, never
 * a template key — so editing a template after picking it is just editing, and
 * a template's wording can be improved later without silently rewriting a page
 * somebody already published.
 *
 * 🔒 OWNERSHIP IS RLS's JOB, as with every other action in this file: the write
 * goes through the caller's own session client, and `events`' policies decide
 * whether this person may touch this row. There is no second check here to
 * drift out of step with the first.
 *
 * ⚠ EMPTY CLEARS IT — `cleanPabuyaMessage` returns null for whitespace, and null
 * is what makes the public page read exactly as it did before anybody typed
 * anything. Storing `''` would render a blank paragraph above the QR codes,
 * which looks like a layout fault rather than an empty field.
 */
export async function savePabuyaMessage(
  formData: FormData,
): Promise<EgiftActionResult> {
  const helperRefusal = await limitedHelperRefusal(formData.get('event_id'), null);
  if (helperRefusal) return { ok: false, error: helperRefusal };
  let eventId: string;
  try {
    eventId = await requireEventId(formData);
  } catch {
    return { ok: false, error: 'Missing event reference. Please refresh.' };
  }

  /* 🔗 THE REGISTRY LINK rides this same write (owner 2026-10-07, "THE MISSING
     FIELDS ARE APPROVED" — Studio › E-Gifts › "Paste a link to your registry").
     Each field is written only when the form CARRIES it, so the message box
     never clears a link and the link box never clears the message. */
  const patch: { pabuya_message?: string | null; gift_registry_url?: string | null } = {};
  if (formData.has('pabuya_message')) patch.pabuya_message = cleanPabuyaMessage(str(formData, 'pabuya_message'));
  if (formData.has('gift_registry_url')) {
    const link = cleanGiftRegistryUrl(formData.get('gift_registry_url'));
    if (link === undefined) return { ok: false, error: GIFT_REGISTRY_URL_ERROR };
    patch.gift_registry_url = link;
  }
  if (Object.keys(patch).length === 0) return { ok: false, error: 'Nothing to save. Please try again.' };

  /* ⏳ THE THANK-YOU WORDS WAIT FOR APPLY IN THE MAKER (owner 2026-10-08, "draft 1-3"): a Maker
     form (`HubDraftField`) puts `pabuya_message` into the hub DRAFT — guests read it only after ✓
     Apply. The registry link is not this ruling's field and keeps saving live beside it. */
  if (isHubDraftWrite(formData) && 'pabuya_message' in patch) {
    /* The draft table's RLS (hosts of this event) is the fence, as for the live column. */
    try {
      await saveHubDraftPatch(eventId, { events: { pabuya_message: patch.pabuya_message ?? null } });
    } catch {
      return { ok: false, error: 'Could not save your message. Please try again.' };
    }
    delete patch.pabuya_message;
    if (Object.keys(patch).length === 0) return { ok: true };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('events')
    .update(patch)
    .eq('event_id', eventId)
    .select('event_id');

  if (error) {
    return { ok: false, error: 'Could not save your message. Please try again.' };
  }
  /*
    🔑 A ZERO-ROW UPDATE IS SUCCESS-SHAPED. PostgREST returns no error when the
    filter matches nothing — including when RLS refused the row — so without
    counting we would tell a couple their words were saved and show them a page
    that never changed.
  */
  if (!data || data.length === 0) {
    return { ok: false, error: EGIFT_WORDS_ARE_THE_HOSTS };
  }

  await revalidateSurfaces(eventId);
  return { ok: true };
}
