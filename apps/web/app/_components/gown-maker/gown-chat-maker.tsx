'use client';

/**
 * 👗 THE GOWN MAKER, OPENED FROM HER CHAT WITH THE SHOP — the way in (drawing `prototypes/gown_maker_way_in_2026-12-03/`,
 * frames A4–A9; owner "Approve all four", 3 Dec 2026; DECISION_LOG 2026-12-03). The Cake Maker's doors, for the gown:
 *
 *   · her ＋ › "Design a gown" tile (`gown-plus.tsx`), the shop's invite card ("Design your gown with us"),
 *   · "Open in Gown Maker" on her sent design (starts from that design — Send posts a NEW one), and on the shop's shared
 *     look (C6: starts from that look, measurements first).
 *
 * It rises full screen ("Zoom through", a whole tool) and reads the shop through `gownAction({ op: 'open' })` — the
 * shop's fabrics, cloths and looks WITHOUT a price. While that read is out the Ghost draws what is known (the maker's
 * name, the shop's name); a refused read is "Couldn't open the Gown Maker" with Try again (A6), never an empty maker.
 * Measurements come first; nothing reaches the shop until Send (the one-time note, A5). Send posts ONE design card
 * in this chat and says so in a toast (A9).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageCircle, RotateCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { ErrorState } from '@/app/_components/states/error-state';
import { Sk } from '@/components/skeletons';
import { useToast } from '@/app/_components/toast/toast-provider';
import { GOWN_STOCK_FABRICS, startingGownBody, startingGownConfig, type GownBody, type GownConfig } from '@/lib/gown-config';
import { GownDesigner } from './gown-designer';
import { gownAction } from './gown-call';
import type { GownOpenRead } from './gown-actions';

/** Where she starts: a fresh design, her own sent design ("Open in Gown Maker"), or the shop's shared look (C6). */
export type GownChatStart = { kind: 'design'; config: unknown; body: GownBody | null } | { kind: 'look'; lookId: string } | null;

type ReadState = { s: 'loading' } | { s: 'failed'; message: string } | { s: 'ok'; data: GownOpenRead };

/** A5's one-time note (once per chat, per device). */
export const gownFirstNote = (shopName: string) => `Your measurements first, then the design. Nothing reaches ${shopName} until you press Send.`;
const FIRST_KEY = (threadId: string) => `sn:gown-first:${threadId}`;

function firstOpenHere(threadId: string): boolean {
  try {
    if (window.localStorage.getItem(FIRST_KEY(threadId))) return false;
    window.localStorage.setItem(FIRST_KEY(threadId), '1');
    return true;
  } catch {
    // Storage refused (a private window): the note shows, which is the safe side.
    return true;
  }
}

/** A stored config over the starting one: every key she (or the shop) did not set keeps the maker's own start. */
function seedConfig(config: unknown): GownConfig {
  const raw = config && typeof config === 'object' ? (config as Partial<GownConfig>) : {};
  return { ...startingGownConfig(), ...raw };
}

export function GownChatMaker({
  threadId,
  shopName: knownShop = null,
  start = null,
  onClose,
  onSent,
  seed,
}: {
  /** Labs only: the shop's read without a call ('failed' draws A6, 'loading' holds A4). */
  seed?: GownOpenRead | 'failed' | 'loading';
  threadId: string;
  /** The shop's name when the door already knows it (the Ghost shows it as itself). */
  shopName?: string | null;
  start?: GownChatStart;
  onClose: () => void;
  /** After her design is posted — the chat refreshes its messages. */
  onSent?: () => void;
}) {
  const toast = useToast();
  const [read, setRead] = useState<ReadState>(
    seed === 'failed' ? { s: 'failed', message: 'We couldn’t read the shop’s fabrics and looks just now.' } : seed && seed !== 'loading' ? { s: 'ok', data: seed } : { s: 'loading' },
  );
  const load = useCallback(() => {
    setRead({ s: 'loading' });
    void gownAction({ op: 'open', threadId })
      .then((r) => setRead(r.ok && r.op === 'open' ? { s: 'ok', data: r } : { s: 'failed', message: r.ok ? 'Couldn’t open the Gown Maker. Try again.' : r.message }))
      .catch(() => setRead({ s: 'failed', message: 'Couldn’t open the Gown Maker. Try again.' }));
  }, [threadId]);
  useEffect(() => {
    if (!seed) load();
  }, [load, seed]);
  // Read after mount: the server cannot see this device's storage, so deciding during render would draw two pages.
  const [first, setFirst] = useState(false);
  useEffect(() => {
    setFirst(firstOpenHere(threadId));
  }, [threadId]);

  const shopName = read.s === 'ok' ? read.data.shopName : knownShop;
  const ready = read.s === 'ok' ? read.data : null;
  const startAt = useMemo(() => {
    if (!ready) return null;
    if (start?.kind === 'design') return { config: seedConfig(start.config), body: start.body ?? startingGownBody(), tab: start.body ? ('design' as const) : ('meas' as const) };
    const look = start?.kind === 'look' ? ready.looks.find((l) => l.id === start.lookId) : null;
    return { config: seedConfig(look?.config), body: startingGownBody(), tab: 'meas' as const };
  }, [ready, start]);
  // The Fabric step lists the types this shop works in, by their names (the stock list, then the registry's groups).
  const fabrics = useMemo(() => {
    if (!ready) return [];
    const named = new Map<string, string>(GOWN_STOCK_FABRICS.map((f) => [f.id, f.label]));
    for (const g of ready.fabricGroups.gown) for (const c of g.choices) if (c.kind === 'type' && !named.has(c.id)) named.set(c.id, c.name);
    return ready.offer.fabricTypes.map((id) => ({ id, label: named.get(id) ?? id }));
  }, [ready]);

  return (
    <RiseScreen title="Gown Maker" line={shopName ?? undefined} kind="zoom" onClose={onClose} data="gown-maker">
      {read.s === 'loading' ? (
        // A4: the maker and the shop as themselves; only the stage and the step are grey.
        <div className="grid gap-3 p-4" aria-busy="true" data-gown-maker-ghost="">
          <Sk className="h-[52vh] w-full" />
          <p className="text-sn-12 text-ink/70">Measurements · Design</p>
          <Sk className="h-11 w-full" />
        </div>
      ) : read.s === 'failed' ? (
        // A6: what broke → what survived → what to do. Never an empty maker.
        <div data-gown-maker-failed="">
          <ErrorState
            title="Couldn’t open the Gown Maker"
            broke={read.message}
            survived={`Your chat with ${shopName ?? 'the shop'} and every design you sent are still there.`}
            todo="Try again in a moment."
            actions={
              <>
                <ActionButton tone="brand" main icon={RotateCw} label="Try again" onClick={load} />
                <ActionButton tone="neutral" icon={MessageCircle} label="Back to the chat" onClick={onClose} />
              </>
            }
          />
        </div>
      ) : startAt ? (
        <div className="p-4" data-gown-chat-maker="">
          <GownDesigner
            seed={{ config: startAt.config, body: startAt.body }}
            start={startAt.tab}
            fabrics={fabrics}
            shopName={read.data.shopName}
            shopCloths={{ read: { status: 'ok', cloths: read.data.cloths }, onRetry: load }}
            firstNote={first ? gownFirstNote(read.data.shopName) : undefined}
            send={{
              threadId,
              shopName: read.data.shopName,
              onSent: () => {
                toast.success(`Sent to ${read.data.shopName}`);
                onSent?.();
                onClose();
              },
            }}
          />
        </div>
      ) : null}
    </RiseScreen>
  );
}
