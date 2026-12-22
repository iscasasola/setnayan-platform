'use client';

/**
 * 💐 "DESIGN YOUR BOUQUET WITH US" — the florist's invite, posted from its ＋ › For your service › Ask for a bouquet
 * design (specs BOUQUET_MAKER_PLAN_2026-12-22 B2, the Bag invite card's way).
 *
 *   · the bride   → Design your bouquet: the designer opens (full screen on a phone, the split view on a computer).
 *   · the florist → "Waiting for their design" — the design arrives as its own card in this chat.
 */
import { lazy, Suspense, useState } from 'react';
import { Clock, Flower2 } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import css from './cake-design-card.module.css';

const BouquetDesigner = lazy(() => import('@/app/_components/bouquet-maker/bouquet-designer').then((m) => ({ default: m.BouquetDesigner })));

export function BouquetInviteCard({
  threadId,
  viewer,
  shopName,
  stamp = null,
  onSent,
}: {
  threadId: string;
  viewer: 'couple' | 'vendor';
  shopName: string;
  stamp?: string | null;
  /** After the bride sends a design from here — the chat refreshes. */
  onSent?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className={css.rcard} aria-label="Design your bouquet with us" data-bouquet-invite={viewer}>
      <div className={css.rh}>
        <Flower2 aria-hidden width={18} height={18} className={css.ic} />
        <b>Design your bouquet with us</b>
      </div>
      <p className={css.lline}>{shopName} · Bouquet Maker</p>
      <p className={css.lline}>Pick the shape, the flowers and their colours, the greens and the wrap in 3D. We’ll quote from your design.</p>
      {viewer === 'couple' ? (
        <div className={css.ra}>
          <ActionButton tone="brand" main icon={Flower2} label="Design your bouquet" onClick={() => setOpen(true)} data-bouquet-invite-open="" />
        </div>
      ) : (
        <p className={css.lline} role="status" data-bouquet-invite-waiting="">
          <Clock aria-hidden width={14} height={14} />
          <span>Waiting for their design</span>
        </p>
      )}
      {stamp ? <p className={css.meta}>{stamp}</p> : null}
      {open ? (
        <Suspense fallback={null}>
          <BouquetDesigner threadId={threadId} onClose={() => setOpen(false)} onSent={onSent} />
        </Suspense>
      ) : null}
    </section>
  );
}
