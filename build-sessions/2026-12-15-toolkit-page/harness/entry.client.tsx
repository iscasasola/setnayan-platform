'use client';
import { createRoot } from 'react-dom/client';
import '@/app/_components/panels/panel-body.css';
import { Providers } from '@/app/providers';
import { usePathname, useSearchParams } from 'next/navigation';
import { ShopTabLab } from '@/app/dev/supplier-lab/shop-tab-lab';
import { SupplierPanel } from '@/app/vendor-dashboard/_components/supplier-panel';
import { SupplierPanelDoors } from '@/app/vendor-dashboard/_components/supplier-panel-doors';
import { readSupplierPanel } from '@/lib/supplier-panels';
import { ToolPage, ToolPin } from '@/app/vendor-dashboard/_components/tool-page';
import { ShellBoundaryProvider } from '@/app/_components/shell-boundary';

function Body({ k, params }: { k: string; params: Record<string, string> }) {
  if (k === 'shop/store') return <ShopTabLab state="store" />;
  if (k === 'shop/store/[shelf]') return <ShopTabLab state={params.shelf === 'graphs' ? 'store-graphs' : params.shelf === 'badges' ? 'store-badges' : 'store-tools'} />;
  if (k === 'shop/store/[shelf]/[item]') return <ShopTabLab state={params.shelf === 'graphs' ? 'store-graph' : 'store-cake'} />;
  if (k === 'shop/badges') return <ShopTabLab state="badges-page" />;
  const title = k === 'shop/business' ? 'Business' : 'Promote';
  return (
    <ToolPage name={title.toLowerCase()}>
      <ToolPin route={`/vendor-dashboard/${k}`} title={title} />
      <div className="sn-frame p-4" data-lab-body="">{title}: the page's own body (lab stand-in; the frame is what is walked here).</div>
      {Array.from({ length: 14 }, (_, i) => <div key={i} className="sn-frame mt-3 p-4">Row {i + 1}</div>)}
    </ToolPage>
  );
}
function App() {
  const path = usePathname();
  const q = useSearchParams();
  const open = readSupplierPanel(q.get('panel') ?? undefined);
  const own = path.startsWith('/vendor-dashboard/shop/') ? readSupplierPanel(path.slice('/vendor-dashboard/'.length)) : null;
  return (
    <ShellBoundaryProvider value="tab">
      <div className="app-surface min-h-screen" data-lab-tab={path}>
        {own ? <Body k={own.key} params={own.params} /> : <ShopTabLab state="shop-tab" />}
      </div>
      {open ? (
        <SupplierPanel at={open.key} byQuery>
          <Body k={open.key} params={open.params} />
        </SupplierPanel>
      ) : null}
      <SupplierPanelDoors />
    </ShellBoundaryProvider>
  );
}
createRoot(document.getElementById('root')!).render(<Providers><App /></Providers>);
