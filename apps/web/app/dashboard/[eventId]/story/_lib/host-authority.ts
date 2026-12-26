import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { opensThePart, standingOnEvent } from '@/lib/events';

/**
 * WHO MAY WORK ON THIS STORY — its hosts: the creator, a co-host, a parent, and the hosts' coordinator while their
 * switch is on. The one answer the event's own pages ask (`standingOnEvent`, lib/events.ts), never a fourth copy.
 *
 * Kept out of `actions.ts`: that file carries `'use server'`, and exporting a shared predicate from it turns an
 * internal helper into a callable endpoint. WHO the caller is comes from their own session, never from an argument.
 */
export async function hostUserId(eventId: string): Promise<string | null> {
  const userId = await signedInUserId();
  return userId && (await standingOnEvent(createAdminClient(), userId, eventId)) === 'host' ? userId : null;
}

export type StoryDoor = {
  /** Hosts work on it; anybody else let in only looks. */
  host: boolean;
  /** What of the desk belongs to another part, and whether that part is open to this person. */
  guestNames: boolean;
  supplierNames: boolean;
};

/**
 * WHO MAY LOOK AT IT — its hosts, and a seat whose photos and videos part is open. `closed`: a seat it is not shared
 * with; null: nobody on this event.
 */
export async function storyDoor(eventId: string): Promise<StoryDoor | 'closed' | null> {
  const userId = await signedInUserId();
  const standing = userId ? await standingOnEvent(createAdminClient(), userId, eventId) : null;
  if (!standing) return null;
  const [photos, guestNames, supplierNames] = await Promise.all(
    (['photos', 'guest_list', 'vendors'] as const).map((part) => opensThePart(createClient, eventId, standing, part)),
  );
  return photos ? { host: standing === 'host', guestNames: Boolean(guestNames), supplierNames: Boolean(supplierNames) } : 'closed';
}

async function signedInUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}
