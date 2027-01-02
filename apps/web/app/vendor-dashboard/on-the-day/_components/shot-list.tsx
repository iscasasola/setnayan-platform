'use client';

/**
 * ShotList — the photographer/videographer day-of checklist (Phase 7 · On the
 * Day console, `photo` variant).
 *
 * ── DAY-10 · THE LIST NOW REACHES THE COUPLE ───────────────────────────────
 * This used to be localStorage-only, and its docblock said so ("Nothing here
 * touches the server"). The list is now saved to `event_shot_list_items`
 * (migration 20271234188149) through `../shot-list-actions.ts`, so it follows
 * the supplier to a second device and the couple reads it on their vendor
 * workspace (`dashboard/[eventId]/vendors/[vendorId]/workspace`).
 *
 * localStorage is KEPT, as an offline cache: on a spotty venue signal the
 * shooter can still check shots off, and "Save again" pushes the device copy
 * once the signal is back.
 *
 * 🔑 THE STATUS LINE IS THE POINT. Which of three states the list is in —
 * saved (the couple sees it), not shared yet, or not saved — is
 * always printed under the heading. A list that exists only on this phone must
 * never look like one the couple has; that is the exact defect PR #5502 removed
 * a heading for.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Camera, Check, CloudOff, Plus, RotateCcw, Users } from 'lucide-react';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { ActionButton } from '@/components/action-button';
import { Badge } from '@/app/_components/badge';
import { deleteWithUndo } from '@/app/_components/undo/delete-with-undo';
import { shopEmptyInlineClass } from '../../_components/kit';
import {
  startingShots,
  SHOT_LABEL_MAX,
  decideInitialShots,
  normalizeShotLabel,
  parseLocalShots,
  shotFromRow,
  sortShotRows,
  type Shot,
  type ShotListSource,
} from '@/lib/shot-list';
import {
  addShot,
  loadShotList,
  removeShot,
  replaceShotList,
  setShotCaptured,
} from '../shot-list-actions';
import { formatCount } from '@/lib/format-number';

function storageKey(eventId: string): string {
  return `setnayan.onday.shotlist.${eventId}`;
}

function makeLocalId(): string {
  return `local_${Math.random().toString(36).slice(2, 9)}`;
}

function seedShots(eventType: string | null): Shot[] {
  return startingShots(eventType).map((label) => ({ id: makeLocalId(), label, done: false }));
}

type ShotListProps = {
  eventId: string;
  eventName: string;
  /** `events.event_type`; null = not read. What a list nobody saved yet starts from. */
  eventType?: string | null;
  /** This person reads the day and changes nothing in it: the saved list only, never a list kept on this phone. */
  look?: boolean;
};

export function ShotList({ look = false, ...props }: ShotListProps) {
  return look ? <ShotListLook {...props} /> : <ShotListWork {...props} />;
}

/** The saved shot list, to look at. */
function ShotListLook({ eventId, eventName }: ShotListProps) {
  const [shots, setShots] = useState<Shot[] | 'loading' | 'unread'>('loading');
  useEffect(() => {
    let cancelled = false;
    loadShotList(eventId)
      .catch(() => ({ state: 'unreadable' as const }))
      .then((read) => {
        if (!cancelled) setShots(read.state === 'ok' ? sortShotRows(read.rows).map(shotFromRow) : 'unread');
      });
    return () => {
      cancelled = true;
    };
  }, [eventId]);
  const list = Array.isArray(shots) ? shots : [];
  let line: ReactNode = (
    <>
      The must-get shots for <span className="font-medium text-ink">{eventName}</span>.
    </>
  );
  if (shots === 'loading') line = 'Loading the saved list…';
  else if (shots === 'unread') line = 'We couldn’t load the shot list just now. Reload in a moment.';
  else if (list.length === 0) line = 'No shot list is saved for this event yet.';
  return (
    <div data-shot-list-look="">
      <ShotListHead done={list.filter((s) => s.done).length} all={list.length} />
      <p className="mt-1 text-sn-md text-[color:var(--m-slate-2)]">
        {line}
      </p>
      <ul className="mt-4 [&>li+li]:border-t [&>li+li]:border-[color:var(--m-line)]">
        {list.map((s) => (
          <li key={s.id} className="flex min-h-14 items-center gap-3 px-1 py-2.5" data-shot-row="">
            <span className={`flex-1 text-sm ${s.done ? 'text-ink/40 line-through' : 'text-ink/80'}`}>{s.label}</span>
            {s.done ? <Check role="img" aria-label="Captured" className="h-5 w-5 shrink-0 text-success-700" strokeWidth={2.5} /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The list's name and its count. */
function ShotListHead({ done, all }: { done: number; all: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Camera aria-hidden className="h-5 w-5 text-terracotta" strokeWidth={1.75} /> Shot list
      </h2>
      <Badge tone="quiet">
        {formatCount(done)}/{formatCount(all)} captured
      </Badge>
    </div>
  );
}

function ShotListWork({ eventId, eventName, eventType = null }: ShotListProps) {
  const [shots, setShots] = useState<Shot[]>([]);
  const [source, setSource] = useState<ShotListSource | 'loading'>('loading');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  // The latest list, for async callbacks that must not close over a stale one.
  const shotsRef = useRef<Shot[]>([]);
  shotsRef.current = shots;

  // Hydrate: the saved list first; the device copy only when the saved one
  // is empty or unreachable.
  useEffect(() => {
    let cancelled = false;
    let local: Shot[] | null = null;
    try {
      local = parseLocalShots(window.localStorage.getItem(storageKey(eventId)));
    } catch {
      local = null;
    }
    loadShotList(eventId)
      .catch(() => ({ state: 'unreadable' as const }))
      .then((server) => {
        if (cancelled) return;
        const initial = decideInitialShots(server, local, () => seedShots(eventType));
        setShots(initial.shots);
        setSource(initial.source);
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, eventType]);

  // Mirror every change to the device cache (after hydrate).
  useEffect(() => {
    if (source === 'loading') return;
    try {
      window.localStorage.setItem(storageKey(eventId), JSON.stringify(shots));
    } catch {
      // Storage full / blocked — the saved list is unaffected.
    }
  }, [shots, source, eventId]);

  const doneCount = useMemo(() => shots.filter((s) => s.done).length, [shots]);

  /** Push the whole list. Used whenever the saved copy is absent or behind. */
  const saveWhole = useCallback(
    async (list: Shot[]) => {
      setSaving(true);
      const res = await replaceShotList(
        eventId,
        list.map((s) => ({ label: s.label, done: s.done })),
      ).catch(() => ({ ok: false as const, error: 'Couldn’t reach Setnayan.' }));
      setSaving(false);
      if (res.ok) {
        setShots(res.shots);
        setSource('server');
        setError(null);
      } else {
        setError(res.error);
      }
    },
    [eventId],
  );

  /**
   * Apply an edit locally, then save it. When the list is already saved, a
   * single-row write; otherwise the whole list goes up. Any failure drops the
   * list to `offline`, so the status line stops claiming the couple has it.
   */
  const commit = useCallback(
    async (next: Shot[], rowWrite: () => Promise<{ ok: boolean; error?: string }>) => {
      setShots(next);
      if (source !== 'server') {
        await saveWhole(next);
        return;
      }
      setSaving(true);
      const res = await rowWrite().catch(() => ({ ok: false, error: 'Couldn’t reach Setnayan.' }));
      setSaving(false);
      if (!res.ok) {
        setSource('offline');
        setError(res.error ?? 'Not saved.');
      }
    },
    [source, saveWhole],
  );

  function toggle(id: string) {
    const target = shots.find((s) => s.id === id);
    if (!target) return;
    const next = shots.map((s) => (s.id === id ? { ...s, done: !s.done } : s));
    void commit(next, () => setShotCaptured(eventId, id, !target.done));
  }

  // The latest `commit`, for a delete whose write lands after its Undo window (the list may have been saved since).
  const commitRef = useRef(commit);
  commitRef.current = commit;

  /**
   * 👈 A shot's delete is its SWIPE (owner 2026-11-03, DECISION_LOG "SWIPE LEFT TO DELETE ON EVERY LIST ROW — NO
   * VISIBLE ✕ ON ROWS"), with Undo: the row leaves at once, Undo puts it back where it was, and only when the window
   * closes is the same write sent (`removeShot`, or the whole list when it is not saved yet) — so Undo writes nothing.
   * A failed write says so in the list's own status line, as every other edit here does.
   */
  function remove(shot: Shot) {
    let at = -1;
    deleteWithUndo({
      label: `“${shot.label}” removed`,
      hide: () => {
        at = shotsRef.current.findIndex((s) => s.id === shot.id);
        setShots(shotsRef.current.filter((s) => s.id !== shot.id));
      },
      restore: () => {
        const cur = shotsRef.current;
        if (cur.some((s) => s.id === shot.id)) return;
        const next = [...cur];
        next.splice(at < 0 ? next.length : Math.min(at, next.length), 0, shot);
        setShots(next);
      },
      commit: () => commitRef.current(shotsRef.current, () => removeShot(eventId, shot.id)),
    });
  }

  function add() {
    const label = normalizeShotLabel(draft);
    if (!label) return;
    const tempId = makeLocalId();
    const next = [...shots, { id: tempId, label, done: false }];
    setDraft('');
    void commit(next, async () => {
      const res = await addShot(eventId, label, next.length - 1);
      if (res.ok) {
        // Swap the temporary id for the saved one, so a later toggle targets it.
        setShots(shotsRef.current.map((s) => (s.id === tempId ? res.shot : s)));
        return { ok: true };
      }
      return { ok: false, error: res.error };
    });
  }

  /** Reset puts the default list up at once; Undo saves the list that stood, with its ticks, after it. */
  function reset() {
    const before = shotsRef.current;
    let sent: Promise<void> = Promise.resolve();
    deleteWithUndo({
      label: 'List reset',
      hide: () => {
        sent = saveWhole(seedShots(eventType));
      },
      restore: () => {
        setShots(before);
        void sent.then(() => saveWhole(before));
      },
      commit: () => undefined,
    });
  }

  const loading = source === 'loading';

  return (
    <div>
      <ShotListHead done={doneCount} all={shots.length} />
      <p className="mt-1 text-[13px] text-[color:var(--m-slate-2)]">
        Your must-get shots for <span className="font-medium text-ink">{eventName}</span>. Tap to
        check them off as you go.
      </p>

      <ShotListStatus
        source={source}
        saving={saving}
        error={error}
        onSave={() => void saveWhole(shotsRef.current)}
      />

      <ul className="mt-4 [&>li+li]:border-t [&>li+li]:border-[color:var(--m-line)]" aria-busy={loading}>
        {shots.map((s) => (
          <SwipeToDelete
            key={s.id}
            as="li"
            label={`Remove "${s.label}"`}
            word="Remove"
            onDelete={() => remove(s)}
            disabled={loading}
            radiusClass="rounded-xl"
            surfaceClass="bg-raised"
          >
          <div className="flex min-h-14 items-center gap-3 bg-raised px-1 py-2.5" data-shot-row="">
            <button
              type="button"
              onClick={() => toggle(s.id)}
              aria-pressed={s.done}
              aria-label={s.done ? `Mark "${s.label}" not captured` : `Mark "${s.label}" captured`}
              className="grid h-11 w-11 shrink-0 place-items-center"
            >
              <span
                aria-hidden
                className={`grid h-6 w-6 place-items-center rounded-md border transition ${
                    s.done
                      ? 'border-success-400 bg-success-500 text-cream'
                      : 'border-ink/25 bg-raised text-transparent hover:border-terracotta'
                }`}
              >
                <Check className="h-4 w-4" strokeWidth={2.5} />
              </span>
            </button>
            <span
              className={`flex-1 text-sm ${s.done ? 'text-ink/40 line-through' : 'text-ink/80'}`}
            >
              {s.label}
            </span>
          </div>
          </SwipeToDelete>
        ))}
        {!loading && shots.length === 0 ? (
          <li className={shopEmptyInlineClass}>
            Your list is empty — add a shot below or reset to the default list.
          </li>
        ) : null}
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          maxLength={SHOT_LABEL_MAX}
          placeholder="Add a shot…"
          disabled={loading}
          className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-raised px-3 py-2 text-sm text-ink focus:border-terracotta focus:outline-none focus:ring-1 focus:ring-terracotta"
        />
        <ActionButton tone="brand" onClick={add} disabled={loading} icon={Plus} label="Add" />
        <ActionButton tone="neutral" onClick={reset} disabled={loading || saving} icon={RotateCcw} label="Reset" />
      </div>
    </div>
  );
}

/** The one line that says whether the couple can see this list. */
function ShotListStatus({
  source,
  saving,
  error,
  onSave,
}: {
  source: ShotListSource | 'loading';
  saving: boolean;
  error: string | null;
  onSave: () => void;
}) {
  if (source === 'loading') {
    return <p className="mt-3 text-xs text-ink/50">Loading your saved list…</p>;
  }
  if (source === 'server') {
    return (
      <p className="mt-3 flex items-center gap-1.5 text-xs text-success-700" role="status">
        <Users aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
        {saving ? 'Saving…' : 'Saved — the hosts can see this list on their supplier page.'}
      </p>
    );
  }
  const offline = source === 'offline';
  return (
    <div
      className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-warn-200 bg-warn-50 px-3 py-2 text-xs text-warn-800"
      role="status"
    >
      <CloudOff aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
      <span className="flex-1">
        {offline
          ? 'Not saved to Setnayan — changes are on this device only, and the hosts may be seeing an older list.'
          : 'Not shared yet — this list is only on this device. The hosts see it once you save it.'}
        {error ? ` (${error})` : null}
      </span>
      <ActionButton
        tone="brand"
        onClick={onSave}
        disabled={saving}
        icon={offline ? CloudOff : Users}
        label={saving ? 'Saving…' : offline ? 'Save again' : 'Share with the hosts'}
      />
    </div>
  );
}
