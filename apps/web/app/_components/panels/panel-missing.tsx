import { SearchX } from 'lucide-react';
import { EmptyState } from '@/app/_components/states/empty-state';

/**
 * 🗂 What a panel says when its page is not part of this event (its page called `notFound()`, `page-or-missing.ts`).
 * Inside the panel, never over the tab: ✕ closes back to the tab as it was. The read answered (the page decided it
 * is not here), so this is the house's empty piece, not a failure.
 * 🔒 app/_components/panels/a-missing-page-stays-in-its-panel.test.ts
 */
export function PanelMissing() {
  return (
    <div data-panel-missing>
      <EmptyState
        Icon={SearchX}
        title="Not part of this event"
        blurb="This page isn’t set up for this event. Close it to go back."
        readPermitted
      />
    </div>
  );
}
