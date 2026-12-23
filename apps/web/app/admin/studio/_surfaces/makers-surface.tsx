'use client';

/**
 * 🛡 ADMIN › STUDIO › MAKERS — a Setnayan admin opens the makers at any time (owner, 30 Nov 2026: *"allow admin
 * account to access these makers anytime. Cake maker, Gown maker, shoe maker"* · *"setnayan Admin accounts. not
 * supplier admin accounts. suppliers need to purchase these"*).
 *
 *   · The door is the admin console itself: `/admin/studio` runs `requireAdmin()` (public.is_admin), so no shop, plan,
 *     Toolkit purchase, chat or booking stands in the way — and nobody else ever reaches this tab.
 *   · Nothing here sells, unlocks or grants a maker to any shop. Suppliers still buy the makers in the Toolkit
 *     (`PAID_STORE_TOOLS`, lib/supplier-store.ts); their gate (`readShopSpecialToolOpen`) is untouched.
 *   · Each maker opens on a SAMPLE shop with zero network: the Cake Maker is seeded with `cakeShopTemplate()` (the
 *     options every shop starts from) and `preview` (Send is off); the Gown Maker opens without `send`, so its last
 *     step is Done. No price is invented — the sample shop has no cake card, so the total says the shop quotes it.
 *   · The rows come from `MAKERS` (lib/makers.ts) and open through `canOpenMaker` — "and all future makers" (owner).
 *   · The Shoe Maker (owner, 20 Dec 2026: "gown, cake, shoemaker, ring maker, bag maker") opens the same way: on the
 *     sample shop, without `send`, so its last button is Done. On sale since 21 Dec 2026 (its row reads like the others).
 *   · The Bag Maker (owner, 21 Dec 2026: "make ring maker and other makers live") opens on the sample shop with every
 *     pick in the catalog (`fullBagOffer`) and `preview` (Send is off). It never shows a price.
 *   · The Bouquet Maker (owner, 22 Dec 2026: "keep building the next versions of the makers"; specs
 *     BOUQUET_MAKER_PLAN_2026-12-22 B1) is in the app, ON SALE since 23 Dec 2026 (B3, "Put Bouquet on sale"); it opens on
 *     the sample florist with the prototype's sample library (`fullBouquetOffer`), in `preview`. No price, no send, no save.
 *     B2 (shop designs) added its shop setup page; "Shop setup" still opens it here on the sample florist
 *     (`bouquetShopTemplate`, nothing priced) with Save off, so an admin can check it without a florist's shop.
 *
 * 🔒 admin/studio/makers-open-for-admins-only.test.ts
 */
import { lazy, Suspense, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { usePortalHost } from '@/lib/use-portal-host';
import { ArrowUpRight, Cake, Flower2, Footprints, Gem, Settings2, Shirt, ShoppingBag, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { cakeShopTemplate } from '@/lib/cake-maker';
import { GOWN_STOCK_FABRICS, startingGownBody, startingGownConfig } from '@/lib/gown-config';
import type { CakeOpenRead } from '@/app/_components/cake-maker/cake-actions';
import type { BagOpenRead } from '@/app/_components/bag-maker/bag-actions';
import { fullBagOffer } from '@/lib/bag-config';
import type { BouquetOpenRead } from '@/app/_components/bouquet-maker/bouquet-designer';
import { fullBouquetOffer } from '@/lib/bouquet-config';
import { bouquetShopTemplate } from '@/lib/bouquet-maker';
import { MAKERS, canOpenMaker, makerOf, type MakerKey, type MakerViewer } from '@/lib/makers';

// The makers are fetched only when an admin presses Open, never in the Studio's first load (cake and gown are 3D).
const CakeDesigner = lazy(() => import('@/app/_components/cake-maker/cake-designer').then((m) => ({ default: m.CakeDesigner })));
const ShoeDesigner = lazy(() => import('@/app/_components/shoe-maker/shoe-designer').then((m) => ({ default: m.ShoeDesigner })));
const RingDesigner = lazy(() => import('@/app/_components/ring-maker/ring-designer').then((m) => ({ default: m.RingDesigner })));
const BagDesigner = lazy(() => import('@/app/_components/bag-maker/bag-designer').then((m) => ({ default: m.BagDesigner })));
const BouquetDesigner = lazy(() => import('@/app/_components/bouquet-maker/bouquet-designer').then((m) => ({ default: m.BouquetDesigner })));
const BouquetMakerPanel = lazy(() => import('@/app/vendor-dashboard/shop/_components/bouquet-maker-panel').then((m) => ({ default: m.BouquetMakerPanel })));
const GownDesigner = lazy(() => import('@/app/_components/gown-maker/gown-designer').then((m) => ({ default: m.GownDesigner })));

export const MAKERS_PREVIEW_SHOP = 'Sample shop';
export const MAKERS_PREVIEW_LINE = 'Opens on a sample shop. Nothing is sent or saved.';
/** Said on every `built: 'prototype'` maker's row. */
export const MAKER_PROTOTYPE_LINE = 'Prototype only. Not built in the app yet.';
/** Said on a maker that is in the app but has nothing to buy yet (`tool: null`). */
export const MAKER_NOT_ON_SALE_LINE = 'Opens on a sample shop. Not on sale to shops yet. Nothing is sent or saved.';

/** The Cake Maker's read without a call: the shop template, no cards (no invented price), no couple data. */
export function cakePreviewRead(): CakeOpenRead {
  return { ok: true, op: 'open', shopName: MAKERS_PREVIEW_SHOP, logoUrl: null, options: cakeShopTemplate(), cards: [], mood: [], monogramText: null, guests: null, photos: [] };
}

/** The Bag Maker's read without a call: every pick in the catalog, no prices (it shows none), no couple data. */
export function bagPreviewRead(): BagOpenRead {
  return { ok: true, op: 'open', shopName: MAKERS_PREVIEW_SHOP, logoUrl: null, offer: fullBagOffer(), shopColours: [], mood: [], gown: null, monogramText: null };
}

/** The Bouquet Maker's read without a call: the sample florist, the prototype's sample library, no logo, no price. */
export function bouquetPreviewRead(): BouquetOpenRead {
  return { ok: true, op: 'open', shopName: MAKERS_PREVIEW_SHOP, logoUrl: null, offer: fullBouquetOffer(), mood: [] };
}

const ICONS: Record<MakerKey, typeof Cake> = { cake: Cake, gown: Shirt, shoe: Footprints, jewellery: Gem, bag: ShoppingBag, bouquet: Flower2 };

/**
 * One row per `MAKERS` entry (lib/makers.ts) — a maker added to the registry appears here with no change to this file,
 * and opens if `canOpenMaker` says so (an admin: every maker built in the app). Its preview is `PREVIEWS` below, a
 * `Record` over every maker key: a new maker without a preview does not compile.
 */
export function MakersSurface({ viewer }: { viewer: MakerViewer }) {
  const [open, setOpen] = useState<MakerKey | null>(null);
  const [setup, setSetup] = useState<MakerKey | null>(null);
  const close = () => setOpen(null);

  return (
    <div className="space-y-3" data-admin-makers="">
      <p className="text-sn-base text-ink/70">Open a maker any time to check it. Shops still get theirs in the Toolkit.</p>

      <ul className="space-y-2">
        {MAKERS.map((m) => {
          const can = canOpenMaker(viewer, m);
          return (
            <MakerRow
              key={m.key}
              id={m.key}
              icon={ICONS[m.key]}
              title={m.title}
              sub={m.toolkitTitle ? `· shown to suppliers as “${m.toolkitTitle}”` : undefined}
              line={m.built === 'prototype' ? MAKER_PROTOTYPE_LINE : m.tool ? MAKERS_PREVIEW_LINE : MAKER_NOT_ON_SALE_LINE}
              onOpen={can ? () => setOpen(m.key) : undefined}
              onSetup={can && SETUPS[m.key] ? () => setSetup(m.key) : undefined}
            />
          );
        })}
      </ul>

      {open && canOpenMaker(viewer, makerOf(open)) ? <MakerPreview makerKey={open} onClose={close} /> : null}
      {setup && canOpenMaker(viewer, makerOf(setup)) ? <SetupPreview makerKey={setup} onClose={() => setSetup(null)} /> : null}
    </div>
  );
}

type PreviewProps = { onClose: () => void };

/**
 * Each maker's admin preview, keyed by the registry's key. A `Record` over every `MakerKey`, so a maker added to
 * `MAKERS` without a preview here does not compile. `null` = nothing in the app to open (a prototype).
 */
const PREVIEWS: Record<MakerKey, ((p: PreviewProps) => ReactNode) | null> = {
  cake: CakePreview,
  gown: GownPreviewFromStock,
  shoe: ShoePreview,
  jewellery: RingPreview,
  bag: BagPreview,
  bouquet: BouquetPreview,
};

function MakerPreview({ makerKey, onClose }: { makerKey: MakerKey; onClose: () => void }) {
  const Preview = PREVIEWS[makerKey];
  return Preview ? <Preview onClose={onClose} /> : null;
}

/**
 * A maker's shop setup page, opened on the sample florist with Save off (the Bouquet Maker's, kept here since B2 so an
 * admin can check it without a florist's shop). The other makers have theirs only in Shop › Your widgets.
 */
const SETUPS: Partial<Record<MakerKey, (p: PreviewProps) => ReactNode>> = { bouquet: BouquetSetupPreview };

function SetupPreview({ makerKey, onClose }: { makerKey: MakerKey; onClose: () => void }) {
  const Setup = SETUPS[makerKey];
  return Setup ? <Setup onClose={onClose} /> : null;
}

/** The Bouquet Maker's shop setup (B2): the fresh library every florist starts from — nothing priced — and Save off. */
function BouquetSetupPreview({ onClose }: PreviewProps) {
  const seed = useMemo(() => ({ options: bouquetShopTemplate(), saved: false, locked: false }), []);
  return (
    <RiseScreen title="Bouquet Maker · shop setup" line={`Admin preview · ${MAKERS_PREVIEW_SHOP} · nothing is saved`} kind="stack" data="bouquet-setup" onClose={onClose}>
      <div className="mx-auto max-w-[720px] p-4" data-admin-maker-open="bouquet-setup">
        <Suspense fallback={<div className="sn-frame skeleton h-96" aria-busy="true" />}>
          <BouquetMakerPanel seed={seed} preview />
        </Suspense>
      </div>
    </RiseScreen>
  );
}

function CakePreview({ onClose }: PreviewProps) {
  const cakeSeed = useMemo(() => cakePreviewRead(), []);
  return (
    <Suspense fallback={<div className="fixed inset-0 z-50 bg-paper skeleton" aria-busy="true" />}>
      <CakeDesigner threadId="admin-preview" seed={cakeSeed} preview onClose={onClose} />
    </Suspense>
  );
}

function BagPreview({ onClose }: PreviewProps) {
  const bagSeed = useMemo(() => bagPreviewRead(), []);
  return (
    <Suspense fallback={<div className="fixed inset-0 z-50 bg-paper skeleton" aria-busy="true" />}>
      <BagDesigner threadId="admin-preview" seed={bagSeed} preview onClose={onClose} />
    </Suspense>
  );
}

/** The Bouquet Maker: the sample florist, every pick in the sample library, sending off (`preview`). */
function BouquetPreview({ onClose }: PreviewProps) {
  const bouquetSeed = useMemo(() => bouquetPreviewRead(), []);
  return (
    <Suspense fallback={<div className="fixed inset-0 z-50 bg-paper skeleton" aria-busy="true" />}>
      <BouquetDesigner threadId="admin-preview" seed={bouquetSeed} preview onClose={onClose} />
    </Suspense>
  );
}

function ShoePreview({ onClose }: PreviewProps) {
  return (
    <Suspense fallback={<div className="fixed inset-0 z-50 bg-paper skeleton" aria-busy="true" />}>
      <ShoeDesigner shopName={MAKERS_PREVIEW_SHOP} preview onClose={onClose} onDone={onClose} />
    </Suspense>
  );
}

/** The Ring Maker with no shop library: everything it can draw, sending off (`preview`). */
function RingPreview({ onClose }: PreviewProps) {
  return (
    <Suspense fallback={<div className="fixed inset-0 z-50 bg-paper skeleton" aria-busy="true" />}>
      <RingDesigner shopName={MAKERS_PREVIEW_SHOP} preview onClose={onClose} />
    </Suspense>
  );
}

function GownPreviewFromStock({ onClose }: PreviewProps) {
  const gownSeed = useMemo(() => ({ config: startingGownConfig(), body: startingGownBody() }), []);
  const fabrics = useMemo(() => GOWN_STOCK_FABRICS.map((f) => ({ id: f.id, label: f.label })), []);
  return <GownPreview seed={gownSeed} fabrics={fabrics} onClose={onClose} />;
}

/** The Gown Maker has no modal of its own, so its preview is one: drawn on <body> (`usePortalHost`), focus held inside. */
function GownPreview({ seed, fabrics, onClose }: { seed: { config: ReturnType<typeof startingGownConfig>; body: ReturnType<typeof startingGownBody> }; fabrics: { id: string; label: string }[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const host = usePortalHost();
  useModalA11y({ open: true, onClose, containerRef: ref });
  if (!host) return null;
  return createPortal(
    <div ref={ref} className="fixed inset-0 z-50 overflow-y-auto bg-paper" role="dialog" aria-modal="true" aria-label="Gown Maker, admin preview" data-admin-maker-open="gown">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-ink/10 bg-paper px-4 py-2">
        <p className="text-sn-sm text-ink/70">Admin preview · {MAKERS_PREVIEW_SHOP}</p>
        <ActionButton tone="neutral" icon={X} label="Close" onClick={onClose} />
      </div>
      <div className="mx-auto max-w-[1200px] p-4">
        <Suspense fallback={<div className="sn-frame skeleton h-96" aria-busy="true" />}>
          <GownDesigner seed={seed} fabrics={fabrics} onDone={onClose} />
        </Suspense>
      </div>
    </div>,
    host,
  );
}

function MakerRow({ icon: Icon, title, sub, line, onOpen, onSetup, id }: { icon: typeof Cake; title: string; sub?: string; line: string; onOpen?: () => void; onSetup?: () => void; id: string }) {
  return (
    <li className={`flex items-center gap-3 p-3 sn-frame ${onOpen ? '' : 'opacity-70'}`} data-admin-maker={id}>
      <Icon aria-hidden className="h-5 w-5 flex-none text-ink/70" />
      <div className="min-w-0 flex-1">
        <p className="text-sn-md font-semibold text-ink">
          {title}
          {sub ? <span className="ml-2 text-sn-sm font-normal text-ink/60">{sub}</span> : null}
        </p>
        <p className="text-sn-sm text-ink/70">{line}</p>
      </div>
      {onSetup ? <ActionButton tone="neutral" icon={Settings2} label="Shop setup" name={`The ${title}’s shop setup`} onClick={onSetup} data-admin-maker-setup={id} /> : null}
      {onOpen ? <ActionButton tone="brand" icon={ArrowUpRight} label="Open" name={`Open the ${title}`} onClick={onOpen} /> : null}
    </li>
  );
}
