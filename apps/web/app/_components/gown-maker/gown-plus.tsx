'use client';

/**
 * 👗 THE GOWN MAKER'S TWO ＋ TILES (drawing `prototypes/gown_maker_way_in_2026-12-03/`, frames A2 · A3) — the Cake
 * Maker's pair (`cake-maker/cake-plus.tsx`), for an attire shop:
 *   · couple — ＋ › "Design a gown", ONE full-width tile at the end of Ask (only when the shop's Attire Maker is on);
 *   · supplier — ＋ › For your service › "Ask for a gown design", posts the invite card the bride taps (A1).
 *
 * Whether to draw either is the shop's own switch, read once per chat through `gownAction({ op: 'status' })` — no new
 * action. A failed read draws neither tile (never a dead door). The maker is lazy (three.js loads only when it opens).
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { gownAction } from './gown-call';
import type { GownChatStart } from './gown-chat-maker';

const GownChatMaker = lazy(() => import('./gown-chat-maker').then((m) => ({ default: m.GownChatMaker })));

export const GOWN_TILE_WORDS = { couple: 'Design a gown', vendor: 'Ask for a gown design' } as const;
export const GOWN_TILE_LINES = {
  couple: 'Measurements, shape, fabric · send it to the shop',
  vendor: 'They design it in your Attire Maker · it lands here',
} as const;

/** One read per chat per page life — reopening the ＋ does not ask again. */
const SEEN = new Map<string, 'couple' | 'vendor' | 'off'>();

/** Labs only: what the status read would have said for this chat (the ＋ then draws without a call). */
export function rememberGownTile(threadId: string, v: 'couple' | 'vendor' | 'off'): void {
  SEEN.set(threadId, v);
}

/** Is this chat's shop's Attire Maker on, and which side is asking? Null = the read failed (draw nothing). */
export async function gownChatStatus(threadId: string): Promise<{ on: boolean; side: 'couple' | 'vendor' } | null> {
  const r = await gownAction({ op: 'status', threadId });
  return r.ok && r.op === 'status' ? { on: r.on, side: r.side } : null;
}

/** The shop's ＋ › For your service › Ask for a gown design. Null = posted; otherwise the sentence to show. */
export async function askForGownDesign(threadId: string): Promise<string | null> {
  const r = await gownAction({ op: 'invite', threadId });
  return r.ok ? null : r.message;
}

/** True when this chat's shop has its Attire Maker on and this viewer is on `side` (false while unread or on a failed read). */
export function useGownTile(threadId: string | undefined, side: 'couple' | 'vendor'): boolean {
  const [on, setOn] = useState(() => (threadId ? SEEN.get(threadId) === side : false));
  useEffect(() => {
    if (!threadId) return;
    const known = SEEN.get(threadId);
    if (known) {
      setOn(known === side);
      return;
    }
    let live = true;
    void gownChatStatus(threadId).then((r) => {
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

/** The bride's maker, from any of the chat's doors. It rises on its own layer (RiseScreen portals itself). */
export function GownMakerFromChat({ threadId, shopName = null, start = null, onClose }: { threadId: string; shopName?: string | null; start?: GownChatStart; onClose: () => void }) {
  const router = useRouter();
  return (
    <Suspense fallback={null}>
      <GownChatMaker
        threadId={threadId}
        shopName={shopName}
        start={start}
        onClose={onClose}
        onSent={() => {
          // one-render: keep (no-revalidate) — the gown op revalidates nothing; the sent design card must appear.
          router.refresh();
        }}
      />
    </Suspense>
  );
}
