import { createAdminClient } from '@/lib/supabase/admin';
import { executeCleanupDelete } from '@/lib/cleanup-delete';
import type { PlannedDelete } from '@/lib/cleanup-delete-scope';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readAllByKey } from '@/lib/read-all-pages';
import { EVENT_MEDIA_KEY_SETS, planEventMediaDeletes } from '@/lib/event-media-sweep-core';

const {
  papic: PAPIC_KEYS,
  guestCapture: GUEST_CAPTURE_KEYS,
  vendorCapture: VENDOR_CAPTURE_KEYS,
  event: EVENT_KEYS,
  eventJson: EVENT_JSON_KEYS,
  egift: EGIFT_KEYS,
  wish: WISH_KEYS,
  giftShot: GIFT_SHOT_KEYS,
} = EVENT_MEDIA_KEY_SETS;

/**
 * event-media-sweep.ts — when a celebration is removed, its files go too.
 *
 * ─── THE OWNER'S RULING, AND WHAT IT DOES AND DOES NOT CHANGE ──────────────
 * Owner, 2026-08-20, asked directly what should happen to the photographs when
 * a couple deletes their own celebration: **delete them too.**
 *
 * 🔑 THIS EXTENDS THE PHOTO LOCK, IT DOES NOT REVERSE IT. "again. not delete.
 * just compress" and "we keep it for life" both govern RETENTION — what happens
 * as time passes to photographs nobody asked us to remove. They are the promise
 * that a couple's memories do not quietly expire. They were never a ruling about
 * a couple deliberately deleting their own event, which is the one case that
 * rule did not cover. `papic-fullres-drop.ts` is untouched.
 *
 * ─── WHY THE DATABASE CANNOT DO THIS ───────────────────────────────────────
 * The `sever_event_connections()` trigger handles every in-database connection,
 * and it covers paths no server action can reach. But Postgres cannot call an
 * HTTP API, so the files themselves must be swept from the application — which
 * means this half is PATH-INCOMPLETE BY CONSTRUCTION: a delete issued straight
 * through PostgREST (prod still grants `authenticated` DELETE on events) skips
 * it entirely and orphans the objects. Named debt, not an oversight.
 *
 * ─── COLLECT BEFORE, DELETE AFTER ──────────────────────────────────────────
 * 🪤 The keys live in the rows, and the rows cascade. `lib/erasure/purge.ts`
 * already states the rule: "Collect attachment refs BEFORE the delete —
 * afterwards there is no row to tell us which objects were theirs." So the
 * caller collects first, deletes the event, then sweeps.
 *
 * ─── BY KEY, NEVER BY PREFIX ───────────────────────────────────────────────
 * Every object is named from a key stored on a row, never from a listing under
 * an event-shaped prefix. An eventId-keyed prefix sweep would also reach dispute
 * evidence, paperwork and payment proofs, which live under the same event id in
 * other buckets and are NOT the couple's to destroy on this action.
 *
 * ⛔ CHAT ATTACHMENTS ARE DELIBERATELY NOT SWEPT — owner ruled KEEP on
 * 2026-08-20: a supplier who was genuinely booked keeps their side of the
 * paperwork. Do not add `thread-files` here without a new ruling.
 *
 * ─── EVERY OBJECT MUST BE THE CELEBRATION'S OWN (2026-09-10) ──────────────
 * 🔒 The decision lives in `lib/event-media-sweep-core.ts` and is held to the
 * row's own folder, not merely the media bucket — the media bucket holds every
 * couple's photographs, and the rows read here are ones their owners can write.
 * The delete goes through `executeCleanupDelete`, which refuses anything that
 * planner did not prove. Refusals are counted and logged.
 */

/** The rest of a query on one event's rows: after a key, in the key's order, a page at a time. */
type EventRows = {
  gt: (column: string, value: string) => EventRows;
  order: (column: string) => {
    limit: (n: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null; count: number | null }>;
  };
};

/** One object this celebration is proven to own — see planEventMediaDeletes. */
export type MediaRef = PlannedDelete;

/**
 * Collect every file this celebration owns. MUST be called BEFORE the delete.
 *
 * Returns `null` when a read FAILED or did not reach its end — distinct from an
 * empty array, which means "we looked and there is nothing". On `null` the
 * caller removes NOTHING and says so: the person tries again.
 */
export async function collectEventMediaRefs(
  eventId: string,
): Promise<MediaRef[] | null> {
  const admin = createAdminClient();

  /* Each list to its END: one answer carries at most 1,000 rows and says nothing about the rest, and a list that is not
     whole is a FAILED read here. Page by page behind the row's own id, so a row that goes meanwhile hides no other. */
  const readAll = async (
    table: string,
    key: string,
    list: () => unknown,
  ): Promise<Record<string, unknown>[] | null> => {
    const { rows, error, complete } = await readAllByKey<Record<string, unknown>>(key, (after, size) => {
      let q = list() as EventRows;
      if (after) q = q.gt(key, after);
      return q.order(key).limit(size);
    });
    if (complete) return rows;
    // Named by table, on the admin's problems list too: a removal that keeps failing shows WHICH list did not answer.
    logQueryError(`eventFiles.${table}`, error ?? { message: `${table} was not read to its end` }, { event_id: eventId, table });
    return null;
  };

  const photos = await readAll('papic_photos', 'photo_id', () =>
    admin
      .from('papic_photos')
      .select(['photo_id', ...PAPIC_KEYS].join(','), { count: 'exact' })
      .eq('event_id', eventId),
  );
  if (photos === null) return null;

  // A guest's own uploads at this celebration. Same cascade, same reason their
  // keys must be read NOW — and `guest_id` is the tenant the planner pins them
  // to, because the writer files them under the guest's folder, not the event's.
  const guestCaptures = await readAll('papic_guest_captures', 'capture_id', () =>
    admin
      .from('papic_guest_captures')
      .select(['guest_id', ...GUEST_CAPTURE_KEYS, 'capture_id'].join(','), { count: 'exact' })
      .eq('event_id', eventId),
  );
  if (guestCaptures === null) return null;

  // A supplier's own captures at this celebration — the FK cascade takes the
  // rows, so their keys must be read now. `vendor_profile_id` is half the
  // tenant the planner pins them to.
  const captures = await readAll('vendor_papic_captures', 'capture_id', () =>
    admin
      .from('vendor_papic_captures')
      .select(['vendor_profile_id', ...VENDOR_CAPTURE_KEYS, 'capture_id'].join(','), { count: 'exact' })
      .eq('event_id', eventId),
  );
  if (captures === null) return null;

  /* The couple's gift QRs. The FK cascade takes these rows with the event, so
     their keys must be read NOW — before the row that names them is gone. */
  const egiftMethods = await readAll('event_egift_methods', 'egift_method_id', () =>
    admin
      .from('event_egift_methods')
      .select(['egift_method_id', ...EGIFT_KEYS].join(','), { count: 'exact' })
      .eq('event_id', eventId),
  );
  if (egiftMethods === null) return null;

  /* The wish list's photos (E-Gifts › Wish list, 2026-10-08). Same cascade, same
     reason: the rows that name them go with the event. */
  const wishItems = await readAll('event_wish_items', 'wish_item_id', () =>
    admin
      .from('event_wish_items')
      .select(['wish_item_id', ...WISH_KEYS].join(','), { count: 'exact' })
      .eq('event_id', eventId),
  );
  if (wishItems === null) return null;

  /* Guests' screenshots on the gift records (wish list 4/5) — every record, removed
     ones included: a soft Remove keeps the row, so its file is still ours to delete. */
  const giftRecords = await readAll('event_gift_records', 'gift_record_id', () =>
    admin
      .from('event_gift_records')
      .select(['gift_record_id', ...GIFT_SHOT_KEYS].join(','), { count: 'exact' })
      .eq('event_id', eventId),
  );
  if (giftRecords === null) return null;

  const { data: ev, error: evErr } = await admin
    .from('events')
    .select([...EVENT_KEYS, ...EVENT_JSON_KEYS].join(','))
    .eq('event_id', eventId)
    .maybeSingle();
  if (evErr) logQueryError('eventFiles.events', evErr, { event_id: eventId, table: 'events' });
  if (evErr) return null;

  const plan = planEventMediaDeletes({
    eventId,
    photos,
    guestCaptures,
    captures,
    event: (ev as unknown as Record<string, unknown> | null) ?? null,
    egiftMethods,
    wishItems,
    giftRecords,
  });

  // A refusal nobody can see is indistinguishable from a delete that happened.
  if (plan.refused > 0) {
    console.error(
      `[event-media-sweep] REFUSED ${plan.refused} ref(s) on event ${eventId} that are not under ` +
        'the event’s own folders — those objects are kept.',
    );
  }
  return plan.deletes;
}

export type SweepResult = { deleted: number; failed: number };

/**
 * Delete the collected objects. BEST-EFFORT BY CONTRACT, and deliberately so:
 * `r2Delete`'s own docblock says a failed delete leaves an orphan, never lost
 * data, and must not break the calling flow. The event row is already gone by
 * the time this runs — throwing here would report a failed deletion for one
 * that actually succeeded, which is worse than a leftover file.
 *
 * `executeCleanupDelete` refuses (throws, counted as failed) anything that did
 * not come out of the planner — a hand-built `{ bucket, key }` is not a proof.
 */
export async function sweepEventMedia(refs: MediaRef[]): Promise<SweepResult> {
  let deleted = 0;
  let failed = 0;
  for (const ref of refs) {
    try {
      await executeCleanupDelete(ref);
      deleted += 1;
    } catch (err) {
      failed += 1;
      console.error('[event-media-sweep] could not delete', ref.key, err);
    }
  }
  return { deleted, failed };
}
