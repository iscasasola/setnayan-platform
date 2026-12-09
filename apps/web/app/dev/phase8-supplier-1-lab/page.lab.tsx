/**
 * /dev/phase8-supplier-1-lab — the loading and failed states Phase 8 · Supplier 1 adds, drawn alone so they can be
 * photographed beside the boards (`build-sessions/phase8-layouts-2026-12-08/`). DEV-ONLY: production never builds it
 * (`lab.tsx`) and `app/dev/layout.lab.tsx` 404s it. No sign-in, no database: it mounts the REAL loading files and the
 * REAL error boundary, nothing else. The full and empty states live in the labs that already draw the real pages:
 * `/dev/supplier-lab?s=shop-tab` (&none=1 · &unread=1), `?s=my-qr&code=page` (&state=fail), `?easy=normal|empty|unread`,
 * `?s=qr-booked`, and `/dev/open-shop-lab`.
 *
 *   ?v=shop            Shop tab Ghost (`vendor-dashboard/shop/loading.tsx`)
 *   ?v=business        Shop › Business Ghost
 *   ?v=qr              My QRs › a code Ghost
 *   ?v=open-shop       /open-shop Ghost (&step=2 · &guest=0 · &claim=1), inside the real open-shop layer
 *   ?v=open-shop-logo  /open-shop/logo Ghost, inside the layer
 *   ?v=open-shop-fail  /open-shop's failed state (`open-shop/error.tsx`), inside the layer
 *   ?v=panel           A page opened on top of its tab (#8843, `lib/supplier-panels.ts`): the lab's Shop tab under the REAL
 *                      panel frame, holding the page's own Ghost while it reads. &p=business (a sheet, the default) ·
 *                      &p=qr (a rise). The page itself needs a signed-in shop, so only its Ghost is drawn here.
 */
import ShopLoading from '@/app/vendor-dashboard/shop/loading';
import BusinessLoading from '@/app/vendor-dashboard/shop/business/loading';
import QrLoading from '@/app/vendor-dashboard/shop/qrs/[code]/loading';
import OpenShopLogoLoading from '@/app/open-shop/logo/loading';
import { OpenShopGhost } from '@/app/open-shop/_components/open-shop-ghost';
import { OpenShopLayer } from '@/app/open-shop/_components/open-shop-layer';
import { notFound } from 'next/navigation';
import { FailLab } from './fail-lab';
import { SupplierPanel } from '@/app/vendor-dashboard/_components/supplier-panel';
import { ShopTabLab } from '../supplier-lab/shop-tab-lab';
import '@/app/vendor-dashboard/_components/supplier-look.css';

export const dynamic = 'force-dynamic';

export default async function Phase8Supplier1Lab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  const v = sp.v ?? 'shop';
  if (v === 'shop') return <ShopLoading />;
  if (v === 'business') return <BusinessLoading />;
  if (v === 'qr') return <QrLoading />;
  if (v === 'panel') {
    const qr = sp.p === 'qr';
    return (
      <>
        <ShopTabLab state="shop-tab" />
        <SupplierPanel at={qr ? 'shop/qrs/[code]' : 'shop/business'} byQuery>
          {qr ? <QrLoading /> : <BusinessLoading />}
        </SupplierPanel>
      </>
    );
  }
  const body =
    v === 'open-shop-logo' ? (
      <OpenShopLogoLoading />
    ) : v === 'open-shop-fail' ? (
      <FailLab />
    ) : (
      <OpenShopGhost step={sp.step === '2' ? 2 : 1} guest={sp.guest !== '0'} claim={sp.claim === '1'} />
    );
  return <OpenShopLayer>{body}</OpenShopLayer>;
}
