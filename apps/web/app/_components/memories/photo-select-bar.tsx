'use client';

/**
 * photo-select-bar.tsx — ✋ THE PIECES SELECT MODE DRAWS, the same on the event Memories grid, the Library wall and the
 * supplier Portfolio (owner 3 Dec 2026, "Approve all" on `prototypes/long_press_select_2026-12-03/`):
 *
 *   · `SelectRow`   the page's top row, swapped in place: "N selected" and Cancel (Quick 200, opacity).
 *   · `SelectBar`   the thumb row's glass seat, above the bottom nav: one line saying why some are left alone, then the
 *                   screen's buttons — icon + word, 58 px tall, none filled — each with how many it really changes
 *                   ("6 of 8"). It rises as the search row leaves (Move 320).
 *   · `PickMarks`   on a tile: the accent tick (picked) and the hold ring (filling over the half-second hold; under
 *                   reduced motion it does not animate).
 *
 * The machine behind them is ONE hook, `use-photo-select.ts`. Colours and radii are the house tokens only.
 */
import { useEffect, useState, type ComponentType, type CSSProperties, type ReactNode, type SVGProps } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PeekToast, type PeekToastAction, type PeekToastTone } from '@/app/_components/toast/peek-toast';
import { countWords, PHOTO_HOLD_MS } from '@/lib/photo-select';
import { formatCount } from '@/lib/format-number';
import { fetchFilesForSave, shareOrZipFiles, type SaveManyResult } from '@/lib/save-to-device';
import { shareExtension } from '@/lib/memories-viewer';

type Icon = ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number | string }>;

/** The top row in select mode: "8 selected" · Cancel. One word is enough — an action ends select mode by itself. */
export function SelectRow({ count, onCancel, data = 'memories' }: { count: number; onCancel: () => void; data?: string }) {
  return (
    <div className="sn-pick-row flex min-h-[48px] items-center gap-2 pb-2.5" data-select-row={data} data-first-row="">
      <b className="min-w-0 flex-1 truncate text-sn-xl font-bold text-ink" aria-live="polite" data-select-count="">
        {formatCount(count)} selected
      </b>
      <ActionButton tone="neutral" icon={X} label="Cancel" onClick={onCancel} />
    </div>
  );
}

export type BarAction = {
  key: string;
  label: string;
  icon: Icon;
  /** How many of the picked photos it will really change. */
  can: number;
  total: number;
  onPress: () => void;
  /** Running — the button says so and takes no second press. */
  busy?: boolean;
};

/** Drawn into <body> so `position: fixed` is the screen (the event layout's `<main>` captures it — see the gallery). */
function OnBody({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  return host ? createPortal(children, host) : null;
}

/**
 * The bar, in the thumb row's seat. `away` slides it out while a sheet owns the thumb zone. `over` = the grid lives on
 * the pop layer (the Portfolio's opened album and risen groups, `--sn-z-pop`), so the bar rides one step above it, still
 * under every Sheet (`--sn-z-modal`); `foot` = that layer covers the bottom nav (a full-screen rise), so the bar sits at
 * the screen's foot instead of over the nav.
 */
export function SelectBar({
  actions,
  why,
  away = false,
  data = 'memories',
  over = false,
  foot = false,
}: {
  actions: BarAction[];
  why: string | null;
  away?: boolean;
  data?: string;
  over?: boolean;
  foot?: boolean;
}) {
  const [up, setUp] = useState(false);
  useEffect(() => {
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setUp(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, []);
  const shown = up && !away;
  return (
    <OnBody>
      <div
        data-select-bar={data}
        data-on={shown ? 'true' : 'false'}
        inert={!shown}
        style={over ? { zIndex: 'calc(var(--sn-z-pop) + 1)' } : undefined}
        className={`sn-pick-bar pointer-events-none fixed inset-x-0 ${foot ? 'bottom-[env(safe-area-inset-bottom,0px)]' : 'bottom-[var(--sn-ride-h,var(--sn-bottomdock-h,64px))]'} z-sn-thumb pl-[max(0.75rem,var(--sn-safe-l))] pr-[max(0.75rem,var(--sn-safe-r))] py-2 tab:bottom-7 tab:left-auto tab:right-[max(1.75rem,var(--sn-safe-r))] tab:w-[min(470px,calc(100vw-128px))] tab:px-0 ${
          shown ? 'translate-y-0' : 'translate-y-[calc(100%_+_32px)]'
        }`}
      >
        <div className="sn-glass-row pointer-events-auto rounded-2xl px-2 pb-1.5 pt-2">
          {why ? (
            <p className="mx-1 mb-1.5 text-center text-sn-sm text-ink/75" data-select-why="">
              {why}
            </p>
          ) : null}
          <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))` }} role="toolbar" aria-label="Selected photos">
            {actions.map((a) => {
              const Ico = a.icon;
              const dead = a.can === 0 || Boolean(a.busy);
              return (
                <button
                  key={a.key}
                  type="button"
                  disabled={dead}
                  onClick={a.onPress}
                  aria-label={`${a.label} — ${countWords(a.can, a.total)}`}
                  data-select-action={a.key}
                  className="sn-press flex min-h-[58px] flex-col items-center justify-center gap-px rounded-lg text-ink disabled:opacity-40"
                >
                  <Ico aria-hidden className="h-5 w-5" strokeWidth={1.9} />
                  <b className="text-sn-sm font-semibold">{a.busy ? `${a.label}…` : a.label}</b>
                  <small className="text-sn-xs text-ink/65 tabular-nums">{countWords(a.can, a.total)}</small>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </OnBody>
  );
}

/**
 * On a tile: the hold ring while a finger rests (it fills over the hold — two halves turning, transform only), the
 * accent tick once picked. `dense` = the 5-/7-across grid, where the marks are smaller.
 */
export function PickMarks({ picked, holding, dense = false }: { picked: boolean; holding: boolean; dense?: boolean }) {
  if (picked) {
    return (
      <span aria-hidden data-pick-tick="" className={`sn-pick-tick absolute grid place-items-center rounded-full border-2 border-raised bg-sn-accent text-sn-on-accent ${dense ? 'bottom-[3px] left-[3px] h-[22px] w-[22px]' : 'bottom-[5px] left-[5px] h-[26px] w-[26px]'}`}>
        <Check className={dense ? 'h-3 w-3' : 'h-3.5 w-3.5'} strokeWidth={3} />
      </span>
    );
  }
  if (holding) {
    return (
      <span aria-hidden data-pick-ring="" className={`sn-pick-ring absolute ${dense ? 'bottom-[3px] left-[3px]' : 'bottom-[5px] left-[5px]'}`} style={{ ['--sn-hold' as string]: `${PHOTO_HOLD_MS}ms` } as CSSProperties}>
        <span className="sn-pick-ring-r">
          <i />
        </span>
        <span className="sn-pick-ring-l">
          <i />
        </span>
      </span>
    );
  }
  return null;
}

/** What an action said when it finished — counted, never pretended (a failure says so and offers a retry). */
export type SelectToast = { id: number; text: string; tone: PeekToastTone; action?: PeekToastAction; retry?: () => void };

/** The one toast select mode raises, drawn into <body> over the bar. */
export function SelectToastHost({ toast, onGone }: { toast: SelectToast | null; onGone: () => void }) {
  if (!toast) return null;
  return (
    <OnBody>
      <PeekToast key={toast.id} tone={toast.tone} data="select" action={toast.action} onRetry={toast.retry} onGone={onGone}>
        {toast.text}
      </PeekToast>
    </OnBody>
  );
}

/** The toast's words for a Save of many (answer 1): the share sheet or one zip, of the ORIGINAL files. */
export function saveManyWords(result: SaveManyResult, saved: number, missed: number): { text: string; tone: PeekToastTone } {
  const lost = missed ? ` · ${formatCount(missed)} couldn’t be fetched` : '';
  switch (result) {
    case 'shared':
      return { text: `${formatCount(saved)} ready to save${lost}`, tone: missed ? 'note' : 'ok' };
    case 'zipped':
      return { text: `${formatCount(saved)} saved in one zip${lost}`, tone: missed ? 'note' : 'ok' };
    case 'dismissed':
      return { text: 'Nothing saved', tone: 'note' };
    case 'expired':
      return { text: `${formatCount(saved)} ready — tap Save again to open the share sheet`, tone: 'note' };
    case 'too-large':
      return { text: 'Too many to fit in one zip — pick fewer and save again', tone: 'bad' };
    default:
      return { text: 'We couldn’t save these just now', tone: 'bad' };
  }
}

/**
 * SAVE MANY (answer 1): fetch every ORIGINAL (`saveUrl` / `downloadUrl` via the share source — never a screen copy),
 * then ONE share sheet on a phone, ONE zip on a computer. Hands back the fetched files so an expired tap is retried
 * with them in hand.
 */
export async function saveManyOriginals(
  sources: readonly { url: string; baseName: string }[],
  zipName: string,
  had: readonly File[] | null = null,
): Promise<{ result: SaveManyResult; files: File[]; missed: number }> {
  const got = had ? { files: [...had], missed: 0 } : await fetchFilesForSave(sources, (base, type) => `${base}.${shareExtension(type)}`);
  if (got.files.length === 0) return { result: 'failed', files: [], missed: got.missed };
  const result = await shareOrZipFiles(got.files, zipName);
  return { result, files: got.files, missed: got.missed };
}
