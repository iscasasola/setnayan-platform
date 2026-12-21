'use client';

/**
 * 👜 "DESIGN YOUR BAG WITH US" — the shop's invite, posted from its ＋ › For your service › Ask for a bag design
 * (BAG_MAKER_PLAN_2026-12-12 §3, the Cake invite card's way).
 *
 *   · the bride → Design your bag: the designer opens (full screen on a phone, the split view on a computer).
 *   · the shop  → "Waiting for their design" — the design arrives as its own card in this chat.
 */
import { lazy, Suspense, useState } from 'react';
import { Clock, ShoppingBag } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import css from './cake-design-card.module.css';

const BagDesigner = lazy(() => import('@/app/_components/bag-maker/bag-designer').then((m) => ({ default: m.BagDesigner })));

export function BagInviteCard({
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
    <section className={css.rcard} aria-label="Design your bag with us" data-bag-invite={viewer}>
      <div className={css.rh}>
        <ShoppingBag aria-hidden width={18} height={18} className={css.ic} />
        <b>Design your bag with us</b>
      </div>
      <p className={css.lline}>{shopName} · Bag Maker</p>
      <p className={css.lline}>Pick the shape, the material, the closure and the details in 3D. We’ll quote from your design.</p>
      {viewer === 'couple' ? (
        <div className={css.ra}>
          <ActionButton tone="brand" main icon={ShoppingBag} label="Design your bag" onClick={() => setOpen(true)} data-bag-invite-open="" />
        </div>
      ) : (
        <p className={css.lline} role="status" data-bag-invite-waiting="">
          <Clock aria-hidden width={14} height={14} />
          <span>Waiting for their design</span>
        </p>
      )}
      {stamp ? <p className={css.meta}>{stamp}</p> : null}
      {open ? (
        <Suspense fallback={null}>
          <BagDesigner threadId={threadId} onClose={() => setOpen(false)} onSent={onSent} />
        </Suspense>
      ) : null}
    </section>
  );
}
