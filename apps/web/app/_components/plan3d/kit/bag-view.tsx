'use client';

/**
 * 👜 The bag, drawn: the live 3D bag is the main view (drag to turn); a flat drawing of the shape is only the fallback
 * for a phone that cannot run WebGL or loses its context. three.js is fetched lazily (`next/dynamic`, ssr off), so no
 * page that does not open the Bag Maker carries it. The ONE maker branding's corner mark sits on it, always.
 */
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { bagShapeOf, type BagFigureSpec } from '@/lib/bag-config';
import type { BagStudioView } from '@/lib/bag-3d/types';
import { MAKER_BRAND_DEFAULT, type MakerBrand } from '@/lib/maker-brand';
import { MakerCornerMark } from './maker-brand';
import css from './cake-view.module.css';

const BagFigure3D = dynamic(() => import('./bag-figure-3d'), {
  ssr: false,
  loading: () => <div className={`skeleton ${css.ghost}`} aria-busy="true" />,
});

function canWebgl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** The flat picture: the shape's own drawing, in the bag's colour. */
export function BagFigure({ spec, title }: { spec: BagFigureSpec; title: string }) {
  return (
    <svg viewBox="-2 0 48 34" role="img" aria-label={title} data-bag-figure={spec.shape}>
      <path d={bagShapeOf(spec.shape).icon} fill={spec.colour} stroke="currentColor" strokeWidth={0.8} strokeLinejoin="round" className="text-ink/60" />
    </svg>
  );
}

export function BagView({
  specs,
  view,
  title,
  fill = false,
  brand = MAKER_BRAND_DEFAULT,
  shopName,
}: {
  specs: readonly BagFigureSpec[];
  view: BagStudioView;
  title: string;
  fill?: boolean;
  brand?: MakerBrand;
  shopName?: string;
}) {
  const [mode, setMode] = useState<'2d' | '3d' | null>(null);
  useEffect(() => setMode(canWebgl() ? '3d' : '2d'), []);
  const first = specs[0];
  return (
    <div className={css.view} data-bag-view={mode ?? 'starting'}>
      <div className={fill ? `${css.stage} ${css.fill}` : css.stage}>
        {mode === '3d' ? <BagFigure3D specs={specs} view={view} onShow2d={() => setMode('2d')} brand={brand} label={title} /> : first ? <BagFigure spec={first} title={title} /> : null}
      </div>
      <MakerCornerMark logoUrl={brand.logoUrl} shopName={shopName} maker="bag" />
    </div>
  );
}
