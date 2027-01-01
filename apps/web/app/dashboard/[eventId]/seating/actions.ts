'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readBookedHall } from '@/lib/booked-hall.server';
import {
  HALL_BAR_BOOTH_TYPE,
  HALL_BAR_LABEL,
  floorBeforeOf,
  floorChangedBy,
  floorFromBefore,
  hallFloorForEvent,
  hallLayoutBack,
  hallTablesForEvent,
  hallToldWords,
  layoutBackWords,
  layoutUndoBlocked,
  parseLayoutBackUndo,
  reseatsBack,
  type LayoutBackAnswer,
  type LayoutBackUndo,
} from '@/lib/seat-plan-engine/hall-to-event';
import { resolveRoleSetForEvent } from '@/lib/event-type-profile';
import { applyReconcileForEvent } from '@/lib/seating-reconcile';
import { isChineseWedding } from '@/lib/chinese-wedding';
import { BOOKED_VENDOR_STATUSES } from '@/lib/vendors';
import { sanitizeReceptionDesign, type ReceptionDesign } from '@/lib/reception-scene';
import { sanitizeDismissedSuggestions } from '@/lib/reception-suggestion-chips';
import { MOODBOARD_STYLE_FAMILIES, type MoodboardStyleFamily } from '@/lib/moodboard-templates';
import { PILOT_DECOR_ZONES, type DecorLayerCatalog } from '@/lib/reception-decor-layers';
import { updateJsonColumn, type JsonColumnClient } from '@/lib/update-json-column';
import { changedFields, mergeFromBase, MERGE_BASE_FIELD, TWO_SCREENS_NOTE } from '@/lib/merge-from-base';
import { clampPlacePct, floorPlanRowFrom, seatPlanSettingsFrom } from '@/lib/floor-plan-row';
import { floorItemsThisScreenChanged } from '@/lib/floor-items-merge';
import { parseBoothsPayload, sizeFieldsOf, type BoothPayload } from '@/lib/floor-booths-payload';
import { SeatingLockError } from './seating-lock-error';
import { floorPlanOrStop, guestsOrStop, keepApartOrStop, membershipsOrStop } from '@/lib/seating-inputs';
import { parseRoleSeating, type RoleSeating } from '@/lib/role-seating';
import {
  autoArrangeNewTableKey,
  autoSeatRoom,
  chainableShapes,
  computeAutoLayout,
  computeAutoSeat,
  fetchAssignments,
  fetchFloorPlan,
  fetchFloorPlanMeasured,
  fetchGroupAdjacency,
  fetchTables,
  metricPoseM,
  parsePriorityOrder,
  recommendTableSet,
  roleTier,
  solveSeatPlan,
  seatRoomPoints,
  tablesToAddForAutoSeat,
  validateChainJointM,
  type AutoSeatCannotFit,
  type AutoSeatGuest,
  type VipPlusOneSeating,
  type PriorityOrder,
  type TableKind,
  guestsStillToSeat,
} from '@/lib/seating';
// 🪑⚙ Tables, chairs, the room box and the wall rule come from the ONE seat-plan engine the supplier's Spaces uses too
// (DECISION_LOG 2026-11-20, "ONE SEAT-PLAN ENGINE FOR THE COUPLE AND THE SUPPLIER").
import {
  TABLE_TYPE_CATALOG,
  effectiveCapacity,
  removedSeatSet,
  roomBoxM,
  shapeHintFor,
  tableGeometry,
  type TableType,
  seatingFloorOf,
  seatingGridLayout,
  joinCapRefusal,
  orderUnitMembers,
  planUnitResize,
  seatCapRefusal,
  storedPoseM,
  unitResizeWalk,
  unitKindOf,
  unitSeats,
  venuePartsFrom,
  FLOOR_BOOTHS_MAX,
  FLOOR_SIGNS_MAX,
  FloorSaveRefused,
  SIGNS_OVER_CAP_WORDS,
  type SerpentineSides,
} from '@/lib/seat-plan-engine';
import { arrangeKeeps, parseRestoreSeats, parseSeatScope, restorableSeats, seatsThatStay, seatsToClear, type RestoreSeat } from '@/lib/seat-plan-scope';
import { refuseLimitedHelper } from '@/lib/host-gate';
import { isGhostBoothCategory } from '@/lib/ghost-booths';
import { clampSeatsOfType, maxSeatsOfType, minSeatsOfType, planSquareResize } from '@/lib/seat-plan-square';
import { checkAutoSeatPlan } from '@/lib/seat-plan-validator';
import { buildArrangePreview, parseArrangePlan, seatPlanBase, type ArrangePreview } from '@/lib/seat-plan-preview';
import { seatsFromOverlay } from '@/lib/seat-plan-pending';
import { seatPlanDryRun } from '@/lib/seat-plan-dry-run';
import { guestDisplayName } from '@/lib/guests';
import { arrangeView, decodePlanId, dryRunView, encodePlanId, stillUnseated, type ArrangeView, type DryRunView } from '@/lib/seat-plan-api';
import { autoDefaultLabel, hostNameClash, isDefaultTableLabel, renameWrites } from '@/lib/table-auto-name';
import { readTableDisplayNames } from '@/lib/table-auto-name.server';
import { isMissingRelationError, logQueryError } from '@/lib/supabase/error-detect';
import { placedByAuto, placedByCouple } from '@/lib/seat-why';
import { SEAT_WRITE_MAX } from '@/lib/seat-check';
import { planSeatAll } from '@/lib/seat-list-drop';
import { SEAT_LOCKED_REFUSAL, declinedWithNoSeat, lockedSeatGuests, tablesHoldLockedSeats, tablesWithLockedSeats, type SeatLockedRefusal } from '@/lib/seat-lock.server';
import { letInFirstRefusal } from '@/lib/let-in-first.server';

function clampPct(v: unknown): number | null {
  if (typeof v !== 'string' || v.length === 0) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, n));
}

// ---------------------------------------------------------------------------
// Exclusive seating-editor lock (PR 2 · owner lock 2026-06-13) — one editor at
// a time per event, co-owners included. Enforcement lives HERE in the
// server-action layer (not RLS): assertSeatingLockHeld() calls the DB guard
// (server-clock 90s cutoff) BEFORE every mutation, so a peer who took over (or
// whose own lock went stale) gets a typed, recoverable error instead of an
// opaque RLS denial. The editor reads this error code to drop to view-only.
// (SeatingLockError lives in its own module — a 'use server' file may only
// export async functions, so the class can't be declared/exported here.)
// ---------------------------------------------------------------------------

// Assert the caller currently holds a LIVE seating lock for the event before a
// mutation runs. lockId is best-effort threaded from the client (the active
// lock the editor acquired); when present it pins the assert so a silent peer
// takeover is also caught. A missing/empty lockId still asserts the caller
// holds *some* live lock on the event. Throws SeatingLockError on failure.
async function assertSeatingLockHeld(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  lockId: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('assert_seating_lock_held', {
    p_event_id: eventId,
    p_lock_id: lockId && lockId.length > 0 ? lockId : null,
  });
  if (error) throw new SeatingLockError();
}

// Pull the optional lock_id the editor stamps onto every gated FormData.
function lockIdFrom(formData: FormData): string | null {
  const v = formData.get('lock_id');
  return typeof v === 'string' && v.length > 0 ? v : null;
}

// Best-effort heartbeat after a successful mutation — keeps the holder's lock
// warm without a separate round-trip. NEVER throws: a 'lost' result (peer took
// over) is handled by the next assert / the client heartbeat, not here.
async function refreshSeatingLock(
  supabase: Awaited<ReturnType<typeof createClient>>,
  lockId: string | null,
): Promise<void> {
  if (!lockId) return;
  try {
    await supabase.rpc('refresh_seating_editor_lock', { p_lock_id: lockId });
  } catch {
    // swallow — refresh is opportunistic; correctness rides on assert-before.
  }
}

const VALID_TYPES = new Set<TableType>(TABLE_TYPE_CATALOG.map((t) => t.type));

/**
 * 🪑 Stamp seats as placed BY HAND after an RPC moved them (a swap of two guests, or of two tables' occupants), which
 * write no `placed_by` of their own (lib/seat-why.ts). If the stamp cannot land, the seats are cleared to "not
 * recorded" instead — a stale "Auto arrange" on a seat the couple just moved would be a wrong answer. Never throws:
 * the move itself already succeeded.
 */
async function stampPlacedByCouple(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  who: { guestIds: string[] } | { tableIds: string[] },
): Promise<void> {
  const write = (row: { placed_by: string | null; placed_at: string | null }) => {
    const q = supabase.from('event_seat_assignments').update(row).eq('event_id', eventId);
    return 'guestIds' in who ? q.in('guest_id', who.guestIds) : q.in('table_id', who.tableIds);
  };
  const { error } = await write(placedByCouple());
  if (!error) return;
  logQueryError('seating.stampPlacedByCouple', error, { event_id: eventId }, 'graceful_degrade');
  await write({ placed_by: null, placed_at: null });
}

function isValidTableType(value: unknown): value is TableType {
  return typeof value === 'string' && VALID_TYPES.has(value as TableType);
}

export async function createTable(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  if (formData.get('from_hall') === '1') return startFromBookedHall(formData); // 🏛 no new route (action budget)
  const eventId = formData.get('event_id');
  const label = formData.get('table_label');
  const type = formData.get('table_type');
  const capacityRaw = formData.get('capacity');
  // 🪑 Kind ▾ in the Add box (seat plan § 4.7 · E): optional; absent = Regular. `is_vip` moves in step with the kind.
  const kindRaw = formData.get('table_kind');
  const kind: TableKind | null =
    kindRaw === null ? null : kindRaw === 'regular' || kindRaw === 'vip' || kindRaw === 'elders' || kindRaw === 'spare' ? kindRaw : null;

  if (typeof eventId !== 'string' || typeof label !== 'string' || !isValidTableType(type) || (kindRaw !== null && kind === null)) {
    throw new Error('Invalid input');
  }
  const trimmed = label.trim();
  if (trimmed.length === 0 || trimmed.length > 64) {
    throw new Error('Label must be 1–64 chars');
  }
  // A table's seats are capped by its TYPE (a Sweetheart seats 2; a square 4–12). (owner 2026-06-09)
  const typeSeats = maxSeatsOfType(type);
  const capacity = Math.max(
    minSeatsOfType(type),
    Math.min(typeSeats, typeof capacityRaw === 'string' ? Number(capacityRaw) || typeSeats : typeSeats),
  );

  // Optional spawn position (world %, 0–100). Both projections compute an
  // oracle-valid home for the new table (2D via nearestFree, 3D via the shared
  // oracle) and pass it here so CREATE persists a non-overlapping spot — the
  // other view then reads the exact same coordinates (owner 2026-07-16 · full
  // authoring parity). Omitted (or out of range) → null position + the client
  // grid fallback resolves it on render, as before.
  const spawn = (key: 'x_pos' | 'y_pos'): number | null => {
    const raw = formData.get(key);
    if (typeof raw !== 'string' || raw.length === 0) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= -1000 && n <= 1000 ? n : null;
  };
  const xPos = spawn('x_pos');
  const yPos = spawn('y_pos');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  // 🪑 A new table takes the next sort_order (owner 2026-11-01, lib/table-order.ts): left to the column's default it
  // was 0 for every table made here, so Tables 1, 2 and 3 tied. Readers order by label first; this keeps the stored
  // order unique too. A refused read is not "no tables" — it stops here.
  // 🔒 #17: "+ New table" moving a locked guest is refused BEFORE the table is made (no empty table left behind).
  const seatAsked = (() => {
    try {
      const v = JSON.parse(String(formData.get('seat_guest_ids') ?? '[]')) as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  })();
  if ((await lockedSeatGuests(supabase, eventId, seatAsked)).length > 0) {
    revalidatePath(`/dashboard/${eventId}/seating`);
    return { tableId: null, ...SEAT_LOCKED_REFUSAL };
  }

  const { data: last, error: lastErr } = await supabase
    .from('event_tables')
    .select('sort_order')
    .eq('event_id', eventId)
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastErr) throw new Error(lastErr.message);
  const nextSort = ((last as { sort_order?: number } | null)?.sort_order ?? -1) + 1;

  const { data: created, error } = await supabase
    .from('event_tables')
    .insert({
      event_id: eventId,
      table_label: trimmed,
      // 🪑 A name the host typed is kept as typed; the default "Table N" names itself (lib/table-auto-name.ts).
      label_is_auto: isDefaultTableLabel(trimmed),
      table_type: type,
      capacity,
      sort_order: nextSort,
      ...(kind ? { table_kind: kind, is_vip: kind === 'vip' } : {}),
      ...(xPos != null && yPos != null ? { x_pos: xPos, y_pos: yPos } : {}),
    })
    .select('table_id')
    .single();
  if (error) throw new Error(error.message);

  // 📱 "Move Ana to… + New table" (owner 2026-10-01, the approved phone frame
  // 4): the new table and the move are ONE tap — the guest and the +1 who
  // moves with them sit at the new table's first chairs. An intent of this
  // action (the server-action ceiling), never a second one.
  const seatRaw = formData.get('seat_guest_ids');
  let seatIds: string[] = [];
  if (typeof seatRaw === 'string' && seatRaw.length > 0) {
    try {
      const parsed = JSON.parse(seatRaw);
      if (Array.isArray(parsed)) seatIds = parsed.filter((x): x is string => typeof x === 'string').slice(0, capacity);
    } catch {
      seatIds = [];
    }
  }
  // Whoever takes no chair is left out before the first one is given (`declinedWithNoSeat`).
  const noChair = await declinedWithNoSeat(supabase, eventId, seatIds);
  seatIds = seatIds.filter((id) => !noChair.has(id));
  if (created && seatIds.length > 0) {
    const { error: seatErr } = await supabase.from('event_seat_assignments').upsert(
      seatIds.map((guestId, i) => ({ event_id: eventId, table_id: created.table_id, guest_id: guestId, seat_number: i, ...placedByCouple() })),
      { onConflict: 'event_id,guest_id' },
    );
    if (seatErr) throw new Error(seatErr.message);
  }

  // Smart seat-plan Phase 5 (gap G1): a new table is fresh capacity — gap-fill
  // any guests who were waiting for a seat. Best-effort; no-op when autoplace is
  // off. This is what makes the "add more tables" nudge actually seat people.
  await applyReconcileForEvent(supabase, eventId);

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
  return { tableId: (created?.table_id as string | undefined) ?? null };
}

/**
 * 🏛 START FROM THIS HALL (owner 7 Dec 2026: *"the vendors could also prefill the seatplan so the guests can just fill
 * up the chairs"*). The hall this event booked, as its venue drew it in Spaces (`readBookedHall`), becomes the empty
 * floor in ONE press: every table at its spot and turn (`hallTablesForEvent`), the room's size, its doors and its
 * built-in stage, and a built-in bar as a booth (`hallFloorForEvent`). Nobody is seated.
 *
 * 🧱 The floor may have no table yet and still hold what the couple drew in the Room step: their foyer doors, a tunnel,
 * their room size. The hall lands ON that floor, read first (`fetchFloorPlanMeasured`): their foyer doors stay, a door
 * of theirs the venue's meets keeps its tunnel, nothing is written null over their size — and whatever of theirs the
 * hall did replace comes back as `told`, which the editor says beside "… is in".
 *
 * Refused (nothing written) when: the editor lock is not held · the floor already has a table (it only ever starts an
 * empty floor) · no booked hall can be read · the couple's floor cannot be read (what they drew would be written over
 * blind). The hall is read HERE, never taken from the page, so what lands is what the venue drew.
 */
/** What "Start from this hall" answers the editor — and "Put the venue's layout back", on the same path (`layoutBack`). */
export type HallStartAnswer = { tableId: null; hallTables: number; refused: string | null; told: string | null; layoutBack?: LayoutBackAnswer };
const HALL_REFUSED = {
  notEmpty: 'Your floor already has tables, so the hall was not brought in. It only starts an empty floor.',
  unread: 'Your venue’s hall could not be read, so nothing changed. Try again in a moment.',
  floorUnread: 'Your floor could not be read, so the hall was not brought in. Nothing changed — try again in a moment.',
} as const;
async function startFromBookedHall(formData: FormData): Promise<HallStartAnswer> {
  // ↩ "Put the venue's layout back" and its Undo ride this same path (no new route): a floor that already HAS tables.
  if (formData.get('layout_back') !== null) return venueLayoutBack(formData);
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) throw new Error('Invalid input');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const { count, error: countErr } = await supabase.from('event_tables').select('table_id', { count: 'exact', head: true }).eq('event_id', eventId);
  if (countErr) throw new Error(countErr.message);
  // Said back as a value (a thrown message is hidden in production): the editor shows it, nothing was written.
  if ((count ?? 0) > 0) return { tableId: null, hallTables: 0, refused: HALL_REFUSED.notEmpty, told: null };

  const hall = await readBookedHall(createAdminClient(), eventId);
  if (!hall) return { tableId: null, hallTables: 0, refused: HALL_REFUSED.unread, told: null };

  // What the couple already drew, read BEFORE the first write. An unread floor is not "nothing drawn": stop.
  const [before, boothsRead] = await Promise.all([
    fetchFloorPlanMeasured(supabase, eventId),
    supabase.from('event_floor_booths').select('booth_type, label').eq('event_id', eventId),
  ]);
  if (!before.measured) return { tableId: null, hallTables: 0, refused: HALL_REFUSED.floorUnread, told: null };
  const onto = hallFloorForEvent(hall.plan, before.plan);

  const rows = hallTablesForEvent(hall.plan).map((t) => ({ event_id: eventId, ...t }));
  const { error: insErr } = await supabase.from('event_tables').insert(rows);
  if (insErr) throw new Error(insErr.message);

  const { error: floorErr } = await supabase
    .from('event_floor_plan')
    .upsert({ event_id: eventId, ...onto.floor, updated_at: new Date().toISOString() }, { onConflict: 'event_id' });
  if (floorErr) throw new Error(floorErr.message);

  const { notAdded: barsNotAdded } = await landHallBars(supabase, eventId, onto, boothsRead);

  await applyReconcileForEvent(supabase, eventId);
  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
  return { tableId: null, hallTables: rows.length, refused: null, told: hallToldWords({ ...onto.replaced, barsNotAdded }) };
}

/**
 * ↩ PUT THE VENUE'S LAYOUT BACK — and its ONE Undo (the approved 20 Nov drawing, § 10: *"'Put the venue's layout back'
 * is a new line in ⋯, with Undo, for when a hand-changed floor goes wrong"*; what comes back and what stays is
 * `hallLayoutBack`). It rides "Start from this hall" (`createTable` → `from_hall`, no new server action), with
 * `layout_back` = 'put' or 'undo'.
 *
 * Put — the hall, the couple's tables, their seats and their floor are all read first; a refused read stops it. Then,
 * BEFORE ANY WRITE:
 *   · 🔒 a seat it would take off, or move to a free chair at its own table, that is LOCKED, or at a locked table,
 *     refuses the whole put back (#17 — a hand never moves a pinned guest), naming the table;
 *   · 🗣 a seat it would take off that the couple was NOT shown — `unseat_ok` holds the guests the editor's sheet named —
 *     writes nothing and answers `ask` with every name, so the couple decides before anybody loses a seat.
 * Then the seats off, each guest in a chair the venue's table lacks into a free one at the same table (`reseat`), each
 * table back, the venue's missing tables in, the hall's floor and its built-in bars — and the Undo, each changed thing
 * as it was. No reconcile runs after it: a guest it named as losing a seat is not quietly
 * seated somewhere else, and the Undo can put each one back in their own chair.
 */
async function venueLayoutBack(formData: FormData): Promise<HallStartAnswer> {
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) throw new Error('Invalid input');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const lockId = lockIdFrom(formData);
  await assertSeatingLockHeld(supabase, eventId, lockId);
  if (formData.get('layout_back') === 'undo') return undoVenueLayoutBack(supabase, eventId, lockId, formData);
  const said = (refused: string): HallStartAnswer => ({ tableId: null, hallTables: 0, refused, told: null });

  const hall = await readBookedHall(createAdminClient(), eventId);
  if (!hall) return said(HALL_REFUSED.unread);
  const [before, tablesNow, seatsNow, boothsRead] = await Promise.all([
    fetchFloorPlanMeasured(supabase, eventId),
    fetchTables(supabase, eventId),
    fetchAssignments(supabase, eventId),
    supabase.from('event_floor_booths').select('booth_type, label').eq('event_id', eventId),
  ]);
  if (!before.measured) return said(HALL_REFUSED.floorUnread);
  const back = hallLayoutBack(hallTablesForEvent(hall.plan), tablesNow, seatsNow);
  const labelOf = (tableId: string) => tablesNow.find((t) => t.table_id === tableId)?.table_label ?? 'A table';

  // 🔒 A locked seat never comes off nor changes chair — nor a seat at a locked table: refused whole, nothing written.
  const lockedTables = new Set(tablesNow.filter((t) => t.locked === true).map((t) => t.table_id));
  const lockedGuests = new Set(seatsNow.filter((a) => a.locked === true).map((a) => a.guest_id));
  const pinned = [...back.unseat, ...back.reseat].filter((s) => lockedGuests.has(s.guest_id) || lockedTables.has(s.table_id));
  if (pinned.length > 0) {
    await refreshSeatingLock(supabase, lockId);
    return said(`${labelOf(pinned[0]!.table_id)} has a locked seat the venue’s table does not have, so the layout was not put back. Unlock it first.`);
  }
  // 🗣 NAMED BEFORE LOST: anyone who would lose a seat and was not named to the couple — nothing is written; ask.
  let named = new Set<string>();
  try {
    const v = JSON.parse(String(formData.get('unseat_ok') ?? '[]')) as unknown;
    named = new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    named = new Set();
  }
  if (back.unseat.some((s) => !named.has(s.guest_id))) {
    const { data: who, error: whoErr } = await supabase
      .from('guests')
      .select('guest_id, display_name, first_name, last_name')
      .eq('event_id', eventId)
      .in('guest_id', back.unseat.map((s) => s.guest_id));
    if (whoErr) throw new Error(whoErr.message);
    const nameOf = nameReader((who ?? []) as Parameters<typeof nameReader>[0]);
    await refreshSeatingLock(supabase, lockId);
    return {
      tableId: null,
      hallTables: 0,
      refused: null,
      told: null,
      layoutBack: { ask: back.unseat.map((s) => ({ guestId: s.guest_id, name: nameOf(s.guest_id) || 'A guest', tableId: s.table_id, table: labelOf(s.table_id) })) },
    };
  }

  const now = new Date().toISOString();
  if (back.unseat.length > 0) {
    const { error } = await supabase.from('event_seat_assignments').delete().eq('event_id', eventId).in('guest_id', back.unseat.map((s) => s.guest_id));
    if (error) throw new Error(error.message);
  }
  // A chair the venue's table lacks: its guest takes the free chair it was given at the same table (one chair each, so
  // the one-guest-per-chair index never meets two; written only while they still sit where they were read).
  for (const r of back.reseat) {
    const { error } = await supabase
      .from('event_seat_assignments')
      .update({ seat_number: r.to })
      .eq('event_id', eventId)
      .eq('table_id', r.table_id)
      .eq('guest_id', r.guest_id)
      .eq('seat_number', r.was);
    if (error) throw new Error(error.message);
  }
  for (const m of back.moves) {
    const { error } = await supabase.from('event_tables').update({ ...m.to, updated_at: now }).eq('event_id', eventId).eq('table_id', m.tableId);
    if (error) throw new Error(error.message);
  }
  let added: string[] = [];
  if (back.add.length > 0) {
    // A table brought back goes after the plan's last (one order, never a tie — lib/table-order.ts).
    const top = tablesNow.reduce((n, t) => Math.max(n, t.sort_order), -1);
    const { data: made, error } = await supabase
      .from('event_tables')
      .insert(back.add.map((t, i) => ({ event_id: eventId, ...t, sort_order: top + 1 + i })))
      .select('table_id');
    if (error) throw new Error(error.message);
    added = ((made ?? []) as { table_id: string }[]).map((r) => r.table_id);
  }
  const onto = hallFloorForEvent(hall.plan, before.plan);
  const floorMoved = floorChangedBy(onto.floor, before.plan);
  if (floorMoved) {
    const { error } = await supabase.from('event_floor_plan').upsert({ event_id: eventId, ...onto.floor, updated_at: now }, { onConflict: 'event_id' });
    if (error) throw new Error(error.message);
  }
  const bars = await landHallBars(supabase, eventId, onto, boothsRead);

  await refreshSeatingLock(supabase, lockId);
  revalidatePath(`/dashboard/${eventId}/seating`);
  const changed = back.moves.length > 0 || added.length > 0 || bars.added.length > 0 || floorMoved;
  const undo: LayoutBackUndo | null = changed
    ? {
        tables: back.moves.map((m) => ({ table_id: m.tableId, ...m.was })),
        added,
        seats: back.unseat,
        reseat: back.reseat,
        floor: floorMoved ? floorBeforeOf(onto.floor, before.plan) : {},
        bars: bars.added,
      }
    : null;
  const words = layoutBackWords(hall.plan.name, {
    moved: back.moves.length,
    added: added.length,
    kept: back.kept.length,
    reseated: back.reseat.length,
    unseated: back.unseat.length,
    bars: bars.added.length,
    floor: floorMoved,
    // A door or tunnel the hall replaced is said only when the floor was written; a bar that could not land, always.
    told: hallToldWords({ doors: floorMoved ? onto.replaced.doors : 0, tunnels: floorMoved ? onto.replaced.tunnels : 0, barsNotAdded: bars.notAdded }),
  });
  return {
    tableId: null,
    hallTables: hall.plan.tables.length,
    refused: null,
    told: null,
    layoutBack: { done: { words, undo, at: back.placed } },
  };
}

/**
 * ↩ THE PUT BACK'S UNDO: every table it moved goes back to its spot, turn, shape and chairs; the tables it brought back
 * go; each guest it gave a free chair goes back to their own (`reseatsBack` — only one still in the chair it gave, whose
 * own chair nobody holds); the seats it took come back to their own chairs (`restorableSeats` — never over a guest or a
 * chair taken since);
 * the hall's floor columns go back to what the couple had (`floorFromBefore`, through the Save's own parsers); its bars
 * go. 🛡 Refused, nothing written, when anyone has been seated since where the Undo would take their seat
 * (`layoutUndoBlocked`) — the draft Undo's rule.
 */
async function undoVenueLayoutBack(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  lockId: string | null,
  formData: FormData,
): Promise<HallStartAnswer> {
  let raw: unknown = null;
  try {
    raw = JSON.parse(String(formData.get('undo') ?? 'null'));
  } catch {
    raw = null;
  }
  const undo = parseLayoutBackUndo(raw);
  if (!undo) throw new Error('Invalid input');
  const [seatsNow, tablesNow] = await Promise.all([fetchAssignments(supabase, eventId), fetchTables(supabase, eventId)]);
  const blocked = layoutUndoBlocked(undo, seatsNow, tablesNow);
  if (blocked) {
    await refreshSeatingLock(supabase, lockId);
    return { tableId: null, hallTables: 0, refused: blocked, told: null };
  }
  const now = new Date().toISOString();
  if (undo.added.length > 0) {
    const { error } = await supabase.from('event_tables').delete().eq('event_id', eventId).in('table_id', undo.added);
    if (error) throw new Error(error.message);
  }
  for (const { table_id, ...was } of undo.tables) {
    const { error } = await supabase.from('event_tables').update({ ...was, updated_at: now }).eq('event_id', eventId).eq('table_id', table_id);
    if (error) throw new Error(error.message);
  }
  const reseats = reseatsBack(undo.reseat, seatsNow);
  for (const r of reseats) {
    const { error } = await supabase
      .from('event_seat_assignments')
      .update({ seat_number: r.was })
      .eq('event_id', eventId)
      .eq('table_id', r.table_id)
      .eq('guest_id', r.guest_id)
      .eq('seat_number', r.to);
    if (error) throw new Error(error.message);
  }
  const chairBack = new Map(reseats.map((r) => [r.guest_id, r.was]));
  const seatsAfter = seatsNow.map((a) => ({ ...a, seat_number: chairBack.get(a.guest_id) ?? a.seat_number }));
  const standing = new Set(tablesNow.map((t) => t.table_id));
  const noChair = await declinedWithNoSeat(supabase, eventId, undo.seats.map((r) => r.guest_id));
  const seatsBack = restorableSeats(undo.seats.filter((r) => standing.has(r.table_id) && !noChair.has(r.guest_id)), seatsAfter);
  if (seatsBack.length > 0) {
    const { error } = await supabase.from('event_seat_assignments').insert(seatsBack.map((r) => ({ event_id: eventId, ...r })));
    if (error) throw new Error(error.message);
  }
  const floor = floorFromBefore(undo.floor);
  if (Object.keys(floor).length > 0) {
    const { error } = await supabase.from('event_floor_plan').update({ ...floor, updated_at: now }).eq('event_id', eventId);
    if (error) throw new Error(error.message);
  }
  if (undo.bars.length > 0) {
    const { error } = await supabase.from('event_floor_booths').delete().eq('event_id', eventId).in('booth_id', undo.bars);
    if (error) throw new Error(error.message);
  }
  await refreshSeatingLock(supabase, lockId);
  revalidatePath(`/dashboard/${eventId}/seating`);
  const notBack = undo.seats.length - seatsBack.length + (undo.reseat.length - reseats.length);
  const words = `Put back — your floor is as it was${notBack > 0 ? ` · ${notBack} ${notBack === 1 ? 'guest has' : 'guests have'} a seat already, so ${notBack === 1 ? 'it stays' : 'theirs stay'}` : ''}`;
  return { tableId: null, hallTables: 0, refused: null, told: null, layoutBack: { undone: { words, at: undo.tables.map((t) => ({ tableId: t.table_id, x: t.x_pos, y: t.y_pos })) } } };
}

/**
 * 🍸 The venue's built-in bars, as booths: once (a second start, or "Put the venue's layout back", finds them already
 * there), within the booth cap. A bar that does not land — no free spot on the hall's walls (`barsLeftOut`), the cap, a
 * failed write — is said, never dropped in silence; the hall's tables and floor are in either way. Returns how many did
 * not land and the booths it added (the put back's Undo removes exactly those).
 */
async function landHallBars(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  onto: ReturnType<typeof hallFloorForEvent>,
  boothsRead: { data: unknown[] | null; error: { message: string } | null },
): Promise<{ notAdded: number; added: string[] }> {
  let barsNotAdded = onto.barsLeftOut;
  const added: string[] = [];
  if (onto.bars.length > 0) {
    if (boothsRead.error) {
      logQueryError('seating.startFromBookedHall.booths', boothsRead.error, { event_id: eventId }, 'graceful_degrade');
      barsNotAdded += onto.bars.length;
    } else {
      const have = (boothsRead.data ?? []) as { booth_type: string; label: string }[];
      const already = have.filter((b) => b.booth_type === HALL_BAR_BOOTH_TYPE && b.label === HALL_BAR_LABEL).length;
      const want = onto.bars.slice(already);
      const add = want.slice(0, Math.max(0, FLOOR_BOOTHS_MAX - have.length));
      barsNotAdded += want.length - add.length;
      if (add.length > 0) {
        const { data: made, error: barErr } = await supabase
          .from('event_floor_booths')
          .insert(add.map((b, i) => ({ event_id: eventId, ...b, sort_order: have.length + i })))
          .select('booth_id');
        if (barErr) {
          logQueryError('seating.startFromBookedHall.bars', barErr, { event_id: eventId }, 'graceful_degrade');
          barsNotAdded += add.length;
        } else for (const r of (made ?? []) as { booth_id: string }[]) added.push(r.booth_id);
      }
    }
  }
  return { notAdded: barsNotAdded, added };
}

export async function deleteTable(formData: FormData): Promise<SeatLockedRefusal | void> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const tableId = formData.get('table_id');
  if (typeof eventId !== 'string' || typeof tableId !== 'string') {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  // Remember the deleted table's link group so we can tidy a stray remnant: a
  // linked unit reduced to ONE table is no longer a unit (a lone member still
  // carrying the group's combined name + shared-QR flag). Cleaned identically for
  // BOTH projections since 2D and 3D delete through this one action (owner
  // 2026-07-16 · authoring parity — DELETE cleans link groups consistently).
  const { data: doomed, error: doomedErr } = await supabase
    .from('event_tables')
    .select('link_group_id')
    .eq('table_id', tableId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (doomedErr) throw new Error(`Could not read the table to remove: ${doomedErr.message}`);
  // 🔁 ALREADY GONE IS DONE (live, Dec 2026: `DB ZERO ROW · DELETE event_tables`). A second tap on Remove, or a table
  // a join or a shrink already took away, reached this DELETE with no row left, and the zero-row match was filed as a
  // failed delete. The table is absent either way, so there is nothing to remove and nothing to report. A table this
  // login CAN see but cannot delete (RLS) still goes through the DELETE below and is still recorded.
  if (!doomed) {
    await refreshSeatingLock(supabase, lockIdFrom(formData));
    revalidatePath(`/dashboard/${eventId}/seating`);
    return undefined;
  }

  // 🔒 #17: deleting a table takes its seats with it (ON DELETE CASCADE) — a table holding a locked seat stays.
  if (await tablesHoldLockedSeats(supabase, eventId, [tableId])) {
    revalidatePath(`/dashboard/${eventId}/seating`);
    return SEAT_LOCKED_REFUSAL;
  }

  const { error } = await supabase
    .from('event_tables')
    .delete()
    .eq('table_id', tableId)
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);

  if (doomed?.link_group_id) {
    const { data: remaining } = await supabase
      .from('event_tables')
      .select('table_id')
      .eq('event_id', eventId)
      .eq('link_group_id', doomed.link_group_id);
    if (remaining && remaining.length <= 1) {
      await supabase
        .from('event_tables')
        .update({ link_group_id: null, link_group_label: null, updated_at: new Date().toISOString() })
        .eq('event_id', eventId)
        .eq('link_group_id', doomed.link_group_id);
    }
  }

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
  return undefined;
}

export async function assignGuest(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const tableId = formData.get('table_id');
  const guestId = formData.get('guest_id');
  if (
    typeof eventId !== 'string' ||
    typeof tableId !== 'string' ||
    typeof guestId !== 'string' ||
    guestId.length === 0
  ) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Optional seat number — lets the editor place a guest in a specific chair.
  // Clamped to a sane range; null when the caller just drops onto the table.
  const seatRaw = formData.get('seat_number');
  let seatNumber: number | null = null;
  if (typeof seatRaw === 'string' && seatRaw.length > 0) {
    const n = Number(seatRaw);
    if (Number.isInteger(n) && n >= 0 && n < 64) seatNumber = n;
  }

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  /* 🧑‍🤝‍🧑 A UNIT IN ONE WRITE (seat plan R3): `along` = the +1s who move with this guest, each to their own chair at the
     same table — one upsert, so a failure never leaves the pair split. A list past the cap (`SEAT_WRITE_MAX`, one guest
     + the rest along) is REFUSED, never truncated: a cut list would drop a guest the client counts as seated. */
  const along: Array<{ guest_id: string; seat_number: number }> = [];
  try {
    const raw = JSON.parse(String(formData.get('along') ?? '[]')) as unknown;
    if (Array.isArray(raw) && raw.length > SEAT_WRITE_MAX - 1) throw new Error('Too many guests in one write');
    for (const x of Array.isArray(raw) ? raw : []) {
      const g = (x as { guest_id?: unknown }).guest_id;
      const n = (x as { seat_number?: unknown }).seat_number;
      if (typeof g === 'string' && UUID_RE.test(g) && g !== guestId && Number.isInteger(n) && (n as number) >= 0 && (n as number) < 64)
        along.push({ guest_id: g, seat_number: n as number });
    }
  } catch {
    throw new Error('Invalid input');
  }
  // 🔒 #17: a locked seat is never moved by a hand — a stale tab, the 3D room or a direct call alike.
  if ((await lockedSeatGuests(supabase, eventId, [guestId, ...along.map((x) => x.guest_id)])).length > 0) {
    revalidatePath(`/dashboard/${eventId}/seating`);
    return SEAT_LOCKED_REFUSAL;
  }

  // 🙅 Declined while the seat waited for Done: never seated, and said (`notComing`).
  const declined = await declinedWithNoSeat(supabase, eventId, [guestId, ...along.map((x) => x.guest_id)]);
  const rows = [
    {
      event_id: eventId,
      table_id: tableId,
      guest_id: guestId,
      seat_number: seatNumber,
      // 🪑 Placed by hand (lib/seat-why.ts).
      ...placedByCouple(),
    },
    ...along.map((x) => ({ event_id: eventId, table_id: tableId, guest_id: x.guest_id, seat_number: x.seat_number, ...placedByCouple() })),
  ].filter((r) => !declined.has(r.guest_id));
  if (rows.length > 0) {
    const { error } = await supabase.from('event_seat_assignments').upsert(rows, { onConflict: 'event_id,guest_id' });
    if (error) throw new Error(error.message);
  }

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
  return declined.size > 0 ? { notComing: declined.size } : undefined;
}

// Atomically SWAP two seated guests (3D lab · tap guest A then guest B). Both
// guests must already be seated somewhere in the event. Replaces the old
// two-independent-`assignGuest`-upserts path, which was neither atomic (a crash
// between writes left a half-swap) nor collision-safe (two guests could land on
// one chair). The swap_seat_assignments RPC exchanges (table_id, seat_number)
// inside ONE transaction, guarded by the new physical-chair unique index.
// Lock-gated like every seating mutation.
export async function swapSeats(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const guestA = formData.get('guest_a_id');
  const guestB = formData.get('guest_b_id');
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof guestA !== 'string' ||
    typeof guestB !== 'string' ||
    !UUID_RE.test(guestA) ||
    !UUID_RE.test(guestB) ||
    guestA === guestB
  ) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  /* 🧑‍🤝‍🧑 Two units of the same size trade (seat plan § 4.1): `pairs` = their +1s, swapped one for one after the leads. */
  const pairs: Array<[string, string]> = [];
  for (const raw of String(formData.get('pairs') ?? '').split(',').filter(Boolean).slice(0, 8)) {
    const [a, b] = raw.split(':');
    if (!a || !b || !UUID_RE.test(a) || !UUID_RE.test(b) || a === b) throw new Error('Invalid input');
    pairs.push([a, b]);
  }
  const everyone = [guestA, guestB, ...pairs.flat()];
  // 🔒 #17: a locked seat is never moved by a hand.
  if ((await lockedSeatGuests(supabase, eventId, everyone)).length > 0) {
    revalidatePath(`/dashboard/${eventId}/seating`);
    return SEAT_LOCKED_REFUSAL;
  }

  // 🧑‍🤝‍🧑 ONE transaction for the whole trade (seat plan L11): a unit with +1s goes through `swap_seat_unit_assignments`
  // (both sides as arrays, lead first, pair i with pair i — all or nothing); a plain one-to-one swap keeps its shipped RPC.
  const { error } =
    pairs.length > 0
      ? await supabase.rpc('swap_seat_unit_assignments', {
          p_event_id: eventId,
          p_guests_a: [guestA, ...pairs.map(([a]) => a)],
          p_guests_b: [guestB, ...pairs.map(([, b]) => b)],
        })
      : await supabase.rpc('swap_seat_assignments', { p_event_id: eventId, p_guest_a: guestA, p_guest_b: guestB });
  if (error) {
    // Nothing moved: the RPC is one transaction (it also refuses a locked seat itself).
    revalidatePath(`/dashboard/${eventId}/seating`);
    // One of them declined (or was taken off) meanwhile. Said, not thrown: the plan reads the seats again with this
    // answer, the waiting swap becomes a plain move (`settleSeatChanges`), and Try again goes through.
    if (/has no seat assignment/.test(error.message)) return { refusedWhy: 'someone in a swap no longer has a seat' };
    throw new Error(error.message);
  }
  // 🪑 Both seats were just placed by hand. A failed stamp leaves the swap done and the seats saying nothing (not a
  // stale "Auto arrange") — so it is cleared rather than kept when the stamp itself cannot land.
  await stampPlacedByCouple(supabase, eventId, { guestIds: everyone });

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
  return undefined;
}

// Atomically SWAP every occupant between two tables (3D lab · arm table A, tap
// table B). Seat numbers travel with each guest. Replaces the old per-seat loop
// of independent `assignGuest` writes with the single swap_table_assignments
// RPC, so the exchange is all-or-nothing and never transiently double-seats a
// chair. Lock-gated like every seating mutation.
export async function swapTableOccupants(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const tableA = formData.get('table_id_a');
  const tableB = formData.get('table_id_b');
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof tableA !== 'string' ||
    typeof tableB !== 'string' ||
    tableA.length === 0 ||
    tableB.length === 0 ||
    tableA === tableB
  ) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  // 🔒 #17: two tables never trade while either holds a locked seat.
  if (await tablesHoldLockedSeats(supabase, eventId, [tableA, tableB])) {
    revalidatePath(`/dashboard/${eventId}/seating`);
    return SEAT_LOCKED_REFUSAL;
  }

  const { error } = await supabase.rpc('swap_table_assignments', {
    p_event_id: eventId,
    p_table_a: tableA,
    p_table_b: tableB,
  });
  if (error) throw new Error(error.message);
  // 🪑 Everyone at both tables was just moved by hand.
  await stampPlacedByCouple(supabase, eventId, { tableIds: [tableA, tableB] });

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
  return undefined;
}

// Seat a whole custom group at one table in a single tap. Seats every member
// who isn't already there into the table's open chairs, in the order given.
// Capacity is enforced server-side (seat-what-fits): if the group is bigger
// than the open seats, the overflow stays put and the count is returned so the
// editor can prompt for another table. Members already at the table keep their
// chair; members seated elsewhere are moved in (no other occupant is evicted).
export async function assignGroup(
  formData: FormData,
): Promise<{ seated: number; requested: number; overflow: number; locked?: number; notComing?: number }> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const tableId = formData.get('table_id');
  const idsRaw = formData.get('guest_ids');
  if (typeof eventId !== 'string' || typeof tableId !== 'string' || typeof idsRaw !== 'string') {
    throw new Error('Invalid input');
  }

  let guestIds: string[];
  try {
    const parsed = JSON.parse(idsRaw);
    guestIds = Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.length > 0)
      : [];
  } catch {
    throw new Error('Invalid guest list');
  }
  /* 🧑‍🤝‍🧑 People step · Seat all here (seat plan PR D): `units` — each guest with the +1s who come along — seats WHOLE
     units only (`planSeatAll`, the sheet's own planner), so a +1 is never split from their guest at the last chair. */
  let units: string[][] | null = null;
  const unitsRaw = formData.get('units');
  if (typeof unitsRaw === 'string') {
    try {
      const parsed = JSON.parse(unitsRaw);
      units = Array.isArray(parsed)
        ? parsed
            .filter((u): u is unknown[] => Array.isArray(u))
            .map((u) => u.filter((x): x is string => typeof x === 'string' && x.length > 0))
            .filter((u) => u.length > 0)
        : [];
    } catch {
      throw new Error('Invalid guest list');
    }
    guestIds = [...new Set(units.flat())];
  }
  if (guestIds.length === 0) return { seated: 0, requested: 0, overflow: 0 };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const [tables, assignments] = await Promise.all([
    fetchTables(supabase, eventId),
    fetchAssignments(supabase, eventId),
  ]);
  const table = tables.find((t) => t.table_id === tableId);
  if (!table) throw new Error('Table not found');

  // Current occupants of the target table — we never evict them, so the seats
  // they hold are off-limits and they count against capacity. Deleted chairs
  // (removed_seats) are pre-marked taken so the group never fills them.
  const occupiedSeats = removedSeatSet(table.removed_seats, table.capacity);
  const alreadyHere = new Set<string>();
  for (const a of assignments) {
    if (a.table_id !== tableId) continue;
    alreadyHere.add(a.guest_id);
    if (a.seat_number !== null && a.seat_number >= 0) occupiedSeats.add(a.seat_number);
  }

  // 🔒 #17: a member whose seat is locked elsewhere stays where they are — counted, and said by the editor.
  const pinned = new Set(await lockedSeatGuests(supabase, eventId, guestIds.filter((id) => !alreadyHere.has(id))));
  // 🙅 A member who declined takes no chair (their seat waited for Done; `declinedWithNoSeat`).
  const declined = await declinedWithNoSeat(supabase, eventId, guestIds);
  guestIds = guestIds.filter((id) => !declined.has(id));
  if (units) units = units.map((u) => u.filter((id) => !declined.has(id))).filter((u) => u.length > 0);
  // Members still needing a chair here (already-seated members keep theirs).
  // Free seats = effective (occupiable) capacity minus who's already here.
  const incoming = guestIds.filter((id) => !alreadyHere.has(id) && !pinned.has(id));
  const free = Math.max(0, effectiveCapacity(table.capacity, table.removed_seats) - alreadyHere.size);
  // Units: a unit holding a locked member stays whole where it is (counted in `locked`); members already here keep
  // their chair; the rest sit only as whole units that fit.
  const unitPlan = units
    ? planSeatAll(
        units.filter((u) => !u.some((id) => pinned.has(id))).map((u) => u.filter((id) => !alreadyHere.has(id))),
        [{ tableId, free }],
      )
    : null;
  const toSeat = unitPlan ? unitPlan.byTable.flatMap((b) => b.units.flat()) : incoming.slice(0, free);

  let seat = 0;
  const rows = toSeat.map((guestId) => {
    while (occupiedSeats.has(seat)) seat++;
    occupiedSeats.add(seat);
    return { event_id: eventId, table_id: tableId, guest_id: guestId, seat_number: seat, ...placedByCouple() };
  });

  if (rows.length > 0) {
    const { error } = await supabase
      .from('event_seat_assignments')
      .upsert(rows, { onConflict: 'event_id,guest_id' });
    if (error) throw new Error(error.message);
    await refreshSeatingLock(supabase, lockIdFrom(formData));
    revalidatePath(`/dashboard/${eventId}/seating`);
  } else if (pinned.size > 0) {
    // The editor drew the locked members moved; the plan re-reads what is saved.
    revalidatePath(`/dashboard/${eventId}/seating`);
  }

  return {
    seated: rows.length + guestIds.filter((id) => alreadyHere.has(id)).length,
    requested: guestIds.length + declined.size,
    overflow: unitPlan ? unitPlan.left.flat().length : incoming.length - toSeat.length,
    ...(pinned.size ? { locked: pinned.size } : {}),
    ...(declined.size ? { notComing: declined.size } : {}),
  };
}

// Role-tier auto-seat: fills every unseated, attending guest into the nearest
// tables to the stage, tier by tier. Idempotent — never moves a guest who is
// already seated, never touches a sweetheart table, never seats the couple.
export async function autoSeatGuests(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Bulk action: assert the lock ONCE up front (not per row).
  const lockId = lockIdFrom(formData);
  await assertSeatingLockHeld(supabase, eventId, lockId);

  const [tables, assignments, guests, floorPlan, memberships] = await Promise.all([
    fetchTables(supabase, eventId),
    fetchAssignments(supabase, eventId),
    guestsOrStop(supabase, eventId),
    floorPlanOrStop(supabase, eventId),
    membershipsOrStop(supabase, eventId),
  ]);

  const autoSeatGuestList: AutoSeatGuest[] = guests.map((g) => ({
    guest_id: g.guest_id,
    role: g.role,
    group_category: g.group_category,
    rsvp_status: g.rsvp_status,
    plus_one_of_guest_id: g.plus_one_of_guest_id,
    last_name: g.last_name,
    first_name: g.first_name,
    // Primary group = first membership, mirroring how the editor colours a
    // guest, so auto-seat clusters the same groups the couple sees.
    group_id: memberships.get(g.guest_id)?.[0] ?? null,
    seating_priority: g.seating_priority ?? null,
  }));

  // Anchor the role-tier rings on where the couple actually placed the stage,
  // and fill tiers in the couple's saved priority order (Phase 2; null = default).
  // Iteration 0053 P4 Unit 6: tier by the event's role set (wedding → identical).
  const roleSet = await resolveRoleSetForEvent(eventId);
  const groupAdjacency = await fetchGroupAdjacency(supabase, eventId);
  const rows = computeAutoSeat(
    tables,
    autoSeatGuestList,
    assignments,
    { x: floorPlan.stage_x, y: floorPlan.stage_y },
    floorPlan.priority_order,
    roleSet,
    groupAdjacency,
    floorPlan.role_seating,
    { vipPlusOnes: floorPlan.vip_plus_ones, room: seatRoomPoints(floorPlan) },
  );
  // 🛡 The independent check before writing (lib/seat-plan-validator.ts).
  if (
    checkAutoSeatPlan({ tables, guests: autoSeatGuestList, existing: assignments, added: rows, nearestVipPlusOnes: floorPlan.vip_plus_ones === 'nearest' })
      .length > 0
  ) {
    logQueryError('autoSeatGuests.validator', { message: 'plan refused' }, { event_id: eventId }, 'will_throw');
    throw new Error("Couldn't make a plan. Nothing changed.");
  }
  if (rows.length > 0) {
    const { error } = await supabase.from('event_seat_assignments').insert(
      rows.map((r) => ({
        event_id: eventId,
        table_id: r.table_id,
        guest_id: r.guest_id,
        seat_number: r.seat_number,
        // 🪑 Placed by the solver (lib/seat-why.ts).
        ...placedByAuto(),
      })),
    );
    if (error) throw new Error(error.message);
  }

  await refreshSeatingLock(supabase, lockId);
  // Stamp Auto-arrange adoption for the admin lead-scoring signal
  // (admin_lead_scores · /admin/intelligence). Best-effort: an analytics
  // stamp must never block seating, so the error is intentionally dropped.
  await supabase
    .from('events')
    .update({ auto_seat_last_used_at: new Date().toISOString() })
    .eq('event_id', eventId);

  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Smart Seat-Plan Phase 5: turn live auto-seating on/off for the event. Couple-
// scoped (the events RLS update backs it). When off, adding or re-roling a guest
// no longer auto-places a provisional seat — the couple seats manually via
// Auto-Arrange / drag.
export async function setSeatingAutoplace(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) return;
  const enabled = formData.get('enabled') === 'true';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { error } = await supabase
    .from('events')
    .update({ seating_autoplace_enabled: enabled })
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);

  // Gap G4: turning auto-seating ON should catch up the guests who piled up
  // while it was off — gap-fill them now (respects locked seats; no-op if the
  // room is already seated or full).
  if (enabled) {
    await applyReconcileForEvent(supabase, eventId);
  }

  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Smart Seat-Plan Phase 6 (gap G8): turn group-overflow adjacency on/off. When
// off, a group's overflow reverts to the classic stage-ranked fill instead of
// the nearest table by floor coordinates. Couple-scoped.
export async function setSeatingGroupAdjacency(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) return;
  const enabled = formData.get('enabled') === 'true';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { error } = await supabase
    .from('events')
    .update({ seating_group_adjacency: enabled })
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);

  revalidatePath(`/dashboard/${eventId}/seating`);
}

// ── 3D Booth Ads · Part A (slice 9, owner-locked 2026-07-08) ──────────────────
// The couple's controls for the dashed "ghost booths" (unbooked vendor
// categories) shown ONLY in their own 3D planning lab. Prefs persist on
// event_floor_plan; couple-scoped (RLS gates the row to the event's owner).
// All three live in the seat settings (`seating-editor.tsx`) since the room became view-only (owner 2026-10-30).

/** The ghost booths show in the 3D room, which Guests › Seats draws. */
function revalidateGhostBooths(eventId: string) {
  revalidatePath(`/dashboard/${eventId}/seating/lab`);
  revalidatePath(`/dashboard/${eventId}/guests`);
}

/**
 * Master toggle: show/hide ghost booths for the whole event — and, through the same route (every export is a Vercel
 * route, `lint-server-action-budget.mjs`), each suggestion's "Not needed" (`ghost=dismiss`) and "Show the ones you hid
 * again" (`ghost=restore`).
 * 🔌 An UPSERT, not an update (U13, 7 Dec 2026): 3 of the 8 events with tables in production had no `event_floor_plan`
 * row, and an update of no row is no error — pressing Off changed nothing, and the switch stayed On.
 */
export async function setGhostBoothsEnabled(formData: FormData) {
  const per = formData.get('ghost');
  if (per === 'dismiss') return dismissGhostBooth(formData);
  if (per === 'restore') return restoreGhostBooths(formData);
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) return;
  const enabled = formData.get('enabled') === 'true';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { error } = await supabase
    .from('event_floor_plan')
    .upsert({ event_id: eventId, ghost_booths_enabled: enabled, updated_at: new Date().toISOString() }, { onConflict: 'event_id' });
  if (error) throw new Error(error.message);

  revalidateGhostBooths(eventId);
}

/**
 * Per-booth "Not needed": hide the ghost booth for one vendor category. Reached only through `setGhostBoothsEnabled`.
 * 🔌 A READ THAT FAILED WRITES NOTHING: this is a read-modify-write, and a refused read used to be taken as "nothing
 * hidden yet" — so the write replaced every category the couple had already hidden with this one.
 */
async function dismissGhostBooth(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const category = formData.get('category');
  if (typeof eventId !== 'string' || eventId.length === 0) return;
  if (!isGhostBoothCategory(category)) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Read-modify-write to keep the dismissed set deduped (idempotent re-dismiss).
  const { data: row, error: readError } = await supabase
    .from('event_floor_plan')
    .select('ghost_booths_dismissed')
    .eq('event_id', eventId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  const current = (row?.ghost_booths_dismissed as string[] | null) ?? [];
  if (current.includes(category)) {
    revalidateGhostBooths(eventId);
    return;
  }
  const { error } = await supabase
    .from('event_floor_plan')
    .upsert(
      { event_id: eventId, ghost_booths_dismissed: [...current, category], updated_at: new Date().toISOString() },
      { onConflict: 'event_id' },
    );
  if (error) throw new Error(error.message);

  revalidateGhostBooths(eventId);
}

/** Restore every dismissed ghost booth ("Show the ones you hid again"). Reached only through `setGhostBoothsEnabled`.
 *  An update: an event with no row has hidden nothing. */
async function restoreGhostBooths(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { error } = await supabase
    .from('event_floor_plan')
    .update({ ghost_booths_dismissed: [] })
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);

  revalidateGhostBooths(eventId);
}

// Save the floor-plan markers (stage position + the single entrance door).
// Upserts the per-event singleton row; coords are clamped to 0–100 percent.
export async function saveFloorPlan(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('Invalid input');
  }
  const row = floorPlanRowFrom((k) => formData.get(k));
  /* 👥 TWO HOSTS NEVER OVERWRITE EACH OTHER (owner 2026-10-18, round 3): a save that says what it started from writes
     only the columns IT changed — an editor opened before the other host (or the 3D lab) moved the stage never puts the
     stage back (`lib/floor-plan-row.ts`). No base: the whole row, as before. */
  const baseRaw = formData.get(MERGE_BASE_FIELD);
  let changed: Set<string> | null = null;
  if (typeof baseRaw === 'string' && baseRaw) {
    try {
      const base = JSON.parse(baseRaw) as Record<string, unknown>;
      changed = changedFields(floorPlanRowFrom((k) => (typeof base[k] === 'string' ? base[k] : null)), row);
    } catch {
      changed = null;
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const updatedAt = new Date().toISOString();
  let written = false;
  if (changed !== null) {
    const fields = Object.fromEntries(Object.entries(row).filter(([k]) => changed!.has(k)));
    if (Object.keys(fields).length === 0) written = true; // nothing of this screen's changed
    else {
      const { data, error } = await supabase.from('event_floor_plan').update({ ...fields, updated_at: updatedAt }).eq('event_id', eventId).select('event_id');
      if (error) throw new Error(error.message);
      written = Array.isArray(data) && data.length > 0;
    }
  }
  // The first save of all (no row yet), or an older page: the whole row.
  if (!written) {
    // Every column, spelled — the write that has always flipped the room's switches (`gates-have-handles`).
    const { error } = await supabase.from('event_floor_plan').upsert(
      {
        event_id: eventId,
        stage_x: row.stage_x,
        stage_y: row.stage_y,
        stage_w: row.stage_w,
        stage_h: row.stage_h,
        entrance_enabled: row.entrance_enabled,
        entrance_x: row.entrance_x,
        entrance_y: row.entrance_y,
        entrance_kind: row.entrance_kind,
        entrance_depth_m: row.entrance_depth_m,
        dance_enabled: row.dance_enabled,
        dance_x: row.dance_x,
        dance_y: row.dance_y,
        dance_w: row.dance_w,
        dance_h: row.dance_h,
        service_entrance_enabled: row.service_entrance_enabled,
        service_entrance_x: row.service_entrance_x,
        service_entrance_y: row.service_entrance_y,
        cocktail_enabled: row.cocktail_enabled,
        cocktail_x: row.cocktail_x,
        cocktail_y: row.cocktail_y,
        cocktail_w: row.cocktail_w,
        cocktail_h: row.cocktail_h,
        cocktail_label: row.cocktail_label,
        cocktail_vendor_edit: row.cocktail_vendor_edit,
        cocktail_linked: row.cocktail_linked,
        venue_width_m: row.venue_width_m,
        venue_length_m: row.venue_length_m,
        updated_at: updatedAt,
      },
      { onConflict: 'event_id' },
    );
    if (error) throw new Error(error.message);
  }
  // 🔊 The Speakers element and the two ⋯ switches (seat plan § 4.4 / § 4.7): only what this screen sent.
  // 🏛 The six venue parts (5 Dec, `lib/seat-plan-engine/venue-parts.ts`): only what this screen sent AND changed from
  // the base it started from, so a second host's doors or truss are never put back by an editor opened before theirs.
  const sentBase = ((): Record<string, unknown> => {
    if (typeof baseRaw !== 'string' || !baseRaw) return {};
    try {
      return JSON.parse(baseRaw) as Record<string, unknown>;
    } catch {
      return {};
    }
  })();
  const settings = seatPlanSettingsFrom((k) => formData.get(k));
  // The six parts ride in the same one update, only those this screen changed from its base.
  Object.assign(
    settings,
    venuePartsFrom((k) => {
      const v = formData.get(k);
      return v !== null && k in sentBase && sentBase[k] === v ? undefined : v;
    }),
  );
  if (Object.keys(settings).length > 0) {
    const { data, error } = await supabase
      .from('event_floor_plan')
      .update({ ...settings, updated_at: updatedAt })
      .eq('event_id', eventId)
      .select('event_id');
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) throw new Error('The seat plan settings were not saved. Try again.');
  }

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Host choice for guest PHOTOS in the public 3D venue walk (owner 2026-07-03).
// Persists event_floor_plan.venue_photo_visibility ∈ {'table','all','none'} —
// 'table' (default) shows own-tablemate faces, 'all' shows every seated face,
// 'none' shows no photos. The public_venue_scene RPC still hard-gates photos
// behind a valid per-guest token; this only widens/narrows WHICH seats it lets
// through. Lock-gated like every seating mutation.
const VALID_PHOTO_VISIBILITY = new Set(['table', 'all', 'none']);

export async function saveVenuePhotoVisibility(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('Invalid input');
  }
  const value = formData.get('venue_photo_visibility');
  if (typeof value !== 'string' || !VALID_PHOTO_VISIBILITY.has(value)) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  // Upsert just this column on the per-event floor-plan singleton. onConflict
  // keeps every other floor-plan field intact; a first-time row gets the DB
  // defaults for everything else.
  const { error } = await supabase.from('event_floor_plan').upsert(
    { event_id: eventId, venue_photo_visibility: value, updated_at: new Date().toISOString() },
    { onConflict: 'event_id' },
  );
  if (error) throw new Error(error.message);

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Save the couple's Auto Arrange preferences on the per-event floor-plan
// singleton — whichever of the two the form carries, and only those columns
// (the others keep their DB defaults / existing values):
//   · `priority_order` — the draggable seating-priority tier order (smart
//     seat-plan Phase 2). Re-validated server-side via parsePriorityOrder —
//     never trusted — and stored as a clean PriorityOrder, or null when
//     empty/malformed (→ the default order).
//   · `role_seating` — the per-role auto-seat choice (owner 2026-09-30 · "sit
//     together" or "sit with their group"), beside priority_order. Re-read
//     through parseRoleSeating — never trusted: unknown keys and values are
//     dropped (and so read as "together").
// ⚖ ONE action for both, not two: every exported server action is a Vercel
// route and the budget sits at its ceiling (lint-server-action-budget.mjs).
// Lock-gated like every seating mutation.
export async function savePriorityOrder(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('Invalid input');
  }
  const writesRoleSeating = formData.has('role_seating');
  const writesVipPlusOnes = formData.has('vip_plus_ones');
  // A form without any field keeps the historical meaning: reset the order.
  const writesPriority = formData.has('priority_order') || (!writesRoleSeating && !writesVipPlusOnes);

  const row: {
    event_id: string;
    updated_at: string;
    priority_order?: PriorityOrder | null;
    role_seating?: RoleSeating;
    vip_plus_ones?: VipPlusOneSeating;
  } = { event_id: eventId, updated_at: new Date().toISOString() };
  // 🪑 "+1s of VIP guests" (owner 2026-11-02): one of the two picks; anything else is refused, never repaired.
  if (writesVipPlusOnes) {
    const raw = formData.get('vip_plus_ones');
    if (raw !== 'beside' && raw !== 'nearest') throw new Error('Invalid input');
    row.vip_plus_ones = raw;
  }

  if (writesPriority) {
    const raw = formData.get('priority_order');
    // Iteration 0053 P4 Unit 6: re-derive tier labels from the event's role set.
    const roleSet = await resolveRoleSetForEvent(eventId);
    let parsed: PriorityOrder | null = null;
    if (typeof raw === 'string' && raw.length > 0) {
      try {
        parsed = parsePriorityOrder(JSON.parse(raw), roleSet);
      } catch {
        parsed = null;
      }
    }
    row.priority_order = parsed;
  }
  if (writesRoleSeating) {
    const raw = formData.get('role_seating');
    let parsed: RoleSeating = {};
    if (typeof raw === 'string' && raw.length > 0) {
      try {
        parsed = parseRoleSeating(JSON.parse(raw));
      } catch {
        parsed = {};
      }
    }
    row.role_seating = parsed;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const { error } = await supabase.from('event_floor_plan').upsert(row, { onConflict: 'event_id' });
  if (error) throw new Error(error.message);

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Keep-apart constraints (smart seat-plan · Phase 3). Couple-private rules that
// two guests must never share a table; the solver expands each to both guests'
// groups at solve time. Lock-gated like every seating mutation; RLS keeps them
// couple-only. Guest ids are validated as UUIDs before use in any filter.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function addKeepApart(formData: FormData) {
  const eventId = formData.get('event_id');
  const a = formData.get('guest_a_id');
  const b = formData.get('guest_b_id');
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof a !== 'string' ||
    typeof b !== 'string' ||
    !UUID_RE.test(a) ||
    !UUID_RE.test(b) ||
    a === b
  ) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const { error } = await supabase
    .from('event_seating_constraints')
    .insert({ event_id: eventId, kind: 'keep_apart', guest_a_id: a, guest_b_id: b });
  // 23505 = the unordered-pair unique index → the rule already exists (in either
  // direction); adding it again is an idempotent no-op, not an error.
  if (error && error.code !== '23505') throw new Error(error.message);

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

async function removeKeepApart(formData: FormData) {
  const eventId = formData.get('event_id');
  const a = formData.get('guest_a_id');
  const b = formData.get('guest_b_id');
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof a !== 'string' ||
    typeof b !== 'string' ||
    !UUID_RE.test(a) ||
    !UUID_RE.test(b)
  ) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  // Delete the rule regardless of which order the pair was stored in. Both ids
  // are UUID-validated above, so the PostgREST or-filter is injection-safe.
  const { error } = await supabase
    .from('event_seating_constraints')
    .delete()
    .eq('event_id', eventId)
    .or(`and(guest_a_id.eq.${a},guest_b_id.eq.${b}),and(guest_a_id.eq.${b},guest_b_id.eq.${a})`);
  if (error) throw new Error(error.message);

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

/**
 * The ONE server action for keep-apart rules: `op` = 'add' | 'remove' routes to the matching write, each exactly as it
 * was when they were two exports (the gate runs here, once, first; then UUID checks, lock, write, revalidate). Folded to hold the server-action
 * ceiling (lint-server-action-budget.mjs). The editor still calls `addSeatingConstraint` / `removeSeatingConstraint`
 * by name; `seating-writes.ts` sets `op` and calls this.
 */
export async function seatingConstraint(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const op = formData.get('op');
  if (op === 'add') return addKeepApart(formData);
  if (op === 'remove') return removeKeepApart(formData);
  throw new Error('Invalid input');
}

// Pin/unpin a seated guest (smart seat-plan · Phase 4 lock-and-fill). A locked
// seat is fixed: lockAndFill (and any future solve) seats everyone else around
// it. Lock-gated like every seating mutation.
export async function toggleSeatLock(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const guestId = formData.get('guest_id');
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof guestId !== 'string' ||
    !UUID_RE.test(guestId)
  ) {
    throw new Error('Invalid input');
  }
  const locked = formData.get('locked') === 'true';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const { error } = await supabase
    .from('event_seat_assignments')
    .update({ locked })
    .eq('event_id', eventId)
    .eq('guest_id', guestId);
  if (error) throw new Error(error.message);

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Lock-and-fill (smart seat-plan · Phase 4): keep every LOCKED seat exactly where
// it is, clear the rest, and re-seat everyone around the locked ones — honouring
// the saved priority order + keep-apart rules. "Lock the head table, fill the
// rest." Returns the keep-apart outcome so the editor can report it.
export async function lockAndFill(
  formData: FormData,
): Promise<{
  seated: number;
  totalRules: number;
  satisfiedRules: number;
  unsatisfiedRules: number;
  /** intent=preview: who comes off and who sits where — NOTHING written (the editor puts it in the waiting list). */
  cleared?: string[];
  rows?: Array<{ guest_id: string; table_id: string; seat_number: number | null }>;
}> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const lockId = lockIdFrom(formData);
  await assertSeatingLockHeld(supabase, eventId, lockId);

  const [tables, savedSeats, guests, floorPlan, memberships, constraints] = await Promise.all([
    fetchTables(supabase, eventId),
    fetchAssignments(supabase, eventId),
    guestsOrStop(supabase, eventId),
    floorPlanOrStop(supabase, eventId),
    membershipsOrStop(supabase, eventId),
    keepApartOrStop(supabase, eventId),
  ]);

  /* 🪑 Seat changes wait for Done (owner 10 Dec 2026): "Fill the rest" first asks for its plan (intent=preview) on the plan
     as DRAWN (`seats`, the waiting changes; read-only), and the editor puts it in the waiting list. Done sends it again
     with no intent: by then the changes before it are written, so the same solver plans on the same seats. */
  const preview = formData.get('intent') === 'preview';
  const assignments = preview ? seatsFromOverlay(formData.get('seats'), savedSeats, new Set(guests.map((g) => g.guest_id)), new Set(tables.map((t) => t.table_id))) : savedSeats;

  // Keep locked seats — and EVERY seat at a locked table (seat plan § 5: a locked table is kept exactly as it is);
  // clear everyone else so the solver re-seats around them. The shared rule, `seatsToClear` / `seatsThatStay`.
  // 💍 The sweetheart table and the couple are kept the same way (`arrangeKeeps`; walkthrough 29 Nov, N2).
  const roleSet = await resolveRoleSetForEvent(eventId);
  const keeps = arrangeKeeps(tables, guests, roleSet.coupleRoles);
  const cleared = seatsToClear(assignments, true, keeps.tables, keeps.guests);
  const lockedAssignments = seatsThatStay(assignments, true, keeps.tables, keeps.guests);

  const autoSeatGuestList: AutoSeatGuest[] = guests.map((g) => ({
    guest_id: g.guest_id,
    role: g.role,
    group_category: g.group_category,
    rsvp_status: g.rsvp_status,
    plus_one_of_guest_id: g.plus_one_of_guest_id,
    last_name: g.last_name,
    first_name: g.first_name,
    group_id: memberships.get(g.guest_id)?.[0] ?? null,
    seating_priority: g.seating_priority ?? null,
  }));

  const solved = solveSeatPlan({
    tables,
    guests: autoSeatGuestList,
    assignments: lockedAssignments, // locked = fixed context the solver fills around
    stage: { x: floorPlan.stage_x, y: floorPlan.stage_y },
    priorityOrder: floorPlan.priority_order,
    constraints,
    groupMembers: memberships,
    // Iteration 0053 P4 Unit 6: tier by the event's role set (wedding → identical).
    roleSet,
    groupAdjacency: await fetchGroupAdjacency(supabase, eventId),
    roleSeating: floorPlan.role_seating,
    autoSeat: { vipPlusOnes: floorPlan.vip_plus_ones, room: seatRoomPoints(floorPlan) },
  });
  // 🛡 The independent check (lib/seat-plan-validator.ts) BEFORE anything is taken off: a refused plan changes nothing.
  if (
    checkAutoSeatPlan({
      tables,
      guests: autoSeatGuestList,
      existing: lockedAssignments,
      added: solved.assignments,
      nearestVipPlusOnes: floorPlan.vip_plus_ones === 'nearest',
    }).length > 0
  ) {
    logQueryError('lockAndFill.validator', { message: 'plan refused' }, { event_id: eventId }, 'will_throw');
    throw new Error("Couldn't make a plan. Nothing changed.");
  }
  if (preview) {
    return {
      seated: solved.assignments.length,
      totalRules: solved.totalRules,
      satisfiedRules: solved.satisfiedCount,
      unsatisfiedRules: solved.violations.length,
      cleared: cleared.map((r) => r.guest_id),
      rows: solved.assignments.map((r) => ({ guest_id: r.guest_id, table_id: r.table_id, seat_number: r.seat_number })),
    };
  }
  if (cleared.length > 0) {
    const { error: delErr } = await supabase
      .from('event_seat_assignments')
      .delete()
      .eq('event_id', eventId)
      .eq('locked', false)
      .in('guest_id', cleared.map((r) => r.guest_id));
    if (delErr) throw new Error(delErr.message);
  }
  if (solved.assignments.length > 0) {
    const { error } = await supabase.from('event_seat_assignments').insert(
      solved.assignments.map((r) => ({
        event_id: eventId,
        table_id: r.table_id,
        guest_id: r.guest_id,
        seat_number: r.seat_number,
        // 🪑 Fill around locked seats — placed by the solver (lib/seat-why.ts).
        ...placedByAuto(),
      })),
    );
    if (error) throw new Error(error.message);
  }

  await refreshSeatingLock(supabase, lockId);
  revalidatePath(`/dashboard/${eventId}/seating`);
  return {
    seated: solved.assignments.length,
    totalRules: solved.totalRules,
    satisfiedRules: solved.satisfiedCount,
    unsatisfiedRules: solved.violations.length,
  };
}

export async function updateTablePosition(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const tableId = formData.get('table_id');
  const xRaw = formData.get('x_pos');
  const yRaw = formData.get('y_pos');
  if (
    typeof eventId !== 'string' ||
    typeof tableId !== 'string' ||
    typeof xRaw !== 'string' ||
    typeof yRaw !== 'string'
  ) {
    throw new Error('Invalid input');
  }
  const x = Number(xRaw);
  const y = Number(yRaw);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error('Position must be numeric');
  }
  // Positions are stored as percent of the canvas; on the free auto-grow board
  // they can exceed 0–100 (the board grows outward as tables are added), so
  // clamp only to a generous safety range, not the viewport.
  const clampedX = Math.max(-300, Math.min(900, x));
  const clampedY = Math.max(-300, Math.min(900, y));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const { error } = await supabase
    .from('event_tables')
    .update({ x_pos: clampedX, y_pos: clampedY, updated_at: new Date().toISOString() })
    .eq('table_id', tableId)
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

export async function unassignGuest(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const guestId = formData.get('guest_id');
  if (typeof eventId !== 'string' || typeof guestId !== 'string') {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  /* 🧑‍🤝‍🧑 `also` = the +1s who leave the seat with this guest (seat plan R3) — one delete, so the pair never splits. A list
     past the cap (`SEAT_WRITE_MAX`, one guest + the rest also) is REFUSED, never truncated. */
  const also = String(formData.get('also') ?? '').split(',').filter(Boolean);
  if (also.length > SEAT_WRITE_MAX - 1) throw new Error('Too many guests in one write');
  if (also.some((id) => !UUID_RE.test(id))) throw new Error('Invalid input');
  const everyone = [guestId, ...also];
  // 🔒 #17: a locked seat is never taken off by a hand (Clear all keeps its own `keep_locked` rule).
  if ((await lockedSeatGuests(supabase, eventId, everyone)).length > 0) {
    revalidatePath(`/dashboard/${eventId}/seating`);
    return SEAT_LOCKED_REFUSAL;
  }

  const { error } = await supabase
    .from('event_seat_assignments')
    .delete()
    .eq('event_id', eventId)
    .in('guest_id', everyone);
  if (error) throw new Error(error.message);

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
  return undefined;
}

// Set a table's orientation (0–359°). Lets couples rotate a table so wedges /
// banquets can be connected edge-to-edge into custom patterns.
export async function updateTableRotation(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const tableId = formData.get('table_id');
  const degRaw = formData.get('rotation_deg');
  if (typeof eventId !== 'string' || typeof tableId !== 'string' || typeof degRaw !== 'string') {
    throw new Error('Invalid input');
  }
  const n = Number(degRaw);
  if (!Number.isFinite(n)) throw new Error('Rotation must be numeric');
  const rotation = ((Math.round(n) % 360) + 360) % 360; // normalise to 0–359

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const { error } = await supabase
    .from('event_tables')
    .update({ rotation_deg: rotation, updated_at: new Date().toISOString() })
    .eq('table_id', tableId)
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Atomic connective-weld persist (Sync verdict 2026-07-16 · § 5 · GUN C). A
// connective snap changes BOTH a table's position AND rotation; persisting them
// as two separate writes (an instant rotation + a deferred position) left the DB
// holding a wedge "rotated-as-if-joined but standing at its pre-drag spot" if the
// editor was abandoned before Save — the owner's screenshot. `commitWeld` writes
// every welded table's (x_pos, y_pos, rotation_deg) in ONE round trip, so the DB
// never holds a half-applied gesture. It does NOT write `link_group_id` (honors
// the owner-locked "positioning, NOT linking" ruling). Additive — the plain
// `updateTablePosition`/`updateTableRotation` paths (#3307/#3317) are untouched.
// Rule: any gesture that changes both pos and rot persists both atomically or
// neither. Payload: JSON `poses` = [{ tableId, xPct, yPct, rotationDeg }, ...].
export async function commitWeld(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const posesRaw = formData.get('poses');
  if (typeof eventId !== 'string' || typeof posesRaw !== 'string') {
    throw new Error('Invalid input');
  }
  let poses: Array<{ tableId: string; xPct: number; yPct: number; rotationDeg: number }>;
  try {
    poses = JSON.parse(posesRaw);
  } catch {
    throw new Error('Invalid poses payload');
  }
  if (!Array.isArray(poses) || poses.length === 0) throw new Error('Empty weld batch');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const lockId = lockIdFrom(formData);
  await assertSeatingLockHeld(supabase, eventId, lockId);

  const clean = weldPoses(poses);
  // 🪑 ONE write (seating QA #9108): `commit_weld` re-checks the lock and saves every piece in one transaction, so a
  // failure midway never leaves half a set moved. Only when the function is not deployed yet (a preview build ahead of
  // its migration) does it fall back to the old one-row-at-a-time writes.
  const { error: rpcError } = await supabase.rpc('commit_weld', { p_event_id: eventId, p_lock_id: lockId, p_poses: clean });
  if (rpcError) {
    if (/seating_lock_not_held/.test(rpcError.message ?? '')) throw new SeatingLockError();
    if (!isMissingRelationError(rpcError)) throw new Error(rpcError.message);
    logQueryError('seating.commitWeld.commit_weld', rpcError, { event_id: eventId }, 'graceful_degrade');
    const now = new Date().toISOString();
    for (const p of clean) {
      const { error } = await supabase
        .from('event_tables')
        .update({ x_pos: p.xPct, y_pos: p.yPct, rotation_deg: p.rotationDeg, updated_at: now })
        .eq('table_id', p.tableId)
        .eq('event_id', eventId);
      if (error) throw new Error(error.message);
    }
  }

  await refreshSeatingLock(supabase, lockId);
  revalidateTablePositions(eventId);
}

/** Validate and clamp a weld batch — same clamps as updateTablePosition/updateTableRotation (contract §§ 1,3). */
function weldPoses(poses: unknown[]): Array<{ tableId: string; xPct: number; yPct: number; rotationDeg: number }> {
  return poses.map((raw) => {
    const p = raw as { tableId?: unknown; xPct?: unknown; yPct?: unknown; rotationDeg?: unknown } | null;
    if (typeof p?.tableId !== 'string') throw new Error('Invalid weld pose');
    const x = Number(p.xPct);
    const y = Number(p.yPct);
    const deg = Number(p.rotationDeg);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(deg)) {
      throw new Error('Weld pose must be numeric');
    }
    return {
      tableId: p.tableId,
      xPct: Math.max(-300, Math.min(900, x)),
      yPct: Math.max(-300, Math.min(900, y)),
      rotationDeg: ((Math.round(deg) % 360) + 360) % 360,
    };
  });
}

/** Every screen that draws the tables where they stand: the seating editor and Guests › Seats (the plan view). */
function revalidateTablePositions(eventId: string) {
  revalidatePath(`/dashboard/${eventId}/seating`);
  revalidatePath(`/dashboard/${eventId}/guests`);
}

// ---------------------------------------------------------------------------
// 🪑 A JOINED SET OR A SERPENTINE IS ONE TABLE (seat plan BUILD-PLAN § 4 row 5 · DECISION_LOG 2026-12-02 rulings 4–5).
// Its seats are shared EVENLY over its tables (the extra seats on the first ones), it seats up to 20 (a set already
// over 20 is kept, never trimmed, and can't grow), and a serpentine grows a curved piece every 5 seats and drops its
// empty end piece. The rules are `lib/seat-plan-engine/sets.ts`; this writes them. Folded into the existing actions
// (`updateTableType`, `linkTables`): no new server action.
// ---------------------------------------------------------------------------
type UnitRefusal = { refusedWhy: string };
type UnitDone = { unseated: number; seated: number; notSeated: number; pieces: number; addedTableIds: string[] };

/** A new serpentine piece's spot, computed by the editor (it holds the room's measures and the overlap oracle). */
type NewPiece = { xPct: number; yPct: number; rotationDeg: number };

function parseNewPieces(raw: FormDataEntryValue | null): NewPiece[] | null {
  if (typeof raw !== 'string' || raw.length === 0) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v) || v.length > 4) return null;
    const out: NewPiece[] = [];
    for (const x of v) {
      const xPct = Number((x as NewPiece).xPct);
      const yPct = Number((x as NewPiece).yPct);
      const rotationDeg = Number((x as NewPiece).rotationDeg);
      if (![xPct, yPct, rotationDeg].every(Number.isFinite)) return null;
      out.push({ xPct: Math.max(-300, Math.min(900, xPct)), yPct: Math.max(-300, Math.min(900, yPct)), rotationDeg: ((Math.round(rotationDeg) % 360) + 360) % 360 });
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Set a unit's seats to `total`, shared evenly, and seat `newcomers` in the chairs after everyone already there.
 * `room` orders the members along the plan. Returns a plain refusal, a locked-seat refusal, or what was done.
 */
async function writeUnitSeats(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  read: { tables: Awaited<ReturnType<typeof fetchTables>>; assignments: Awaited<ReturnType<typeof fetchAssignments>>; room: { w: number; d: number } },
  tableId: string,
  total: number,
  opts: { newPieces?: NewPiece[]; newcomers?: string[]; current?: number; sides?: SerpentineSides },
): Promise<UnitRefusal | SeatLockedRefusal | UnitDone> {
  const t = read.tables.find((x) => x.table_id === tableId);
  if (!t) throw new Error('Table not found');
  const unit = t.link_group_id ? read.tables.filter((x) => x.link_group_id === t.link_group_id) : [t];
  const ordered = orderUnitMembers(unit, (m) =>
    m.x_pos == null || m.y_pos == null ? null : metricPoseM(m, Number(m.x_pos), Number(m.y_pos), read.room),
  );
  const ids = new Set(ordered.map((m) => m.table_id));
  const seatedHere = read.assignments.filter((a) => ids.has(a.table_id));
  const newPieces = opts.newPieces ?? [];
  // The rules (the cap, the even split, the pieces, who sits where) are the engine's ONE plan (lib/seat-plan-engine/sets.ts).
  // 🪑 The free chairs are taken in the plan's walking order (`unitResizeWalk`, the ONE chair order's), chair 1 first.
  const walkOf = unitResizeWalk(
    unit,
    (m) => storedPoseM(m, read.room),
    newPieces.map((p) => storedPoseM({ x_pos: p.xPct, y_pos: p.yPct, rotation_deg: p.rotationDeg }, read.room)),
  );
  const resize = planUnitResize(ordered, seatedHere, total, {
    current: opts.current,
    sides: opts.sides,
    newPieces: newPieces.length,
    newcomers: opts.newcomers ?? [],
    walkOf,
  });
  if ('refusedWhy' in resize) return { refusedWhy: resize.refusedWhy };
  if ('refusedLocked' in resize) return SEAT_LOCKED_REFUSAL;
  const { slots, drop, plan, sides, keepLinked } = resize;

  // 1 · new serpentine pieces, joined to the serpentine (it becomes one table: one name, one count).
  const now = new Date().toISOString();
  const lead = ordered[0]!;
  const groupId = t.link_group_id ?? (slots.length - drop.length > 1 ? crypto.randomUUID() : null);
  const groupLabel = t.link_group_label ?? (groupId ? lead.table_label : null);
  const addedTableIds: string[] = [];
  if (newPieces.length > 0) {
    const sortBase = Math.max(...read.tables.map((x) => x.sort_order ?? 0)) + 1;
    const { data: made, error: addErr } = await supabase
      .from('event_tables')
      .insert(
        newPieces.map((p, j) => ({
          event_id: eventId,
          table_label: lead.table_label,
          label_is_auto: lead.label_is_auto === true,
          table_type: 'serpentine' as TableType,
          capacity: slots.find((s) => s.tableId === `new-${j}`)!.chairs,
          sort_order: sortBase + j,
          x_pos: p.xPct,
          y_pos: p.yPct,
          rotation_deg: p.rotationDeg,
          serpentine_sides: sides,
          link_group_id: groupId,
          link_group_label: groupLabel,
        })),
      )
      .select('table_id,sort_order');
    if (addErr) throw new Error(addErr.message);
    const bySort = [...(made ?? [])].sort((a, b) => (a.sort_order as number) - (b.sort_order as number));
    bySort.forEach((r) => addedTableIds.push(r.table_id as string));
  }
  const realId = (id: string) => (id.startsWith('new-') ? addedTableIds[Number(id.slice(4))]! : id);

  // 2 · each kept member's chairs, and the link that makes them one table (or none, when one piece is left).
  for (const s of slots) {
    if (!s.write) continue;
    const { error } = await supabase
      .from('event_tables')
      .update({
        capacity: s.write.capacity,
        removed_seats: s.write.removed_seats,
        ...(s.write.serpentine_sides ? { serpentine_sides: s.write.serpentine_sides } : {}),
        ...(keepLinked ? { link_group_id: groupId, link_group_label: groupLabel } : { link_group_id: null, link_group_label: null }),
        updated_at: now,
      })
      .eq('event_id', eventId)
      .eq('table_id', s.tableId);
    if (error) throw new Error(error.message);
  }

  // 3 · who moves to another chair of the same table (never a chair someone keeps), then who is newly seated.
  for (const m of plan.moves) {
    const { error } = await supabase
      .from('event_seat_assignments')
      .update({ table_id: realId(m.table_id), seat_number: m.seat })
      .eq('event_id', eventId)
      .eq('guest_id', m.guest_id);
    if (error) throw new Error(error.message);
  }
  if (plan.seats.length > 0) {
    const { error } = await supabase.from('event_seat_assignments').upsert(
      plan.seats.map((x) => ({ event_id: eventId, table_id: realId(x.table_id), guest_id: x.guest_id, seat_number: x.seat, ...placedByCouple() })),
      { onConflict: 'event_id,guest_id' },
    );
    if (error) throw new Error(error.message);
  }

  // 4 · the serpentine's empty end pieces go (everyone in them has moved up).
  if (drop.length > 0) {
    const { error } = await supabase.from('event_tables').delete().eq('event_id', eventId).in('table_id', drop);
    if (error) throw new Error(error.message);
  }
  return { unseated: 0, seated: plan.seats.length, notSeated: plan.notSeated.length, pieces: slots.length - drop.length, addedTableIds };
}

// Change a table's STYLE/type (owner-directed 2026-06-13: "they picked long
// table, then decided to make them round tables — give them the right to do
// so"). Capacity resets to the new type's seat count and the geometry changes,
// so deleted-chair state (removed_seats) is cleared and any guest sitting in a
// chair that no longer exists is returned to the unseated pool. Position +
// label are kept. Returns how many guests were unseated so the editor can say.
export type UpdateTableTypeResult = {
  unseated: number;
  /** 🪑 A plain line saying why the change was refused (the 20-seat cap, a seat someone sits in). Nothing was saved. */
  refusedWhy?: string;
  /** A unit's seats: people newly seated, people who found no chair, the serpentine's pieces, the pieces it grew. */
  seated?: number;
  notSeated?: number;
  pieces?: number;
  addedTableIds?: string[];
};

export async function updateTableType(
  formData: FormData,
): Promise<UpdateTableTypeResult | (UpdateTableTypeResult & SeatLockedRefusal)> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const tableId = formData.get('table_id');
  const newType = formData.get('table_type');
  if (typeof eventId !== 'string' || typeof tableId !== 'string' || !isValidTableType(newType)) {
    throw new Error('Invalid input');
  }

  /* 🪑 A UNIT'S SEATS (seat plan BUILD-PLAN § 4 row 5): `unit_seats` = the seats a joined set or a serpentine should
     have, shared evenly over its tables; a serpentine grows or drops pieces (`new_pieces` = where the editor placed the
     new ones). `seat_guest_ids` = people seated at it in the same write (seating more people grows a serpentine). */
  const unitRaw = formData.get('unit_seats');
  if (typeof unitRaw === 'string' && unitRaw.length > 0) {
    const want = Number(unitRaw);
    if (!Number.isInteger(want) || want < 1 || want > 64) throw new Error('Invalid input');
    const newPieces = parseNewPieces(formData.get('new_pieces'));
    if (newPieces === null) throw new Error('Invalid input');
    let newcomers: string[] = [];
    try {
      const v = JSON.parse(String(formData.get('seat_guest_ids') ?? '[]')) as unknown;
      newcomers = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && UUID_RE.test(x)).slice(0, SEAT_WRITE_MAX) : [];
    } catch {
      throw new Error('Invalid input');
    }
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect('/login');
    await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));
    if ((await lockedSeatGuests(supabase, eventId, newcomers)).length > 0) {
      revalidatePath(`/dashboard/${eventId}/seating`);
      return { unseated: 0, ...SEAT_LOCKED_REFUSAL };
    }
    const [tables, assignments, floorPlan] = await Promise.all([
      fetchTables(supabase, eventId),
      fetchAssignments(supabase, eventId),
      fetchFloorPlan(supabase, eventId),
    ]);
    // 🪑 `serpentine_sides` = one side or both (a serpentine only); the same write re-spreads its seats and pieces.
    const sidesRaw = formData.get('serpentine_sides');
    if (sidesRaw !== null && sidesRaw !== 'one' && sidesRaw !== 'both') throw new Error('Invalid input');
    const sides = sidesRaw === 'one' || sidesRaw === 'both' ? sidesRaw : undefined;
    const res = await writeUnitSeats(supabase, eventId, { tables, assignments, room: roomBoxM(floorPlan) }, tableId, want, { newPieces, newcomers, sides });
    if ('refusedWhy' in res) return { unseated: 0, refusedWhy: res.refusedWhy };
    if ('refused' in res) return { unseated: 0, ...SEAT_LOCKED_REFUSAL };
    await refreshSeatingLock(supabase, lockIdFrom(formData));
    revalidatePath(`/dashboard/${eventId}/seating`);
    return res;
  }
  // ⬛ A square chooses its count (4–12): a `capacity` sent with a square sets it, and the chairs re-spread.
  // 🪑 Any other shape: a `capacity` sent sets its chair count up to what the shape seats (+ grows a Round 10 made with
  // 4 — owner 5 Dec 2026, walk ruling 1). Without one, a style change resets to its catalog count, as before.
  const capacityRaw = formData.get('capacity');
  const newCapacity =
    typeof capacityRaw === 'string' && capacityRaw.length > 0
      ? clampSeatsOfType(newType, Number(capacityRaw))
      : TABLE_TYPE_CATALOG.find((t) => t.type === newType)?.defaultCapacity ?? 8;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  /* 🪑 A table in a joined set: the set seats up to 20, and after the change its seats are shared evenly again. */
  const [allTables, floorForSet] = await Promise.all([fetchTables(supabase, eventId), fetchFloorPlan(supabase, eventId)]);
  const me = allTables.find((x) => x.table_id === tableId);
  const set = me?.link_group_id ? allTables.filter((x) => x.link_group_id === me.link_group_id) : [];
  let setTotal: number | null = null;
  if (me && set.length > 1) {
    const current = unitSeats(set);
    const next = current - effectiveCapacity(me.capacity, me.removed_seats) + newCapacity;
    const after = set.map((m) => (m.table_id === tableId ? { ...m, table_type: newType } : m));
    const why = seatCapRefusal(current, next, unitKindOf(after));
    if (why) return { unseated: 0, refusedWhy: why };
    setTotal = next;
  }
  const spreadSet = async () => {
    if (setTotal === null) return;
    const [tablesNow, assignmentsNow] = await Promise.all([fetchTables(supabase, eventId), fetchAssignments(supabase, eventId)]);
    const spread = await writeUnitSeats(supabase, eventId, { tables: tablesNow, assignments: assignmentsNow, room: roomBoxM(floorForSet) }, tableId, setTotal, { current: setTotal });
    if ('refusedWhy' in spread || 'refused' in spread) {
      logQueryError('seating.updateTableType.spread', { message: 'refusedWhy' in spread ? spread.refusedWhy : 'locked seat' }, { event_id: eventId }, 'graceful_degrade');
    }
  };

  // Guests sitting in a chair index that the new (smaller) shape no longer has
  // are unseated. Chairs 0..newCapacity-1 keep their occupant; null-seat rows
  // (dropped on the table without a specific chair) beyond capacity also clear.
  const assignments = await fetchAssignments(supabase, eventId);
  const here = assignments.filter((a) => a.table_id === tableId);
  // ⬛ Into a square: guests whose chair goes away MOVE to a chair that stays (never dropped silently);
  // only a true surplus is unseated. A locked guest is never moved.
  if (newType === 'square') {
    const plan = planSquareResize(here, newCapacity);
    const touched = new Set([...plan.unseat, ...plan.moves.map((m) => m.guest_id)]);
    if (here.filter((a) => touched.has(a.guest_id)).some((a) => a.locked)) {
      revalidatePath(`/dashboard/${eventId}/seating`);
      return { unseated: 0, ...SEAT_LOCKED_REFUSAL };
    }
    if (plan.unseat.length > 0) {
      const { error: delErr } = await supabase
        .from('event_seat_assignments')
        .delete()
        .eq('event_id', eventId)
        .eq('table_id', tableId)
        .in('guest_id', plan.unseat);
      if (delErr) throw new Error(delErr.message);
    }
    for (const m of plan.moves) {
      const { error: mvErr } = await supabase
        .from('event_seat_assignments')
        .update({ seat_number: m.seat })
        .eq('event_id', eventId)
        .eq('table_id', tableId)
        .eq('guest_id', m.guest_id);
      if (mvErr) throw new Error(mvErr.message);
    }
    const { error: sqErr } = await supabase
      .from('event_tables')
      .update({ table_type: newType, capacity: newCapacity, removed_seats: [], updated_at: new Date().toISOString() })
      .eq('table_id', tableId)
      .eq('event_id', eventId);
    if (sqErr) throw new Error(sqErr.message);
    await spreadSet();
    await refreshSeatingLock(supabase, lockIdFrom(formData));
    revalidatePath(`/dashboard/${eventId}/seating`);
    return { unseated: plan.unseat.length };
  }
  const toUnseat = here.filter(
    (a) => a.seat_number === null || a.seat_number < 0 || a.seat_number >= newCapacity,
  );
  // If everyone has a low seat number but there are simply MORE of them than
  // the new capacity, drop the surplus (highest seat numbers first).
  const keep = here.filter((a) => !toUnseat.includes(a));
  const surplus = keep
    .slice()
    .sort((a, b) => (b.seat_number ?? 0) - (a.seat_number ?? 0))
    .slice(0, Math.max(0, keep.length - newCapacity));
  const unseatIds = [...toUnseat, ...surplus].map((a) => a.guest_id);
  // 🔒 #17: a shape that would take a locked guest's chair is refused — the table keeps its shape.
  if ([...toUnseat, ...surplus].some((a) => a.locked)) {
    revalidatePath(`/dashboard/${eventId}/seating`);
    return { unseated: 0, ...SEAT_LOCKED_REFUSAL };
  }

  if (unseatIds.length > 0) {
    const { error: delErr } = await supabase
      .from('event_seat_assignments')
      .delete()
      .eq('event_id', eventId)
      .eq('table_id', tableId)
      .in('guest_id', unseatIds);
    if (delErr) throw new Error(delErr.message);
  }

  const { error } = await supabase
    .from('event_tables')
    .update({
      table_type: newType,
      capacity: newCapacity,
      removed_seats: [],
      updated_at: new Date().toISOString(),
    })
    .eq('table_id', tableId)
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);

  await spreadSet();
  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
  return { unseated: unseatIds.length };
}

// Delete or restore a single chair at a table (toggles membership of
// removed_seats). Clears the edge where two tables connect. Refuses to delete a
// seat that's currently occupied — unseat the guest first.
export async function setTableSeat(formData: FormData): Promise<{ refusedWhy: string } | void> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const tableId = formData.get('table_id');
  const seatRaw = formData.get('seat_number');
  const removed = formData.get('removed') === 'true';
  if (typeof eventId !== 'string' || typeof tableId !== 'string' || typeof seatRaw !== 'string') {
    throw new Error('Invalid input');
  }
  const seat = Number(seatRaw);
  if (!Number.isInteger(seat) || seat < 0 || seat >= 64) throw new Error('Invalid seat');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const [tables, assignments] = await Promise.all([
    fetchTables(supabase, eventId),
    fetchAssignments(supabase, eventId),
  ]);
  const table = tables.find((t) => t.table_id === tableId);
  // Deleted meanwhile: said, not thrown, and the plan reads its tables again, so Try again leaves this chair out.
  if (!table) {
    revalidatePath(`/dashboard/${eventId}/seating`);
    return { refusedWhy: 'that table is no longer on the plan' };
  }

  // Can't delete a chair someone is sitting in.
  if (removed) {
    const occupied = assignments.some((a) => a.table_id === tableId && a.seat_number === seat);
    if (occupied) throw new Error('Unseat the guest before removing this chair');
  }

  // 🪑 A chair brought back at a joined set counts toward the set's 20 (owner 2 Dec 2026); a set past it is kept, never grown.
  if (!removed && table.link_group_id && removedSeatSet(table.removed_seats, table.capacity).has(seat)) {
    const unit = tables.filter((x) => x.link_group_id === table.link_group_id);
    const cur = unitSeats(unit);
    const why = seatCapRefusal(cur, cur + 1, unitKindOf(unit));
    if (why) return { refusedWhy: why };
  }

  const next = new Set(removedSeatSet(table.removed_seats, table.capacity));
  if (removed) next.add(seat);
  else next.delete(seat);

  const { error } = await supabase
    .from('event_tables')
    .update({ removed_seats: [...next].sort((a, b) => a - b), updated_at: new Date().toISOString() })
    .eq('table_id', tableId)
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// 🖨 Printing the table signs — stamps ONLY the tables' sign sheets
// (`event_tables.qr_published_at`, "this sign was run off"), never the floor
// plan's `published_at`. Owner 2026-09-30: "seatplan will show on the date of
// the event" — guests' seats open by themselves on the day, and `published_at`
// is now the couple's "Show guests their seats early" switch. Printing signs
// weeks ahead is normal, so it must not quietly open seats to guests early.
// Idempotent; qr_tokens are never re-rolled (publishSeating's own contract).
export async function stampTableSigns(formData: FormData): Promise<{ stamped: number }> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('Invalid input');
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const now = new Date().toISOString();
  const { data: stamped, error } = await supabase
    .from('event_tables')
    .update({ qr_published_at: now, updated_at: now })
    .eq('event_id', eventId)
    .select('table_id');
  if (error) throw new Error(error.message);
  revalidatePath(`/dashboard/${eventId}/seating`);
  revalidatePath(`/dashboard/${eventId}/seating/print`);
  return { stamped: stamped?.length ?? 0 };
}

// Publish the seating pack: stamp every table + the floor plan as published so
// the print pack (table sign sheets carrying each table's QR, + guest place
// cards) is ready for the venue. Idempotent — table qr_tokens already exist from
// creation and are NEVER re-rolled here (a sign already at the venue keeps
// working); publishing only stamps the "last published" timestamps. Returns the
// table count so the editor can confirm. RLS scopes every write to the couple.
export async function publishSeating(formData: FormData): Promise<{ published: number }> {
  await refuseLimitedHelper(formData.get('event_id'), null);
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const now = new Date().toISOString();

  // Stamp all of the event's tables (RLS limits this to the couple's own event).
  const { data: stamped, error: tablesErr } = await supabase
    .from('event_tables')
    .update({ qr_published_at: now, updated_at: now })
    .eq('event_id', eventId)
    .select('table_id');
  if (tablesErr) throw new Error(tablesErr.message);

  // Stamp the per-event floor-plan singleton (create the row if it doesn't exist
  // yet, preserving the default stage/entrance positions).
  const { error: planErr } = await supabase
    .from('event_floor_plan')
    .upsert({ event_id: eventId, published_at: now, updated_at: now }, { onConflict: 'event_id' });
  if (planErr) throw new Error(planErr.message);

  revalidatePath(`/dashboard/${eventId}/seating`);
  revalidatePath(`/dashboard/${eventId}/seating/print`);
  return { published: stamped?.length ?? 0 };
}

// Take the plan back down. The MISSING HALF of publishSeating, and the reason
// it had to exist: `event_floor_plan.published_at IS NOT NULL` is the ONLY
// condition `public_venue_scene` checks before it serves the room, the tables,
// the booths and which seats are taken (20270224160000_public_venue_scene.sql —
// a draft plan gets `{published:false}` and nothing else). Publishing stamped
// it; NOTHING in the codebase had ever cleared it, so a couple who published
// once could not make their reception private again. The only escape was
// flipping the whole celebration to private, which also takes down their
// landing page — a far bigger hammer than "not yet, actually".
//
// 🔑 THIS CLEARS THE PUBLIC GATE ONLY, AND DELIBERATELY LEAVES THE PRINT PACK
// ALONE. `event_tables.qr_published_at` records that a table's sign sheet was
// run off; those signs are already standing at the venue and their qr_tokens
// are never re-rolled (publishSeating's own contract). Un-stamping them would
// state something untrue — that the pack was never printed — to undo something
// it has no bearing on. A guest scanning a printed sign still reaches their
// seat; what stops is the public 3D walk.
//
// UPDATE, never upsert: no row means nothing was ever published, and writing
// one to say "not published" is a row nobody asked for. RLS scopes the write to
// the couple. Returns whether a published row was actually found, so the editor
// can tell "taken down" from "it already wasn't up".
export async function unpublishSeating(formData: FormData): Promise<{ wasPublished: boolean }> {
  await refuseLimitedHelper(formData.get('event_id'), null);
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: cleared, error } = await supabase
    .from('event_floor_plan')
    .update({ published_at: null, updated_at: new Date().toISOString() })
    .eq('event_id', eventId)
    .not('published_at', 'is', null)
    .select('event_id');
  if (error) throw new Error(error.message);

  revalidatePath(`/dashboard/${eventId}/seating`);
  revalidatePath(`/dashboard/${eventId}/seating/print`);
  return { wasPublished: (cleared?.length ?? 0) > 0 };
}

// 🪑 Mark a table VIP, or not (owner 2026-11-02, "VIP Table/s will be identified"): the table's own setting on Seats.
// One guarded UPDATE under the couple's RLS; a refused or zero-row write throws so the switch goes back.
// NOT exported: it rides `updateTableLabel`'s route (a form with `is_vip` and no `table_label`) — every exported
// server action is a Vercel route and the budget (scripts/lint-server-action-budget.mjs) is full.
async function updateTableVip(formData: FormData) {
  const eventId = formData.get('event_id');
  const tableId = formData.get('table_id');
  // 🪑 The table's other two settings share this route (seat plan § 4.7 / § 6): Kind ▾ (`table_kind`) and the table
  // lock (`table_locked`, the preview's 🔒 and This table ▾).
  if (typeof eventId === 'string' && typeof tableId === 'string' && (formData.has('table_kind') || formData.has('table_locked'))) {
    return updateTableKindOrLock(formData, eventId, tableId);
  }
  const vipRaw = formData.get('is_vip');
  if (typeof eventId !== 'string' || typeof tableId !== 'string' || (vipRaw !== 'true' && vipRaw !== 'false')) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  // 🪑 The table's kind is the VIP read now (seat plan § 6); `is_vip` is written in step until a cleanup drops it.
  // Turning VIP off returns only a VIP table to Regular — an Elders or Spare table keeps its kind.
  const vip = vipRaw === 'true';
  const { data: was, error: wasErr } = await supabase
    .from('event_tables')
    .select('table_kind')
    .eq('table_id', tableId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (wasErr) throw new Error(wasErr.message);
  if (!was) throw new Error('That table was not saved — it may have been removed.');
  const wasKind = (was as { table_kind?: string | null }).table_kind ?? 'regular';
  const kind = vip ? 'vip' : wasKind === 'vip' ? 'regular' : wasKind;
  const { data, error } = await supabase
    .from('event_tables')
    .update({ is_vip: vip, table_kind: kind, updated_at: new Date().toISOString() })
    .eq('table_id', tableId)
    .eq('event_id', eventId)
    .select('table_id');
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error('That table was not saved — it may have been removed.');

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

/**
 * 🪑 Kind ▾ and the table lock (seat plan § 4.7 / § 6). One guarded UPDATE under the couple's RLS; a refused or
 * zero-row write throws so the control goes back. `is_vip` is written in step with the kind until a cleanup drops it.
 */
async function updateTableKindOrLock(formData: FormData, eventId: string, tableId: string) {
  const patch: { table_kind?: TableKind; is_vip?: boolean; locked?: boolean } = {};
  if (formData.has('table_kind')) {
    const raw = formData.get('table_kind');
    if (raw !== 'regular' && raw !== 'vip' && raw !== 'elders' && raw !== 'spare') throw new Error('Invalid input');
    patch.table_kind = raw;
    patch.is_vip = raw === 'vip';
  }
  if (formData.has('table_locked')) {
    const raw = formData.get('table_locked');
    if (raw !== 'true' && raw !== 'false') throw new Error('Invalid input');
    patch.locked = raw === 'true';
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));
  const { data, error } = await supabase
    .from('event_tables')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('table_id', tableId)
    .eq('event_id', eventId)
    .select('table_id');
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error('That table was not saved — it may have been removed.');
  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Rename a table (the per-table popup's inline rename, the Name row). Mirrors
// updateTableRotation: a single guarded UPDATE under the couple's RLS. Trim + up to 64 chars, matching createTable.
// 🪑 Table names (seat plan § 4.3, owner R6): a typed name is the host's (`label_is_auto = false`) and never changes
// when guests move; an EMPTY name returns the table to its auto name (`label_is_auto = true`, its default label back
// to "Table N"); a name another table already shows is refused (`hostNameClash`, lib/table-auto-name.ts).
export async function updateTableLabel(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  // 🪑 The table's other own setting — VIP or not — shares this route (see updateTableVip).
  if ((formData.has('is_vip') || formData.has('table_kind') || formData.has('table_locked')) && !formData.has('table_label')) {
    return updateTableVip(formData);
  }
  const eventId = formData.get('event_id');
  const tableId = formData.get('table_id');
  const labelRaw = formData.get('table_label');
  if (typeof eventId !== 'string' || typeof tableId !== 'string' || typeof labelRaw !== 'string') {
    throw new Error('Invalid input');
  }
  // Strip control characters (NULL/newline/tab/…) — they'd survive into the
  // printed sign sheets and break the HTML layout. esc() covers entities only.
  // eslint-disable-next-line no-control-regex
  const typed = labelRaw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  if (typed.length > 64) throw new Error('Label must be 1–64 chars');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  // The plan as it stands, for the clash check and the auto name's default label. A refused read stops here.
  const [tables, seats] = await Promise.all([fetchTables(supabase, eventId), fetchAssignments(supabase, eventId)]);
  const names = await readTableDisplayNames(supabase, eventId, tables, seats);
  // Unchanged is no rename (`renameWrites`): the name the table already shows writes nothing, so an auto table never
  // turns into a host-named one by a field that was only focused. `shown` = what the host's own plan showed: seats still
  // waiting for Done can name a table there before they are saved here.
  const own = tables.find((t) => t.table_id === tableId);
  const shownRaw = formData.get('shown');
  const shown = typeof shownRaw === 'string' && shownRaw.length > 0 ? shownRaw : names.get(tableId);
  if (!own || renameWrites(own, typed, shown) === 'none') return;
  const clash = hostNameClash(tableId, typed, names);
  if (clash) throw new Error(clash);
  const label = typed.length > 0 ? typed : autoDefaultLabel(tableId, tables);

  const { error } = await supabase
    .from('event_tables')
    .update({ table_label: label, label_is_auto: typed.length === 0, updated_at: new Date().toISOString() })
    .eq('table_id', tableId)
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);

  // Renaming a linked table renames the UNIT: keep link_group_label in sync
  // across the whole group so the shared sign + badges follow the new name.
  const { data: row } = await supabase
    .from('event_tables')
    .select('link_group_id')
    .eq('table_id', tableId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (row?.link_group_id) {
    const { error: syncErr } = await supabase
      .from('event_tables')
      // 🪑 …and who named it: a linked run is one table with one name (lib/table-auto-name.ts reads its lead).
      .update({ link_group_label: label, label_is_auto: typed.length === 0, updated_at: new Date().toISOString() })
      .eq('event_id', eventId)
      .eq('link_group_id', row.link_group_id);
    if (syncErr) throw new Error(syncErr.message);
  }

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Link two tables into ONE grouped unit (shared link_group_id + label). NOTE
// (owner 2026-07-16): the interactive editor NO LONGER calls this — tables are
// CONNECTED by drag-snap positioning, not by linking; linking is deferred to a
// future PR. This server action is retained (unused by the current UI) so
// existing grouped data and the `unlinkTable` break-apart path keep working, and
// it now enforces the connectable-set gate (round / sweetheart reject) should
// any future caller use it. It is NOT reachable from a drag.
export async function linkTables(formData: FormData): Promise<{ refusedWhy: string } | SeatLockedRefusal | void> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const tableA = formData.get('table_id_a');
  const tableB = formData.get('table_id_b');
  if (
    typeof eventId !== 'string' ||
    typeof tableA !== 'string' ||
    typeof tableB !== 'string' ||
    tableA === tableB
  ) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const [tables, floorPlan, assignments] = await Promise.all([
    fetchTables(supabase, eventId),
    fetchFloorPlan(supabase, eventId),
    fetchAssignments(supabase, eventId),
  ]);
  const a = tables.find((t) => t.table_id === tableA);
  const b = tables.find((t) => t.table_id === tableB);
  if (!a || !b) throw new Error('Table not found');
  // 🪑 A set of joined tables seats up to 20 (owner 2 Dec 2026): a join past it is refused with the reason, before
  // anything is written. Units already joined are one table, so re-linking them is never refused.
  const unitOf = (t: typeof a) => (t.link_group_id ? tables.filter((x) => x.link_group_id === t.link_group_id) : [t]);
  const sameUnit = a.link_group_id != null && a.link_group_id === b.link_group_id;
  const joined = sameUnit ? unitSeats(unitOf(a)) : unitSeats(unitOf(a)) + unitSeats(unitOf(b));
  const capWords = sameUnit ? null : joinCapRefusal(unitSeats(unitOf(a)), unitSeats(unitOf(b)));
  if (capWords) return { refusedWhy: capWords };

  // Council verdict 2026-07-16 (§ 1 root cause 5 · § 2): the weld model — a link
  // may only be created between same-family tables sitting at a legal joint pose.
  // Closes the old no-validation hole (a round could be "linked" to a serpentine,
  // and arbitrary-pose links were accepted). Same-family is a hard gate; the
  // geometric joint is verified in metric space when the room is sized (a free
  // board has no metric truth — the editor's client-side oracle is the gate there,
  // and re-linking members of an existing unit is always allowed).
  const shapeA = shapeHintFor(a.table_type);
  const shapeB = shapeHintFor(b.table_type);
  const alreadyGrouped =
    a.link_group_id != null && a.link_group_id === b.link_group_id;
  // Linkable set (owner 2026-07-16 "long and serpentine should also be able to
  // link"): any two chain-class shapes weld end-to-end — banquet↔banquet,
  // serpentine↔serpentine, AND banquet↔serpentine — plus round↔round (kiss).
  // NOT a blanket allow: round↔chain and sweetheart still reject.
  if (!alreadyGrouped && !chainableShapes(shapeA, shapeB)) {
    throw new Error('Those two table shapes don’t join end-to-end.');
  }
  const positioned =
    a.x_pos != null && a.y_pos != null && b.x_pos != null && b.y_pos != null;
  if (!alreadyGrouped && shapeA !== 'sweetheart' && positioned) {
    // Sync verdict 2026-07-16 · § 3: the joint is verified in METRIC space via
    // the shared `validateChainJointM` on `pctToWorldM` poses (contract v2). This
    // REPLACES the NOMINAL_W bridge + the `venueW && venueL` guard — the free
    // board reads the default 20×30 box (`roomBoxM`), so a free-board link now
    // validates too (both projections snap to the SAME legal joint, so the ~0.44 m
    // 3D-authored rejection is dead). Existing `link_group_id` rows are never
    // retro-invalidated — this gate runs only for a NEW link attempt.
    const room = roomBoxM(floorPlan);
    const poseA = metricPoseM(a, Number(a.x_pos), Number(a.y_pos), room);
    const poseB = metricPoseM(b, Number(b.x_pos), Number(b.y_pos), room);
    if (!validateChainJointM(poseA, poseB)) {
      throw new Error('Those tables aren’t joined end-to-end — snap them together first.');
    }
  }

  const groupId = a.link_group_id ?? b.link_group_id ?? crypto.randomUUID();
  // A linked unit gets its OWN combined name (not silently the first table's),
  // joining the two sides — e.g. "Table 3 & Table 4". Couples can rename the
  // unit afterward (renaming any member renames the whole unit). De-duped when
  // re-linking the same unit; capped to the rename limit.
  const aLabel = a.link_group_label ?? a.table_label;
  const bLabel = b.link_group_label ?? b.table_label;
  const label =
    a.link_group_id && a.link_group_id === b.link_group_id
      ? aLabel
      : aLabel === bLabel
        ? aLabel
        : `${aLabel} & ${bLabel}`.slice(0, 64);
  const memberIds = new Set<string>([tableA, tableB]);
  for (const t of tables) {
    if (t.link_group_id && (t.link_group_id === a.link_group_id || t.link_group_id === b.link_group_id)) {
      memberIds.add(t.table_id);
    }
  }

  const { error } = await supabase
    .from('event_tables')
    .update({ link_group_id: groupId, link_group_label: label, updated_at: new Date().toISOString() })
    .eq('event_id', eventId)
    .in('table_id', [...memberIds]);
  if (error) throw new Error(error.message);

  // 🪑 The set's seats are shared EVENLY over its tables (owner: "make sure seat distribution is equal to all tables"):
  // the same seats in all, the extras on the first tables, everyone keeping a chair at the set.
  if (!sameUnit) {
    const linked = tables.map((t) => (memberIds.has(t.table_id) ? { ...t, link_group_id: groupId, link_group_label: label } : t));
    const spread = await writeUnitSeats(supabase, eventId, { tables: linked, assignments, room: roomBoxM(floorPlan) }, tableA, joined, { current: joined });
    if ('refusedWhy' in spread || 'refused' in spread) {
      logQueryError('seating.linkTables.spread', { message: 'refusedWhy' in spread ? spread.refusedWhy : 'locked seat' }, { event_id: eventId }, 'graceful_degrade');
    }
  }

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Break a grouped unit apart (from any member): every member becomes an
// independent table again with its own name + QR sign, and moves/rotates on
// its own. Positions/angles are left where they are.
export async function unlinkTable(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const tableId = formData.get('table_id');
  if (typeof eventId !== 'string' || typeof tableId !== 'string') {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const { data: row } = await supabase
    .from('event_tables')
    .select('link_group_id')
    .eq('table_id', tableId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (!row?.link_group_id) return;

  const { error } = await supabase
    .from('event_tables')
    .update({ link_group_id: null, link_group_label: null, updated_at: new Date().toISOString() })
    .eq('event_id', eventId)
    .eq('link_group_id', row.link_group_id);
  if (error) throw new Error(error.message);

  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Seat a whole ROLE TIER's unseated, attending guests at one table in a single
// tap (the popup's "Role" picker). Tiers mirror the auto-seat rings (roleTier):
// 1 = family + principal sponsors · 2 = entourage · 3 = extended family ·
// 4 = friends & others. Seat-what-fits in name order; overflow stays unseated
// and the count is returned so the editor can prompt for another table. Never
// evicts a current occupant, never fills a removed chair, never seats the couple.
export async function seatRoleAtTable(
  formData: FormData,
): Promise<{ seated: number; requested: number; overflow: number; rows?: Array<{ guest_id: string; seat_number: number }> }> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const tableId = formData.get('table_id');
  const tierRaw = formData.get('tier');
  if (typeof eventId !== 'string' || typeof tableId !== 'string' || typeof tierRaw !== 'string') {
    throw new Error('Invalid input');
  }
  const tier = Number(tierRaw);
  if (![1, 2, 3, 4].includes(tier)) throw new Error('Invalid tier');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));

  const [tables, savedSeats, guests] = await Promise.all([
    fetchTables(supabase, eventId),
    fetchAssignments(supabase, eventId),
    guestsOrStop(supabase, eventId),
  ]);
  /* 🪑 Seat changes wait for Done (owner 10 Dec 2026): intent=preview answers who WOULD sit here, on the plan as drawn
     (`seats`, read-only), and writes nothing; Done sends it again with no intent, after the changes before it. */
  const preview = formData.get('intent') === 'preview';
  const assignments = preview ? seatsFromOverlay(formData.get('seats'), savedSeats, new Set(guests.map((g) => g.guest_id)), new Set(tables.map((t) => t.table_id))) : savedSeats;
  const table = tables.find((t) => t.table_id === tableId);
  if (!table) throw new Error('Table not found');

  // Eligible = not declined (pending/maybe get held seats too, like Auto Arrange),
  // in this tier, not the couple, not already seated anywhere.
  // Iteration 0053 P4 Unit 6: tier by the event's role set (wedding → identical).
  const roleSet = await resolveRoleSetForEvent(eventId);
  const seatedIds = new Set(assignments.map((a) => a.guest_id));
  const eligible = guests
    .filter(
      (g) =>
        g.rsvp_status !== 'declined' &&
        g.role !== 'bride' &&
        g.role !== 'groom' &&
        !seatedIds.has(g.guest_id) &&
        roleTier(g.role, g.group_category, roleSet) === tier,
    )
    .sort((a, b) =>
      `${a.last_name} ${a.first_name}`
        .toLowerCase()
        .localeCompare(`${b.last_name} ${b.first_name}`.toLowerCase()),
    );
  if (eligible.length === 0) return { seated: 0, requested: 0, overflow: 0 };

  // Open chairs = effective capacity minus current occupants; skip removed +
  // already-taken seat numbers so the fill never collides.
  const occupiedSeats = removedSeatSet(table.removed_seats, table.capacity);
  let here = 0;
  for (const a of assignments) {
    if (a.table_id !== tableId) continue;
    here += 1;
    if (a.seat_number !== null && a.seat_number >= 0) occupiedSeats.add(a.seat_number);
  }
  const free = Math.max(0, effectiveCapacity(table.capacity, table.removed_seats) - here);
  const toSeat = eligible.slice(0, free);

  let seat = 0;
  const rows = toSeat.map((g) => {
    while (occupiedSeats.has(seat)) seat++;
    occupiedSeats.add(seat);
    return { event_id: eventId, table_id: tableId, guest_id: g.guest_id, seat_number: seat, ...placedByCouple() };
  });

  if (preview) return { seated: rows.length, requested: eligible.length, overflow: eligible.length - rows.length, rows: rows.map((r) => ({ guest_id: r.guest_id, seat_number: r.seat_number })) };

  if (rows.length > 0) {
    const { error } = await supabase
      .from('event_seat_assignments')
      .upsert(rows, { onConflict: 'event_id,guest_id' });
    if (error) throw new Error(error.message);
    await refreshSeatingLock(supabase, lockIdFrom(formData));
    revalidatePath(`/dashboard/${eventId}/seating`);
  }

  return { seated: rows.length, requested: eligible.length, overflow: eligible.length - rows.length };
}

// ---------------------------------------------------------------------------
// Auto Arrange (owner-directed 2026-06-13) — booths + one-click arrangement.
// All placement math is deterministic lib/seating.ts logic computed on the
// client; these actions validate + persist, then run the (equally pure)
// auto-seat pass server-side. No AI calls anywhere on this path.
// ---------------------------------------------------------------------------

// The booths' parse (and its cap, `FLOOR_BOOTHS_MAX`) lives in `lib/floor-booths-payload.ts`, beside the editor's ＋.

// Replace-all save of the event's booth markers (RLS scopes writes to the
// couple's own events). Booths NOT in the payload are deleted.
async function persistBooths(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  booths: BoothPayload[],
  base?: BoothPayload[] | null,
) {
  // SECURITY (defense-by-construction): sanitize cross-event vendor links here,
  // in the single choke point EVERY caller (saveBooths, autoArrange, and any
  // future one) passes through — so the guard can never be forgotten again.
  await nullOutForeignBoothVendors(supabase, eventId, booths);
  /* 👥 TWO HOSTS NEVER OVERWRITE EACH OTHER (owner 2026-10-18, round 3): given the list this screen STARTED FROM, only
     what it removed, added or changed is written — a booth it never saw is never deleted (`lib/floor-items-merge.ts`). */
  if (base) {
    const w = floorItemsThisScreenChanged('booth_id', base, booths);
    if (w.remove.length > 0) {
      const { error } = await supabase.from('event_floor_booths').delete().eq('event_id', eventId).in('booth_id', w.remove);
      if (error) throw new Error(error.message);
    }
    for (const u of w.updates) {
      const { error } = await supabase.from('event_floor_booths').update(u.fields).eq('booth_id', u.id).eq('event_id', eventId);
      if (error) throw new Error(error.message);
    }
    for (const b of w.inserts) {
      const { booth_id: _id, ...row } = b;
      const { error } = await supabase.from('event_floor_booths').insert({ event_id: eventId, ...row });
      if (error) throw new Error(error.message);
    }
    return;
  }
  const keepIds = booths.map((b) => b.booth_id).filter((id): id is string => id !== null);
  const del = supabase.from('event_floor_booths').delete().eq('event_id', eventId);
  const { error: delError } = await (keepIds.length > 0
    ? del.not('booth_id', 'in', `(${keepIds.join(',')})`)
    : del);
  if (delError) throw new Error(delError.message);
  for (const b of booths) {
    const row = {
      event_id: eventId,
      booth_type: b.booth_type,
      label: b.label,
      x_pos: b.x_pos,
      y_pos: b.y_pos,
      sort_order: b.sort_order,
      zone: b.zone,
      event_vendor_id: b.event_vendor_id,
      offerings: b.offerings,
      ...(b.width_m !== undefined ? { width_m: b.width_m } : {}),
      ...(b.length_m !== undefined ? { length_m: b.length_m } : {}),
      ...(b.shape !== undefined ? { shape: b.shape } : {}),
    };
    const { error } = b.booth_id
      ? await supabase.from('event_floor_booths').update(row).eq('booth_id', b.booth_id).eq('event_id', eventId)
      : await supabase.from('event_floor_booths').insert(row);
    if (error) throw new Error(error.message);
  }
}

// SECURITY — a booth's event_vendor_id FK permits ANY event_vendors row and RLS
// only scopes booth.event_id, so nothing at the DB layer stops a tampered
// payload from attaching another event's vendor (and leaking its name / logo)
// onto this floor plan. Mutates the parsed booths in place: any event_vendor_id
// that isn't a BOOKED vendor of THIS event is nulled out (the booth still saves,
// just unlinked). One round-trip, only when at least one booth carries a link.
async function nullOutForeignBoothVendors(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  booths: BoothPayload[],
): Promise<void> {
  const linkedIds = [
    ...new Set(booths.map((b) => b.event_vendor_id).filter((id): id is string => id !== null)),
  ];
  if (linkedIds.length === 0) return;
  const { data, error } = await supabase
    .from('event_vendors')
    .select('vendor_id')
    .eq('event_id', eventId)
    .in('status', BOOKED_VENDOR_STATUSES as unknown as string[])
    .in('vendor_id', linkedIds);
  if (error) throw new Error(error.message);
  const valid = new Set((data ?? []).map((r) => r.vendor_id as string));
  for (const b of booths) {
    if (b.event_vendor_id !== null && !valid.has(b.event_vendor_id)) {
      b.event_vendor_id = null;
    }
  }
}

/** A plan past its cap (`FLOOR_BOOTHS_MAX`) is refused in the plan's own words (`refusedWhy`), said by the editor as a failure. */
export async function saveBooths(formData: FormData): Promise<{ refusedWhy: string } | void> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) throw new Error('Invalid input');
  let booths: BoothPayload[];
  try {
    booths = parseBoothsPayload(formData.get('booths'));
  } catch (err) {
    if (err instanceof FloorSaveRefused) return { refusedWhy: err.message };
    throw err;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));
  // 👥 The list this screen started from (`MERGE_BASE_FIELD`) — unreadable or absent: replace-all, as before.
  let base: BoothPayload[] | null = null;
  try {
    base = formData.get(MERGE_BASE_FIELD) ? parseBoothsPayload(formData.get(MERGE_BASE_FIELD)) : null;
  } catch {
    base = null;
  }
  await persistBooths(supabase, eventId, booths, base); // guards cross-event vendor links internally
  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// --- wayfinding signs (replace-all, same shape as saveBooths) ----------------

type SignPayload = {
  sign_id: string | null;
  label: string;
  x_pos: number;
  y_pos: number;
  rotation_deg: number;
  sort_order: number;
  width_m?: number | null;
  length_m?: number | null;
};

function parseSignsPayload(raw: unknown): SignPayload[] {
  if (typeof raw !== 'string') throw new Error('Invalid input');
  let arr: unknown;
  try {
    arr = JSON.parse(raw);
  } catch {
    throw new Error('Invalid input');
  }
  if (!Array.isArray(arr)) throw new Error('Invalid input');
  if (arr.length > FLOOR_SIGNS_MAX) throw new FloorSaveRefused(SIGNS_OVER_CAP_WORDS);
  return arr.map((s, i) => {
    const o = s as Record<string, unknown>;
    const label = typeof o.label === 'string' ? o.label.trim().slice(0, 40) : '';
    const x = Number(o.x_pos);
    const y = Number(o.y_pos);
    const rot = Number(o.rotation_deg);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid input');
    return {
      sign_id: typeof o.sign_id === 'string' && o.sign_id.length > 0 ? o.sign_id : null,
      label: label || 'Sign',
      // 🚪 A sign may stand in the second room, below the hall (owner 6 Dec 2026, "the elements on a room can be dragged
      // freely to another room"): the room band -80..180, the event_floor_signs CHECK's, never the hall's 0–100.
      x_pos: clampPlacePct(x),
      y_pos: clampPlacePct(y),
      rotation_deg: Number.isFinite(rot) ? ((rot % 360) + 360) % 360 : 0,
      sort_order: i,
      ...sizeFieldsOf(o),
    };
  });
}

async function persistSigns(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  signs: SignPayload[],
  base?: SignPayload[] | null,
) {
  // 👥 Given the list this screen started from: only what it removed, added or changed (`lib/floor-items-merge.ts`).
  if (base) {
    const w = floorItemsThisScreenChanged('sign_id', base, signs);
    if (w.remove.length > 0) {
      const { error } = await supabase.from('event_floor_signs').delete().eq('event_id', eventId).in('sign_id', w.remove);
      if (error) throw new Error(error.message);
    }
    for (const u of w.updates) {
      const { error } = await supabase.from('event_floor_signs').update(u.fields).eq('sign_id', u.id).eq('event_id', eventId);
      if (error) throw new Error(error.message);
    }
    for (const n of w.inserts) {
      const { sign_id: _id, ...row } = n;
      const { error } = await supabase.from('event_floor_signs').insert({ event_id: eventId, ...row });
      if (error) throw new Error(error.message);
    }
    return;
  }
  const keepIds = signs.map((s) => s.sign_id).filter((id): id is string => id !== null);
  const del = supabase.from('event_floor_signs').delete().eq('event_id', eventId);
  const { error: delError } = await (keepIds.length > 0
    ? del.not('sign_id', 'in', `(${keepIds.join(',')})`)
    : del);
  if (delError) throw new Error(delError.message);
  for (const s of signs) {
    const row = {
      event_id: eventId,
      label: s.label,
      x_pos: s.x_pos,
      y_pos: s.y_pos,
      rotation_deg: s.rotation_deg,
      sort_order: s.sort_order,
      ...(s.width_m !== undefined ? { width_m: s.width_m } : {}),
      ...(s.length_m !== undefined ? { length_m: s.length_m } : {}),
    };
    const { error } = s.sign_id
      ? await supabase.from('event_floor_signs').update(row).eq('sign_id', s.sign_id).eq('event_id', eventId)
      : await supabase.from('event_floor_signs').insert(row);
    if (error) throw new Error(error.message);
  }
}

/** A plan past its cap (`FLOOR_SIGNS_MAX`) is refused in the plan's own words (`refusedWhy`), said by the editor as a failure. */
export async function saveSigns(formData: FormData): Promise<{ refusedWhy: string } | void> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) throw new Error('Invalid input');
  let signs: SignPayload[];
  try {
    signs = parseSignsPayload(formData.get('signs'));
  } catch (err) {
    if (err instanceof FloorSaveRefused) return { refusedWhy: err.message };
    throw err;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));
  let base: SignPayload[] | null = null;
  try {
    base = formData.get(MERGE_BASE_FIELD) ? parseSignsPayload(formData.get(MERGE_BASE_FIELD)) : null;
  } catch {
    base = null;
  }
  await persistSigns(supabase, eventId, signs, base);
  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// Explicit per-guest priority-tier override (guests.seating_priority). An
// empty value clears the override back to the role-derived tier.
export async function setGuestSeatingPriority(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  const guestId = formData.get('guest_id');
  const raw = formData.get('priority');
  if (typeof eventId !== 'string' || typeof guestId !== 'string' || guestId.length === 0) {
    throw new Error('Invalid input');
  }
  const priority =
    typeof raw === 'string' && ['1', '2', '3', '4'].includes(raw) ? Number(raw) : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await assertSeatingLockHeld(supabase, eventId, lockIdFrom(formData));
  const asking = await letInFirstRefusal(supabase, eventId, [guestId], 'set where they sit');
  if (asking) throw new Error(asking);

  const { error } = await supabase
    .from('guests')
    .update({ seating_priority: priority })
    .eq('guest_id', guestId)
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);
  await refreshSeatingLock(supabase, lockIdFrom(formData));
  revalidatePath(`/dashboard/${eventId}/seating`);
}

// One-click Auto Arrange: ADD tables when the guests who haven't declined need
// more chairs than the room holds (owner 2026-09-30 · "it did not add tables"),
// persist the client-computed table layout + booth anchors, then run the
// deterministic role-tier auto-seat against the NEW positions so "nearest the
// stage" means the layout that was just made. Seating stays idempotent
// (already-seated guests never move) and existing tables are never removed.
export type AutoArrangeResult = {
  seated: number;
  tablesAdded: number;
  unseated: number;
  totalRules: number;
  satisfiedRules: number;
  unsatisfiedRules: number;
  /** Guests a waiting plan had a seat for who declined before Done — left off, and said. */
  notComing?: number;
  /** Tables this run created — Undo removes them again. */
  addedTableIds: string[];
  /** Guests this run seated — Undo un-seats exactly these (nobody it did not seat). */
  seatedGuestIds: string[];
  /** Tables whose people changed (or that are new) — the plan rings them gold. */
  changedTableIds: string[];
  /** 🪑 What could not be seated as the rules say — the editor SHOWS it (owner 2026-11-02, never silently). */
  cannotFit?: AutoSeatCannotFit[];
  /** 🪑 The seats this run took OFF ("Seat everyone again" · "Clear all seats") — Undo puts exactly these back. */
  restoreSeats?: RestoreSeat[];
  /** The tables a plan made, by its own key (`new:<key>` in its rows) → the row now saved. */
  newTableIds?: Record<string, string>;
  /** 🪑 intent=preview (seat plan § 4.6): the plan, NOTHING written; `{ ok: false }` = no plan passed the check. */
  preview?: ArrangePreview | { ok: false };
  /** 🪑 intent=preview, in the screens' shape (`lib/seat-plan-api.ts` › `arrangeView`). */
  arrange?: ArrangeView;
  /** ✦ intent=dry-run (seat plan § 4.4): card suggestions + the Seat check, NOTHING written (`dryRunView`). */
  dryRun?: DryRunView;
};

/**
 * ↩ UNDO AN AUTO ARRANGE (owner 2026-10-01, the approved phone design: "Undo
 * puts it back"). An intent of `autoArrange`, not a new action (the server
 * action ceiling): it un-seats exactly the guests that run seated, deletes the
 * tables it added, and puts each table and booth it moved back where it was. A guest
 * seated by hand since then is never touched (only the listed ids are).
 */
async function undoAutoArrange(eventId: string, formData: FormData): Promise<AutoArrangeResult> {
  let undo: { addedTableIds?: unknown; seatedGuestIds?: unknown; positions?: unknown; restore?: unknown };
  try {
    undo = JSON.parse(String(formData.get('undo') ?? '{}'));
  } catch {
    throw new Error('Invalid input');
  }
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const addedTableIds = ids(undo.addedTableIds);
  const seatedGuestIds = ids(undo.seatedGuestIds);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const lockId = lockIdFrom(formData);
  await assertSeatingLockHeld(supabase, eventId, lockId);

  // 🔒 #17: a seat locked since the run stays — the Undo neither takes it off nor deletes the table it sits at.
  const pinnedGuests = new Set(await lockedSeatGuests(supabase, eventId, seatedGuestIds));
  const pinnedTables = await tablesWithLockedSeats(supabase, eventId, addedTableIds);
  const unseatIds = seatedGuestIds.filter((id) => !pinnedGuests.has(id));
  const dropTableIds = addedTableIds.filter((id) => !pinnedTables.has(id));
  if (unseatIds.length > 0) {
    const { error } = await supabase
      .from('event_seat_assignments')
      .delete()
      .eq('event_id', eventId)
      .in('guest_id', unseatIds);
    if (error) throw new Error(error.message);
  }
  if (dropTableIds.length > 0) {
    const { error } = await supabase.from('event_tables').delete().eq('event_id', eventId).in('table_id', dropTableIds);
    if (error) throw new Error(error.message);
  }
  // 🪑 The seats the run took off go back exactly — table, chair, lock, who placed it — except where a guest or a
  // chair has been taken since (lib/seat-plan-scope.ts › restorableSeats).
  const restore = parseRestoreSeats(undo.restore);
  if (restore.length > 0) {
    const noChair = await declinedWithNoSeat(supabase, eventId, restore.map((r) => r.guest_id));
    const back = restorableSeats(restore.filter((r) => !noChair.has(r.guest_id)), await fetchAssignments(supabase, eventId));
    if (back.length > 0) {
      const { error } = await supabase.from('event_seat_assignments').insert(back.map((r) => ({ event_id: eventId, ...r })));
      if (error) throw new Error(error.message);
    }
  }
  // The booths go back to where they stood too (Auto arrange re-anchors them).
  if (typeof formData.get('booths') === 'string') {
    await persistBooths(supabase, eventId, parseBoothsPayload(formData.get('booths') ?? '[]'));
  }
  const positions = (undo.positions && typeof undo.positions === 'object' ? undo.positions : {}) as Record<string, unknown>;
  for (const [id, raw] of Object.entries(positions)) {
    if (addedTableIds.includes(id)) continue;
    const p = raw as { x?: unknown; y?: unknown } | null;
    const x = p ? Number(p.x) : NaN;
    const y = p ? Number(p.y) : NaN;
    const back = p && Number.isFinite(x) && Number.isFinite(y) ? { x_pos: x, y_pos: y } : { x_pos: null, y_pos: null };
    const { error } = await supabase.from('event_tables').update(back).eq('table_id', id).eq('event_id', eventId);
    if (error) throw new Error(error.message);
  }
  await refreshSeatingLock(supabase, lockId);
  revalidatePath(`/dashboard/${eventId}/seating`);
  return {
    seated: 0,
    tablesAdded: 0,
    unseated: 0,
    totalRules: 0,
    satisfiedRules: 0,
    unsatisfiedRules: 0,
    addedTableIds: [],
    seatedGuestIds: [],
    changedTableIds: [],
  };
}

export async function autoArrange(formData: FormData): Promise<AutoArrangeResult> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId === 'string' && eventId.length > 0 && formData.get('intent') === 'undo') {
    return undoAutoArrange(eventId, formData);
  }
  if (typeof eventId === 'string' && eventId.length > 0 && formData.get('intent') === 'clear') {
    return clearAllSeats(eventId, formData);
  }
  // 🪑 The preview (seat plan § 4.6): both "who moves?" buttons open it; Accept writes it in one transaction.
  if (typeof eventId === 'string' && eventId.length > 0 && formData.get('intent') === 'preview') {
    return previewAutoArrange(eventId, formData);
  }
  if (typeof eventId === 'string' && eventId.length > 0 && formData.get('intent') === 'accept') {
    return acceptAutoArrange(eventId, formData);
  }
  // ✦ The smart layer's dry run (seat plan § 4.4): suggestions + Seat check, nothing written.
  if (typeof eventId === 'string' && eventId.length > 0 && formData.get('intent') === 'dry-run') {
    return dryRunSeatPlan(eventId, formData);
  }
  // 🪑 "Only the unseated" (default) or "Seat everyone again" (owner 2026-11-02) — see lib/seat-plan-scope.ts.
  const scope = parseSeatScope(formData.get('scope'));
  const positionsRaw = formData.get('positions');
  if (typeof eventId !== 'string' || eventId.length === 0 || typeof positionsRaw !== 'string') {
    throw new Error('Invalid input');
  }
  let positions: Record<string, { x: number; y: number }>;
  try {
    positions = JSON.parse(positionsRaw);
  } catch {
    throw new Error('Invalid input');
  }
  // Council verdict § 5: the honest overflow. Tables the solver couldn't place
  // arrive here in `unplaced` and persist with x_pos = null (nothing fake) so
  // they surface in the editor's "Unplaced" tray instead of being stacked.
  const unplacedRaw = formData.get('unplaced');
  let unplacedIds: string[] = [];
  if (typeof unplacedRaw === 'string' && unplacedRaw.length > 0) {
    try {
      const parsed = JSON.parse(unplacedRaw);
      if (Array.isArray(parsed)) unplacedIds = parsed.filter((x): x is string => typeof x === 'string');
    } catch {
      unplacedIds = [];
    }
  }
  const booths = parseBoothsPayload(formData.get('booths') ?? '[]');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Bulk action: assert the lock ONCE up front (not per persisted table).
  const lockId = lockIdFrom(formData);
  await assertSeatingLockHeld(supabase, eventId, lockId);

  const [existingTables, assignmentsRead, guests, floorPlan, memberships, constraints, roleSet, eventRow] =
    await Promise.all([
      fetchTables(supabase, eventId),
      fetchAssignments(supabase, eventId),
      guestsOrStop(supabase, eventId),
      floorPlanOrStop(supabase, eventId),
      membershipsOrStop(supabase, eventId),
      keepApartOrStop(supabase, eventId),
      // Iteration 0053 P4 Unit 6: tier by the event's role set (wedding → identical).
      resolveRoleSetForEvent(eventId),
      supabase
        .from('events')
        .select('ceremony_type, secondary_ceremony_type')
        .eq('event_id', eventId)
        .maybeSingle(),
    ]);

  // 🪑 "Seat everyone again": every unlocked seat comes off first (kept for Undo); a locked seat never moves.
  // 🔒 …and a LOCKED TABLE keeps everyone at it (seat plan § 5: a locked table is kept exactly as it is).
  // 💍 …and the SWEETHEART table and the couple never move either (`arrangeKeeps`; walkthrough 29 Nov, N2).
  const keeps = arrangeKeeps(existingTables, guests, roleSet.coupleRoles);
  const restoreSeats = scope === 'all' ? seatsToClear(assignmentsRead, true, keeps.tables, keeps.guests) : [];
  if (restoreSeats.length > 0) {
    const { error } = await supabase
      .from('event_seat_assignments')
      .delete()
      .eq('event_id', eventId)
      .eq('locked', false)
      .in('guest_id', restoreSeats.map((r) => r.guest_id));
    if (error) throw new Error(error.message);
  }
  const assignments = scope === 'all' ? seatsThatStay(assignmentsRead, true, keeps.tables, keeps.guests) : assignmentsRead;

  // Room first: when the guests who haven't declined outnumber the open chairs,
  // add the room's default table until they fit — decided HERE from fresh data
  // (the editor's count only lays the new tables out). Each new table takes the
  // position the editor laid out for it under autoArrangeNewTableKey(label); a
  // table the editor didn't foresee lands unplaced (null), never stacked.
  const toAdd = tablesToAddForAutoSeat(
    autoSeatRoom(existingTables, guests, assignments, roleSet).shortfall,
    existingTables.map((t) => t.table_label),
    { skipFour: isChineseWedding(eventRow.data ?? null) },
  );
  let tables = existingTables;
  if (toAdd.length > 0) {
    const maxSort = existingTables.reduce((m, t) => Math.max(m, t.sort_order), -1);
    const { error: addErr } = await supabase.from('event_tables').insert(
      toAdd.map((t, i) => {
        const p = positions[autoArrangeNewTableKey(t.label)] as { x?: unknown; y?: unknown } | undefined;
        const x = Number(p?.x);
        const y = Number(p?.y);
        const placed = p !== undefined && Number.isFinite(x) && Number.isFinite(y);
        return {
          event_id: eventId,
          table_label: t.label,
          label_is_auto: isDefaultTableLabel(t.label),
          table_type: t.type,
          capacity: t.capacity,
          sort_order: maxSort + 1 + i,
          x_pos: placed ? Math.max(0, Math.min(100, x)) : null,
          y_pos: placed ? Math.max(0, Math.min(100, y)) : null,
        };
      }),
    );
    if (addErr) throw new Error(addErr.message);
    tables = await fetchTables(supabase, eventId);
  }

  // Persist positions — only for tables that really belong to this event, with
  // clamped finite coordinates. Unknown ids in the payload are ignored.
  const tableIds = new Set(existingTables.map((t) => t.table_id));
  const cleanPos: Record<string, { x: number; y: number }> = {};
  for (const [id, p] of Object.entries(positions)) {
    if (!tableIds.has(id)) continue;
    const x = Number((p as { x: unknown }).x);
    const y = Number((p as { y: unknown }).y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    cleanPos[id] = { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
  }
  // ⬇ The layout (positions, unplaced, booths) is written only AFTER the plan passes the independent check below,
  // so a refused plan really changes nothing.

  // Auto-seat against the freshly arranged positions.
  const arrangedTables = tables.map((t) =>
    cleanPos[t.table_id] ? { ...t, x_pos: cleanPos[t.table_id]!.x, y_pos: cleanPos[t.table_id]!.y } : t,
  );
  const autoSeatGuestList: AutoSeatGuest[] = guests.map((g) => ({
    guest_id: g.guest_id,
    role: g.role,
    group_category: g.group_category,
    rsvp_status: g.rsvp_status,
    plus_one_of_guest_id: g.plus_one_of_guest_id,
    last_name: g.last_name,
    first_name: g.first_name,
    group_id: memberships.get(g.guest_id)?.[0] ?? null,
    seating_priority: g.seating_priority ?? null,
  }));
  // Honour the couple's saved priority order (Phase 2) and, when keep-apart
  // rules exist, run the constraint-aware solver (Phase 3) instead of the plain
  // seater. Both consume the same stage + priority; the solver adds graceful
  // keep-apart separation. No rules → identical to the priority-only path.
  const stage = { x: floorPlan.stage_x, y: floorPlan.stage_y };
  const groupAdjacency = await fetchGroupAdjacency(supabase, eventId);
  // 🪑 What could not be seated as the rules say — returned so the editor SHOWS it (owner 2026-11-02, never silently).
  const cannotFit: AutoSeatCannotFit[] = [];
  const solved =
    constraints.length > 0
      ? solveSeatPlan({
          tables: arrangedTables,
          guests: autoSeatGuestList,
          assignments,
          stage,
          priorityOrder: floorPlan.priority_order,
          constraints,
          groupMembers: memberships,
          roleSet,
          groupAdjacency,
          roleSeating: floorPlan.role_seating,
          autoSeat: { vipPlusOnes: floorPlan.vip_plus_ones, room: seatRoomPoints(floorPlan), cannotFit },
        })
      : null;
  const rows =
    solved?.assignments ??
    computeAutoSeat(arrangedTables, autoSeatGuestList, assignments, stage, floorPlan.priority_order, roleSet, groupAdjacency, floorPlan.role_seating, {
      vipPlusOnes: floorPlan.vip_plus_ones,
      room: seatRoomPoints(floorPlan),
      cannotFit,
    });
  // 🛡 The independent check (seat plan § 5 step 7, lib/seat-plan-validator.ts — it shares no code with the solver): a
  // plan that breaks a hard rule is never written. The seats "Seat everyone again" took off go back first, so a
  // refusal leaves the plan exactly as it was.
  const planBreaks = checkAutoSeatPlan({
    tables: arrangedTables,
    guests: autoSeatGuestList,
    existing: assignments,
    added: rows,
    nearestVipPlusOnes: floorPlan.vip_plus_ones === 'nearest',
  });
  if (planBreaks.length > 0) {
    if (restoreSeats.length > 0) {
      const { error: backErr } = await supabase
        .from('event_seat_assignments')
        .insert(restoreSeats.map((r) => ({ event_id: eventId, ...r })));
      if (backErr) throw new Error(backErr.message);
    }
    // …and the tables this run added for the room come off again.
    const before = new Set(existingTables.map((t) => t.table_id));
    const added = tables.filter((t) => !before.has(t.table_id)).map((t) => t.table_id);
    if (added.length > 0) {
      const { error: dropErr } = await supabase.from('event_tables').delete().eq('event_id', eventId).in('table_id', added);
      if (dropErr) throw new Error(dropErr.message);
    }
    logQueryError('autoArrange.validator', { message: `plan refused: ${planBreaks.map((b) => b.rule).join(',')}` }, { event_id: eventId }, 'will_throw');
    throw new Error("Couldn't make a plan. Nothing changed.");
  }
  for (const [id, p] of Object.entries(cleanPos)) {
    const { error } = await supabase
      .from('event_tables')
      .update({ x_pos: p.x, y_pos: p.y })
      .eq('table_id', id)
      .eq('event_id', eventId);
    if (error) throw new Error(error.message);
  }
  // Null the coordinates of tables the solver overflowed → the Unplaced tray.
  const unplacedClean = unplacedIds.filter((id) => tableIds.has(id) && !cleanPos[id]);
  if (unplacedClean.length > 0) {
    const { error } = await supabase
      .from('event_tables')
      .update({ x_pos: null, y_pos: null })
      .in('table_id', unplacedClean)
      .eq('event_id', eventId);
    if (error) throw new Error(error.message);
  }

  await persistBooths(supabase, eventId, booths);
  if (rows.length > 0) {
    const { error } = await supabase.from('event_seat_assignments').insert(
      rows.map((r) => ({
        event_id: eventId,
        table_id: r.table_id,
        guest_id: r.guest_id,
        seat_number: r.seat_number,
        // 🪑 Placed by the solver (lib/seat-why.ts).
        ...placedByAuto(),
      })),
    );
    if (error) throw new Error(error.message);
  }

  await refreshSeatingLock(supabase, lockId);
  revalidatePath(`/dashboard/${eventId}/seating`);
  // Surface keep-apart outcome so the editor can show "honored X/Y rules", and
  // the TRUE count still without a chair — the toast may only say "everyone
  // has a seat" when this is 0.
  const existingIds = new Set(existingTables.map((t) => t.table_id));
  const addedTableIds = tables.filter((t) => !existingIds.has(t.table_id)).map((t) => t.table_id);
  return {
    seated: rows.length,
    tablesAdded: toAdd.length,
    unseated: Math.max(0, autoSeatRoom(tables, guests, assignments, roleSet).toSeat - rows.length),
    totalRules: solved?.totalRules ?? 0,
    satisfiedRules: solved?.satisfiedCount ?? 0,
    unsatisfiedRules: solved?.violations.length ?? 0,
    addedTableIds,
    seatedGuestIds: rows.map((r) => r.guest_id),
    changedTableIds: [...new Set([...rows.map((r) => r.table_id), ...addedTableIds, ...restoreSeats.map((r) => r.table_id)])],
    cannotFit,
    restoreSeats,
  };
}

const NOTHING_SEATED: Omit<AutoArrangeResult, 'preview'> = {
  seated: 0,
  tablesAdded: 0,
  unseated: 0,
  totalRules: 0,
  satisfiedRules: 0,
  unsatisfiedRules: 0,
  addedTableIds: [],
  seatedGuestIds: [],
  changedTableIds: [],
};

/**
 * 🪑 THE AUTO-ARRANGE PREVIEW (seat plan § 4.6, preview D). An intent of `autoArrange`, not a new action (the server
 * action ceiling). Reads what auto arrange reads and builds the plan with `buildArrangePreview`, WRITING NOTHING: no
 * table added, no table moved, no seat. `keep` = the tables the host 🔒 in the preview (kept exactly as they are; the
 * preview re-runs). A refused read stops it (`lib/seating-inputs.ts`) — a preview built on a missing read would show
 * a plan that is not the plan.
 */
async function previewAutoArrange(eventId: string, formData: FormData): Promise<AutoArrangeResult> {
  const scope = parseSeatScope(formData.get('scope'));
  let positions: Record<string, { x: number; y: number }> = {};
  let keep: string[] = [];
  try {
    const p = JSON.parse(String(formData.get('positions') ?? '{}'));
    if (p && typeof p === 'object') {
      for (const [id, v] of Object.entries(p as Record<string, { x?: unknown; y?: unknown }>)) {
        const x = Number(v?.x);
        const y = Number(v?.y);
        if (Number.isFinite(x) && Number.isFinite(y)) positions[id] = { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
      }
    }
    const k = JSON.parse(String(formData.get('keep') ?? '[]'));
    if (Array.isArray(k)) keep = k.filter((x): x is string => typeof x === 'string');
  } catch {
    throw new Error('Invalid input');
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [tables, savedSeats, guests, floorPlan, memberships, constraints, roleSet, eventRow, groupsRes, groupAdjacency] = await Promise.all([
    fetchTables(supabase, eventId),
    fetchAssignments(supabase, eventId),
    guestsOrStop(supabase, eventId),
    floorPlanOrStop(supabase, eventId),
    membershipsOrStop(supabase, eventId),
    keepApartOrStop(supabase, eventId),
    resolveRoleSetForEvent(eventId),
    supabase.from('events').select('ceremony_type, secondary_ceremony_type').eq('event_id', eventId).maybeSingle(),
    supabase.from('guest_groups').select('group_id,label').eq('event_id', eventId),
    fetchGroupAdjacency(supabase, eventId),
  ]);
  if (groupsRes.error) {
    logQueryError('previewAutoArrange.groups', groupsRes.error, { event_id: eventId }, 'will_throw');
    throw new Error("Couldn't make a plan. Nothing changed.");
  }
    /* 🪑 Seat changes wait for Done (owner 10 Dec 2026): the preview plans on the plan as DRAWN — the saved seats with the
     waiting changes over them (`seats`; read-only, this event's guests and tables only). Accept then puts the plan into the
     waiting list, and Done writes it (`rebase`, below). */
  const assignments = seatsFromOverlay(formData.get('seats'), savedSeats, new Set(guests.map((g) => g.guest_id)), new Set(tables.map((t) => t.table_id)));
  const keepSet = new Set(keep.filter((id) => tables.some((t) => t.table_id === id)));
  const keeps = arrangeKeeps(tables, guests, roleSet.coupleRoles);
  const closed = new Set([...keeps.tables, ...keepSet]);
  const stay = scope === 'all' ? seatsThatStay(assignments, true, closed, keeps.guests) : assignments;
  const toAdd = tablesToAddForAutoSeat(
    autoSeatRoom(tables.map((t) => (keepSet.has(t.table_id) ? { ...t, locked: true } : t)), guests, stay, roleSet).shortfall,
    tables.map((t) => t.table_label),
    { skipFour: isChineseWedding(eventRow.data ?? null) },
  );
  const preview = buildArrangePreview({
    tables,
    newTables: toAdd.map((t) => {
      const p = positions[autoArrangeNewTableKey(t.label)];
      return p ? { ...t, x: p.x, y: p.y } : t;
    }),
    positions,
    guests: guests.map((g) => ({
      guest_id: g.guest_id,
      role: g.role,
      group_category: g.group_category,
      rsvp_status: g.rsvp_status,
      plus_one_of_guest_id: g.plus_one_of_guest_id,
      last_name: g.last_name,
      first_name: g.first_name,
      group_id: memberships.get(g.guest_id)?.[0] ?? null,
      seating_priority: g.seating_priority ?? null,
      side: g.side ?? null,
    })),
    assignments,
    scope,
    keep: keepSet,
    constraints,
    memberships,
    groupLabels: new Map(((groupsRes.data ?? []) as Array<{ group_id: string; label: string }>).map((g) => [g.group_id, g.label])),
    floor: floorPlan,
    roleSet,
    groupAdjacency,
  });
  if (!preview.ok) throw new Error("Couldn't make a plan. Nothing changed.");
  const shown = await readTableDisplayNames(supabase, eventId, tables, assignments);
  const nameOf = nameReader(guests);
  return { ...NOTHING_SEATED, preview, arrange: arrangeView(preview, { nameOf, tableName: (id) => shown.get(id) ?? '' }) };
}

/** A guest's name for the seat words (the compact name a chip shows). */
function nameReader(guests: ReadonlyArray<Parameters<typeof guestDisplayName>[0] & { guest_id: string }>): (id: string) => string {
  const byId = new Map(guests.map((g) => [g.guest_id, g] as const));
  return (id) => {
    const g = byId.get(id);
    return g ? guestDisplayName(g) : '';
  };
}

/**
 * ✦ THE SMART LAYER'S DRY RUN (seat plan § 4.4). An intent of `autoArrange`, not a new action. Reads what auto arrange
 * reads and runs `seatPlanDryRun` — the same seater, fill-only, WRITING NOTHING — then shapes it for the screens
 * (`dryRunView`): every suggestion, fix and Fix all carries a planId that Accept writes in one transaction. A refused
 * read stops it, and a failed run comes back `{ ok: false }` ("Couldn't check seats · Try again"), never "All good".
 */
async function dryRunSeatPlan(eventId: string, formData?: FormData): Promise<AutoArrangeResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  try {
    const [tables, savedSeats, guests, floorPlan, memberships, roleSet, groupsRes, groupAdjacency] = await Promise.all([
      fetchTables(supabase, eventId),
      fetchAssignments(supabase, eventId),
      guestsOrStop(supabase, eventId),
      floorPlanOrStop(supabase, eventId),
      membershipsOrStop(supabase, eventId),
      resolveRoleSetForEvent(eventId),
      supabase.from('guest_groups').select('group_id,label').eq('event_id', eventId),
      fetchGroupAdjacency(supabase, eventId),
    ]);
    if (groupsRes.error) throw new Error(groupsRes.error.message);
    /* 🪑 Seat changes wait for Done (owner 10 Dec 2026): with changes waiting, the check answers the plan as DRAWN (`seats`,
       the waiting plan) — read-only, never written; only this event's guests and tables are taken (`seatsFromOverlay`). */
    const assignments = seatsFromOverlay(formData?.get('seats'), savedSeats, new Set(guests.map((g) => g.guest_id)), new Set(tables.map((t) => t.table_id)));
    const run = seatPlanDryRun({
      tables,
      guests: guests.map((g) => ({
        guest_id: g.guest_id,
        role: g.role,
        group_category: g.group_category,
        rsvp_status: g.rsvp_status,
        plus_one_of_guest_id: g.plus_one_of_guest_id,
        last_name: g.last_name,
        first_name: g.first_name,
        group_id: memberships.get(g.guest_id)?.[0] ?? null,
        seating_priority: g.seating_priority ?? null,
        side: g.side ?? null,
      })),
      assignments,
      groupLabels: new Map(((groupsRes.data ?? []) as Array<{ group_id: string; label: string }>).map((g) => [g.group_id, g.label])),
      floor: floorPlan,
      roleSet,
      groupAdjacency,
    });
    const shown = await readTableDisplayNames(supabase, eventId, tables, assignments);
    const seatable = guestsStillToSeat(guests, new Set(), roleSet);
    return {
      ...NOTHING_SEATED,
      dryRun: dryRunView(run, {
        tables,
        assignments,
        unseatedNow: stillUnseated(seatable.length, assignments, new Set(seatable.map((g) => g.guest_id))),
        nameOf: nameReader(guests),
        tableName: (id) => shown.get(id) ?? '',
      }),
    };
  } catch (err) {
    logQueryError('dryRunSeatPlan', { message: err instanceof Error ? err.message : String(err) }, { event_id: eventId }, 'graceful_degrade');
    return { ...NOTHING_SEATED, dryRun: { status: 'failed', line: 'Couldn’t check seats · Try again' } };
  }
}

/**
 * 🪑 ACCEPT THE PREVIEW (seat plan § 4.6): the plan the preview handed the editor, written by `apply_seat_plan` in ONE
 * transaction that refuses a stale preview and re-checks every hard rule. Returns exactly what the shipped Undo
 * (`intent=undo`) needs — the guests it seated, the tables it added, the seats it took off — so there is one Undo.
 * `unseated` is the preview's own count (`coming − seated`), which the stale check guarantees is still true.
 */
async function acceptAutoArrange(eventId: string, formData: FormData): Promise<AutoArrangeResult> {
  // A planId (the screens' shape, `lib/seat-plan-api.ts`) carries the plan AND its own "still without a chair" count;
  // the older form sends them as `plan` + `unseated`. Without that count the toast could not say it honestly.
  const fromId = formData.has('plan_id') ? decodePlanId(formData.get('plan_id')) : null;
  const plan = fromId ?? parseArrangePlan(formData.get('plan'));
  const unseatedRaw = formData.get('unseated');
  const unseated = fromId ? fromId.unseated : typeof unseatedRaw === 'string' && /^\d+$/.test(unseatedRaw) ? Number(unseatedRaw) : NaN;
  if (!plan || !Number.isInteger(unseated)) throw new Error('Invalid input');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const lockId = lockIdFrom(formData);
  await assertSeatingLockHeld(supabase, eventId, lockId);
  /* 🪑 SENT ON DONE (owner 10 Dec 2026, seat changes wait for Done): an accepted plan waits in the list and is written on
     Done, after the changes made before it — so the seats it was planned on are the ones those changes leave, not the
     ones saved at the preview. `rebase` takes the fingerprint of the seats as they are NOW (the TS twin of the SQL's own
     md5); every hard rule is still re-checked in `apply_seat_plan`, a taken chair still trips the unique index, and the
     edit lock (asserted above) keeps anyone else from moving a seat meanwhile. */
  const onDone = formData.get('rebase') === '1';
  const seatsNow = onDone ? await fetchAssignments(supabase, eventId) : null;
  const base = seatsNow ? seatPlanBase(seatsNow) : plan.base;
  /* 🙅 A guest who declined while the plan waited has lost their seat and takes none: left out, or the database refuses
     the whole plan ("cannot be seated", "a seat to clear is … gone") and Done stops there every time. */
  const declined = seatsNow ? await declinedWithNoSeat(supabase, eventId, [...new Set([...plan.clear, ...plan.rows.map((r) => r.guest_id)])]) : new Set<string>();
  const clear = plan.clear.filter((id) => !declined.has(id));
  const rows = plan.rows.filter((r) => !declined.has(r.guest_id));
  const notComing = plan.rows.length - rows.length;

  const { data, error } = await supabase.rpc('apply_seat_plan', {
    p_event_id: eventId,
    p_base: base,
    p_clear: clear,
    p_new_tables: plan.newTables,
    p_positions: plan.positions,
    p_rows: rows,
  });
  if (error) {
    logQueryError('acceptAutoArrange.apply_seat_plan', error, { event_id: eventId }, 'will_throw');
    if (/stale_preview/.test(error.message)) throw new Error('The seat plan changed since this preview. Look again.');
    throw new Error("Couldn't make a plan. Nothing changed.");
  }
  const out = (data ?? {}) as { added_table_ids?: unknown; new_table_ids?: unknown; cleared?: unknown };
  const addedTableIds = Array.isArray(out.added_table_ids) ? out.added_table_ids.filter((x): x is string => typeof x === 'string') : [];
  const newIds = (out.new_table_ids && typeof out.new_table_ids === 'object' ? out.new_table_ids : {}) as Record<string, unknown>;
  const restoreSeats = parseRestoreSeats(out.cleared);
  const tableOf = (ref: string) => (ref.startsWith('new:') ? String(newIds[ref.slice(4)] ?? '') : ref);

  await refreshSeatingLock(supabase, lockId);
  revalidatePath(`/dashboard/${eventId}/seating`);
  return {
    ...NOTHING_SEATED,
    seated: rows.length,
    tablesAdded: addedTableIds.length,
    unseated,
    ...(notComing > 0 ? { notComing } : {}),
    addedTableIds,
    seatedGuestIds: rows.map((r) => r.guest_id),
    changedTableIds: [...new Set([...rows.map((r) => tableOf(r.table)), ...addedTableIds, ...restoreSeats.map((r) => r.table_id)])].filter(Boolean),
    restoreSeats,
    newTableIds: Object.fromEntries(Object.entries(newIds).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : []))),
  };
}

/**
 * 🪑 CLEAR ALL SEATS (owner 2026-11-02, *"We want to be able to remove all seated"*). An intent of `autoArrange`, not a
 * new action (the server-action ceiling). Locked seats stay unless the host chose `keep_locked=false`; every seat that
 * comes off is returned so Undo (the same `intent=undo`) puts exactly those back.
 */
async function clearAllSeats(eventId: string, formData: FormData): Promise<AutoArrangeResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const lockId = lockIdFrom(formData);
  await assertSeatingLockHeld(supabase, eventId, lockId);

  const keepLocked = formData.get('keep_locked') !== 'false';
  const [seatsNow, tablesNow] = await Promise.all([fetchAssignments(supabase, eventId), fetchTables(supabase, eventId)]);
  const lockedTables = new Set(tablesNow.filter((t) => t.locked === true).map((t) => t.table_id));
  const restoreSeats = seatsToClear(seatsNow, keepLocked, lockedTables);
  if (restoreSeats.length > 0) {
    let del = supabase.from('event_seat_assignments').delete().eq('event_id', eventId).in('guest_id', restoreSeats.map((r) => r.guest_id));
    if (keepLocked) del = del.eq('locked', false);
    const { error } = await del;
    if (error) throw new Error(error.message);
  }
  await refreshSeatingLock(supabase, lockId);
  revalidatePath(`/dashboard/${eventId}/seating`);
  return {
    seated: 0,
    tablesAdded: 0,
    unseated: restoreSeats.length,
    totalRules: 0,
    satisfiedRules: 0,
    unsatisfiedRules: 0,
    addedTableIds: [],
    seatedGuestIds: [],
    changedTableIds: [...new Set(restoreSeats.map((r) => r.table_id))],
    restoreSeats,
  };
}

// "Build my seating" — generate a complete, editable starting draft from the
// guest list in one tap (UX goal 2026-06-20: draft, don't blank). Deterministic
// + zero-cost, the same family as Auto Arrange: recommend a table SET, create
// it, lay it out stage-out, and seat the confirmed guests by role tier. Guarded
// to a truly empty floor so it can never clobber an in-progress plan.
/** How long after the draft's tables are made its own seats may land (one action; seconds in practice). */
const DRAFT_SEAT_WINDOW_MS = 120_000;

export async function buildSeatingDraft(
  formData: FormData,
): Promise<{ tables: number; seated: number; kept?: true; planId?: string; toSeat?: number }> {
  await refuseLimitedHelper(formData.get('event_id'), 'seat_plan');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const lockId = lockIdFrom(formData);
  await assertSeatingLockHeld(supabase, eventId, lockId);

  const [existing, guests, floorPlan, memberships, eventRow, roleSet] = await Promise.all([
    fetchTables(supabase, eventId),
    guestsOrStop(supabase, eventId),
    floorPlanOrStop(supabase, eventId),
    membershipsOrStop(supabase, eventId),
    supabase
      .from('events')
      .select('ceremony_type, secondary_ceremony_type')
      .eq('event_id', eventId)
      .maybeSingle(),
    resolveRoleSetForEvent(eventId),
  ]);

  /* ↩ UNDO THE DRAFT (owner 2026-11-20: the draft's message is ONE line with Undo) — an intent of this action (the
     server-action ceiling), never a second one. It takes back exactly the tables the draft made (the ids the screen
     saw arrive), for this event only, in ONE statement; their seats go with them (ON DELETE CASCADE). It stands AFTER
     the stop-readers above like every write in this file — a refused read stops it too. */
  const undoRaw = formData.get('undo_table_ids');
  if (typeof undoRaw === 'string' && undoRaw.length > 0) {
    let ids: string[] = [];
    try {
      const parsed = JSON.parse(undoRaw);
      if (Array.isArray(parsed)) ids = parsed.filter((x): x is string => typeof x === 'string').slice(0, 200);
    } catch {
      ids = [];
    }
    if (ids.length > 0) {
      /* 🛡 THE SERVER DECIDES WHAT IS THE DRAFT'S (ship review 21 Nov): the ids come from the browser, so they are
         only a claim. The draft makes its tables in ONE insert on an empty floor, so they share one `created_at`;
         and it seats with `placed_by = 'auto'` moments later. Undo takes them back only when every listed table is
         this event's, from that one batch, and every seat on them is still the solver's from that same minute. A
         guest moved by hand (or seated later) since the draft makes Undo refuse — it never silently un-seats them. */
      const [{ data: mine, error: tErr }, { data: seats, error: sErr }] = await Promise.all([
        supabase.from('event_tables').select('table_id, created_at').eq('event_id', eventId).in('table_id', ids),
        supabase.from('event_seat_assignments').select('placed_by, placed_at').eq('event_id', eventId).in('table_id', ids),
      ]);
      if (tErr) throw new Error(tErr.message);
      if (sErr) throw new Error(sErr.message);
      const batch = new Set((mine ?? []).map((t) => String(t.created_at)));
      const madeAt = Date.parse([...batch][0] ?? '');
      const stillTheDrafts =
        (mine ?? []).length === ids.length &&
        batch.size === 1 &&
        Number.isFinite(madeAt) &&
        (seats ?? []).every(
          (r) => r.placed_by === 'auto' && r.placed_at != null && Date.parse(String(r.placed_at)) - madeAt <= DRAFT_SEAT_WINDOW_MS,
        );
      if (!stillTheDrafts) {
        await refreshSeatingLock(supabase, lockId);
        return { tables: 0, seated: 0, kept: true };
      }
      const { error } = await supabase.from('event_tables').delete().eq('event_id', eventId).in('table_id', ids);
      if (error) throw new Error(error.message);
    }
    await refreshSeatingLock(supabase, lockId);
    revalidatePath(`/dashboard/${eventId}/seating`);
    return { tables: 0, seated: 0 };
  }

  // Guard: only ever build onto a blank floor — never clobber existing tables.
  if (existing.length > 0) {
    await refreshSeatingLock(supabase, lockId);
    return { tables: 0, seated: 0 };
  }

  // Chinese (Tsinoy) tradition avoids table number 4 (四 ≈ 死). Advisory: the
  // generated draft's auto-numbering skips ones-digit-4 numbers. Derived via the
  // shared overlay predicate so it fires for primary AND secondary Chinese rites.
  const skipFour = isChineseWedding(eventRow.data ?? null);
  const recommended = recommendTableSet(
    guests.map((g) => ({ role: g.role, rsvp_status: g.rsvp_status })),
    // 💍 A Sweetheart table only where the event has a couple to sit at it — on a debut or a party it stayed 0 of 2.
    { skipFour, sweetheart: roleSet.coupleRoles.size > 0 },
  );
  // No guests yet → nothing to size a floor from; the CTA stays a no-op.
  if (!recommended.some((t) => t.type !== 'sweetheart_2')) {
    await refreshSeatingLock(supabase, lockId);
    return { tables: 0, seated: 0 };
  }

  // Create the table set (positions filled in below, once we have real ids).
  const { error: insErr } = await supabase.from('event_tables').insert(
    recommended.map((t, i) => ({
      event_id: eventId,
      table_label: t.label,
      label_is_auto: isDefaultTableLabel(t.label),
      table_type: t.type,
      capacity: t.capacity,
      sort_order: i,
    })),
  );
  if (insErr) throw new Error(insErr.message);

  // Re-read to get the generated ids, then lay them out stage-out. Positions are
  // percent of the canvas, so a nominal server-side rect renders correctly at
  // any real canvas size — the same stub-rect path the unit tests exercise.
  const tables = await fetchTables(supabase, eventId);
  /* 🪑 THE DRAFT USES THE GRID (owner 2026-11-20, "Tables that line up"): rows facing the stage, each centred on the
     stage line, the couple's table alone on the line — the shared core's `seatingGridLayout`, the SAME rows a table
     added by hand joins. (It used to lay raw drawing boxes on a nominal canvas, so a row of two was never either side
     of the line.) A table the room has no line for keeps the old layout's spot rather than no spot. */
  const grid = seatingGridLayout(
    seatingFloorOf(floorPlan),
    tables.map((t) => ({ id: t.table_id, table_type: t.table_type, capacity: t.capacity })),
  );
  const spill = tables.some((t) => !grid[t.table_id])
    ? computeAutoLayout({
        tables,
        floorPlan,
        rect: { width: 1000, height: 680 },
        footprintOf: (t) => tableGeometry(shapeHintFor(t.table_type), t.capacity).box,
      })
    : {};
  const layout: Record<string, { x: number; y: number }> = { ...spill, ...grid };
  for (const t of tables) {
    const p = layout[t.table_id];
    if (!p) continue;
    const { error } = await supabase
      .from('event_tables')
      .update({ x_pos: Math.max(0, Math.min(100, p.x)), y_pos: Math.max(0, Math.min(100, p.y)) })
      .eq('table_id', t.table_id)
      .eq('event_id', eventId);
    if (error) throw new Error(error.message);
  }

  // Seat the confirmed-attending guests by role-tier ring against the new
  // layout (same pure logic as Auto Arrange / autoSeatGuests). A fresh floor has
  // no prior assignments, so pass an empty set.
  const positioned = tables.map((t) =>
    layout[t.table_id] ? { ...t, x_pos: layout[t.table_id]!.x, y_pos: layout[t.table_id]!.y } : t,
  );
  const autoSeatGuestList: AutoSeatGuest[] = guests.map((g) => ({
    guest_id: g.guest_id,
    role: g.role,
    group_category: g.group_category,
    rsvp_status: g.rsvp_status,
    plus_one_of_guest_id: g.plus_one_of_guest_id,
    last_name: g.last_name,
    first_name: g.first_name,
    group_id: memberships.get(g.guest_id)?.[0] ?? null,
    seating_priority: g.seating_priority ?? null,
  }));
  // Iteration 0053 P4 Unit 6: tier by the event's role set (wedding → identical).
  // priorityOrder passed as null (this call's current effective default) so the
  // roleSet 6th arg can be threaded without changing the draft's fill order.
  const rows = computeAutoSeat(
    positioned,
    autoSeatGuestList,
    [],
    { x: floorPlan.stage_x, y: floorPlan.stage_y },
    null,
    roleSet,
    undefined,
    floorPlan.role_seating,
  );
  /* 🪑 SEAT LATER (owner 10 Dec 2026, seat changes wait for Done; controller review of #8967). The seat plan sends
     `seat_later`: the tables are made now (the layout), and the seats come back as a plan for its waiting list, written
     on Done through `acceptArrange` like any accepted plan — nothing is seated here. Without it the seats are written now. */
  if (formData.get('seat_later') === '1') {
    await refreshSeatingLock(supabase, lockId);
    revalidatePath(`/dashboard/${eventId}/seating`);
    const planId = encodePlanId({
      base: seatPlanBase([]),
      clear: [],
      newTables: [],
      positions: {},
      rows: rows.map((r) => ({ guest_id: r.guest_id, table: r.table_id, seat_number: r.seat_number })),
      unseated: Math.max(0, guests.filter((g) => g.rsvp_status !== 'declined').length - rows.length),
    });
    return { tables: tables.length, seated: 0, planId, toSeat: rows.length };
  }
  if (rows.length > 0) {
    const { error } = await supabase.from('event_seat_assignments').insert(
      rows.map((r) => ({
        event_id: eventId,
        table_id: r.table_id,
        guest_id: r.guest_id,
        seat_number: r.seat_number,
        // 🪑 Placed by the solver (lib/seat-why.ts).
        ...placedByAuto(),
      })),
    );
    if (error) throw new Error(error.message);
  }

  await refreshSeatingLock(supabase, lockId);
  // Mirror Auto Arrange's adoption stamp for the admin lead-scoring signal.
  await supabase
    .from('events')
    .update({ auto_seat_last_used_at: new Date().toISOString() })
    .eq('event_id', eventId);
  revalidatePath(`/dashboard/${eventId}/seating`);
  return { tables: tables.length, seated: rows.length };
}

/**
 * Persist the couple's reception design (per-part, per-attribute material
 * choices) to events.reception_design (migration 20261002000000). Relocated
 * from studio/mood-board/actions.ts (2026-09-03) — reception_design is the
 * Seat Plan's own venue-decor settings ("what does the room look like"), so
 * the ONE editor for it now lives in the seating lab; Mood Board keeps only a
 * read-only summary + a link here. Nested shape { part: { attribute:
 * optionId | [optionId, …] } }.
 *
 * Sanitizes through `sanitizeReceptionDesign` — the SAME function every reader
 * passes the stored blob through. It used to re-implement the rules inline
 * here, which was survivable while there was one rule ("is this a known option
 * id"); it stopped being survivable when multi-select added four more (arrays
 * only on `multi` attributes, the per-attribute cap, no duplicates, no
 * "nothing here" option beside a real one). Two mechanisms that disagree about
 * one fact each pass their own tests — so there is now one.
 */
export async function saveReceptionDesign(
  eventId: string,
  design: ReceptionDesign,
  /**
   * 👥 The design this screen's change was BASED ON (owner 2026-10-18, two hosts never overwrite — round 2;
   * `lib/merge-from-base.ts`). The editor sends the WHOLE design, so a screen holding a copy from before the other
   * host's pick wiped that pick. With it, what this screen did not change keeps the stored value; absent (an older
   * page) the design is written whole, as before.
   */
  base?: ReceptionDesign,
): Promise<{ elsewhere?: { design: ReceptionDesign; note: string } }> {
  await refuseLimitedHelper(eventId, 'seat_plan');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // 🔊 A zone, attribute or option this build does not know is refused out
  // loud — never stored as less than the couple picked (Root map wave 1).
  const dropped: string[] = [];
  const clean = sanitizeReceptionDesign(design, dropped);
  if (dropped.length > 0) {
    throw new Error(
      `Nothing was saved — this page is out of date (${dropped.join(', ')}). Reload it and try again.`,
    );
  }

  // RLS enforces host-only writes on their own events via event_members.
  // 👥 Merged three ways onto the design as it is NOW, written only if it is still that (`updateJsonColumn`).
  const baseClean = base === undefined ? undefined : sanitizeReceptionDesign(base, []);
  const wrote = await updateJsonColumn<ReceptionDesign, boolean>(
    supabase as unknown as JsonColumnClient,
    { table: 'events', row: { event_id: eventId }, column: 'reception_design', what: 'Your room design' },
    (stored) => {
      const m = mergeFromBase(baseClean, clean, stored ?? {});
      return { next: m.value, also: { mood_board_updated_at: new Date().toISOString() }, said: m.moved };
    },
  );
  if (!wrote.written) throw new Error('Your room design could not be saved.');

  // Both surfaces read reception_design: the lab renders it live in 3D, and
  // the Mood Board shows the compact read-only summary — revalidate both.
  revalidatePath(`/dashboard/${eventId}/seating/lab`);
  revalidatePath(`/dashboard/${eventId}/studio/mood-board`);
  // 👥 Another screen's pick is in what was stored: the editor shows it, with one calm line.
  return wrote.said && wrote.value ? { elsewhere: { design: wrote.value, note: TWO_SCREENS_NOTE } } : {};
}

/**
 * RV2 — the couple waves a booked-supplier suggestion away, and it stays away.
 *
 * Owner ruling 2026-09-06 (Q9): a zone whose trade the couple has already
 * booked OFFERS that treatment; one click makes it theirs, and their
 * `reception_design` is never written without that click. Dismissing is the
 * other half — an offer they have answered with "no" must not come back.
 *
 * 🛑 THIS FUNCTION CANNOT CHANGE THE ROOM, AND THAT IS ITS WHOLE DESIGN.
 * It writes ONE column, `dismissed_room_suggestions`, and it does not take a
 * `ReceptionDesign`, construct one, or call `saveReceptionDesign`. The
 * invariant RV2 exists to hold — "showing a chip and dismissing a chip leave
 * the saved room byte-identical" — is therefore structural rather than
 * careful: there is no code path from here to that column. Keeping the list
 * inside `reception_design` (as the brief suggested) would have made the same
 * promise rest on a diff nobody re-reads, and would additionally have been
 * DELETED on the next save, because `sanitizeReceptionDesign` keeps only known
 * part -> attribute -> option triples. See the migration header.
 *
 * ⚠ `mood_board_updated_at` IS DELIBERATELY NOT TOUCHED. Waving away an offer
 * is not a change to the board, and stamping it would tell every surface that
 * reads that timestamp — and the couple — that their design moved when it did
 * not. That is the same false claim in miniature that the whole ruling is
 * against.
 *
 * Read-modify-write rather than a jsonb append: the list is a handful of short
 * strings, `sanitizeDismissedSuggestions` is the same total boundary the reader
 * uses, and a lost concurrent dismissal costs one re-tap of a chip.
 */
export async function dismissRoomSuggestion(eventId: string, dismissKey: string): Promise<void> {
  await refuseLimitedHelper(eventId, 'seat_plan');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const key = dismissKey.trim();
  // A blank or absurd key is a bug in the caller, not something to persist —
  // and an unbounded string here would let the column grow without limit.
  if (!key || key.length > 200) return;

  // RLS enforces host-only writes on their own events via event_members — the
  // SAME path `saveReceptionDesign` above relies on. No new policy is needed
  // because this is not a new surface, only a new column on the same row.
  const current = await supabase
    .from('events')
    .select('dismissed_room_suggestions')
    .eq('event_id', eventId)
    .maybeSingle();
  if (current.error) throw new Error(current.error.message);

  const kept = sanitizeDismissedSuggestions(
    (current.data as { dismissed_room_suggestions?: unknown } | null)?.dismissed_room_suggestions,
  );
  if (kept.includes(key)) return; // already dismissed — write nothing at all

  const { error } = await supabase
    .from('events')
    .update({ dismissed_room_suggestions: [...kept, key] })
    .eq('event_id', eventId);
  if (error) throw new Error(error.message);

  revalidatePath(`/dashboard/${eventId}/seating/lab`);
}

/**
 * Reception decor AI-image layers — PILOT. Relocated from
 * studio/mood-board/actions.ts alongside saveReceptionDesign and the
 * ReceptionDesignEditor component that called it (2026-09-03 relocation). ⚠ Since 2026-10-30 that editor is retired
 * (the 3D room is view-only; its choices are the Accents sheet's rows) and nothing draws the concept preview this fed —
 * kept, not deleted, until the owner says where the concept image is previewed now.
 * Reads the moodboard_library_assets (+ moodboard_asset_color_ranges) rows
 * for the pilot zones (backdrop, ceiling — see PILOT_DECOR_ZONES) into the
 * shape lib/reception-decor-layers.ts's pure `resolveDecorLayer` expects.
 *
 * Public (no auth check needed beyond what the table's own RLS already
 * enforces): moodboard_library_assets_public_read requires approved_at IS
 * NOT NULL — the pilot rows are inserted with approved_at = NULL on purpose
 * (generation happened, but the files were never uploaded to R2), so this
 * query returns an EMPTY catalog in production until a human uploads +
 * approves them. `resolveDecorLayer` already treats an empty catalog as
 * "fall back to the flat SVG" — no separate feature flag needed, the
 * existing draft/published gate IS the rollout mechanism.
 */
export async function getReceptionDecorLayerCatalog(): Promise<DecorLayerCatalog> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('moodboard_library_assets')
    .select(
      `asset_id, asset_subtype, storage_path, style_theme,
       moodboard_asset_color_ranges ( slot_id, sampled_hex, tolerance_de, region_label )`,
    )
    .eq('asset_type', 'venue_scene')
    .in('asset_subtype', PILOT_DECOR_ZONES as string[])
    .not('approved_at', 'is', null)
    .is('retired_at', null);
  if (error) throw new Error(error.message);

  const catalog: DecorLayerCatalog = {};
  for (const row of (data ?? []) as Array<{
    asset_id: string;
    asset_subtype: string;
    storage_path: string;
    style_theme: string | null;
    moodboard_asset_color_ranges:
      | { slot_id: number; sampled_hex: string; tolerance_de: number; region_label: string | null }[]
      | { slot_id: number; sampled_hex: string; tolerance_de: number; region_label: string | null }
      | null;
  }>) {
    if (!row.style_theme || !(MOODBOARD_STYLE_FAMILIES as readonly string[]).includes(row.style_theme)) {
      continue; // no style_family, or not one of the 5 known ones — skip rather than guess
    }
    const ranges = Array.isArray(row.moodboard_asset_color_ranges)
      ? row.moodboard_asset_color_ranges
      : row.moodboard_asset_color_ranges
        ? [row.moodboard_asset_color_ranges]
        : [];
    const slot1 = ranges.find((r) => r.slot_id === 1);
    if (!slot1) continue; // no tagged region — nothing to retint, skip rather than composite untinted

    const zone = row.asset_subtype as (typeof PILOT_DECOR_ZONES)[number];
    const style = row.style_theme as MoodboardStyleFamily;
    catalog[zone] = {
      ...catalog[zone],
      [style]: {
        assetId: row.asset_id,
        storagePath: row.storage_path,
        colorRange: {
          slotId: slot1.slot_id,
          sampledHex: slot1.sampled_hex,
          toleranceDe: slot1.tolerance_de,
          regionLabel: slot1.region_label ?? undefined,
        },
      },
    };
  }
  return catalog;
}
