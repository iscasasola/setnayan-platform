import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { BOOKED_VENDOR_STATUSES } from '@/lib/vendors';
import { isAlong, isDoorKind, isTableShape, isWall, shopPlanOf, type SpaceTables } from '@/lib/space-tables';
import { cleanDetails } from '@/lib/spaces';
import type { HallPlan } from '@/lib/seat-plan-engine/hall-to-event';

/**
 * 🏛 THE HALL THIS EVENT BOOKED, AS ITS VENUE DREW IT — what "Start from this hall" brings onto an empty floor (owner
 * 7 Dec 2026: *"the vendors could also prefill the seatplan so the guests can just fill up the chairs"*).
 *
 * Which hall:
 *   1 · the hall (or room) held for this event in the venue's calendar (`vendor_schedule_pool_bookings.event_id`), the
 *       first one booked that has tables drawn in it;
 *   2 · else, when the event booked a venue on Setnayan and that venue drew tables in exactly ONE hall, that hall. A
 *       venue with two drawn halls and no hall named for the event offers none: guessing would put the wrong room down.
 *
 * 🔒 Server only, and only ever for ONE event the caller already reaches: the seat-plan page after its host check, and
 * the "Start from this hall" write after its edit-lock check. The hall's tables are a supplier's own rows (RLS: the
 * venue's team only), so they are read with the service client here and handed out only as this one hall's plan.
 *
 * A read that fails offers no hall (logged) — the empty floor's own two buttons stay, exactly as before this existed.
 *
 * 🎤 The hall's fixed things ride along (`plan.fixed`, from `space_details.fixed` — a built-in stage or bar the venue read
 * from its floor plan), so "Start from this hall" brings the stage it promises (`hallFloorForEvent`).
 */
export type BookedHall = {
  /** The venue's shop name — "Hotel Luna". */
  shop: string;
  plan: HallPlan & { name: string };
};

type PoolRow = {
  pool_id: string;
  vendor_profile_id: string;
  space_kind: string | null;
  calendar_name: string | null;
  pool_label: string | null;
  space_width_m: number | string | null;
  space_length_m: number | string | null;
  space_details: unknown;
};
type UnitRow = {
  unit_id: string;
  pool_id: string;
  name: string;
  table_shape: string | null;
  chairs: number | null;
  chairs_at_ends: boolean | null;
  sort_order: number;
  x_pos: number | string | null;
  y_pos: number | string | null;
  rotation_deg: number | null;
};
type DoorRow = { door_id: string; pool_id: string; door_kind: string; wall: string; along: string };

const num = (v: number | string | null) => (v === null || v === undefined ? null : Number(v));
const isSpace = (k: string | null) => k === 'hall' || k === 'room';

export async function readBookedHall(admin: SupabaseClient, eventId: string): Promise<BookedHall | null> {
  const [held, venues] = await Promise.all([
    admin
      .from('vendor_schedule_pool_bookings')
      .select('pool_id, created_at')
      .eq('event_id', eventId)
      .is('released_at', null)
      .order('created_at', { ascending: true }),
    admin
      .from('event_vendors')
      .select('linked_vendor_profile_id')
      .eq('event_id', eventId)
      .eq('category', 'venue')
      .in('status', BOOKED_VENDOR_STATUSES as unknown as string[])
      .not('linked_vendor_profile_id', 'is', null)
      .is('archived_at', null),
  ]);
  if (held.error || venues.error) {
    logQueryError('bookedHall.bookings', held.error ?? venues.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const heldIds = [...new Set(((held.data ?? []) as { pool_id: string }[]).map((r) => r.pool_id))];
  const venueIds = [...new Set(((venues.data ?? []) as { linked_vendor_profile_id: string }[]).map((r) => r.linked_vendor_profile_id))];
  if (heldIds.length === 0 && venueIds.length === 0) return null;

  // The candidate spaces: the held ones, and every active hall/room of the booked venue (rule 2's pool).
  const poolCols = 'pool_id, vendor_profile_id, space_kind, calendar_name, pool_label, space_width_m, space_length_m, space_details';
  const [heldPools, venuePools] = await Promise.all([
    heldIds.length > 0 ? admin.from('vendor_schedule_pools').select(poolCols).in('pool_id', heldIds) : Promise.resolve({ data: [], error: null }),
    venueIds.length > 0
      ? admin.from('vendor_schedule_pools').select(poolCols).in('vendor_profile_id', venueIds).eq('is_active', true).in('space_kind', ['hall', 'room'])
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (heldPools.error || venuePools.error) {
    logQueryError('bookedHall.pools', heldPools.error ?? venuePools.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const pools = new Map<string, PoolRow>();
  for (const p of [...((heldPools.data ?? []) as PoolRow[]), ...((venuePools.data ?? []) as PoolRow[])]) {
    if (isSpace(p.space_kind)) pools.set(p.pool_id, p);
  }
  if (pools.size === 0) return null;

  const ids = [...pools.keys()];
  const [u, d] = await Promise.all([
    admin
      .from('vendor_units')
      .select('unit_id, pool_id, name, table_shape, chairs, chairs_at_ends, sort_order, x_pos, y_pos, rotation_deg')
      .in('pool_id', ids)
      .order('sort_order', { ascending: true }),
    admin.from('vendor_unit_doors').select('door_id, pool_id, door_kind, wall, along').in('pool_id', ids).order('created_at', { ascending: true }),
  ]);
  if (u.error || d.error) {
    logQueryError('bookedHall.tables', u.error ?? d.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const units = (u.data ?? []) as UnitRow[];
  const drawn = (poolId: string) => units.some((r) => r.pool_id === poolId && isTableShape(r.table_shape) && (r.chairs ?? 0) > 0);

  // 1 · the first held hall with tables · 2 · else the booked venue's one drawn hall.
  let pick = heldIds.find((id) => pools.has(id) && drawn(id)) ?? null;
  if (!pick) {
    const own = ids.filter((id) => venueIds.includes(pools.get(id)!.vendor_profile_id) && drawn(id));
    if (own.length === 1) pick = own[0]!;
  }
  if (!pick) return null;
  const pool = pools.get(pick)!;

  const tables: SpaceTables = {
    groups: [
      {
        id: pool.pool_id,
        kind: pool.space_kind as 'hall' | 'room',
        name: (pool.calendar_name ?? pool.pool_label ?? '').trim() || 'Hall',
        widthM: num(pool.space_width_m),
        lengthM: num(pool.space_length_m),
        sortOrder: 0,
      },
    ],
    units: units
      .filter((r) => r.pool_id === pick)
      .map((r) => ({
        id: r.unit_id,
        groupId: r.pool_id,
        kind: 'table' as const,
        name: r.name,
        shape: isTableShape(r.table_shape) ? r.table_shape : null,
        chairs: r.chairs,
        chairsAtEnds: Boolean(r.chairs_at_ends),
        sortOrder: r.sort_order,
        x: num(r.x_pos),
        y: num(r.y_pos),
        rotationDeg: r.rotation_deg ?? 0,
      })),
    doors: ((d.data ?? []) as DoorRow[])
      .filter((r) => r.pool_id === pick)
      .map((r) => ({
        id: r.door_id,
        groupId: r.pool_id,
        kind: isDoorKind(r.door_kind) ? r.door_kind : 'main',
        wall: isWall(r.wall) ? r.wall : 'front',
        along: isAlong(r.along) ? r.along : 'middle',
      })),
  };
  const plan = shopPlanOf(tables, pool.pool_id);
  if (!plan || plan.tables.length === 0) return null;

  const shop = await admin.from('vendor_profiles').select('business_name').eq('vendor_profile_id', pool.vendor_profile_id).maybeSingle();
  if (shop.error) logQueryError('bookedHall.shop', shop.error, { event_id: eventId }, 'graceful_degrade');
  const name = ((shop.data as { business_name?: string | null } | null)?.business_name ?? '').trim() || 'Your venue';
  // Only a hall keeps fixed things (`cleanDetails` drops the key for any other kind) — read through the one cleaner.
  const fixed = pool.space_kind === 'hall' ? (cleanDetails('hall', pool.space_details).fixed ?? []) : [];
  return { shop: name, plan: { ...plan, name: plan.name ?? 'Hall', fixed } };
}
