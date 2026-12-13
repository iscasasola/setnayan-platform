import { PanelPage } from '@/app/_components/panels/panel-page';
import { readEventPanel, EVENT_PANEL_PARAM } from '@/lib/event-panels';
import { EVENT_PANEL_PAGES } from './event-panel-pages';
import { EventPanel } from './event-panel';

/**
 * 🗂 THE PANEL A TAB'S ADDRESS NAMES (`?panel=<address>`), drawn by the event layout's `@panel` slot over the tab. The
 * page is the shipped page's own module (`EVENT_PANEL_PAGES`), handed the params and search its address would give
 * it. No route of its own: the tab's address carries it (Vercel's 2048-route cap, 6 Dec). Nothing named: nothing drawn.
 */
export async function EventPanelFromQuery({
  eventId,
  searchParams,
}: {
  eventId: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  const open = readEventPanel(search[EVENT_PANEL_PARAM], eventId);
  const modules = open ? EVENT_PANEL_PAGES[open.key] : undefined;
  if (!open || !modules) return null;
  return (
    <EventPanel at={open.key} byQuery>
      <PanelPage modules={modules} params={open.params} search={open.search} />
    </EventPanel>
  );
}
