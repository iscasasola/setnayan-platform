'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

/**
 * 🖼 A picture that can never show as broken (owner 2026-10-08, studio round 3: *"Modern gallery
 * walls" (and the next one) rendered as BROKEN images — "never show a broken image, and fall back
 * to a drawn swatch"*; again 11 Dec 2026 on the Maker's theme cards: *"themes need to work and load
 * fast. no broken images please."*). The still is drawn over its swatch; until it loads it is
 * invisible, and if it fails (`onError`, or an address that answered with nothing) it is removed —
 * the swatch stays. ONE copy: the Look › Background cards, the Look sample and the Theme cards all
 * draw their pictures through it.
 *
 *   · `loading` — eager by default: a lazy image in a sideways carousel that is hidden on mount can
 *     be skipped, and while it is not drawn its swatch shows (it is invisible until it loads, so a
 *     skipped one never shows the browser's broken glyph). Pass `lazy` for a long row of cards
 *     where only the first few are on screen.
 *   · `sizes` — the width the picture is DRAWN at (e.g. `96px`). Given, the picture is fetched at
 *     that size through `next/image` (the shipped resizer) instead of the full-size file — a theme
 *     card never loads a whole-page still for a 96 px tile.
 *   · An image that finished (or failed) before this client mounted fires no `load` — it is read
 *     once on mount, so it never stays invisible.
 */
export function StillOverSwatch({
  src,
  swatch,
  position,
  loading = 'eager',
  sizes,
}: {
  src: string | null | undefined;
  swatch: string;
  /** 🎯 Where the picture is held when it is cropped — the guest page's own rule (`mainGroundPosition`). Absent = its centre. */
  position?: string;
  loading?: 'eager' | 'lazy';
  /** The drawn width (a `sizes` value) — the picture is fetched at that size. Absent: the file as it is. */
  sizes?: string;
}) {
  const [state, setState] = useState<'loading' | 'shown' | 'failed'>('loading');
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    setState('loading');
    const el = img.current;
    if (el?.complete) setState(el.naturalWidth > 0 ? 'shown' : 'failed');
  }, [src]);
  const look = {
    onLoad: (e: { currentTarget: HTMLImageElement }) => setState(e.currentTarget.naturalWidth > 0 ? 'shown' : 'failed'),
    onError: () => setState('failed'),
    className: `h-full w-full object-cover transition-opacity duration-sn-control ease-sn ${state === 'shown' ? 'opacity-100' : 'opacity-0'}`,
    ...(position && position !== 'center' ? { style: { objectPosition: position } } : {}),
  };
  return (
    <span aria-hidden data-still-over-swatch={state} className="absolute inset-0 block" style={{ background: swatch }}>
      {src && state !== 'failed' ? (
        sizes ? (
          <Image ref={img} src={src} alt="" fill sizes={sizes} loading={loading} decoding="async" {...look} />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element -- a loop's public still / the couple's own picture, already signed */
          <img ref={img} src={src} alt="" loading={loading} decoding="async" {...look} />
        )
      ) : null}
    </span>
  );
}
