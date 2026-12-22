'use client';

/**
 * 💐 The bouquet, drawn: the live 3D bouquet is the main view (drag to turn); a flat drawing of the shape is only the
 * fallback for a phone that cannot run WebGL or loses its context. three.js is fetched lazily (`next/dynamic`, ssr off),
 * so no page that does not open the Bouquet Maker carries it. The ONE maker branding's corner mark sits on it, always.
 */
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { BQ_SHAPES, bqColOf, BQ_FOCAL, type BouquetBuiltInfo, type BouquetConfig } from '@/lib/bouquet-config';
import type { BouquetStudioView } from '@/lib/bouquet-3d/types';
import { MAKER_BRAND_DEFAULT, type MakerBrand } from '@/lib/maker-brand';
import { MakerCornerMark } from '@/app/_components/plan3d/kit/maker-brand';
import css from '@/app/_components/plan3d/kit/cake-view.module.css';

const BouquetFigure3D = dynamic(() => import('./bouquet-figure-3d'), {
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

/** The flat picture: the shape's own drawing, in the first flower's colour. */
export function BouquetFigure({ config, title }: { config: BouquetConfig; title: string }) {
  const first = BQ_FOCAL.find((t) => config.fl[t].on);
  return (
    <svg viewBox="0 0 44 32" role="img" aria-label={title} data-bouquet-figure={config.shape}>
      <path d={BQ_SHAPES[config.shape].ic} fill={first ? bqColOf(config.fl[first].col) : 'none'} stroke="currentColor" strokeWidth={0.8} strokeLinejoin="round" className="text-ink/60" />
    </svg>
  );
}

export function BouquetView({
  config,
  view,
  title,
  fill = false,
  brand = MAKER_BRAND_DEFAULT,
  shopName,
  onBuilt,
}: {
  config: BouquetConfig;
  view: BouquetStudioView;
  title: string;
  fill?: boolean;
  brand?: MakerBrand;
  shopName?: string;
  onBuilt?: (info: BouquetBuiltInfo) => void;
}) {
  const [mode, setMode] = useState<'2d' | '3d' | null>(null);
  useEffect(() => setMode(canWebgl() ? '3d' : '2d'), []);
  return (
    <div className={css.view} data-bouquet-view={mode ?? 'starting'}>
      <div className={fill ? `${css.stage} ${css.fill}` : css.stage}>
        {mode === '3d' ? <BouquetFigure3D config={config} view={view} onShow2d={() => setMode('2d')} onBuilt={onBuilt} brand={brand} label={title} /> : <BouquetFigure config={config} title={title} />}
      </div>
      <MakerCornerMark logoUrl={brand.logoUrl} shopName={shopName} maker="bouquet" />
    </div>
  );
}
