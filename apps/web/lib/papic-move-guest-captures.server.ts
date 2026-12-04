import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { R2_BUCKETS, r2Copy, r2Head, r2HeadOutcome, isR2Configured } from '@/lib/r2';
import { cleanupDelete } from '@/lib/cleanup-delete';
import { papicGuestCaptureScope } from '@/lib/cleanup-delete-scope';
import { planKeyMoves, readMoveSummary, moveRefusalWords, type MoveSummary } from '@/lib/papic-move-guest-captures';

/**
 * 🚚 MOVING A MISFILED GUEST SHOT — the runner (owner 2026-12-03). Pure half and the why: `papic-move-guest-captures.ts`.
 *
 * THE ORDER IS THE SAFETY:
 *   1. ask the database what would move (preview — writes nothing);
 *   2. COPY every file into the target seat's folder and prove each copy (same size as its source);
 *      any failure → remove the copies made so far, change nothing, say why;
 *   3. move the rows in ONE database transaction, naming exactly the shots the preview saw and the copies just made
 *      (the function re-checks every key and refuses all-or-nothing); a refusal → remove the copies, change nothing;
 *   4. only then remove the old files — best effort. A file that will not delete is left behind and counted; it is a
 *      stray copy, never a lost photo.
 * At no point is a photo's only copy deleted before its new home is proven and its row points there.
 *
 * A file the row names that is ALREADY gone from storage (a full-size original the compression sweep released) is
 * re-pointed without a copy — the row stays exactly as true as it was. A file whose presence cannot be told
 * (storage answered ambiguously) stops the move.
 */

const BUCKET = R2_BUCKETS.media;

export type MoveArgs = {
  fromGuestId: string;
  toGuestId: string;
  reason: string;
  actorUserId: string;
  allowOtherPerson: boolean;
};

export type MovePreview = { ok: true; summary: MoveSummary } | { ok: false; error: string };
export type MoveRun =
  | { ok: true; summary: MoveSummary; copied: number; alreadyMissing: number; oldLeftBehind: number }
  | { ok: false; error: string };

async function callMove(
  admin: SupabaseClient,
  args: MoveArgs,
  opts: { apply: boolean; captureIds: string[] | null; keyMap: Record<string, string> | null },
): Promise<{ ok: true; summary: MoveSummary } | { ok: false; error: string }> {
  const { data, error } = await admin.rpc('papic_move_guest_captures', {
    p_from_guest_id: args.fromGuestId,
    p_to_guest_id: args.toGuestId,
    p_capture_ids: opts.captureIds,
    p_key_map: opts.keyMap,
    p_reason: args.reason,
    p_actor_user_id: args.actorUserId,
    p_allow_other_person: args.allowOtherPerson,
    p_apply: opts.apply,
  });
  if (error) return { ok: false, error: moveRefusalWords(error.message) };
  const summary = readMoveSummary(data);
  if (!summary) return { ok: false, error: 'The database answered in a shape this page does not understand. Nothing was moved.' };
  return { ok: true, summary };
}

export async function previewGuestCaptureMove(admin: SupabaseClient, args: MoveArgs): Promise<MovePreview> {
  return callMove(admin, args, { apply: false, captureIds: null, keyMap: null });
}

export async function moveGuestCaptures(admin: SupabaseClient, args: MoveArgs): Promise<MoveRun> {
  if (!isR2Configured()) return { ok: false, error: 'Photo storage is not configured here, so files cannot be moved.' };

  const preview = await callMove(admin, args, { apply: false, captureIds: null, keyMap: null });
  if (!preview.ok) return preview;
  const { summary } = preview;

  const plan = planKeyMoves(summary.keys, args.fromGuestId, args.toGuestId);
  if (!plan.ok) return { ok: false, error: `${plan.reason} (${plan.keys.slice(0, 3).join(', ')}${plan.keys.length > 3 ? ', …' : ''})` };

  const made: string[] = [];
  let alreadyMissing = 0;
  const undo = async () => {
    for (const key of made) {
      try {
        // 🔒 Through the one delete choke point: only an object inside the TARGET seat's own folder may go.
        if ((await cleanupDelete(key, papicGuestCaptureScope(args.toGuestId))) === 'refused') {
          console.error('[papic-move] refused to remove a copy outside the target seat folder', key);
        }
      } catch (err) {
        console.error('[papic-move] could not remove a copy after a refused move', key, err);
      }
    }
  };

  for (const [oldKey, newKey] of Object.entries(plan.map)) {
    const there = await r2HeadOutcome({ bucket: BUCKET, key: oldKey });
    if (there.kind === 'absent') {
      alreadyMissing += 1;
      continue;
    }
    if (there.kind !== 'present') {
      await undo();
      return { ok: false, error: `Storage could not say whether ${oldKey} exists. Nothing was moved.` };
    }
    try {
      await r2Copy({ bucket: BUCKET, fromKey: oldKey, toKey: newKey });
    } catch (err) {
      await undo();
      return { ok: false, error: `Could not copy ${oldKey}. Nothing was moved. (${err instanceof Error ? err.message : String(err)})` };
    }
    made.push(newKey);
    const copy = await r2Head({ bucket: BUCKET, key: newKey });
    if (!copy || copy.size !== there.head.size) {
      await undo();
      return { ok: false, error: `The copy of ${oldKey} could not be proven. Nothing was moved.` };
    }
  }

  const applied = await callMove(admin, args, { apply: true, captureIds: summary.captureIds, keyMap: plan.map });
  if (!applied.ok) {
    await undo();
    return applied;
  }

  let oldLeftBehind = 0;
  for (const oldKey of Object.keys(plan.map)) {
    try {
      // 🔒 Only an object inside the OLD seat's own folder may go; anything else is left, counted, never deleted.
      if ((await cleanupDelete(oldKey, papicGuestCaptureScope(args.fromGuestId))) === 'refused') {
        oldLeftBehind += 1;
        console.error('[papic-move] the old file is outside the old seat folder, so it was left alone', oldKey);
      }
    } catch (err) {
      oldLeftBehind += 1;
      console.error('[papic-move] moved, but the old file would not delete (a stray copy, not a lost photo)', oldKey, err);
    }
  }

  return { ok: true, summary: applied.summary, copied: made.length, alreadyMissing, oldLeftBehind };
}
