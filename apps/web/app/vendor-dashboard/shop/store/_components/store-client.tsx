'use client';

import { useId, useRef, useState, useTransition, type PointerEvent as ReactPointerEvent, type ReactElement, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, CreditCard, GripVertical, MinusCircle, ShieldCheck } from 'lucide-react';
import { ActionButton, type ActionTone } from '@/components/action-button';
import { ThumbRow } from '@/components/thumb-row';
import { SortFace } from '@/components/sort-face';
import { useToast } from '@/app/_components/toast/toast-provider';
import { SupplierThumbRow } from '@/app/vendor-dashboard/_components/supplier-thumb-row';
import { Sheet } from '@/app/_components/sheet';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { PillSelector } from '@/app/_components/pill-selector';
import type { LayoutRow } from '@/lib/supplier-store';
import { storeAction, type StoreActionState } from '../store-actions';
import { TypedRow } from '@/app/_components/form-row';
import { cardInputProblem, splitExpiry, tokenizeMayaCard } from '@/lib/maya-vault';
import { CARD_PRIVACY_WORDS, CARD_WAY_WORDS, HAND_WAY_WORDS, thenWords, type MakerCardRail } from '@/lib/maker-subscription';
import { NOT_THROUGH, notThroughWith } from '@/lib/not-through';

const CARD_NOT_THROUGH = 'Couldn’t reach Setnayan to confirm the card. Check your signal, then reopen this page to see if it went through before trying again.';

/**
 * 🛍 THE STORE'S PRESSES (owner 23 Nov 2026; drawing `supplier_store_graphs_badges_2026-11-23` v12).
 *
 *  · `StoreOp`       — ONE button that runs ONE Store op (Install · Buy · Remove) through `storeAction`, then says
 *                      what happened in a small toast — or the plain reason it failed. Success refreshes the screen; a
 *                      `landTo` address takes the shop to where the thing landed (the Shop, the item marked New).
 *  · `StoreThumb`    — the Store's thumb row: search (an icon until tapped) and, on a shelf, Show & sort behind Sliders.
 *                      It narrows the rows IN PLACE by their words — no request.
 *  · `StoreChips`    — a shelf's chips (the front: All · Widgets · QR designs · Graphs · Badges; Tools: All · For you ·
 *                      each supplier group; Your widgets: each place); they narrow the same rows.
 *  · `StoreInstalledSwitch` — Toolkit v19 frame 1: "Installed" on = only what the shop has installed.
 *  · `ArrangeEdit`   — a Shop row's "Edit": the sheet "Arrange …" (v12 Edit frames) — drag ⋮⋮ to reorder, (−) to take
 *                      one off, Done saves the row in ONE `storeAction` op=layout.
 */

export function StoreOp({
  op,
  fields,
  label,
  icon,
  tone,
  main = false,
  quiet = false,
  landTo,
  data,
}: {
  op: string;
  /** A list value is sent as repeated fields, in order (op=layout's `key`). */
  fields: Readonly<Record<string, string | readonly string[]>>;
  label: string;
  icon: ReactElement;
  tone: ActionTone;
  main?: boolean;
  quiet?: boolean;
  /** Where a success goes (with `added=` so the Shop can mark it New). Absent = stay and refresh. */
  landTo?: string;
  data?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, start] = useTransition();
  const run = () => {
    const fd = new FormData();
    fd.set('op', op);
    for (const [k, v] of Object.entries(fields)) {
      if (typeof v === 'string') fd.set(k, v);
      else for (const x of v) fd.append(k, x);
    }
    start(async () => {
      const res = await storeAction({ status: 'idle' }, fd).catch(notThroughWith<StoreActionState>({ status: 'error', message: NOT_THROUGH }));
      if (res.status === 'error') {
        toast.error(res.message);
        return;
      }
      if (res.status === 'ok') toast.success(res.message);
      // The action revalidated the Shop, the Toolkit, Badges and Analytics; its answer carries the new render.
      if (landTo) router.push(landTo);
    });
  };
  return (
    <ActionButton
      tone={tone}
      main={main}
      quiet={quiet}
      icon={icon}
      label={label}
      waiting={busy}
      disabled={busy}
      onClick={run}
      className="flex-none"
      tour={data}
    />
  );
}

type Show = { key: string; label: string };

/** What narrows the shelf: the search words, the Show pick, the tag chip and the sort — one set, shared by the thumb
 *  row and the chips, so the two never undo each other. */
const view = { words: '', show: 'all', chip: 'all', sort: 'listed', countWord: null as string | null, installed: false };

function renarrow() {
  narrow(view.words, view.show, view.sort, view.countWord, view.chip, view.installed);
}

/** Narrow every `[data-store-row]` under `[data-store-list]` by its words and its `data-store-show` tags. */
function narrow(words: string, show: string, sort: string, countWord: string | null, chip = 'all', installed = false) {
  const needle = words.trim().toLowerCase();
  let shown = 0;
  for (const list of document.querySelectorAll<HTMLElement>('[data-store-list]')) {
    const rows = [...list.querySelectorAll<HTMLElement>('[data-store-row]')];
    const names = rows.map((r) => r.dataset.storeName ?? '').sort();
    // Sort · Name: CSS order inside the rows' own list, so no node moves.
    const box = rows[0]?.parentElement;
    if (box && sort === 'name') {
      box.style.display = 'flex';
      box.style.flexDirection = box.tagName === 'UL' && box.closest('[data-store-shelf]') ? 'row' : 'column';
    }
    let hits = 0;
    for (const r of rows) {
      const tags = (r.dataset.storeShow ?? '').split(' ');
      const hit = (!needle || (r.textContent ?? '').toLowerCase().includes(needle)) && (show === 'all' || tags.includes(show)) && (chip === 'all' || tags.includes(chip)) && (!installed || tags.includes('installed'));
      r.style.display = hit ? '' : 'none';
      r.style.order = sort === 'name' ? String(names.indexOf(r.dataset.storeName ?? '')) : '';
      if (hit) hits += 1;
    }
    const block = list.closest<HTMLElement>('[data-store-block]');
    if (block) block.style.display = hits > 0 ? '' : 'none';
    shown += hits;
  }
  const sub = document.querySelector<HTMLElement>('[data-store-sub]');
  if (sub) {
    sub.dataset.storeSubRest ??= sub.textContent ?? '';
    sub.textContent =
      needle && countWord ? `${shown} ${shown === 1 ? countWord : `${countWord}s`} match “${words.trim()}”.` : (sub.dataset.storeSubRest ?? '');
  }
  const none = document.querySelector<HTMLElement>('[data-store-none]');
  if (none) none.hidden = shown > 0;
}

export function StoreThumb({
  name,
  placeholder,
  shows,
  countWord,
}: {
  name: string;
  placeholder: string;
  /** The Show choices (All first). Absent = search only. */
  shows?: readonly Show[];
  /** "tool" → "2 tools match “song”." */
  countWord?: string;
}) {
  const [words, setWords] = useState('');
  const [show, setShow] = useState('all');
  const [sort, setSort] = useState('listed');
  return (
    <SupplierThumbRow
      name={`store-${name}`}
      label="Toolkit actions"
      row={
        <ThumbRow
          name={`store-${name}`}
          field={{
            placeholder,
            input: {
              onInput: (e) => {
                const v = e.currentTarget.value;
                setWords(v);
                Object.assign(view, { words: v, show, sort, countWord: countWord ?? null });
                renarrow();
              },
              'data-store-find': name,
            },
            onClear: () => {
              setWords('');
              Object.assign(view, { words: '', show, sort, countWord: countWord ?? null });
              renarrow();
            },
          }}
          right={
            shows
              ? [
                  {
                    menu: [
                      ...shows.map((s) => ({ key: `show:${s.key}`, label: s.label, group: 'Show' })),
                      { key: 'sort:listed', label: 'Suggested', group: 'Sort' },
                      { key: 'sort:name', label: 'Name', group: 'Sort' },
                    ],
                    label: 'Show and sort',
                    value: `show:${show}`,
                    onPick: (k: string) => {
                      const [kind, v] = k.split(':') as ['show' | 'sort', string];
                      const nextShow = kind === 'show' ? v : show;
                      const nextSort = kind === 'sort' ? v : sort;
                      setShow(nextShow);
                      setSort(nextSort);
                      Object.assign(view, { words, show: nextShow, sort: nextSort, countWord: countWord ?? null });
                      renarrow();
                    },
                    mark: 'data-store-show-sort',
                    face: <SortFace on={show !== 'all' || sort !== 'listed'} />,
                  },
                ]
              : undefined
          }
        />
      }
    />
  );
}

/** The Tools shelf's tag chips (v12 F6): All · For you · each supplier group. One pick at a time; it narrows in place. */
export function StoreChips({ chips, label = 'Show widgets for' }: { chips: readonly Show[]; label?: string }) {
  const [on, setOn] = useState('all');
  return (
    <div role="group" aria-label={label} className="sn-glide-x -mx-4 mb-1 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-store-chips="">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          aria-pressed={on === c.key}
          onClick={() => {
            setOn(c.key);
            view.chip = c.key;
            renarrow();
          }}
          className={`sn-press inline-flex min-h-11 flex-none items-center rounded-full px-3.5 text-sn-base font-semibold ${
            on === c.key ? 'bg-[color-mix(in_srgb,rgb(var(--color-link))_14%,transparent)] text-[rgb(var(--color-link))]' : 'bg-[color:var(--surface-soft)] text-[color:var(--m-slate-2)]'
          }`}
          data-store-chip={c.key}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}

/** 🧩 THE INSTALLED SWITCH (Toolkit v19, frame 1 "Installed, switched on"): on = only the rows marked `installed`. In
 *  place, no request — the same narrowing as the search and the chips. */
/** `label` is `INSTALLED_WORD`, handed in by the server screen (this file reads no lib values into the bundle). */
export function StoreInstalledSwitch({ label }: { label: string }) {
  const [on, setOn] = useState(false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => {
        const next = !on;
        setOn(next);
        view.installed = next;
        renarrow();
      }}
      className={`${SWITCH_BUTTON} sn-press gap-2 text-sn-base font-semibold text-ink`}
      data-store-installed-switch=""
    >
      <span>{label}</span>
      <SwitchTrack on={on} />
    </button>
  );
}

/** `builtIn` = always installed (Scanner): it can be moved, never taken off — the sheet draws no (−) for it. */
export type ArrangeItem = { key: string; title: string; sub: string; art: ReactNode; paid?: boolean; builtIn?: boolean };

const ARRANGE_TITLE: Readonly<Record<LayoutRow, string>> = { graphs: 'Arrange Analytics', badges: 'Arrange Badges', tools: 'Arrange your widgets', qrs: 'Arrange your QR codes' };

/**
 * A Shop row's "Edit" (v12 Edit frames · owner via the controller 23 Nov: add, remove, reorder). The link opens the
 * sheet "Arrange …": each item with its grip ⋮⋮ (drag with a finger or mouse; arrows on a keyboard), its picture, name and
 * line, and (−) to take it off the page. Done saves the row once (`storeAction` op=layout); nothing is saved before.
 * `keep` = keys in the row that this page does not draw now; a save sends them back after the ones on screen, so
 * arranging never drops what the shop could not see. A paid tool taken off stays owned (the tools sheet says so). A save that fails keeps the sheet open and says why.
 */
export function ArrangeEdit({ row, items, keep = [] }: { row: LayoutRow; items: readonly ArrangeItem[]; keep?: readonly string[] }) {
  const toast = useToast();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState<ArrangeItem[]>(() => [...items]);
  const [off, setOff] = useState<string[]>([]);
  const [dragging, setDragging] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const listRef = useRef<HTMLUListElement>(null);

  const begin = () => {
    setOrder([...items]);
    setOff([]);
    setOpen(true);
  };

  const done = () => {
    if (order.map((i) => i.key).join() === items.map((i) => i.key).join()) {
      setOpen(false);
      return;
    }
    const fd = new FormData();
    fd.set('op', 'layout');
    fd.set('row', row);
    fd.set('intent', order.length < items.length ? 'remove' : 'order');
    for (const i of order) fd.append('key', i.key);
    for (const k of keep) fd.append('key', k);
    for (const k of off) fd.append('off', k);
    start(async () => {
      const res = await storeAction({ status: 'idle' }, fd).catch(notThroughWith<StoreActionState>({ status: 'error', message: NOT_THROUGH }));
      if (res.status === 'error') {
        toast.error(res.message);
        return;
      }
      if (res.status === 'ok') toast.success(res.message);
      setOpen(false);
    });
  };

  const move = (from: number, to: number, list: ArrangeItem[]): ArrangeItem[] => {
    const next = [...list];
    const [g] = next.splice(from, 1);
    next.splice(to, 0, g!);
    return next;
  };

  const onGrip = (e: ReactPointerEvent<HTMLButtonElement>, key: string) => {
    e.preventDefault();
    const grip = e.currentTarget;
    grip.setPointerCapture(e.pointerId);
    setDragging(key);
    let current = order;
    const onMove = (ev: PointerEvent) => {
      const rows = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-arrange-row]') ?? [])];
      const at = rows.findIndex((el) => {
        const r = el.getBoundingClientRect();
        return ev.clientY < r.top + r.height / 2;
      });
      const from = current.findIndex((g) => g.key === key);
      const to = at === -1 ? current.length - 1 : at > from ? at - 1 : at;
      if (from === -1 || to === from) return;
      current = move(from, to, current);
      setOrder(current);
    };
    const up = () => {
      grip.removeEventListener('pointermove', onMove);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      setDragging(null);
    };
    grip.addEventListener('pointermove', onMove);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  };

  const nudge = (key: string, by: -1 | 1) => {
    const from = order.findIndex((g) => g.key === key);
    const to = from + by;
    if (from === -1 || to < 0 || to >= order.length) return;
    setOrder(move(from, to, order));
  };

  return (
    <>
      <button type="button" onClick={begin} className="sn-press inline-flex min-h-11 min-w-11 items-center justify-end text-sn-base font-semibold text-[rgb(var(--color-link))]" data-arrange-edit={row}>
        Edit
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        labelledById={titleId}
        foot={
          <div className="px-4 pb-4 pt-2 [&>*]:w-full">
            {row === 'tools' ? <p className="pb-3 text-sn-base text-[color:var(--m-slate-2)]">A widget you remove stays yours in the Toolkit.</p> : null}
            <ActionButton tone="brand" main icon={<Check aria-hidden strokeWidth={2.2} />} label="Done" waiting={busy} disabled={busy} onClick={done} tour={`arrange-done-${row}`} />
          </div>
        }
      >
        <h2 id={titleId} className="px-4 pb-1 pt-2 text-sn-xl font-semibold text-ink">
          {ARRANGE_TITLE[row]}
        </h2>
        <ul ref={listRef} aria-label={ARRANGE_TITLE[row]} aria-busy={busy} className="px-4" data-arrange={row}>
          {order.map((g) => (
            <li key={g.key} data-arrange-row={g.key} className={`flex min-h-[60px] items-center gap-3 py-1.5 ${dragging === g.key ? 'opacity-60' : ''}`}>
              <button
                type="button"
                aria-label={`Move ${g.title}`}
                className="grid h-11 w-6 flex-none cursor-grab touch-none place-items-center text-[color:var(--m-slate-2)]"
                onPointerDown={(e) => onGrip(e, g.key)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    nudge(g.key, -1);
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    nudge(g.key, 1);
                  }
                }}
                data-arrange-grip=""
              >
                <GripVertical aria-hidden className="h-5 w-5" strokeWidth={1.8} />
              </button>
              <span aria-hidden className="flex-none">
                {g.art}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="text-sn-lg font-semibold leading-tight text-ink">{g.title}</b>
                <span className="mt-0.5 text-sn-md leading-snug text-[color:var(--m-slate-2)]">{g.sub}</span>
              </span>
              {g.builtIn ? null : (
              <ActionButton
                tone="neutral"
                iconOnly
                quiet
                icon={<MinusCircle aria-hidden strokeWidth={1.8} />}
                label={`Take ${g.title} off your Shop`}
                disabled={busy}
                onClick={() => {
                  setOrder(order.filter((x) => x.key !== g.key));
                  if (g.paid) setOff([...off, g.key]);
                }}
                tour={`arrange-remove-${g.key}`}
              />
              )}
            </li>
          ))}
        </ul>
        {order.length === 0 ? <p className="px-4 py-3 text-sn-base text-[color:var(--m-slate-2)]">Nothing on this row. Add one from the Toolkit.</p> : null}
      </Sheet>
    </>
  );
}

/**
 * 🆓 "Keep it" — a maker after its free week (owner 2026-12-01, DECISION_LOG 723109bc; drawing specs
 * prototypes/maker_free_trial_card_on_file_2026-12-01 frame 6). The sheet picks Monthly or Yearly, says how it is paid,
 * then "Continue to pay" runs the shipped buy (op=buy + period → the one pay page). Prices arrive already formatted
 * from the catalog read (`lib/php.ts`); none is typed here. Paying by card (frame 5, renews by itself) joins when the
 * Maya card switch is on — until then GCash or BDO is the one way, paid by hand each period.
 */
/**
 * 💳 The card boxes (frame 5): number, expiry, CVC — the house `TypedRow` (boxed). The values stay in this browser:
 * no `fieldName`, so nothing is posted; `useCardSubmit` hands them straight to Maya.
 */
function CardFields({ value, onChange, problem }: { value: { number: string; expiry: string; cvc: string }; onChange: (v: { number: string; expiry: string; cvc: string }) => void; problem: string | null }) {
  return (
    <div className="sn-frame px-4" data-maker-card-fields="">
      <TypedRow boxed name="Card number" value={value.number} placeholder="1234 5678 9012 3456" maxLength={23} inputMode="numeric" autoComplete="cc-number" onType={(t) => onChange({ ...value, number: t })} onKeep={(t) => onChange({ ...value, number: t })} />
      <TypedRow boxed name="Expiry" value={value.expiry} placeholder="MM / YY" maxLength={9} inputMode="numeric" autoComplete="cc-exp" onType={(t) => onChange({ ...value, expiry: t })} onKeep={(t) => onChange({ ...value, expiry: t })} />
      <TypedRow boxed name="CVC" value={value.cvc} placeholder="123" maxLength={4} inputMode="numeric" autoComplete="cc-csc" onType={(t) => onChange({ ...value, cvc: t })} onKeep={(t) => onChange({ ...value, cvc: t })} note={problem ? <span role="alert">{problem}</span> : null} />
    </div>
  );
}

/**
 * 💳 Tokenise in this browser, straight at Maya (the number never reaches our server), then send ONLY Maya's one-time
 * token to the store action. Returns the plain reason on a refusal; on success the action redirects (3DS) or answers.
 */
function useCardSubmit(rail: MakerCardRail, fields: Readonly<Record<string, string>>) {
  const toast = useToast();
  const [busy, start] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (card: { number: string; expiry: string; cvc: string }) => {
    if (!rail.open) return;
    const { expMonth, expYear } = splitExpiry(card.expiry);
    const input = { number: card.number, expMonth, expYear, cvc: card.cvc.trim() };
    const wrong = cardInputProblem(input);
    setProblem(wrong);
    if (wrong) return;
    start(async () => {
      const tok = await tokenizeMayaCard({ endpoint: rail.endpoint, publicKey: rail.publicKey, card: input }).catch(
        notThroughWith({ ok: false as const, reason: 'Maya did not answer. Try again — nothing was charged.' }),
      );
      if (!tok.ok) {
        setProblem(tok.reason);
        return;
      }
      const fd = new FormData();
      fd.set('op', 'card');
      for (const [k, v] of Object.entries(fields)) fd.set(k, v);
      fd.set('token', tok.paymentTokenId);
      // A card answer that never came back may still have been taken — say so, never "try again" into a second charge.
      const res = await storeAction({ status: 'idle' }, fd).catch(notThroughWith<StoreActionState>({ status: 'error', message: CARD_NOT_THROUGH }));
      if (res.status === 'error') {
        setProblem(res.message);
        return;
      }
      // The action revalidated the maker page; its answer carries the new render (a-save-renders-once).
      if (res.status === 'ok') toast.success(res.message);
    });
  };
  return { busy, problem, submit };
}

const NO_CARD = { number: '', expiry: '', cvc: '' };

/**
 * 🆓→💳 "Keep it" (drawing frames 5 and 6): Monthly or Yearly, then Card (saved through Maya, renews by itself — only
 * while the Vault switch is on) or GCash or BDO (you pay each time, the shipped pay page). The terms are said before the
 * card is saved. Prices arrive formatted from the catalog read; `monthNow` / `yearNow` are the "Today" amounts.
 */
export function MakerKeepIt({
  tool,
  title,
  month,
  year,
  rail = { open: false },
  thenFrom,
  label = 'Keep it',
  quiet = false,
}: {
  tool: string;
  title: string;
  month: string;
  year: string | null;
  /** The card path (closed = only GCash or BDO is offered). */
  rail?: MakerCardRail;
  /** Today's date (ISO) — the day each later period renews on. */
  thenFrom?: string;
  /** The opening press: "Keep it" (frame 4), or "Pay another way" beside Try again (frames 9, 10). */
  label?: string;
  quiet?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [way, setWay] = useState<'card' | 'hand'>(rail.open ? 'card' : 'hand');
  const [card, setCard] = useState(NO_CARD);
  const titleId = useId();
  const picked = period === 'year' && year ? 'year' : 'month';
  const price = picked === 'year' && year ? year : month;
  const amount = price.replace(/\/(month|year)$/, '');
  const byCard = rail.open && way === 'card';
  const pay = useCardSubmit(rail, { act: 'pay', tool, period: picked });
  const options = [
    { key: 'month' as const, label: `Monthly · ${month}` },
    ...(year ? [{ key: 'year' as const, label: `Yearly · ${year}` }] : []),
  ];
  return (
    <>
      <ActionButton tone={quiet ? 'neutral' : 'brand'} main={!quiet} quiet={quiet} icon={<ArrowRight aria-hidden strokeWidth={2} />} label={label} onClick={() => setOpen(true)} className={quiet ? 'flex-none' : 'w-full'} tour="maker-keep-it" />
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        labelledById={titleId}
        foot={
          <div className="px-4 pb-4 pt-2 [&>*]:w-full" data-web-only="">
            {byCard ? (
              <ActionButton tone="brand" main icon={<CreditCard aria-hidden strokeWidth={1.8} />} label={`Pay ${amount}`} waiting={pay.busy} disabled={pay.busy} onClick={() => pay.submit(card)} tour="maker-card-pay" />
            ) : (
              <StoreOp op="buy" fields={{ tool, period: picked }} tone="brand" main icon={<ArrowRight aria-hidden strokeWidth={2} />} label="Continue to pay" data="maker-keep-pay" />
            )}
          </div>
        }
      >
        <div className="grid gap-3 px-4 pb-2 pt-2">
          <h2 id={titleId} className="text-sn-xl font-semibold text-ink">
            Keep your {title}
          </h2>
          {options.length > 1 ? (
            <PillSelector label="How often you pay" value={picked} options={options} onPick={(k) => setPeriod(k)} data="maker-keep-period" />
          ) : (
            <p className="text-sn-base font-semibold text-ink">Monthly · {month}</p>
          )}
          {rail.open ? (
            <div className="grid gap-1">
              <PillSelector
                label="How you pay"
                value={way}
                options={[
                  { key: 'card' as const, label: CARD_WAY_WORDS.title },
                  { key: 'hand' as const, label: HAND_WAY_WORDS.title },
                ]}
                onPick={(k) => setWay(k)}
                data="maker-keep-way"
              />
              <span className="px-1 text-sn-md text-[color:var(--m-slate-2)]" data-maker-keep-way-line="">
                {way === 'card' ? CARD_WAY_WORDS.line : HAND_WAY_WORDS.line}
              </span>
            </div>
          ) : (
            <div className="sn-frame grid gap-1 px-4 py-3" data-maker-keep-way="">
              <b className="text-sn-lg font-semibold text-ink">{HAND_WAY_WORDS.title}</b>
              <span className="text-sn-md text-[color:var(--m-slate-2)]">{HAND_WAY_WORDS.line}</span>
            </div>
          )}
          {byCard ? <CardFields value={card} onChange={setCard} problem={pay.problem} /> : null}
          <dl className="sn-frame grid gap-2 px-4 py-3 text-sn-md" data-maker-keep-sum="">
            {(byCard
              ? [
                  ['Today', amount],
                  ['Then', thenWords(picked, amount, thenFrom ?? new Date().toISOString())],
                  ['Renews', 'Automatically'],
                  ['Cancel', 'Anytime, on this page'],
                ]
              : [
                  ['Pay now', price],
                  ['Opens', 'Once our team confirms it'],
                  [picked === 'year' ? 'Next year' : 'Next month', 'You pay again; we remind you'],
                ]
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-[color:var(--m-slate-2)]">{k}</dt>
                <dd className="text-right font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="flex items-start gap-1.5 text-sn-sm text-[color:var(--m-slate-2)]">
            <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 flex-none" strokeWidth={1.8} />
            {byCard ? CARD_PRIVACY_WORDS : 'Nothing is charged by itself.'}
          </p>
        </div>
      </Sheet>
    </>
  );
}

/** 💳 "Change" / "Use another card" (frames 7, 9): a new card replaces the old on every maker, once Maya verifies it. */
export function MakerCardChange({ tool, rail, label }: { tool: string; rail: MakerCardRail; label: string }) {
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState(NO_CARD);
  const titleId = useId();
  const save = useCardSubmit(rail, { act: 'save', tool });
  if (!rail.open) return null;
  return (
    <>
      <ActionButton tone="neutral" quiet icon={<CreditCard aria-hidden strokeWidth={1.8} />} label={label} onClick={() => setOpen(true)} className="flex-none" tour="maker-card-change" />
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        labelledById={titleId}
        foot={
          <div className="px-4 pb-4 pt-2 [&>*]:w-full" data-web-only="">
            <ActionButton tone="brand" main icon={<Check aria-hidden strokeWidth={2} />} label="Save card" waiting={save.busy} disabled={save.busy} onClick={() => save.submit(card)} tour="maker-card-save" />
          </div>
        }
      >
        <div className="grid gap-3 px-4 pb-2 pt-2">
          <h2 id={titleId} className="text-sn-xl font-semibold text-ink">
            {label}
          </h2>
          <CardFields value={card} onChange={setCard} problem={save.problem} />
          <p className="flex items-start gap-1.5 text-sn-sm text-[color:var(--m-slate-2)]">
            <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 flex-none" strokeWidth={1.8} />
            {CARD_PRIVACY_WORDS}
          </p>
        </div>
      </Sheet>
    </>
  );
}
