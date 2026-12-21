'use client';

/**
 * 👟 "DESIGN YOUR SHOES WITH US" — the shop's invite, posted from its ＋ › For your service › Ask for a shoe design
 * (owner, 21 Dec 2026: *"make ring maker and other makers live"*; copied from `cake-invite-card.tsx` and
 * `gown-invite-card.tsx`). Its words are the shipped `SHOE_INVITE_BODY`.
 *
 *   · the client → Design your shoes: the Shoe Maker rises full screen.
 *   · the shop   → "Waiting for their design" — the design arrives as its own card in this chat.
 */
import { useState } from 'react';
import { Clock, Footprints } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ShoeMakerFromChat } from '@/app/_components/shoe-maker/shoe-plus';
import css from './cake-design-card.module.css';

export function ShoeInviteCard({
  threadId,
  viewer,
  shopName,
  stamp = null,
}: {
  threadId: string;
  viewer: 'couple' | 'vendor';
  shopName: string;
  /** "Casa Zapatos · 10:12" under the card. */
  stamp?: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className={css.rcard} aria-label="Design your shoes with us" data-shoe-invite={viewer}>
      <div className={css.rh}>
        <Footprints aria-hidden width={18} height={18} className={css.ic} />
        <b>Design your shoes with us</b>
      </div>
      <p className={css.lline}>{shopName} · Shoe Maker</p>
      <p className={css.lline}>Pick the type, heel, toe and material, then your size. We’ll quote from your design.</p>
      {viewer === 'couple' ? (
        <div className={css.ra}>
          <ActionButton tone="brand" main icon={Footprints} label="Design your shoes" onClick={() => setOpen(true)} data-shoe-invite-open="" />
        </div>
      ) : (
        <p className={css.lline} role="status" data-shoe-invite-waiting="">
          <Clock aria-hidden width={14} height={14} />
          <span>Waiting for their design</span>
        </p>
      )}
      {stamp ? <p className={css.meta}>{stamp}</p> : null}
      {open ? <ShoeMakerFromChat threadId={threadId} shopName={shopName} onClose={() => setOpen(false)} /> : null}
    </section>
  );
}
