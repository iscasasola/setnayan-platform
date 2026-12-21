'use client';

/**
 * 💍 "DESIGN YOUR RINGS WITH US" — the jeweller's invite, posted from its ＋ › For your service › Ask for a ring design
 * (RING_MAKER_PLAN_2026-12-12 R2; copied from `gown-invite-card.tsx`). Its words are the shipped `RING_INVITE_BODY`.
 *
 *   · the couple   → Design your rings: the Ring Maker rises full screen.
 *   · the jeweller → "Waiting for their design" — the design arrives as its own card in this chat.
 */
import { useState } from 'react';
import { Clock, Gem } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RingMakerFromChat } from '@/app/_components/ring-maker/ring-plus';
import css from './cake-design-card.module.css';

export function RingInviteCard({
  threadId,
  viewer,
  shopName,
  stamp = null,
}: {
  threadId: string;
  viewer: 'couple' | 'vendor';
  shopName: string;
  /** "Casa Oro Jewellers · 10:12" under the card. */
  stamp?: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className={css.rcard} aria-label="Design your rings with us" data-ring-invite={viewer}>
      <div className={css.rh}>
        <Gem aria-hidden width={18} height={18} className={css.ic} />
        <b>Design your rings with us</b>
      </div>
      <p className={css.lline}>{shopName} · Ring Maker</p>
      <p className={css.lline}>The set, the stones, the metal and the fit, in 3D. We’ll quote from your design.</p>
      {viewer === 'couple' ? (
        <div className={css.ra}>
          <ActionButton tone="brand" main icon={Gem} label="Design your rings" onClick={() => setOpen(true)} data-ring-invite-open="" />
        </div>
      ) : (
        <p className={css.lline} role="status" data-ring-invite-waiting="">
          <Clock aria-hidden width={14} height={14} />
          <span>Waiting for their design</span>
        </p>
      )}
      {stamp ? <p className={css.meta}>{stamp}</p> : null}
      {open ? <RingMakerFromChat threadId={threadId} onClose={() => setOpen(false)} /> : null}
    </section>
  );
}
