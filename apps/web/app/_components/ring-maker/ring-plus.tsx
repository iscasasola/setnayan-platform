'use client';

/**
 * 💍 THE RING MAKER'S DOORS IN A CHAT (specs RING_MAKER_PLAN_2026-12-12 §3, R2): the Cake and Gown Makers' pair.
 *   · couple — ＋ › "Design a ring", one full-width tile at the end of Ask (jewellers only), opens the maker;
 *   · jeweller — ＋ › For your service › "Ask for a ring design", posts the invite card the couple taps.
 *   (💎 V2: "Design jewellery" / "Ask for a jewellery design" when the shop makes more than rings — `useRingTile`.)
 *
 * Whether to draw either is the shop's own maker, read once per chat through the ONE existing dispatcher
 * (`ringAction` op `status`) — no new action. A failed read draws neither tile (never a dead door). The maker opens
 * only after the server's gated `open` says yes (`RingMakerFromChat`), and is portalled to the body: the chat's frame
 * keeps a transform, which would otherwise be the containing block of its fixed layer.
 */
import { Suspense, lazy, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { RotateCw, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { OverlayBackdrop } from '@/app/_components/overlay-backdrop';
import { RING_TILE_LINES, RING_TILE_WORDS, ringTileText, type RingTileText } from '@/lib/ring-maker';
import { sanitizeRingConfig, type RingConfig } from '@/lib/ring-config';
import { isJewelConfig, sanitizeJewelConfig, type JewelConfig, type JewelOffer } from '@/lib/jewel-config';
import { MakerDraftLine, useMakerDraft } from '@/app/_components/maker-design-draft';
import type { RingOpenRead } from './ring-actions';
import { ringAction } from './ring-call';

const RingDesigner = lazy(() => import('./ring-designer').then((m) => ({ default: m.RingDesigner })));

/** One read per chat per page life — reopening the ＋ does not ask again. */
const SEEN = new Map<string, { side: 'couple' | 'vendor'; text: RingTileText } | 'off'>();

const tileFor = (seen: { side: 'couple' | 'vendor'; text: RingTileText } | 'off' | undefined, side: 'couple' | 'vendor'): RingTileText | null =>
  seen && seen !== 'off' && seen.side === side ? seen.text : null;

/**
 * The tile's words when this chat's shop has its Ring Maker on and this viewer is on `side` (null while unread or on a
 * failed read — never a dead door). 💎 V2: the words follow what the shop makes — "Design a ring" for a rings-only shop,
 * "Design jewellery" for one that makes more (`ringTileText`).
 */
export function useRingTile(threadId: string | undefined, side: 'couple' | 'vendor'): RingTileText | null {
  const [on, setOn] = useState<RingTileText | null>(() => (threadId ? tileFor(SEEN.get(threadId), side) : null));
  useEffect(() => {
    if (!threadId) return;
    const known = SEEN.get(threadId);
    if (known) {
      setOn(tileFor(known, side));
      return;
    }
    let live = true;
    void ringAction({ op: 'status', threadId }).then((r) => {
      if (!r.ok || r.op !== 'status') return;
      const v = r.on ? { side: r.side, text: ringTileText(r.pieces ?? []) } : ('off' as const);
      SEEN.set(threadId, v);
      if (live) setOn(tileFor(v, side));
    });
    return () => {
      live = false;
    };
  }, [threadId, side]);
  return on;
}

/** The jeweller's ＋ › For your service › Ask for a ring design. Null = posted; otherwise the sentence to show. */
export async function askForRingDesign(threadId: string): Promise<string | null> {
  const r = await ringAction({ op: 'invite', threadId });
  return r.ok ? null : r.message;
}

/** One kept piece, through the server's own check against the jeweller's offer, or null. */
function ringPieceOf(raw: unknown, offer: JewelOffer): RingConfig | JewelConfig | null {
  if (isJewelConfig(raw)) {
    const j = sanitizeJewelConfig(raw, offer);
    return j.ok ? j.config : null;
  }
  const r = sanitizeRingConfig(raw, offer);
  return r.ok ? r.config : null;
}

/**
 * A kept draft — the piece being designed, or the set (that piece first, then the pieces ticked to go with it; owner
 * 23 Dec 2026: keep the set selection in the draft) — through the server's own check, or null. A ticked piece the
 * jeweller no longer allows leaves the set; the piece being designed must still fit, or there is no draft.
 */
function ringDraftOf(raw: unknown, offer: JewelOffer): RingConfig | JewelConfig | (RingConfig | JewelConfig)[] | null {
  if (!Array.isArray(raw)) return ringPieceOf(raw, offer);
  const pieces: (RingConfig | JewelConfig)[] = [];
  const kinds = new Set<string>();
  for (const one of raw.slice(0, 8)) {
    const p = ringPieceOf(one, offer);
    const kind = p == null ? null : isJewelConfig(p) ? p.kind : 'ring';
    if (pieces.length === 0 && p == null) return null;
    if (p == null || kind == null || kinds.has(kind)) continue;
    kinds.add(kind);
    pieces.push(p);
  }
  return pieces.length === 0 ? null : pieces.length === 1 ? pieces[0]! : pieces;
}

type Open = { at: 'loading' } | { at: 'failed'; message: string } | { at: 'ok'; data: RingOpenRead };

/** The couple's maker, opened from the ＋ tile, the invite card or "Change my design" — only on the server's yes. */
export function RingMakerFromChat({ threadId, start = null, onClose }: { threadId: string; start?: RingConfig | JewelConfig | readonly (RingConfig | JewelConfig)[] | null; onClose: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>({ at: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setOpen({ at: 'loading' });
    void ringAction({ op: 'open', threadId }).then((r) => {
      if (!live) return;
      setOpen(r.ok && r.op === 'open' ? { at: 'ok', data: r } : { at: 'failed', message: r.ok ? 'Couldn’t open the Ring Maker. Try again.' : r.message });
    });
    return () => {
      live = false;
    };
  }, [threadId, attempt]);
  // 📝 The piece in progress (with the pieces ticked to go with it as a set) is kept on this device until Send (lib/maker-design-draft.ts).
  const draft = useMakerDraft<RingConfig | JewelConfig | (RingConfig | JewelConfig)[]>({ maker: 'jewellery', threadId, start });
  const restored = open.at === 'ok' ? draft.restore((raw) => ringDraftOf(raw, open.data.offer)) : null;
  return createPortal(
    <div className="relative z-[var(--sn-z-panel)]" data-ring-plus-layer="">
      {open.at === 'ok' ? (
        <Suspense fallback={null}>
          <RingDesigner
            shopName={open.data.shopName}
            offer={open.data.offer}
            sizeScale={open.data.sizeScale}
            monogramText={open.data.monogramText}
            brand={{ logoUrl: open.data.logoUrl, floor: open.data.floorLogo }}
            start={restored ?? start}
            round={draft.round}
            onDraftChange={draft.keep}
            onClose={onClose}
            send={async (config) => {
              const r = await ringAction({ op: 'send', threadId, config });
              if (r.ok) {
                draft.clear();
                // one-render: keep (no-revalidate) — the ring op revalidates nothing; the sent design card must appear.
                router.refresh();
                return { ok: true };
              }
              return { ok: false, message: r.message };
            }}
            sendSet={async (configs) => {
              // 💎 V2: several pieces sent together, as one Jewellery set message.
              const r = await ringAction({ op: 'send_set', threadId, configs });
              if (r.ok) {
                draft.clear();
                // one-render: keep (no-revalidate) — the ring op revalidates nothing; the sent set card must appear.
                router.refresh();
                return { ok: true };
              }
              return { ok: false, message: r.message };
            }}
          />
          <MakerDraftLine show={draft.showLine && restored != null} onStartFresh={draft.startFresh} />
        </Suspense>
      ) : (
        <div className="fixed inset-0 grid place-items-center p-4" role={open.at === 'failed' ? 'alert' : 'status'} data-ring-open={open.at}>
          <OverlayBackdrop onClose={onClose} />
          <div className="relative max-w-sm rounded-[var(--m-r-md)] bg-[color:var(--m-paper)] p-4 text-center text-ink">
            <p className="text-sn-base">{open.at === 'loading' ? 'Opening the Ring Maker…' : open.message}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {open.at === 'failed' ? <ActionButton tone="brand" main icon={RotateCw} label="Try again" onClick={() => setAttempt((n) => n + 1)} /> : null}
              <ActionButton tone="neutral" icon={X} label="Close" onClick={onClose} />
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

export { RING_TILE_LINES, RING_TILE_WORDS, ringTileText, type RingTileText };
