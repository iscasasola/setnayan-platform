'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { CheckSquare, Images, Share } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { usePhotoSelect, type PhotoSelect } from '@/app/_components/memories/use-photo-select';
import { PickMarks, SelectBar, SelectRow, SelectToastHost, saveManyOriginals, saveManyWords, type SelectToast } from '@/app/_components/memories/photo-select-bar';
import { wallBulkPlan } from '@/lib/memories-select';
import { PhotoViewer, PanelHead, SharePanel, PANEL_BTN, type ViewerAction } from '@/app/_components/gallery/photo-viewer';
import { wallShareSourceOf } from '@/lib/memories-viewer';
import { creditLine } from '@/lib/capture-credit-pure';
import { DEFAULT_EVENT_TZ } from '@/lib/schedule';
import type { WallItem } from '@/lib/alaala-wall';

/**
 * THE ACCOUNT'S MEMORIES OPEN A PHOTO IN THE SAME TEMPLATE — owner 2026-10-30: *"remember to make this a template. so
 * when we go to user memories and it opens a preview. the same template will show but no need for tagging."*
 *
 * A frame on `/dashboard/library` opens the shared `PhotoViewer` (the event Memories' viewer) on the photo itself, with
 * ‹ › and a swipe through the frames on the page. Its buttons are what this page already allowed, and NO Tag:
 *   · Share — the full-resolution original for a frame from YOUR event (the hosts' save route), the copy you were
 *     given for an event you attended (`wallShareSourceOf` — and the panel says which);
 *   · Event — your own event's frame still opens that event's Memories, the door the tile used to be.
 * Before this, a frame you were a guest in opened its bare picture in a new tab (`target="_blank"`) — in the app shell
 * a picture with no way back (the 2026-10-24 report).
 * 🔒 `app/_components/memories/memories-photos-open-in-the-shared-viewer.test.ts`.
 *
 * ✋ LONG-PRESS SELECT (owner 3 Dec 2026, "Approve all" on `prototypes/long_press_select_2026-12-03/`, answer 3): the
 * SAME machine as the event Memories grid (`use-photo-select.ts`) — hold a frame half a second (or Select on a
 * computer) and "N selected · Cancel" opens the wall; the bar offers SAVE AND NOTHING ELSE (`wallBulkPlan`), because
 * this wall manages nothing. Save hands over the ORIGINALS this wall may share (`wallShareSourceOf`): one share sheet
 * on a phone, one zip on a computer. 🔒 `app/_components/memories/the-library-wall-only-saves.test.ts`.
 */
type Ctx = { open: (key: string) => void; select: PhotoSelect };
const WallViewer = createContext<Ctx | null>(null);

export function WallViewerRoot({ items, children }: { items: WallItem[]; children: ReactNode }) {
  const [key, setKey] = useState<string | null>(null);
  const order = useMemo(() => items.map((i) => i.key), [items]);
  const select = usePhotoSelect(order);
  const byKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items]);
  const picked = select.picked.map((k) => byKey.get(k)).filter((x): x is WallItem => Boolean(x));
  const plan = select.on ? wallBulkPlan(picked) : null;
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<SelectToast | null>(null);

  /** 💾 SAVE (answer 1): the originals — one share sheet on a phone, one zip on a computer. */
  const save = async (had: File[] | null = null) => {
    const sources = (plan?.actions[0]?.can ?? []).map((it) => wallShareSourceOf(it)).filter((x): x is NonNullable<typeof x> => Boolean(x));
    setBusy(true);
    const r = await saveManyOriginals(sources, `setnayan-memories-${sources.length}.zip`, had);
    setBusy(false);
    const w = saveManyWords(r.result, r.files.length, r.missed);
    setToast({
      id: Date.now(),
      ...w,
      ...(r.result === 'expired' ? { action: { label: 'Save', onPress: () => void save(r.files) } } : {}),
      ...(w.tone === 'bad' ? { retry: () => void save() } : {}),
    });
    if (r.result === 'shared' || r.result === 'zipped') select.done();
  };

  return (
    <WallViewer.Provider value={{ open: setKey, select }}>
      {select.on ? (
        <div className="sticky top-14 z-[3] bg-paper/90 backdrop-blur" data-wall-select="">
          <SelectRow count={select.picked.length} onCancel={select.cancel} data="library" />
        </div>
      ) : order.length > 0 ? (
        // A computer has no hold: Select opens select mode (shift + click picks a run). A phone holds a frame.
        <div className="hidden justify-end pt-2 tab:flex" data-wall-select-start="">
          <ActionButton tone="neutral" icon={CheckSquare} label="Select" onClick={select.start} data-select-start="" />
        </div>
      ) : null}
      {children}
      {select.on && plan ? (
        <SelectBar
          data="library"
          why={plan.why}
          actions={plan.actions.map((a) => ({ key: a.key, label: a.label, icon: Share, can: a.can.length, total: a.total, busy, onPress: () => !busy && void save() }))}
        />
      ) : null}
      <SelectToastHost toast={toast} onGone={() => setToast(null)} />
      {key ? <WallPhotoViewer items={items} at={items.findIndex((i) => i.key === key)} onMove={(to) => setKey(items[to]?.key ?? null)} onClose={() => setKey(null)} /> : null}
    </WallViewer.Provider>
  );
}

/** A frame's press — the tile's own markup inside, so its marks stay where they are; the select machine's props on it. */
export function WallOpen({ item, label, className, children }: { item: WallItem; label: string; className: string; children: ReactNode }) {
  const ctx = useContext(WallViewer);
  const open = () => ctx?.open(item.key);
  const sel = ctx?.select;
  return (
    <button
      type="button"
      aria-label={label}
      className={`${className} w-full p-0 text-left`}
      data-memories-tile=""
      {...(sel ? sel.tile(item.key, open) : { onClick: open })}
    >
      <span className="sn-pick-ph absolute inset-0 block overflow-hidden">{children}</span>
      <PickMarks picked={Boolean(sel?.on && sel.has(item.key))} holding={sel?.holding === item.key} />
    </button>
  );
}

function WallPhotoViewer({ items, at, onMove, onClose }: { items: WallItem[]; at: number; onMove: (to: number) => void; onClose: () => void }) {
  const router = useRouter();
  const [panel, setPanel] = useState<'share' | null>(null);
  const item = items[at];
  if (!item) return null;
  const share = wallShareSourceOf(item);
  const taken = creditLine('Taken', item.capturedAt, DEFAULT_EVENT_TZ);
  const when = taken && taken !== 'Taken' ? taken : null;
  const actions: ViewerAction[] = [];
  if (share) actions.push({ key: 'share', label: 'Share', icon: Share, onPress: () => setPanel('share') });
  if (item.role === 'couple') {
    actions.push({ key: 'event', label: 'Event', icon: Images, onPress: () => router.push(`/dashboard/${item.eventId}/memories`) });
  }
  return (
    <PhotoViewer
      photo={{ src: item.url, kind: 'photo', label: `${item.isClip ? 'Clip' : 'Photo'} from ${item.eventName}` }}
      at={at}
      total={items.length}
      album={item.eventName}
      onMove={(to) => {
        setPanel(null);
        onMove(to);
      }}
      onClose={onClose}
      actions={actions}
      eyebrow={item.role === 'couple' ? 'Your event' : 'An event you attended'}
      title={item.eventName}
      sub={[item.withMe ? 'You are in it' : null, when].filter(Boolean).join(' · ') || null}
      panel={
        panel === 'share' && share ? (
          <SharePanel source={share} onDone={() => setPanel(null)} />
        ) : panel === 'share' ? (
          <div>
            <PanelHead title="Share" line="This clip can be saved from its event’s Memories." />
            <button type="button" className={PANEL_BTN} onClick={() => setPanel(null)}>
              Done
            </button>
          </div>
        ) : null
      }
      onPanelClose={() => setPanel(null)}
    />
  );
}
