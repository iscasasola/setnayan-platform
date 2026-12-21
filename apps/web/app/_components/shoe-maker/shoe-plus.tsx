'use client';

/**
 * 👟 THE SHOE MAKER'S TWO ＋ TILES — the Cake and Gown Makers' pair (`cake-maker/cake-plus.tsx`,
 * `gown-maker/gown-plus.tsx`), for a shoe shop (owner, 21 Dec 2026: *"make ring maker and other makers live"*):
 *   · client — ＋ › "Design shoes", ONE full-width tile at the end of Ask (only when the shop's Shoe Maker is on);
 *   · shop — ＋ › For your service › "Ask for a shoe design", posts the invite card the client taps.
 *
 * Whether to draw either is read once per chat through `shoeAction({ op: 'status' })`. A failed read draws neither tile
 * (never a dead door). The maker is lazy: nothing of it is in the chat's first load.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SHOE_TILE_LINES, SHOE_TILE_WORDS } from '@/lib/shoe-maker';
import type { ShoeConfig } from '@/lib/shoe-config';
import { shoeAction } from './shoe-call';

const ShoeChatMaker = lazy(() => import('./shoe-chat-maker').then((m) => ({ default: m.ShoeChatMaker })));

export { SHOE_TILE_LINES, SHOE_TILE_WORDS };

/** One read per chat per page life — reopening the ＋ does not ask again. */
const SEEN = new Map<string, 'couple' | 'vendor' | 'off'>();

/** Labs only: what the status read would have said for this chat (the ＋ then draws without a call). */
export function rememberShoeTile(threadId: string, v: 'couple' | 'vendor' | 'off'): void {
  SEEN.set(threadId, v);
}

/** Is this chat's shop's Shoe Maker on, and which side is asking? Null = the read failed (draw nothing). */
export async function shoeChatStatus(threadId: string): Promise<{ on: boolean; side: 'couple' | 'vendor' } | null> {
  const r = await shoeAction({ op: 'status', threadId });
  return r.ok && r.op === 'status' ? { on: r.on, side: r.side } : null;
}

/** The shop's ＋ › For your service › Ask for a shoe design. Null = posted; otherwise the sentence to show. */
export async function askForShoeDesign(threadId: string): Promise<string | null> {
  const r = await shoeAction({ op: 'invite', threadId });
  return r.ok ? null : r.message;
}

/** True when this chat's shop has its Shoe Maker on and this viewer is on `side` (false while unread or on a failed read). */
export function useShoeTile(threadId: string | undefined, side: 'couple' | 'vendor'): boolean {
  const [on, setOn] = useState(() => (threadId ? SEEN.get(threadId) === side : false));
  useEffect(() => {
    if (!threadId) return;
    const known = SEEN.get(threadId);
    if (known) {
      setOn(known === side);
      return;
    }
    let live = true;
    void shoeChatStatus(threadId).then((r) => {
      // A failed read is not remembered (the next open asks again) and draws nothing.
      if (!r) return;
      const v = r.on ? r.side : 'off';
      SEEN.set(threadId, v);
      if (live) setOn(v === side);
    });
    return () => {
      live = false;
    };
  }, [threadId, side]);
  return on;
}

/** The client's maker, from any of the chat's doors. It rises on its own layer (RiseScreen portals itself). */
export function ShoeMakerFromChat({ threadId, shopName = null, start = null, onClose }: { threadId: string; shopName?: string | null; start?: ShoeConfig | null; onClose: () => void }) {
  const router = useRouter();
  return (
    <Suspense fallback={null}>
      <ShoeChatMaker
        threadId={threadId}
        shopName={shopName}
        start={start}
        onClose={onClose}
        onSent={() => {
          // one-render: keep (no-revalidate) — the shoe op revalidates nothing; the sent design card must appear.
          router.refresh();
        }}
      />
    </Suspense>
  );
}
