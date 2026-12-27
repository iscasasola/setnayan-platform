'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { pictureStep, planTouchIsPinch, WHOLE_PICTURE, type PictureView } from '@/lib/plan-pinch';

/**
 * 🤏 A PICTURE A GUEST BRINGS CLOSER WITH TWO FINGERS — the printed floor plan. The site keeps the browser's own pinch
 * off (`globals.css` · `zoom-guard.tsx`), and on Android no part of a page can switch it on again, so the picture zooms
 * itself, as the couple's seat plan does: the two-finger touch is cancelled for the browser and moves the picture only.
 * One finger scrolls the page as always; once the picture is close, one finger moves it, and "Whole plan" puts it back.
 * The words are shown to fingers only: a mouse has nothing to pinch with.
 */
export function PinchPicture({ html, label, caption }: { html: string; label: string; caption: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const view = useRef<PictureView>(WHOLE_PICTURE);
  const [close, setClose] = useState(false);
  // Drawn once: written again, the drawing under the fingers would be a new one and the touch would end there.
  const drawing = useMemo(
    () => <div ref={picture} role="img" aria-label={label} className="origin-top-left" dangerouslySetInnerHTML={{ __html: html }} />,
    [html, label],
  );

  const show = (next: PictureView) => {
    view.current = next;
    if (picture.current) picture.current.style.transform = next.k > 1 ? `translate(${next.x}px, ${next.y}px) scale(${next.k})` : '';
    setClose(next.k > 1);
  };

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let last: { x: number; y: number; apart: number } | null = null;
    const read = (e: TouchEvent) => {
      const box = el.getBoundingClientRect();
      const [a, b] = [e.touches[0], e.touches[1]];
      if (!a) return null;
      if (!b) return { x: a.clientX - box.left, y: a.clientY - box.top, apart: 0 };
      return {
        x: (a.clientX + b.clientX) / 2 - box.left,
        y: (a.clientY + b.clientY) / 2 - box.top,
        apart: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      };
    };
    const mine = (e: TouchEvent) => planTouchIsPinch(e.touches.length) || view.current.k > 1;
    // A finger more or a finger less starts the step again from where the fingers are, so the picture never jumps.
    const onFingers = (e: TouchEvent) => {
      last = read(e);
      if (planTouchIsPinch(e.touches.length) && e.cancelable) e.preventDefault();
    };
    const onMove = (e: TouchEvent) => {
      const now = read(e);
      // The page is already scrolling under this finger (`cancelable` is off): the picture stays where it is.
      if (last && now && mine(e) && e.cancelable) {
        e.preventDefault();
        show(pictureStep(view.current, last, now, { w: el.clientWidth, h: el.clientHeight }));
      }
      last = now;
    };
    el.addEventListener('touchstart', onFingers, { passive: false });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onFingers, { passive: false });
    el.addEventListener('touchcancel', onFingers, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onFingers);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onFingers);
      el.removeEventListener('touchcancel', onFingers);
    };
  }, []);

  return (
    <figure data-seat-floor-plan="" className="space-y-2">
      <div ref={frame} className="overflow-hidden rounded-xl bg-frame shadow-sn-frame">
        {drawing}
      </div>
      <figcaption className="flex items-center justify-between gap-3 text-xs text-ink/70">
        <span>{caption}</span>
        {close ? (
          <button type="button" onClick={() => show(WHOLE_PICTURE)} className="-my-3.5 min-h-11 underline underline-offset-4">
            Whole plan
          </button>
        ) : (
          <span className="hidden [@media(any-pointer:coarse)]:inline">Pinch to zoom</span>
        )}
      </figcaption>
    </figure>
  );
}
