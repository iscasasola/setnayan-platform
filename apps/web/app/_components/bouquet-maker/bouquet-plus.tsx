'use client';

/**
 * 💐 THE BOUQUET MAKER'S TWO ＋ TILES (specs BOUQUET_MAKER_PLAN_2026-12-22 B2, the Bag Maker's way in):
 *   · the bride — ＋ › "Design a bouquet", one full-width tile at the end of Ask (florists only), opens the designer;
 *   · the florist — ＋ › For your service › "Ask for a bouquet design", posts the invite card she taps.
 *
 * Whether to draw either is the florist's own switch, read once per chat through the ONE existing server action
 * (`bouquetAction` op `status`) — no new action. A failed read draws neither tile (never a dead door). On sale since
 * B3 (owner 23 Dec 2026, "Put Bouquet on sale"): the read says on only for a florist that holds it and set it up. The designer is
 * lazy (three.js loads only when it opens) and is portalled to the body, on the panel layer.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { bouquetAction } from './bouquet-call';
import type { BouquetConfig } from '@/lib/bouquet-config';

const BouquetDesigner = lazy(() => import('./bouquet-designer').then((m) => ({ default: m.BouquetDesigner })));

export const BOUQUET_TILE_WORDS = { couple: 'Design a bouquet', vendor: 'Ask for a bouquet design' } as const;
export const BOUQUET_TILE_LINES = {
  couple: 'Shape, flowers, colours · send it to the florist',
  vendor: 'They design it in your Bouquet Maker · it lands here',
} as const;

/** One read per chat per page life — reopening the ＋ does not ask again. */
const SEEN = new Map<string, 'couple' | 'vendor' | 'off'>();

/** True when this chat's florist has its Bouquet Maker on and this viewer is on `side` (false while unread or on a failed read). */
export function useBouquetTile(threadId: string | undefined, side: 'couple' | 'vendor'): boolean {
  const [on, setOn] = useState(() => (threadId ? SEEN.get(threadId) === side : false));
  useEffect(() => {
    if (!threadId) return;
    const known = SEEN.get(threadId);
    if (known) {
      setOn(known === side);
      return;
    }
    let live = true;
    void bouquetAction({ op: 'status', threadId }).then((r) => {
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

/** The florist's ＋ › For your service › Ask for a bouquet design. Null = posted; otherwise the sentence to show. */
export async function askForBouquetDesign(threadId: string): Promise<string | null> {
  const r = await bouquetAction({ op: 'invite', threadId });
  return r.ok ? null : r.message;
}

/** The bride's designer, opened from the ＋ tile, the invite card or her own design card ("Change my design"). */
export function BouquetMakerFromChat({ threadId, start = null, onClose }: { threadId: string; start?: BouquetConfig | null; onClose: () => void }) {
  const router = useRouter();
  return createPortal(
    <div className="relative z-[var(--sn-z-panel)]" data-bouquet-plus-layer="">
      <Suspense fallback={null}>
        <BouquetDesigner
          threadId={threadId}
          start={start}
          onClose={onClose}
          onSent={() => {
            // one-render: keep (no-revalidate) — the bouquet op revalidates nothing; the sent design card must appear.
            router.refresh();
          }}
        />
      </Suspense>
    </div>,
    document.body,
  );
}
