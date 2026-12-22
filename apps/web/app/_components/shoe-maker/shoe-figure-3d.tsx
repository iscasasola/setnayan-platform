'use client';

/**
 * 👟 THE PAIR IN 3D — the Shoe Maker's v2 "See it real" stage (`lib/shoe-3d/engine.ts`), on its own canvas.
 *
 * Loaded only through `shoe-designer.tsx` (`next/dynamic`, ssr off) and only when the person taps 3D, so three.js never
 * reaches a page — or a phone — that does not ask for it. A fresh canvas per attempt (a disposed engine loses its WebGL
 * context for good). If the browser has no WebGL the designer says so and keeps the drawing; if the phone takes WebGL
 * away mid-way, a Try again. The ONE maker branding: the floor print painted by `useMakerFloorPicture` and laid by the
 * engine; the corner mark is the designer's (HTML, over the stage).
 */
import { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import type { ShoeConfig } from '@/lib/shoe-config';
import { mountShoeStudio, type ShoeStillResult, type ShoeStudio, type ShoeView } from '@/lib/shoe-3d/engine';
import { phoneGpuFrom } from '@/lib/phone-gpu-budget';
import type { MakerBrand } from '@/lib/maker-brand';
import { useMakerFloorPicture } from '@/app/_components/plan3d/kit/maker-brand';
import css from './shoe-designer.module.css';

export type ShoeFigureHandle = { seeReal: (onProgress?: (p: number) => void, cancelled?: () => boolean) => Promise<ShoeStillResult> };

const isPhone = () =>
  typeof window !== 'undefined' && typeof navigator !== 'undefined' && phoneGpuFrom(navigator.userAgent, navigator.maxTouchPoints ?? 0, typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);

export default function ShoeFigure3D({ config, view, brand, label, onNo3d, onHandle }: { config: ShoeConfig; view: ShoeView; brand: MakerBrand; label: string; onNo3d?: () => void; onHandle?: (h: ShoeFigureHandle | null) => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const studio = useRef<ShoeStudio | null>(null);
  const [lost, setLost] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const print = useMakerFloorPicture(brand, false);
  const cb = useRef({ config, view, onNo3d, onHandle });
  cb.current = { config, view, onNo3d, onHandle };

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const canvas = document.createElement('canvas');
    canvas.className = css.canvas3d!;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    box.appendChild(canvas);
    let alive = true;
    let s: ShoeStudio;
    try {
      s = mountShoeStudio(canvas, {
        config: cb.current.config,
        phone: isPhone(),
        onReady: () => alive && s.view(cb.current.view),
        onLost: () => alive && setLost(true),
      });
    } catch {
      canvas.remove();
      cb.current.onNo3d?.();
      return;
    }
    studio.current = s;
    cb.current.onHandle?.({ seeReal: (p, c) => s.seeReal(p, c) });
    return () => {
      alive = false;
      cb.current.onHandle?.(null);
      s.dispose();
      canvas.remove();
      studio.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one engine per attempt; the design is shown by the effects below
  }, [attempt]);

  // Every change to the design rebuilds the pair on the same canvas.
  const key = JSON.stringify(config);
  useEffect(() => {
    studio.current?.show(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the design's content, not its identity
  }, [key]);
  useEffect(() => {
    studio.current?.view(view);
  }, [view]);
  useEffect(() => {
    studio.current?.setFloorPrint(print);
  }, [print, attempt]);
  useEffect(() => {
    boxRef.current?.querySelector('canvas')?.setAttribute('aria-label', label);
  }, [label]);

  if (lost)
    return (
      <div className={css.no3d} role="alert" data-shoe-3d-lost="">
        <p>This phone stopped drawing the 3D. Your design is safe.</p>
        <button
          type="button"
          className={css.chip3d}
          onClick={() => {
            setLost(false);
            setAttempt((n) => n + 1);
          }}
        >
          <RotateCw aria-hidden className="h-4 w-4" /> Try again
        </button>
      </div>
    );
  return <div ref={boxRef} className={css.canvasBox} data-shoe-figure-3d="" />;
}
