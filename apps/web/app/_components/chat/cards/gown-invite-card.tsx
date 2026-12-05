'use client';

/**
 * 👗 "DESIGN YOUR GOWN WITH US" — the shop's invite, posted from its ＋ › For your service › Ask for a gown design
 * (drawing `prototypes/gown_maker_way_in_2026-12-03/`, frame A1; copied from `cake-invite-card.tsx`). Its words are the
 * shipped `GOWN_INVITE_BODY`.
 *
 *   · the bride → Design your gown: the Gown Maker rises full screen, measurements first.
 *   · the shop  → "Waiting for their design" — the design arrives as its own card in this chat.
 */
import { useState } from 'react';
import { Clock, Shirt } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { GownMakerFromChat } from '@/app/_components/gown-maker/gown-plus';
import css from './cake-design-card.module.css';

export function GownInviteCard({
  threadId,
  viewer,
  shopName,
  stamp = null,
}: {
  threadId: string;
  viewer: 'couple' | 'vendor';
  shopName: string;
  /** "Casa Blanca Atelier · 10:12" under the card. */
  stamp?: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className={css.rcard} aria-label="Design your gown with us" data-gown-invite={viewer}>
      <div className={css.rh}>
        <Shirt aria-hidden width={18} height={18} className={css.ic} />
        <b>Design your gown with us</b>
      </div>
      <p className={css.lline}>{shopName} · Gown Maker</p>
      <p className={css.lline}>Your measurements first, then the shape, fabric and details in 3D. We’ll quote from your design.</p>
      {viewer === 'couple' ? (
        <div className={css.ra}>
          <ActionButton tone="brand" main icon={Shirt} label="Design your gown" onClick={() => setOpen(true)} data-gown-invite-open="" />
        </div>
      ) : (
        <p className={css.lline} role="status" data-gown-invite-waiting="">
          <Clock aria-hidden width={14} height={14} />
          <span>Waiting for their design</span>
        </p>
      )}
      {stamp ? <p className={css.meta}>{stamp}</p> : null}
      {open ? <GownMakerFromChat threadId={threadId} shopName={shopName} onClose={() => setOpen(false)} /> : null}
    </section>
  );
}
