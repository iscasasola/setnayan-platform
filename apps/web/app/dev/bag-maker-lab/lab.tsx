'use client';

/** The Bag Maker lab's body (see page.lab.tsx). Fixture data only: a sample shop, a sample Mood Board, no prices. */
import { useState } from 'react';
import { BAG_SHAPES, bagFigureSpec, fullBagOffer, shapeDefaults, startingBagConfig, type BagConfig, type BagShapeId } from '@/lib/bag-config';
import type { BagStudioView } from '@/lib/bag-3d/types';
import type { BagOpenRead } from '@/app/_components/bag-maker/bag-actions';
import { BagDesigner } from '@/app/_components/bag-maker/bag-designer';
import { BagView } from '@/app/_components/plan3d/kit/bag-view';
import { LAB_HEX } from '../cake-maker-lab/lab-colours';

const SHOP = 'Sample bag shop';
const OFFER = fullBagOffer();

/** The admin preview's read (every pick, no couple data) — or, for ?view=mood, a sample couple's colours and gown. */
function seedOf(view: string): BagOpenRead {
  const base: BagOpenRead = { ok: true, op: 'open', shopName: SHOP, logoUrl: null, offer: OFFER, shopColours: [], mood: [], gown: null, monogramText: null };
  if (view !== 'mood') return base;
  return {
    ...base,
    shopColours: [{ name: 'Champagne', hex: LAB_HEX.hE8D9B5 }],
    mood: [
      { name: 'Lilac', hex: LAB_HEX.hC8B6E2, slot: 'Dominant' },
      { name: 'Old rose', hex: LAB_HEX.hC98B8B, slot: 'Supporting' },
      { name: 'Sage', hex: LAB_HEX.h9CAF94, slot: 'Accent' },
    ],
    gown: { colour: { name: 'Ivory', hex: LAB_HEX.hF5EFE4 }, fabricName: 'Mikado', fabric: 'mikado', laceName: 'Alençon', lace: 'alencon' },
    monogramText: 'A&B',
  };
}

const shapeOf = (raw: string | null): BagShapeId => BAG_SHAPES.find((s) => s.id === raw)?.id ?? 'envelope';

/** A sample design on the chosen shape; "dressed" adds the details a walkthrough needs to see (roses, initials, pearls). */
function sampleConfig(shape: BagShapeId, dress: boolean): BagConfig {
  const c = shapeDefaults(OFFER, shape, startingBagConfig(OFFER));
  if (!dress) return c;
  return { ...c, level: 'expert', colour: { name: 'Old rose', hex: LAB_HEX.hC98B8B }, flowers: true, initials: 'AB', beads: 'pearls', density: 0.3 };
}

function lookOf(raw: string | null): BagStudioView {
  if (raw === 'hand') return { view: 'hand' };
  if (raw === 'open') return { view: 'stand', open: true };
  if (raw === 'copies') return { view: 'copies' };
  return { view: 'stand' };
}

export default function Lab({ view, shape, look, dress }: { view: string; shape: string | null; look: string | null; dress: boolean }) {
  const [open, setOpen] = useState(true);
  const id = shapeOf(shape);

  if (view === 'figure') {
    const c = sampleConfig(id, dress);
    const copies = look === 'copies' ? [{ role: 'Bridesmaid', name: 'Sample one', initials: 'S', colour: { name: 'Sage', hex: LAB_HEX.h9CAF94 } }, { role: 'Bridesmaid', name: 'Sample two', initials: 'T', colour: null }] : [];
    const specs = [bagFigureSpec(c, null), ...copies.map((x) => bagFigureSpec({ ...c, copies }, null, x))];
    return (
      <main className="h-dvh w-full" data-lab-view="figure" data-lab-shape={id}>
        <BagView fill specs={specs} view={lookOf(look)} shopName={SHOP} title={`Sample bag — ${id}`} />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[720px] space-y-3 p-4" data-lab-view={view}>
      <h1 className="text-sn-lg font-semibold text-ink">Bag Maker lab</h1>
      <p className="text-sn-base text-ink/70">{open ? 'The designer is open.' : 'The designer is closed.'}</p>
      {!open ? (
        <button type="button" className="underline" onClick={() => setOpen(true)}>
          Open the designer again
        </button>
      ) : (
        <BagDesigner
          threadId="lab"
          seed={view === 'failed' ? 'failed' : seedOf(view)}
          start={shape || dress ? sampleConfig(id, dress) : null}
          startLook={look === 'hand' ? { view: 'hand' } : look === 'open' ? { open: true } : undefined}
          preview
          onClose={() => setOpen(false)}
        />
      )}
    </main>
  );
}
