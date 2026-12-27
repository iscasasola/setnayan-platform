/**
 * TWO MAIN STYLESHEETS, ONE ORDER.
 *
 * Public pages load a small main sheet, every other area the full one (`app/_base-styles`). Next never removes a sheet
 * when a person moves to another page; it adds the new one at the END, after the area sheets already there, where it
 * would win ties it must lose. So before anyone can move, a small script puts the missing main sheet where it belongs:
 *
 *   · on a public page, the full sheet goes right after the small one, once the page has painted;
 *   · on any other page, the small sheet goes right before the full one, switched off. The full sheet holds every rule
 *     the small one does, so it is never needed and never downloaded.
 *
 * React finds a sheet by its address and never adds one that is already there. The addresses are known only after the
 * build, so `scripts/write-sheet-order.mjs` writes the script beside the code files.
 */
import { LOADED_BUILD_VERSION } from '@/lib/build-version';

/** Where the build puts the script. Empty in `next dev`, where the file is never written. */
export const SHEET_ORDER_SRC =
  process.env.NODE_ENV === 'production' && LOADED_BUILD_VERSION
    ? `/_next/static/sheet-order/${encodeURIComponent(LOADED_BUILD_VERSION)}.js`
    : '';
