import type { ReactNode } from 'react';
import { EventPanel } from '@/app/dashboard/[eventId]/_components/event-panel';

/** ⤴ studio/live-studio-control — opened ON TOP of the tab it was tapped from (`lib/event-panels.ts`). A hard load of the address draws the whole page. */
export default function Panel({ children }: { children: ReactNode }) {
  return <EventPanel at="studio/live-studio-control">{children}</EventPanel>;
}
