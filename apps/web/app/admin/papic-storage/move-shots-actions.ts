'use server';

import { revalidatePath } from 'next/cache';
import { requireAdminAction } from '@/lib/admin/require-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { formRefusal, type FormRefusal } from '@/lib/form-refusal';
import { ENTOURAGE_COLUMNS } from '@/lib/entourage';
import { guestFullName } from '@/lib/guests';
import {
  moveGuestCaptures,
  previewGuestCaptureMove,
  type MoveArgs,
  type MovePreview,
  type MoveRun,
} from '@/lib/papic-move-guest-captures.server';

/**
 * 🚚 "Move shots to the right event" (owner 2026-12-03). The preview writes nothing; the move is the ONE write, and only
 * from an admin's press after the house confirm box. Both check the admin on the server — the screen decides nothing.
 * The how and the safety order: `lib/papic-move-guest-captures.server.ts`.
 */

export type SeatLabel = { seat: string; event: string };
export type MovePreviewView =
  | (Extract<MovePreview, { ok: true }> & { from: SeatLabel; to: SeatLabel })
  | Extract<MovePreview, { ok: false }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readArgs(form: FormData, userId: string): MoveArgs | string {
  const fromGuestId = String(form.get('from_guest_id') ?? '').trim();
  const toGuestId = String(form.get('to_guest_id') ?? '').trim();
  if (!UUID.test(fromGuestId) || !UUID.test(toGuestId)) return 'Paste both seat IDs (guest IDs) as they appear in the guest list.';
  return {
    fromGuestId,
    toGuestId,
    reason: String(form.get('reason') ?? '').trim(),
    actorUserId: userId,
    allowOtherPerson: form.get('allow_other_person') === 'on',
  };
}

/** Names for the two seats, so the admin confirms WHO and WHERE before anything moves. A failed read says so. */
async function labelSeats(ids: string[]): Promise<Map<string, SeatLabel> | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('guests')
    .select(`${ENTOURAGE_COLUMNS}, events(display_name)`)
    .in('guest_id', ids);
  if (error) {
    console.error('[supabase-error] move-shots-actions · guests.select', error);
    return null;
  }
  const out = new Map<string, SeatLabel>();
  for (const g of (data ?? []) as unknown as Array<{
    guest_id: string;
    display_name: string | null;
    name_prefix: string | null;
    first_name: string | null;
    middle_name: string | null;
    last_name: string | null;
    name_suffix: string | null;
    events: { display_name: string | null } | null;
  }>) {
    out.set(g.guest_id, {
      seat: guestFullName(g) || 'Unnamed seat',
      event: g.events?.display_name ?? 'Unnamed event',
    });
  }
  return out;
}

/** ONE server action for the two presses (a route each would cost two): `check` is the dry run and writes nothing; `move` is the write. */
export async function moveShots(form: FormData, op: 'check' | 'move'): Promise<MovePreviewView | MoveRun | FormRefusal> {
  const { userId } = await requireAdminAction();
  const args = readArgs(form, userId);
  // A field the admin must fix: said on the form, and not filed as a problem.
  if (typeof args === 'string') return formRefusal(args);
  if (op === 'check') {
    const preview = await previewGuestCaptureMove(createAdminClient(), args);
    if (!preview.ok) return preview;
    const labels = await labelSeats([args.fromGuestId, args.toGuestId]);
    const unread: SeatLabel = { seat: 'Couldn’t read', event: 'Couldn’t read' };
    return {
      ...preview,
      from: labels?.get(args.fromGuestId) ?? unread,
      to: labels?.get(args.toGuestId) ?? unread,
    };
  }
  try {
    const run = await moveGuestCaptures(createAdminClient(), args);
    if (run.ok) revalidatePath('/admin/papic-storage');
    return run;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
