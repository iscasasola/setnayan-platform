'use client';

/** The Bouquet Maker lab's body (see page.lab.tsx). Fixture data only: the sample florist, the sample library, no prices. */
import { useState } from 'react';
import { BQ_SHAPE_IDS, fullBouquetOffer, newBouquetCopy, startingBouquetConfig, type BouquetConfig, type BqShape } from '@/lib/bouquet-config';
import { makerShopLogoUrl } from '@/lib/maker-brand';
import { BouquetDesigner } from '@/app/_components/bouquet-maker/bouquet-designer';
import { BouquetView } from '@/app/_components/bouquet-maker/bouquet-view';
import { BouquetMakerPanel } from '@/app/vendor-dashboard/shop/_components/bouquet-maker-panel';
import { bouquetShopTemplate } from '@/lib/bouquet-maker';

const SHOP = 'Sample florist';
const OFFER = fullBouquetOffer();

const shapeOf = (raw: string | null): BqShape | null => BQ_SHAPE_IDS.find((s) => s === raw) ?? null;

/** A sample design on the chosen shape; `copies` adds two sample pieces (a bridesmaid's and a ninong's). */
function sampleConfig(shape: BqShape | null, copies: boolean): BouquetConfig {
  const c = startingBouquetConfig(OFFER);
  if (shape) c.shape = shape;
  if (shape === 'sheaf') c.finish = 'exposed';
  if (copies) c.copies = [{ ...newBouquetCopy(c, 'Bridesmaid'), name: 'Sample one' }, { ...newBouquetCopy(c, 'Ninong'), name: 'Sample two' }];
  return c;
}

export default function Lab({ view, shape, look, logo }: { view: string; shape: string | null; look: string | null; logo: string | null }) {
  const [open, setOpen] = useState(true);
  const id = shapeOf(shape);
  const copies = look === 'copies';
  const logoUrl = makerShopLogoUrl(logo);

  if (view === 'figure') {
    const v = look === 'hand' ? 'hand' : copies ? 'copies' : 'stand';
    return (
      <main className="h-dvh w-full" data-lab-view="figure" data-lab-shape={id ?? 'round'}>
        <BouquetView fill config={sampleConfig(id, copies)} view={{ view: v }} shopName={SHOP} brand={{ logoUrl, floor: true }} title={`Sample bouquet — ${id ?? 'round'}`} />
      </main>
    );
  }

  if (view === 'setup') {
    // B2: the florist's shop setup page on the fresh library (nothing priced), Save off — as Admin › Studio opens it.
    return (
      <main className="mx-auto max-w-[720px] space-y-3 p-4" data-lab-view="setup">
        <h1 className="text-sn-lg font-semibold text-ink">Bouquet Maker · shop setup</h1>
        <BouquetMakerPanel seed={{ options: bouquetShopTemplate(), saved: false, locked: look === 'locked' }} preview={look !== 'locked'} />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[720px] space-y-3 p-4" data-lab-view={view}>
      <h1 className="text-sn-lg font-semibold text-ink">Bouquet Maker lab</h1>
      <p className="text-sn-base text-ink/70">{open ? 'The designer is open.' : 'The designer is closed.'}</p>
      {!open ? (
        <button type="button" className="underline" onClick={() => setOpen(true)}>
          Open the designer again
        </button>
      ) : (
        <BouquetDesigner
          seed={{ shopName: SHOP, logoUrl, offer: OFFER }}
          start={id || copies ? sampleConfig(id, copies) : null}
          startLook={look === 'hand' ? 'hand' : copies ? 'copies' : undefined}
          preview
          onClose={() => setOpen(false)}
        />
      )}
    </main>
  );
}
