'use client';

/**
 * 💐 The bouquet in 3D — the approved Bouquet Maker prototype (P5), ported as `lib/bouquet-3d/engine.ts`: the
 * bouquet in its gold holder on the quiet stand with its faint reflection, held in a plain hand, or every copy side by
 * side. Each change rebuilds it on the same canvas; the engine hands back what it built (the counts for the recipe).
 *
 * Loaded only through `bouquet-view.tsx` (`next/dynamic`, ssr off), so three.js never reaches a page that does not open
 * a bouquet in 3D. It reads and writes nothing. If the phone takes WebGL away, the shared `ContextLostNotice` says so.
 * The shop's logo (`brand.logoUrl`) goes on the floor print.
 */
import { useEffect, useRef, useState } from 'react';
import type { BouquetBuiltInfo, BouquetConfig } from '@/lib/bouquet-config';
import { mountBouquetStudio, type BouquetStudio, type BouquetStudioView } from '@/lib/bouquet-3d';
import { ContextLostNotice, isPhoneGpu } from '@/app/_components/plan3d/phone-gpu-budget';
import { MAKER_BRAND_DEFAULT, type MakerBrand } from '@/lib/maker-brand';
import { useMakerFloorPicture } from '@/app/_components/plan3d/kit/maker-brand';
import css from '@/app/_components/plan3d/kit/cake-view.module.css';

const isReduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function BouquetFigure3D({
  config,
  view,
  onShow2d,
  onBuilt,
  brand = MAKER_BRAND_DEFAULT,
  label,
}: {
  config: BouquetConfig;
  view: BouquetStudioView;
  onShow2d: () => void;
  /** What was built for the bride's own piece (its flower counts, its handle). */
  onBuilt?: (info: BouquetBuiltInfo) => void;
  brand?: MakerBrand;
  label: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const studio = useRef<BouquetStudio | null>(null);
  const [lost, setLost] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const print = useMakerFloorPicture(brand, false);
  const said = useRef(label);
  said.current = label;
  const built = useRef(onBuilt);
  built.current = onBuilt;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // A fresh canvas per mount: a disposed engine loses its canvas's WebGL context for good.
    const canvas = document.createElement('canvas');
    canvas.className = css.canvas!;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', said.current);
    box.appendChild(canvas);
    let s: BouquetStudio;
    try {
      s = mountBouquetStudio(canvas, { phone: isPhoneGpu(), reduced: isReduced(), onLost: () => setLost(true) });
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

  // Every change rebuilds the bouquet on the same canvas.
  const key = JSON.stringify([config, view]);
  useEffect(() => {
    try {
      const info = studio.current?.show(config, view);
      if (info) built.current?.(info);
    } catch {
      onShow2d();
    }
    boxRef.current?.querySelector('canvas')?.setAttribute('aria-label', said.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the design's content, not its identity
  }, [key, attempt]);

  useEffect(() => {
    studio.current?.setFloorPrint(print);
  }, [print, attempt]);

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
    <div className={css.cake3d} data-bouquet-figure-3d={config.shape}>
      <div ref={boxRef} className={css.canvasBox} />
    </div>
  );
}
