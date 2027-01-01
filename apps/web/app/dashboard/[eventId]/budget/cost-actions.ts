'use server';

// ============================================================================
// recordEventCost / deleteEventCost — the couple writes down money that has
// nobody on the other side of it, and the money that does. (BA7, 2026-09-03.)
//
// One form, one fork, stated by the owner on 2026-09-02:
//   *"if they add a budget it means it is automatically locked. and it will
//    automatically be on the marketplace as well. then they also get a QR Code
//    to add that vendor to the app (already planned before)."*
//
//   · NO SUPPLIER NAMED → one `event_costs` row. Rings, the licence fee, tips,
//     ang pao. No Merkado row and no QR: there is nobody to invite.
//   · SUPPLIER NAMED    → an `event_vendors` row at `contracted` (LOCKED —
//     which IS the Merkado row), the cost as an `event_vendor_line_items` row,
//     anything already handed over as an `event_vendor_payments` row, and a
//     claim QR.
//
// 🔑 RULE 0 — NONE OF THE SUPPLIER HALF IS NEW PLUMBING. The claim link is the
// shipped `/vendor/claim/[token]` route; the token comes from the shipped
// idempotent `ensureAutoShareInvite`; the URL from `buildClaimUrl`; the picture
// from `renderUrlQrSvg` (lib/qr.ts), the same helper the Papic seat-claim and
// Plan-3D join codes already use. This file composes them, and writes none of
// them.
//
// ⚖ AND IT DOES NOT CREATE A SECOND WAY TO SEE THE QR. A row created here has
// `marketplace_vendor_id IS NULL` and `status = 'contracted'`, which is exactly
// the shape the vendor workspace page already renders `ClaimLinkShare` for
// (`const needsInvite = ev.marketplace_vendor_id === null`). So the invite the
// modal hands over stays reachable afterwards through a surface that already
// ships, and this action needs no "show it again" of its own.
// ============================================================================

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { tellIfThePlacesChange } from '@/lib/place-moved.server';
import { manilaTodayISO } from '@/lib/event-board';
import {
  readCostDraft,
  vendorCategoryForCostCategory,
  type CostDraft,
} from '@/lib/event-costs';
import { formatPhp } from '@/lib/php';
import { readExpenseEdit, replacedLine, type ExpenseFigures } from '@/lib/expense-figures';
import { buildClaimUrl, ensureAutoShareInvite } from '@/lib/vendor-invites';
import { renderUrlQrSvg } from '@/lib/qr';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { isTheSameRow, repeatOf, sentRowId } from '@/lib/sent-once';
import { repeatWords, savedAlreadyAs, type Repeat } from '@/lib/sent-once-words';

export type RecordCostResult =
  | {
      ok: true;
      /** Present only when a supplier was named — the two are the same fork. */
      supplier: {
        eventVendorId: string;
        name: string;
        claimUrl: string;
        qrSvg: string;
      } | null;
      /** True when the supplier was locked but the invite could not be minted. */
      inviteUnavailable: boolean;
      /** After an edit: both figures as they stand, so the sheet shows the other host's too. */
      now?: ExpenseFigures;
      /** After an edit: the line for a figure another screen had just changed (`replacedLine`). */
      elsewhere?: string | null;
    }
  | { ok: false; error: string };

export type DeleteCostResult = { ok: true } | { ok: false; error: string };

function revalidate(eventId: string) {
  revalidatePath(`/dashboard/${eventId}/budget`);
  // The Merkado reads the same `event_vendors` rows, and a supplier locked
  // here has to appear there without the couple hunting for a refresh.
  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
}

/**
 * The supplier fork. Creates the LOCKED Merkado row, hangs the cost off it
 * through the existing line-item + payment tables, and mints the claim QR.
 *
 * ⚠ IT DOES NOT FALL BACK TO AN `event_costs` ROW ON FAILURE. Recording the
 * money twice under two different shapes is the one outcome worse than
 * recording it once and saying so: a caller that quietly retried down the
 * other door would double the couple's total. Every failure below returns an
 * error the couple can act on, having written nothing.
 */
async function recordWithSupplier(
  supabase: Awaited<ReturnType<typeof createClient>>,
  args: { eventId: string; userId: string; draft: CostDraft; supplierName: string; sent: FormData },
): Promise<RecordCostResult> {
  const { eventId, userId, draft, supplierName } = args;
  // 🧾 Each row has its own key from this sheet, so a repeat finds the rows there and writes only what is missing.
  const keyOf = (kind: 'expense_supplier' | 'expense_line' | 'expense_payment') => sentRowId({ kind, userId, place: eventId, form: args.sent });
  const supplierId = keyOf('expense_supplier');
  const lineId = keyOf('expense_line');
  const paidId = keyOf('expense_payment');

  await tellIfThePlacesChange(eventId, vendorCategoryForCostCategory(draft.planGroupId));
  const { data: vendorRow, error: vendorErr } = await supabase
    .from('event_vendors')
    .insert({
      ...(supplierId ? { vendor_id: supplierId } : {}),
      event_id: eventId,
      vendor_name: supplierName,
      category: vendorCategoryForCostCategory(draft.planGroupId),
      // 🔒 LOCKED ON ARRIVAL — the owner's ruling. `contracted` is the first
      // rung of CONFIRMED_VENDOR_STATUSES, so the resolver counts this money
      // as AGREED immediately, which is what "if they add a budget it means it
      // is automatically locked" says.
      status: 'contracted',
      // The category the couple picked. `bucketForVendor` takes it as the
      // money's home because `category` above was stamped FROM this group
      // (`isHomeGroupFor`) — which is how it tells this row from a supplier's
      // "also covers" list, the other writer of this column. A vendor
      // category alone cannot always name its group (`transportation` is in
      // two; five groups list none), which is why it is written at all.
      covers_plan_groups: [draft.planGroupId],
      // The host typed this themselves — same stamp `attachManualVendorToCategory`
      // uses, so the auto-cascade chip does not fire on a row nobody cascaded.
      source: 'host_manual',
      notes: draft.note,
    })
    .select('vendor_id')
    .single();

  const again = Boolean(supplierId) && isTheSameRow(vendorErr, 'event_vendors');
  if (again) {
    const { data: first } = await supabase.from('event_vendors').select('event_id, vendor_name').eq('vendor_id', supplierId!).maybeSingle();
    if (!first || first.event_id !== eventId) return repeatAnswer(eventId, { state: 'unread' });
    if (first.vendor_name !== supplierName) return { ok: false, error: savedAlreadyAs(first.vendor_name) };
  } else if (vendorErr || !vendorRow) {
    return {
      ok: false,
      error: vendorErr?.message ?? 'Could not save that supplier. Please try again.',
    };
  }
  const eventVendorId = again ? supplierId! : (vendorRow!.vendor_id as string);

  const { error: lineErr } = await supabase.from('event_vendor_line_items').insert({
    ...(lineId ? { line_item_id: lineId } : {}),
    event_id: eventId,
    vendor_id: eventVendorId,
    label: draft.label,
    amount_php: draft.amountPhp,
    due_date: draft.dueDate,
  });
  if (lineId && isTheSameRow(lineErr, 'event_vendor_line_items')) {
    const { data: first } = await supabase.from('event_vendor_line_items').select('vendor_id, label, amount_php, due_date').eq('line_item_id', lineId).maybeSingle();
    const repeat = repeatOf(first, (r) => r.vendor_id === eventVendorId, { label: draft.label, amount_php: draft.amountPhp }, { due_date: draft.dueDate }, (r) => ({ amountPhp: Number(r.amount_php), how: r.label }));
    if (repeat.state !== 'same') return repeatAnswer(eventId, repeat);
  } else if (lineErr) {
    // The vendor row is already in; leaving it with no cost on it would show
    // the couple a supplier they never chose to add on its own. Roll it back.
    // Only a supplier THIS press made: a repeat leaves the one that was there.
    if (!again) await supabase.from('event_vendors').delete().eq('vendor_id', eventVendorId);
    return { ok: false, error: lineErr.message };
  }

  if (draft.paidPhp > 0) {
    // The itemized log, not `deposit_paid_php` — the resolver prefers the log
    // whenever it exists and treats the legacy field as a non-additive
    // fallback, so writing the log is the one that cannot double-count.
    const { error: payErr } = await supabase.from('event_vendor_payments').insert({
      ...(paidId ? { payment_id: paidId } : {}),
      event_id: eventId,
      vendor_id: eventVendorId,
      amount_php: draft.paidPhp,
      paid_at: manilaTodayISO(), // Manila's day, not the server's
      method: 'Recorded on the budget page',
    });
    if (paidId && isTheSameRow(payErr, 'event_vendor_payments')) {
      const { data: first } = await supabase.from('event_vendor_payments').select('vendor_id, amount_php').eq('payment_id', paidId).maybeSingle();
      const repeat = repeatOf(first, (r) => r.vendor_id === eventVendorId, { amount_php: draft.paidPhp }, {}, (r) => ({ amountPhp: Number(r.amount_php), how: 'paid' }));
      if (repeat.state !== 'same') return repeatAnswer(eventId, repeat);
    } else if (payErr) {
      // Do NOT roll back here. The cost is recorded and correct; only the
      // "already paid" half failed. Saying so leaves the couple one field to
      // fix, where a rollback would throw away work they just did.
      return {
        ok: false,
        error:
          `Saved ${draft.label} against ${supplierName}, but could not record the ` +
          `₱${draft.paidPhp.toLocaleString('en-PH')} already paid — log it on ` +
          `their card below.`,
      };
    }
  }

  // The invite. `ensureAutoShareInvite` is idempotent (a partial unique index
  // enforces one live auto-share row per booking), so a couple who submits
  // twice gets the same token rather than two.
  //
  // 🔑 THE GATE IS `marketplace_vendor_id IS NULL`, WHICH THIS ROW IS BY
  // CONSTRUCTION. That is the SUBSTANTIVE condition and the one the workspace
  // page — the shipped surface that actually renders this link — uses on its
  // own. `createManualVendorInvite` additionally demands `manual_vendor_id IS
  // NOT NULL`; that half is not copied here, because a supplier the couple
  // named with nothing but a name has no `event_manual_vendors` contact card
  // (that table requires a contact person AND a number, both NOT NULL) and
  // still plainly deserves an invite.
  let supplier: { eventVendorId: string; name: string; claimUrl: string; qrSvg: string } | null =
    null;
  let inviteUnavailable = false;
  try {
    const invite = await ensureAutoShareInvite(supabase, {
      eventVendorId,
      invitedByUserId: userId,
      businessName: supplierName,
      serviceCategory: vendorCategoryForCostCategory(draft.planGroupId),
    });
    if (invite) {
      const claimUrl = buildClaimUrl(invite.claim_token);
      supplier = {
        eventVendorId,
        name: supplierName,
        claimUrl,
        qrSvg: await renderUrlQrSvg(claimUrl, 220),
      };
    } else {
      inviteUnavailable = true;
    }
  } catch {
    // The money is saved and the supplier is locked. An invite that could not
    // be minted is a missing QR, not a lost cost — and the workspace page
    // offers a "Create link" action for exactly this state, so the couple is
    // not stuck. Reported rather than swallowed: `inviteUnavailable` reaches
    // the render, because a log line never changed a pixel.
    inviteUnavailable = true;
  }

  revalidate(eventId);
  return { ok: true, supplier, inviteUnavailable };
}

/**
 * Record one cost. `supplier_name` blank → the supplier-less door.
 */
/**
 * Budget B2 (2026-10-08) · EDIT a recorded cost's two figures — what it cost and
 * what has been paid so far. The expense sheet has no Save button; it posts
 * here as the couple types.
 *
 * NOT its own exported action, on purpose: every exported `'use server'`
 * function is a route against Vercel's ceiling (`lint-server-action-budget`),
 * so the edit rides `recordEventCost` on a `cost_id` field — present = edit this
 * row, absent = record a new one. Same parser for the two amounts as the insert.
 *
 * 🛑 AN UPDATE THAT MATCHES NO ROW IS A FAILURE, AND POSTGREST DOES NOT SAY SO.
 * An RLS refusal or a row deleted in another tab resolves with `error: null`
 * and zero rows changed. So the write asks for the row back and treats "none"
 * as refused — otherwise the sheet would print "Saved." over a figure that
 * never moved.
 */
async function updateRecordedCost(
  eventId: string,
  costId: string,
  formData: FormData,
): Promise<RecordCostResult> {
  const edit = readExpenseEdit(formData);
  if (!edit.ok) return { ok: false, error: edit.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in.' };

  /* 🔀 Only the figure that was typed in is written (`lib/expense-figures.ts`). It is written over what stands NOW, so a
     change by the other host in the same moment is seen and said, never replaced without a word. */
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: row, error: readErr } = await supabase
      .from('event_costs')
      .select('amount_php, paid_php')
      .eq('cost_id', costId)
      .eq('event_id', eventId)
      .maybeSingle();
    if (readErr) return { ok: false, error: readErr.message };
    if (!row) return { ok: false, error: 'That expense could not be changed. Refresh and try again.' };
    const stood = row as { amount_php: number | string; paid_php: number | string };

    let write = supabase
      .from('event_costs')
      // No trigger maintains `updated_at` on this table; the edit stamps it.
      .update({ ...edit.write, updated_at: new Date().toISOString() })
      .eq('cost_id', costId)
      .eq('event_id', eventId);
    if (edit.write.amount_php !== undefined) write = write.eq('amount_php', stood.amount_php);
    if (edit.write.paid_php !== undefined) write = write.eq('paid_php', stood.paid_php);
    const { data: changed, error } = await write.select('amount_php, paid_php');
    if (error) return { ok: false, error: error.message };
    const now = (changed ?? [])[0] as { amount_php: number | string; paid_php: number | string } | undefined;
    if (!now) continue; // it moved in this very moment, or it may not be written: the next read says which

    revalidate(eventId);
    return {
      ok: true,
      supplier: null,
      inviteUnavailable: false,
      now: { amountPhp: Number(now.amount_php), paidPhp: Number(now.paid_php) },
      elsewhere: replacedLine(edit, { amountPhp: Number(stood.amount_php), paidPhp: Number(stood.paid_php) }),
    };
  }
  return { ok: false, error: 'That expense could not be changed. Refresh and try again.' };
}

/** What a repeated expense sheet answers. */
function repeatAnswer(eventId: string, r: Repeat): RecordCostResult {
  revalidate(eventId);
  const words = repeatWords(r);
  return words ? { ok: false, error: words } : { ok: true, supplier: null, inviteUnavailable: false };
}

export async function recordEventCost(formData: FormData): Promise<RecordCostResult> {
  const helperRefusal = await limitedHelperRefusal(formData.get('event_id'), 'budget');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    return { ok: false, error: 'Missing event reference. Please refresh and try again.' };
  }

  // A `cost_id` means "change this one" — see `updateRecordedCost`.
  const costId = formData.get('cost_id');
  if (typeof costId === 'string' && costId.length > 0) {
    return updateRecordedCost(eventId, costId, formData);
  }

  const parsed = readCostDraft({
    planGroupId: formData.get('plan_group_id'),
    label: formData.get('label'),
    amountPhp: formData.get('amount_php'),
    paidPhp: formData.get('paid_php'),
    dueDate: formData.get('due_date'),
    note: formData.get('note'),
    supplierName: formData.get('supplier_name'),
  });
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const draft = parsed.draft;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in.' };

  if (draft.supplierName) {
    return recordWithSupplier(supabase, {
      eventId,
      userId: user.id,
      sent: formData,
      draft,
      supplierName: draft.supplierName,
    });
  }

  // No supplier. One row, and RLS is the authorization — `event_costs`'
  // couple-write policy admits only `current_couple_event_ids()`, so a forged
  // event_id is refused by the database rather than by a check here that could
  // drift from it.
  const main = { label: draft.label, amount_php: draft.amountPhp, paid_php: draft.paidPhp };
  const rest = { plan_group_id: draft.planGroupId, due_date: draft.dueDate, note: draft.note };
  const newCostId = sentRowId({ kind: 'expense', userId: user.id, place: eventId, form: formData });
  const { error } = await supabase.from('event_costs').insert({
    ...(newCostId ? { cost_id: newCostId } : {}),
    event_id: eventId,
    ...main,
    ...rest,
    created_by_user_id: user.id,
  });
  // 🧾 The same sheet a second time (`lib/sent-once.ts`): nothing was written.
  if (newCostId && isTheSameRow(error, 'event_costs')) {
    const { data: first } = await supabase
      .from('event_costs')
      .select('event_id, label, amount_php, paid_php, plan_group_id, due_date, note')
      .eq('cost_id', newCostId)
      .maybeSingle();
    return repeatAnswer(
      eventId,
      repeatOf(first, (r) => r.event_id === eventId, main, rest, (r) => ({ amountPhp: Number(r.amount_php), how: `${r.label} · ${formatPhp(Number(r.paid_php))} paid` })),
    );
  }
  if (error) return { ok: false, error: error.message };

  revalidate(eventId);
  return { ok: true, supplier: null, inviteUnavailable: false };
}

export async function deleteEventCost(formData: FormData): Promise<DeleteCostResult> {
  const helperRefusal = await limitedHelperRefusal(formData.get('event_id'), 'budget');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  const eventId = formData.get('event_id');
  const costId = formData.get('cost_id');
  if (typeof eventId !== 'string' || typeof costId !== 'string') {
    return { ok: false, error: 'Missing input. Please refresh and try again.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in.' };

  const { error } = await supabase
    .from('event_costs')
    .delete()
    .eq('cost_id', costId)
    .eq('event_id', eventId);
  if (error) return { ok: false, error: error.message };

  revalidate(eventId);
  return { ok: true };
}
