'use client';

/**
 * 📷 THE PHOTO SHUTTER IS AN APERTURE (owner 2026-12-05, approved prototype
 * `papic_challenges_fun_2026-12-05_fable.html` v11, `drawIris` / `irisShut`): a cream disc, six blade lines and a dark
 * hexagon opening — our own drawing, no stock icon. At rest the lens is wide open (hexagon radius 12 on a 21 disc).
 * A photo closes it almost fully (radius 0.4, the blades turn 30°), holds it shut, then springs it open:
 * 0–35 % close, 35–50 % hold, 50–100 % open.
 *
 * ⏱ IT COVERS THE GAP (owner 14 Dec 2026): one close-and-open is 500 ms (`IRIS_MS`, an owner-ruled mechanical motion
 * like the 460 it replaces), and it is tied to the finger — the PRESS starts it (`press()`): it closes, holds shut to
 * 250 ms (a release before 260 ms, `CLIP_HOLD_MS`, is the photo — so the shot lands in the hold) and springs open
 * after it; a press that becomes a hold (a clip) or is cancelled is open again by then too. The whole close → hold →
 * open is handed over AT THE PRESS on purpose: a new animation needs one main-thread frame to reach the compositor,
 * so an open started at the release waits out the very gap it is meant to hide (seen in Chromium: it sat shut through
 * a 400 ms block). That half-second is the page thread's busy time after a photo (#9074), so the motion must not need
 * the page thread: every moving part is an HTML wrapper around a STATIC drawing, moved by the Web Animations API on `transform` and `opacity` only — the
 * compositor runs it (iOS Safari too; it does not composite SVG attributes) while JavaScript is busy. No
 * requestAnimationFrame, no React state per frame, no re-render per photo.
 *   · the hole (ink hexagon; with a logo, its thin outline) scales 1 → 0.4/12 and turns 30°, so the disc closes over it;
 *   · the blade lines are two static drawings — wide open, and shut — that turn 0 → 30° and cross-fade;
 *   · with a logo, six rigid glass blades (fixed clip-path) each turn about their own pivot (see `PIECES`).
 * 🏷 ONE SHUTTER FOR EVERY EVENT (owner 14 Dec 2026, option B, mockup `iris4.html`): a paid event's logo no longer
 * replaces the aperture (it overlapped the shutter on a real event) — the logo is the shutter's BACKGROUND (on its own
 * white backing) and the six blades are FROSTED GLASS over it: each blade holds a copy of the logo blurred ONCE (a
 * static `filter: blur` inside the moving blade — never a live `backdrop-filter`, too dear on an iPhone) under a light
 * white tint, with thin dark edge lines at 45 %. At rest the logo shows clear through the open hole; shut, it is all
 * glass; opening reveals it again. A free event keeps the cream blades on the dark hole.
 * A quick burst works: a new press closes it from wherever it is; the aperture never holds the shutter back.
 * Reduced motion: it does not move. Easings: Settle closes, Spring opens (`--sn-m-*`).
 */

import { useImperativeHandle, useRef, type ReactNode, type Ref } from 'react';

const IR = 21;
const H0 = 12;
const HMIN = 0.4;
/** One close-and-open (owner 14 Dec 2026: "about 0.5 s", covering the busy gap after a photo). */
const IRIS_MS = 500;
/** The prototype's phase split: closing ends at 35 %, the hold at 50 %; the open takes the rest. */
const CLOSE_END = 0.35;
const HOLD_END = 0.5;
const TURN = 30;
const SHUT_SCALE = HMIN / H0;

export type ShutterIrisHandle = {
  /** The press: hand the whole close → hold → open to the compositor now, from wherever the lens is. */
  press: () => void;
};

function geometry(h: number, rot: number) {
  const v = Array.from({ length: 6 }, (_, k) => {
    const a = ((k * 60 + rot) * Math.PI) / 180;
    return [h * Math.cos(a), h * Math.sin(a)] as const;
  });
  // Each blade line runs from vertex k along the edge toward vertex k+1, out to the disc's edge.
  const lines = v.map(([x, y], k) => {
    const [x2, y2] = v[(k + 1) % 6]!;
    let dx = x2 - x;
    let dy = y2 - y;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const b = x * dx + y * dy;
    const c = x * x + y * y - IR * IR;
    const t = -b + Math.sqrt(b * b - c);
    return { x1: x.toFixed(2), y1: y.toFixed(2), x2: (x + t * dx).toFixed(2), y2: (y + t * dy).toFixed(2) };
  });
  return { points: v.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '), lines };
}

// Drawn once: the moving is done by the wrappers, never by redrawing.
const OPEN = geometry(H0, 0);
const SHUT = geometry(HMIN, TURN);

/**
 * 🏷 THE SIX GLASS BLADES (owner 14 Dec 2026, option B, mockup `iris4.html`). Each blade is a rigid piece: at the SHUT
 * pose (no transform) piece k is the 60° wedge between the shut blade lines k-1 and k, so the six pieces cover the
 * disc and their blurred logo copies line up. Opening turns each piece −30° about its own pivot on the rim — the one
 * point that carries its leading edge (shut line k) exactly onto the open blade line k — so at rest the six leading
 * edges frame the open hexagon, through which the clear logo shows. A piece reaches `TUCK`° further back, under its
 * neighbour, so no gap opens between blades; the cycle of "each blade under the next" is closed by drawing piece 5
 * twice, last on top cut exact.
 */
const TUCK = 25;
const PIECE_R = 40; // the cut reaches well past the disc; the disc's round edge trims it
const pct = ([x, y]: readonly [number, number]) => `${(((x + 24) / 48) * 100).toFixed(2)}% ${(((y + 24) / 48) * 100).toFixed(2)}%`;
function wedge(k: number, tuck: number) {
  const a0 = ((k * 60 + 90 - tuck) * Math.PI) / 180;
  const a1 = ((k * 60 + 150) * Math.PI) / 180;
  const pts: [number, number][] = [[0, 0]];
  for (let i = 0; i <= 8; i++) {
    const a = a0 + ((a1 - a0) * i) / 8;
    pts.push([PIECE_R * Math.cos(a), PIECE_R * Math.sin(a)]);
  }
  return `polygon(${pts.map(pct).join(', ')})`;
}
/** The pivot on the rim (radius IR) that turns shut line k onto open line k: (n_open − n_shut)·P = d_open − d_shut. */
function pivot(k: number) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const ns = [Math.cos(rad(k * 60 + 60)), Math.sin(rad(k * 60 + 60))] as const;
  const no = [Math.cos(rad(k * 60 + 30)), Math.sin(rad(k * 60 + 30))] as const;
  const a = [no[0] - ns[0], no[1] - ns[1]] as const;
  const c = (H0 - HMIN) * Math.cos(Math.PI / 6);
  const phi = Math.atan2(a[1], a[0]) - Math.acos(c / (Math.hypot(a[0], a[1]) * IR));
  return pct([IR * Math.cos(phi), IR * Math.sin(phi)]);
}
const PIECES = [5, 4, 3, 2, 1, 0, 5].map((k, i) => ({
  clipPath: wedge(k, i === 6 ? 0 : TUCK),
  transformOrigin: pivot(k),
}));

type Pose = { transform: string; opacity?: number };
/** The resting (open) and shut pose of each moving layer — transform and opacity only. */
const POSE = {
  piece: { open: { transform: `rotate(-${TURN}deg)` }, shut: { transform: 'rotate(0deg)' } },
  hole: { open: { transform: 'rotate(0deg) scale(1)' }, shut: { transform: `rotate(${TURN}deg) scale(${SHUT_SCALE})` } },
  bladesOpen: { open: { transform: 'rotate(0deg)', opacity: 1 }, shut: { transform: `rotate(${TURN}deg)`, opacity: 0 } },
  bladesShut: { open: { transform: `rotate(-${TURN}deg)`, opacity: 0 }, shut: { transform: 'rotate(0deg)', opacity: 1 } },
} satisfies Record<string, { open: Pose; shut: Pose }>;
type Layer = keyof typeof POSE;

function still() {
  return typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function token(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/** WAAPI throws on an easing this engine cannot read (e.g. an old Safari and `linear()`): fall back, never fail. */
function play(el: HTMLElement, frames: Keyframe[], opts: KeyframeAnimationOptions) {
  try {
    return el.animate(frames, opts);
  } catch {
    return el.animate(
      frames.map((f) => ({ ...f, easing: 'ease-out' })),
      opts,
    );
  }
}

function BladeLines({ g }: { g: ReturnType<typeof geometry> }) {
  return (
    <svg viewBox="-24 -24 48 48">
      {g.lines.map((l, i) => (
        <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} className="pc-iris-blade" />
      ))}
    </svg>
  );
}

/** `logo` — a paid event's logo: the shutter's background, seen clear through the open hole, under six glass blades. */
export function ShutterIris({ ref, logo = null }: { ref?: Ref<ShutterIrisHandle>; logo?: ReactNode }) {
  const els = useRef(new Map<HTMLElement, Layer>());
  const anims = useRef<Animation[]>([]);
  const keep = (layer: Layer) => (el: HTMLElement | null) => {
    if (!el) return;
    els.current.set(el, layer);
    return () => void els.current.delete(el);
  };

  useImperativeHandle(
    ref,
    () => ({
      press() {
        if (still()) return;
        const layers = [...els.current].filter(([el]) => el.isConnected);
        // From wherever it is (a burst lands mid-open): read the live pose, drop the old motion, close from there.
        const from = layers.map(([el, k]) => {
          const cs = getComputedStyle(el);
          const pose: Keyframe = { transform: cs.transform === 'none' ? POSE[k].open.transform : cs.transform };
          if ('opacity' in POSE[k].open) pose.opacity = cs.opacity;
          return pose;
        });
        anims.current.forEach((a) => a.cancel());
        const settle = token('--sn-m-settle', 'ease-out');
        const spring = token('--sn-m-spring', 'ease-out');
        anims.current = layers.map(([el, k], i) =>
          play(
            el,
            [
              { ...from[i], offset: 0, easing: settle },
              { ...POSE[k].shut, offset: CLOSE_END },
              { ...POSE[k].shut, offset: HOLD_END, easing: spring },
              { ...POSE[k].open, offset: 1 },
            ],
            { duration: IRIS_MS },
          ),
        );
      },
    }),
    [],
  );

  return (
    <span className="pc-iris" aria-hidden data-shutter-iris="" data-logo={logo ? '' : undefined}>
      <svg viewBox="-24 -24 48 48">
        <circle r={IR} className="pc-iris-disc" />
      </svg>
      {logo ? (
        <span className="pc-iris-pieces">
          <span className="pc-iris-logo-back" data-shutter-logo="">
            {logo}
          </span>
          {PIECES.map((p, i) => (
            <span key={i} className="pc-iris-piece" style={p} ref={keep('piece')}>
              <span className="pc-iris-logo-back pc-iris-frost">{logo}</span>
              <span className="pc-iris-glass" />
            </span>
          ))}
        </span>
      ) : null}
      <span className="pc-iris-layer" ref={keep('hole')}>
        <svg viewBox="-24 -24 48 48">
          <polygon points={OPEN.points} className="pc-iris-hole" />
        </svg>
      </span>
      <span className="pc-iris-layer" ref={keep('bladesOpen')}>
        <BladeLines g={OPEN} />
      </span>
      <span className="pc-iris-layer pc-iris-shut" ref={keep('bladesShut')}>
        <BladeLines g={SHUT} />
      </span>
    </span>
  );
}
