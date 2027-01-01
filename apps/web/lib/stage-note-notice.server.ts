import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { emitShopNotice } from '@/lib/shop-notice.server';
import { isOnTheDay, supplierLiveOrClientHref, todayInManila } from '@/lib/schedule-shift-notice';
import { fetchEmceeRecipients, type StageNoteRecipient } from '@/lib/stage-notes-recipients';
import { resolveEventFeeGate } from '@/lib/vendor-event-fee-access.server';

export type StageNoteReach = StageNoteRecipient & {
  /** May this emcee open the event's day page, where the note is? False = the box says they can't get notes here yet. */
  open: boolean;
};

/**
 * Which of the booked emcees can open the event today's note stands on. A gate that could not be read answers as the gate
 * itself does. Why it is closed is the shop's own matter and never leaves here.
 */
export async function withNoteReach(eventId: string, hosts: readonly StageNoteRecipient[]): Promise<StageNoteReach[]> {
  return Promise.all(
    hosts.map(async (h) => ({ ...h, open: (await resolveEventFeeGate(h.vendorProfileId, eventId)).stage === 'unlocked' })),
  );
}

/**
 * Asked before a note is written: is this shop an emcee booked on this event who can open it? The form's id is never trusted.
 * The caller has already been admitted to the send box; who may write the note stays the table's own rule.
 */
export async function mayGetStageNote(eventId: string, vendorProfileId: string): Promise<boolean> {
  const admin = createAdminClient();
  const host = (await fetchEmceeRecipients(admin, eventId, admin)).find((h) => h.vendorProfileId === vendorProfileId);
  return host ? (await withNoteReach(eventId, [host]))[0]!.open : false;
}

/**
 * Tells the emcee's shop that a note is there: its owner and whoever holds the client, in the app and on the phone, never by
 * email. True when at least one of them was told. The note is saved already, so nothing here may undo it or throw.
 */
export async function tellOfStageNote(args: { eventId: string; vendorProfileId: string; body: string; authorUserId: string }): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const [shop, event] = await Promise.all([
      admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', args.vendorProfileId).maybeSingle(),
      admin.from('events').select('event_date, event_end_date').eq('event_id', args.eventId).maybeSingle(),
    ]);
    const refused = shop.error ?? event.error;
    if (refused) logQueryError('tellOfStageNote', refused, { event_id: args.eventId }, 'graceful_degrade');
    const owner = (shop.data as { user_id: string | null } | null)?.user_id;
    if (!owner) return false;
    const day = event.data as { event_date: string | null; event_end_date: string | null } | null;
    let told = false;
    await emitShopNotice({
      vendorProfileId: args.vendorProfileId,
      eventId: args.eventId,
      userId: owner,
      except: args.authorUserId,
      type: 'control_room_note',
      title: 'Note from the control room',
      body: args.body,
      relatedUrl: supplierLiveOrClientHref(args.eventId, isOnTheDay(day?.event_date ?? null, day?.event_end_date ?? null, todayInManila()), 'hub'),
      inAppOnly: true,
      onRow: () => {
        told = true;
      },
    });
    return told;
  } catch (e) {
    console.error('[tellOfStageNote] the note is saved; the notice failed:', e);
    return false;
  }
}
