'use client';

/**
 * 📷 THE PHOTO SHUTTER IS AN APERTURE (owner 2026-12-05, approved prototype
 * `papic_challenges_fun_2026-12-05_fable.html` v11, `drawIris` / `irisShut`): a cream disc, six blade lines and a dark
 * hexagon opening — our own drawing, no stock icon. At rest the lens is wide open (hexagon radius 12 on a 21 disc).
 * Each photo closes it fully (radius 0.4, the blades turn 30°), holds it shut, then springs it open: 0–35 % close,
 * 35–50 % hold, 50–100 % open, over 460 ms, smoothstep. Reduced motion: it does not move.
 *
 * `shut` — bumped by the camera on every photo; each new value plays one close-and-open.
 */

import { useEffect, useRef, useState } from 'react';

const IR = 21;
const H0 = 12;
const HMIN = 0.4;
/** The prototype's own length for one close-and-open (a mechanical motion, not a screen transition). */
const IRIS_MS = 460;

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
    return { x1: x, y1: y, x2: x + t * dx, y2: y + t * dy };
  });
  return { points: v.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '), lines };
}

export function ShutterIris({ shut }: { shut: number }) {
  const [g, setG] = useState(() => geometry(H0, 0));
  const raf = useRef(0);
  useEffect(() => {
    if (shut === 0) return;
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / IRIS_MS);
      const k = p < 0.35 ? p / 0.35 : p < 0.5 ? 1 : 1 - (p - 0.5) / 0.5;
      const e = k * k * (3 - 2 * k);
      setG(geometry(H0 - (H0 - HMIN) * e, 30 * e));
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [shut]);
  return (
    <svg className="pc-iris" viewBox="-24 -24 48 48" aria-hidden data-shutter-iris="">
      <circle r={IR} className="pc-iris-disc" />
      <polygon points={g.points} className="pc-iris-hole" />
      {g.lines.map((l, i) => (
        <line key={i} x1={l.x1.toFixed(2)} y1={l.y1.toFixed(2)} x2={l.x2.toFixed(2)} y2={l.y2.toFixed(2)} className="pc-iris-blade" />
      ))}
    </svg>
  );
}
