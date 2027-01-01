import 'server-only';
import { askWasTakenBack } from '@/lib/withdrawn-ask';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { buildBenchStandings } from '@/lib/conversation-list';
import { depositStepOf, type DepositStep } from '@/lib/deposit-pay-step';
import { readRegisteredAfter } from '@/lib/registered-after';
import { isBookedStatus } from '@/lib/booked-status';
import { lockRequestStateOf } from '@/lib/lock-request-state';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { categoriesForTile, homeTileForRow } from '@/lib/shortlist-taxonomy';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { planGroupForCategory } from '@/lib/wedding-plan-groups';
import type { VendorCategory } from '@/lib/vendors';
import type { CardInListFacts } from '@/lib/card-in-list';

/**
 * S6 · WHERE THIS SHOP STANDS ON THE COUPLE'S LIST — the read behind the service card's in-list box
 * (`lib/card-in-list.ts`). Scoped to ONE event the shop page has already checked is the viewer's own (`coupleEventId`
 * — their organiser memberships) and ONE shop, read through the couple's OWN session: RLS is the boundary, as on My
 * list. Every rule it feeds is My list's own (the chat, the standing, the deposit step, the ★, the category).
 *
 * 'unread' when the list row itself could not be read — the card then says "Couldn't read your list", never draws
 * the shop as not in it (which would offer a second Add). A failed SIDE read (standing, ★, the others) degrades that
 * one fact the way My list does: no quote sentence, the ★ drawn off, no Compare door.
 */
export async function readCardInList(
  supabase: SupabaseClient,
  args: { eventId: string; vendorProfileId: string; nowMs: number },
): Promise<CardInListFacts | 'unread'> {
  const { eventId, vendorProfileId } = args;
  const [rowRes, threadRes] = await Promise.all([
    supabase
      .from('event_vendors')
      .select('vendor_id, status, lock_request_state, lock_agreed_at, lock_requested_at, category, category_key, deposit_recorded_at, deposit_acknowledged_at, deposit_declined_at')
      .eq('event_id', eventId)
      .eq('marketplace_vendor_id', vendorProfileId)
      .or('package_role.is.null,package_role.eq.anchor')
      .is('archived_at', null)
      .order('created_at', { ascending: true })
      .limit(1),
    supabase
      .from('chat_threads')
      .select('thread_id, inquiry_status, archived_at')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle(),
  ]);
  if (rowRes.error) {
    logQueryError('cardInList.row', rowRes.error, { event_id: eventId }, 'graceful_degrade');
    return 'unread';
  }
  const raw = (rowRes.data ?? [])[0] as
    | {
        vendor_id: string;
        status: string;
        lock_request_state: string | null;
        lock_agreed_at: string | null;
        lock_requested_at: string | null;
        category: string;
        category_key: string | null;
        deposit_recorded_at: string | null;
        deposit_acknowledged_at: string | null;
        deposit_declined_at: string | null;
      }
    | undefined;
  if (!raw) return { eventId, row: null, standing: null, depositStep: null, category: null, starOn: false };

  if (threadRes.error) logQueryError('cardInList.thread', threadRes.error, { event_id: eventId }, 'graceful_degrade');
  const read = threadRes.error ? null : (threadRes.data as { thread_id: string; inquiry_status: string | null; archived_at: string | null } | null);
  const takenBack = askWasTakenBack(read);
  const thread = takenBack ? null : read;
  const tile = homeTileForRow({ category: raw.category, category_key: raw.category_key });
  const planGroupId = planGroupForCategory(raw.category as VendorCategory);
  const categories = tile ? categoriesForTile(tile) : [];

  const [standings, starRes, othersRes, taxonomy, registered] = await Promise.all([
    thread
      ? buildBenchStandings({
          supabase,
          eventId,
          nowMs: args.nowMs,
          vendors: [{ key: raw.vendor_id, vendorProfileId, threadId: thread.thread_id, inquiryStatus: thread.inquiry_status }],
        }).catch(() => null)
      : Promise.resolve(null),
    planGroupId
      ? supabase.from('event_build_picks').select('vendor_id').eq('event_id', eventId).eq('vendor_id', raw.vendor_id).limit(1)
      : Promise.resolve(null),
    categories.length > 0
      ? supabase
          .from('event_vendors')
          .select('vendor_id, status, category, category_key')
          .eq('event_id', eventId)
          .in('category', categories)
          .or('package_role.is.null,package_role.eq.anchor')
          .is('archived_at', null)
          .neq('vendor_id', raw.vendor_id)
      : Promise.resolve(null),
    // The category's name as My list prints it — the live taxonomy, never a hand-kept copy.
    getTaxonomy(),
    readRegisteredAfter(supabase, { eventId }),
  ]);
  const others =
    othersRes && !othersRes.error
      ? ((othersRes.data ?? []) as Array<{ status: string; category: string; category_key: string | null }>).filter(
          (o) => !isBookedStatus(o.status) && homeTileForRow(o) === tile,
        ).length
      : 0;
  const depositStep: DepositStep | null = raw.status === 'contracted' ? depositStepOf(raw, registered && registered.has(raw.vendor_id)) : null;

  return {
    eventId,
    row: {
      vendorId: raw.vendor_id,
      status: raw.status,
      lockRequestState: lockRequestStateOf(raw, isLockHandshakeEnabled()),
      threadId: thread?.thread_id ?? null,
      inquiryStatus: takenBack ? 'withdrawn' : (thread?.inquiry_status ?? null),
      planGroupId,
    },
    standing: standings?.get(raw.vendor_id) ?? null,
    depositStep,
    category: tile ? { tile, label: taxonomy.tileLabel[tile] ?? tile, others } : null,
    starOn: starRes != null && !starRes.error && (starRes.data ?? []).length > 0,
  };
}
