'use client';

/**
 * 💍 SHOP › YOUR WIDGETS › JEWELLERY MAKER — the jeweller's own library, SET ONCE PER SHOP (RING_MAKER_PLAN_2026-12-12
 * §3, §6, §7; steps R3/R5). Owner, 21 Dec 2026: "make ring maker and other makers live".
 *
 * What they make (metals and their purity, stones, stone shapes, settings, band shapes, stone rows, finishes,
 * engraving) and THEIR OWN prices: metal per gram with the date it was set (metal prices change often), each stone per
 * carat, each small stone, labour per setting, making a band, each finish, engraving, resizing. An empty price stays
 * "not priced" — never zero, never guessed; the quote says so. Their size scale (ISO, or their own chart — none is
 * built in) and house rules (allowances in their own words). Saved as ONE row per shop (`vendor_ring_makers`) through
 * `ringAction({ op: 'save' })`, which runs the same `sanitizeRingShopOptions` — a refusal is the sentence shown here.
 * Couples never see this page or any amount on it.
 *
 * 🔒 A PAID WIDGET: open only when paid for this month or year in the Toolkit AND on Pro or Ultra (the makers' rule).
 * Locked, the page says so with one door to its Toolkit page and saves nothing — a saved library stays as it is.
 *
 * Lazy-loaded from the tile (shop-makers.tsx), so none of it is in the Shop's first load.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, Plus, RotateCw, Save, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ChosenRow, FormRows, SwitchRow, TypedRow } from '@/app/_components/form-row';
import { useToast } from '@/app/_components/toast/toast-provider';
import { formatAmountInput, parseAmountInput } from '@/lib/service-customization-draft';
import { MAKER_LOCKED_WORDS } from '@/lib/special-tools';
import { routes } from '@/lib/routes';
import { RING_FINISHES, RING_GEMS, RING_METALS, RING_PROFILES, RING_ROWS, RING_SETTINGS, RING_SHAPES, RING_SIZE_MM } from '@/lib/ring-config';
import { RING_CHART_MAX, RING_PURITIES, RING_RULES_MAX, piecesOf, ringShopTemplate, type RingPrice, type RingShopOptions } from '@/lib/ring-maker';
import { EAR_BACKS, EAR_STYLES, HEAD_BASES, HEAD_MOTIFS, HEAD_WEARERS, JEWEL_KINDS, NECK_CHAINS, NECK_CLASPS } from '@/lib/jewel-config';
import { ringAction } from '@/app/_components/ring-maker/ring-call';

type Load = { s: 'loading' } | { s: 'failed'; message: string } | { s: 'ok'; options: RingShopOptions; saved: boolean; locked: boolean };

const todayManila = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
const priceText = (c: RingPrice) => (c == null ? '' : formatAmountInput(c));
const priceOf = (raw: string): RingPrice => {
  const c = parseAmountInput(raw);
  return c > 0 ? c : null;
};
const H = ({ children }: { children: React.ReactNode }) => <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">{children}</h3>;
const SCALE_OPTIONS = [
  { key: 'none', label: 'Millimetres only' },
  { key: 'iso', label: 'ISO (mm round the inside)' },
  { key: 'own', label: 'My own size chart' },
] as const;

export function RingMakerPanel({ seed }: { seed?: { options: RingShopOptions; saved: boolean; locked: boolean } } = {}) {
  const [load, setLoad] = useState<Load>(seed ? { s: 'ok', ...seed } : { s: 'loading' });
  const read = useCallback(() => {
    setLoad({ s: 'loading' });
    ringAction({ op: 'options' })
      .then((r) => {
        if (r.ok && r.op === 'options') setLoad({ s: 'ok', options: r.options, saved: r.saved, locked: r.locked });
        else setLoad({ s: 'failed', message: r.ok ? 'Couldn’t load your Jewellery Maker.' : r.message });
      })
      .catch(() => setLoad({ s: 'failed', message: 'Couldn’t load your Jewellery Maker.' }));
  }, []);
  useEffect(() => {
    if (!seed) read();
  }, [read, seed]);

  if (load.s === 'loading') {
    return (
      <div className="space-y-3" data-ring-maker="loading" aria-busy="true">
        <div className="sn-frame skeleton h-60" />
      </div>
    );
  }
  if (load.s === 'failed') {
    return (
      <div className="sn-frame space-y-2 p-4" data-ring-maker="failed" role="alert">
        <p className="text-sn-md font-semibold text-ink">Couldn’t load your Jewellery Maker</p>
        <p className="text-sn-base text-ink/70">{load.message} Nothing was changed.</p>
        <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={read} />
      </div>
    );
  }
  if (load.locked) {
    return (
      <div className="sn-frame flex items-start gap-3 p-4" data-ring-maker="locked">
        <Lock aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
        <span className="min-w-0 flex-1">
          <b className="block text-sn-md text-ink">{MAKER_LOCKED_WORDS}</b>
          <small className="block text-sn-base text-ink/70">
            Couples design their rings and jewellery in your chat, and you quote from your own prices. {load.saved ? 'Your saved library is kept as it is.' : ''}
          </small>
        </span>
        <Link href={routes.vendorDashboard.shop.store.item('tools', 'jewelry_tool')} className="text-sn-base font-semibold text-link underline" data-web-only="">
          See in the Toolkit
        </Link>
      </div>
    );
  }
  return <RingMakerEditor start={load.options} saved={load.saved} />;
}

function RingMakerEditor({ start, saved }: { start: RingShopOptions; saved: boolean }) {
  const toast = useToast();
  const [o, setO] = useState<RingShopOptions>(start);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  /** Offer / stop offering one id in a priced list (a new one starts unpriced). */
  const toggle = <K extends 'finishes' | 'gems' | 'settings', P extends string>(key: K, id: string, priceKey: P, on: boolean) =>
    setO((p) => {
      const list = p[key] as unknown as ({ id: string } & Record<P, RingPrice>)[];
      const next = on ? (list.some((x) => x.id === id) ? list : [...list, { id, [priceKey]: null } as { id: string } & Record<P, RingPrice>]) : list.filter((x) => x.id !== id);
      return { ...p, [key]: next };
    });
  const setPrice = <K extends 'finishes' | 'gems' | 'settings', P extends string>(key: K, id: string, priceKey: P, raw: string) =>
    setO((p) => ({ ...p, [key]: (p[key] as unknown as ({ id: string } & Record<P, RingPrice>)[]).map((x) => (x.id === id ? { ...x, [priceKey]: priceOf(raw) } : x)) }));
  const flip = <K extends 'shapes' | 'profiles' | 'rows'>(key: K, id: string, on: boolean) =>
    setO((p) => {
      const list = p[key] as string[];
      return { ...p, [key]: on ? [...new Set([...list, id])] : list.filter((x) => x !== id) };
    });
  const scaleKey = o.sizeScale == null ? 'none' : o.sizeScale.kind;
  const chart = o.sizeScale?.kind === 'own' ? o.sizeScale : null;
  const setChart = (next: { name: string; rows: { label: string; mm: number }[] }) => setO((p) => ({ ...p, sizeScale: { kind: 'own', ...next } }));

  const save = async () => {
    setSaving(true);
    setProblem(null);
    const r = await ringAction({ op: 'save', options: o });
    setSaving(false);
    if (r.ok) toast.success('Library saved');
    else {
      setProblem(r.message);
      toast.error(r.message);
    }
  };

  // 💎 V2 (owner 22 Dec 2026, "keep building the next versions of the makers"): the pieces this shop makes. A library
  // saved before V2 makes rings only; the earrings' own list starts from the template the first time it is ticked.
  const pieces = piecesOf(o);
  const ear = o.earrings ?? ringShopTemplate().earrings!;
  const setEar = (next: NonNullable<RingShopOptions['earrings']>) => setO((p) => ({ ...p, earrings: next }));
  const neck = o.necklaces ?? ringShopTemplate().necklaces!;
  const setNeck = (next: NonNullable<RingShopOptions['necklaces']>) => setO((p) => ({ ...p, necklaces: next }));
  const head = o.headpieces ?? ringShopTemplate().headpieces!;
  const setHead = (next: NonNullable<RingShopOptions['headpieces']>) => setO((p) => ({ ...p, headpieces: next }));

  return (
    <div className="space-y-5" data-ring-maker="editor">
      {saved ? null : <p className="text-sn-base text-ink/70">Set what you make and your own prices once. Couples only see what you offer, and never a price.</p>}

      <section className="space-y-1" data-ring-group="pieces">
        <H>What you make</H>
        <p className="text-sn-base text-ink/70">Couples design only the pieces you tick. Each uses your metals, stones, settings and finishes.</p>
        <FormRows>
          {JEWEL_KINDS.map((k) => (
            <SwitchRow
              key={k.id}
              name={k.label}
              on={pieces.includes(k.id)}
              onChange={(on) =>
                setO((p) => {
                  const now = piecesOf(p);
                  const next = on ? JEWEL_KINDS.map((x) => x.id).filter((x) => x === k.id || now.includes(x)) : now.filter((x) => x !== k.id);
                  return { ...p, pieces: next, ...(k.id === 'earrings' && on && !p.earrings ? { earrings: ringShopTemplate().earrings } : {}), ...(k.id === 'necklace' && on && !p.necklaces ? { necklaces: ringShopTemplate().necklaces } : {}), ...(k.id === 'headpiece' && on && !p.headpieces ? { headpieces: ringShopTemplate().headpieces } : {}) };
                })
              }
              data="ring-piece"
              attrs={{ 'data-ring-piece': k.id }}
            />
          ))}
        </FormRows>
      </section>

      {pieces.includes('earrings') ? (
        <section className="space-y-1" data-ring-group="earrings">
          <H>Earrings</H>
          <p className="text-sn-base text-ink/70">Your labour for making a pair of each. The metal, stones and settings are priced from your lists below.</p>
          <FormRows>
            {EAR_STYLES.map((st) => {
              const mine = ear.styles.find((x) => x.id === st.id);
              return (
                <div key={st.id}>
                  <SwitchRow name={st.label} on={!!mine} onChange={(on) => setEar({ ...ear, styles: on ? [...ear.styles, { id: st.id, labourCentavos: null }] : ear.styles.filter((x) => x.id !== st.id) })} data="ring-ear-style" />
                  {mine ? (
                    <TypedRow
                      name={`${st.label}: making a pair`}
                      amount
                      value={priceText(mine.labourCentavos)}
                      empty="Not priced"
                      onKeep={(v) => setEar({ ...ear, styles: ear.styles.map((x) => (x.id === st.id ? { ...x, labourCentavos: priceOf(v) } : x)) })}
                      data="ring-ear-style-price"
                    />
                  ) : null}
                </div>
              );
            })}
          </FormRows>
          <p className="pt-2 text-sn-md font-semibold text-ink">Backs</p>
          <FormRows>
            {EAR_BACKS.map((b) => (
              <SwitchRow key={b.id} name={b.label} on={ear.backs.includes(b.id)} onChange={(on) => setEar({ ...ear, backs: on ? [...new Set([...ear.backs, b.id])] : ear.backs.filter((x) => x !== b.id) })} data="ring-ear-back" />
            ))}
          </FormRows>
        </section>
      ) : null}

      {pieces.includes('necklace') ? (
        <section className="space-y-1" data-ring-group="necklaces">
          <H>Necklaces</H>
          <p className="text-sn-base text-ink/70">Your labour for each chain. Metal is priced by weight; a pendant’s stone and setting from your lists.</p>
          <FormRows>
            {NECK_CHAINS.map((ch) => {
              const mine = neck.chains.find((x) => x.id === ch.id);
              return (
                <div key={ch.id}>
                  <SwitchRow name={`${ch.label} chain`} on={!!mine} onChange={(on) => setNeck({ ...neck, chains: on ? [...neck.chains, { id: ch.id, labourCentavos: null }] : neck.chains.filter((x) => x.id !== ch.id) })} data="ring-neck-chain" />
                  {mine ? (
                    <TypedRow
                      name={`${ch.label} chain: making it`}
                      amount
                      value={priceText(mine.labourCentavos)}
                      empty="Not priced"
                      onKeep={(v) => setNeck({ ...neck, chains: neck.chains.map((x) => (x.id === ch.id ? { ...x, labourCentavos: priceOf(v) } : x)) })}
                      data="ring-neck-chain-price"
                    />
                  ) : null}
                </div>
              );
            })}
          </FormRows>
          <p className="pt-2 text-sn-md font-semibold text-ink">Clasps</p>
          <FormRows>
            {NECK_CLASPS.map((cl) => {
              const mine = neck.clasps.find((x) => x.id === cl.id);
              return (
                <div key={cl.id}>
                  <SwitchRow name={cl.label} on={!!mine} onChange={(on) => setNeck({ ...neck, clasps: on ? [...neck.clasps, { id: cl.id, centavos: null }] : neck.clasps.filter((x) => x.id !== cl.id) })} data="ring-neck-clasp" />
                  {mine ? (
                    <TypedRow
                      name={`${cl.label}: price`}
                      amount
                      value={priceText(mine.centavos)}
                      empty="Not priced"
                      onKeep={(v) => setNeck({ ...neck, clasps: neck.clasps.map((x) => (x.id === cl.id ? { ...x, centavos: priceOf(v) } : x)) })}
                      data="ring-neck-clasp-price"
                    />
                  ) : null}
                </div>
              );
            })}
          </FormRows>
          <p className="pt-2 text-sn-md font-semibold text-ink">Pendants</p>
          <FormRows>
            <SwitchRow name="I make pendants" on={!!neck.pendant} onChange={(on) => setNeck({ ...neck, pendant: on ? { labourCentavos: null } : null })} data="ring-neck-pendant" />
            {neck.pendant ? (
              <TypedRow
                name="Making a pendant (its bail and finishing)"
                amount
                value={priceText(neck.pendant.labourCentavos)}
                empty="Not priced"
                onKeep={(v) => setNeck({ ...neck, pendant: { labourCentavos: priceOf(v) } })}
                data="ring-neck-pendant-price"
              />
            ) : null}
          </FormRows>
        </section>
      ) : null}

      {pieces.includes('headpiece') ? (
        <section className="space-y-1" data-ring-group="headpieces">
          <H>Headpieces</H>
          <p className="text-sn-base text-ink/70">Tiaras, headbands and combs. Metal is priced by weight; small stones at your small-stone price.</p>
          <FormRows>
            {HEAD_BASES.map((b) => {
              const mine = head.bases.find((x) => x.id === b.id);
              return (
                <div key={b.id}>
                  <SwitchRow name={b.label} on={!!mine} onChange={(on) => setHead({ ...head, bases: on ? [...head.bases, { id: b.id, labourCentavos: null }] : head.bases.filter((x) => x.id !== b.id) })} data="ring-head-base" />
                  {mine ? (
                    <TypedRow
                      name={`${b.label}: making it`}
                      amount
                      value={priceText(mine.labourCentavos)}
                      empty="Not priced"
                      onKeep={(v) => setHead({ ...head, bases: head.bases.map((x) => (x.id === b.id ? { ...x, labourCentavos: priceOf(v) } : x)) })}
                      data="ring-head-base-price"
                    />
                  ) : null}
                </div>
              );
            })}
          </FormRows>
          <p className="pt-2 text-sn-md font-semibold text-ink">Motifs</p>
          <FormRows>
            {HEAD_MOTIFS.map((m) => {
              const mine = head.motifs.find((x) => x.id === m.id);
              return (
                <div key={m.id}>
                  <SwitchRow name={m.label} on={!!mine} onChange={(on) => setHead({ ...head, motifs: on ? [...head.motifs, { id: m.id, labourCentavos: null }] : head.motifs.filter((x) => x.id !== m.id) })} data="ring-head-motif" />
                  {mine ? (
                    <TypedRow
                      name={`${m.label}: the work`}
                      amount
                      value={priceText(mine.labourCentavos)}
                      empty="Not priced"
                      onKeep={(v) => setHead({ ...head, motifs: head.motifs.map((x) => (x.id === m.id ? { ...x, labourCentavos: priceOf(v) } : x)) })}
                      data="ring-head-motif-price"
                    />
                  ) : null}
                </div>
              );
            })}
          </FormRows>
          <p className="pt-2 text-sn-md font-semibold text-ink">Pearls and sizes</p>
          <FormRows>
            <SwitchRow name="I set pearls" on={!!head.pearl} onChange={(on) => setHead({ ...head, pearl: on ? { centavos: null } : null })} data="ring-head-pearls" />
            {head.pearl ? (
              <TypedRow name="Each pearl" amount value={priceText(head.pearl.centavos)} empty="Not priced" onKeep={(v) => setHead({ ...head, pearl: { centavos: priceOf(v) } })} data="ring-head-pearl-price" />
            ) : null}
            {HEAD_WEARERS.map((w) => (
              <SwitchRow
                key={w.id}
                name={w.id === 'child' ? 'Flower-girl sizes' : 'Bridal sizes'}
                on={head.wearers.includes(w.id)}
                onChange={(on) => setHead({ ...head, wearers: on ? HEAD_WEARERS.map((x) => x.id).filter((x) => x === w.id || head.wearers.includes(x)) : head.wearers.filter((x) => x !== w.id) })}
                data="ring-head-wearer"
              />
            ))}
          </FormRows>
        </section>
      ) : null}

      <section className="space-y-1" data-ring-group="metals">
        <H>Metals</H>
        <p className="text-sn-base text-ink/70">Your price per gram, with the day you set it. The quote shows that day.</p>
        <FormRows>
          {RING_METALS.map((m) => {
            const mine = o.metals.find((x) => x.id === m.id);
            return (
              <div key={m.id}>
                <SwitchRow
                  name={m.label}
                  on={!!mine}
                  onChange={(on) => setO((p) => ({ ...p, metals: on ? [...p.metals, { id: m.id, purity: '18k', perGramCentavos: null, pricedOn: null }] : p.metals.filter((x) => x.id !== m.id) }))}
                  data="ring-metal"
                  attrs={{ 'data-ring-metal': m.id }}
                />
                {mine ? (
                  <>
                    <ChosenRow
                      name={`${m.label}: purity`}
                      value={mine.purity}
                      options={RING_PURITIES.map((x) => ({ key: x.id, label: x.label }))}
                      onPick={(k) => setO((p) => ({ ...p, metals: p.metals.map((x) => (x.id === m.id ? { ...x, purity: k as typeof x.purity } : x)) }))}
                      data="ring-purity"
                    />
                    <TypedRow
                      name={`${m.label}: per gram`}
                      amount
                      value={priceText(mine.perGramCentavos)}
                      empty="Not priced"
                      onKeep={(v) =>
                        setO((p) => ({ ...p, metals: p.metals.map((x) => (x.id === m.id ? { ...x, perGramCentavos: priceOf(v), pricedOn: priceOf(v) == null ? null : todayManila() } : x)) }))
                      }
                      note={mine.pricedOn ? `Set ${mine.pricedOn}` : undefined}
                      data="ring-metal-price"
                    />
                  </>
                ) : null}
              </div>
            );
          })}
        </FormRows>
      </section>

      <section className="space-y-1" data-ring-group="stones">
        <H>Stones</H>
        <FormRows>
          {RING_GEMS.map((g) => {
            const mine = o.gems.find((x) => x.id === g.id);
            return (
              <div key={g.id}>
                <SwitchRow name={g.label} on={!!mine} onChange={(on) => toggle('gems', g.id, 'perCaratCentavos', on)} data="ring-gem" />
                {mine ? (
                  <TypedRow name={`${g.label}: per carat`} amount value={priceText(mine.perCaratCentavos)} empty="Not priced" onKeep={(v) => setPrice('gems', g.id, 'perCaratCentavos', v)} data="ring-gem-price" />
                ) : null}
              </div>
            );
          })}
          <TypedRow
            name="Each small stone"
            amount
            value={priceText(o.sideStoneCentavos)}
            empty="Not priced"
            onKeep={(v) => setO((p) => ({ ...p, sideStoneCentavos: priceOf(v) }))}
            note="In a row, a halo or a tip."
            data="ring-side-stone"
          />
        </FormRows>
        <p className="pt-2 text-sn-md font-semibold text-ink">Stone shapes</p>
        <FormRows>
          {RING_SHAPES.map((s) => (
            <SwitchRow key={s.id} name={s.label} on={o.shapes.includes(s.id)} onChange={(on) => flip('shapes', s.id, on)} data="ring-shape" />
          ))}
        </FormRows>
      </section>

      <section className="space-y-1" data-ring-group="settings">
        <H>Settings</H>
        <p className="text-sn-base text-ink/70">Your labour for each setting.</p>
        <FormRows>
          {RING_SETTINGS.map((s) => {
            const mine = o.settings.find((x) => x.id === s.id);
            return (
              <div key={s.id}>
                <SwitchRow name={s.label} on={!!mine} onChange={(on) => toggle('settings', s.id, 'labourCentavos', on)} data="ring-setting" />
                {mine ? (
                  <TypedRow name={`${s.label}: labour`} amount value={priceText(mine.labourCentavos)} empty="Not priced" onKeep={(v) => setPrice('settings', s.id, 'labourCentavos', v)} data="ring-setting-price" />
                ) : null}
              </div>
            );
          })}
        </FormRows>
      </section>

      <section className="space-y-1" data-ring-group="bands">
        <H>Bands</H>
        <FormRows>
          <TypedRow name="Making one band" amount value={priceText(o.bandLabourCentavos)} empty="Not priced" onKeep={(v) => setO((p) => ({ ...p, bandLabourCentavos: priceOf(v) }))} data="ring-band-labour" />
        </FormRows>
        <p className="pt-2 text-sn-md font-semibold text-ink">Band shapes</p>
        <FormRows>
          {RING_PROFILES.map((s) => (
            <SwitchRow key={s.id} name={s.label} on={o.profiles.includes(s.id)} onChange={(on) => flip('profiles', s.id, on)} data="ring-profile" />
          ))}
        </FormRows>
        <p className="pt-2 text-sn-md font-semibold text-ink">Stone rows on a band</p>
        <FormRows>
          {RING_ROWS.filter((r) => r.id !== 'none').map((r) => (
            <SwitchRow key={r.id} name={r.label} on={(o.rows as string[]).includes(r.id)} onChange={(on) => flip('rows', r.id, on)} data="ring-row" />
          ))}
        </FormRows>
        <p className="pt-2 text-sn-md font-semibold text-ink">Finishes</p>
        <FormRows>
          {RING_FINISHES.map((f) => {
            const mine = o.finishes.find((x) => x.id === f.id);
            return (
              <div key={f.id}>
                <SwitchRow name={f.label} on={!!mine} onChange={(on) => toggle('finishes', f.id, 'extraCentavos', on)} data="ring-finish" />
                {mine && f.id !== 'polished' ? (
                  <TypedRow name={`${f.label}: extra`} amount value={priceText(mine.extraCentavos)} empty="Not priced" onKeep={(v) => setPrice('finishes', f.id, 'extraCentavos', v)} data="ring-finish-price" />
                ) : null}
              </div>
            );
          })}
        </FormRows>
      </section>

      <section className="space-y-1" data-ring-group="extras">
        <H>Engraving and resizing</H>
        <FormRows>
          <SwitchRow name="Engraving inside the band" on={o.engraving != null} onChange={(on) => setO((p) => ({ ...p, engraving: on ? { centavos: p.engraving?.centavos ?? null } : null }))} data="ring-engraving" />
          {o.engraving ? (
            <TypedRow name="Engraving" amount value={priceText(o.engraving.centavos)} empty="Not priced" onKeep={(v) => setO((p) => ({ ...p, engraving: { centavos: priceOf(v) } }))} data="ring-engraving-price" />
          ) : null}
          <TypedRow
            name="Resizing later, a piece"
            amount
            value={priceText(o.resizeCentavos)}
            empty="Not priced"
            onKeep={(v) => setO((p) => ({ ...p, resizeCentavos: priceOf(v) }))}
            note="Said on the build sheet, never added to a quote."
            data="ring-resize"
          />
        </FormRows>
      </section>

      <section className="space-y-1" data-ring-group="sizes">
        <H>Ring sizes</H>
        <p className="text-sn-base text-ink/70">Sizes are kept in millimetres round the inside. Choose the scale your shop names them by.</p>
        <FormRows>
          <ChosenRow
            name="Size scale"
            value={scaleKey}
            options={SCALE_OPTIONS}
            onPick={(k) => setO((p) => ({ ...p, sizeScale: k === 'iso' ? { kind: 'iso' } : k === 'own' ? { kind: 'own', name: chart?.name ?? '', rows: chart?.rows ?? [] } : null }))}
            data="ring-scale"
          />
          {chart ? (
            <TypedRow name="Your chart’s name" value={chart.name} empty="Name it" maxLength={40} onKeep={(v) => setChart({ name: v, rows: chart.rows })} data="ring-chart-name" />
          ) : null}
        </FormRows>
        {chart ? (
          <div className="space-y-2" data-ring-chart="">
            <FormRows>
              {chart.rows.map((row, i) => (
                <div key={i} className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <TypedRow name={`Size ${i + 1}: label`} value={row.label} empty="Label" maxLength={12} onKeep={(v) => setChart({ name: chart.name, rows: chart.rows.map((r, k) => (k === i ? { ...r, label: v } : r)) })} data="ring-chart-label" />
                    <TypedRow
                      name={`Size ${i + 1}: mm round the inside`}
                      value={String(row.mm)}
                      inputMode="numeric"
                      onKeep={(v) => {
                        const mm = Number(v.replace(',', '.'));
                        if (Number.isFinite(mm)) setChart({ name: chart.name, rows: chart.rows.map((r, k) => (k === i ? { ...r, mm } : r)) });
                      }}
                      data="ring-chart-mm"
                    />
                  </div>
                  <ActionButton tone="neutral" icon={X} label="Remove" onClick={() => setChart({ name: chart.name, rows: chart.rows.filter((_, k) => k !== i) })} />
                </div>
              ))}
            </FormRows>
            {chart.rows.length < RING_CHART_MAX ? (
              <ActionButton
                tone="neutral"
                icon={Plus}
                label="Add a size"
                onClick={() => {
                  const last = chart.rows.at(-1)?.mm ?? RING_SIZE_MM.min + 4;
                  setChart({ name: chart.name, rows: [...chart.rows, { label: '', mm: Math.min(RING_SIZE_MM.max, Math.round((last + 1.3) * 10) / 10) }] });
                }}
                data-ring-chart-add=""
              />
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="space-y-1" data-ring-group="rules">
        <H>House rules</H>
        <FormRows>
          <TypedRow
            name="House rules"
            long
            value={o.houseRules}
            empty="None"
            maxLength={RING_RULES_MAX}
            onKeep={(v) => setO((p) => ({ ...p, houseRules: v }))}
            note="Your allowances in your own words, for example how you size a wide band. Printed on the build sheet."
            data="ring-rules"
          />
          <SwitchRow
            name="Logo on the floor"
            on={o.floorLogo !== false}
            onChange={(on) => setO((p) => ({ ...p, floorLogo: on }))}
            note={o.floorLogo !== false ? 'Printed under the rings in 3D: your logo, or the Setnayan mark if you have none.' : 'Off: the corner mark stays.'}
            data="ring-floor-logo"
          />
        </FormRows>
      </section>

      {problem ? (
        <p role="alert" className="text-sn-base font-semibold text-danger-700">
          {problem}
        </p>
      ) : null}
      <ActionButton tone="brand" icon={Save} label={saving ? 'Saving…' : 'Save'} onClick={save} disabled={saving} className="w-full" data-ring-save="" />
    </div>
  );
}
