import 'server-only';
import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { viewerHostsThisEvent } from '@/lib/event-entitlement-client.server';
import { countdownVideoHref } from '@/lib/memories-keepsakes';

/**
 * Every answer the countdown video page gives that is not the page — sign in, not a host of this event — decided by
 * `./layout.tsx` BEFORE `./loading.tsx` streams, so a 307 / 404 is never a 200 + a skeleton + a client hop.
 * `cache()`: one set of reads per request; the page asks again and gets the same answer.
 * 🔒 app/_components/a-route-decides-before-it-streams.test.ts
 */
export const gateCountdownVideo = cache(async (eventId: string) => {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(countdownVideoHref(eventId))}`);
  if (!(await viewerHostsThisEvent(eventId))) notFound();
  return { user };
});
