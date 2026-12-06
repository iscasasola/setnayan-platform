import type { ReactNode } from 'react';
import { EventPanel } from '@/app/dashboard/[eventId]/_components/event-panel';
import PageLayout from '../../../../../proposals/[publicId]/layout';

/** ⤴ (...)proposals/[publicId] — opened ON TOP of the tab it was tapped from (`lib/event-panels.ts`). A hard load of the address draws the whole page. */
export default function Panel({ children, params }: { children: ReactNode; params: Parameters<typeof PageLayout>[0]['params'] }) {
  return (
    <EventPanel at="(...)proposals/[publicId]">
      <PageLayout params={params}>{children}</PageLayout>
    </EventPanel>
  );
}
