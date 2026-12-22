'use client';

/**
 * 👟 SHOP › YOUR WIDGETS › SHOE MAKER — the shop's own tile (owner, 21 Dec 2026: *"make ring maker and other makers
 * live"*; specs SHOE_MAKER_PLAN_2026-12-12 S3). The Cake and Gown Makers' panels, for a shoemaker:
 *
 *   · not open (not bought, or bought below Pro) → the shared lock words and the Toolkit door. Nothing here writes.
 *   · open → the shop's LIBRARY, set once (S4): the types, materials and embellishments it makes, its usual making days,
 *     its house rules and its own prices (an empty price stays unpriced, never zero). Saved as ONE row per shop
 *     (`vendor_shoe_makers`) through `shoeAction({ op: 'save' })`, which runs the same `sanitizeShoeShopOptions` — a
 *     refusal is the sentence shown here. Clients never see a price: the shop quotes. Until the library is saved, the
 *     client's ＋ tile stays hidden. "See what clients see" opens the designer with this library; nothing is sent.
 *
 * A refused read is "Couldn't load your Shoe Maker" with Try again — never a locked or an empty maker.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, Lock, RotateCw, Save } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { FormRows, SwitchRow, TypedRow } from '@/app/_components/form-row';
import { useToast } from '@/app/_components/toast/toast-provider';
import { formatAmountInput, parseAmountInput } from '@/lib/service-customization-draft';
import { SHOE_EMBELLISHMENTS, SHOE_MATERIALS, SHOE_TYPES } from '@/lib/shoe-config';
import { SHOE_HOUSE_RULES_MAX, SHOE_PAIRS_TOTAL_MAX, shoeOfferOf, type ShoeShopOptions } from '@/lib/shoe-shop';
import { routes } from '@/lib/routes';
import { MAKER_LOCKED_WORDS } from '@/lib/special-tools';
import { SHOE_TILE_WORDS } from '@/lib/shoe-maker';
import { makerFloorLogoOn } from '@/lib/maker-brand';
import { shoeAction } from '@/app/_components/shoe-maker/shoe-call';

/**
 * A type's name on the shop's list: two types can share a name across lines (the men's Loafer and the kids' Loafer), so a
 * shared name says its line — the list read "Loafer" twice, with two prices and no way to tell them apart.
 */
const shoeTypeShopLabel = (t: (typeof SHOE_TYPES)[number]): string =>
  SHOE_TYPES.some((o) => o.id !== t.id && o.label === t.label) ? `${t.label} · ${t.line}` : t.label;

const ShoeDesigner = lazy(() => import('@/app/_components/shoe-maker/shoe-designer').then((m) => ({ default: m.ShoeDesigner })));

type Loaded = { shopName: string; locked: boolean; options: ShoeShopOptions; saved: boolean; canEdit: boolean };
type Load = { s: 'loading' } | { s: 'failed'; message: string } | ({ s: 'ok' } & Loaded);

export function ShoeMakerPanel({ seed }: { seed?: Loaded } = {}) {
  const [load, setLoad] = useState<Load>(seed ? { s: 'ok', ...seed } : { s: 'loading' });
  const [preview, setPreview] = useState(false);
  const read = useCallback(() => {
    setLoad({ s: 'loading' });
    shoeAction({ op: 'options' })
      .then((r) =>
        setLoad(r.ok && r.op === 'options' ? { s: 'ok', shopName: r.shopName, locked: r.locked, options: r.options, saved: r.saved, canEdit: r.canEdit } : { s: 'failed', message: r.ok ? 'Couldn’t load your Shoe Maker.' : r.message }),
      )
      .catch(() => setLoad({ s: 'failed', message: 'Couldn’t load your Shoe Maker.' }));
  }, []);
  useEffect(() => {
    if (!seed) read();
  }, [read, seed]);

  if (load.s === 'loading') {
    return (
      <div className="space-y-3" data-shoe-maker="loading" aria-busy="true">
        <div className="sn-frame skeleton h-40" />
      </div>
    );
  }
  if (load.s === 'failed') {
    return (
      <div className="sn-frame space-y-2 p-4" data-shoe-maker="failed" role="alert">
        <p className="text-sn-md font-semibold text-ink">Couldn’t load your Shoe Maker</p>
        <p className="text-sn-base text-ink/70">{load.message} Nothing was changed.</p>
        <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={read} />
      </div>
    );
  }
  if (load.locked) {
    return (
      <div className="sn-frame flex items-start gap-3 p-4" data-shoe-maker="locked">
        <Lock aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
        <span className="min-w-0 flex-1">
          <b className="block text-sn-md text-ink">{MAKER_LOCKED_WORDS}</b>
          <small className="block text-sn-base text-ink/70">
            Clients design their shoes in your chat: the type, heel, toe, material and size. You quote from their design.{load.saved ? ' Your saved library is kept.' : ''}
          </small>
        </span>
        <Link href={routes.vendorDashboard.shop.store.item('tools', 'shoe_tool')} className="text-sn-base font-semibold text-link underline" data-web-only="">
          See in the Toolkit
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-3" data-shoe-maker="">
      <div className="sn-frame space-y-2 p-4">
        <p className="text-sn-md font-semibold text-ink">{load.saved ? 'Your Shoe Maker is on' : 'Set up your Shoe Maker'}</p>
        <p className="text-sn-base text-ink/70">
          {load.saved
            ? `Clients find ${SHOE_TILE_WORDS.couple} under ＋ in your chat. You can also send ${SHOE_TILE_WORDS.vendor} from ＋ in the chat. Their pair arrives as a card, and you quote from it.`
            : 'Tick what you make and save. Clients see Design shoes in your chat once your library is saved.'}
        </p>
        <ActionButton tone="neutral" icon={Eye} label="See what clients see" onClick={() => setPreview(true)} data-shoe-maker-preview="" />
      </div>
      {load.canEdit ? (
        <ShoeLibraryEditor start={load.options} onSaved={(options) => setLoad({ ...load, options, saved: true })} />
      ) : (
        <p className="text-sn-base text-ink/70" data-shoe-maker-read-only="">
          Only the shop owner or an admin can change the Shoe Maker.
        </p>
      )}
      {preview ? (
        <Suspense fallback={null}>
          <ShoeDesigner shopName={load.shopName} offer={shoeOfferOf(load.options)} houseRules={load.options.houseRules} preview onClose={() => setPreview(false)} onDone={() => setPreview(false)} />
        </Suspense>
      ) : null}
    </div>
  );
}

type PriceGroup = 'type' | 'material' | 'embellishment';

/** The library: what the shop makes, and its own price for each (an empty price stays unpriced, never zero). */
function ShoeLibraryEditor({ start, onSaved }: { start: ShoeShopOptions; onSaved: (o: ShoeShopOptions) => void }) {
  const toast = useToast();
  const [o, setO] = useState<ShoeShopOptions>(start);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const toggle = <K extends 'types' | 'materials' | 'embellishments'>(key: K, id: ShoeShopOptions[K][number], on: boolean) =>
    setO((p) => ({ ...p, [key]: on ? [...new Set([...(p[key] as string[]), id])] : (p[key] as string[]).filter((x) => x !== id) }));
  const setPrice = (group: PriceGroup, id: string, raw: string) => {
    const c = parseAmountInput(raw);
    setO((p) => {
      const g = { ...(p.prices[group] as Record<string, number>) };
      if (c > 0) g[id] = c;
      else delete g[id];
      return { ...p, prices: { ...p.prices, [group]: g } };
    });
  };
  const priceOf = (group: PriceGroup, id: string) => (o.prices[group] as Record<string, number | undefined>)[id] ?? 0;

  const save = async () => {
    setSaving(true);
    setProblem(null);
    const r = await shoeAction({ op: 'save', options: o });
    setSaving(false);
    if (r.ok) {
      toast.success('Shoe Maker saved');
      onSaved(o);
    } else {
      setProblem(r.message);
      toast.error(r.message);
    }
  };

  const groups = [
    { key: 'types' as const, price: 'type' as const, title: 'Types you make', priceNote: 'Your starting price', list: SHOE_TYPES.map((t) => ({ id: t.id, label: shoeTypeShopLabel(t) })) },
    { key: 'materials' as const, price: 'material' as const, title: 'Materials you work in', priceNote: 'What it adds', list: SHOE_MATERIALS.map((m) => ({ id: m.id, label: m.label })) },
    {
      key: 'embellishments' as const,
      price: 'embellishment' as const,
      title: 'Embellishments you offer',
      priceNote: 'What it adds',
      list: SHOE_EMBELLISHMENTS.filter((e) => e.id !== 'none').map((e) => ({ id: e.id, label: e.label })),
    },
  ];

  return (
    <div className="space-y-5" data-shoe-maker="editor">
      <p className="text-sn-base text-ink/70">Clients see only what you tick. Your prices become lines on your quote; clients never see them.</p>
      {groups.map((g) => (
        <section key={g.key} className="space-y-1" data-shoe-group={g.key}>
          <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">{g.title}</h3>
          <FormRows>
            {g.list.map((item) => {
              const on = (o[g.key] as string[]).includes(item.id);
              return (
                <div key={item.id}>
                  <SwitchRow name={item.label} on={on} onChange={(v) => toggle(g.key, item.id as never, v)} data="shoe-makes" />
                  {on ? (
                    <TypedRow
                      name={`${item.label}: ${g.priceNote.toLowerCase()}`}
                      amount
                      value={formatAmountInput(priceOf(g.price, item.id))}
                      empty="Not priced"
                      onType={(v) => setPrice(g.price, item.id, v)}
                      onKeep={(v) => setPrice(g.price, item.id, v)}
                      data="shoe-price"
                      attrs={{ 'data-shoe-price': `${g.price}:${item.id}` }}
                    />
                  ) : null}
                </div>
              );
            })}
          </FormRows>
        </section>
      ))}

      <section className="space-y-1" data-shoe-group="shop">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Your shop’s way</h3>
        <FormRows>
          <TypedRow
            name="Usual making days"
            value={o.makingDays ? String(o.makingDays) : ''}
            empty="Not set"
            inputMode="numeric"
            onKeep={(v) => {
              const d = Number(v.replace(/\D/g, ''));
              setO((p) => ({ ...p, makingDays: d >= 1 ? Math.min(365, d) : null }));
            }}
            note="days for one pair. Only you see this."
            data="shoe-making-days"
          />
          <TypedRow
            name="Pairs on one design"
            value={String(o.pairsMax)}
            empty="1"
            inputMode="numeric"
            onKeep={(v) => {
              const n = Number(v.replace(/\D/g, ''));
              setO((p) => ({ ...p, pairsMax: n >= 1 ? Math.min(SHOE_PAIRS_TOTAL_MAX, n) : 1 }));
            }}
            note={`the client's own and their entourage's, up to ${SHOE_PAIRS_TOTAL_MAX}. 1 = no entourage pairs.`}
            data="shoe-pairs-max"
          />
          <TypedRow
            name="House rules"
            long
            maxLength={SHOE_HOUSE_RULES_MAX}
            value={o.houseRules}
            empty="None"
            onKeep={(v) => setO((p) => ({ ...p, houseRules: v.slice(0, SHOE_HOUSE_RULES_MAX) }))}
            note="Clients read these before they send: deposits, fittings, what to bring."
            data="shoe-house-rules"
          />
        </FormRows>
      </section>

      <section className="space-y-2" data-shoe-group="branding">
        <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Shop branding</h3>
        <p className="text-sn-base text-ink/70">Your logo sits in the stage&rsquo;s corner, with &ldquo;made with Setnayan&rdquo; under it.</p>
        <FormRows>
          <SwitchRow
            name="Logo on the floor"
            on={makerFloorLogoOn(o)}
            onChange={(on) => setO((p) => ({ ...p, floorLogo: on }))}
            note={makerFloorLogoOn(o) ? 'Printed on the floor in front of the shoes: your logo, or the Setnayan mark if you have none.' : 'Off: the corner mark stays.'}
            data="shoe-floor-logo"
          />
        </FormRows>
      </section>

      {problem ? (
        <p role="alert" className="text-sn-base font-semibold text-danger-700">
          {problem}
        </p>
      ) : null}
      <ActionButton tone="brand" icon={Save} label={saving ? 'Saving…' : 'Save'} onClick={save} disabled={saving} className="w-full" data-shoe-save="" />
    </div>
  );
}
