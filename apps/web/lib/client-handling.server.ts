import 'server-only';

/**
 * WHO HANDLES THIS CLIENT, on the client's own page. The Clients list opens its row under the list on a computer only; on
 * a phone a tap opens the client, so the same row (Keep, Give, "Handled by") stands here too. The caller's seat and the
 * branch are the ones the write asks for again (`lib/client-handover.server.ts`). Null = nothing for this reader to do, or
 * a read that did not answer: a row that could name the wrong person is not drawn.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ClientHandlingView } from '@/app/vendor-dashboard/customers/_components/client-handling';
import { callerIn } from '@/lib/client-handover.server';
import { mayAnswerHandOver, mayMoveClient } from '@/lib/client-handover';
import { logQueryError } from '@/lib/supabase/error-detect';
import { roleNameOf } from '@/lib/vendor-duties';
import { enrichTeamWithUsers, fetchVendorRoleNames, fetchVendorTeam } from '@/lib/vendor-team';

export async function readClientHandling(admin: SupabaseClient, of: { shopId: string; eventId: string; userId: string }): Promise<ClientHandlingView | null> {
  try {
    const [thread, booking, caller] = await Promise.all([
      admin
        .from('chat_threads')
        .select('thread_id, handled_by_member_id, hand_over_member_id, covering_member_id')
        .eq('vendor_profile_id', of.shopId)
        .eq('event_id', of.eventId)
        .eq('kind', 'supplier')
        .order('thread_id', { ascending: true })
        .limit(1)
        .maybeSingle(),
      admin
        .from('event_vendors')
        .select('service_id')
        .eq('event_id', of.eventId)
        .eq('marketplace_vendor_id', of.shopId)
        .not('service_id', 'is', null)
        .order('package_role', { ascending: true, nullsFirst: true })
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle(),
      callerIn(admin, of.shopId, of.userId),
    ]);
    if (thread.error || booking.error) throw thread.error ?? booking.error;
    const t = thread.data as { thread_id: string; handled_by_member_id: string | null; hand_over_member_id: string | null; covering_member_id: string | null } | null;
    if (!t || !caller) return null;
    const serviceId = (booking.data as { service_id: string | null } | null)?.service_id ?? null;
    const card = serviceId ? await admin.from('vendor_services').select('branch_id').eq('vendor_service_id', serviceId).maybeSingle() : null;
    if (card?.error) throw card.error;
    const branch = (card?.data as { branch_id: string | null } | null)?.branch_id ?? null;

    const mayMove = mayMoveClient(caller, branch);
    const mayAnswer = mayAnswerHandOver(caller, t.handled_by_member_id, branch);
    const waits = Boolean(t.hand_over_member_id && t.handled_by_member_id);
    if (!mayMove && !(waits && mayAnswer)) return null;

    const [team, roleNames] = await Promise.all([
      fetchVendorTeam(admin, of.shopId).then((rows) => enrichTeamWithUsers(admin, rows)),
      fetchVendorRoleNames(admin, of.shopId),
    ]);
    const nameOf = (id: string) => {
      const m = team.find((x) => x.vendor_team_member_id === id);
      return id === caller.memberId ? 'You' : m?.display_name?.trim() || m?.team_label?.trim() || 'Team member';
    };
    const heading = (id: string) => {
      const m = team.find((x) => x.vendor_team_member_id === id);
      return m ? `${roleNameOf(roleNames, m.duty)} · ${nameOf(id)}` : nameOf(id);
    };
    const firstOf = (id: string) => nameOf(id).split(/\s+/)[0] ?? nameOf(id);
    const current = t.covering_member_id ?? t.handled_by_member_id;
    const canTake = team.filter(
      (m) => !m.deactivated_at && (m.duty === 'shop_manager' || ((m.duty === 'account_manager' || m.duty === 'branch_manager') && (m.branch_id ?? null) === branch)),
    );
    // Somebody alone in the shop has nobody to give a client to.
    const moveTo = mayMove && canTake.length > 1 ? { currentId: current, options: canTake.map((m) => ({ key: m.vendor_team_member_id, label: heading(m.vendor_team_member_id) })) } : null;
    if (!moveTo && !waits) return null;
    return {
      threadId: t.thread_id,
      handledByName: current ? heading(current) : null,
      handOver: waits ? { keepFirst: firstOf(t.handled_by_member_id!), giveFirst: firstOf(t.hand_over_member_id!) } : null,
      mayAnswer,
      moveTo,
    };
  } catch (caught) {
    logQueryError('readClientHandling', caught instanceof Error ? caught : { message: String((caught as { message?: string } | null)?.message ?? caught) }, { event_id: of.eventId }, 'graceful_degrade');
    return null;
  }
}
