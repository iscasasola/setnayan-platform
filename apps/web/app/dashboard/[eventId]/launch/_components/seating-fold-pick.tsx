'use client';

import { useContext, useEffect, useState } from 'react';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { ChevronDown } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { ToastContext } from '@/app/_components/toast/toast-provider';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import { makerSave } from '@/lib/maker-refresh';
import { SEATING_FOLDS, SEATING_FOLD_WORDS, parseSeatingFold, type SeatingFold } from '@/lib/print-seating-pack-words';
import type { SlideFold } from './prints-view-store';

/**
 * 🏕 FOLD ▾ ON THE SEATING PACK (owner 5 Dec 2026, DECISION_LOG "TABLE PRINTS STAND (TENT FOLD) · VIP TABLES PRINT PREMIUM";
 * drawing `prototypes/table_prints_tent_vip_2026-12-05/` "Fold ▾ Dropdown (PickMenu)"): Flat · Tent, the house dropdown. A pick
 * shows at once, is kept for the event (`POST /api/hub-print/seating-fold` → `print_details.seating_fold`) and the page is asked
 * again, so the picture, the count line and every Download carry the new fold. A refused save is put back and said, with Try again.
 */
export function SeatingFoldPick({ fold, className, labelled = true }: { fold: SlideFold; className: string; labelled?: boolean }) {
  const router = useContext(AppRouterContext);
  const toast = useContext(ToastContext);
  const [shown, setShown] = useState<SeatingFold>(fold.value);
  useEffect(() => setShown(fold.value), [fold.value]);
  const save = async (next: SeatingFold) => {
    const was = shown;
    setShown(next);
    const fd = new FormData();
    fd.set('event_id', fold.eventId);
    fd.set('fold', next);
    const send = () =>
      fetch('/api/hub-print/seating-fold', { method: 'POST', body: fd, credentials: 'same-origin', headers: { accept: 'application/json' } })
        .then((r) => ({ ok: r.ok }))
        .catch(() => ({ ok: false }));
    // one-render: keep (batched) — the fold goes through `lib/maker-refresh.ts` like every Maker save: ONE refresh after the last save in flight, only when this one was kept, so the picture and every Download carry the new fold.
    const { ok } = await makerSave(send, () => router?.refresh()).catch(() => ({ ok: false }));
    if (!ok) {
      setShown(was);
      toast?.error('Your fold could not be saved. Try again.');
    }
  };
  return (
    <PickMenu
      label="Fold"
      value={shown}
      options={SEATING_FOLDS.map((k) => ({ key: k, label: SEATING_FOLD_WORDS[k].label, hint: SEATING_FOLD_WORDS[k].line }))}
      onPick={(k) => {
        const next = parseSeatingFold(k);
        if (next !== shown) void save(next);
      }}
      dataAttr="data-prints-fold"
      className={className}
      trigger={
        <>
          {labelled ? <span className="font-medium text-ink/55">Fold</span> : null}
          <span className="min-w-0 truncate">{SEATING_FOLD_WORDS[shown].label}</span>
          <ChevronDown aria-hidden className="h-3.5 w-3.5 shrink-0 text-sn-accent" strokeWidth={2.6} />
        </>
      }
    />
  );
}

/**
 * 👑 THE VIP LINE (drawing "VIP tables · VIP 1 · VIP 2 · Couple print in the premium style ⓘ"): which tables print premium, read
 * from the seat plan's own Kind — the ⓘ says the rule in the drawing's words. Unread: said; none: said.
 */
export function VipTablesLine({ fold }: { fold: SlideFold }) {
  const vip = fold.vipTables;
  const line = vip === null ? 'Couldn’t read your tables' : vip.length === 0 ? 'No VIP tables yet' : `${vip.join(' · ')} print in the premium style`;
  return (
    <div data-prints-vip-line="" className="flex w-full max-w-full items-center justify-between gap-2 text-left">
      <span className="flex min-w-0 flex-col">
        <span className="text-sn-13 font-semibold text-ink">VIP tables</span>
        <small className="text-sn-12 text-ink/65">{line}</small>
      </span>
      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center">
        <InfoTip label="VIP tables" labelClassName="sr-only" ariaLabel="About VIP tables">
          <b className="block font-semibold text-ink">Which tables print premium</b>
          The style follows each table’s Kind in Seat plan: VIP prints premium, Regular, Elders and Spare print regular. A guest’s
          place card follows their table, and VIP cards print on their own sheets.
        </InfoTip>
      </span>
    </div>
  );
}
