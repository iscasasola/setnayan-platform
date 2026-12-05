'use client';

/**
 * 🔒 FEATURING YOUR SHOTS — ASKED ONCE (owner 5 Dec 2026, approved prototype
 * `papic_share_permission_first_2026-12-05_fable.html`, states "First open · the question" and "Change it").
 *
 *   · `ShareAskSheet` — the one question before the camera opens, with two EQUAL answers. ✕ is "not now": no camera
 *     yet, and the question comes back next time.
 *   · `FeaturingControls` — the same answer, changed in the camera's settings: a switch, what it means, the saved
 *     state, and what turning it on or off does.
 *   · `saveShareChoice` — the one call both make (POST /api/papic/guest-share-choice, pinned to the guest's session).
 *
 * Turning it off takes down any of the guest's shots already on the event page at once; turning it on applies to the
 * shots taken from then on only (the server does both — `papic_set_guest_share_choice`).
 */

import { useId, useState } from 'react';
import { Globe, Lock } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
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

export function ShareAskSheet({
  open,
  hosts,
  onAnswered,
  onNotNow,
}: {
  open: boolean;
  /** The hosts' names as the event shows them ("Sofia & Miguel"). */
  hosts: string;
  onAnswered: (share: boolean) => void;
  /** ✕ — go back without answering. */
  onNotNow: () => void;
}) {
  const titleId = useId();
  const [busy, setBusy] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const answer = async (share: boolean) => {
    if (busy !== null) return;
    setBusy(share);
    setFailed(false);
    const r = await saveShareChoice(share, 'ask');
    setBusy(null);
    if (r.ok) onAnswered(share);
    else setFailed(true);
  };
  return (
    <Sheet
      open={open}
      onClose={onNotNow}
      labelledById={titleId}
      head={
        <div className="flex items-start justify-between gap-3 px-4 pb-2 pt-1">
          <h2 id={titleId} tabIndex={-1} className="font-serif text-sn-22 font-medium leading-tight text-ink">
            Can {hosts} feature your shots on their event page?
          </h2>
          <button type="button" className="pc-close" aria-label="Go back without answering" onClick={onNotNow}>
            <span aria-hidden>✕</span>
          </button>
        </div>
      }
    >
      <div className="pc-board pb-4" data-camera-share-ask="">
        <p className="px-1 text-sn-15 text-ink/70">They still pick each one. Your photos reach them either way.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className="pc-btn" data-tone="quiet" aria-busy={busy === false} disabled={busy !== null} onClick={() => void answer(false)}>
            {busy === false ? 'Saving…' : 'Keep them private'}
          </button>
          <button type="button" className="pc-btn" data-tone="quiet" aria-busy={busy === true} disabled={busy !== null} onClick={() => void answer(true)}>
            {busy === true ? 'Saving…' : 'Yes, they can'}
          </button>
        </div>
        <p className="mt-3 min-h-5 px-1 text-sn-13 text-terracotta" role="status">
          {failed ? 'Couldn’t save your answer. Check your signal and try again.' : null}
        </p>
      </div>
    </Sheet>
  );
}

export function FeaturingControls({
  hosts,
  share,
  unread,
  onSaved,
}: {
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
          ? `Saved. Your new shots stay private, and your shots on ${hosts}’s page came down.`
          : 'Saved. Your new shots stay private.',
    );
  };
  const state = busy
    ? 'Saving…'
    : (msg ?? (unread ? 'Couldn’t read your saved choice. Your shots stay private until you set it.' : 'Saved for you, for this event only.'));
  return (
    <div data-camera-share="">
      <div className="pc-srow">
        <span className="pc-l">
          <b id={labelId}>{hosts} can feature my shots on their event page</b>
          <small data-on={share ? '' : undefined}>
            {share ? <Globe aria-hidden strokeWidth={2.2} /> : <Lock aria-hidden strokeWidth={2.2} />}
            {share ? 'Can feature' : 'Private'}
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
      <p className="pc-snote">They still pick each one. Your photos reach them either way.</p>
      <p className="pc-permstate" role="status" data-busy={busy ? '' : undefined} data-bad={bad || (unread && !msg) ? '' : undefined}>
        {state}
      </p>
      <ul className="pc-permwhat">
        <li>
          <Globe aria-hidden strokeWidth={2} />
          <span>
            <b>If you turn it on</b>Only the shots you take from then on can be featured. Earlier ones stay private.
          </span>
        </li>
        <li>
          <Lock aria-hidden strokeWidth={2} />
          <span>
            <b>If you turn it off</b>Your new shots stay private, and any of yours already on {hosts}’s page come down.
          </span>
        </li>
      </ul>
    </div>
  );
}
