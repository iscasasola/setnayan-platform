'use client';

/** The Shoe Maker lab's body (see page.lab.tsx). Fixture data only: a sample shop, a sample Mood Board, no prices. */
import { useState } from 'react';
import {
  SHOE_EMBELLISHMENTS,
  SHOE_HEELS,
  SHOE_MATERIALS,
  SHOE_STRAPS,
  SHOE_TYPES,
  SHOE_WEARERS,
  fitShoeConfig,
  shoeFigureSpec,
  startingShoeConfig,
  type ShoeConfig,
  type ShoeWearer,
} from '@/lib/shoe-config';
import { shoeDesignLines, shoeDesignTitle } from '@/lib/shoe-maker';
import { ShoeDesigner } from '@/app/_components/shoe-maker/shoe-designer';
import { ShoeFigure } from '@/app/_components/shoe-maker/shoe-figure';
import { LAB_HEX } from '../cake-maker-lab/lab-colours';

const SHOP = 'Sample shoemaker';
const MOOD = [
  { name: 'Lilac', hex: LAB_HEX.hC8B6E2 },
  { name: 'Old rose', hex: LAB_HEX.hC98B8B },
  { name: 'Sage', hex: LAB_HEX.h9CAF94 },
];

const wearerOf = (raw: string): ShoeWearer => SHOE_WEARERS.find((w) => w.id === raw)?.id ?? 'bride';

/** One sample pair per line, so every variation below is drawn on a shoe it can really go on. */
const women = (over: Partial<ShoeConfig>) => fitShoeConfig({ ...startingShoeConfig('bride'), ...over });

function Tile({ config, note }: { config: ShoeConfig; note: string }) {
  return (
    <figure className="sn-frame p-2" data-lab-shoe={note}>
      <ShoeFigure spec={shoeFigureSpec(config)} title={shoeDesignTitle(config)} idBase={`lab-${note.replace(/[^a-z0-9]/gi, '')}`} />
      <figcaption className="text-center text-sn-sm text-ink/70">{note}</figcaption>
    </figure>
  );
}

function Grid({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-sn-md font-semibold text-ink">{title}</h2>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">{children}</div>
    </section>
  );
}

function Figures() {
  return (
    <main className="mx-auto max-w-[1200px] space-y-6 p-4" data-lab-view="figures">
      <h1 className="text-sn-lg font-semibold text-ink">Shoe Maker · the one drawing</h1>
      <Grid title="Every type, at every heel it takes">
        {SHOE_TYPES.flatMap((t) =>
          t.heels.map((h) => {
            const wearer: ShoeWearer = t.line === 'women' ? 'bride' : t.line === 'men' ? 'groom' : t.id === 'mary_jane' ? 'flower_girl' : 'ring_bearer';
            const config = fitShoeConfig({ ...startingShoeConfig(wearer), type: t.id, heel: h });
            const heel = SHOE_HEELS.find((x) => x.id === h)!.label.toLowerCase();
            return <Tile key={`${t.id}-${h}`} config={config} note={`${t.line} ${t.label}${t.heels.length > 1 ? ` · ${heel}` : ''}`} />;
          }),
        )}
      </Grid>
      <Grid title="Toe shapes · on a pump">
        {SHOE_TYPES[0]!.toes.map((toe) => (
          <Tile key={toe} config={women({ toe })} note={`toe ${toe}`} />
        ))}
      </Grid>
      <Grid title="Materials · on a blush pump">
        {SHOE_MATERIALS.map((m) => (
          <Tile key={m.id} config={women({ material: m.id, colour: { name: 'Old rose', hex: LAB_HEX.hC98B8B } })} note={m.label} />
        ))}
      </Grid>
      <Grid title="Straps · on a block heel">
        {SHOE_STRAPS.map((s) => (
          <Tile key={s.id} config={women({ type: 'block_heel', strap: s.id })} note={s.label} />
        ))}
      </Grid>
      <Grid title="Embellishments · on a burgundy pump">
        {SHOE_EMBELLISHMENTS.map((e) => (
          <Tile key={e.id} config={women({ embellishment: e.id, colour: { name: 'Burgundy', hex: LAB_HEX.h7A1F2B } })} note={e.label} />
        ))}
      </Grid>
    </main>
  );
}

export default function Lab({ view, fail, wearer }: { view: string; fail: boolean; wearer: string }) {
  const [open, setOpen] = useState(true);
  const [done, setDone] = useState<ShoeConfig | null>(null);
  if (view === 'figures') return <Figures />;

  const sending = view === 'send';
  return (
    <main className="mx-auto max-w-[720px] space-y-3 p-4" data-lab-view={view}>
      <h1 className="text-sn-lg font-semibold text-ink">Shoe Maker lab</h1>
      <p className="text-sn-base text-ink/70">{open ? 'The designer is open.' : done ? 'Done. The design, in words:' : 'The designer is closed.'}</p>
      {!open && done ? (
        <ul className="sn-frame space-y-1 p-3 text-sn-base text-ink" data-lab-shoe-done="">
          {shoeDesignLines(done).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : null}
      {!open ? (
        <button type="button" className="underline" onClick={() => setOpen(true)}>
          Open the designer again
        </button>
      ) : (
        <ShoeDesigner
          shopName={SHOP}
          start={done ?? startingShoeConfig(wearerOf(wearer))}
          moodColours={view === 'mood' ? MOOD : []}
          preview={!sending}
          onClose={() => setOpen(false)}
          onDone={(c) => {
            setDone(c);
            setOpen(false);
          }}
          send={sending ? async () => (fail ? { ok: false as const, message: 'The lab refused this send, on purpose.' } : { ok: true as const }) : undefined}
        />
      )}
    </main>
  );
}
