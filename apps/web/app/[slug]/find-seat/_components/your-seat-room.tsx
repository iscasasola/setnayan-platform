'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GuestSeatMap } from '@/app/_components/guest-seat-map';
import type { EventTableRow } from '@/lib/seating';
import type { EntrancePos } from '@/lib/indoor-blueprint';
import type { Lab3DBooth } from '@/lib/seating-3d';
import { logQueryError } from '@/lib/supabase/error-detect';
import { GLIDE_OUT_TOTAL_MS, SEAT_GLIDE_LANDED_EVENT, requestSeatGlide, seatGlide } from '@/lib/seat-plan-glide';
import type { YourSeatRoomShape } from '@/lib/your-seat-room';
import type { VenueScene } from '@/app/[slug]/venue/_components/guest-venue-3d';

/* Three.js needs WebGL and `window`: the room is loaded on the first 3D tap, never during the page's first paint. */
/** The reduced-motion fade, both ways — `--sn-dur-rise-reduced` (120 ms, MOTION_STANDARD § 3 rule 8) plus a frame to spare. */
const REDUCED_FADE_MS = 150;

const GuestVenue3D = dynamic(() => import('@/app/[slug]/venue/_components/guest-venue-3d'), { ssr: false });

/**
 * 🧊 YOUR SEAT, IN 2D AND 3D — the map grows into the room, in place (owner-approved drawing "Your seat, 2D and 3D",
 * 4 Dec 2026: "The seat plan is where am i seated and they can browse on the 3d room" · "Ok build it").
 *
 * The guest's map, with a 2D | 3D switch over it. 3D asks the same room `/venue` draws (`/api/venue-scene`, the
 * guest's own key — anonymised strangers, their own table named) and lays it over the map, then the shared glide
 * (`RoomGlide`, the couple's seat plan's own) starts straight down on the map and pulls out while the room rises:
 * walls and stage, tables, guests. Their figure walks from the door to their seat, as on /venue. Turning the room
 * offers "Back to my seat". 2D folds it back down onto the map. Reduced motion is a cut, both ways.
 *
 * It replaces the quiet "Walk the room in 3D" link that left the page (the couple's setting **Both**, only).
 */
export function YourSeatRoom({
  tables,
  entrance,
  targetTableId,
  booths,
  room,
  sceneUrl,
  avatarHref,
}: {
  tables: EventTableRow[];
  entrance: EntrancePos;
  targetTableId: string;
  booths: readonly Lab3DBooth[];
  /** The room's real shape — the map draws it, so the top view lands on it. Null: the plain map, a fitted top view. */
  room: YourSeatRoomShape | null;
  sceneUrl: string;
  /** 🪪 The avatar maker, for a guest signed in to this event (owner, 4 Dec 2026) — null hides the door. */
  avatarHref: string | null;
}) {
  const [in3d, setIn3d] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [scene, setScene] = useState<VenueScene | null>(null);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [looked, setLooked] = useState(false);
  /** 🚶 Each fresh way into 3D: their figure walks from the door to their table again. */
  const [walks, setWalks] = useState(0);
  // 🚶 The 2D map's walker (owner, 5 Dec 2026: "they should both animate going to the seat"): it walks on arrival, and
  // again each time the map is back in view after the 3D room.
  const [walk2d, setWalk2d] = useState(1);
  const shown2d = !in3d && !leaving;
  const was2d = useRef(true);
  useEffect(() => {
    if (shown2d && !was2d.current) setWalk2d((n) => n + 1);
    was2d.current = shown2d;
  }, [shown2d]);
  const layer = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** A glide into 3D waiting for the room to arrive (the first tap fetches it). */
  const waiting = useRef(false);

  const glideAllowed = () => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  /** Into 3D from the map: the room starts flat under a straight-down camera and fades in over the map. */
  const glideIn = () => {
    clear();
    if (!glideAllowed()) {
      // 🎚 Reduced motion: no travel, one 120 ms fade (MOTION_STANDARD § 3 rule 8) — never a hard cut.
      const el = layer.current;
      if (el) {
        el.style.opacity = '0';
        requestAnimationFrame(() => requestAnimationFrame(() => (el.style.opacity = '')));
      }
      return;
    }
    if (layer.current) layer.current.style.opacity = '0';
    requestSeatGlide('in', true);
    timer.current = setTimeout(() => {
      // A room that never picked it up (no WebGL, still loading) is shown as it is.
      if (seatGlide.pending?.dir === 'in') seatGlide.pending = null;
      if (layer.current && layer.current.style.opacity === '0') layer.current.style.opacity = '';
    }, 8000);
  };

  const go3d = () => {
    setFailed(false);
    setLooked(false);
    if (leaving) {
      // A tap mid-glide: the room turns round from where it is.
      clear();
      if (glideAllowed()) requestSeatGlide('in');
      setLeaving(false);
      setIn3d(true);
      return;
    }
    setIn3d(true);
    setWalks((n) => n + 1);
    if (scene) {
      glideIn();
      return;
    }
    waiting.current = true;
    if (asking) return;
    setAsking(true);
    void (async () => {
      try {
        const res = await fetch(sceneUrl, { cache: 'no-store' });
        const data = res.ok ? ((await res.json()) as VenueScene & { published?: boolean }) : null;
        if (!res.ok) logQueryError('find-seat/your-seat-room: /api/venue-scene', { message: `HTTP ${res.status}` }, { sceneUrl });
        // 🔴 A refused or unpublished room is said, never drawn as an empty one.
        if (!data || data.published === false || !data.floor) {
          setFailed(true);
          setIn3d(false);
          waiting.current = false;
          return;
        }
        setScene(data);
      } catch (err) {
        logQueryError('find-seat/your-seat-room: /api/venue-scene', err, { sceneUrl });
        setFailed(true);
        setIn3d(false);
        waiting.current = false;
      } finally {
        setAsking(false);
      }
    })();
  };

  // The room arrived while the guest is still asking for 3D: now the glide can start (the room picks it up on mount).
  useLayoutEffect(() => {
    if (scene && in3d && waiting.current) {
      waiting.current = false;
      glideIn();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `glideIn` only reads refs
  }, [scene, in3d]);

  const go2d = () => {
    waiting.current = false;
    clear();
    setLooked(false);
    if (scene && glideAllowed() && layer.current?.querySelector('canvas')) {
      requestSeatGlide('out');
      setLeaving(true);
      // A room that never says it landed still gets out of the way.
      timer.current = setTimeout(() => setLeaving(false), GLIDE_OUT_TOTAL_MS + 1200);
    } else if (scene && layer.current) {
      // 🎚 Reduced motion: the room fades off the map, no travel.
      layer.current.style.opacity = '0';
      setLeaving(true);
      timer.current = setTimeout(() => setLeaving(false), REDUCED_FADE_MS);
    }
    setIn3d(false);
  };

  /** Back to my seat: the view glides back to the room view, their table in it. */
  const backToSeat = () => {
    setLooked(false);
    // Back behind them at the door, and the walk to their chair again — the chase view follows it.
    setWalks((n) => n + 1);
    if (glideAllowed()) requestSeatGlide('in');
  };

  useEffect(() => {
    const landed = () => {
      clear();
      setLeaving(false);
    };
    window.addEventListener(SEAT_GLIDE_LANDED_EVENT, landed);
    return () => {
      window.removeEventListener(SEAT_GLIDE_LANDED_EVENT, landed);
      clear();
    };
  }, []);
  useLayoutEffect(() => {
    // Folded away: the next way in opens at full strength.
    if (!in3d && !leaving && layer.current) layer.current.style.opacity = '';
  }, [in3d, leaving]);

  const shown = in3d || leaving;

  return (
    <div data-your-seat-switch="">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="m-0 text-[0.84rem] leading-snug text-ink/75" aria-live="polite">
          {in3d ? (asking ? 'Opening the room…' : 'Drag to look around') : 'From the entrance to your table'}
        </p>
        {/* The house pill's SHAPE (44 px track, 3 px in, 38 px choices, grey when off) in the hub's own themed tone —
            the guest's hub never wears the app's accent or its shared selector (`the-accent-is-one-token` (4)). */}
        <div role="group" aria-label="How you see your seat" className="flex min-h-11 shrink-0 items-center rounded-full bg-ink/[0.06] p-[3px]">
          {(['2d', '3d'] as const).map((k) => {
            const on = (k === '3d') === in3d;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                data-seg={k}
                onClick={() => (on ? undefined : k === '3d' ? go3d() : go2d())}
                className={`sn-press min-h-[38px] min-w-12 rounded-full px-3 text-[12.5px] font-semibold transition-colors duration-sn-pill ease-sn motion-reduce:transition-none ${on ? 'bg-terracotta-700 text-cream shadow-sm' : 'text-ink/55 hover:text-ink'}`}
              >
                {k.toUpperCase()}
              </button>
            );
          })}
        </div>
      </div>
      {failed ? (
        // 🔴 A refused room is its own line with a way back in — never the caption's quiet grey.
        <div role="alert" data-your-seat-3d-failed="" className="mb-2 flex flex-wrap items-center justify-between gap-x-3 py-1">
          <p className="m-0 text-[0.84rem] leading-snug text-ink">Your map is still here. We couldn’t open the 3D room.</p>
          <button type="button" onClick={go3d} className="min-h-11 text-[0.84rem] font-semibold text-ink underline underline-offset-[3px]">
            Try again
          </button>
        </div>
      ) : null}
      {/* 📐 The frame never shrinks below a phone's thumb-room: a wide hall sits letterboxed in it. */}
      <div className="relative flex min-h-[240px] flex-col justify-center">
        {/* `isolate`: the map's own raised marks (the pin, their table, the door) stay INSIDE the map — the 3D room laid over
            it covers them all, never shows them floating on top of the room. */}
        <div className="isolate">
          <GuestSeatMap look="theme" tables={tables} entrance={entrance} targetTableId={targetTableId} booths={booths} room={room ?? undefined} walk={walk2d} />
        </div>
        <div
          ref={layer}
          data-your-seat-3d=""
          hidden={!shown || !scene}
          className={`absolute inset-0 overflow-hidden rounded-[var(--hub-radius,1rem)] motion-reduce:[transition:opacity_var(--sn-dur-rise-reduced)_var(--sn-ease)]${leaving ? ' pointer-events-none' : ''}`}
        >
          {scene ? <GuestVenue3D scene={scene} embedded paused={!shown} onLook={() => setLooked(true)} walkFrom={walks} /> : null}
          {in3d && looked ? (
            <button
              type="button"
              onClick={backToSeat}
              className="absolute bottom-3 left-1/2 min-h-11 -translate-x-1/2 rounded-full border border-ink/25 bg-cream px-5 text-sm font-semibold text-ink shadow-lg"
            >
              Back to my seat
            </button>
          ) : null}
        </div>
      </div>
      {/* 🪪 Their figure walks in this room: signed in, they choose how it looks; everyone else keeps the default. */}
      {avatarHref ? (
        <Link
          href={avatarHref}
          data-your-seat-avatar=""
          className="mt-1 inline-flex min-h-11 items-center text-[0.84rem] text-terracotta-700 underline underline-offset-[3px]"
        >
          Make your avatar
        </Link>
      ) : null}
    </div>
  );
}
