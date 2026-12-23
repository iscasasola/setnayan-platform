'use client';

/**
 * 👗 THE GOWN MAKER, OPENED FROM HER CHAT WITH THE SHOP — the way in (drawing `prototypes/gown_maker_way_in_2026-12-03/`,
 * frames A4–A9; owner "Approve all four", 3 Dec 2026; DECISION_LOG 2026-12-03). The Cake Maker's doors, for the gown:
 *
 *   · her ＋ › "Design a gown" tile (`gown-plus.tsx`), the shop's invite card ("Design your gown with us"),
 *   · "Change my design" on her sent design (starts from that design — Send posts a NEW one), and on the shop's shared
 *     look (C6: starts from that look, measurements first).
 *
 * It rises full screen ("Zoom through", a whole tool) and reads the shop through `gownAction({ op: 'open' })` — the
 * shop's fabrics, cloths and looks WITHOUT a price. While that read is out the Ghost draws what is known (the maker's
 * name, the shop's name); a refused read is "Couldn't open the Gown Maker" with Try again (A6), never an empty maker.
 * Measurements come first; nothing reaches the shop until Send (the one-time note, A5). Send posts ONE design card
 * in this chat and says so in a toast (A9).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, RotateCw, Undo2 } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { ErrorState } from '@/app/_components/states/error-state';
import { Sk } from '@/components/skeletons';
import { useToast } from '@/app/_components/toast/toast-provider';
import { GOWN_STOCK_FABRICS, sanitizeGownBody, sanitizeGownConfig, startingGownBody, startingGownConfig, type GownBody, type GownConfig, type GownOffer } from '@/lib/gown-config';
import { MakerDraftLine, useMakerDraft } from '@/app/_components/maker-design-draft';
import { GownDesigner, gownPlaceOf, type GownDesignerState, type GownPlace } from './gown-designer';
import { gownAction } from './gown-call';
import type { GownOpenRead } from './gown-actions';

/** Where she starts: a fresh design, her own sent design ("Change my design"), or the shop's shared look (C6). */
export type GownChatStart = { kind: 'design'; config: unknown; body: GownBody | null } | { kind: 'look'; lookId: string } | null;

type ReadState = { s: 'loading' } | { s: 'failed'; message: string } | { s: 'ok'; data: GownOpenRead };

/** A5's one-time note (once per chat, per device), as drawn: the promise in bold, then who it is kept from. */
export const GOWN_FIRST_NOTE_HEAD = 'Your measurements first, then the design.';
export const gownFirstNoteLine = (shopName: string) => `Nothing reaches ${shopName} until you press Send.`;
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

/** A kept draft (her design and her measurements, and the step where she stopped), through the server's own checks against the shop's offer, or null. */
function gownDraftOf(raw: unknown, offer: GownOffer, aside: unknown): (GownDesignerState & { place: GownPlace | null }) | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { config?: unknown; body?: unknown };
  const config = sanitizeGownConfig(r.config, offer);
  const body = sanitizeGownBody(r.body);
  return config.ok && body.ok ? { config: config.config, body: body.body, place: gownPlaceOf(aside) } : null;
}

export function GownChatMaker({
  threadId,
  shopName: knownShop = null,
  start = null,
  onClose,
  onSent,
  seed,
  seedTab,
  seedAnon,
}: {
  /** Labs only: open on this part (A7/A8 open on Review and send). */
  seedTab?: 'meas' | 'design' | 'send';
  /** Labs only: draw A8 (no account yet) without a session. */
  seedAnon?: boolean;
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
  // Decided once, when the maker is really open — never by the Ghost or a failed read (they would spend the one showing).
  const [first, setFirst] = useState(false);
  const decided = useRef(false);
  useEffect(() => {
    if (read.s !== 'ok' || decided.current) return;
    decided.current = true;
    setFirst(firstOpenHere(threadId));
  }, [read.s, threadId]);
  // The head's Undo (drawing A5–A8: ✕ · Gown Maker over the shop · Undo), handed up by the designer.
  const [undo, setUndo] = useState<{ can: boolean; run: () => void }>({ can: false, run: () => {} });

  const shopName = read.s === 'ok' ? read.data.shopName : knownShop;
  const ready = read.s === 'ok' ? read.data : null;
  // 📝 Her design in progress is kept on this device until Send (lib/maker-design-draft.ts); labs keep nothing.
  const draft = useMakerDraft<GownDesignerState>({ maker: 'gown', threadId, start, off: seed != null });
  const restored = ready ? draft.restore((raw, aside) => gownDraftOf(raw, ready.offer, aside)) : null;
  // 📝 Owner, 23 Dec 2026: "reopen on the step where she stopped" — her step rides beside the design (never makes a draft on its own).
  const last = useRef<{ s: GownDesignerState | null; place: GownPlace | null }>({ s: null, place: null });
  const keepDraft = draft.keep;
  const keepDesign = useCallback(
    (s: GownDesignerState) => {
      last.current.s = s;
      keepDraft(s, last.current.place ?? undefined);
    },
    [keepDraft],
  );
  const keepPlace = useCallback(
    (p: GownPlace) => {
      last.current.place = p;
      if (last.current.s) keepDraft(last.current.s, p);
    },
    [keepDraft],
  );
  const startAt = useMemo(() => {
    if (!ready) return null;
    if (restored) return { config: restored.config, body: restored.body, tab: restored.place?.tab ?? ('design' as const), place: restored.place };
    if (start?.kind === 'design') return { config: seedConfig(start.config), body: start.body ?? startingGownBody(), tab: start.body ? ('design' as const) : ('meas' as const), place: null };
    const look = start?.kind === 'look' ? ready.looks.find((l) => l.id === start.lookId) : null;
    return { config: seedConfig(look?.config), body: startingGownBody(), tab: 'meas' as const, place: null };
  }, [ready, start, restored]);
  // The Fabric step lists the types this shop works in, by their names (the stock list, then the registry's groups).
  const fabrics = useMemo(() => {
    if (!ready) return [];
    const named = new Map<string, string>(GOWN_STOCK_FABRICS.map((f) => [f.id, f.label]));
    for (const g of ready.fabricGroups.gown) for (const c of g.choices) if (c.kind === 'type' && !named.has(c.id)) named.set(c.id, c.name);
    return ready.offer.fabricTypes.map((id) => ({ id, label: named.get(id) ?? id }));
  }, [ready]);

  return (
    <RiseScreen
      title="Gown Maker"
      line={shopName ?? undefined}
      kind="zoom"
      fill
      onClose={onClose}
      data="gown-maker"
      actions={read.s === 'ok' ? <ActionButton tone="neutral" iconOnly icon={Undo2} label="Undo" onClick={undo.run} disabled={!undo.can} data-gown-head-undo="" /> : null}
    >
      {read.s === 'loading' ? (
        // A4: the maker and the shop as themselves; only the stage and the step are grey.
        <div className="grid gap-3 p-4" aria-busy="true" data-gown-maker-ghost="">
          <Sk className="h-[52vh] w-full" />
          <p className="text-sn-sm text-ink/70">Measurements · Design</p>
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
        <div className="relative min-h-0 flex-1" data-gown-chat-maker="">
          <MakerDraftLine show={draft.showLine && restored != null} onStartFresh={draft.startFresh} />
          <GownDesigner
            key={draft.round}
            onChange={keepDesign}
            onPlace={keepPlace}
            startPlace={seedTab ? null : startAt.place}
            contained
            onUndo={setUndo}
            shopChip={{ name: read.data.shopName, logoUrl: read.data.logoUrl }}
            brand={{ logoUrl: read.data.logoUrl, floor: read.data.floorLogo }}
            seed={{ config: startAt.config, body: startAt.body }}
            start={seedTab ?? startAt.tab}
            fabrics={fabrics}
            shopName={read.data.shopName}
            shopCloths={{ read: { status: 'ok', cloths: read.data.cloths }, onRetry: load }}
            firstNote={
              first ? (
                <>
                  <b className="block">{GOWN_FIRST_NOTE_HEAD}</b>
                  {gownFirstNoteLine(read.data.shopName)}
                </>
              ) : undefined
            }
            send={{
              threadId,
              shopName: read.data.shopName,
              anon: seedAnon,
              onSent: () => {
                draft.clear();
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
