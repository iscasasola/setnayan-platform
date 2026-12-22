'use client';

/**
 * 💍 The Ring Maker's small shared pieces — a section, a slider and the typed-in size — used by the designer and its
 * size screens (RING_MAKER_PLAN_2026-12-12 §4, §6). Kept apart so the size screens load only when opened.
 */
import { useState } from 'react';
import { AlertCircle, ArrowLeft, Check, X } from 'lucide-react';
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
