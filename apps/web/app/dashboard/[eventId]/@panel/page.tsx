import { EventPanelFromQuery } from '../_components/event-panel-from-query';

/**
 * Today's address: the panel its `?panel=` names, or nothing. A soft navigation here with none clears the slot (an
 * unmatched parallel slot would otherwise KEEP an open intercepted panel up after a tab tap).
 */
export default async function PanelOnToday({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { eventId } = await params;
  return <EventPanelFromQuery eventId={eventId} searchParams={searchParams} />;
}
