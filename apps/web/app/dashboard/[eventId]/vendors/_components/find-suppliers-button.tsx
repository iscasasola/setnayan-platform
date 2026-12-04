'use client';

/**
 * 🏪 Find suppliers — the Suppliers face's ONE main verb (owner 1 Dec 2026, drawing `event_dashboard_simpler_2026-12-01`
 * S1: "Find suppliers" is the marketplace door). It opens the shipped Find, unchanged, over the shipped bus
 * (`goToBuildTab` → BB_TAB_EVENT, heard by `services-takeover.tsx`). Drawn by the face's thumb row below 1024 and by
 * the pinned row from it — one button, one place on screen at a time.
 */
import { Store } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { goToBuildTab } from '@/lib/budget-build';

export function FindSuppliersButton({ className }: { className?: string }) {
  return (
    <ActionButton
      tone="brand"
      main
      icon={Store}
      label="Find suppliers"
      data-find-suppliers=""
      onClick={() => goToBuildTab('shortlist')}
      className={className}
    />
  );
}
