'use client';

/**
 * 💍 The Ring Maker's small shared pieces — a section, a slider and the typed-in size — used by the designer and its
 * size screens (RING_MAKER_PLAN_2026-12-12 §4, §6). Kept apart so the size screens load only when opened.
 */
import { useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Plus, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RING_SIZE_MM, f1 } from '@/lib/ring-config';
import base from '../cake-maker/cake-designer.module.css';
import css from './ring-designer.module.css';

export function Sec({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className={base.sec}>
      <h3 className={base.lab}>
        {title} {hint ? <span className={base.hint}>{hint}</span> : null}
      </h3>
      {children}
    </section>
  );
}

export function Range({ id, label, value, min, max, step, out, onChange }: { id: string; label: string; value: number; min: number; max: number; step: number; out: string; onChange: (v: number) => void }) {
  return (
    <div className={css.range}>
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{out}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

/** The size as typed: round the inside, or across it. `title` names the way it was found. */
export function MeasuredSize({ start, onUse, onBack, title = 'Your jeweller measured it', id = 'ring-circ' }: { start: number; onUse: (mm: number) => void; onBack: () => void; title?: string; id?: string }) {
  const [mm, setMm] = useState(start);
  const clamp = (v: number) => Math.round(Math.min(RING_SIZE_MM.max, Math.max(RING_SIZE_MM.min, v)) * 10) / 10;
  return (
    <Sec title={title}>
      <div className={css.row}>
        <label className={base.sub} htmlFor={id}>
          Round the inside (mm)
        </label>
        <input id={id} className={css.num} type="number" inputMode="decimal" min={RING_SIZE_MM.min} max={RING_SIZE_MM.max} step={0.1} value={f1(mm)} onChange={(e) => setMm(Number(e.target.value) || start)} />
      </div>
      <div className={css.row}>
        <label className={base.sub} htmlFor={`${id}-dia`}>
          or across the inside (mm)
        </label>
        <input
          id={`${id}-dia`}
          className={css.num}
          type="number"
          inputMode="decimal"
          min={f1(RING_SIZE_MM.min / Math.PI)}
          max={f1(RING_SIZE_MM.max / Math.PI)}
          step={0.1}
          value={f1(mm / Math.PI)}
          onChange={(e) => setMm((Number(e.target.value) || start / Math.PI) * Math.PI)}
        />
      </div>
      <div className={css.row}>
        <ActionButton tone="brand" main icon={Check} label="Use this size" onClick={() => onUse(clamp(mm))} data-ring-size-use="" />
        <ActionButton tone="neutral" icon={ArrowLeft} label="Back" onClick={onBack} />
      </div>
    </Sec>
  );
}

export function CheckLines({ checks }: { checks: { blocks: string[]; warns: string[]; oks: string[] } }) {
  const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
  return (
    <ul className={css.lines} data-ring-checks="">
      {checks.blocks.map((t) => (
        <li key={`b${t}`} className={css.bad} data-ring-check="block">
          <X aria-hidden className="h-4 w-4" />
          <span>{cap(t)}</span>
        </li>
      ))}
      {checks.warns.map((t) => (
        <li key={`w${t}`} className={css.warnLine} data-ring-check="warn">
          <AlertCircle aria-hidden className="h-4 w-4" />
          <span>{cap(t)}</span>
        </li>
      ))}
      {checks.oks.map((t) => (
        <li key={`o${t}`} className={css.ok} data-ring-check="ok">
          <Check aria-hidden className="h-4 w-4" />
          <span>{cap(t)}</span>
        </li>
      ))}
    </ul>
  );
}


export function Row({ label, words }: { label: string; words: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{words}</dd>
    </>
  );
}


export function Pills<T extends string, O extends { id: T; label: string }>({ label, list, value, onPick }: { label: string; list: readonly O[]; value: T; onPick: (id: T) => void }) {
  return (
    <div className={base.pills} role="radiogroup" aria-label={label}>
      {list.map((x) => (
        <button key={x.id} type="button" role="radio" aria-checked={x.id === value} className={base.pill} onClick={() => onPick(x.id)}>
          <b>{x.label}</b>
        </button>
      ))}
    </div>
  );
}

/**
 * 💎 SEND TOGETHER AS A SET (Jewellery Maker V2 — owner 22 Dec 2026, "keep building the next versions of the makers").
 * Offered on Send when the jeweller makes more than one piece: tick the pieces to send with this one, and the last button
 * sends them all as ONE "Jewellery set" message. Nothing ticked = this piece alone, as before.
 * V2.1: ANY piece the jeweller makes can join, not only one opened before — a piece not designed yet joins with the
 * maker's starting design (fitted to what the shop offers), and says so with an Open button to change it.
 */
export type JewelSetSend = {
  /** The other pieces the jeweller makes. `designed`: the couple has it here; `added`: it joined with the starting design. */
  others: { kind: string; label: string; designed: boolean; added: boolean }[];
  picked: string[];
  toggle: (kind: string) => void;
  /** Opens a piece to change it (its draft is kept, and stays in the set). */
  open: (kind: string) => void;
  /** Sends this piece with the picked ones. */
  send: (current: unknown) => Promise<{ ok: true } | { ok: false; message: string }>;
};

export function SetPicker({ set }: { set: JewelSetSend }) {
  const fresh = set.others.filter((o) => o.added && set.picked.includes(o.kind));
  return (
    <Sec title="Send together as a set" hint="Optional">
      <div className={base.pills} role="group" aria-label="Send with this piece" data-ring-set-pick="">
        {set.others.map((o) => {
          const on = set.picked.includes(o.kind);
          return (
            <button key={o.kind} type="button" role="checkbox" aria-checked={on} className={base.chipBtn} onClick={() => set.toggle(o.kind)} data-ring-set-kind={o.kind} data-ring-set-new={o.designed ? undefined : ''}>
              {on ? <Check aria-hidden className="mr-1 inline h-3.5 w-3.5" /> : o.designed ? null : <Plus aria-hidden className="mr-1 inline h-3.5 w-3.5" />}
              {o.designed ? `Your ${o.label.toLowerCase()}` : on ? o.label : `Add ${o.label.toLowerCase()}`}
            </button>
          );
        })}
      </div>
      {fresh.map((o) => (
        <div key={o.kind} className="flex flex-wrap items-center gap-2" data-ring-set-added={o.kind}>
          <p className={`${base.note} min-w-0 flex-1`}>{o.label}: our starting design, made from what your jeweller offers. Open it to make it yours.</p>
          <ActionButton tone="neutral" quiet icon={ArrowRight} label={`Open ${o.label.toLowerCase()}`} onClick={() => set.open(o.kind)} data-ring-set-open={o.kind} />
        </div>
      ))}
      <p className={base.note}>Your jeweller gets one message with every piece, and quotes the set together.</p>
    </Sec>
  );
}
