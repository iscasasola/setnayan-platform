'use client';

/**
 * 👜 The bag in 3D — the approved Bag Maker prototype (B4), ported as `lib/bag-3d/engine.ts`: the bag on the gown's
 * neutral stand with its faint reflection, or held in a plain hand; the hardware's shine from one studio picture.
 *
 * Loaded only through `bag-view.tsx` (`next/dynamic`, ssr off), so three.js never reaches a page that does not open a
 * bag in 3D. It reads and writes nothing. If the phone takes WebGL away, the shared `ContextLostNotice` says so.
 * The shop's logo (`brand.logoUrl`) goes on the floor print and on the label sewn inside.
 */
import { useEffect, useRef, useState } from 'react';
import type { BagFigureSpec } from '@/lib/bag-config';
import { mountBagStudio, type BagStudio, type BagStudioView } from '@/lib/bag-3d';
import { ContextLostNotice, isPhoneGpu } from '@/app/_components/plan3d/phone-gpu-budget';
import { MAKER_BRAND_DEFAULT, type MakerBrand } from '@/lib/maker-brand';
import { useMakerFloorPicture, useMakerShopLogo } from './maker-brand';
import css from './cake-view.module.css';

const isReduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function BagFigure3D({
  specs,
  view,
  onShow2d,
  brand = MAKER_BRAND_DEFAULT,
  label,
}: {
  /** The bride's bag first; her copies after it (drawn in the `copies` view). */
  specs: readonly BagFigureSpec[];
  view: BagStudioView;
  onShow2d: () => void;
  brand?: MakerBrand;
  label: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const studio = useRef<BagStudio | null>(null);
  const [lost, setLost] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const print = useMakerFloorPicture(brand, false);
  // The shop's own logo on the label sewn inside; none, or one that fails to load, keeps the placeholder.
  const labelLogo = useMakerShopLogo(brand.logoUrl);
  const said = useRef(label);
  said.current = label;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // A fresh canvas per mount: a disposed engine loses its canvas's WebGL context for good.
    const canvas = document.createElement('canvas');
    canvas.className = css.canvas!;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', said.current);
    box.appendChild(canvas);
    let s: BagStudio;
    try {
      s = mountBagStudio(canvas, { phone: isPhoneGpu(), reduced: isReduced(), onLost: () => setLost(true) });
    } catch {
      canvas.remove();
      onShow2d();
      return;
    }
    studio.current = s;
    return () => {
      s.dispose();
      canvas.remove();
      studio.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one engine per attempt; the design is shown by the effect below
  }, [attempt]);

  // Every change rebuilds the bag on the same canvas.
  const key = JSON.stringify([specs, view]);
  useEffect(() => {
    try {
      studio.current?.show(specs, view);
    } catch {
      onShow2d();
    }
    boxRef.current?.querySelector('canvas')?.setAttribute('aria-label', said.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the design's content, not its identity
  }, [key, attempt]);

  useEffect(() => {
    studio.current?.setFloorPrint(print);
  }, [print, attempt]);

  useEffect(() => {
    studio.current?.setLabelLogo(labelLogo);
  }, [labelLogo, attempt]);

  if (lost)
    return (
      <ContextLostNotice
        onShow2d={onShow2d}
        onRetry={() => {
          setLost(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  return (
    <div className={css.cake3d} data-bag-figure-3d={specs[0]?.shape ?? ''}>
      <div ref={boxRef} className={css.canvasBox} />
    </div>
  );
}
