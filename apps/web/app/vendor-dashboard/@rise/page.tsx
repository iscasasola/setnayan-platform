import { SupplierPanelFromQuery } from '../_components/supplier-panel-from-query';

/**
 * Today's address: the panel its `?panel=` names (`lib/supplier-panels.ts`), or nothing. A soft navigation here with
 * none clears the slot — an unmatched parallel slot would otherwise KEEP the risen page up after a tab tap
 * (build-sessions/RISE-AUDIT-2026-11-13.md § H.2).
 */
export default async function PanelOnToday({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <SupplierPanelFromQuery searchParams={searchParams} />;
}
