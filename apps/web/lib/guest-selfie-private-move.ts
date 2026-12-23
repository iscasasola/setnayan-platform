/**
 * guest-selfie-private-move.ts — MOVES THE OLDER GUEST SELFIES TO THE PRIVATE BUCKET, ONE FILE AT A TIME.
 *
 * New selfies have been stored privately since 2026-12-23 (`guestSelfiePolicy`). The ones taken before that keep the
 * same key and change bucket here. The operator half (credentials, the real storage calls, the printout) is
 * `scripts/migrate-guest-selfies-to-private.ts`; everything that DECIDES is in this file, with storage and the
 * database passed in, so each order and each failure is a unit test (`guest-selfie-private-move.test.ts`).
 *
 * ── THE ORDER, PER FILE ────────────────────────────────────────────────────
 *   1. read every row that names the file        none → reported, never deleted
 *   2. copy to the same key, private bucket
 *   3. verify the copy (size, and ETag)
 *   4. repoint each row, only if it STILL holds the old ref
 *   5. read the rows again and check the copy again
 *   6. delete the public original, only when no row names it any more
 *   7. read the rows once more (see ERASURE)
 * A stop at any step leaves every row naming an object that exists. There is no saved progress to go stale: the next
 * run reads the storage and the rows again and carries on from whatever it finds.
 *
 * ── ERASURE CAN HAPPEN MID-MOVE ────────────────────────────────────────────
 * A guest may delete their selfie while it is being moved. The eraser removes the object the row named when IT read
 * the row, which can be the public one, and would leave our fresh private copy behind: face data its owner asked us
 * to erase. So when no row names the file any more, the copy THIS call made is taken back. A private file this call
 * did not make is never deleted.
 *
 * Counts only: no result here carries a key, an event or a guest.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { R2BucketName } from '@/lib/r2';
import { PUBLIC_R2_BUCKET, guestSelfiePolicy } from '@/lib/r2-client-ref';
import { guestSelfieScope, planCleanupDelete, type PlannedDelete } from '@/lib/cleanup-delete-scope';

export const SELFIE_PUBLIC_BUCKET: R2BucketName = PUBLIC_R2_BUCKET;
/** Read off the live write policy, so the move can never aim at a bucket new selfies do not use. */
export const SELFIE_PRIVATE_BUCKET: R2BucketName = guestSelfiePolicy('e', 'g').bucket ?? 'setnayan-thread-files';

/** Every column that holds a guest-selfie ref. `enrollGuestFace` writes one ref to both. */
export const SELFIE_COLUMNS = [
  { table: 'guests', column: 'photo_url', id: 'guest_id' },
  { table: 'guest_face_enrollments', column: 'asset_url', id: 'id' },
] as const;
export type SelfieColumn = (typeof SELFIE_COLUMNS)[number];

export type SelfieRow = {
  at: SelfieColumn;
  id: string | number;
  eventId: string;
  guestId: string;
  value: string;
};

export type SelfieHead =
  | { kind: 'present'; size: number; etag: string | null }
  | { kind: 'absent' }
  | { kind: 'unknown' };

export type SelfieMovePorts = {
  /** Every key under `events/` holding a selfie folder in that bucket. Throws when the listing is not complete. */
  listKeys(bucket: R2BucketName): Promise<string[]>;
  head(bucket: R2BucketName, key: string): Promise<SelfieHead>;
  /** Public → private, same key; refused by storage when the source no longer carries `etag`. */
  copy(key: string, etag: string | null): Promise<void>;
  /** Only ever handed a target `planCleanupDelete` proved. */
  remove(target: PlannedDelete): Promise<void>;
  /** Every row holding any selfie ref. Throws on a failed read. */
  allRows(): Promise<SelfieRow[]>;
  /** Every row whose value contains this key, in either bucket or as an address. Throws on a failed read. */
  rowsNaming(key: string): Promise<SelfieRow[]>;
  /** Compare-and-set: writes `to` only where the row still holds `from`. False when it no longer did. */
  repoint(row: SelfieRow, from: string, to: string): Promise<boolean>;
};

const SELFIE_KEY = /^events\/([0-9a-fA-F-]{36})\/guest-selfies\/([0-9a-fA-F-]{36})\/[A-Za-z0-9-]+\.[A-Za-z0-9]+$/;
const SELFIE_KEY_IN_VALUE = /events\/[^/]+\/guest-selfies\/[^/]+\/[^/?#\s]+/;

/** Whose folder the key is in, or null for any shape the app never minted. */
export function selfieKeyOwner(key: string): { eventId: string; guestId: string } | null {
  const m = SELFIE_KEY.exec(key);
  return m ? { eventId: m[1]!, guestId: m[2]! } : null;
}

const refOf = (bucket: R2BucketName, key: string) => `r2://${bucket}/${key}`;

export type SelfieMoveOutcome =
  /** Dry run: there is a public original to move. */
  | 'would_move'
  /** Dry run: an earlier run stopped part-way; this file only needs finishing. */
  | 'would_finish'
  /** The rows name the private copy and the public original is gone. */
  | 'moved'
  /** No row names the public file. Reported, left alone. */
  | 'unreferenced'
  /** The guest's selfie was erased while it was being moved; our copy was taken back. */
  | 'erased_meanwhile'
  /** Left alone: a row outside this guest and event names it, or names it in an unexpected form. */
  | 'left_unexpected_row'
  /** Left alone: a row already names a private file that is not the same as the public one. */
  | 'left_private_differs'
  /** A row names it, and neither bucket has it. Already broken before the move. */
  | 'file_missing'
  /** Left public for now: a row still names the public file after the repoint. */
  | 'kept_still_named'
  | `failed_${'read' | 'storage_check' | 'copy' | 'verify' | 'repoint' | 'delete' | 'undo_copy'}`;

class StepFailed extends Error {
  constructor(readonly outcome: SelfieMoveOutcome) {
    super(outcome);
  }
}

async function step<T>(outcome: SelfieMoveOutcome, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch {
    throw new StepFailed(outcome);
  }
}

type Present = Extract<SelfieHead, { kind: 'present' }>;

/** Same size, never empty, and the same ETag wherever storage gave both. */
function sameFile(a: Present, b: SelfieHead): boolean {
  if (b.kind !== 'present' || !Number.isFinite(a.size) || a.size <= 0 || a.size !== b.size) return false;
  return a.etag === null || b.etag === null || a.etag === b.etag;
}

export async function moveOneSelfie(
  ports: SelfieMovePorts,
  key: string,
  opts: { apply: boolean },
): Promise<SelfieMoveOutcome> {
  const owner = selfieKeyOwner(key);
  if (!owner) return 'left_unexpected_row';
  const oldRef = refOf(SELFIE_PUBLIC_BUCKET, key);
  const newRef = refOf(SELFIE_PRIVATE_BUCKET, key);

  const readRows = () => step('failed_read', () => ports.rowsNaming(key));
  const head = async (bucket: R2BucketName) => {
    const h = await step('failed_storage_check', () => ports.head(bucket, key));
    if (h.kind === 'unknown') throw new StepFailed('failed_storage_check');
    return h;
  };
  const remove = (ref: string, bucket: R2BucketName, failure: SelfieMoveOutcome) =>
    step(failure, async () => {
      const plan = planCleanupDelete(ref, guestSelfieScope(owner.eventId, owner.guestId));
      if (!plan.ok || plan.target.bucket !== bucket) throw new Error('not this selfie');
      await ports.remove(plan.target);
    });

  try {
    // 1 · Who names it?
    const rows = await readRows();
    if (rows.length === 0) return 'unreferenced';
    const expected = rows.every(
      (r) =>
        r.eventId === owner.eventId && r.guestId === owner.guestId && (r.value === oldRef || r.value === newRef),
    );
    if (!expected) return 'left_unexpected_row';

    const source = await head(SELFIE_PUBLIC_BUCKET);
    const already = await head(SELFIE_PRIVATE_BUCKET);
    const stale = rows.filter((r) => r.value === oldRef);
    if (source.kind !== 'present' && already.kind !== 'present') return 'file_missing';
    const copied = source.kind === 'present' ? sameFile(source, already) : true;
    // A row is already showing the private file: never overwrite what a guest sees.
    if (!copied && already.kind === 'present' && stale.length < rows.length) return 'left_private_differs';
    if (source.kind !== 'present' && stale.length === 0) return 'moved';
    if (!opts.apply) return copied ? 'would_finish' : 'would_move';

    // 2 + 3 · Copy, then prove the copy.
    const madeHere = !copied && already.kind === 'absent';
    if (source.kind === 'present' && !copied) {
      await step('failed_copy', () => ports.copy(key, source.etag));
      if (!sameFile(source, await head(SELFIE_PRIVATE_BUCKET))) return 'failed_verify';
    }

    const takeBackCopy = async () => {
      if (madeHere) await remove(newRef, SELFIE_PRIVATE_BUCKET, 'failed_undo_copy');
      return 'erased_meanwhile' as const;
    };

    // 4 · Repoint. A row that changed under us is not an error: step 5 reads what it holds now.
    for (const row of stale) await step('failed_repoint', () => ports.repoint(row, oldRef, newRef));

    // 5 · Look again before anything is deleted.
    const after = await readRows();
    if (after.length === 0) return await takeBackCopy();
    if (after.some((r) => r.value !== newRef)) return 'kept_still_named';
    if (source.kind !== 'present') return 'moved';
    if (!sameFile(source, await head(SELFIE_PRIVATE_BUCKET))) return 'failed_verify';

    // 6 · The public original.
    await remove(oldRef, SELFIE_PUBLIC_BUCKET, 'failed_delete');

    // 7 · Erased between 5 and 6?
    if ((await readRows()).length === 0) return await takeBackCopy();
    return 'moved';
  } catch (err) {
    if (err instanceof StepFailed) return err.outcome;
    throw err;
  }
}

export type SelfieMoveReport = {
  applied: boolean;
  /** Selfie files in the public bucket when the run started. */
  publicFiles: number;
  /** Rows that named the public bucket when the run started. */
  rowsOnPublic: number;
  /** Rows holding a selfie ref this job cannot read a key out of. Left alone. */
  unreadableRows: number;
  /** Files in the public folders whose name the app never mints. Left alone. */
  unexpectedNames: number;
  /** Private selfie files no row names. Reported only; a guest mid-upload is briefly one of these. */
  privateUnreferenced: number;
  outcomes: Partial<Record<SelfieMoveOutcome, number>>;
  /** Files not looked at: `limit` was reached, or the run stopped itself. */
  notReached: number;
  /** Stopped after `MAX_FAILURES_IN_A_ROW`: storage or the database is probably down. */
  stoppedEarly: boolean;
};

export const MAX_FAILURES_IN_A_ROW = 5;

/** The whole run. Without `apply` it only reads. A listing or read that fails up front throws before any write. */
export async function runSelfieMove(
  ports: SelfieMovePorts,
  opts: { apply: boolean; limit?: number },
): Promise<SelfieMoveReport> {
  const [listed, privateKeys, rows] = await Promise.all([
    ports.listKeys(SELFIE_PUBLIC_BUCKET),
    ports.listKeys(SELFIE_PRIVATE_BUCKET),
    ports.allRows(),
  ]);

  const named = new Set<string>();
  const toDo = new Set(listed.filter((k) => selfieKeyOwner(k)));
  let unreadableRows = 0;
  let rowsOnPublic = 0;
  for (const row of rows) {
    const key = SELFIE_KEY_IN_VALUE.exec(row.value)?.[0];
    if (!key || !selfieKeyOwner(key)) {
      unreadableRows += 1;
      continue;
    }
    named.add(key);
    if (row.value.startsWith(refOf(SELFIE_PRIVATE_BUCKET, ''))) continue;
    rowsOnPublic += 1;
    toDo.add(key); // Its public file may already be gone; the row still needs finishing.
  }

  const report: SelfieMoveReport = {
    applied: opts.apply,
    publicFiles: listed.length,
    rowsOnPublic,
    unreadableRows,
    unexpectedNames: listed.filter((k) => !selfieKeyOwner(k)).length,
    privateUnreferenced: privateKeys.filter((k) => !named.has(k)).length,
    outcomes: {},
    notReached: 0,
    stoppedEarly: false,
  };

  const keys = [...toDo].sort();
  const limit = opts.limit ?? keys.length;
  let looked = 0;
  let worked = 0;
  let failedInARow = 0;
  for (const key of keys) {
    if (worked >= limit) break;
    const outcome = await moveOneSelfie(ports, key, { apply: opts.apply });
    looked += 1;
    // Files left alone do not use up the limit, or the same ones would block every limited run.
    if (/^(moved|would_|failed_|erased_)/.test(outcome)) worked += 1;
    report.outcomes[outcome] = (report.outcomes[outcome] ?? 0) + 1;
    failedInARow = outcome.startsWith('failed_') ? failedInARow + 1 : 0;
    if (failedInARow >= MAX_FAILURES_IN_A_ROW) {
      report.stoppedEarly = true;
      break;
    }
  }
  report.notReached = keys.length - looked;
  return report;
}

const PAGE = 500;

/** The database half of the ports. Needs the service role: a deleted guest's row still names its file. */
export function selfieRowPorts(
  db: Pick<SupabaseClient, 'from'>,
): Pick<SelfieMovePorts, 'allRows' | 'rowsNaming' | 'repoint'> {
  async function read(contains: string): Promise<SelfieRow[]> {
    const out: SelfieRow[] = [];
    for (const at of SELFIE_COLUMNS) {
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await db
          .from(at.table)
          .select(`${at.id}, event_id, guest_id, ${at.column}`)
          .like(at.column, `%${contains}%`)
          .order(at.id, { ascending: true })
          .range(from, from + PAGE - 1);
        // A failed read must never look like "no row names this file".
        if (error || !data) throw new Error(`could not read ${at.table}`);
        const page = data as unknown as Array<Record<string, string | number>>;
        for (const r of page) {
          out.push({
            at,
            id: r[at.id]!,
            eventId: String(r.event_id),
            guestId: String(r.guest_id),
            value: String(r[at.column]),
          });
        }
        if (page.length < PAGE) break;
      }
    }
    return out;
  }
  return {
    // No slashes: the screens map takes a '/…' string for a link to a page.
    allRows: () => read('guest-selfies'),
    rowsNaming: (key) => {
      // The key goes into a LIKE: only the strict shape, which has no wildcard characters.
      if (!selfieKeyOwner(key)) throw new Error('not a selfie key');
      return read(key);
    },
    repoint: async (row, from, to) => {
      const { data, error } = await db
        .from(row.at.table)
        .update({ [row.at.column]: to })
        .eq(row.at.id, row.id)
        .eq(row.at.column, from)
        .select(row.at.id);
      if (error) throw new Error(`could not update ${row.at.table}`);
      return (data ?? []).length > 0;
    },
  };
}
