'use client';

import { Component, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { reportCrash } from '@/lib/telemetry/report-crash';

/**
 * 🧯 A TABLE'S SHEET FAILS ALONE (owner, 14 Dec 2026, Mac app: "when editing tables the app crashed … i was renaming
 * the serpentine table"). The sheet a table opens — its ⋯ More (name, kind, the serpentine's shape, Swap, Link, Remove)
 * and its Name sheet — sits inside the whole seat plan. A throw while it draws used to reach the page's crash card
 * ("Something on our end didn't work"), and the plan with every change still waiting for Done went with it. Now a
 * throw inside draws ONE line in the sheet's place with Close, and the plan stays where it was, its waiting changes
 * kept. The failure is still recorded (`reportCrash`, boundary "table-sheet"), so a quiet fallback is never a silent
 * one. The same pattern as the march's own boundary (`MarchBoundary`, details-march.tsx).
 * 🔒 seating/_components/a-table-sheet-fails-alone.test.ts
 */
export class TableSheetBoundary extends Component<{ children: ReactNode; onClose: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: Error): void {
    reportCrash(error, 'table-sheet');
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" data-table-sheet-failed="" className="flex min-w-0 flex-col gap-3 px-1 py-2">
        <p className="text-sn-md text-ink/70">This table’s settings couldn’t show. Your plan and the changes waiting for Done are kept.</p>
        <ActionButton
          tone="neutral"
          icon={X}
          label="Close"
          onClick={() => {
            this.setState({ failed: false });
            this.props.onClose();
          }}
          className="self-start"
        />
      </div>
    );
  }
}
