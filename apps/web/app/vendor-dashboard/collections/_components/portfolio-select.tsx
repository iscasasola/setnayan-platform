'use client';

/**
 * portfolio-select.tsx — ✋ LONG-PRESS SELECT ON THE SUPPLIER PORTFOLIO (owner 3 Dec 2026, "Approve all" on
 * `prototypes/long_press_select_2026-12-03/` — the "Supplier Portfolio · select" frames; DECISION_LOG "OWNER — PORTFOLIO
 * DELETE / MOVE RULE"). NOT a second select machine: every piece is the one #8702 built for Memories —
 *
 *   · the hook `usePhotoSelect` (hold half a second · tap toggles · a sideways drag picks a run · shift + click),
 *   · `SelectRow` ("5 selected" · Cancel), `SelectBar` (the glass bar in the thumb row's seat), `PickMarks` on the
 *     shared `GridTile`, `SelectToastHost`, and the delete sheet that asks once (`BulkDeleteSheet`).
 *
 * Only the actions are the Portfolio's: Move to group · Delete, Delete last (`lib/portfolio-select.ts`). A photo filed
 * into a client's event files is counted as skipped, with one plain line ("1 is in the Santos – Dela Cruz wedding’s
 * files"). Move opens a sheet whose group is the house dropdown (`PickMenu`, which opens its choices). Every press goes
 * to the SHIPPED `updateVendorProfileField` (field `portfolio_select`), which checks every photo again.
 *
 * 🗑 DELETE IS FOR GOOD (owner 3 Dec 2026): the bar's Delete ONLY opens the confirmation, "Delete N photos for good?"
 * (N = what will really go, event-album photos included), and only its red "Delete for good" deletes. Keep them, ✕, a
 * tap outside and Back all close it and delete nothing. The toast: "N photos deleted. Your storage has the room back."
 */
import { createContext, useContext, useEffect, useId, useMemo, useState, useTransition, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { FolderInput, Trash2 } from 'lucide-react';
import { usePhotoSelect, type PhotoSelect } from '@/app/_components/memories/use-photo-select';
import { SelectBar, SelectToastHost, type BarAction, type SelectToast } from '@/app/_components/memories/photo-select-bar';
import { BulkDeleteSheet } from '@/app/_components/memories/memories-select-sheets';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { useRiseClose } from '@/app/_components/rise/rise-screen';
import { formatCount } from '@/lib/format-number';
import {
  PORTFOLIO_DELETE_CONFIRM,
  portfolioBulkPlan,
  portfolioDeleteLine,
  portfolioDeleteNotes,
  portfolioDeleteTitle,
  portfolioDoneWords,
  portfolioStaysLine,
  type FiledIn,
  type MoveTarget,
  type PortfolioBulkKey,
  type PortfolioSelectFacts,
  type PortfolioTile,
} from '@/lib/portfolio-select';
import { DRAWN_FOR_SHOP } from '@/lib/shop-page-editor';
import { updateVendorProfileField } from '../../actions';

/** The page's select facts (`collections-data.ts`); null = this screen offers no select (a lab without them). */
export const PortfolioSelectContext = createContext<PortfolioSelectFacts | null>(null);

/** Asked by ⚙ › Select photos: the grid that opens next starts in select mode. */
export const SelectOnOpenContext = createContext(false);

/** One grid's albums: the group each is drawn from and its pictures, in drawn order. */
export type SelectAlbum = { group?: string | null; urls: readonly string[] };

export type PortfolioGridSelect = {
  facts: PortfolioSelectFacts | null;
  select: PhotoSelect;
  /** Each album's tile ids, by the picture's place in it. */
  ids: string[][];
  tiles: ReadonlyMap<string, PortfolioTile>;
  /** Photos a finished Delete took — gone from the grid at once (the page's refresh redraws it without them). */
  gone: ReadonlySet<string>;
  setGone: (ids: readonly string[]) => void;
};

/** The ONE select machine, fed every tile of this grid in the order it draws them. */
export function usePortfolioGridSelect(albums: readonly SelectAlbum[]): PortfolioGridSelect {
  const facts = useContext(PortfolioSelectContext);
  const startOn = useContext(SelectOnOpenContext);
  const [gone, setGoneSet] = useState<ReadonlySet<string>>(() => new Set());
  const key = albums.map((a) => `${a.group ?? ''}:${a.urls.join(',')}`).join('|');
  const { ids, tiles, order } = useMemo(() => {
    const seen = new Set<string>();
    const all = new Map<string, PortfolioTile>();
    const per = albums.map((a, ai) =>
      a.urls.map((u, i) => {
        let id = `${a.group ?? 'other'}|${u}`;
        if (seen.has(id)) id = `${id}#${ai}.${i}`;
        seen.add(id);
        all.set(id, { id, group: a.group ?? 'other', ref: facts?.refByUrl[u] ?? null });
        return id;
      }),
    );
    return { ids: per, tiles: all, order: per.flat().filter((id) => !gone.has(id)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the albums' content; a new array each render is the same grid
  }, [key, facts, gone]);
  const select = usePhotoSelect(order, { enabled: facts !== null });
  // ⚙ › Select photos opened this grid: it starts in select mode, nothing picked yet.
  useEffect(() => {
    if (startOn && facts) select.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the grid opens
  }, []);
  return { facts, select, ids, tiles, gone, setGone: (more) => setGoneSet((g) => new Set([...g, ...more])) };
}

const filedOf = (facts: PortfolioSelectFacts | null): FiledIn => new Map(Object.entries(facts?.filed ?? {}));
const NO_REACH = 'We couldn’t reach Setnayan — nothing changed.';

/** Into <body>, like every sheet the grids open (a risen screen is a transformed layer). */
function OnBody({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  return host ? createPortal(children, host) : null;
}

/**
 * MOVE TO GROUP — the shipped groups (On my page, each service card) in the house dropdown, then one button. The group
 * a photo is already in is a choice too: it simply stays.
 */
function MoveSheet({
  count,
  targets,
  skipped,
  pending,
  onMove,
  onClose,
}: {
  count: number;
  targets: readonly MoveTarget[];
  skipped: string | null;
  pending: boolean;
  onMove: (to: MoveTarget) => void;
  onClose: () => void;
}) {
  const heading = useId();
  const [pick, setPick] = useState<string>(targets[0]?.key ?? '');
  const chosen = targets.find((t) => t.key === pick) ?? null;
  const photos = `${formatCount(count)} ${count === 1 ? 'photo' : 'photos'}`;
  return (
    <OnBody>
      <Sheet open onClose={pending ? () => {} : onClose} labelledById={heading} title={`Move ${photos} to a group`}>
        <div className="px-4 pb-4" data-select-move-sheet="">
          <h2 id={heading} className="sr-only">
            Move {photos} to a group
          </h2>
          {skipped ? (
            <p className="pt-1 text-sn-md text-ink/65" data-select-skipped="">
              {skipped}
            </p>
          ) : null}
          <div className="pt-3">
            <PickMenu label="Group" value={pick} options={targets.map((t) => ({ key: t.key, label: t.label }))} onPick={setPick} dataAttr="data-select-move-to" className="min-h-11 w-full" />
          </div>
          <p className="pt-2 text-sn-base text-ink/70">A service card takes a few photos at most; any that don’t fit stay where they are.</p>
          <div className="flex pt-3">
            <ActionButton
              tone="brand"
              main
              icon={FolderInput}
              label={pending ? 'Moving…' : chosen ? `Move ${photos} to ${chosen.label}` : 'Pick a group'}
              disabled={pending || !chosen}
              onClick={() => chosen && onMove(chosen)}
              className="flex-1"
              data-select-move-save=""
            />
          </div>
        </div>
      </Sheet>
    </OnBody>
  );
}

/** The bar, the two sheets and the toast for one Portfolio grid — drawn only while select mode is on (or a toast shows). */
export function PortfolioSelectLayer({ g }: { g: PortfolioGridSelect }) {
  const { facts, select, tiles } = g;
  const [sheet, setSheet] = useState<PortfolioBulkKey | null>(null);
  const [busy, setBusy] = useState<PortfolioBulkKey | null>(null);
  const [toast, setToast] = useState<SelectToast | null>(null);
  const [, startTransition] = useTransition();
  const inRise = useRiseClose() !== null;
  const say = (t: Omit<SelectToast, 'id'>) => setToast({ ...t, id: Date.now() });
  const filed = filedOf(facts);
  const picked = select.picked.map((id) => tiles.get(id)).filter((t): t is PortfolioTile => Boolean(t));
  const plan = select.on ? portfolioBulkPlan(picked, filed) : null;
  const canOf = (op: PortfolioBulkKey) => plan?.actions.find((a) => a.key === op)?.can ?? [];

  const run = async (op: PortfolioBulkKey, to: MoveTarget | null) => {
    const list = canOf(op);
    setBusy(op);
    let r: { ok: true; picked?: { done: string[]; failed: number } } | { ok: false; error: string };
    if (facts?.lab) {
      // 🧪 /dev lab only — no database: the press answers from the page's own facts.
      await new Promise((res) => setTimeout(res, 400));
      r = { ok: true, picked: { done: list.map((t) => t.id), failed: 0 } };
    } else {
      const fd = new FormData();
      fd.set('field', 'portfolio_select');
      fd.set('op', op);
      fd.set('picks', JSON.stringify(list.map((t) => ({ id: t.id, group: t.group, ref: t.ref }))));
      if (to) fd.set('to', to.key);
      if (facts?.shopId) fd.set(DRAWN_FOR_SHOP, facts.shopId);
      r = await updateVendorProfileField(null, fd).catch(() => ({ ok: false as const, error: NO_REACH }));
    }
    setBusy(null);
    setSheet(null);
    const done = r.ok ? (r.picked?.done ?? []) : [];
    if (!r.ok || done.length === 0) {
      say({
        text: !r.ok ? r.error : op === 'delete' ? 'We couldn’t delete those photos — nothing was deleted.' : 'We couldn’t move those photos — nothing moved.',
        tone: 'bad',
        retry: () => setSheet(op),
      });
      return;
    }
    if (op === 'delete') startTransition(() => {
      g.setGone(done);
    });
    select.done();
    // Delete counts what it meant to take and did not; Move every picked photo it left.
    const kept = (op === 'delete' ? list.length : picked.length) - done.length;
    say({ text: portfolioDoneWords(op, done.length, kept, to?.label ?? null), tone: r.picked?.failed ? 'note' : 'ok' });
  };

  const ICON: Record<PortfolioBulkKey, BarAction['icon']> = { move: FolderInput, delete: Trash2 };
  const actions: BarAction[] = (plan?.actions ?? []).filter((a) => a.key !== 'delete' || facts?.mayDelete !== false).map((a) => ({
    key: a.key,
    label: a.label,
    icon: ICON[a.key],
    can: a.can.length,
    total: a.total,
    busy: busy === a.key,
    onPress: () => !busy && setSheet(a.key),
  }));
  const stays = portfolioStaysLine(picked, filed);

  return (
    <>
      {select.on && plan ? <SelectBar data="portfolio" actions={actions} why={plan.why} away={sheet !== null} over foot={inRise} /> : null}
      {select.on && sheet === 'move' && facts ? (
        <MoveSheet count={canOf('move').length} targets={facts.targets} skipped={stays} pending={busy === 'move'} onMove={(to) => void run('move', to)} onClose={() => setSheet(null)} />
      ) : null}
      {select.on && sheet === 'delete' ? (
        <BulkDeleteSheet
          count={canOf('delete').length}
          stays={portfolioDeleteNotes(picked, filed)}
          title={portfolioDeleteTitle}
          line={portfolioDeleteLine}
          confirm={PORTFOLIO_DELETE_CONFIRM}
          pending={busy === 'delete'}
          onContinue={() => void run('delete', null)}
          onKeep={() => setSheet(null)}
        />
      ) : null}
      <SelectToastHost toast={toast} onGone={() => setToast(null)} />
    </>
  );
}
