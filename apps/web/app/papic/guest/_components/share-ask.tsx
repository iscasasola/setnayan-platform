'use client';

/**
 * 🔒 FEATURING YOUR SHOTS — ASKED ONCE (owner 5 Dec 2026, approved prototype
 * `papic_share_permission_first_2026-12-05_fable.html`, states "First open · the question" and "Change it").
 *
 *   · ✂ The question before the camera (`ShareAskSheet`) is gone (owner 13 Dec 2026, "so many steps before we can
 *     access the camera"): a first-time guest sets it with the switch on the camera's one terms card, off by default,
 *     and a guest with no saved answer is private.
 *   · `FeaturingControls` — the same answer, changed in the camera's settings: a switch, what it means, the saved
 *     state, and what turning it on or off does.
 *   · `saveShareChoice` — the one call the terms card and the settings make (POST /api/papic/guest-share-choice, pinned to the guest's session).
 *
 * Turning it off takes down any of the guest's shots already on the event page at once; turning it on applies to the
 * shots taken from then on only (the server does both — `papic_set_guest_share_choice`).
 */

import { openingASentence, possessiveName } from '@/lib/person-in-event-name';
import { useId, useState, type ReactNode } from 'react';
import { Globe, Lock } from 'lucide-react';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';

export async function saveShareChoice(share: boolean, via: 'ask' | 'settings'): Promise<{ ok: true; takenDown: number } | { ok: false }> {
  try {
    const res = await fetch('/api/papic/guest-share-choice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ share, via }),
    });
    if (!res.ok) return { ok: false };
    const json = (await res.json().catch(() => null)) as { ok?: boolean; takenDown?: number } | null;
    return json?.ok ? { ok: true, takenDown: Number(json.takenDown) || 0 } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export function FeaturingControls({
  hosts,
  share,
  unread,
  onSaved,
  rows,
}: {
  /** The settings card's other rows (Grid, Flash): "Featuring your shots" is drawn as the card's last row. */
  rows?: ReactNode;
  hosts: string;
  share: boolean;
  /** The saved answer could not be read: say so, never pretend it is "Private" by choice. */
  unread: boolean;
  onSaved: (share: boolean) => void;
}) {
  const labelId = useId();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const toggle = async () => {
    if (busy) return;
    const next = !share;
    setBusy(true);
    setBad(false);
    const r = await saveShareChoice(next, 'settings');
    setBusy(false);
    if (!r.ok) {
      setBad(true);
      setMsg(`Couldn’t save. Your shots are still ${share ? 'allowed to be featured' : 'private'}. Try again.`);
      return;
    }
    onSaved(next);
    setMsg(
      next
        ? 'Saved. Shots you take from now on can be featured.'
        : r.takenDown > 0
          ? `Saved. Your new shots stay private, and your shots on ${possessiveName(hosts)} page came down.`
          : 'Saved. Your new shots stay private.',
    );
  };
  const state = busy
    ? 'Saving…'
    : (msg ?? (unread ? 'Couldn’t read your saved choice. Your shots stay private until you set it.' : null));
  // At rest the note above already says it is saved for this event (v13 draws no box); the live region stays mounted
  // so a save, a failure or an unread answer is still announced.
  return (
    <div data-camera-share="">
      <div className="pc-rows">
        {rows}
        <div className="pc-srow">
          <span className="pc-l">
            <b id={labelId}>Featuring your shots</b>
            <small data-on={share ? '' : undefined}>
              {share ? <Globe aria-hidden strokeWidth={2.2} /> : <Lock aria-hidden strokeWidth={2.2} />}
              {share ? `${openingASentence(hosts)} can feature them` : 'Private'}
            </small>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={share}
            aria-labelledby={labelId}
            aria-busy={busy}
            disabled={busy}
            className={SWITCH_BUTTON}
            onClick={() => void toggle()}
          >
            <SwitchTrack on={share} />
          </button>
        </div>
      </div>
      <p className="pc-snote">
        They still pick each one. Turning it off removes your shots from their page right away. Turning it on applies to
        new shots only. Saved for this event.
      </p>
      <p className="pc-permstate" role="status" data-busy={busy ? '' : undefined} data-bad={bad || (unread && !msg) ? '' : undefined}>
        {state}
      </p>
    </div>
  );
}
