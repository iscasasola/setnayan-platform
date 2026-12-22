'use client';

/**
 * 👟 YOUR FEET — the Size step's second half (specs SHOE_MAKER_PLAN_2026-12-12 S5: *"the measuring guide, size plus
 * estimates … left and right, foot conditions"*; §4.3: the client's feet are kept on their record only with their yes).
 *
 *   · Left and right, each measured on its own: length alone starts it; width, ball and instep girth are optional.
 *   · How to measure: one line per measurement, under "How to measure".
 *   · Nothing typed and a size picked → the size goes with estimates ("est."), which the shoemaker confirms.
 *   · Foot conditions as tick boxes.
 *   · Kept feet: "Start from my kept feet" uses them only when pressed; "Forget them" removes them from the record.
 *     "Keep my feet for my next pair" keeps the measured feet when the design is sent. A failed read is said.
 *   · Trace from a photo (v2): one foot at a time on A4 paper, read on the phone (`shoe-trace.tsx`, loaded only when
 *     tapped). The photo never leaves the phone; the length and width go marked "traced", an estimate, and are not
 *     kept for a next pair (typing a number makes them measured again).
 * Everything here is optional: the shoemaker measures at the fitting.
 */
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { BookOpen, Camera, Footprints, Ruler, Trash2 } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { FormRows, SwitchRow, TypedRow } from '@/app/_components/form-row';
import { SHOE_FOOT_CONDITIONS, SHOE_FOOT_MEASURES, SHOE_SIDES, shoeFeetMeasured, type ShoeFeet, type ShoeFootKey, type ShoeSide } from '@/lib/shoe-fit';
import base from '../cake-maker/cake-designer.module.css';

const ShoeTrace = dynamic(() => import('./shoe-trace').then((m) => m.ShoeTrace), { ssr: false, loading: () => null });

export type ShoeKeptFeet = { s: 'ok'; feet: ShoeFeet } | { s: 'none' } | { s: 'unread' };

/** "24.5" from a typed "24,5 cm"; null when empty; NaN when it is not a number (the server's check refuses it). */
export function shoeCmOf(raw: string): number | null {
  const t = raw.replace(',', '.').replace(/[^\d.]/g, '');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : Number.NaN;
}

export function ShoeFeetStep({
  feet,
  onFeet,
  keep,
  onKeep,
  kept,
  onForget,
  sizePicked,
}: {
  feet: ShoeFeet;
  onFeet: (f: ShoeFeet) => void;
  keep: boolean;
  onKeep: (on: boolean) => void;
  /** The kept feet on their record (null = this designer has no record to offer, e.g. a preview). */
  kept: ShoeKeptFeet | null;
  onForget?: () => Promise<boolean>;
  sizePicked: boolean;
}) {
  const [guide, setGuide] = useState(false);
  const [more, setMore] = useState(false);
  const [forgot, setForgot] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [tracing, setTracing] = useState<ShoeSide | null>(null);
  const measured = shoeFeetMeasured(feet);
  const set = (side: ShoeSide, key: ShoeFootKey, raw: string) => onFeet({ ...feet, source: 'measured', [side]: { ...feet[side], [key]: shoeCmOf(raw) } });
  const shown = SHOE_FOOT_MEASURES.filter((m) => more || m.key === 'lengthCm' || m.key === 'widthCm');
  return (
    <div className="space-y-3" data-shoe-feet="">
      {kept?.s === 'ok' ? (
        <div className={base.pills} data-shoe-kept="">
          <ActionButton tone="neutral" icon={Footprints} label="Start from my kept feet" onClick={() => onFeet({ ...kept.feet, source: 'measured' })} data-shoe-kept-use="" />
          {onForget ? (
            <ActionButton
              tone="neutral"
              icon={Trash2}
              label={forgot === 'busy' ? 'Forgetting…' : 'Forget my kept feet'}
              disabled={forgot === 'busy'}
              onClick={() => {
                setForgot('busy');
                void onForget().then((ok) => setForgot(ok ? 'idle' : 'failed'));
              }}
              data-shoe-kept-forget=""
            />
          ) : null}
        </div>
      ) : null}
      {kept?.s === 'unread' ? <p className={base.note}>Couldn’t read your kept feet just now. Type them, or leave it to the shoemaker.</p> : null}
      {forgot === 'failed' ? (
        <p className={base.warn} role="alert">
          Your kept feet weren’t forgotten. Try again.
        </p>
      ) : null}

      <ActionButton tone="neutral" icon={BookOpen} label={guide ? 'Hide how to measure' : 'How to measure'} onClick={() => setGuide((g) => !g)} data-shoe-guide-toggle="" />
      {guide ? (
        <ol className="list-decimal space-y-1 pl-5 text-sn-base text-ink/80" data-shoe-guide="">
          <li>Measure in the late afternoon, standing, in the socks or stockings you will wear.</li>
          {SHOE_FOOT_MEASURES.map((m) => (
            <li key={m.key}>
              <b>{m.label}:</b> {m.how}
            </li>
          ))}
          <li>Measure both feet. They are rarely the same.</li>
        </ol>
      ) : null}

      <div className={base.pills} data-shoe-trace-open="">
        {SHOE_SIDES.map((s) => (
          <ActionButton key={s.id} tone="neutral" icon={Camera} label={`Trace ${s.label.toLowerCase()} foot from a photo`} onClick={() => setTracing(s.id)} data-shoe-trace-side={s.id} />
        ))}
      </div>
      {tracing ? (
        <ShoeTrace
          side={tracing}
          sideLabel={SHOE_SIDES.find((s) => s.id === tracing)!.label}
          onClose={() => setTracing(null)}
          onUse={(side, n) => {
            onFeet({ ...feet, source: 'traced', [side]: { ...feet[side], lengthCm: n.lengthCm, widthCm: n.widthCm } });
            setTracing(null);
          }}
        />
      ) : null}
      {feet.source === 'traced' && measured ? (
        <p className={base.note} data-shoe-traced="">
          Traced from a photo: an estimate (est.). The shoemaker confirms it at the fitting.
        </p>
      ) : null}

      <FormRows data="shoe-feet">
        {shown.map((m) =>
          SHOE_SIDES.map((s) => (
            <TypedRow
              key={`${s.id}-${m.key}`}
              name={`${s.label} ${m.label.toLowerCase()}`}
              value={feet[s.id][m.key] === null || Number.isNaN(feet[s.id][m.key]) ? '' : String(feet[s.id][m.key])}
              empty="Not measured"
              inputMode="text"
              onKeep={(v) => set(s.id, m.key, v)}
              note="cm"
              data="shoe-foot"
              attrs={{ 'data-shoe-foot': `${s.id}:${m.key}` }}
            />
          )),
        )}
      </FormRows>
      <ActionButton tone="neutral" icon={Ruler} label={more ? 'Fewer measurements' : 'More measurements (girths)'} onClick={() => setMore((x) => !x)} data-shoe-more="" />
      {!measured ? (
        <p className={base.note} data-shoe-estimates="">
          {sizePicked ? 'Nothing measured: your size goes with estimates (est.). The shoemaker confirms them at the fitting.' : 'Nothing measured and no size: the shoemaker measures your feet.'}
        </p>
      ) : null}

      <div>
        <p className={base.sub}>Anything about your feet?</p>
        <div className={base.pills} role="group" aria-label="Foot conditions" data-shoe-conditions="">
          {SHOE_FOOT_CONDITIONS.map((c) => {
            const on = feet.conditions.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                className={base.chipBtn}
                onClick={() => onFeet({ ...feet, conditions: on ? feet.conditions.filter((x) => x !== c.id) : SHOE_FOOT_CONDITIONS.map((x) => x.id).filter((id) => id === c.id || feet.conditions.includes(id)) })}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {measured && kept && feet.source !== 'traced' ? (
        <FormRows data="shoe-keep">
          <SwitchRow name="Keep my feet for my next pair" on={keep} onChange={onKeep} note="Kept on your Setnayan record. Only you see it, and it is used only when you pick it." data="shoe-keep" />
        </FormRows>
      ) : null}
    </div>
  );
}
