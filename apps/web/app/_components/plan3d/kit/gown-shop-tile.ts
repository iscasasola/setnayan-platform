'use client';

/**
 * 👗 The stage's own loader for a shop's cloth tile (lives in the stage's lazy chunk; nothing else imports it).
 * Asked only when a tile with a true size is given; a plain cloth makes no request. A tile that does not arrive
 * leaves the stock weave on the gown and never stops the stage.
 */
import { useEffect, useState } from 'react';
import { gownShopTileLoad, type GownShopTile, type GownShopTileState } from '@/lib/gown/fabric/shop-tile';
import type { GownSurfPhotoIn } from './gown-surf';

/** The browser's image load, readable by the canvas (the relief is worked out from the tile's own pixels). */
function loadTileImage(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => (img.naturalWidth > 0 ? ok(img) : no(new Error('empty')));
    img.onerror = () => no(new Error('load'));
    img.src = url;
  });
}

export function useGownShopTile(tile: GownShopTile | null): { photo: GownSurfPhotoIn | null; state: GownShopTileState } {
  const url = tile?.url ?? null, cm = tile?.cm ?? null, n = tile?.n ?? 0;
  const [got, setGot] = useState<{ key: string; photo: GownSurfPhotoIn | null; state: GownShopTileState }>({ key: '', photo: null, state: 'none' });
  const key = url && cm ? `${url}|${cm}|${n}` : '';
  useEffect(() => {
    if (!url || !cm) return;
    let live = true;
    void gownShopTileLoad({ url, cm }, loadTileImage, () => live).then((r) => {
      if (r) setGot(r.state === 'on' ? { key, photo: { tile: r.tile, wcm: r.wcm, hcm: r.hcm }, state: 'on' } : { key, photo: null, state: 'failed' });
    });
    return () => {
      live = false;
    };
  }, [url, cm, key]);
  if (!key) return { photo: null, state: 'none' };
  return got.key === key ? { photo: got.photo, state: got.state } : { photo: null, state: 'loading' };
}
