'use server';

import { randomUUID } from 'node:crypto';
import { logQueryError } from '@/lib/supabase/error-detect';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { applyReconcileForEvent } from '@/lib/seating-reconcile';
import { syncExtraSeats } from '@/lib/extra-seats-sync';
import { eventHasSides } from '@/lib/guest-side-question';
import { resolveRoleSetForEvent } from '@/lib/event-type-profile';
import { loadRoleNames } from '@/lib/role-names.server';
import {
  importSizeRefusal,
  isExcelWorkbook,
  looksLikeSpreadsheetPackage,
  planGuestImport,
  readGuestFile,
  type ImportPlan,
} from '@/lib/guest-import-file';
import { limitedHelperRefusal, refuseLimitedHelper } from '@/lib/host-gate';
import { readGuestsToMatch, type GuestRead } from '@/lib/guest-import-read';
import { keepImportedNotes } from '@/lib/guest-private-note.server';
import { guestImportGate } from '@/lib/guest-import-gate.server';
import {
  arrivingKey,
  fileHasTableColumn,
  planSeatChanges,
  seatRowsFromImport,
  tableColumnTakesEverybodyOff,
  writeSeatMoves,
  type SeatChange,
  type SeatFileRow,
  type SeatPerson,
  type SeatProblem,
} from '@/lib/guest-import-seats';
import { readSeatWorld, seatPlanEditorNow, seatWaitWords } from '@/lib/guest-import-seats.server';
import { isSeatLockedRefusal } from '@/lib/seat-list-drop';
// 🪑 The seat plan's OWN shipped writes — the import never writes a seat row itself (no second seat writer).
import { assignGroup, unassignGuest } from '@/app/dashboard/[eventId]/seating/actions';
// 🔁 Two guests who trade full tables go through the seat plan's one-transaction swap (`writeSeatMoves`).
import { swapSeats } from '@/app/dashboard/[eventId]/seating/actions';

/**
 * 🪑 The seat part of the preview — the Table column (owner 14 Dec 2026: the host's own list is the template, tables
 * included; `lib/guest-import-seats.ts`):
 *   none   — the file has no Table column: no seat changes;
 *   unread — the seat plan could not be read, so the column was NOT checked (never "no changes");
 *   blank  — every Table cell is empty while guests are seated: no seat changes, and the preview says so;
 *   ready  — the changes and the per-row problems; `wait` = the seat plan is being edited, so the seat part waits.
 */
export type GuestImportSeats =
  | { stage: 'none' }
  | { stage: 'unread' }
  | { stage: 'blank' }
  | { stage: 'ready'; changes: SeatChange[]; problems: SeatProblem[]; wait: string | null };

/**
 * What the import page shows between the two clicks. `rows` is the whole
 * preview (one per row of the file); `csv` is the file's text, carried back
 * on "Add" so the server re-reads it — the preview is never trusted as input.
 */
export type GuestImportState =
  | { stage: 'idle' }
  | { stage: 'error'; message: string }
  | {
      stage: 'preview';
      fileName: string;
      csv: string;
      rows: ImportPlan['rows'];
      counts: ImportPlan['counts'];
      seats: GuestImportSeats;
    };

const seatPeople = (rows: readonly GuestRead[]): SeatPerson[] =>
  rows.map((g) => ({
    guest_id: g.guest_id,
    name: [g.first_name, g.last_name].filter(Boolean).join(' '),
    rsvp_status: g.rsvp_status,
    passed_away: g.passed_away,
    plus_one_of_guest_id: g.plus_one_of_guest_id ?? null,
    entry_source: g.entry_source,
  }));

const MAX_FILE_BYTES = 1_000_000;

async function planFor(eventId: string, csv: string) {
  const rows = readGuestFile(csv);
  if (rows.length === 0) return { error: 'We could not find any names in that file. Is the first row the column titles?' } as const;
  // 📏 Too many rows to read at all — said before anything is read. What the run would WRITE is asked below, with the plan.
  const tooBig = importSizeRefusal({ rows: rows.length });
  if (tooBig) return { error: tooBig } as const;
  const supabase = await createClient();
  const guests = await readGuestsToMatch(supabase, eventId, 'ImportGuests.list');
  // 🔒 A refused read must not look like an empty list: matching against
  // "nobody" would turn every update into a duplicate. Nor must one that stopped part of the way.
  if (!guests) return { error: 'We could not read your guest list just now. Try again in a moment.' } as const;
  const withTables = fileHasTableColumn(rows);
  const [roleSet, roleNames, world] = await Promise.all([
    resolveRoleSetForEvent(eventId),
    loadRoleNames(supabase, eventId, 'importGuestsCsv'),
    withTables ? readSeatWorld(supabase, eventId, seatPeople(guests)) : Promise.resolve(null),
  ]);
  const plan = planGuestImport(rows, {
    offeredRoles: roleSet.offeredRoles,
    singletonRoles: roleSet.singletonRoles,
    hasSides: eventHasSides(roleSet),
    existing: guests,
    roleNames,
  });
  const seatRows = withTables ? seatRowsFromImport(rows, plan) : [];
  // 🪑 A file with no Table column moves no seat; an unread seat plan is said, never planned as empty.
  const seats: GuestImportSeats = !withTables
    ? { stage: 'none' }
    : !world
      ? { stage: 'unread' }
      : tableColumnTakesEverybodyOff(rows, world)
        ? { stage: 'blank' }
        : { stage: 'ready', ...planSeatChanges(seatRows, world), wait: null };
  // 📏 One run writes at most 200 guests and 200 seats (`importSizeRefusal`); a row that changes nothing is not counted,
  // so the event's own downloaded list uploads whole however long it is.
  const tooMuch = importSizeRefusal({
    rows: rows.length,
    toWrite: plan.counts.new + plan.counts.changed,
    seatChanges: seats.stage === 'ready' ? seats.changes.length : 0,
  });
  if (tooMuch) return { error: tooMuch } as const;
  return { plan, supabase, seats, seatRows } as const;
}

/** How a seat part that did not run ended — said on the guest list after Add (`seat_wait`). */
type SeatWait = 'me' | 'other' | 'denied' | 'unread';

/**
 * 🪑 THE SEAT PART OF AN ADD. Runs after the guest part (so a new guest has an id and their +1 seats exist), under the
 * seat plan's own edit lock, through the seat plan's own writes:
 *
 *   1 · a helper who may not change the seat plan → nothing (their guest-list part still saved);
 *   2 · the lock (`acquire_seating_editor_lock`): FREE (or gone stale) → this upload holds it for the few seconds of its
 *       writes, then lets it go. Held by SOMEONE ELSE → the seat part waits (their changes wait for Done; writing under
 *       them would be lost on their Done or lose theirs). Held by THIS person in another window → it waits too: that
 *       window may hold seat changes not yet saved (seat changes wait for Done, DECISION_LOG 2026-12-10), and this
 *       upload never releases a lock it did not take;
 *   3 · planned AGAIN from a fresh read (the preview is never trusted), each change sent through `unassignGuest` /
 *       `assignGroup` — which ask the lock, the locked seats and the table's room themselves. A unit that does not fit
 *       yet is tried again after the others have moved (a move out of a full table frees its room); what still does
 *       not fit, or turned locked, is counted as left as it was.
 */
async function writeSeatPart(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  seatRows: readonly SeatFileRow[],
): Promise<{ done: number; skipped: number; wait: SeatWait | null }> {
  if (await limitedHelperRefusal(eventId, 'seat_plan')) return { done: 0, skipped: 0, wait: 'denied' };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { done: 0, skipped: 0, wait: 'denied' };
  const label =
    (user.user_metadata?.display_name as string | undefined) ||
    (user.user_metadata?.full_name as string | undefined) ||
    user.email?.split('@')[0] ||
    'Someone';
  // Their own lock is answered "refreshed" however old it is, and that answer makes it live again. So whether a window
  // really still holds it is asked first: a plan closed without Done must not hold the upload back for good.
  const before = await seatPlanEditorNow(supabase, eventId, user.id);
  const { data: held, error: lockErr } = await supabase.rpc('acquire_seating_editor_lock', { p_event_id: eventId, p_label: label });
  const lock = (held ?? null) as { status?: string; lock_id?: string } | null;
  if (lockErr || !lock?.status) {
    logQueryError('ImportGuests.seatLock', lockErr ?? { message: 'no lock answer' }, { eventId }, 'graceful_degrade');
    return { done: 0, skipped: 0, wait: 'unread' };
  }
  if (lock.status === 'held_by_other') return { done: 0, skipped: 0, wait: 'other' };
  if (lock.status === 'refreshed' && before.who !== 'free') return { done: 0, skipped: 0, wait: 'me' };
  if (!['acquired', 'took_over', 'refreshed'].includes(lock.status) || !lock.lock_id) return { done: 0, skipped: 0, wait: 'denied' };
  const lockId = lock.lock_id;
  try {
    const guests = await readGuestsToMatch(supabase, eventId, 'ImportGuests.seatGuests');
    if (!guests) return { done: 0, skipped: 0, wait: 'unread' };
    const world = await readSeatWorld(supabase, eventId, seatPeople(guests));
    if (!world) return { done: 0, skipped: 0, wait: 'unread' };
    // A row that was new in the preview is a guest now: found by the one name the file gave them.
    const byKey = new Map<string, string[]>();
    for (const g of guests) {
      if (g.plus_one_of_guest_id) continue;
      const k = arrivingKey(g.first_name, g.last_name, g.name_suffix);
      byKey.set(k, [...(byKey.get(k) ?? []), g.guest_id]);
    }
    const rows = seatRows.map((r) => {
      if (r.guestId || !r.arriving) return r;
      const ids = byKey.get(r.arriving.key) ?? [];
      return ids.length === 1 ? { ...r, guestId: ids[0]!, arriving: undefined } : r;
    });
    const plan = planSeatChanges(rows, world);
    let done = 0;
    let skipped = plan.problems.length;
    const form = (fields: Record<string, string>) => {
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('lock_id', lockId);
      for (const [k, v] of Object.entries(fields)) fd.set(k, v);
      return fd;
    };
    for (const c of plan.changes.filter((x) => x.kind === 'unseat' && x.guestId)) {
      try {
        const res = await unassignGuest(form({ guest_id: c.guestId!, also: c.along.join(',') }));
        if (isSeatLockedRefusal(res)) skipped += 1;
        else done += 1;
      } catch (err) {
        skipped += 1;
        logQueryError('ImportGuests.unseat', err, { eventId }, 'graceful_degrade');
      }
    }
    // 🔁 The seats and moves, in the order that works: an open chair first, and two guests who trade full tables through
    // the seat plan's own swap (`writeSeatMoves`). A new guest the file named twice on the list is never guessed.
    const seatedAt = new Map(world.seats.map((s) => [s.guest_id, s.table_id] as const));
    for (const c of plan.changes) if (c.kind === 'unseat' && c.guestId) for (const id of [c.guestId, ...c.along]) seatedAt.delete(id);
    const moves = await writeSeatMoves(
      plan.changes.filter((x) => x.kind !== 'unseat'),
      seatedAt,
      {
        seat: async (c) => {
          const unit = [c.guestId!, ...c.along];
          try {
            const res = await assignGroup(form({ table_id: c.toTableId!, guest_ids: JSON.stringify(unit), units: JSON.stringify([unit]) }));
            return res.seated >= res.requested ? 'done' : res.locked ? 'locked' : 'wait';
          } catch (err) {
            logQueryError('ImportGuests.seat', err, { eventId }, 'graceful_degrade');
            return 'failed';
          }
        },
        swap: async (guestA, guestB) => {
          try {
            // Any answer is a refusal (a locked seat, somebody who has no seat any more): only silence is a swap done.
            return (await swapSeats(form({ guest_a_id: guestA, guest_b_id: guestB }))) === undefined;
          } catch (err) {
            logQueryError('ImportGuests.trade', err, { eventId }, 'graceful_degrade');
            return false;
          }
        },
      },
    );
    done += moves.done;
    skipped += moves.skipped;
    return { done, skipped, wait: null };
  } finally {
    // Only the lock this upload took is let go (never another window's).
    // supabase-error-ignored: a release that fails leaves the lock to go stale in 90 s (server clock) — the seat plan's own backstop; the writes are already done or refused.
    await supabase.rpc('release_seating_editor_lock', { p_lock_id: lockId });
  }
}

/**
 * ONE action, two steps (no new server action — the route budget):
 *   mode=preview (default) — read the uploaded file, return the preview;
 *   mode=add               — re-read the same text, add the new people and
 *                            update the changed ones, then go to the list.
 */
export async function importGuestsCsv(
  eventId: string,
  _prev: GuestImportState,
  formData: FormData,
): Promise<GuestImportState> {
  await refuseLimitedHelper(eventId, 'guest_list');
  const mode = String(formData.get('mode') ?? 'preview');
  if (mode === 'reset') return { stage: 'idle' };
  const notYet = await guestImportGate(eventId);
  if (notYet) return { stage: 'error', message: notYet };

  if (mode !== 'add') {
    const file = formData.get('file');
    if (!(file instanceof File) || file.size === 0) {
      return { stage: 'error', message: 'Choose your guest list file first.' };
    }
    if (file.size > MAX_FILE_BYTES) return { stage: 'error', message: 'That file is too big for a guest list.' };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const head = String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0);
    let text: string;
    if (isExcelWorkbook(file.name, head)) {
      // 📗 The downloaded list is a real Excel workbook (owner 14 Dec 2026): its Guests sheet's VALUES become the same
      // CSV text a "Save as CSV" makes, so the rest is the CSV path unchanged. Loaded only here — exceljs is big.
      try {
        const { readGuestWorkbook } = await import('@/lib/guest-import-workbook');
        text = await readGuestWorkbook(bytes);
      } catch {
        return {
          stage: 'error',
          message:
            'We couldn’t read that Excel file — nothing was added. Save it again as an Excel workbook (.xlsx) or as CSV, and upload that.',
        };
      }
    } else if (looksLikeSpreadsheetPackage(file.name, head)) {
      return {
        stage: 'error',
        message:
          'Save it as Excel (.xlsx) or CSV first, then upload that. Numbers: File › Export To › Excel. Google Sheets: File › Download › Microsoft Excel.',
      };
    } else {
      text = new TextDecoder('utf-8').decode(bytes);
    }
    const res = await planFor(eventId, text);
    if ('error' in res) return { stage: 'error', message: res.error ?? 'Something went wrong.' };
    let seats = res.seats;
    // 🪑 Told BEFORE Add when the seat plan is being edited (the lock itself decides at Add — `writeSeatPart`).
    if (seats.stage === 'ready' && seats.changes.length > 0) {
      const {
        data: { user },
      } = await res.supabase.auth.getUser();
      const editor = user ? await seatPlanEditorNow(res.supabase, eventId, user.id) : ({ who: 'unknown' } as const);
      if (editor.who === 'me' || editor.who === 'other') seats = { ...seats, wait: seatWaitWords(editor) };
    }
    return { stage: 'preview', fileName: file.name, csv: text, rows: res.plan.rows, counts: res.plan.counts, seats };
  }

  const csv = String(formData.get('csv') ?? '');
  const res = await planFor(eventId, csv);
  if ('error' in res) return { stage: 'error', message: res.error ?? 'Something went wrong.' };
  const { plan, supabase, seats, seatRows } = res;

  // Each new guest's id is given here, so what the server keeps beside the row lands on the right person.
  const fresh = plan.rows.flatMap((r) => {
    if (r.status !== 'new' || !r.record) return [];
    const { notes: household, ...record } = r.record;
    return [{ household, row: { ...record, guest_id: randomUUID(), event_id: eventId, photo_consent: true } }];
  });
  const changed = plan.rows.filter((r) => r.status === 'changed' && r.guestId && r.patch);
  // 🪑 A seat change is a change too — a file that only moves tables is worth an Add.
  const seatsAsked = seats.stage === 'ready' && seats.changes.length > 0;
  if (fresh.length === 0 && changed.length === 0 && !seatsAsked) {
    return { stage: 'error', message: 'Nothing to add or change — everyone in the file is already on your list, at the same table.' };
  }

  let householdsMissed = 0;
  const touched: Array<{ guest_id: string; plus_one_count: number | null }> = [];
  const reseat: string[] = [];
  if (fresh.length > 0) {
    const { data: insertedRows, error: insertErr } = await supabase
      .from('guests')
      .insert(fresh.map((r) => r.row))
      .select('guest_id, plus_one_count');
    // A2-D7 (SW-RAWDB): one plain sentence; the database's own words go to the log only.
    if (insertErr) {
      logQueryError('ImportGuests.insert', insertErr, { eventId }, 'graceful_degrade');
      return { stage: 'error', message: 'We couldn’t add them — nothing was saved. Try again in a moment.' };
    }
    touched.push(...((insertedRows ?? []) as typeof touched));
    // The file's household is kept with the guests it has just added, in the hosts' private note.
    householdsMissed = await keepImportedNotes(eventId, fresh.flatMap((r) => (r.household ? [{ guest_id: r.row.guest_id, note: r.household }] : [])));
  }

  let updated = 0;
  let failed = 0;
  for (const r of changed) {
    const { error } = await supabase
      .from('guests')
      .update(r.patch!)
      .eq('guest_id', r.guestId!)
      .eq('event_id', eventId);
    if (error) {
      failed += 1;
      console.error(
        '[supabase-error] app/dashboard/[eventId]/guests/import/actions.ts · from:guests.update (import re-upload patch)',
        error,
        { event_id: eventId, guest_id: r.guestId },
      );
    } else {
      updated += 1;
      if (r.patch!.plus_one_count !== undefined) reseat.push(r.guestId!);
    }
  }

  // Smart seat-plan Phase 5: gap-fill the imported guests into provisional seats.
  // ⚖ "+ will have seats beside the person invited" (owner 2026-09-21): each
  // imported +N gets its N seats; a changed +N re-syncs its seats.
  for (const r of touched) {
    if ((r.plus_one_count ?? 0) > 0) await syncExtraSeats(supabase, eventId, r.guest_id);
  }
  // A changed count re-syncs either way — down to zero frees the seats.
  for (const guestId of reseat) await syncExtraSeats(supabase, eventId, guestId);
  await applyReconcileForEvent(supabase, eventId);

  // 🪑 The seat part, LAST: after the reconcile, so a seat the file emptied stays empty (the gap-fill would seat them
  // again) and a new guest the reconcile placed is moved to the table the file names.
  const seatResult = seatsAsked ? await writeSeatPart(supabase, eventId, seatRows) : null;
  if (seatResult?.wait && fresh.length === 0 && changed.length === 0) {
    // Only seats were asked, and they wait: nothing was saved — said here, on the form, never as a success.
    return { stage: 'error', message: SEAT_WAIT_FORM_WORDS[seatResult.wait] };
  }

  revalidatePath(`/dashboard/${eventId}/guests`);
  if (seatResult && seatResult.done > 0) revalidatePath(`/dashboard/${eventId}/seating`);
  const params = new URLSearchParams({ imported: String(fresh.length) });
  if (updated > 0) params.set('updated', String(updated));
  const skipped = plan.counts.look + failed;
  if (skipped > 0) params.set('skipped', String(skipped));
  if (householdsMissed > 0) params.set('households_missed', String(householdsMissed));
  if (seatResult) {
    if (seatResult.done > 0) params.set('seated', String(seatResult.done));
    if (seatResult.skipped > 0) params.set('seat_skipped', String(seatResult.skipped));
    if (seatResult.wait) params.set('seat_wait', seatResult.wait);
  }
  return redirect(`/dashboard/${eventId}/guests?${params.toString()}`);
}

/** A file that only moved seats, when the seat part could not run — nothing was saved. */
const SEAT_WAIT_FORM_WORDS: Record<SeatWait, string> = {
  me: 'Your seat plan is open for editing in another window, so no seat was changed. Press Done there, then upload the file again.',
  other: 'Someone else is editing the seat plan right now, so no seat was changed. When they press Done, upload the file again.',
  denied: 'You can change the guest list but not the seat plan, so no seat was changed.',
  unread: 'We couldn’t reach your seat plan just now, so no seat was changed. Try again in a moment.',
};
