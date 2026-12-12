import { SupplierPanelFromQuery } from '../../_components/supplier-panel-from-query';

/**
 * Any other supplier address: the panel its `?panel=` names (`lib/supplier-panels.ts`), or nothing — so a soft
 * navigation clears the slot (the catch-all of § H.2 in build-sessions/RISE-AUDIT-2026-11-13.md). The intercepts beside
 * it win for their own addresses.
 */
export default async function PanelOnThisPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <SupplierPanelFromQuery searchParams={searchParams} />;
}
