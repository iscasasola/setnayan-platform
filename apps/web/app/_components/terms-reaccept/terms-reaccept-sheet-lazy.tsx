'use client';

import { lazy, Suspense, type ComponentProps } from 'react';
import type { TermsReacceptSheet as Sheet } from './terms-reaccept-sheet';

/* 📦 THE TERMS SHEET, LOADED ONLY WHEN IT IS DRAWN. The couple's layout mounts it only when `needsTermsAgreement`
   asks — a few accounts, once — but a STATIC import put the whole sheet in the first load of every page under
   `/dashboard`, the Maker's included (`scripts/check-maker-js-budget.mjs`). The same door as
   `guided-tour-card-lazy.tsx`: the sheet already opens on mount, so loading it first costs nothing a person sees. */
const LazySheet = lazy(() => import('./terms-reaccept-sheet').then((m) => ({ default: m.TermsReacceptSheet })));

export function TermsReacceptSheetLazy(props: ComponentProps<typeof Sheet>) {
  return (
    <Suspense fallback={null}>
      <LazySheet {...props} />
    </Suspense>
  );
}
