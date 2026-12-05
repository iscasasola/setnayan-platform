import { permanentRedirect } from 'next/navigation';
import { routes } from '@/lib/routes';

/**
 * 🗑 RETIRED (final check 25 Nov, lane R · R2; owner ruling Add 19/20; LAUNCH-GATE L6): the stand-alone Setnayan AI buy
 * page. Setnayan AI is bought on Event services: it comes with Event Pro and Event Ultra, and is also sold on its own
 * there as a single (`SINGLE_CODES.ai`, lib/event-services.ts; owner 2026-11-23). So there is no page of its own: an old
 * link forwards to Event services (`routes.dashboard.eventServices`) permanently. No door opens this address any more —
 * the catalogue's door (`addOnHref`) opens Event services directly, and an event that owns the AI opens its work in
 * Suppliers. The value copy beside it (`_components/`) stays: onboarding and the home cards read it.
 * Held by `lib/retired-pages-are-gone.test.ts`.
 */
export default async function RetiredSetnayanAiBuyPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  permanentRedirect(routes.dashboard.eventServices(eventId, 'ai'));
}
