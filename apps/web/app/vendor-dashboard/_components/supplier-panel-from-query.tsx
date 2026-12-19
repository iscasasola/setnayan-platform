import { PanelPage } from '@/app/_components/panels/panel-page';
import { readSupplierPanel, SUPPLIER_PANEL_PARAM } from '@/lib/supplier-panels';
import { SUPPLIER_PANEL_PAGES } from './supplier-panel-pages';
import { SupplierPanel } from './supplier-panel';

/**
 * 🗂 THE PANEL A SUPPLIER TAB'S ADDRESS NAMES (`?panel=<address>`), drawn by the console layout's `@rise` slot over the
 * tab. The page is the shipped page's own module (`SUPPLIER_PANEL_PAGES`), handed the params and search its address
 * would give it. No route of its own (Vercel's 2048-route cap, 6 Dec). Nothing named: nothing drawn.
 */
export async function SupplierPanelFromQuery({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const search = await searchParams;
  const open = readSupplierPanel(search[SUPPLIER_PANEL_PARAM]);
  const modules = open ? SUPPLIER_PANEL_PAGES[open.key] : undefined;
  if (!open || !modules) return null;
  return (
    <SupplierPanel at={open.key} byQuery params={open.params}>
      <PanelPage modules={modules} params={open.params} search={open.search} />
    </SupplierPanel>
  );
}
