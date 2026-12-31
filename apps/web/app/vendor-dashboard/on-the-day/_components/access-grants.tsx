'use client';

import { useState, useTransition } from 'react';
import { notThrough } from '@/lib/not-through';
import { Check } from 'lucide-react';
import { Explain } from '@/app/_components/explain';
import { FormRow, FormRows } from '@/app/_components/form-row';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { setEventAccessGrant } from '../actions';

export type GrantableMember = {
  userId: string;
  /** The person's own name, else the email they sign in with. Null = it couldn't be read: the row then goes by the role. */
  name: string | null;
  roleLabel: string;
  isOwnerAdmin: boolean;
  granted: boolean;
  /** The client was given to them (their card, or its chat): they work the day without the switch. Null = not read. */
  hasClient: boolean | null;
  /** A seat a smaller plan paused: still on the team, but it opens nothing until a plan covers it. */
  paused?: boolean;
};

/** What opens this event for them, in words. */
function openWords(m: GrantableMember, on: boolean): string {
  if (m.isOwnerAdmin) return 'always has access';
  if (m.hasClient) return 'has this client';
  if (on) return 'can open this event';
  // Not read is not "no": they may have this client.
  return m.hasClient === null ? 'couldn’t check just now' : 'not switched on';
}

/**
 * Step 3 of the launcher — set which team accounts can open this event's
 * day-of app. Owner/admin accounts always have access (shown, not toggleable);
 * other teammates are granted per-event. Optimistic toggles persisted to
 * vendor_event_access_grants via setEventAccessGrant.
 *
 * 🗓 v13 (owner "Approved." 2026-10-29): Hub › Crew — one hairline row per teammate with the house switch. Same action.
 */
export function AccessGrants({
  eventId,
  members,
}: {
  eventId: string;
  members: GrantableMember[];
}) {
  const [state, setState] = useState<Record<string, boolean>>(
    () => Object.fromEntries(members.map((m) => [m.userId, m.granted])),
  );
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle(userId: string) {
    const next = !state[userId];
    setState((prev) => ({ ...prev, [userId]: next }));
    startTransition(async () => {
      const res = await setEventAccessGrant(eventId, userId, next).catch(notThrough);
      if (!res.ok) {
        setError(res.error ?? 'Could not save.');
        setState((prev) => ({ ...prev, [userId]: !next })); // revert
      } else {
        setError(null);
      }
    });
  }

  return (
    <div data-hub-team="">
      <div className="flex items-center justify-between gap-2 pt-4">
        <p className="home-k2">Your team on this event</p>
        <span className="flex items-center gap-1.5">
          {pending ? <span className="text-[12px] text-[color:var(--m-slate-2)]" aria-live="polite">Saving…</span> : null}
          <Explain title="Your team on this event">
            You always have access. Switch a teammate on to let them open just this event’s Hub — nothing else
            of your shop changes.
          </Explain>
        </span>
      </div>
      {error ? (
        <p role="alert" className="py-2 text-[13px] font-semibold text-[rgb(var(--color-danger))]">
          {error}
        </p>
      ) : null}
      {members.some((m) => !m.name) ? (
        <p className="py-2 text-sn-md text-[color:var(--m-slate-2)]">Couldn&rsquo;t load every name just now. Reload in a moment.</p>
      ) : null}
      <FormRows data="hub-team">
        {members.map((m) => {
          const on = m.isOwnerAdmin ? true : (state[m.userId] ?? false);
          return (
            <FormRow
              key={m.userId}
              name={m.name ?? m.roleLabel}
              line={[
                m.name ? m.roleLabel : null,
                m.paused ? 'waiting for plan' : openWords(m, on),
              ]
                .filter(Boolean)
                .join(' · ')}
              attrs={{ 'data-hub-team-member': m.userId }}
            >
              {(m.isOwnerAdmin || (m.hasClient === true && !on)) && !m.paused ? (
                <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[rgb(var(--color-ok))]">
                  <Check aria-hidden className="h-4 w-4" strokeWidth={2} /> In
                </span>
              ) : (
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={`${m.name ?? m.roleLabel} can open this event`}
                  onClick={() => toggle(m.userId)}
                  disabled={pending}
                  className={SWITCH_BUTTON}
                >
                  <SwitchTrack on={on} />
                </button>
              )}
            </FormRow>
          );
        })}
      </FormRows>
    </div>
  );
}
