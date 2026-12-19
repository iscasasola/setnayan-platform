'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  NO_WINDOWS,
  aWindowLetGo,
  firstNewerClaim,
  heardLate,
  mergeWindows,
  newWindowId,
  readWindowMessage,
  sameWindows,
  serverClockOffset,
  windowChannelName,
  windowStep,
  windowsAfterMessage,
  type WindowClaim,
  type WindowMessage,
} from './seating-other-windows';

/**
 * Exclusive seating-editor lock (PR 2 · owner lock 2026-06-13) — ONE editor at
 * a time per event, co-owners included. The second person to open the plan (a
 * partner, or a delegated coordinator with the seat_plan='edit' grant) lands in
 * VIEW-ONLY until the holder leaves or their heartbeat goes stale.
 *
 * Lifecycle:
 *   1. acquire-on-edit — the editor calls acquire() the first time the user
 *      tries to change anything (or on mount; the caller decides). The DB RPC
 *      decides: acquired | refreshed (already mine) | took_over (peer stale) |
 *      held_by_other (live peer → view-only).
 *   2. 30s heartbeat — while we hold it, refresh_seating_editor_lock keeps the
 *      lock warm. A 'lost' result (a peer took over after a >90s gap, or the
 *      lock was released) flips us to view-only. Heartbeat is best-effort: a
 *      transient network error never throws.
 *   3. release-on-unmount + pagehide — release_seating_editor_lock on unmount
 *      (reliable) and a best-effort release on pagehide so a tab close /
 *      navigation usually frees the lock promptly. The pagehide release has no
 *      keepalive (supabase-js doesn't expose one) so the browser may drop it
 *      mid-unload; the 90s server stale-takeover is the guaranteed backstop.
 *   4. stale-takeover — when held_by_other, the editor surfaces a "Take over
 *      editing" button that calls acquire() again; the DB grants it iff the
 *      peer's heartbeat is now older than 90s (server clock). Staleness is
 *      judged against the FRESHEST heartbeat we know — our frozen acquire
 *      envelope OR the holder's live presence beat (liveHolderHeartbeatAt fed
 *      in by the editor) — so a live holder never trips a false takeover.
 *
 * Server clock is authoritative for staleness — the client never decides
 * expiry locally (clock skew would corrupt the single-editor invariant).
 *
 * 🪟 ONE EDITABLE WINDOW PER PERSON (7 Dec 2026). The lock row is per PERSON, so the same person's second tab or
 * second device hears `refreshed` and used to go to editing too — two editable copies, neither following the other.
 * Each open of the plan now has its own id and publishes WHEN it claimed the edit (the acquire envelope's server
 * time) on presence and on this browser's own channel (`seating-other-windows.ts`). The newest claim keeps the edit;
 * an older window writes what it had not saved (`beforeRelease`, still under the person's lock) and drops to
 * view-only — `why: 'elsewhere'` — WITHOUT releasing the row the newer window holds. A touch there claims it back.
 * When a window lets the edit go, the others read the plan once (`windowsLetGo`).
 * 🛌 An older window that hears the newer claim LATE (asleep, frozen, offline meanwhile — `heardLate`) writes nothing:
 * its unsaved moves would overwrite what the newer window saved since. It drops them and reads once (`steppedBackLate`).
 * A window that loses the lock any other way (heartbeat `lost`, a refused write, `held_by_other`) withdraws its claim.
 */

const HEARTBEAT_MS = 30_000;

export type SeatingLockStatus =
  // Initial: we haven't tried to acquire yet (pure viewing, no edit attempted).
  | 'idle'
  // An acquire() round-trip is in flight.
  | 'acquiring'
  // We hold the lock — editing is enabled.
  | 'editing'
  // A live peer holds it — view-only, no takeover yet.
  | 'view_only'
  // A peer holds it but their heartbeat is stale — takeover is available.
  | 'stale_takeover_available';

export type SeatingLock = {
  status: SeatingLockStatus;
  /** Our active lock id when status==='editing'; null otherwise. */
  lockId: string | null;
  /** Label of whoever currently holds it (peer when view-only, us when editing). */
  holderLabel: string | null;
  /** The holder's last server heartbeat (ISO) when known — peers read this. */
  holderHeartbeatAt: string | null;
  /** Acquire (or take over) the lock. Idempotent; safe to call repeatedly. */
  acquire: () => void;
  /**
   * Drop our client to view-only immediately. Called when a gated mutation
   * comes back with the server's lock-lost error (a peer took over during the
   * <=30s gap before our heartbeat would have noticed) so the UI reacts at once
   * instead of letting the user keep "editing" against a lock we no longer hold.
   * No-op when we're already not editing.
   */
  notifyLost: () => void;
  /**
   * 🪜 Done (owner 2 Dec 2026, the three-step seat plan: "the one-editor lock is taken on first touch, Done releases
   * it"). Gives the lock back now and returns to `idle`, so the next touch takes it again. No-op when not editing.
   */
  release: () => void;
  /**
   * 🔎 WHY IT IS NOT EDITABLE, when the lock said view-only (walkthrough 4 Dec 2026, setnayan.com: the plan opened
   * view-only with no word on screen and no way back but a reload). `held` — a peer holds it (their name is
   * `holderLabel`); `failed` — the lock could not be reached (a touch asks again); `denied` — this account may only
   * view; `elsewhere` — this same person is editing it in another window (a touch here takes it back); `lost` — this
   * window's turn ended and it does not know who has the plan now (its heartbeat came back `lost`, or a write was
   * refused for the lock): the Mac app or the phone was away past the 90 s line, this person's other window let it go,
   * or a co-planner took it. A touch asks the server again, which hands it straight back (this person), takes it (the
   * holder went quiet) or names who has it. null while editing, idle or opening.
   */
  why: SeatingViewOnlyWhy;
  /** 🪟 This open of the plan, and when it claimed the edit (null while it does not) — published on presence. */
  window: WindowClaim;
  /** Presence hands this person's OTHER windows here (`otherWindowsOnPresence`). Stable. */
  seeWindows: (windows: readonly WindowClaim[]) => void;
  /** Counts the times another window of this person let the edit go — the live refresh reads the plan once on each. */
  windowsLetGo: number;
  /**
   * 🛌 Counts the times THIS window stepped back having heard the newer claim late: it wrote nothing, so the editor
   * drops what it had not saved and says so, and the live refresh reads the plan once.
   */
  steppedBackLate: number;
};

export type SeatingViewOnlyWhy = 'held' | 'failed' | 'denied' | 'elsewhere' | 'lost' | null;

/** 🔐 How long an acquire may stay unanswered before it counts as failed (a request a sleeping laptop left hanging). */
export const ACQUIRE_GIVES_UP_MS = 15_000;

/**
 * 🔁 THE PLAN NEVER SITS READ-ONLY WITH NO WAY OUT (owner 15 Dec 2026, Mac app: *"again. i cannot drag the tables"*, every
 * press saying "could not be opened for editing — try again in a moment"). Does a touch on the plan ask the lock again?
 *
 *  · `idle`, or a holder who went quiet past the stale line (`stale_takeover_available`) — yes.
 *  · `failed` (the lock could not be reached) — yes.
 *  · `elsewhere` (this person edits in another window) — yes: the newest claim keeps the edit (7 Dec ruling).
 *  · `lost` (this window's turn ended, holder unknown) — yes: the server hands it back to this person, takes it from a
 *    quiet holder, or names who has it. Before 15 Dec this was `held` with no name and no heartbeat, so no "Take over"
 *    ever came and every touch said "try again in a moment" until a reload.
 *  · `held` with NOBODY named — yes, for the same reason: a peer is only waited for when there is a name to wait for.
 *  · `held` by a named, live peer, or `denied` — no: their name, or "view only", is the answer.
 */
export function touchAsksAgain(status: SeatingLockStatus, why: SeatingViewOnlyWhy, holderNamed: boolean): boolean {
  if (status === 'idle' || status === 'stale_takeover_available') return true;
  if (status !== 'view_only') return false;
  if (why === 'failed' || why === 'elsewhere' || why === 'lost') return true;
  return why === 'held' && !holderNamed;
}

/**
 * ✏️ THE EDIT BUTTON ALWAYS ASKS (full seating QA before the first wedding, 16 Dec 2026). A second planner who pressed
 * Edit while the first was editing read "<Name> is editing the seat plan — it opens for you when they tap Done." Then
 * the first tapped Done, and every Edit press here still answered from the old reply: the lock was never asked again
 * until the 90 s stale line passed. A touch on the plan keeps waiting for a named, live holder (`touchAsksAgain`); the
 * Edit button is a plain request, so it asks the server each time. The server answers with the holder's name while
 * they still edit, and hands the plan over once they are done. `denied` never asks: this account may only view.
 */
export function editPressAsks(status: SeatingLockStatus, why: SeatingViewOnlyWhy, holderNamed: boolean): boolean {
  if (touchAsksAgain(status, why, holderNamed)) return true;
  return status === 'view_only' && why === 'held';
}

/**
 * Is this surface DECIDED view-only — a peer holds the lock (or held it and went quiet)?
 *
 * 🔂 The live refresh (`useSeatingLiveRefresh`) listens only then. It used to listen on `!canEdit`, which is also true
 * for the first moment of EVERY open (`idle`, then `acquiring`, before the lock answers) — so every open of the plan
 * joined a Realtime channel and left it again one round-trip later, when the lock came back `editing`. The editor
 * itself never needs it (it is the one writer); a co-planner who lands view-only still gets every change live.
 */
export function lockSaysViewOnly(status: SeatingLockStatus): boolean {
  return status === 'view_only' || status === 'stale_takeover_available';
}

type AcquireEnvelope = {
  status?: string;
  lock_id?: string;
  holder_label?: string;
  holder_user_id?: string;
  last_heartbeat_at?: string;
};

export function useSeatingLock(
  eventId: string,
  /** Display name stamped as the holder label (peers see "X is editing"). */
  label: string,
  /**
   * Live holder heartbeat from PRESENCE (lockHolderPeer.lockHeartbeatAt), fed
   * back in by the editor. The acquire() envelope only ever gives us the
   * holder's heartbeat ONCE (at the moment we hit held_by_other) and it then
   * goes stale in our own state — so a view-only peer would falsely flip to
   * 'stale_takeover_available' ~90s later even while the holder is heartbeating
   * every 30s. We compute staleness from the FRESHEST known heartbeat (the max
   * of our frozen envelope value and this live presence value), so the takeover
   * button only appears when the holder has genuinely gone silent >90s.
   * Optional / nullable: null when no peer is broadcasting a lock yet.
   */
  liveHolderHeartbeatAt?: string | null,
  /** `releaseOnUnmount: false` — a second surface of the same person's lock (see the release effect). */
  opts?: {
    releaseOnUnmount?: boolean;
    /** 🗑 Writes that still need this lock (a table delete waiting out its Undo window): they are sent and answered
     *  BEFORE the lock is given back, on Done and on leaving. Released first, the server refused the delete and the
     *  table came back (walkthrough PR #8695, 3 Dec: deleted, left after ~3 s, not saved). */
    beforeRelease?: () => Promise<unknown>;
    /** 🪟 This person's id: their other TABS of this plan are told on this browser's own channel (no network). */
    personId?: string;
  },
): SeatingLock {
  const releaseOnUnmountRef = useRef(opts?.releaseOnUnmount ?? true);
  releaseOnUnmountRef.current = opts?.releaseOnUnmount ?? true;
  const beforeReleaseRef = useRef(opts?.beforeRelease);
  beforeReleaseRef.current = opts?.beforeRelease;
  /** Give the lock back once the waiting writes have answered (never blocked by one that fails). */
  const giveBack = (lid: string) => {
    const settle = beforeReleaseRef.current?.() ?? Promise.resolve();
    return Promise.resolve(settle)
      .catch(() => undefined)
      .then(() => createClient().rpc('release_seating_editor_lock', { p_lock_id: lid }));
  };
  const [status, setStatus] = useState<SeatingLockStatus>('idle');
  const [lockId, setLockId] = useState<string | null>(null);
  const [holderLabel, setHolderLabel] = useState<string | null>(null);
  const [holderHeartbeatAt, setHolderHeartbeatAt] = useState<string | null>(null);
  const [why, setWhy] = useState<SeatingViewOnlyWhy>(null);
  // 🪟 This open of the plan (never sessionStorage — a duplicated tab copies it) and when it claimed the edit.
  const [windowId] = useState(newWindowId);
  const [claimSince, setClaimSince] = useState<string | null>(null);
  const claimRef = useRef<string | null>(null);
  claimRef.current = claimSince;
  // 🛌 How far the server's clock is ahead of this device's (from the last lock answer) — a claim's age is read on the
  // server's clock, the one it was stamped on (`heardLate`).
  const serverOffsetRef = useRef(0);

  // Mirror lockId in a ref so the heartbeat interval + unmount cleanup read the
  // live value without re-subscribing.
  const lockIdRef = useRef<string | null>(null);
  lockIdRef.current = lockId;
  const labelRef = useRef(label);
  labelRef.current = label;
  // Guards against overlapping acquire() round-trips.
  const acquiringRef = useRef(false);
  // One-shot auto-retry guard: a transient acquire() failure (network blip on
  // mount) would otherwise strand a SOLO user in view-only with no peer banner
  // to surface the "Take over" button. We auto-retry exactly once; after that
  // the status reads `why: 'failed'`, the editor says so on its status line, and
  // a touch on the plan asks again (there is no separate Retry button).
  const autoRetriedRef = useRef(false);

  const acquire = useCallback(() => {
    if (acquiringRef.current) return;
    acquiringRef.current = true;
    setStatus((s) => (s === 'editing' ? s : 'acquiring'));
    // 🔐 Answered once: a real answer that comes after this acquire gave up (`ACQUIRE_GIVES_UP_MS`) changes nothing.
    let answered = false;
    const answer = ({ data, error }: { data: unknown; error: unknown }) => {
      if (answered) return;
      answered = true;
      acquiringRef.current = false;
      if (error || !data) {
        // Couldn't reach the lock service — stay view-only rather than
        // silently letting the user edit unguarded (every mutation re-asserts
        // server-side anyway, so this is purely a UX state). Auto-retry ONCE
        // on the first transient failure so a network blip on mount doesn't
        // strand a solo editor; after that the manual retry control takes over.
        setStatus((s) => (s === 'editing' ? s : 'view_only'));
        setWhy((w) => (w === null && lockIdRef.current ? w : 'failed'));
        if (!autoRetriedRef.current) {
          autoRetriedRef.current = true;
          setTimeout(() => acquireRef.current(), 1_500);
        }
        return;
      }
      // A clean round-trip re-arms the one-shot auto-retry for the next blip.
      autoRetriedRef.current = false;
      const env = data as AcquireEnvelope;
      const offset = serverClockOffset(env.last_heartbeat_at, Date.now());
      if (offset !== null) serverOffsetRef.current = offset;
      switch (env.status) {
        case 'acquired':
        case 'refreshed':
        case 'took_over':
          setLockId(env.lock_id ?? null);
          setHolderLabel(env.holder_label ?? labelRef.current);
          setHolderHeartbeatAt(env.last_heartbeat_at ?? null);
          setWhy(null);
          setStatus('editing');
          // 🪟 This window's claim, on the SERVER's clock (a phone and a laptop that disagree still agree on order).
          setClaimSince(env.last_heartbeat_at ?? new Date().toISOString());
          break;
        case 'held_by_other':
          setLockId(null);
          setHolderLabel(env.holder_label ?? 'Someone');
          setHolderHeartbeatAt(env.last_heartbeat_at ?? null);
          setWhy('held');
          setStatus('view_only');
          // 🪟 Not editing here, so nothing is claimed here (a re-ask from an editing window can land on this too).
          setClaimSince(null);
          break;
        default:
          // not_authorized or anything unexpected → view-only.
          setLockId(null);
          setWhy(env.status === 'not_authorized' ? 'denied' : 'failed');
          setStatus('view_only');
          setClaimSince(null);
      }
    };
    /* 🔐 A request that never answers (the Mac app or the phone woke from sleep on a dead connection) or that throws used
       to leave `acquiringRef` up for ever: every later acquire returned at once and the plan said "Opening…" until a
       reload. It now counts as a failure after `ACQUIRE_GIVES_UP_MS`, and the next touch asks again. */
    const giveUp = setTimeout(() => answer({ data: null, error: 'timeout' }), ACQUIRE_GIVES_UP_MS);
    let call: PromiseLike<{ data: unknown; error: unknown }>;
    try {
      call = createClient().rpc('acquire_seating_editor_lock', { p_event_id: eventId, p_label: labelRef.current });
    } catch (err) {
      call = Promise.resolve({ data: null, error: err });
    }
    void Promise.resolve(call)
      .then(
        (r) => r,
        (err: unknown) => ({ data: null, error: err ?? 'error' }),
      )
      .then((r) => {
        clearTimeout(giveUp);
        answer(r);
      });
  }, [eventId]);
  // Stable handle for the deferred auto-retry above (the setTimeout closure
  // fires after acquire() returns, so it reads the latest callback off the ref).
  const acquireRef = useRef(acquire);
  acquireRef.current = acquire;

  // 30s heartbeat while we hold the lock. 'lost' → a peer took over → view-only.
  useEffect(() => {
    if (status !== 'editing' || !lockId) return;
    const supabase = createClient();
    const id = setInterval(() => {
      const lid = lockIdRef.current;
      if (!lid) return;
      void supabase
        .rpc('refresh_seating_editor_lock', { p_lock_id: lid })
        .then(({ data, error }: { data: unknown; error: unknown }) => {
          if (error) return; // best-effort; transient errors don't evict us.
          // An answer about a lock this window no longer holds (it stepped back, tapped Done, took another) changes nothing.
          if (lockIdRef.current !== lid) return;
          const env = data as { status?: string; last_heartbeat_at?: string };
          if (env?.status === 'lost') {
            setLockId(null);
            // Not this person's name: whoever holds it now is someone else (presence names them, or "Someone else").
            setHolderLabel(null);
            setHolderHeartbeatAt(null);
            // 🔁 Who has it now is not known here: this window may have been away past the 90 s line (the Mac app hidden,
            // the phone locked — then the row is still this person's), this person's other window may have let it go, or
            // a co-planner took it. `lost`, not `held`: with no name and no heartbeat, `held` never offered Take over and
            // every touch said "try again in a moment" for ever. A touch asks the server, which knows (`touchAsksAgain`).
            setWhy('lost');
            setStatus('view_only');
            // 🪟 …and this window's claim goes with the lock: kept, its person's other windows would say "you're editing
            // in another window" while a co-planner holds it, and never show their name or the stale "Take over".
            setClaimSince(null);
          } else if (env?.last_heartbeat_at) {
            setHolderHeartbeatAt(env.last_heartbeat_at);
            const offset = serverClockOffset(env.last_heartbeat_at, Date.now());
            if (offset !== null) serverOffsetRef.current = offset;
          }
        });
    }, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [status, lockId]);

  // Release on unmount + on pagehide (tab close / navigation). pagehide fires a
  // best-effort release so the lock frees promptly instead of waiting out the
  // 90s stale window. NOTE: this is genuinely best-effort — the Supabase rpc()
  // is a normal fetch with no keepalive flag set (the supabase-js client doesn't
  // expose a per-call keepalive option, and sendBeacon can't carry the Supabase
  // auth header), so the browser MAY drop the request mid-unload. The real,
  // guaranteed backstop is the server-side 90s stale-takeover: even if this
  // release never lands, the lock self-expires and a peer can take over. The
  // unmount path (SPA navigation, view toggle) is reliable; only true tab-close
  // depends on the stale window.
  useEffect(() => {
    const releaseNow = () => {
      const lid = lockIdRef.current;
      if (!lid) return;
      // Best-effort release; no keepalive (see note above) — the 90s server
      // stale-takeover is the real backstop if this is dropped during unload.
      void giveBack(lid);
      lockIdRef.current = null;
    };
    const onPageHide = () => releaseNow();
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      // 🪑 A second surface of the SAME person's lock (the 3D lab drawn beside
      // the 2D editor in the Maker's Details) does not release on unmount: the
      // lock row is per person, so releasing it here would drop the editor
      // still open beside it to view-only. That editor releases it itself.
      if (releaseOnUnmountRef.current) releaseNow();
      else lockIdRef.current = null;
    };
  }, []);

  // When view-only, poll the holder's freshness lightly so the "Take over"
  // button appears once their heartbeat crosses the 90s stale line. The actual
  // takeover is still a user click on acquire() (the DB grants it iff the peer
  // is genuinely stale server-side). Staleness is computed from the FRESHEST
  // heartbeat we know: our own frozen acquire-envelope value (holderHeartbeatAt)
  // is only captured ONCE and goes stale in our state — but the editor feeds the
  // holder's LIVE presence heartbeat back in via liveHolderHeartbeatAt, which the
  // holder re-broadcasts on every 30s heartbeat. Taking max() of the two means a
  // live holder keeps us in view_only; only a holder who has actually gone silent
  // for >90s (no fresh presence beat) crosses the stale line.
  useEffect(() => {
    if (status !== 'view_only' && status !== 'stale_takeover_available') return;
    // 🪟 This person's own other window holds it: nobody to wait out, a touch takes it back.
    if (why === 'elsewhere') return;
    const tick = () => {
      // Newest of the frozen envelope value and the live presence value.
      const frozenMs = holderHeartbeatAt ? new Date(holderHeartbeatAt).getTime() : NaN;
      const liveMs = liveHolderHeartbeatAt ? new Date(liveHolderHeartbeatAt).getTime() : NaN;
      const freshestMs = Math.max(
        Number.isNaN(frozenMs) ? -Infinity : frozenMs,
        Number.isNaN(liveMs) ? -Infinity : liveMs,
      );
      if (!Number.isFinite(freshestMs)) return; // no heartbeat known either way
      const ageMs = Date.now() - freshestMs;
      setStatus((s) => {
        if (s !== 'view_only' && s !== 'stale_takeover_available') return s;
        return ageMs > 90_000 ? 'stale_takeover_available' : 'view_only';
      });
    };
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, [status, why, holderHeartbeatAt, liveHolderHeartbeatAt]);

  // Drop to view-only on a server-reported lock loss (see SeatingLock.notifyLost).
  // We clear our lock id and flip out of 'editing'; the view-only freshness poll
  // above then governs when a takeover becomes available again.
  const notifyLost = useCallback(() => {
    setStatus((s) => (s === 'editing' || s === 'acquiring' ? 'view_only' : s));
    // 🔁 Holder unknown (see the heartbeat's `lost`): a touch asks again.
    setWhy('lost');
    setLockId(null);
    setHolderLabel(null);
    lockIdRef.current = null;
    // 🪟 The server refused this window's lock: it claims nothing now (see the heartbeat's `lost`).
    setClaimSince(null);
  }, []);

  const release = useCallback(() => {
    const lid = lockIdRef.current;
    if (!lid) return;
    const stamp = claimRef.current;
    lockIdRef.current = null;
    setLockId(null);
    // This person no longer holds it: a holder named from here would be their own name ("Ice is editing · Take over").
    setHolderLabel(null);
    setHolderHeartbeatAt(null);
    setWhy(null);
    setStatus('idle');
    // 🪟 The claim goes only once the writes have landed and the row is gone, so another window of this person that is
    // following live keeps following until then. It does NOT stop a touch there from re-taking the row while this
    // release is in flight (that window is `elsewhere`, and a touch asks at once): the release then deletes the row the
    // touch refreshed, and that window's next write or heartbeat drops it to view-only and withdraws its claim.
    void giveBack(lid)
      .catch(() => undefined)
      .then(() => setClaimSince((s) => (s === stamp ? null : s)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- giveBack reads refs only
  }, []);

  // ── 🪟 This person's other windows ───────────────────────────────────────────────────────────────────────────────
  // Two ears: presence (another DEVICE — `seeWindows`, fed by the editor's presence hook) and this browser's own
  // channel (another TAB — instant, and it works with no socket at all). Each list is set only when it changed.
  const [seenWindows, setSeenWindows] = useState<readonly WindowClaim[]>(NO_WINDOWS);
  const seenRef = useRef(seenWindows);
  const seeWindows = useCallback((next: readonly WindowClaim[]) => {
    if (sameWindows(seenRef.current, next)) return;
    seenRef.current = next;
    setSeenWindows(next);
  }, []);
  const [heardWindows, setHeardWindows] = useState<readonly WindowClaim[]>(NO_WINDOWS);
  const heardRef = useRef(heardWindows);
  const tabsRef = useRef<BroadcastChannel | null>(null);
  const personId = opts?.personId ?? null;
  useEffect(() => {
    if (!personId || typeof BroadcastChannel === 'undefined') return;
    let tabs: BroadcastChannel;
    try {
      tabs = new BroadcastChannel(windowChannelName(eventId, personId));
    } catch {
      return;
    }
    const say = (m: WindowMessage) => {
      try {
        tabs.postMessage(m);
      } catch {
        // closed while unloading — presence still carries the claim
      }
    };
    tabs.onmessage = (e: MessageEvent) => {
      const m = readWindowMessage(e.data);
      if (!m || m.id === windowId) return;
      if (m.kind === 'hello') say({ kind: 'claim', id: windowId, since: claimRef.current });
      const next = windowsAfterMessage(heardRef.current, m);
      if (next === heardRef.current) return;
      heardRef.current = next;
      setHeardWindows(next);
    };
    tabsRef.current = tabs;
    say({ kind: 'hello', id: windowId });
    const onPageHide = () => say({ kind: 'gone', id: windowId });
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      say({ kind: 'gone', id: windowId });
      tabsRef.current = null;
      tabs.close();
    };
  }, [eventId, personId, windowId]);
  // Every change of this window's claim is told to this browser's other tabs.
  useEffect(() => {
    try {
      tabsRef.current?.postMessage({ kind: 'claim', id: windowId, since: claimSince } satisfies WindowMessage);
    } catch {
      // closed while unloading
    }
  }, [claimSince, windowId]);

  const otherWindows = useMemo(() => mergeWindows(seenWindows, heardWindows), [seenWindows, heardWindows]);
  // A window that held the edit let it go → the live refresh reads the plan once (what it wrote on the way out landed
  // while this window was editing, or idle — not listening).
  const [windowsLetGo, setWindowsLetGo] = useState(0);
  const lastWindowsRef = useRef<readonly WindowClaim[]>(NO_WINDOWS);
  useEffect(() => {
    const prev = lastWindowsRef.current;
    lastWindowsRef.current = otherWindows;
    if (aWindowLetGo(prev, otherWindows)) setWindowsLetGo((n) => n + 1);
  }, [otherWindows]);

  // 🛌 The times this window stepped back having heard the newer claim late (it wrote nothing — see below).
  const [steppedBackLate, setSteppedBackLate] = useState(0);

  // The newest claim keeps the edit (`windowStep`).
  useEffect(() => {
    const mine: WindowClaim = { id: windowId, since: claimSince };
    const step = windowStep({ status, why, claim: mine }, otherWindows);
    if (step === 'step_back') {
      // What this window had not saved is written first — still this person's lock, so the server takes it — and
      // the row is NOT released: the newer window holds it. The claim stays out until those writes have answered,
      // so the newer window reads the plan once after them (`windowsLetGo`).
      // 🛌 …unless this window heard the newer claim LATE (the lid was shut, the tab frozen, the socket gone while the
      // other window edited and saved): then its unsaved moves are older than those saves, and writing them would put
      // the plan back with nobody told. Nothing is written; the editor drops them and says so (`steppedBackLate`).
      const stamp = claimRef.current;
      const late = heardLate(firstNewerClaim(mine, otherWindows), Date.now() + serverOffsetRef.current);
      const settle = late ? Promise.resolve() : beforeReleaseRef.current?.() ?? Promise.resolve();
      lockIdRef.current = null;
      setLockId(null);
      setHolderLabel(null);
      setHolderHeartbeatAt(null);
      setWhy('elsewhere');
      setStatus('view_only');
      if (late) setSteppedBackLate((n) => n + 1);
      void Promise.resolve(settle)
        .catch(() => undefined)
        .then(() => setClaimSince((s) => (s === stamp ? null : s)));
    } else if (step === 'look_only') {
      setHolderLabel(null);
      setWhy('elsewhere');
      setStatus('view_only');
    } else if (step === 'free') {
      // This person's own name is never "the holder" here (the 3D room would say "<own name> is editing · Take over").
      setHolderLabel(null);
      setWhy(null);
      setStatus('idle');
    }
  }, [status, why, claimSince, otherWindows, windowId]);

  const windowClaim = useMemo<WindowClaim>(() => ({ id: windowId, since: claimSince }), [windowId, claimSince]);

  return {
    status,
    lockId,
    holderLabel,
    holderHeartbeatAt,
    acquire,
    notifyLost,
    release,
    why,
    window: windowClaim,
    seeWindows,
    windowsLetGo,
    steppedBackLate,
  };
}
