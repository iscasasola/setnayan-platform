import { createAdminClient } from '@/lib/supabase/admin';
import { currentHandlerOf } from '@/lib/handled-by.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { memberChatName } from '@/lib/inquiry-routing.server';
import { fetchVendorRoleNames } from '@/lib/vendor-team';
import { roleNameOf } from '@/lib/vendor-duties';
import { Lock } from 'lucide-react';
import { RoleNotRead } from '../../../_components/role-not-read';
import { PartNote, PartPage, PartPin, PartText } from '../../../_components/set-two/parts';

/** What a client's page shows when `clientOfThisShop` didn't say "open": not read is said as that, a teammate's client as that. */
export function ClientNotOpen({ door, eventId, vendorProfileId }: { door: 'not_theirs' | 'unread'; eventId: string; vendorProfileId: string }) {
  return door === 'unread' ? <RoleNotRead /> : <NotYourClient eventId={eventId} vendorProfileId={vendorProfileId} />;
}

/**
 * A client of the shop that somebody else on the team works. The page says so and who can open it, and names nothing
 * about the client: not the event, its date or its hosts. The shop's own people are named, to the shop's own person.
 */
export async function NotYourClient({ eventId, vendorProfileId }: { eventId: string; vendorProfileId: string }) {
  const admin = createAdminClient();
  const [thread, roleNames] = await Promise.all([
    admin
      .from('chat_threads')
      .select('handled_by_member_id, hand_over_member_id, covering_member_id')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendorProfileId)
      .eq('kind', 'supplier')
      .maybeSingle(),
    fetchVendorRoleNames(admin, vendorProfileId).catch(() => ({})),
  ]);
  // Who handles it is a help, not the answer: unread, the sentence below still says who can open it.
  if (thread.error) logQueryError('NotYourClient.handler', thread.error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
  const row = thread.data as { handled_by_member_id: string | null; hand_over_member_id: string | null; covering_member_id: string | null } | null;
  const handler = row ? currentHandlerOf({ handledBy: row.handled_by_member_id, handOver: row.hand_over_member_id, covering: row.covering_member_id }) : null;
  const who = handler ? await memberChatName(admin, vendorProfileId, handler).catch(() => null) : null;
  const manager = roleNameOf(roleNames, 'shop_manager');
  return (
    <PartPage column="mx-auto w-full tab:max-w-3xl" mark="not-your-client">
      <PartPin route="/vendor-dashboard/clients/[eventId]" params={{ eventId }} title="Not your client" />
      <PartNote icon={Lock} mark="not-your-client">
        {who ? `${who}, handles this client.` : 'This client wasn’t given to you.'}
      </PartNote>
      <PartText>
        It opens for the owner, a {manager}, and whoever was given this client or the service they chose. Ask the owner or a {manager} to give it to
        you.
      </PartText>
    </PartPage>
  );
}
