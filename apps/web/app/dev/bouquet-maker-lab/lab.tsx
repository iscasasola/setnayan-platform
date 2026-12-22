'use client';

/** The Bouquet Maker lab's body (see page.lab.tsx). Fixture data only: the sample florist, the sample library, no prices. */
import { useState } from 'react';
import { BQ_PAL, BQ_SHAPE_IDS, fullBouquetOffer, newBouquetCopy, startingBouquetConfig, type BouquetConfig, type BqShape } from '@/lib/bouquet-config';
import { makerShopLogoUrl } from '@/lib/maker-brand';
import { BouquetDesigner } from '@/app/_components/bouquet-maker/bouquet-designer';
import { BouquetView } from '@/app/_components/bouquet-maker/bouquet-view';
import { BouquetMakerPanel } from '@/app/vendor-dashboard/shop/_components/bouquet-maker-panel';
import { BouquetInviteCard } from '@/app/_components/chat/cards/bouquet-invite-card';
import { BouquetDesignCard } from '@/app/_components/chat/cards/bouquet-design-card';
import type { BouquetDesignRead, BouquetOpenRead } from '@/app/_components/bouquet-maker/bouquet-actions';
import { bouquetDesignRows, bouquetQuoteOf, bouquetQuotePrefill, bouquetShopTemplate } from '@/lib/bouquet-maker';

const SHOP = 'Sample florist';
const OFFER = fullBouquetOffer();
/** A sample Mood Board (the bride's bouquet colour first, then the reception's), for `?mood=1`. */
const MOOD: BouquetOpenRead['mood'] = [
  { hex: BQ_PAL.blush![0], name: 'Blush', slot: 'Bridal bouquet' },
  { hex: BQ_PAL.ivory![0], name: 'Ivory', slot: 'Dominant' },
  { hex: BQ_PAL.deep![0], name: 'Deep green', slot: 'Supporting' },
];
const SAMPLE_COUNTS = { rose: 9, ranunculus: 5 };

/** A design card's read on fixture data: the rows, and for the florist the quote from the fresh (unpriced) library. */
function sampleDesignRead(viewer: 'couple' | 'vendor', c: BouquetConfig, replaced = false): BouquetDesignRead {
  const rows = bouquetDesignRows(c, SAMPLE_COUNTS);
  const q = bouquetQuoteOf(bouquetShopTemplate(), c, SAMPLE_COUNTS);
  return { ok: true, op: 'design', viewer, config: c, counts: SAMPLE_COUNTS, rows, quote: viewer === 'vendor' ? { ...q, prefill: bouquetQuotePrefill(q, rows) } : null, replaced, sentAt: '2026-12-22T10:00:00Z' };
}

const shapeOf = (raw: string | null): BqShape | null => BQ_SHAPE_IDS.find((s) => s === raw) ?? null;

/** A sample design on the chosen shape; `copies` adds two sample pieces (a bridesmaid's and a ninong's). */
function sampleConfig(shape: BqShape | null, copies: boolean): BouquetConfig {
  const c = startingBouquetConfig(OFFER);
  if (shape) c.shape = shape;
  if (shape === 'sheaf') c.finish = 'exposed';
  if (copies) c.copies = [{ ...newBouquetCopy(c, 'Bridesmaid'), name: 'Sample one' }, { ...newBouquetCopy(c, 'Ninong'), name: 'Sample two' }];
  return c;
}

export default function Lab({ view, shape, look, logo, mood, chat }: { view: string; shape: string | null; look: string | null; logo: string | null; mood: boolean; chat: boolean }) {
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

  if (view === 'cards') {
    // B2: the chat's two cards on fixture data — the florist's invite and the bride's design, as each side sees them.
    const c = sampleConfig(id, copies);
    return (
      <main className="mx-auto max-w-[720px] space-y-4 p-4" data-lab-view="cards">
        <h1 className="text-sn-lg font-semibold text-ink">Bouquet Maker · chat cards</h1>
        <ul className="space-y-4">
          <li><BouquetInviteCard threadId="lab" viewer="couple" shopName={SHOP} stamp="Sample florist · 10:00" /></li>
          <li><BouquetInviteCard threadId="lab" viewer="vendor" shopName="Your shop" stamp="You · 10:00" /></li>
          <li><BouquetDesignCard threadId="lab" messageId="lab-1" seed={sampleDesignRead('couple', c)} stamp="You · sent from the Bouquet Maker · 10:05" /></li>
          <li><BouquetDesignCard threadId="lab" messageId="lab-2" seed={sampleDesignRead('vendor', c)} stamp="Sample couple · sent from the Bouquet Maker · 10:05" /></li>
          <li><BouquetDesignCard threadId="lab" messageId="lab-3" seed={sampleDesignRead('couple', c, true)} /></li>
          <li><BouquetDesignCard threadId="lab" messageId="lab-4" seed="failed" /></li>
        </ul>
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
          threadId="lab"
          seed={{ ok: true, op: 'open', shopName: SHOP, logoUrl, offer: OFFER, mood: mood ? MOOD : [] }}
          start={id || copies ? sampleConfig(id, copies) : null}
          startLook={look === 'hand' ? 'hand' : copies ? 'copies' : undefined}
          preview={!chat}
          onClose={() => setOpen(false)}
        />
      )}
    </main>
  );
}
