'use client';

/**
 * 💍 The ring set in 3D — the approved Ring Maker prototype (`lib/ring-3d/engine.ts`), on its own canvas.
 *
 * Loaded only through `ring-designer.tsx` (`next/dynamic`, ssr off), so three.js never reaches a page that does not
 * open the Ring Maker. A fresh canvas per attempt (a disposed engine loses its WebGL context for good); the shared
 * `ContextLostNotice` if the phone takes WebGL away. The ONE maker branding: the floor print painted by
 * `useMakerFloorPicture` and laid by the engine; the corner mark is the designer's (HTML, over the pane).
 */
import { useEffect, useRef, useState } from 'react';
import type { RingConfig } from '@/lib/ring-config';
import type { JewelConfig } from '@/lib/jewel-config';
import { mountRingStudio, type RingHandFits, type RingLook, type RingStill, type RingStudio } from '@/lib/ring-3d';
import { ContextLostNotice, isPhoneGpu } from '@/app/_components/plan3d/phone-gpu-budget';
import { MAKER_BRAND_DEFAULT, type MakerBrand } from '@/lib/maker-brand';
import { useMakerFloorPicture } from '@/app/_components/plan3d/kit/maker-brand';
import css from './ring-designer.module.css';

export type RingFigureHandle = {
  seeReal: (onProgress?: (p: number) => void, cancelled?: () => boolean) => Promise<RingStill | null>;
};

type Props = {
  /** A ring set, or (💎 V2) another piece the jeweller makes. */
  config: RingConfig | JewelConfig;
  look: RingLook;
  /** After every build: how each band sits on its setting (for the Fit and Check lines). */
  onFits?: (fits: Partial<Record<'a' | 'b', RingHandFits>>) => void;
  /** No WebGL at all: the designer says so (the words still describe the ring). */
  onNo3d?: () => void;
  brand?: MakerBrand;
  label: string;
  /** The page's way to ask for "See it real" (null while there is no studio). */
  onHandle?: (h: RingFigureHandle | null) => void;
};

export default function RingFigure3D({ config, look, onFits, onNo3d, brand = MAKER_BRAND_DEFAULT, label, onHandle }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const studio = useRef<RingStudio | null>(null);
  const [lost, setLost] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const print = useMakerFloorPicture(brand, false);
  const cb = useRef({ onFits, onNo3d, config, look });
  cb.current = { onFits, onNo3d, config, look };
  const handle = useRef(onHandle);
  handle.current = onHandle;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const canvas = document.createElement('canvas');
    canvas.className = css.canvas!;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    box.appendChild(canvas);
    let alive = true;
    let s: RingStudio;
    try {
      s = mountRingStudio(canvas, {
        config: cb.current.config,
        phone: isPhoneGpu(),
        onReady: () => {
          if (!alive) return;
          s.look(cb.current.look);
          cb.current.onFits?.(s.fits());
        },
        onLost: () => alive && setLost(true),
      });
    } catch {
      canvas.remove();
      cb.current.onNo3d?.();
      return;
    }
    studio.current = s;
    handle.current?.({ seeReal: (p, c) => s.seeReal(p, c) });
    return () => {
      alive = false;
      handle.current?.(null);
      s.dispose();
      canvas.remove();
      studio.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one engine per attempt; the design is shown by the effects below
  }, [attempt]);

  // Every change to the design rebuilds the set on the same canvas.
  const key = JSON.stringify(config);
  useEffect(() => {
    const s = studio.current;
    if (!s) return;
    s.show(config);
    cb.current.onFits?.(s.fits());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the design's content, not its identity
  }, [key]);

  const lookKey = JSON.stringify(look);
  useEffect(() => {
    const s = studio.current;
    if (!s) return;
    s.look(look);
    cb.current.onFits?.(s.fits());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the look's content
  }, [lookKey]);

  useEffect(() => {
    studio.current?.setFloorPrint(print);
  }, [print, attempt]);

  useEffect(() => {
    const c = boxRef.current?.querySelector('canvas');
    c?.setAttribute('aria-label', label);
  }, [label]);

  if (lost)
    return (
      <ContextLostNotice
        onRetry={() => {
          setLost(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  return <div ref={boxRef} className={css.canvasBox} data-ring-figure-3d={'pieces' in config ? config.pieces.length : config.kind} />;
}
