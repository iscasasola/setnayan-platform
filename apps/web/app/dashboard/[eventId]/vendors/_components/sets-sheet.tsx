'use client';

/**
 * SETS ▾ — S11 "Your sets" and S12 "Compare sets" of the owner-approved drawing
 * (`prototypes/suppliers_simplest_2026-12-02/`, 3 Dec 2026). The Build tab's
 * saved builds, now called sets, live here, reached from My list's set strip.
 *
 *   Your sets · One ★ per category                         ✕
 *   ★ Set A            5 of 5 categories · ₱…           ✓ Open
 *   ☆ Set B · cheaper  5 of 5 categories · ₱…              ›     press = open it (the shipped Use)
 *   ＋ Save as new set  Keep these ★ and start another      ›     the shipped save-as-new
 *   ⫿ Compare sets     Two sets, side by side              ›     → S12
 *
 * NO NEW READ, NO NEW WRITE. Every figure is `lib/sets.ts` over the page's one
 * `BuildView`; every write is a shipped action, posting what it always posted:
 *   open a set           → `applyBuildToWorking` (never re-opens a booked category), with Undo
 *   Save as new set      → `savePlanBuildNamed` (create)
 *   Rename               → `savePlanBuildNamed` (the same set, its own suppliers, a new name)
 *   Delete               → `deleteBudgetBuild`, with Undo
 * Choosing a set asks nobody and books nothing: it only changes the ★.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useTransition, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronRight, Columns2, Layers, Pencil, Plus, Save, Star, Trash2, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { PeekToast } from '@/app/_components/toast/peek-toast';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { ScheduleSheet, SheetFoot } from '@/app/dashboard/[eventId]/schedule/_components/schedule-sheet';
import { BB_TAB_EVENT } from '@/lib/budget-build';
import { MAX_BUILD_TITLE_LEN, autoBuildTitle } from '@/lib/named-builds';
import { setsOpenOfTab } from '@/lib/suppliers-shell';
import { compareOtherOf, compareSetsOf, setTitleOf, setsListOf, SETS_WORDS, type CompareCell } from '@/lib/sets';
import type { SetBudget } from '@/lib/my-list';
import type { BuildCard, BuildSnapshot, BuildView } from '@/lib/suppliers-build';
import { deleteBudgetBuild, savePlanBuildNamed } from '../build-actions';
import { applyBuildToWorking } from '../build-pick-actions';

type Done = { ok: true } | { ok: false; error: string };

/** The four writes the sets make. On the page they are the shipped server actions. */
export type SetWrites = {
  save: (i: { eventId: string; rawName?: string | null; overwriteBuildId?: string | null; snapshot: BuildSnapshot }) => Promise<Done>;
  remove: (i: { eventId: string; buildId: string }) => Promise<Done>;
  use: (i: { eventId: string; picks: { planGroupId: string; vendorId: string }[]; lockedPlanGroupIds?: string[] }) => Promise<Done>;
};

const SHIPPED_WRITES: SetWrites = { save: savePlanBuildNamed, remove: deleteBudgetBuild, use: applyBuildToWorking };

/** A stand-in for the writes — `/dev/suppliers-lab` only (no session there). `null` everywhere else. */
export const SetWritesStandInCtx = createContext<SetWrites | null>(null);

type Toast = { text: string; tone: 'ok' | 'bad'; undo?: () => void };
type Naming = { kind: 'new' } | { kind: 'rename'; card: BuildCard } | { kind: 'twin'; name: string } | null;

const snapOf = (c: BuildCard): BuildSnapshot => ({ budgetPhp: c.savedBudgetPhp, totalPhp: c.totalPhp, picks: c.picks });

export function SetsControl({ eventId, view, budgetPhp, dateLine, fromVendorIds = [] }: {
  eventId: string;
  view: BuildView;
  /** The event's ONE budget target (`events_host.estimated_budget_centavos`), read by the page; null = none set. */
  budgetPhp: SetBudget;
  /** "Jun 12 · Tagaytay" — S12's line, the page's own date · place words. */
  dateLine: string | null;
  /** The ★ priced at their card's "from" (no quote yet) — S12 says "from ₱…" for them. */
  fromVendorIds?: readonly string[];
}) {
  const writes = useContext(SetWritesStandInCtx) ?? SHIPPED_WRITES;
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [otherId, setOtherId] = useState<string | null>(null);
  const [naming, setNaming] = useState<Naming>(null);
  const [name, setName] = useState('');
  const [toast, setToast] = useState<Toast | null>(null);

  const list = useMemo(() => setsListOf(view), [view]);
  const savedCount = view.cards.filter((c) => c.id !== 'current').length;
  const nextAuto = autoBuildTitle({ build_id: '', label: null, title: null }, savedCount);
  const openRow = list.rows.find((r) => r.open) ?? null;

  const run = useCallback((steps: Array<() => Promise<Done>>, after?: (ok: boolean) => void) => {
    startTransition(async () => {
      let failed: string | null = null;
      for (const step of steps) {
        try {
          const res = await step();
          if (!res.ok) failed = res.error;
        } catch {
          failed = 'That did not save. Try again.';
        }
        if (failed) break;
      }
      if (failed) setToast({ text: failed, tone: 'bad' });
      after?.(failed == null);
    });
  }, []);

  /** Open a set: My list's ★ become that set's (the shipped Use). Nothing is asked or booked. */
  const openSet = (card: BuildCard) => {
    const current = view.cards.find((c) => c.id === 'current');
    const before = current?.apply ?? [];
    const locked = view.lockedGroupIds;
    run([() => writes.use({ eventId, picks: card.apply, lockedPlanGroupIds: locked })], (ok) => {
      if (!ok) return;
      setOpen(false);
      setComparing(false);
      setToast({
        text: `Opened “${card.name}”`,
        tone: 'ok',
        undo: () => run([() => writes.use({ eventId, picks: before, lockedPlanGroupIds: locked })]),
      });
    });
  };

  const startSave = () => {
    // These ★ are already a saved set: saving them again would make a twin, which the save refuses.
    if (openRow?.saved) {
      setNaming({ kind: 'twin', name: openRow.name });
      return;
    }
    setName('');
    setNaming({ kind: 'new' });
  };

  const submitName = () => {
    const typed = name.trim();
    if (naming?.kind === 'new') {
      const shown = typed || nextAuto;
      run([() => writes.save({ eventId, rawName: typed || null, overwriteBuildId: null, snapshot: view.snapshot })], (ok) => {
        if (!ok) return;
        setNaming(null);
        setName('');
        setToast({ text: `Saved “${shown}”`, tone: 'ok' });
      });
      return;
    }
    if (naming?.kind === 'rename') {
      const target = naming.card;
      run([() => writes.save({ eventId, rawName: typed || null, overwriteBuildId: target.id, snapshot: snapOf(target) })], (ok) => {
        if (!ok) return;
        setNaming(null);
        setName('');
        setToast({ text: typed ? `Renamed to “${typed}”` : 'Renamed', tone: 'ok' });
      });
    }
  };

  const remove = (card: BuildCard) => {
    const kept = snapOf(card);
    run([() => writes.remove({ eventId, buildId: card.id })], (ok) => {
      if (!ok) return;
      if (otherId === card.id) setOtherId(null);
      setToast({
        text: `Deleted “${card.name}”`,
        tone: 'ok',
        undo: () => run([() => writes.save({ eventId, rawName: card.title ?? card.name, overwriteBuildId: null, snapshot: kept })]),
      });
    });
  };

  // The old "Compare builds" door still lands: `?tab=compare` on arrival, or the bus asking for `compare`,
  // opens Compare sets (or Your sets, while there is only one set to look at).
  const canCompareNow = list.rows.length >= 2;
  useEffect(() => {
    const openCompare = () => {
      setOpen(true);
      setComparing(canCompareNow);
    };
    if (setsOpenOfTab(new URLSearchParams(window.location.search).get('tab')) === 'compare') openCompare();
    const onTab = (e: Event) => {
      if (setsOpenOfTab((e as CustomEvent<string>).detail) === 'compare') openCompare();
    };
    window.addEventListener(BB_TAB_EVENT, onTab);
    return () => window.removeEventListener(BB_TAB_EVENT, onTab);
    // Once on arrival; the bus is heard for the life of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const other = compareOtherOf(list, otherId);
  const aRow = openRow;
  const bRow = list.rows.find((r) => r.id === other) ?? null;
  const fromIds = useMemo(() => new Set(fromVendorIds), [fromVendorIds]);
  const cmp = aRow && bRow ? compareSetsOf(aRow.card, bRow.card, budgetPhp, fromIds) : null;
  const canCompare = canCompareNow;

  return (
    <>
      <ActionButton
        tone="neutral"
        icon={Layers}
        label="Sets"
        name="Sets — your saved sets, save one, compare two"
        data-set-sets=""
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />

      {/* ── S11 · Your sets ───────────────────────────────────────────── */}
      <ScheduleSheet
        open={open && !comparing && naming == null}
        onClose={() => setOpen(false)}
        id="sets-h"
        title={SETS_WORDS.title}
        aside={SETS_WORDS.line}
        data="sets"
        foot={null}
      >
        <ul data-sets-list="" className="-mx-1">
          {!list.measured ? (
            <li className="px-1 py-3 text-sn-sm text-ink/70" data-sets-unread="">{SETS_WORDS.unreadBuilds}</li>
          ) : null}
          {list.rows.map((r) => {
            const row = (
              <button
                type="button"
                data-set-row={r.id}
                data-set-open={r.open ? 'yes' : 'no'}
                disabled={pending || r.open || !r.saved}
                onClick={() => openSet(r.card)}
                className="flex min-h-14 w-full items-center gap-3 px-1 py-2 text-left disabled:cursor-default"
              >
                <Star className={`h-5 w-5 shrink-0 ${r.open ? 'fill-current text-terracotta' : 'text-ink/40'}`} strokeWidth={2} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sn-base font-semibold text-ink">{setTitleOf(r)}</span>
                  <span className="block text-sn-sm text-ink/70">{r.line}</span>
                </span>
                {r.open ? (
                  <span className="flex shrink-0 items-center gap-1 text-sn-sm font-semibold text-success-700">
                    <Check className="h-4 w-4" aria-hidden /> {SETS_WORDS.open}
                  </span>
                ) : (
                  <ChevronRight className="h-5 w-5 shrink-0 text-ink/40" aria-hidden />
                )}
              </button>
            );
            // Owner 2026-11-03: every list row deletes by its swipe, with Undo — a saved set too. The unsaved row has
            // nothing to delete, so it does not swipe.
            return r.saved ? (
              <SwipeToDelete
                key={r.id}
                as="li"
                label={`Delete ${r.name}`}
                radiusClass="rounded-none"
                className="border-b border-ink/10"
                busy={pending}
                onDelete={(close) => {
                  close();
                  remove(r.card);
                }}
              >
                {row}
              </SwipeToDelete>
            ) : (
              <li key={r.id} className="border-b border-ink/10">
                {row}
              </li>
            );
          })}
          <li className="border-b border-ink/10">
            <button
              type="button"
              data-sets-save=""
              disabled={pending || view.counts.filled === 0}
              onClick={startSave}
              className="flex min-h-14 w-full items-center gap-3 px-1 py-2 text-left disabled:opacity-50"
            >
              <Plus className="h-5 w-5 shrink-0 text-ink" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sn-base font-semibold text-ink">{SETS_WORDS.saveNew}</span>
                <span className="block text-sn-sm text-ink/70">{SETS_WORDS.saveNewLine}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-ink/40" aria-hidden />
            </button>
          </li>
          <li>
            <button
              type="button"
              data-sets-compare=""
              disabled={!canCompare}
              onClick={() => setComparing(true)}
              className="flex min-h-14 w-full items-center gap-3 px-1 py-2 text-left disabled:opacity-50"
            >
              <Columns2 className="h-5 w-5 shrink-0 text-ink" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sn-base font-semibold text-ink">{SETS_WORDS.compare}</span>
                <span className="block text-sn-sm text-ink/70">{SETS_WORDS.compareLine}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-ink/40" aria-hidden />
            </button>
          </li>
        </ul>
      </ScheduleSheet>

      {/* ── Save as new set · Rename ─────────────────────────────────── */}
      <ScheduleSheet
        open={naming != null}
        onClose={() => {
          setNaming(null);
          setName('');
        }}
        id="sets-name-h"
        title={naming?.kind === 'rename' ? 'Rename this set' : naming?.kind === 'twin' ? 'Already saved' : SETS_WORDS.saveNew}
        aside={
          naming?.kind === 'rename'
            ? `A new name for “${naming.card.name}”. Its suppliers stay as they are.`
            : naming?.kind === 'new'
              ? SETS_WORDS.saveNewLine
              : undefined
        }
        data="sets-name"
        foot={null}
      >
        {naming?.kind === 'twin' ? (
          <div data-sets-twin="">
            <p className="text-sn-sm text-ink/70">These ★ are “{naming.name}”. Change a ★, then save it as a new set.</p>
            <SheetFoot>
              <span aria-hidden />
              <ActionButton tone="brand" main icon={Check} label="OK" onClick={() => setNaming(null)} />
            </SheetFoot>
          </div>
        ) : naming ? (
          <form
            data-sets-name=""
            onSubmit={(e) => {
              e.preventDefault();
              submitName();
            }}
          >
            <FormRows>
              <TypedRow
                boxed
                name={naming.kind === 'rename' ? 'Name' : 'Name (optional)'}
                value={name}
                empty={naming.kind === 'rename' ? naming.card.name : nextAuto}
                placeholder={naming.kind === 'rename' ? naming.card.name : nextAuto}
                maxLength={MAX_BUILD_TITLE_LEN}
                autoComplete="off"
                onType={setName}
                onKeep={(t) => setName(t)}
                data="set-name"
              />
            </FormRows>
            <SheetFoot>
              <ActionButton tone="neutral" icon={X} label="Cancel" onClick={() => setNaming(null)} />
              <ActionButton tone="brand" main icon={Save} label={naming.kind === 'rename' ? 'Rename' : 'Save set'} type="submit" disabled={pending} />
            </SheetFoot>
          </form>
        ) : null}
      </ScheduleSheet>

      {/* ── S12 · Compare sets ───────────────────────────────────────── */}
      {comparing && aRow && bRow && cmp ? (
        <RiseScreen
          title={SETS_WORDS.compare}
          line={dateLine ?? undefined}
          onClose={() => setComparing(false)}
          busy={pending}
          data="sets-compare"
          actions={
            <PickMenu
              label="More"
              value=""
              buttonText="More"
              options={[
                ...(aRow.saved ? [{ key: `rename:${aRow.id}`, label: `Rename “${aRow.name}”`, icon: <Pencil className="h-4 w-4" aria-hidden /> }] : []),
                ...(bRow.saved ? [{ key: `rename:${bRow.id}`, label: `Rename “${bRow.name}”`, icon: <Pencil className="h-4 w-4" aria-hidden /> }] : []),
                ...(aRow.saved ? [{ key: `delete:${aRow.id}`, label: `Delete “${aRow.name}”`, icon: <Trash2 className="h-4 w-4" aria-hidden /> }] : []),
                ...(bRow.saved ? [{ key: `delete:${bRow.id}`, label: `Delete “${bRow.name}”`, icon: <Trash2 className="h-4 w-4" aria-hidden /> }] : []),
              ]}
              onPick={(key) => {
                const [verb, id] = key.split(':');
                const row = list.rows.find((r) => r.id === id);
                if (!row) return;
                if (verb === 'rename') {
                  setName(row.card.title ?? '');
                  setNaming({ kind: 'rename', card: row.card });
                } else if (verb === 'delete') remove(row.card);
              }}
              dataAttr="data-sets-more"
            />
          }
          thumb={
            <div className="grid grid-cols-2 gap-2 [&>*]:w-full" data-sets-compare-buttons="">
              <ActionButton tone="neutral" icon={Check} label={`${SETS_WORDS.keep} ${aRow.name}`} onClick={() => setComparing(false)} />
              <ActionButton
                tone="brand"
                main
                icon={Star}
                label={`${SETS_WORDS.use} ${bRow.name}`}
                disabled={pending || !bRow.saved}
                onClick={() => openSet(bRow.card)}
              />
            </div>
          }
        >
          <div className="px-4 pb-6 pt-3" data-sets-compare-table="">
            <div className="grid grid-cols-[6.25rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 text-sn-sm">
              <span aria-hidden />
              <div className="pb-2">
                <b className="block text-sn-base text-ink">{setTitleOf(aRow)}</b>
                <span className="mt-1 inline-block rounded-full bg-ink/[0.06] px-2 text-sn-xs text-ink/70">{SETS_WORDS.openNow}</span>
              </div>
              <div className="pb-2">
                {list.rows.length > 2 ? (
                  <PickMenu
                    label="Compare with"
                    value={bRow.id}
                    buttonText={setTitleOf(bRow)}
                    options={list.rows.filter((r) => r.id !== aRow.id).map((r) => ({ key: r.id, label: setTitleOf(r) }))}
                    onPick={setOtherId}
                    dataAttr="data-sets-other"
                  />
                ) : (
                  <b className="block text-sn-base text-ink">{setTitleOf(bRow)}</b>
                )}
              </div>
              <CompareRow label="Booked" a={cmp.booked.a} b={cmp.booked.b} />
              {cmp.rows.map((r) => (
                <CompareRow key={r.label} label={r.label} a={<Cell c={r.a} />} b={<Cell c={r.b} />} />
              ))}
              <CompareRow
                label="Total"
                a={<Total words={cmp.total.a} estimate={cmp.total.estimate.a} />}
                b={<Total words={cmp.total.b} estimate={cmp.total.estimate.b} />}
              />
              <CompareRow
                label="Budget"
                a={<span data-sets-budget={cmp.budget.a.kind}>{cmp.budget.a.words}</span>}
                b={<span data-sets-budget={cmp.budget.b.kind}>{cmp.budget.b.words}</span>}
              />
            </div>
          </div>
        </RiseScreen>
      ) : null}

      {toast && typeof document !== 'undefined'
        ? createPortal(
            <PeekToast
              key={toast.text}
              tone={toast.tone}
              data="sets"
              onGone={() => setToast(null)}
              action={
                toast.undo
                  ? {
                      label: 'Undo',
                      onPress: () => {
                        const undo = toast.undo!;
                        setToast(null);
                        undo();
                      },
                    }
                  : undefined
              }
            >
              {toast.text}
            </PeekToast>,
            document.body,
          )
        : null}
    </>
  );
}

function CompareRow({ label, a, b }: { label: string; a: ReactNode; b: ReactNode }) {
  return (
    <>
      <span className="border-t border-ink/10 py-2 text-ink/70">{label}</span>
      <div className="min-w-0 border-t border-ink/10 py-2 text-ink">{a}</div>
      <div className="min-w-0 border-t border-ink/10 py-2 text-ink">{b}</div>
    </>
  );
}

function Cell({ c }: { c: CompareCell }) {
  if (c.who == null) return <span className="text-ink/60">{SETS_WORDS.noStar}</span>;
  return (
    <>
      <span className="block break-words">{c.who}</span>
      {c.money ? <span className="block tabular-nums text-ink/70">{c.money}</span> : null}
    </>
  );
}

function Total({ words, estimate }: { words: string; estimate: boolean }) {
  return (
    <>
      <b className="block tabular-nums">{words}</b>
      {estimate ? <span className="block text-ink/70">{SETS_WORDS.estimate}</span> : null}
    </>
  );
}
