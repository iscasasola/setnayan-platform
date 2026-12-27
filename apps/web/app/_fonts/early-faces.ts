import { preload } from 'react-dom';

/**
 * WHICH PAGE LOADS WHICH FACE EARLY.
 *
 * `next/font`'s own `preload: true` belongs to the module that DECLARES the face, and our faces are declared in the
 * root layout (their variables sit on <html>). So "early" there means early on EVERY page: /pricing downloaded
 * Cormorant and the slanted Fraunces (about 85 KB) before its styles, and set no letter in either. Measured 2026-12-27
 * on a slow-phone profile: its heading came about half a second sooner without them.
 *
 * So these faces say `preload: false` where they are declared, and each tree that sets its FIRST SCREEN in one asks for
 * it here. Every other page still gets the face the moment some text is set in it.
 *
 * 🔑 ONE FILE, ONE URL. `next/font` names a file from its bytes alone (`<hash>-s.woff2`; `-s` = it has a metric-matched
 * fallback), so the names below are the very files the @font-face rules point at, never a second copy. A refreshed
 * font file changes its name: `lib/fonts-preload-only-the-first-paint.test.ts` recomputes each one from the file and
 * prints the new name.
 */
export const EARLY_FACES = {
  /** Fraunces, upright: public headings and the names and date on a guest page. */
  frauncesUpright: { file: 'fraunces/fraunces-400.woff2', url: '/_next/static/media/af4bf8399d1aacdf-s.woff2' },
  /** Fraunces, slanted: guest pages only. */
  frauncesItalic: { file: 'fraunces/fraunces-400-italic.woff2', url: '/_next/static/media/6ba5f591ae6c56f6-s.woff2' },
  /** Cormorant Garamond: guest pages, public profiles and the hosts' home. */
  cormorant: { file: 'cormorant-garamond/cormorant-garamond-400.woff2', url: '/_next/static/media/7b89a4fd5e90ede0-s.woff2' },
} as const;

export type EarlyFace = keyof typeof EARLY_FACES;

/** Call it at the very top of a layout or page, before any `await`, so the request leaves with the first bytes. */
export function loadFacesEarly(...faces: EarlyFace[]): void {
  for (const face of faces) preload(EARLY_FACES[face].url, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
}
