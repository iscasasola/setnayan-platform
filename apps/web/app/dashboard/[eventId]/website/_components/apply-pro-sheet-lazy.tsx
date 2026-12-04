'use client';

import dynamic from 'next/dynamic';

/**
 * ⚡ The Apply sheet, loaded the first time it opens. `hub-draft-bar.tsx` sits in the Maker's FIRST LOAD
 * (`scripts/check-maker-js-budget.mjs`), and the sheet only ever draws after a press on Apply, so its code waits
 * here — same name, same props. The Maker warms it once it is idle (`MAKER_TOOLS`, key `maker:apply-sheet`), so
 * the press draws the real sheet in the same frame. Nothing renders until it opens, so it needs no stand-in.
 */
export const ApplyProSheet = dynamic(
  () => import(/* webpackChunkName: "maker-apply-sheet" */ './apply-pro-sheet').then((m) => m.ApplyProSheet),
  { ssr: false },
);
