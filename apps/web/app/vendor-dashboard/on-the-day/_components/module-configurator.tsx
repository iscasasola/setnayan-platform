'use client';

import { useRef, useState } from 'react';
import { formatCount } from '@/lib/format-number';
import { notThrough } from '@/lib/not-through';
import { Check } from 'lucide-react';
import { Explain } from '@/app/_components/explain';
import { Fold } from '@/app/_components/fold';
import { FormRow, FormRows } from '@/app/_components/form-row';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { saveDayOfModules } from '../actions';

export type ConfiguratorModule = {
  id: string;
  label: string;
  blurb: string;
  enabled: boolean;
  /** False: a tool of other services, kept in the fold under the shop's own. */
  ownTrade?: boolean;
  /** Behind the DPO/NPC consent ruling — shown but not switchable yet. */
  counselGated?: boolean;
  /** Optional derived-state badge (e.g. the Papic tier: "Papic Ltd · 70 pts"). */
  readout?: string;
};

/**
 * Step 2 of the launcher — activate/deactivate the day-of modules for one
 * booking. Optimistic toggles persisted to `vendor_dayof_configs` via
 * saveDayOfModules. Counsel-gated modules render locked ("Needs setup") until
 * the consent gate ships — they can't be switched on here.
 *
 * 🗓 v13 (owner "Approved." 2026-10-29): Hub › Set up › "Tools for this event" — one hairline row per tool, its name and
 * one line, the longer words behind its ⓘ, the house switch on the right (prototype `hubSetup`). Same action, same saves.
 */
export function ModuleConfigurator({
  eventId,
  modules,
  closed = null,
}: {
  eventId: string;
  modules: ConfiguratorModule[];
  /** For a teammate who works the event but doesn't choose its tools: the switches show, and don't turn; this says why. */
  closed?: string | null;
}) {
  const [state, setState] = useState<Record<string, boolean>>(
    () => Object.fromEntries(modules.map((m) => [m.id, m.enabled])),
  );
  // Decided once: a tool pressed in the fold stays where it was pressed. One already on when the page opens stands above.
  const [folded] = useState(() => new Set(modules.filter((m) => m.ownTrade === false && !m.enabled).map((m) => m.id)));
  const [pending, setPending] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** What the switches show after the last press, what the server holds, and the list still to send. */
  const shown = useRef(state);
  const held = useRef(state);
  const queued = useRef<Record<string, boolean> | null>(null);
  const sending = useRef(false);

  /** One save at a time, each the whole list as last pressed, so an older list never lands after a newer one. */
  async function send() {
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    while (queued.current) {
      const next = queued.current;
      queued.current = null;
      const res = await saveDayOfModules(eventId, modules.filter((m) => next[m.id]).map((m) => m.id)).catch(notThrough);
      if (res.ok) {
        held.current = next;
        setError(null);
        setSavedAt(Date.now());
      } else {
        // 📶 The switches go back to what is saved, so pressing again is the retry (not the opposite change).
        queued.current = null;
        shown.current = held.current;
        setState(held.current);
        setSavedAt(null);
        setError(res.error ?? 'Could not save.');
      }
    }
    sending.current = false;
    setPending(false);
  }

  // The save starts at the press, never inside `setState((prev) => …)`: React may run that function again while a save
  // is on its way, and each run would send another one.
  function toggle(id: string, gated: boolean | undefined) {
    if (gated || closed) return;
    const next = { ...shown.current, [id]: !shown.current[id] };
    shown.current = next;
    queued.current = next;
    setState(next);
    void send();
  }

  const row = (m: ConfiguratorModule) => {
    const on = state[m.id] ?? false;
    const gated = Boolean(m.counselGated);
    return (
      <FormRow
        key={m.id}
        name={m.label}
        about={{ words: m.blurb }}
        line={gated ? 'Needs setup' : (m.readout ?? null)}
        attrs={{ 'data-hub-tool': m.id }}
      >
        <button
          type="button"
          role="switch"
          aria-checked={on && !gated}
          aria-label={m.label}
          onClick={() => toggle(m.id, gated)}
          disabled={gated || closed !== null}
          className={SWITCH_BUTTON}
        >
          <SwitchTrack on={on && !gated} />
        </button>
      </FormRow>
    );
  };

  return (
    <div data-hub-tools="">
      <div className="flex items-center justify-between gap-2 pt-4">
        <p className="home-k2">Tools for this event</p>
        <span className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[12px] text-[color:var(--m-slate-2)]" aria-live="polite">
            {pending ? (
              <>Saving…</>
            ) : savedAt ? (
              <>
                <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} /> Saved
              </>
            ) : null}
          </span>
          <Explain title="Tools for this event">
            Filled from what this event booked you for. Turn on only what you’ll use on the day — your choices are saved
            for this event only.
          </Explain>
        </span>
      </div>
      {closed === null ? null : <p className="py-2 text-sn-md text-[color:var(--m-slate-2)]">{closed}</p>}
      {error ? (
        <p role="alert" className="py-2 text-[13px] font-semibold text-[rgb(var(--color-danger))]">
          {error}
        </p>
      ) : null}
      <FormRows data="hub-tools">{modules.filter((m) => !folded.has(m.id)).map(row)}</FormRows>
      {folded.size > 0 ? (
        <Fold title="Tools other services use" summary={formatCount(folded.size)} data="hub-tools-other">
          <FormRows data="hub-tools-other">{modules.filter((m) => folded.has(m.id)).map(row)}</FormRows>
        </Fold>
      ) : null}
    </div>
  );
}
