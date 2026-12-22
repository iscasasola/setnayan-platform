'use client';

/**
 * 👜 SHOP › YOUR WIDGETS › BAG MAKER — the shop's library and its own prices, SET ONCE PER SHOP (specs
 * BAG_MAKER_PLAN_2026-12-12 §2 · §7; the Attire Maker's price list is the pattern).
 *
 * Every line reads ONE list (lib/bag-maker.ts `BagShopOptions`): which shapes, materials, closures, hardware, straps and
 * details the shop makes, the sizes it sews, and its own price for each (an empty one stays unpriced, never zero — the
 * quote names it instead of guessing). Saved as ONE row per shop (`vendor_bag_makers`) through `bagAction({ op: 'save' })`,
 * which runs the same `sanitizeBagShopOptions` — a refusal is the sentence shown here. Brides never see this page or any
 * amount on it: the shop prices her design in the chat.
 *
 * 🔒 A PAID WIDGET: open only when paid for this month or year in the Toolkit AND on Pro or Ultra. Locked, the page says
 * so with one door to the Bag Maker's Toolkit page and saves nothing — a saved library stays as it is.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, RotateCw, Save } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { FormRows, SwitchRow, TypedRow } from '@/app/_components/form-row';
import { useToast } from '@/app/_components/toast/toast-provider';
import { formatAmountInput, parseAmountInput } from '@/lib/service-customization-draft';
import { MAKER_LOCKED_WORDS } from '@/lib/special-tools';
import { routes } from '@/lib/routes';
import { BAG_BEADS, BAG_CLOSURES, BAG_COPIES_HARD_MAX, BAG_DIM_BOUNDS, BAG_FABRICS, BAG_METALS, BAG_SHAPES, BAG_STRAPS } from '@/lib/bag-config';
import type { BagPrice, BagPriced, BagShopOptions } from '@/lib/bag-maker';
import { bagAction } from '@/app/_components/bag-maker/bag-call';
import { makerFloorLogoOn } from '@/lib/maker-brand';

type Load = { s: 'loading' } | { s: 'failed'; message: string } | { s: 'ok'; options: BagShopOptions; saved: boolean; locked: boolean };

export function BagMakerPanel({ seed }: { seed?: { options: BagShopOptions; saved: boolean; locked: boolean } } = {}) {
  const [load, setLoad] = useState<Load>(seed ? { s: 'ok', ...seed } : { s: 'loading' });
  const read = useCallback(() => {
    setLoad({ s: 'loading' });
    bagAction({ op: 'options' })
      .then((r) => {
        if (r.ok && r.op === 'options') setLoad({ s: 'ok', options: r.options, saved: r.saved, locked: r.locked });
        else setLoad({ s: 'failed', message: r.ok ? 'Couldn’t load your Bag Maker.' : r.message });
      })
      .catch(() => setLoad({ s: 'failed', message: 'Couldn’t load your Bag Maker.' }));
  }, []);
  useEffect(() => {
    if (!seed) read();
  }, [read, seed]);

  if (load.s === 'loading') {
    return (
      <div className="space-y-3" data-bag-maker="loading" aria-busy="true">
        <div className="sn-frame skeleton h-60" />
      </div>
    );
  }
  if (load.s === 'failed') {
    return (
      <div className="sn-frame space-y-2 p-4" data-bag-maker="failed" role="alert">
        <p className="text-sn-md font-semibold text-ink">Couldn’t load your Bag Maker</p>
        <p className="text-sn-base text-ink/70">{load.message} Nothing was changed.</p>
        <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={read} />
      </div>
    );
  }
  if (load.locked) {
    return (
      <div className="sn-frame flex items-start gap-3 p-4" data-bag-maker="locked">
        <Lock aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
        <span className="min-w-0 flex-1">
          <b className="block text-sn-md text-ink">{MAKER_LOCKED_WORDS}</b>
          <small className="block text-sn-base text-ink/70">
            Brides design their bag in your chat, priced from your own list. {load.saved ? 'Your saved library is kept as it is.' : ''}
          </small>
        </span>
        <Link href={routes.vendorDashboard.shop.store.item('tools', 'bag_tool')} className="text-sn-base font-semibold text-link underline" data-web-only="">
          See in the Toolkit
        </Link>
      </div>
    );
  }
  return <BagMakerEditor start={load.options} saved={load.saved} />;
}

/** One ticked-and-priced list: every catalog entry, a switch for "we make it", and its price when it is on. */
function PricedList<T extends string>({
  title,
  unit,
  catalog,
  list,
  onChange,
  keepOne = true,
  data,
}: {
  title: string;
  unit: string;
  catalog: readonly { id: T; label: string }[];
  list: BagPriced<T>[];
  onChange: (next: BagPriced<T>[]) => void;
  keepOne?: boolean;
  data: string;
}) {
  const on = (id: T) => list.find((x) => x.id === id);
  const set = (id: T, next: BagPriced<T> | null) => {
    const rest = catalog.map((c) => (c.id === id ? next : (on(c.id) ?? null))).filter((x): x is BagPriced<T> => x !== null);
    onChange(rest);
  };
  return (
    <section className="space-y-1" data-bag-group={data}>
      <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">{title}</h3>
      <FormRows>
        {catalog.map((c) => {
          const row = on(c.id);
          return (
            <div key={c.id}>
              <SwitchRow name={c.label} on={Boolean(row)} disabled={keepOne && Boolean(row) && list.length === 1} onChange={(v) => set(c.id, v ? { id: c.id, centavos: null } : null)} data={`bag-${data}`} attrs={{ [`data-bag-${data}`]: c.id }} />
              {row ? (
                <TypedRow
                  name={`${c.label}: your price`}
                  amount
                  value={formatAmountInput(row.centavos ?? 0)}
                  empty="Not priced"
                  onType={(v) => set(c.id, { id: c.id, centavos: parseAmountInput(v) || null })}
                  onKeep={(v) => set(c.id, { id: c.id, centavos: parseAmountInput(v) || null })}
                  note={unit}
                  data={`bag-${data}-price`}
                />
              ) : null}
            </div>
          );
        })}
      </FormRows>
    </section>
  );
}

function PriceRow({ name, unit, price, onChange, data }: { name: string; unit: string; price: BagPrice; onChange: (p: BagPrice) => void; data: string }) {
  return (
    <TypedRow
      name={name}
      amount
      value={formatAmountInput(price.centavos ?? 0)}
      empty="Not priced"
      onType={(v) => onChange({ centavos: parseAmountInput(v) || null })}
      onKeep={(v) => onChange({ centavos: parseAmountInput(v) || null })}
      note={unit}
      data={data}
    />
  );
}

/** "12–34" → [12, 34] inside the widest range; anything else leaves the range as it was. */
function readRange(raw: string, bounds: [number, number], was: [number, number]): [number, number] {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*[-–to ]+\s*(\d+(?:[.,]\d+)?)\s*$/.exec(raw);
  if (!m) return was;
  const a = Number(m[1]!.replace(',', '.'));
  const b = Number(m[2]!.replace(',', '.'));
  const lo = Math.max(bounds[0], Math.min(a, b));
  const hi = Math.min(bounds[1], Math.max(a, b));
  return lo < hi ? [lo, hi] : was;
}

function BagMakerEditor({ start, saved }: { start: BagShopOptions; saved: boolean }) {
  const toast = useToast();
  const [o, setO] = useState<BagShopOptions>(start);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const patch = (over: Partial<BagShopOptions>) => setO((p) => ({ ...p, ...over }));

  const save = async () => {
    setSaving(true);
    setProblem(null);
    const r = await bagAction({ op: 'save', options: o });
    setSaving(false);
    if (r.ok) toast.success('Bag Maker saved');
    else {
      setProblem(r.message);
      toast.error(r.message);
    }
  };

  const dims = [
    ['w', 'Widths you make'],
    ['h', 'Heights you make'],
    ['d', 'Depths you make'],
  ] as const;

  return (
    <div className="space-y-5" data-bag-maker="editor">
      <p className="text-sn-base text-ink/70">
        Tick what you make and type your prices. An empty price stays unpriced. Brides never see your prices.
      </p>
      <PricedList title="Shapes" unit="making, per bag" catalog={BAG_SHAPES} list={o.shapes} onChange={(shapes) => patch({ shapes })} data="shape" />

      <section className="space-y-1" data-bag-group="sizes">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Sizes you sew</h3>
        <FormRows>
          {dims.map(([k, name]) => (
            <TypedRow
              key={k}
              name={name}
              value={`${o.limits[k][0]}–${o.limits[k][1]}`}
              onKeep={(v) => patch({ limits: { ...o.limits, [k]: readRange(v, [...BAG_DIM_BOUNDS[k]] as [number, number], o.limits[k]) } })}
              note={`cm, outside · from ${BAG_DIM_BOUNDS[k][0]} to ${BAG_DIM_BOUNDS[k][1]}`}
              data="bag-limit"
            />
          ))}
        </FormRows>
      </section>

      <PricedList title="Outer materials" unit="per metre" catalog={BAG_FABRICS} list={o.fabrics} onChange={(fabrics) => patch({ fabrics })} data="fabric" />

      <section className="space-y-1" data-bag-group="inside">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Lining and stiffening</h3>
        <FormRows>
          <PriceRow name="Lining" unit="per metre" price={o.lining} onChange={(lining) => patch({ lining })} data="bag-lining" />
          <PriceRow name="Stiffening" unit="per metre" price={o.stiffening} onChange={(stiffening) => patch({ stiffening })} data="bag-stiffening" />
        </FormRows>
      </section>

      <PricedList title="Closures" unit="hardware, per bag" catalog={BAG_CLOSURES} list={o.closures} onChange={(closures) => patch({ closures })} data="closure" />

      <section className="space-y-1" data-bag-group="metals">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Hardware colours</h3>
        <FormRows>
          {BAG_METALS.map((m) => {
            const on = o.metals.includes(m.id);
            return (
              <SwitchRow
                key={m.id}
                name={m.label}
                on={on}
                disabled={on && o.metals.length === 1}
                onChange={(v) => patch({ metals: BAG_METALS.map((x) => x.id).filter((id) => (id === m.id ? v : o.metals.includes(id))) })}
                data="bag-metal"
              />
            );
          })}
        </FormRows>
      </section>

      <PricedList
        title="Straps"
        unit="per bag"
        catalog={BAG_STRAPS.filter((s): s is (typeof BAG_STRAPS)[number] & { id: Exclude<(typeof s)['id'], 'none'> } => s.id !== 'none')}
        list={o.straps}
        onChange={(straps) => patch({ straps })}
        keepOne={false}
        data="strap"
      />

      <section className="space-y-1" data-bag-group="details">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Details and personalising</h3>
        <FormRows>
          <SwitchRow name="Lace" on={o.lace !== null} onChange={(v) => patch({ lace: v ? { centavos: null } : null })} data="bag-lace" />
          {o.lace ? <PriceRow name="Lace: your price" unit="per bag" price={o.lace} onChange={(lace) => patch({ lace })} data="bag-lace-price" /> : null}
          <SwitchRow name="Fabric flowers" on={o.flowers !== null} onChange={(v) => patch({ flowers: v ? { centavos: null } : null })} data="bag-flowers" />
          {o.flowers ? <PriceRow name="Fabric flowers: your price" unit="per bag" price={o.flowers} onChange={(flowers) => patch({ flowers })} data="bag-flowers-price" /> : null}
          <SwitchRow name="Embroidered initials" on={o.initials !== null} onChange={(v) => patch({ initials: v ? { centavos: null } : null })} data="bag-initials" />
          {o.initials ? <PriceRow name="Initials: your price" unit="per bag" price={o.initials} onChange={(initials) => patch({ initials })} data="bag-initials-price" /> : null}
          <SwitchRow name="The couple’s event monogram" on={o.monogram} onChange={(monogram) => patch({ monogram })} note="Stitched instead of initials, at the initials’ price." data="bag-monogram" />
          <SwitchRow name="Your label inside" on={o.label} onChange={(label) => patch({ label })} data="bag-label" />
        </FormRows>
      </section>

      <PricedList
        title="Beading"
        unit="per bag"
        catalog={BAG_BEADS.filter((b): b is (typeof BAG_BEADS)[number] & { id: Exclude<(typeof b)['id'], 'none'> } => b.id !== 'none')}
        list={o.beads}
        onChange={(beads) => patch({ beads })}
        keepOne={false}
        data="beads"
      />

      <section className="space-y-1" data-bag-group="copies">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Bags for the entourage</h3>
        <FormRows>
          <TypedRow
            name="Most bags in one order"
            value={String(o.copies.max)}
            inputMode="numeric"
            onKeep={(v) => patch({ copies: { ...o.copies, max: Math.min(BAG_COPIES_HARD_MAX, Math.max(1, Number(v.replace(/\D/g, '')) || 1)) } })}
            note={`Her bag and the copies · up to ${BAG_COPIES_HARD_MAX}. 1 = no copies.`}
            data="bag-copies-max"
          />
          <SwitchRow name="A name on every copy" on={o.copies.nameRequired} onChange={(nameRequired) => patch({ copies: { ...o.copies, nameRequired } })} data="bag-copies-name" />
          <SwitchRow name="A colour per copy" on={o.copies.colourPerCopy} onChange={(colourPerCopy) => patch({ copies: { ...o.copies, colourPerCopy } })} data="bag-copies-colour" />
        </FormRows>
      </section>

      <section className="space-y-2" data-bag-group="branding">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Shop branding</h3>
        <p className="text-sn-base text-ink/70">Your logo sits in the stage&rsquo;s corner, with &ldquo;made with Setnayan&rdquo; under it.</p>
        <FormRows>
          <SwitchRow
            name="Logo on the floor"
            on={makerFloorLogoOn(o)}
            onChange={(on) => patch({ floorLogo: on })}
            note={makerFloorLogoOn(o) ? 'Printed on the floor in front of the bag: your logo, or the Setnayan mark if you have none.' : 'Off: the corner mark stays.'}
            data="bag-floor-logo"
          />
        </FormRows>
      </section>

      {problem ? (
        <p role="alert" className="text-sn-base font-semibold text-danger-700">
          {problem}
        </p>
      ) : null}
      <ActionButton tone="brand" icon={Save} label={saving ? 'Saving…' : saved ? 'Save' : 'Turn on Bag Maker'} onClick={save} disabled={saving} className="w-full" data-bag-save="" />
    </div>
  );
}
