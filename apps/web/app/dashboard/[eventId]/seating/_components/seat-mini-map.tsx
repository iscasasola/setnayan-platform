'use client';

/**
 * 🗺 THE MINI MAP (drawing PR #8920, decision 5, 9 Dec 2026): bottom left of the floor, ONLY while part of the room is
 * off screen (`miniMapFrame`). One small SVG of what the editor already holds — the room's outline, a dot per table, the
 * box you are looking at. No new read. Tap or drag in it to go there. It hides while a toast, a sheet or Find is open
 * (`hidden`).
 *
 * The plan's pan and pinch write its transform straight to the DOM (no re-render), so the map measures the room's box
 * itself each frame and writes the view box to the DOM — one rect read a frame, no re-render while you pan.
 */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { miniMapFrame } from '@/lib/seat-plan-tap-menu';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function SeatMiniMap({
  floor,
  world,
  dots,
  aspect,
  hidden,
  onGo,
}: {
  /** The floor the map stands in (the plan's region). */
  floor: HTMLElement | null;
  /** The room as drawn (the transformed plan): its box on screen is what the view box is measured against. */
  world: HTMLElement | null;
  /** The tables, in percent of the room. */
  dots: ReadonlyArray<{ id: string; x: number; y: number }>;
  /** The room's width ÷ its length (the map keeps the room's shape). */
  aspect: number;
  hidden?: boolean;
  /** Go there: the point of the room, as a fraction (0–1) across and down, comes to the floor's middle. */
  onGo: (fx: number, fy: number) => void;
}) {
  const [show, setShow] = useState(false);
  const viewRef = useRef<SVGRectElement>(null);
  const dragging = useRef(false);
  useIsoLayoutEffect(() => {
    if (!floor || !world) return;
    let frame = 0;
    let shown = false;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const f = floor.getBoundingClientRect();
      const w = world.getBoundingClientRect();
      const at = miniMapFrame({ left: w.left - f.left, top: w.top - f.top, width: w.width, height: w.height }, { width: f.width, height: f.height });
      if (Boolean(at) !== shown) {
        shown = Boolean(at);
        setShow(shown);
      }
      const r = viewRef.current;
      if (at && r) {
        r.setAttribute('x', String(at.x * 100));
        r.setAttribute('y', String(at.y * 100));
        r.setAttribute('width', String(at.w * 100));
        r.setAttribute('height', String(at.h * 100));
      }
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [floor, world]);
  const go = (e: ReactPointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return;
    onGo(Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)), Math.max(0, Math.min(1, (e.clientY - box.top) / box.height)));
  };
  if (!show || hidden) return null;
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  // 100 units across; the room's own shape down.
  const h = Math.max(20, Math.min(200, 100 / a));
  return (
    <div className="pointer-events-auto absolute bottom-2 left-2 z-sn-raised w-32 lg:w-44" data-seat-mini-map="">
      <svg
        role="img"
        aria-label="Where you are in the room. Tap to go there."
        viewBox={`0 0 100 ${h}`}
        preserveAspectRatio="none"
        className="sn-glass block h-auto w-full touch-none rounded-xl"
        style={{ aspectRatio: `${100} / ${h}` }}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          go(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) go(e);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      >
        <rect x={1} y={1} width={98} height={h - 2} fill="none" stroke="currentColor" strokeWidth={1} className="text-ink/30" />
        {dots.map((d) => (
          <circle key={d.id} cx={d.x} cy={(d.y / 100) * h} r={1.8} fill="currentColor" className="text-ink/60" />
        ))}
        <g transform={`scale(1 ${h / 100})`}>
          <rect ref={viewRef} x={0} y={0} width={100} height={100} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" className="text-terracotta" />
        </g>
      </svg>
    </div>
  );
}
