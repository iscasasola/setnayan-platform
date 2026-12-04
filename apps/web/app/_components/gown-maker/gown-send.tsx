'use client';

/**
 * 👗 The send (plan A10): her design's picture, the design in words, her main numbers, the privacy line, and one Send.
 * What she sends is checked by the shop's own action (`op: 'send'`); a refusal reads as a plain reason with Try again.
 * No price and no estimate here: the shop prices the design on the server, from its own list.
 *
 * A host with no account yet (drawing gown_maker_way_in_2026-12-03, A8; owner "Approve all four", question 3): she
 * started her plan from a shop's scan with no account (a Supabase anonymous session). Her email is asked HERE, at the
 * save: "Save and send" adds it to the same account (Supabase's own email change on that session — the plan and this
 * design stay hers; she sets a password later from the email), then sends.
 */
import { useEffect, useState } from 'react';
import { LogIn, Send } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { TypedRow } from '@/app/_components/form-row';
import { ActionButton } from '@/components/action-button';
import { GownStill } from '@/app/_components/plan3d/kit/gown-view';
import type { GownBody, GownConfig, GownHand, GownQuantities } from '@/lib/gown-config';
import type { GownBodyEstimates } from '@/lib/gown/body/estimate';
import { gownSayHeight, gownSayLength, type GownUnits } from '@/lib/gown/flow';
import { gownDesignSummary, gownSendInput, gownSendPrivacy } from '@/lib/gown/send';
import { gownAction } from './gown-call';
import css from './gown-designer.module.css';

export type GownSendProps = {
  threadId: string;
  shopName: string;
  config: GownConfig;
  body: GownBody;
  hand: GownHand;
  fabrics: readonly { id: string; label: string }[];
  units: GownUnits;
  /** From the stage's last full build; null until the gown has been measured once. */
  measured: { quantities: GownQuantities; estimates: GownBodyEstimates } | null;
  onSent: () => void;
  /** Labs only: draw A8 (no account yet) without reading a session. */
  anon?: boolean;
};

export function GownSend({ threadId, shopName, config, body, hand, fabrics, units, measured, onSent, anon: anonSeed }: GownSendProps) {
  const [state, setState] = useState<'idle' | 'sending' | { error: string }>('idle');
  // A8: is this a plan with no account yet? Read once; a failed read is treated as signed in (the send says if not).
  const [anon, setAnon] = useState(anonSeed ?? false);
  const [email, setEmail] = useState('');
  useEffect(() => {
    if (anonSeed !== undefined) return;
    let live = true;
    void createClient()
      .auth.getUser()
      .then(({ data }) => {
        if (live) setAnon(Boolean(data.user?.is_anonymous));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [anonSeed]);
  const lines = gownDesignSummary(config, fabrics), v = body.vals;
  const send = async () => {
    if (!measured) return;
    setState('sending');
    if (anon) {
      const typed = email.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) {
        setState({ error: 'Type your email to save your plan and send this design.' });
        return;
      }
      const { error } = await createClient().auth.updateUser({ email: typed });
      if (error) {
        setState({ error: 'Your email didn’t save, so nothing was sent. Check it and try again.' });
        return;
      }
      setAnon(false);
    }
    const r = await gownAction(gownSendInput(threadId, { config, body, hand, ...measured }));
    if (r.ok) { setState('idle'); onSent(); } else setState({ error: r.message });
  };
  return (
    <div className="grid gap-3" data-gown-send>
      <div className={css.stillBox}>
        <GownStill design={config} alt={lines.slice(0, 3).join(', ')} vals={v} fine={{ athletic: body.athletic, bustT: body.bustT, given: body.given }} />
      </div>
      <ul className="grid gap-1 text-sn-13" data-gown-summary>
        {lines.map((l) => <li key={l}>{l}</li>)}
      </ul>
      <p className="text-sn-13" data-gown-body-line>
        {`Height ${gownSayHeight(v.height, units)} · bust ${gownSayLength(v.bust, units)} · waist ${gownSayLength(v.waist, units)} · hips ${gownSayLength(v.hips, units)} · ${config.heel ? `${gownSayLength(config.heel, units)} heels` : 'flat shoes'}`}
      </p>
      <p className="text-sn-13 text-ink/75" data-gown-privacy>{gownSendPrivacy(shopName)}</p>
      {anon ? (
        // The house field: its name above, the box under it (`TypedRow boxed`), never a name squeezed beside a box.
        <TypedRow
          name="Your email"
          value={email}
          boxed
          maxLength={200}
          inputMode="email"
          autoComplete="email"
          empty="Add your email"
          onType={(t) => setEmail(t)}
          onKeep={(t) => setEmail(t.trim())}
          note="Keeps your plan and this design. Set a password later."
          data="gown-send-email"
        />
      ) : null}
      {typeof state === 'object' ? <p className="text-sn-13" role="alert">{state.error}</p> : null}
      <ActionButton
        tone="brand"
        main
        icon={Send}
        label={typeof state === 'object' ? 'Try again' : state === 'sending' ? 'Sending…' : anon ? 'Save and send' : `Send to ${shopName}`}
        onClick={send}
        disabled={!measured || state === 'sending'}
        data-gown-send-btn=""
      />
      {anon ? (
        <ActionButton tone="neutral" quiet icon={LogIn} label="I already have an account" href={`/login?next=${encodeURIComponent(typeof window === 'undefined' ? '/' : window.location.pathname)}`} />
      ) : null}
    </div>
  );
}
