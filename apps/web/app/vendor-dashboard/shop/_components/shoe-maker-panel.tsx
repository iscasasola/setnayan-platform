'use client';

/**
 * 👟 SHOP › YOUR WIDGETS › SHOE MAKER — the shop's own tile (owner, 21 Dec 2026: *"make ring maker and other makers
 * live"*; specs SHOE_MAKER_PLAN_2026-12-12 S3). The Cake and Gown Makers' panels, for a shoemaker:
 *
 *   · not open (not bought, or bought below Pro) → the shared lock words and the Toolkit door. Nothing here writes.
 *   · open → how clients reach it (＋ › Design shoes, or your Ask for a shoe design), and "See what clients see": the
 *     designer as a client meets it. Nothing is sent from the preview.
 *
 * A refused read is "Couldn't load your Shoe Maker" with Try again — never a locked or an empty maker.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, Lock, RotateCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { routes } from '@/lib/routes';
import { MAKER_LOCKED_WORDS } from '@/lib/special-tools';
import { SHOE_TILE_WORDS } from '@/lib/shoe-maker';
import { shoeAction } from '@/app/_components/shoe-maker/shoe-call';

const ShoeDesigner = lazy(() => import('@/app/_components/shoe-maker/shoe-designer').then((m) => ({ default: m.ShoeDesigner })));

type Load = { s: 'loading' } | { s: 'failed'; message: string } | { s: 'ok'; shopName: string; locked: boolean };

export function ShoeMakerPanel({ seed }: { seed?: { shopName: string; locked: boolean } } = {}) {
  const [load, setLoad] = useState<Load>(seed ? { s: 'ok', ...seed } : { s: 'loading' });
  const [preview, setPreview] = useState(false);
  const read = useCallback(() => {
    setLoad({ s: 'loading' });
    shoeAction({ op: 'options' })
      .then((r) => setLoad(r.ok && r.op === 'options' ? { s: 'ok', shopName: r.shopName, locked: r.locked } : { s: 'failed', message: r.ok ? 'Couldn’t load your Shoe Maker.' : r.message }))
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
          <small className="block text-sn-base text-ink/70">Clients design their shoes in your chat: the type, heel, toe, material and size. You quote from their design.</small>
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
        <p className="text-sn-md font-semibold text-ink">Your Shoe Maker is on</p>
        <p className="text-sn-base text-ink/70">
          Clients find {SHOE_TILE_WORDS.couple} under ＋ in your chat. You can also send {SHOE_TILE_WORDS.vendor} from ＋ in the chat. Their pair arrives as a card, and you quote from it.
        </p>
        <ActionButton tone="neutral" icon={Eye} label="See what clients see" onClick={() => setPreview(true)} data-shoe-maker-preview="" />
      </div>
      {preview ? (
        <Suspense fallback={null}>
          <ShoeDesigner shopName={load.shopName} preview onClose={() => setPreview(false)} onDone={() => setPreview(false)} />
        </Suspense>
      ) : null}
    </div>
  );
}
