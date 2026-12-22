'use client';

/**
 * 💍 "DESIGN YOUR RINGS WITH US" — the jeweller's invite, posted from its ＋ › For your service › Ask for a ring design
 * (RING_MAKER_PLAN_2026-12-12 R2; copied from `gown-invite-card.tsx`). Its words are the shipped `RING_INVITE_BODY`.
 *
 *   · the couple   → Design your rings: the Ring Maker rises full screen.
 *   · the jeweller → "Waiting for their design" — the design arrives as its own card in this chat.
 *
 * 💎 V2 (owner 22 Dec 2026, "keep building the next versions of the makers"): a jeweller who makes more than rings posts
 * `JEWEL_INVITE_BODY`, and this card says jewellery instead of rings (`jewellery`). A rings-only invite reads as before.
 */
import { useState } from 'react';
import { Clock, Gem } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RingMakerFromChat } from '@/app/_components/ring-maker/ring-plus';
import css from './cake-design-card.module.css';

export const RING_INVITE_CARD_WORDS = {
  title: 'Design your rings with us',
  maker: 'Ring Maker',
  line: 'The set, the stones, the metal and the fit, in 3D. We’ll quote from your design.',
  open: 'Design your rings',
} as const;
export const JEWEL_INVITE_CARD_WORDS = {
  title: 'Design your jewellery with us',
  maker: 'Jewellery Maker',
  line: 'The pieces, the stones, the metal and the fit, in 3D. We’ll quote from your design.',
  open: 'Design your jewellery',
} as const;

export function RingInviteCard({
  threadId,
  viewer,
  shopName,
  stamp = null,
  jewellery = false,
}: {
  threadId: string;
  viewer: 'couple' | 'vendor';
  shopName: string;
  /** "Casa Oro Jewellers · 10:12" under the card. */
  stamp?: string | null;
  /** 💎 The invite asks for jewellery (the shop makes more than rings — `isJewelInvite`). */
  jewellery?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const w = jewellery ? JEWEL_INVITE_CARD_WORDS : RING_INVITE_CARD_WORDS;
  return (
    <section className={css.rcard} aria-label={w.title} data-ring-invite={viewer} data-ring-invite-pieces={jewellery ? 'jewellery' : 'rings'}>
      <div className={css.rh}>
        <Gem aria-hidden width={18} height={18} className={css.ic} />
        <b>{w.title}</b>
      </div>
      <p className={css.lline}>
        {shopName} · {w.maker}
      </p>
      <p className={css.lline}>{w.line}</p>
      {viewer === 'couple' ? (
        <div className={css.ra}>
          <ActionButton tone="brand" main icon={Gem} label={w.open} onClick={() => setOpen(true)} data-ring-invite-open="" />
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
