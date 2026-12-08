import { EventPanelFromQuery } from '../../_components/event-panel-from-query';

/**
 * Any other event address: the panel its `?panel=` names, or nothing — so a soft navigation clears the slot (the five
 * intercepts beside it win for their own addresses).
 */
export default async function PanelOnThisPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { eventId } = await params;
  return <EventPanelFromQuery eventId={eventId} searchParams={searchParams} />;
}
