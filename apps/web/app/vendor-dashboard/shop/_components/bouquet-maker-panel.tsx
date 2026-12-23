'use client';

/**
 * 💐 SHOP › YOUR WIDGETS › BOUQUET MAKER — the florist's library and its own prices, SET ONCE PER SHOP (specs
 * BOUQUET_MAKER_PLAN_2026-12-22 B2; the Bag Maker's panel is the pattern). Owner, 22 Dec 2026: "keep building the next
 * versions of the makers".
 *
 * Every line reads ONE list (lib/bouquet-maker.ts `BouquetShopOptions`): which shapes it arranges (and its price per
 * piece for S, M and L), which flowers and the colours it gets each in (and its price per stem), the accents, greens,
 * wraps and pearl pins, Expert's "Any colour", and its copies rules. An empty price stays unpriced, never zero — the
 * quote names it instead of guessing. Saved as ONE row per shop (`vendor_bouquet_makers`) through
 * `bouquetAction({ op: 'save' })`, which runs the same `sanitizeBouquetShopOptions` — a refusal is the sentence shown
 * here. Brides never see this page or any amount on it: the florist prices her design in the chat.
 *
 * 🔒 ON SALE since B3 (owner 23 Dec 2026, "Put Bouquet on sale"): a shop that does not hold the Bouquet Maker reads
 *    `locked`; this page says so, saves nothing and sends it to the Toolkit item (its saved library is kept), the Bag
 *    Maker panel's way. A Setnayan admin also sees it on the sample florist from Admin › Studio › Makers (`preview`:
 *    Save is off).
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, RotateCw, Save } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ChosenRow, FormRows, SwitchRow, TypedRow } from '@/app/_components/form-row';
import { useToast } from '@/app/_components/toast/toast-provider';
import { formatAmountInput, parseAmountInput } from '@/lib/service-customization-draft';
import { BOUQUET_COPIES_HARD_MAX, BQ_ACCENTS, BQ_FLOWERS, BQ_FOCAL, BQ_GREENS, BQ_PAL, BQ_SHAPES, BQ_SHAPE_IDS, BQ_WRAPS, type BqSize } from '@/lib/bouquet-config';
import type { BouquetPrice, BouquetPriced, BouquetShopOptions } from '@/lib/bouquet-maker';
import { bouquetAction } from '@/app/_components/bouquet-maker/bouquet-call';
import { makerFloorLogoOn } from '@/lib/maker-brand';
import { MAKER_LOCKED_WORDS } from '@/lib/special-tools';
import { routes } from '@/lib/routes';
import { formatCount } from '@/lib/format-number';

type Seed = { options: BouquetShopOptions; saved: boolean; locked: boolean };
type Load = { s: 'loading' } | { s: 'failed'; message: string } | ({ s: 'ok' } & Seed);

export function BouquetMakerPanel({ seed, preview = false }: { seed?: Seed; /** Admin › Studio and the lab: the sample florist, Save off. */ preview?: boolean } = {}) {
  const [load, setLoad] = useState<Load>(seed ? { s: 'ok', ...seed } : { s: 'loading' });
  const read = useCallback(() => {
    setLoad({ s: 'loading' });
    bouquetAction({ op: 'options' })
      .then((r) => {
        if (r.ok && r.op === 'options') setLoad({ s: 'ok', options: r.options, saved: r.saved, locked: r.locked });
        else setLoad({ s: 'failed', message: r.ok ? 'Couldn’t load your Bouquet Maker.' : r.message });
      })
      .catch(() => setLoad({ s: 'failed', message: 'Couldn’t load your Bouquet Maker.' }));
  }, []);
  useEffect(() => {
    if (!seed) read();
  }, [read, seed]);

  if (load.s === 'loading') {
    return (
      <div className="space-y-3" data-bouquet-maker="loading" aria-busy="true">
        <div className="sn-frame skeleton h-60" />
      </div>
    );
  }
  if (load.s === 'failed') {
    return (
      <div className="sn-frame space-y-2 p-4" data-bouquet-maker="failed" role="alert">
        <p className="text-sn-md font-semibold text-ink">Couldn’t load your Bouquet Maker</p>
        <p className="text-sn-base text-ink/70">{load.message} Nothing was changed.</p>
        <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={read} />
      </div>
    );
  }
  if (load.locked && !preview) {
    return (
      <div className="sn-frame flex items-start gap-3 p-4" data-bouquet-maker="locked">
        <Lock aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
        <span className="min-w-0 flex-1">
          <b className="block text-sn-md text-ink">{MAKER_LOCKED_WORDS}</b>
          <small className="block text-sn-base text-ink/70">
            Brides design their bouquet in your chat, priced from your own list. {load.saved ? 'Your saved library is kept as it is.' : ''}
          </small>
        </span>
        <Link href={routes.vendorDashboard.shop.store.item('tools', 'bouquet_tool')} className="text-sn-base font-semibold text-link underline" data-web-only="">
          See in the Toolkit
        </Link>
      </div>
    );
  }
  return <BouquetMakerEditor start={load.options} saved={load.saved} preview={preview} />;
}

const priceText = (c: number | null) => formatAmountInput(c ?? 0);
const priceOf = (v: string) => parseAmountInput(v) || null;

/** One ticked-and-priced list: every catalogue entry, a switch for "we offer it", and its price when it is on. */
function PricedList<T extends string>({
  title,
  unit,
  catalog,
  list,
  onChange,
  keepOne = false,
  data,
}: {
  title: string;
  unit: string;
  catalog: readonly { id: T; label: string }[];
  list: BouquetPriced<T>[];
  onChange: (next: BouquetPriced<T>[]) => void;
  keepOne?: boolean;
  data: string;
}) {
  const on = (id: T) => list.find((x) => x.id === id);
  const set = (id: T, next: BouquetPriced<T> | null) => onChange(catalog.map((c) => (c.id === id ? next : (on(c.id) ?? null))).filter((x): x is BouquetPriced<T> => x !== null));
  return (
    <section className="space-y-1" data-bouquet-group={data}>
      <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">{title}</h3>
      <FormRows>
        {catalog.map((c) => {
          const row = on(c.id);
          return (
            <div key={c.id}>
              <SwitchRow name={c.label} on={Boolean(row)} disabled={keepOne && Boolean(row) && list.length === 1} onChange={(v) => set(c.id, v ? { id: c.id, centavos: null } : null)} data={`bouquet-${data}`} attrs={{ [`data-bouquet-${data}`]: c.id }} />
              {row ? (
                <TypedRow
                  name={`${c.label}: your price`}
                  amount
                  value={priceText(row.centavos)}
                  empty="Not priced"
                  onType={(v) => set(c.id, { id: c.id, centavos: priceOf(v) })}
                  onKeep={(v) => set(c.id, { id: c.id, centavos: priceOf(v) })}
                  note={unit}
                  data={`bouquet-${data}-price`}
                />
              ) : null}
            </div>
          );
        })}
      </FormRows>
    </section>
  );
}

const SIZE_NAME: Record<BqSize, string> = { s: 'S', m: 'M', l: 'L' };

function BouquetMakerEditor({ start, saved, preview }: { start: BouquetShopOptions; saved: boolean; preview: boolean }) {
  const toast = useToast();
  const [o, setO] = useState<BouquetShopOptions>(start);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const patch = (over: Partial<BouquetShopOptions>) => setO((p) => ({ ...p, ...over }));

  const save = async () => {
    if (preview) return;
    setSaving(true);
    setProblem(null);
    const r = await bouquetAction({ op: 'save', options: o });
    setSaving(false);
    if (r.ok) toast.success('Bouquet Maker saved');
    else {
      setProblem(r.message);
      toast.error(r.message);
    }
  };

  const shapeOn = (id: (typeof BQ_SHAPE_IDS)[number]) => o.shapes.find((s) => s.id === id);
  const flowerOn = (id: (typeof BQ_FOCAL)[number]) => o.flowers.find((f) => f.id === id);

  return (
    <div className="space-y-5" data-bouquet-maker="editor">
      <p className="text-sn-base text-ink/70">Tick what you make and type your prices. An empty price stays unpriced. Brides never see your prices.</p>

      <section className="space-y-1" data-bouquet-group="shape">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Shapes</h3>
        <FormRows>
          {BQ_SHAPE_IDS.map((id) => {
            const row = shapeOn(id);
            return (
              <div key={id}>
                <SwitchRow
                  name={BQ_SHAPES[id].n}
                  on={Boolean(row)}
                  disabled={Boolean(row) && o.shapes.length === 1}
                  onChange={(v) => patch({ shapes: BQ_SHAPE_IDS.flatMap((k) => (k === id ? (v ? [{ id, s: null, m: null, l: null }] : []) : o.shapes.filter((s) => s.id === k))) })}
                  data="bouquet-shape"
                  attrs={{ 'data-bouquet-shape': id }}
                />
                {row
                  ? (['s', 'm', 'l'] as const).map((z) => (
                      <TypedRow
                        key={z}
                        name={`${BQ_SHAPES[id].n}, size ${SIZE_NAME[z]}`}
                        amount
                        value={priceText(row[z])}
                        empty="Not priced"
                        onKeep={(v) => patch({ shapes: o.shapes.map((s) => (s.id === id ? { ...s, [z]: priceOf(v) } : s)) })}
                        note={`arranging, per piece · about ${BQ_SHAPES[id].D[z]} cm`}
                        data="bouquet-shape-price"
                      />
                    ))
                  : null}
              </div>
            );
          })}
        </FormRows>
      </section>

      <section className="space-y-1" data-bouquet-group="flower">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Flowers and their colours</h3>
        <FormRows>
          {BQ_FOCAL.map((id) => {
            const F = BQ_FLOWERS[id];
            const row = flowerOn(id);
            const setRow = (next: typeof row | null) => patch({ flowers: BQ_FOCAL.flatMap((k) => (k === id ? (next ? [next] : []) : o.flowers.filter((f) => f.id === k))) });
            return (
              <div key={id}>
                <SwitchRow
                  name={F.n}
                  on={Boolean(row)}
                  disabled={Boolean(row) && o.flowers.length === 1}
                  onChange={(v) => setRow(v ? { id, cols: [...F.pal], centavos: null } : null)}
                  data="bouquet-flower"
                  attrs={{ 'data-bouquet-flower': id }}
                />
                {row ? (
                  <>
                    <ChosenRow
                      name={`${F.n}: colours you get`}
                      value={null}
                      picked={row.cols}
                      buttonText={row.cols.length === F.pal.length ? 'Every colour' : `${formatCount(row.cols.length)} of ${formatCount(F.pal.length)}`}
                      options={F.pal.map((k) => ({
                        key: k,
                        label: BQ_PAL[k]![1],
                        icon: <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-full border border-ink/20" style={{ background: BQ_PAL[k]![0] }} />,
                      }))}
                      onPick={(k) => {
                        const has = row.cols.includes(k);
                        if (has && row.cols.length === 1) return;
                        setRow({ ...row, cols: F.pal.filter((x) => (x === k ? !has : row.cols.includes(x))) });
                      }}
                      data="bouquet-flower-colours"
                    />
                    <TypedRow
                      name={`${F.n}: your price`}
                      amount
                      value={priceText(row.centavos)}
                      empty="Not priced"
                      onKeep={(v) => setRow({ ...row, centavos: priceOf(v) })}
                      note="per stem"
                      data="bouquet-flower-price"
                    />
                  </>
                ) : null}
              </div>
            );
          })}
        </FormRows>
      </section>

      <PricedList title="Accents" unit="per piece" catalog={(Object.keys(BQ_ACCENTS) as (keyof typeof BQ_ACCENTS)[]).map((id) => ({ id, label: BQ_ACCENTS[id].n }))} list={o.accents} onChange={(accents) => patch({ accents })} data="accent" />
      <PricedList title="Greens" unit="per piece" catalog={(Object.keys(BQ_GREENS) as (keyof typeof BQ_GREENS)[]).map((id) => ({ id, label: BQ_GREENS[id].n }))} list={o.greens} onChange={(greens) => patch({ greens })} data="green" />
      <PricedList title="Wraps" unit="per piece" catalog={(Object.keys(BQ_WRAPS) as (keyof typeof BQ_WRAPS)[]).map((id) => ({ id, label: BQ_WRAPS[id] }))} list={o.wraps} onChange={(wraps) => patch({ wraps })} keepOne data="wrap" />

      <section className="space-y-1" data-bouquet-group="finishing">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Finishing and colours</h3>
        <FormRows>
          <SwitchRow name="Pearl pins" on={o.pearls !== null} onChange={(v) => patch({ pearls: v ? { centavos: null } : null })} data="bouquet-pearls" />
          {o.pearls ? <PriceRow name="Pearl pins: your price" unit="per piece" price={o.pearls} onChange={(pearls) => patch({ pearls })} data="bouquet-pearls-price" /> : null}
          <SwitchRow
            name="Any colour, in Expert"
            on={o.anyColour}
            onChange={(anyColour) => patch({ anyColour })}
            note="A bride may ask for a colour that is not on your list. You confirm in the chat what you can do."
            data="bouquet-any-colour"
          />
        </FormRows>
      </section>

      <section className="space-y-1" data-bouquet-group="copies">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Pieces for the entourage</h3>
        <FormRows>
          <TypedRow
            name="Most pieces in one order"
            value={String(o.copies.max)}
            inputMode="numeric"
            onKeep={(v) => patch({ copies: { ...o.copies, max: Math.min(BOUQUET_COPIES_HARD_MAX, Math.max(1, Number(v.replace(/\D/g, '')) || 1)) } })}
            note={`Her bouquet and the copies · up to ${BOUQUET_COPIES_HARD_MAX}. 1 = no copies.`}
            data="bouquet-copies-max"
          />
          <SwitchRow name="A name on every copy" on={o.copies.nameRequired} onChange={(nameRequired) => patch({ copies: { ...o.copies, nameRequired } })} data="bouquet-copies-name" />
        </FormRows>
      </section>

      <section className="space-y-2" data-bouquet-group="branding">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Shop branding</h3>
        <p className="text-sn-base text-ink/70">Your logo sits in the stage&rsquo;s corner, with &ldquo;made with Setnayan&rdquo; under it.</p>
        <FormRows>
          <SwitchRow
            name="Logo on the floor"
            on={makerFloorLogoOn(o)}
            onChange={(on) => patch({ floorLogo: on })}
            note={makerFloorLogoOn(o) ? 'Printed on the floor in front of the bouquet: your logo, or the Setnayan mark if you have none.' : 'Off: the corner mark stays.'}
            data="bouquet-floor-logo"
          />
        </FormRows>
      </section>

      {problem ? (
        <p role="alert" className="text-sn-base font-semibold text-danger-700">
          {problem}
        </p>
      ) : null}
      {preview ? (
        <ActionButton tone="neutral" icon={Save} label="Preview: saving is off" disabled className="w-full" data-bouquet-save-preview="" />
      ) : (
        <ActionButton tone="brand" icon={Save} label={saving ? 'Saving…' : saved ? 'Save' : 'Turn on Bouquet Maker'} onClick={save} disabled={saving} className="w-full" data-bouquet-save="" />
      )}
    </div>
  );
}

function PriceRow({ name, unit, price, onChange, data }: { name: string; unit: string; price: BouquetPrice; onChange: (p: BouquetPrice) => void; data: string }) {
  return <TypedRow name={name} amount value={priceText(price.centavos)} empty="Not priced" onType={(v) => onChange({ centavos: priceOf(v) })} onKeep={(v) => onChange({ centavos: priceOf(v) })} note={unit} data={data} />;
}
