'use client';

/**
 * 👜 THE BAG MAKER'S TWO ＋ TILES (plan §3, the Cake and Gown makers' way in):
 *   · the bride — ＋ › "Design a bag", one full-width tile at the end of Ask (bag shops only), opens the designer;
 *   · the shop — ＋ › For your service › "Ask for a bag design", posts the invite card she taps.
 *
 * Whether to draw either is the shop's own switch, read once per chat through the ONE existing server action
 * (`bagAction` op `status`) — no new action. A failed read draws neither tile (never a dead door). The designer is lazy
 * (three.js loads only when it opens) and is portalled to the body, on the panel layer.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { bagAction } from './bag-call';
import type { BagConfig } from '@/lib/bag-config';

const BagDesigner = lazy(() => import('./bag-designer').then((m) => ({ default: m.BagDesigner })));

export const BAG_TILE_WORDS = { couple: 'Design a bag', vendor: 'Ask for a bag design' } as const;
export const BAG_TILE_LINES = {
  couple: 'Shape, material, closure · send it to the shop',
  vendor: 'They design it in your Bag Maker · it lands here',
} as const;

/** One read per chat per page life — reopening the ＋ does not ask again. */
const SEEN = new Map<string, 'couple' | 'vendor' | 'off'>();

/** True when this chat's shop has its Bag Maker on and this viewer is on `side` (false while unread or on a failed read). */
export function useBagTile(threadId: string | undefined, side: 'couple' | 'vendor'): boolean {
  const [on, setOn] = useState(() => (threadId ? SEEN.get(threadId) === side : false));
  useEffect(() => {
    if (!threadId) return;
    const known = SEEN.get(threadId);
    if (known) {
      setOn(known === side);
      return;
    }
    let live = true;
    void bagAction({ op: 'status', threadId }).then((r) => {
      // A failed read is not remembered (the next open asks again) and draws nothing.
      if (!r.ok || r.op !== 'status') return;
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

/** The shop's ＋ › For your service › Ask for a bag design. Null = posted; otherwise the sentence to show. */
export async function askForBagDesign(threadId: string): Promise<string | null> {
  const r = await bagAction({ op: 'invite', threadId });
  return r.ok ? null : r.message;
}

/** The bride's designer, opened from the ＋ tile, the invite card or her own design card ("Open in Bag Maker"). */
export function BagMakerFromChat({ threadId, start = null, onClose }: { threadId: string; start?: BagConfig | null; onClose: () => void }) {
  const router = useRouter();
  return createPortal(
    <div className="relative z-[var(--sn-z-panel)]" data-bag-plus-layer="">
      <Suspense fallback={null}>
        <BagDesigner
          threadId={threadId}
          start={start}
          onClose={onClose}
          onSent={() => {
            // one-render: keep (no-revalidate) — the bag op revalidates nothing; the sent design card must appear.
            router.refresh();
          }}
        />
      </Suspense>
    </div>,
    document.body,
  );
}
