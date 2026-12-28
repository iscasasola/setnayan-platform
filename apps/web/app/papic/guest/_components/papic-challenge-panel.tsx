'use client';

// Papic Games — the guest Papic Challenges on the capture surface (spec §5#3).
//
// 🏆 THE GAME BOARD (owner-approved 2026-12-05, `prototypes/papic_challenges_fun_2026-12-05_fable.html`, v10):
//   · the Challenges pill in the camera's top bar ("Challenges · 7 left", a nudge dot while there is something to play)
//     opens the BOARD — two columns of tiles coloured by type, a score ring and ten stamps;
//   · "Pick one. Your next shot plays it." Play arms a challenge: the pill GROWS into the LIVE banner over the top of
//     the viewfinder (tucks back after 4 s), the camera's mode and clip length are locked to what it needs (only
//     cancel unlocks), and the shutter breathes in the challenge's colour;
//   · the next shot of that kind completes it: a green ripple on the shutter, the banner flips to "Challenge done",
//     then the WIN card (medal, confetti, tally, stamps, Next up), and the stamp lands on the board tile.
//
// SELECT → COMMENCE → RETAKE (owner 2026-07-23) is unchanged underneath: a cleared challenge shows "Retake"; the next
// shot REPLACES the attachment (papic_complete_mission upserts one row per (mission, guest)). Points are metered at
// CAPTURE time and never refunded on a retake — nothing here touches the meter.
//
// The §4 share consent is a SEPARATE, PER-VENDOR tap asked on the win card once a VENDOR mission is done ("Share
// this photo with <vendor>?", §4.1), and the board's "Booth photos" rows are its RA 10173 §16 withdrawal path
// (Shared ⇄ Private, anytime). CONSENT IS PER PHOTO: every completion (first shot AND every retake) posts
// consentToShare:false, and the RPC's upsert overwrites the stored consent — so a retake RESETS sharing to private
// and the ask is fresh for the NEW artifact.
//
// The win shows at the shutter (the shot is safe on the phone the moment it is taken); the completion itself is
// posted when THAT shot is recorded by the uploader (`recorded(shotId, captureId)`), so an offline shot completes
// when the signal comes back. A refused completion takes the stamp back and says so.
//
// Flag-gated (papicGamesEnabled) — renders nothing until NEXT_PUBLIC_PAPIC_GAMES_V1 is on. guest_id is never touched
// here: every endpoint derives it from the setnayan_guest_session cookie server-side.

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Sheet } from '@/app/_components/sheet';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { papicGamesEnabled } from '@/lib/papic-games-flag';
import {
  MISSION_TYPE_LABELS,
  boardPhrase,
  challengeNeed,
  challengeTitle,
  missionProgress,
  needWords,
  sortGuestMissions,
  type ChallengeNeed,
  type GuestMissionRow,
  type PapicMissionType,
} from '@/lib/papic-missions';
import { formatCount } from '@/lib/format-number';
import { StoryDoor } from './story-door';
import { EASE_SETTLE, MOVE_MS, RISE_MS_STANDARD } from '@/lib/motion-table';
// The `.pc-*` stylesheet is imported by every ROUTE that draws these pieces (guest and seat camera, the Event Hub's
// layout, Memories, the dev lab) — never here: the Event Hub body is server-rendered by plain `tsx` in e2e, which cannot
// load a .css import.

/** How long the LIVE banner stays open before it tucks back into the pill (prototype). */
const BANNER_MS = 4000;
/** Green ripple on the shutter → the banner flips to its seal → the win card (prototype). */
const SEAL_AFTER_MS = 200;
const WIN_AFTER_MS = 900;
/** On the board after a win: the score fills, then the done tile slides to the done group (prototype). */
const SCORE_BUMP_MS = 420;
const TILE_SLIDE_MS = 1500;

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const reducedMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The armed (live) challenge, surfaced so the camera can lock its mode and dress its shutter. */
export type ArmedChallenge = {
  missionId: string;
  prompt: string;
  title: string;
  type: PapicMissionType;
  need: ChallengeNeed;
  /** True when re-arming a cleared challenge (the new shot replaces the old). */
  retake: boolean;
};

type Input = {
  /** Reports the armed challenge (or null). */
  onArmedChange?: (armed: ArmedChallenge | null) => void;
  /**
   * 🏆 A SEAT camera's challenges, read by its page (`fetchSeatChallenges`) — live fault 1 Dec 2026: the owner's own
   * camera showed none while his event had a full board. A seat is not a guest session, so nothing is fetched here
   * and nothing is completed: on a seat the challenges are PROMPTS — pick one and it rides over the camera for the
   * next shot. Absent/null = the guest camera (its own fetch, completion and sharing).
   */
  seatBoard?: { missions: GuestMissionRow[]; paused: boolean } | null;
};

export type GuestChallenges = ReturnType<typeof useGuestChallenges>;

function toArmed(m: GuestMissionRow, retake: boolean): ArmedChallenge {
  return { missionId: m.mission_id, prompt: m.prompt, title: challengeTitle(m), type: m.mission_type, need: challengeNeed(m), retake };
}

/**
 * The challenges' state and actions. Hard flag gate: with NEXT_PUBLIC_PAPIC_GAMES_V1 off nothing is fetched and
 * `ready` stays false, so neither the pill nor the board draws.
 */
export function useGuestChallenges({ onArmedChange, seatBoard = null }: Input) {
  // 🏆 A seat's board arrives from its page; the guest camera fetches its own.
  const promptOnly = seatBoard !== null;
  const enabled = papicGamesEnabled() && !promptOnly;
  const [missions, setMissions] = useState<GuestMissionRow[] | null>(seatBoard ? seatBoard.missions : null);
  // ⏸ The coordinator has quieted the challenges so the room can watch the moment (owner 2026-09-01). NOT a reason
  // to empty this list: the board stays exactly as it is and this drives a notice over it. An empty board would be
  // byte-identical to a celebration with no challenges at all.
  const [paused, setPaused] = useState(seatBoard?.paused === true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState<ArmedChallenge | null>(null);
  // The LIVE banner is tucked back into the pill (after 4 s, a tap on it, or a clip starting).
  const [collapsed, setCollapsed] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  // The banner's "Challenge done" flip, between the ripple and the win card.
  const [sealing, setSealing] = useState<ArmedChallenge | null>(null);
  const [won, setWon] = useState<{ missionId: string; isNew: boolean } | null>(null);
  // The challenge just won, whose stamp lands on its tile the next time the board opens.
  const [fresh, setFresh] = useState<string | null>(null);
  // Missions a shot has played, waiting for that shot to be recorded (shot id → the challenge it plays).
  const pendingRef = useRef(new Map<string, ArmedChallenge>());
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const later = useCallback((key: string, ms: number, fn: () => void) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(fn, ms);
  }, []);
  useEffect(() => {
    const t = timers.current;
    return () => Object.values(t).forEach(clearTimeout);
  }, []);
  const onArmedChangeRef = useRef(onArmedChange);
  useEffect(() => {
    onArmedChangeRef.current = onArmedChange;
  }, [onArmedChange]);
  useEffect(() => {
    onArmedChangeRef.current?.(armed);
  }, [armed]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/papic/guest-missions', { cache: 'no-store' });
      if (!res.ok) return;
      const json = (await res.json()) as { missions?: GuestMissionRow[]; paused?: boolean };
      setMissions(Array.isArray(json.missions) ? json.missions : []);
      // The route always sends this; `=== true` keeps an older cached response (or a field the route omitted) from
      // reading as "paused" and quieting a board nobody paused.
      setPaused(json.paused === true);
    } catch {
      // best-effort — a fetch hiccup just leaves the board as it was.
    }
  }, []);

  useEffect(() => {
    if (enabled) void refresh();
  }, [enabled, refresh]);

  // 🫧 The banner SHRINKS back into the pill's seat (prototype `shrinkBanner`: the move speed, settle), then the pill
  // takes over. A newer open (`morph` moved on) wins over a shrink still in flight. Reduced motion: it just tucks.
  const morph = useRef(0);
  const shrinkIntoPill = useCallback(() => {
    const token = ++morph.current;
    const card = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-banner-card]');
    const pill = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-camera-challenge] [data-pill]');
    if (reducedMotion() || !card || !pill || typeof card.animate !== 'function') {
      setCollapsed(true);
      return;
    }
    const p = pill.getBoundingClientRect();
    const b = card.getBoundingClientRect();
    if (!b.width || !b.height) {
      setCollapsed(true);
      return;
    }
    const anim = card.animate(
      [
        { transformOrigin: '0 0', transform: 'none', opacity: 1 },
        { transformOrigin: '0 0', transform: `translate(${p.left - b.left}px, ${p.top - b.top}px) scale(${p.width / b.width}, ${p.height / b.height})`, opacity: 0.15 },
      ],
      { duration: MOVE_MS, easing: EASE_SETTLE, fill: 'forwards' },
    );
    anim.onfinish = () => {
      if (morph.current === token) setCollapsed(true);
      anim.cancel();
    };
  }, []);
  const tuck = useCallback(() => {
    clearTimeout(timers.current.tuck);
    shrinkIntoPill();
  }, [shrinkIntoPill]);
  /** The pill, tapped while a challenge is live: the banner grows back out of it for another 4 s. */
  const showBanner = useCallback(() => {
    morph.current += 1;
    setCollapsed(false);
    later('tuck', BANNER_MS, shrinkIntoPill);
  }, [later, shrinkIntoPill]);

  const arm = useCallback(
    (m: GuestMissionRow, retake: boolean) => {
      setArmed(toArmed(m, retake));
      setBoardOpen(false);
      setWon(null);
      setFresh(null);
      setError(null);
      morph.current += 1;
      setCollapsed(false);
      later('tuck', BANNER_MS, shrinkIntoPill);
    },
    [later, shrinkIntoPill],
  );

  const disarm = useCallback(() => {
    clearTimeout(timers.current.tuck);
    morph.current += 1;
    setArmed(null);
    setCollapsed(false);
  }, []);

  const post = useCallback(
    async (target: ArmedChallenge, captureId: string) => {
      setBusyId(target.missionId);
      try {
        const res = await fetch('/api/papic/guest-complete-mission', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          // §4 — consent is per photo and re-asked fresh; the RPC upsert resets any previous share on a retake.
          body: JSON.stringify({ missionId: target.missionId, captureId, consentToShare: false }),
        });
        if (!res.ok) throw new Error(String(res.status));
      } catch {
        setError(`Couldn’t save “${target.title}”. Play it again to retake.`);
      } finally {
        setBusyId(null);
        // The server's board either way: a refused completion takes the optimistic stamp back.
        await refresh();
      }
    },
    [refresh],
  );

  /** The challenge a shot of this kind plays right now, or null: the camera keeps it with the shot. */
  const plays = useCallback(
    (kind: 'photo' | 'clip'): string | null => (!promptOnly && !paused && armed?.need.kind === kind ? armed.missionId : null),
    [armed, paused, promptOnly],
  );

  /**
   * The shutter fired. With a live challenge of this kind the shot plays it: the win shows now, and the completion
   * is counted when this shot is recorded. Returns true when the shot won (the camera plays the green ripple).
   */
  const shot = useCallback(
    (kind: 'photo' | 'clip', shotId: string): boolean => {
      if (!armed || paused || armed.need.kind !== kind) return false;
      const target = armed;
      clearTimeout(timers.current.tuck);
      // A seat's prompt is answered by the shot itself — there is no guest to complete it for. It clears.
      if (promptOnly) {
        setArmed(null);
        return false;
      }
      pendingRef.current.set(shotId, target);
      const isNew = !(missions ?? []).find((m) => m.mission_id === target.missionId)?.completed;
      setMissions((list) => list?.map((m) => (m.mission_id === target.missionId ? { ...m, completed: true, consent_shared: false } : m)) ?? list);
      const showWin = () => {
        setSealing(null);
        setWon({ missionId: target.missionId, isNew });
        setFresh(isNew ? target.missionId : null);
      };
      if (reducedMotion()) {
        setArmed(null);
        showWin();
        return true;
      }
      later('seal', SEAL_AFTER_MS, () => {
        setArmed(null);
        setSealing(target);
        later('win', WIN_AFTER_MS, showWin);
      });
      return true;
    },
    [armed, paused, promptOnly, missions, later],
  );

  /**
   * The uploader recorded a shot. `counted`: the server counted its challenge with the shot, so only the board is read
   * again. A shot this page played that was not counted is posted once, as before (it says so if that is refused).
   */
  const recorded = useCallback(
    (shotId: string, captureId: string, counted: boolean) => {
      const target = pendingRef.current.get(shotId);
      pendingRef.current.delete(shotId);
      if (counted) void refresh();
      else if (target) void post(target, captureId);
    },
    [post, refresh],
  );

  // Grant OR withdraw the per-vendor share on a completed mission (§4.1 / §16).
  const setShare = useCallback(
    async (missionId: string, consent: boolean) => {
      setBusyId(missionId);
      setError(null);
      try {
        const res = await fetch('/api/papic/guest-mission-consent', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ missionId, consent }),
        });
        if (!res.ok) {
          setError('Couldn’t update sharing. Try again.');
          return false;
        }
        await refresh();
        return true;
      } catch {
        setError('Couldn’t update sharing. Try again.');
        return false;
      } finally {
        setBusyId(null);
      }
    },
    [refresh],
  );

  const openBoard = useCallback(() => {
    setWon(null);
    setBoardOpen(true);
  }, []);
  const closeBoard = useCallback(() => {
    setBoardOpen(false);
    setFresh(null);
  }, []);
  const closeWin = useCallback(() => setWon(null), []);

  const ready = (enabled || (promptOnly && papicGamesEnabled())) && !!missions && missions.length > 0;
  // While paused nothing is live (the board stays; the lock lets go).
  const live = paused ? null : armed;
  return {
    ready,
    promptOnly,
    missions: missions ?? [],
    paused,
    armed: live,
    collapsed,
    sealing,
    won,
    fresh,
    boardOpen,
    busyId,
    error,
    arm,
    disarm,
    tuck,
    showBanner,
    plays,
    shot,
    recorded,
    setShare,
    openBoard,
    closeBoard,
    closeWin,
    clearError: () => setError(null),
  };
}

/* ------------------------------------------------------------------------------------------------------------------
 * Drawn icons (prototype) — one per real mission type, plus the few the board uses. No emoji glyphs.
 * ---------------------------------------------------------------------------------------------------------------- */

export function TypeIcon({ type }: { type: PapicMissionType }) {
  switch (type) {
    case 'video_greeting':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden>
          <path d="M4 5h16v11H9l-5 4V5z" />
          <path d="M10.5 8v5l4-2.5-4-2.5z" fill="currentColor" />
        </svg>
      );
    case 'toast_or_dance':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 18V5l11-2v13" />
          <circle cx="6" cy="18" r="3" fill="currentColor" />
          <circle cx="17" cy="16" r="3" fill="currentColor" />
        </svg>
      );
    case 'vendor_booth':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden>
          <path d="M3 9l1.5-5h15L21 9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M5 12v8h14v-8M10 20v-5h4v5" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M12 2.5l2.6 6.3 6.8.6-5.2 4.5 1.6 6.6L12 17l-5.8 3.5 1.6-6.6-5.2-4.5 6.8-.6L12 2.5z" />
        </svg>
      );
  }
}

export const Ic = {
  photo: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx="12" cy="13" r="3" />
    </svg>
  ),
  clip: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden>
      <rect x="2" y="6" width="14" height="12" rx="2" />
      <path d="m16 10 6-3v10l-6-3" />
    </svg>
  ),
  play: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7 4v16l14-8L7 4z" />
    </svg>
  ),
  redo: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5" />
    </svg>
  ),
  check: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12.5 10 17.5 19.5 7" />
    </svg>
  ),
  close: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  ),
  up: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 15l6-6 6 6" />
    </svg>
  ),
  lock: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  ),
  globe: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
    </svg>
  ),
  trophy: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  ),
  pause: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 9v6M14 9v6" />
    </svg>
  ),
  bolt: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />
    </svg>
  ),
};

const NeedIcon = ({ need }: { need: ChallengeNeed }) => (need.kind === 'clip' ? <Ic.clip /> : <Ic.photo />);

/** The board chip: a booth says "Booth"; otherwise what the camera needs ("Photo" · "5s clip"). */
function boardNeed(m: GuestMissionRow): string {
  return m.mission_type === 'vendor_booth' ? 'Booth' : needWords(challengeNeed(m));
}

/* ------------------------------------------------------------------------------------------------------------------
 * The pill (top bar) and the LIVE banner (over the viewfinder) — one object
 * ---------------------------------------------------------------------------------------------------------------- */

/** "Challenges · 7 left" · "Paused · 3/10" · LIVE + the challenge's title. Opens the board, or re-shows the banner. */
export function ChallengesPill({ c }: { c: GuestChallenges }) {
  if (!c.ready) return null;
  const { done, total } = missionProgress(c.missions);
  const left = c.promptOnly ? total : total - done;
  const a = c.armed;
  const label = a
    ? `Live challenge: ${a.title}. Show it`
    : c.paused
      ? 'Challenges are paused. Open the board'
      : `Challenges, ${formatCount(left)} left. Open the board`;
  return (
    <>
      <button
        type="button"
        className="pc-chal"
        data-camera-challenge=""
        aria-haspopup="dialog"
        aria-expanded={a ? !c.collapsed : c.boardOpen}
        aria-label={label}
        onClick={() => (a ? c.showBanner() : c.openBoard())}
      >
        <i data-pill="">
          {a ? (
            <>
              <span className="pc-pm">
                <TypeIcon type={a.type} />
              </span>
              <span className="pc-live-w">Live</span>
              <span className="pc-lbl">{a.title}</span>
            </>
          ) : (
            <>
              {c.paused ? <Ic.pause /> : <Ic.trophy />}
              <span className="pc-nudge" aria-hidden />
              <span className="pc-lbl">
                {c.paused ? (
                  `Paused · ${formatCount(done)}/${formatCount(total)}`
                ) : left === 0 ? (
                  'Challenges · all done'
                ) : (
                  <>
                    Challenges · <b>{formatCount(left)} left</b>
                  </>
                )}
              </span>
              <span className="pc-dd" aria-hidden>
                <Ic.up />
              </span>
            </>
          )}
        </i>
      </button>
      {a ? (
        <button type="button" className="pc-chalx" aria-label="Cancel the challenge" onClick={c.disarm}>
          <i>
            <Ic.close />
          </i>
        </button>
      ) : null}
    </>
  );
}

/** The banner card itself — also the host's "On the camera" preview. */
export function ChallengeBannerCard({
  a,
  sealed = false,
  children,
  onMain,
  why,
}: {
  a: Pick<ArmedChallenge, 'title' | 'prompt' | 'type' | 'need'>;
  sealed?: boolean;
  children?: ReactNode;
  onMain?: () => void;
  why?: string;
}) {
  const body = (
    <>
      <span className="pc-afull">
        <span className="pc-astrip">
          <span className="pc-live">Live</span>
          {why ? <span className="pc-why">{why}</span> : null}
          <span className="pc-needc">
            <NeedIcon need={a.need} />
            {needWords(a.need)}
          </span>
        </span>
        <span className="pc-abody">
          <span className="pc-amed">
            <TypeIcon type={a.type} />
          </span>
          <span className="pc-atxt">
            {a.title ? <b className="pc-atitle">{a.title}</b> : <span className="pc-ghost" />}
            {a.prompt ? <span className="pc-aprompt">{a.prompt}</span> : <span className="pc-ghost" data-short="" />}
          </span>
        </span>
      </span>
      {sealed ? (
        <span className="pc-aseal" role="status">
          <span>
            <Ic.check />
          </span>
          Challenge done
        </span>
      ) : null}
    </>
  );
  return (
    <div className="pc-acard" data-banner-card="">
      {onMain ? (
        <button
          type="button"
          className="pc-amain"
          onClick={onMain}
          aria-label={`Live challenge: ${a.prompt} ${MISSION_TYPE_LABELS[a.type] ?? 'Challenge'}, ${needWords(a.need)}. Tap to tuck it away`}
        >
          {body}
        </button>
      ) : (
        <div className="pc-amain">{body}</div>
      )}
      {children}
    </div>
  );
}

/** The LIVE banner over the top of the viewfinder: grows out of the pill, tucks back into it. The frame never moves. */
export function ChallengeBanner({ c }: { c: GuestChallenges }) {
  const show = c.sealing ?? c.armed;
  const wrap = useRef<HTMLDivElement>(null);
  const open = !!c.armed && !c.collapsed;
  // Grow out of the pill's seat (FLIP from the pill's box) each time the banner opens.
  useIsoLayoutEffect(() => {
    if (!open || reducedMotion()) return;
    const card = wrap.current?.querySelector<HTMLElement>('[data-banner-card]');
    const pill = document.querySelector<HTMLElement>('[data-camera-challenge] [data-pill]');
    if (!card || !pill || typeof card.animate !== 'function') return;
    const p = pill.getBoundingClientRect();
    const b = card.getBoundingClientRect();
    if (!b.width || !b.height) return;
    card.animate(
      [
        { transformOrigin: '0 0', transform: `translate(${p.left - b.left}px, ${p.top - b.top}px) scale(${p.width / b.width}, ${p.height / b.height})`, opacity: 0.35 },
        { transformOrigin: '0 0', transform: 'none', opacity: 1 },
      ],
      { duration: MOVE_MS, easing: EASE_SETTLE },
    );
  }, [open, c.armed?.missionId]);
  if (!show) return null;
  return (
    <div className="pc-armed" ref={wrap}>
      <ChallengeBannerCard a={show} sealed={!!c.sealing} why={show.retake ? 'Retake' : 'Next shot counts'} onMain={c.tuck}>
        <button type="button" className="pc-achange" aria-label="Change the challenge: open the board" onClick={c.openBoard}>
          Change
          <Ic.up />
        </button>
        <button type="button" className="pc-cancel" aria-label="Cancel the challenge" onClick={c.disarm}>
          <i>
            <Ic.close />
          </i>
        </button>
      </ChallengeBannerCard>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------------------------
 * The board
 * ---------------------------------------------------------------------------------------------------------------- */

type TileState = 'play' | 'on' | 'done';

/** One tile: type band + medallion + title + need chip + Play / Retake / Cancel. `plain` = the host's preview. */
/** The face of a board tile — band, medallion, DONE stamp, title, what it needs, and (unless `plain`) its verb. Shared by
 *  the guest board and the host's challenge slots, so both draw one tile. */
export function TileFace({
  type,
  title,
  need,
  state = 'play',
  plain = false,
}: {
  type: PapicMissionType;
  title: string;
  need: { words: string; need: ChallengeNeed };
  state?: TileState;
  plain?: boolean;
}) {
  return (
    <>
      <span className="pc-band" aria-hidden>
        <span className="pc-wm">
          <TypeIcon type={type} />
        </span>
      </span>
      <span className="pc-med" aria-hidden>
        <TypeIcon type={type} />
      </span>
      <span className="pc-stamp" aria-hidden>
        <Ic.check />
        DONE
      </span>
      <span className="pc-tbody">
        <span className="pc-ttitle">
          {title || (
            <>
              <span className="pc-ghost" />
              <span className="pc-ghost" data-short="" />
            </>
          )}
        </span>
        <span className="pc-tfoot">
          <span className="pc-need">
            <NeedIcon need={need.need} />
            {need.words}
          </span>
          {plain ? null : (
            <span className="pc-go" aria-hidden>
              {state === 'on' ? (
                <b>Cancel</b>
              ) : state === 'done' ? (
                <>
                  <Ic.redo />
                  <b>Retake</b>
                </>
              ) : (
                <>
                  <Ic.play />
                  <b>Play</b>
                </>
              )}
            </span>
          )}
        </span>
      </span>
    </>
  );
}

export function ChallengeTile({
  type,
  title,
  need,
  state = 'play',
  landing = false,
  disabled = false,
  plain = false,
  onPress,
  id,
}: {
  type: PapicMissionType;
  title: string;
  need: { words: string; need: ChallengeNeed };
  state?: TileState;
  landing?: boolean;
  disabled?: boolean;
  plain?: boolean;
  onPress?: () => void;
  id?: string;
}) {
  const inner = <TileFace type={type} title={title} need={need} state={state} plain={plain} />;
  const cls = `pc-tile pc-k-${type}`;
  if (plain) return <div className={cls}>{inner}</div>;
  return (
    <button
      type="button"
      className={cls}
      data-tile={id}
      data-done={state === 'done' ? '' : undefined}
      data-on={state === 'on' ? '' : undefined}
      data-landing={landing ? '' : undefined}
      disabled={disabled}
      onClick={onPress}
      aria-label={`${title}. ${MISSION_TYPE_LABELS[type] ?? 'Challenge'}, ${need.words}. ${
        state === 'on' ? 'Live now, tap to cancel' : state === 'done' ? 'Done, tap to retake' : 'Tap to play'
      }`}
    >
      {inner}
    </button>
  );
}

function Stamps({ done, total, fresh }: { done: number; total: number; fresh: boolean }) {
  return (
    <div className="pc-stamps" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} data-on={i < done ? '' : undefined} data-new={fresh && i === done - 1 ? '' : undefined}>
          <Ic.check />
        </i>
      ))}
    </div>
  );
}

const RING = 169.6; // 2π·27

/** The game board: score ring, stamps, "Pick one…", the paused notice, the tiles, the booth sharing rows. */
export function ChallengeBoard({ c }: { c: GuestChallenges }) {
  const titleId = useId();
  const tilesRef = useRef<HTMLDivElement>(null);
  // The just-won tile: its stamp lands where it was, the score fills, then it slides to the done group.
  const [landing, setLanding] = useState<string | null>(null);
  const [bumped, setBumped] = useState(true);
  const rects = useRef<Map<string, DOMRect> | null>(null);
  useEffect(() => {
    if (!c.boardOpen) return;
    if (!c.fresh || reducedMotion()) {
      setLanding(null);
      setBumped(true);
      return;
    }
    setLanding(c.fresh);
    setBumped(false);
    const bump = setTimeout(() => setBumped(true), SCORE_BUMP_MS);
    const slide = setTimeout(() => {
      const map = new Map<string, DOMRect>();
      tilesRef.current?.querySelectorAll<HTMLElement>('[data-tile]').forEach((t) => map.set(t.dataset.tile!, t.getBoundingClientRect()));
      rects.current = map;
      setLanding(null);
    }, TILE_SLIDE_MS);
    return () => {
      clearTimeout(bump);
      clearTimeout(slide);
    };
  }, [c.boardOpen, c.fresh]);
  // FLIP: after the landing tile joins the done group, every tile glides from where it was.
  useIsoLayoutEffect(() => {
    const old = rects.current;
    rects.current = null;
    if (!old || !tilesRef.current) return;
    tilesRef.current.querySelectorAll<HTMLElement>('[data-tile]').forEach((t) => {
      const o = old.get(t.dataset.tile!);
      if (!o || typeof t.animate !== 'function') return;
      const r = t.getBoundingClientRect();
      const dx = o.left - r.left;
      const dy = o.top - r.top;
      if (dx || dy) t.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: RISE_MS_STANDARD, easing: EASE_SETTLE });
    });
  }, [landing]);

  if (!c.ready) return null;
  const { done: doneAll, total } = missionProgress(c.missions);
  const done = c.promptOnly ? 0 : doneAll - (landing && !bumped ? 1 : 0);
  const isDone = (m: GuestMissionRow) => !c.promptOnly && m.completed && m.mission_id !== landing;
  const ordered = sortGuestMissions(c.missions.map((m) => (m.mission_id === landing ? { ...m, completed: false } : m)));
  const booths = c.promptOnly ? [] : c.missions.filter((m) => m.mission_type === 'vendor_booth' && m.completed && m.vendor_name);
  const paused = c.paused;
  return (
    <Sheet
      open={c.boardOpen}
      onClose={c.closeBoard}
      labelledById={titleId}
      head={
        <div className="pc-board">
          <div className="pc-bhead">
            <div className="pc-score">
              <div className="pc-sring" aria-hidden>
                <svg viewBox="0 0 64 64">
                  <circle className="pc-trk" cx="32" cy="32" r="27" fill="none" strokeWidth="7" />
                  <circle
                    className="pc-val"
                    cx="32"
                    cy="32"
                    r="27"
                    fill="none"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={RING}
                    strokeDashoffset={total ? RING * (1 - done / total) : RING}
                  />
                </svg>
                <span>
                  <b>{formatCount(done)}</b>
                  <small>/{formatCount(total)}</small>
                </span>
              </div>
              <div className="pc-t">
                <h2 id={titleId}>Papic Challenges</h2>
                <p>
                  {formatCount(done)} of {formatCount(total)} · <b>{boardPhrase(done, total)}</b>
                </p>
              </div>
              <button type="button" className="pc-close" aria-label="Close and go back to the camera" onClick={c.closeBoard}>
                <i>
                  <Ic.close />
                </i>
              </button>
            </div>
            <Stamps done={done} total={total} fresh={!!landing && bumped} />
            <p className="pc-how">
              <Ic.bolt />
              Pick one. Your next shot plays it.
            </p>
          </div>
          {/* ⏸ THE PAUSE HAS TO REACH THE PIXEL, OR IT IS NOTHING. A guest who opens this during the vows must be told
              why nothing is being asked — otherwise the quiet reads as a broken app. 🔴 The camera is deliberately NOT
              mentioned as unavailable, because it is not: photographing the moment is exactly what we want. */}
          {paused ? (
            <div className="pc-notice" role="status" data-challenge-paused="">
              <Ic.pause />
              <div>
                <b>Challenges are paused</b>
                <span>Everyone’s watching right now. Keep taking photos; these come back in a moment.</span>
              </div>
            </div>
          ) : null}
          {c.error ? (
            <p className="pc-notice" role="alert">
              <span>{c.error}</span>
            </p>
          ) : null}
        </div>
      }
      foot={
        paused ? (
          <div className="pc-bfoot pc-board">
            <button type="button" className="pc-btn" data-tone="main" data-full="" onClick={c.closeBoard}>
              Back to camera
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="pc-board">
        <div className="pc-bbody">
          <div className="pc-tiles" ref={tilesRef}>
            {ordered.map((m) => {
              const on = c.armed?.missionId === m.mission_id;
              const state: TileState = on ? 'on' : isDone(m) ? 'done' : 'play';
              return (
                <ChallengeTile
                  key={m.mission_id}
                  id={m.mission_id}
                  type={m.mission_type}
                  title={challengeTitle(m)}
                  need={{ words: boardNeed(m), need: challengeNeed(m) }}
                  state={state}
                  landing={m.mission_id === landing}
                  disabled={paused || c.busyId === m.mission_id}
                  onPress={() => (on ? c.disarm() : c.arm(m, m.completed))}
                />
              );
            })}
          </div>
          {booths.length > 0 ? (
            <div className="pc-booths">
              <h3 className="pc-cap">Booth photos</h3>
              {booths.map((m) => (
                <div className="pc-boothrow" key={m.mission_id}>
                  <span className="pc-n">{m.vendor_name}</span>
                  <button
                    type="button"
                    aria-pressed={m.consent_shared}
                    disabled={c.busyId === m.mission_id}
                    aria-label={`${m.consent_shared ? 'Shared with' : 'Private from'} ${m.vendor_name}. Tap to change`}
                    onClick={() => void c.setShare(m.mission_id, !m.consent_shared)}
                  >
                    <i>
                      {m.consent_shared ? (
                        <>
                          <Ic.check />
                          Shared
                        </>
                      ) : (
                        'Private'
                      )}
                    </i>
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------------------------------------------------------
 * Completed: the win card
 * ---------------------------------------------------------------------------------------------------------------- */

const CONFETTI_COLOURS = ['--color-mulberry', '--color-terracotta', '--color-ok', '--color-link', '--color-cam-dance'];

function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => {
        const ang = (i / 40) * Math.PI * 2 + Math.random() * 0.3;
        const d = 90 + Math.random() * 120;
        return {
          s: ['', 'c', 's'][i % 3],
          style: {
            background: `rgb(var(${CONFETTI_COLOURS[i % CONFETTI_COLOURS.length]}))`,
            '--dx': `${Math.round(Math.cos(ang) * d)}px`,
            '--dy': `${Math.round(Math.sin(ang) * d * 0.8)}px`,
            '--rot': `${Math.round(Math.random() * 900 - 450)}deg`,
            animationDelay: `${Math.round(Math.random() * 160)}ms`,
          } as CSSProperties,
        };
      }),
    [],
  );
  return (
    <div className="pc-confetti" aria-hidden>
      {bits.map((b, i) => (
        <i key={i} data-s={b.s || undefined} style={b.style} />
      ))}
    </div>
  );
}

function Medal() {
  return (
    <svg className="pc-medal" viewBox="0 0 96 96" aria-hidden>
      <path d="M30 4h15l7 26H38z" style={{ fill: 'rgb(var(--color-mulberry))' }} />
      <path d="M66 4H51l-7 26h14z" style={{ fill: 'rgb(var(--color-mulberry-700))' }} />
      <circle cx="48" cy="58" r="30" style={{ fill: 'var(--pc-card)' }} />
      <circle cx="48" cy="58" r="29" strokeWidth="3" style={{ fill: 'rgb(var(--color-terracotta) / 0.2)', stroke: 'var(--pc-gold)' }} />
      <circle cx="48" cy="58" r="21" fill="none" strokeWidth="1.5" strokeDasharray="2 4" style={{ stroke: 'var(--pc-gold)' }} />
      <path d="M37 58.5l8 8 14-15" fill="none" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: 'rgb(var(--color-ok))' }} />
    </svg>
  );
}

/**
 * "Challenge done!" — medal, confetti, the tally and stamps; a booth asks to share (Share is the main button, Keep
 * private the small text under it); otherwise Next up + See the board. Closing it hands back to the camera (which
 * offers the tag chip for the challenge shot).
 */
export function ChallengeWin({
  c,
  storyHref,
  noSignal = false,
  onClosed,
}: {
  c: GuestChallenges;
  storyHref?: string | null;
  /** Nothing gets through right now: the card says when the challenge counts. */
  noSignal?: boolean;
  onClosed?: () => void;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [answered, setAnswered] = useState<boolean | null>(null);
  const won = c.won;
  useEffect(() => setAnswered(null), [won?.missionId]);
  const close = useCallback(() => {
    c.closeWin();
    onClosed?.();
  }, [c, onClosed]);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  useModalA11y({ open: !!won && !!host, onClose: close, containerRef: ref });
  if (!won || !host) return null;
  const m = c.missions.find((x) => x.mission_id === won.missionId);
  if (!m) return null;
  const { done, total } = missionProgress(c.missions);
  const vendor = m.mission_type === 'vendor_booth' && m.vendor_name ? m.vendor_name : null;
  const asking = !!vendor && answered === null;
  const next = sortGuestMissions(c.missions).find((x) => !x.completed);
  const answer = async (share: boolean) => {
    if (share) {
      const ok = await c.setShare(m.mission_id, true);
      if (ok) setAnswered(true);
    } else setAnswered(false);
  };
  return createPortal(
    <div className="pc-winwrap">
      <div className="pc-backdrop" onClick={close} aria-hidden />
      <Confetti />
      <div className="pc-win" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
        <svg className="pc-rays" viewBox="0 0 220 150" fill="currentColor" aria-hidden>
          <path d="M110 70 96 0h28zM110 70 30 8l22-16zM110 70l80-62-22-16zM110 70 0 62l6-26zM110 70l110-8-6-26zM110 70 14 120l-10-24zM110 70l96 50 10-24z" />
        </svg>
        <button type="button" className="pc-close" aria-label="Close and go back to the camera" onClick={close}>
          <i>
            <Ic.close />
          </i>
        </button>
        <Medal />
        <h2 id={titleId}>{won.isNew ? 'Challenge done!' : 'Retake saved!'}</h2>
        <p className="pc-what">{challengeTitle(m)}</p>
        {noSignal ? (
          <p className="pc-tally" role="status">
            It counts when your {challengeNeed(m).kind === 'clip' ? 'clip' : 'photo'} is sent.
          </p>
        ) : null}
        <p className="pc-tally">
          {formatCount(done)} of {formatCount(total)} · {boardPhrase(done, total)}
        </p>
        <Stamps done={done} total={total} fresh={won.isNew} />
        {vendor ? (
          <div className="pc-ask">
            <p>{asking ? `Share this photo with ${vendor}?` : answered ? `Shared with ${vendor}.` : `Kept private from ${vendor}.`}</p>
            <small>{asking ? 'Private by default. The host gets your photos either way.' : 'You can change this anytime on the board.'}</small>
          </div>
        ) : null}
        <div className="pc-acts" data-ask={asking ? '' : undefined}>
          {asking ? (
            <>
              <button type="button" className="pc-btn" data-tone="main" data-full="" disabled={c.busyId === m.mission_id} onClick={() => void answer(true)}>
                Share
              </button>
              <button type="button" className="pc-textbtn" onClick={() => void answer(false)}>
                Keep private
              </button>
            </>
          ) : next ? (
            <>
              <div className={`pc-nextup pc-k-${next.mission_type}`}>
                <span className="pc-med" aria-hidden>
                  <TypeIcon type={next.mission_type} />
                </span>
                <span className="pc-nt">
                  <small>Next up · {boardNeed(next)}</small>
                  <b>{challengeTitle(next)}</b>
                </span>
                <button type="button" className="pc-btn" data-tone="main" aria-label={`Play ${challengeTitle(next)}`} onClick={() => c.arm(next, false)}>
                  <Ic.play />
                  Play
                </button>
              </div>
              <button type="button" className="pc-btn" data-tone="quiet" data-full="" onClick={c.openBoard}>
                See the board
              </button>
            </>
          ) : (
            <button type="button" className="pc-btn" data-tone="main" data-full="" onClick={close}>
              Back to camera
            </button>
          )}
        </div>
        {/* The completion REWARD (owner 2026-07-23): a free client-side Story. */}
        {storyHref && !asking ? (
          <StoryDoor href={storyHref} />
        ) : null}
        {c.error ? (
          <p className="pc-tally" role="alert">
            {c.error}
          </p>
        ) : null}
      </div>
    </div>,
    host,
  );
}
